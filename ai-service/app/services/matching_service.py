from typing import Dict, List
from app.core.config import get_settings
from app.data.feature_extraction import haversine_km, tokenize_terms
from app.schemas.requests import ProviderCandidate, ProviderMatchingRequest
from app.schemas.responses import (
    ProviderMatchingResponse,
    RankedProvider,
    ScoreBreakdown,
)


def _normalize_weights(request: ProviderMatchingRequest) -> Dict[str, float]:
    settings = get_settings()
    if request.weights is not None:
        raw = {
            "location": max(0.0, request.weights.location),
            "preference": max(0.0, request.weights.preference),
            "budget": max(0.0, request.weights.budget),
            "reliability": max(0.0, request.weights.reliability),
            "rating": max(0.0, request.weights.rating),
            "prep": max(0.0, request.weights.prep),
            "history": max(0.0, request.weights.history),
        }
    else:
        raw = {
            "location": settings.MATCH_WEIGHT_LOCATION,
            "preference": settings.MATCH_WEIGHT_PREFERENCE,
            "budget": settings.MATCH_WEIGHT_BUDGET,
            "reliability": settings.MATCH_WEIGHT_RELIABILITY,
            "rating": settings.MATCH_WEIGHT_RATING,
            "prep": settings.MATCH_WEIGHT_PREP,
            "history": settings.MATCH_WEIGHT_HISTORY,
        }
    total = sum(raw.values())
    if total <= 0:
        return {
            "location": 0.25,
            "preference": 0.20,
            "budget": 0.15,
            "reliability": 0.15,
            "rating": 0.10,
            "prep": 0.10,
            "history": 0.05,
        }
    return {k: round(v / total, 4) for k, v in raw.items()}


def _score_provider(
    candidate: ProviderCandidate,
    request: ProviderMatchingRequest,
    weights: Dict[str, float],
) -> RankedProvider:
    missing_fields: List[str] = []
    reasons: List[str] = []

    is_orderable = bool(candidate.is_accepting_orders and candidate.status == "active")

    # 1. Location suitability (0..1)
    distance_km = None
    if (
        request.customer_location
        and request.customer_location.lat is not None
        and request.customer_location.lng is not None
        and candidate.location
        and candidate.location.lat is not None
        and candidate.location.lng is not None
    ):
        distance_km = haversine_km(
            request.customer_location.lat,
            request.customer_location.lng,
            candidate.location.lat,
            candidate.location.lng,
        )
    if distance_km is None:
        missing_fields.append("location")
        loc_score = 0.5
    else:
        max_d = max(1.0, request.max_distance_km)
        loc_score = max(0.0, min(1.0, 1.0 - (distance_km / (max_d * 1.25))))
        if distance_km <= 3.0:
            reasons.append(f"is nearby ({distance_km} km away)")
        elif distance_km <= max_d:
            reasons.append(f"is within your {max_d:.0f} km delivery radius ({distance_km} km)")

    # 2. Customer meal & dietary preferences (0..1)
    pref_terms = tokenize_terms(
        [request.dietary_preference, *request.preferred_categories]
    )
    prov_terms = tokenize_terms(
        [candidate.cuisines, candidate.description, *candidate.tags, *candidate.menu_categories]
    )
    if not candidate.cuisines and not candidate.tags and not candidate.menu_categories:
        missing_fields.append("cuisines_or_tags")
    if not pref_terms:
        pref_score = 0.65
    elif not prov_terms:
        pref_score = 0.4
    else:
        overlap = pref_terms.intersection(prov_terms)
        pref_score = min(1.0, 0.35 + 0.65 * (len(overlap) / max(1, len(pref_terms))))
        if overlap:
            matched_str = ", ".join(sorted(overlap)[:3])
            reasons.append(f"matches your preference ({matched_str})")

    # 3. Budget compatibility (0..1)
    if candidate.meal_price is None or candidate.meal_price <= 0:
        missing_fields.append("meal_price")
        budget_score = 0.5
    elif request.budget is None or request.budget <= 0:
        budget_score = 0.7
    else:
        if candidate.meal_price <= request.budget:
            budget_score = 1.0
            reasons.append(f"fits your ₹{request.budget:.0f} budget (₹{candidate.meal_price:.0f})")
        else:
            over_ratio = (candidate.meal_price - request.budget) / max(1.0, request.budget)
            budget_score = max(0.0, 1.0 - over_ratio * 1.5)

    # 4. Provider reliability from real order history (0..1)
    if candidate.total_orders > 0:
        completion_rate = candidate.completed_orders / candidate.total_orders
        cancel_rate = candidate.cancelled_orders / candidate.total_orders
        reliability_score = max(0.0, min(1.0, completion_rate * 0.7 + (1.0 - cancel_rate) * 0.3))
        if completion_rate >= 0.85 and candidate.completed_orders >= 3:
            reasons.append(f"has strong completion reliability ({int(completion_rate * 100)}%)")
    else:
        missing_fields.append("order_history")
        reliability_score = 0.6

    # 5. Customer rating (0..1)
    if candidate.rating and candidate.rating > 0:
        rating_score = max(0.0, min(1.0, candidate.rating / 5.0))
        if candidate.rating >= 4.2:
            reasons.append(f"is rated {candidate.rating:.1f}★")
    else:
        missing_fields.append("rating")
        rating_score = 0.5

    # 6. Preparation speed / availability (0..1)
    if not is_orderable:
        prep_score = 0.0
    elif candidate.avg_prep_time_min is None or candidate.avg_prep_time_min <= 0:
        missing_fields.append("avg_prep_time")
        prep_score = 0.65
    else:
        prep_score = max(0.1, min(1.0, 1.0 - max(0.0, candidate.avg_prep_time_min - 15.0) / 45.0))
        if candidate.avg_prep_time_min <= 20:
            reasons.append(f"prepares quickly (~{int(candidate.avg_prep_time_min)} min)")

    # 7. Historical customer-provider compatibility (0..1)
    if candidate.customer_past_orders_with_provider > 0:
        base_hist = min(1.0, 0.5 + 0.15 * candidate.customer_past_orders_with_provider)
        if candidate.customer_avg_rating_for_provider is not None:
            hist_score = 0.6 * base_hist + 0.4 * (candidate.customer_avg_rating_for_provider / 5.0)
        else:
            hist_score = base_hist
        reasons.append("is a kitchen you have ordered from before")
    else:
        hist_score = 0.4

    weighted = (
        loc_score * weights["location"]
        + pref_score * weights["preference"]
        + budget_score * weights["budget"]
        + reliability_score * weights["reliability"]
        + rating_score * weights["rating"]
        + prep_score * weights["prep"]
        + hist_score * weights["history"]
    )

    if not is_orderable:
        weighted *= 0.25

    suitability_score = round(weighted * 100.0, 1)
    available_factor_ratio = max(0.2, 1.0 - (len(missing_fields) * 0.12))
    confidence = round(min(1.0, available_factor_ratio), 2)

    if not is_orderable:
        explanation = f"{candidate.name} is currently not accepting orders."
    elif reasons:
        explanation = f"Recommended because {candidate.name} " + ", ".join(reasons[:3]) + "."
    else:
        explanation = f"{candidate.name} is active and eligible based on available marketplace data."

    return RankedProvider(
        provider_id=candidate.provider_id,
        name=candidate.name,
        suitability_score=suitability_score,
        confidence=confidence,
        distance_km=distance_km,
        is_orderable=is_orderable,
        breakdown=ScoreBreakdown(
            location_score=round(loc_score * 100.0, 1),
            preference_score=round(pref_score * 100.0, 1),
            budget_score=round(budget_score * 100.0, 1),
            reliability_score=round(reliability_score * 100.0, 1),
            rating_score=round(rating_score * 100.0, 1),
            prep_score=round(prep_score * 100.0, 1),
            history_score=round(hist_score * 100.0, 1),
        ),
        explanation=explanation,
        missing_fields=missing_fields,
    )


def rank_providers(request: ProviderMatchingRequest) -> ProviderMatchingResponse:
    settings = get_settings()
    weights = _normalize_weights(request)
    warnings: List[str] = []

    if not request.candidates:
        return ProviderMatchingResponse(
            model_version=settings.AI_MODEL_VERSION,
            is_cold_start=True,
            total_candidates_evaluated=0,
            eligible_count=0,
            weights_used=weights,
            recommendations=[],
            warnings=["No provider candidates supplied for evaluation."],
        )

    scored = [_score_provider(c, request, weights) for c in request.candidates]
    # Orderable providers first, then by suitability score descending
    scored.sort(key=lambda r: (r.is_orderable, r.suitability_score), reverse=True)

    eligible_count = sum(1 for r in scored if r.is_orderable)
    is_cold_start = not any(c.customer_past_orders_with_provider > 0 for c in request.candidates)
    if eligible_count == 0:
        warnings.append("No providers are currently accepting orders.")

    return ProviderMatchingResponse(
        model_version=settings.AI_MODEL_VERSION,
        is_cold_start=is_cold_start,
        total_candidates_evaluated=len(request.candidates),
        eligible_count=eligible_count,
        weights_used=weights,
        recommendations=scored,
        warnings=warnings,
    )
