from collections import defaultdict
from typing import Dict, List, Optional
import numpy as np
from sklearn.linear_model import LinearRegression

from app.core.config import get_settings
from app.data.feature_extraction import haversine_km
from app.schemas.requests import (
    DeliveryDriverCandidate,
    DeliveryIntelligenceRequest,
    HistoricalDeliveryRecord,
)
from app.schemas.responses import (
    BatchSuggestion,
    DeliveryAssignmentPlan,
    DeliveryIntelligenceResponse,
    DriverRecommendation,
)

OVERLOAD_THRESHOLD = 3


def _fit_eta_estimator(history: List[HistoricalDeliveryRecord]):
    valid = [
        h
        for h in history
        if h.distance_km > 0 and h.eta_minutes > 0
    ]
    if len(valid) < 8:
        return None, "urban_speed_baseline"

    X = np.array([[h.distance_km] for h in valid])
    y = np.array([h.eta_minutes for h in valid])
    model = LinearRegression()
    model.fit(X, y)
    return model, "linear_regression_historical_eta"


def _estimate_eta_minutes(
    distance_km: Optional[float],
    prep_min: Optional[float],
    eta_model,
) -> float:
    d = distance_km if distance_km is not None and distance_km > 0 else 2.5
    if eta_model is not None:
        travel_min = float(max(5.0, eta_model.predict(np.array([[d]]))[0]))
    else:
        # 22 km/h urban speed + 5 min pickup buffer
        travel_min = (d / 22.0) * 60.0 + 5.0
    prep = prep_min if prep_min is not None and prep_min > 0 else 15.0
    return round(travel_min + prep * 0.4, 1)


def recommend_deliveries(
    request: DeliveryIntelligenceRequest,
) -> DeliveryIntelligenceResponse:
    settings = get_settings()
    warnings: List[str] = []

    eta_model, eta_model_used = _fit_eta_estimator(request.historical_deliveries)
    if eta_model is None:
        warnings.append(
            "Insufficient historical delivery duration records (<8); using 22 km/h urban baseline for ETA."
        )

    overloaded_drivers = [
        d.driver_id
        for d in request.drivers
        if d.active_deliveries >= OVERLOAD_THRESHOLD
    ]

    eligible_drivers = [
        d for d in request.drivers if str(d.status).upper() in {"AVAILABLE", "BUSY"}
    ]
    if not eligible_drivers and request.drivers:
        warnings.append("No AVAILABLE or BUSY drivers found; all drivers appear OFFLINE/PAUSED.")

    assignments: List[DeliveryAssignmentPlan] = []
    orders_by_provider: Dict[str, List[str]] = defaultdict(list)

    for order in request.pending_deliveries:
        orders_by_provider[order.provider_id].append(order.request_id)
        order_dist = order.distance_km
        if (
            order_dist is None
            and order.pickup_location
            and order.dropoff_location
        ):
            order_dist = haversine_km(
                order.pickup_location.lat,
                order.pickup_location.lng,
                order.dropoff_location.lat,
                order.dropoff_location.lng,
            )

        base_eta = _estimate_eta_minutes(order_dist, order.estimated_prep_min, eta_model)
        delay_risk = (
            "high"
            if base_eta > 45 or not eligible_drivers
            else "medium"
            if base_eta > 30
            else "low"
        )

        driver_recs: List[DriverRecommendation] = []
        for drv in eligible_drivers:
            pickup_dist = None
            if (
                drv.current_location
                and order.pickup_location
            ):
                pickup_dist = haversine_km(
                    drv.current_location.lat,
                    drv.current_location.lng,
                    order.pickup_location.lat,
                    order.pickup_location.lng,
                )

            is_overloaded = drv.active_deliveries >= OVERLOAD_THRESHOLD
            dist_score = (
                max(0.0, 1.0 - (pickup_dist / 10.0))
                if pickup_dist is not None
                else 0.5
            )
            workload_score = max(0.0, 1.0 - (drv.active_deliveries / 4.0))
            rating_score = (drv.rating / 5.0) if drv.rating else 0.7
            avail_bonus = 0.15 if str(drv.status).upper() == "AVAILABLE" else 0.0

            score = (
                dist_score * 0.45
                + workload_score * 0.35
                + rating_score * 0.20
                + avail_bonus
            )
            if is_overloaded:
                score *= 0.4

            total_est_min = round(base_eta + ((pickup_dist or 1.5) / 22.0) * 60.0, 1)
            reasons = []
            if pickup_dist is not None:
                reasons.append(f"{pickup_dist} km from pickup")
            reasons.append(f"{drv.active_deliveries} active deliveries")
            if drv.rating:
                reasons.append(f"rated {drv.rating:.1f}★")

            driver_recs.append(
                DriverRecommendation(
                    driver_id=drv.driver_id,
                    name=drv.name,
                    suitability_score=round(min(100.0, score * 100.0), 1),
                    distance_to_pickup_km=pickup_dist,
                    active_deliveries=drv.active_deliveries,
                    is_overloaded=is_overloaded,
                    estimated_total_delivery_min=total_est_min,
                    explanation=f"Scored on {', '.join(reasons)}.",
                )
            )

        driver_recs.sort(key=lambda r: r.suitability_score, reverse=True)
        assignments.append(
            DeliveryAssignmentPlan(
                request_id=order.request_id,
                order_id=order.order_id,
                delay_risk=delay_risk,
                estimated_delivery_min=base_eta,
                recommended_drivers=driver_recs[:5],
            )
        )

    batch_suggestions: List[BatchSuggestion] = []
    for pid, req_ids in orders_by_provider.items():
        if len(req_ids) >= 2:
            batch_suggestions.append(
                BatchSuggestion(
                    batch_id=f"BATCH-{pid[:6]}",
                    request_ids=req_ids,
                    provider_id=pid,
                    reason=f"{len(req_ids)} pending deliveries share pickup kitchen {pid}; batching reduces courier deadhead.",
                )
            )

    return DeliveryIntelligenceResponse(
        model_version=settings.AI_MODEL_VERSION,
        eta_model_used=eta_model_used,
        overloaded_drivers=overloaded_drivers,
        assignments=assignments,
        batch_suggestions=batch_suggestions,
        warnings=warnings,
    )
