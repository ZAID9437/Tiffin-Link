from typing import Dict, List, Set
import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

from app.core.config import get_settings
from app.data.feature_extraction import tokenize_terms
from app.schemas.requests import MealRecommendationRequest, MenuItemCandidate
from app.schemas.responses import MealRecommendationResponse, RecommendedMeal


def recommend_meals(request: MealRecommendationRequest) -> MealRecommendationResponse:
    settings = get_settings()
    warnings: List[str] = []

    available_items = [item for item in request.menu_items if item.is_available]
    if not available_items:
        return MealRecommendationResponse(
            model_version=settings.AI_MODEL_VERSION,
            is_cold_start=len(request.order_history) == 0,
            strategy_used="no_available_items",
            customer_order_count=len(request.order_history),
            recommendations=[],
            warnings=["No available menu items found in the marketplace catalogue."],
        )

    is_cold_start = len(request.order_history) == 0
    if is_cold_start:
        warnings.append(
            "No prior order history for this customer; using cold-start preference and popularity ranking."
        )

    # Identify poorly rated items/providers to avoid
    avoid_names: Set[str] = set()
    liked_providers: Dict[str, int] = {}
    for rev in request.reviews:
        if rev.rating <= 2.0 and rev.tiffin_name:
            avoid_names.add(rev.tiffin_name.lower())
        elif rev.rating >= 4.0:
            liked_providers[rev.provider_id] = liked_providers.get(rev.provider_id, 0) + 1

    provider_order_freq: Dict[str, int] = {}
    history_texts: List[str] = []
    for ord_item in request.order_history:
        provider_order_freq[ord_item.provider_id] = (
            provider_order_freq.get(ord_item.provider_id, 0) + 1
        )
        history_texts.append(f"{ord_item.tiffin_name} {ord_item.tiffin_category}")

    declared_profile = " ".join(
        filter(
            None,
            [
                request.dietary_preference,
                request.spice_level,
                "jain satvik no onion garlic" if request.no_onion_garlic else "",
                "healthy light less oil" if request.less_oil else "",
            ],
        )
    )
    profile_text = " ".join(history_texts + [declared_profile]).strip()

    item_docs = [
        f"{it.name} {it.category} {it.description} {' '.join(it.tags)}".strip()
        for it in available_items
    ]

    # Content-based TF-IDF similarity when profile text is non-empty
    content_scores = np.zeros(len(available_items))
    if profile_text and any(doc for doc in item_docs):
        try:
            vectorizer = TfidfVectorizer(stop_words="english")
            matrix = vectorizer.fit_transform([profile_text] + item_docs)
            sims = cosine_similarity(matrix[0:1], matrix[1:]).flatten()
            content_scores = sims
        except ValueError:
            content_scores = np.zeros(len(available_items))

    max_pop = max((it.order_count_total for it in available_items), default=1) or 1
    pref_tokens = tokenize_terms([request.dietary_preference])

    scored_items: List[RecommendedMeal] = []
    strategy = "cold_start_preference_popularity" if is_cold_start else "content_based_hybrid"

    for idx, item in enumerate(available_items):
        if item.name.lower() in avoid_names:
            continue

        reasons: List[str] = []
        sim_score = float(content_scores[idx])
        pop_score = item.order_count_total / max_pop
        prov_affinity = min(1.0, provider_order_freq.get(item.provider_id, 0) / 3.0)

        # Budget compatibility
        if request.budget and request.budget > 0 and item.price > 0:
            if item.price <= request.budget:
                budget_score = 1.0
                reasons.append(f"within your ₹{request.budget:.0f} budget")
            else:
                budget_score = max(0.0, 1.0 - (item.price - request.budget) / request.budget)
        else:
            budget_score = 0.6

        # Dietary token match
        item_tokens = tokenize_terms([item.name, item.category, item.description, *item.tags])
        if pref_tokens and pref_tokens.intersection(item_tokens):
            diet_bonus = 0.2
            reasons.append(f"matches {request.dietary_preference} preference")
        else:
            diet_bonus = 0.0

        if sim_score >= 0.15 and not is_cold_start:
            reasons.append("similar to meals you previously ordered")
        if prov_affinity > 0:
            reasons.append("from a kitchen you order from frequently")
        if item.order_count_total > 0 and not reasons:
            reasons.append(f"ordered {item.order_count_total} times by customers")
        if not reasons:
            reasons.append(f"available in {item.category} category")

        total_score = (
            sim_score * 0.40
            + budget_score * 0.25
            + pop_score * 0.20
            + prov_affinity * 0.15
            + diet_bonus
        )
        relevance = round(min(100.0, total_score * 100.0), 1)

        scored_items.append(
            RecommendedMeal(
                item_id=item.item_id,
                provider_id=item.provider_id,
                provider_name=item.provider_name or "Local Kitchen",
                name=item.name,
                category=item.category,
                price=item.price,
                relevance_score=relevance,
                strategy=strategy,
                explanation=f"Recommended because it is {', '.join(reasons[:2])}.",
            )
        )

    scored_items.sort(key=lambda x: x.relevance_score, reverse=True)
    limit = max(1, min(50, request.limit))

    return MealRecommendationResponse(
        model_version=settings.AI_MODEL_VERSION,
        is_cold_start=is_cold_start,
        strategy_used=strategy,
        customer_order_count=len(request.order_history),
        recommendations=scored_items[:limit],
        warnings=warnings,
    )
