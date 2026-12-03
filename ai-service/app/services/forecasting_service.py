from collections import defaultdict
from datetime import datetime, timedelta, timezone
from typing import Dict, List
import numpy as np
from sklearn.ensemble import RandomForestRegressor

from app.core.config import get_settings
from app.data.feature_extraction import parse_iso_datetime
from app.data.validation import assess_order_history_sufficiency
from app.evaluation.model_evaluation import evaluate_and_select_forecaster
from app.schemas.requests import DemandForecastRequest
from app.schemas.responses import (
    CategoryForecast,
    DailyForecastPoint,
    DemandForecastResponse,
)

DAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]


def _moving_average_predict(history: List[float], window: int = 5) -> float:
    if not history:
        return 0.0
    slice_vals = history[-window:]
    return float(sum(slice_vals) / len(slice_vals))


def _exponential_smoothing_predict(history: List[float], alpha: float = 0.35) -> float:
    if not history:
        return 0.0
    level = history[0]
    for val in history[1:]:
        level = alpha * val + (1.0 - alpha) * level
    return float(level)


def _random_forest_predict(history: List[float]) -> float:
    if len(history) < 8:
        return _moving_average_predict(history)
    x_rows = []
    y_vals = []
    for i in range(3, len(history)):
        x_rows.append([history[i - 1], history[i - 2], history[i - 3], i % 7])
        y_vals.append(history[i])
    model = RandomForestRegressor(n_estimators=25, max_depth=4, random_state=42)
    model.fit(np.array(x_rows), np.array(y_vals))
    next_idx = len(history)
    pred = model.predict(
        np.array([[history[-1], history[-2], history[-3], next_idx % 7]])
    )
    return float(max(0.0, pred[0]))


def forecast_demand(request: DemandForecastRequest) -> DemandForecastResponse:
    settings = get_settings()
    now_iso = datetime.now(timezone.utc).isoformat()

    valid_orders = [
        o
        for o in request.historical_orders
        if str(o.status).lower() not in {"cancelled", "rejected"}
    ]
    sufficiency = assess_order_history_sufficiency(valid_orders, min_records=14)

    if not valid_orders:
        return DemandForecastResponse(
            model_version=settings.AI_MODEL_VERSION,
            selected_model="none",
            historical_orders_used=0,
            sufficient_data=False,
            insufficient_data_warning=sufficiency["warning"],
            recent_daily_average=0.0,
            forecast_daily_average=0.0,
            evaluation_metrics={"mae": None, "rmse": None},
            daily_forecasts=[],
            category_breakdown=[],
            summary="No completed/active historical orders available to generate a demand forecast.",
            generated_at=now_iso,
        )

    daily_counts: Dict[str, float] = defaultdict(float)
    lunch_count = 0
    dinner_count = 0
    category_counts: Dict[str, int] = defaultdict(int)
    parsed_dates: List[datetime] = []

    for o in valid_orders:
        dt = parse_iso_datetime(o.created_at)
        if dt is None:
            continue
        parsed_dates.append(dt)
        day_key = dt.date().isoformat()
        daily_counts[day_key] += max(1, o.quantity)
        slot_lower = (o.delivery_slot or "").lower()
        if "dinner" in slot_lower or "night" in slot_lower or dt.hour >= 16:
            dinner_count += 1
        else:
            lunch_count += 1
        cat = (o.tiffin_category or "General").strip() or "General"
        category_counts[cat] += max(1, o.quantity)

    if not daily_counts:
        return DemandForecastResponse(
            model_version=settings.AI_MODEL_VERSION,
            selected_model="none",
            historical_orders_used=len(valid_orders),
            sufficient_data=False,
            insufficient_data_warning="Historical orders lack valid timestamps for time-series forecasting.",
            recent_daily_average=0.0,
            forecast_daily_average=0.0,
            evaluation_metrics={"mae": None, "rmse": None},
            daily_forecasts=[],
            category_breakdown=[],
            summary="Historical orders could not be parsed into daily time series due to missing timestamps.",
            generated_at=now_iso,
        )

    sorted_days = sorted(daily_counts.keys())
    series = [daily_counts[d] for d in sorted_days]
    recent_avg = round(float(np.mean(series[-7:])), 2)
    series_std = float(np.std(series)) if len(series) > 1 else max(1.0, recent_avg * 0.3)

    candidates = {
        "moving_average_baseline": _moving_average_predict,
        "exponential_smoothing": _exponential_smoothing_predict,
    }
    if len(series) >= 10:
        candidates["random_forest_regressor"] = _random_forest_predict

    selected_model, eval_metrics = evaluate_and_select_forecaster(series, candidates)
    predictor = candidates.get(selected_model, _moving_average_predict)

    total_slot = max(1, lunch_count + dinner_count)
    lunch_ratio = lunch_count / total_slot
    dinner_ratio = dinner_count / total_slot

    horizon = max(1, min(14, request.horizon_days))
    start_date = datetime.now(timezone.utc).date() + timedelta(days=1)
    working_series = list(series)
    daily_forecasts: List[DailyForecastPoint] = []
    margin = max(0.5, round(1.28 * series_std, 2))

    for i in range(horizon):
        target_date = start_date + timedelta(days=i)
        pred_total = round(max(0.0, predictor(working_series)), 2)
        working_series.append(pred_total)
        lower = round(max(0.0, pred_total - margin), 2)
        upper = round(pred_total + margin, 2)
        daily_forecasts.append(
            DailyForecastPoint(
                date=target_date.isoformat(),
                day_of_week=DAY_NAMES[target_date.weekday()],
                expected_total_orders=pred_total,
                expected_lunch_orders=round(pred_total * lunch_ratio, 2),
                expected_dinner_orders=round(pred_total * dinner_ratio, 2),
                lower_bound=lower,
                upper_bound=upper,
            )
        )

    forecast_avg = round(
        sum(p.expected_total_orders for p in daily_forecasts) / len(daily_forecasts), 2
    )

    total_cat_units = max(1, sum(category_counts.values()))
    category_breakdown = [
        CategoryForecast(
            category=cat,
            expected_daily_orders=round(forecast_avg * (cnt / total_cat_units), 2),
            lower_bound=round(max(0.0, (forecast_avg - margin) * (cnt / total_cat_units)), 2),
            upper_bound=round((forecast_avg + margin) * (cnt / total_cat_units), 2),
        )
        for cat, cnt in sorted(category_counts.items(), key=lambda kv: kv[1], reverse=True)
    ]

    trend_phrase = (
        "higher than"
        if forecast_avg > recent_avg * 1.05
        else "lower than"
        if forecast_avg < recent_avg * 0.95
        else "in line with"
    )
    summary = (
        f"Based on {len(valid_orders)} historical orders across {len(series)} active days "
        f"(model: {selected_model}), expected daily demand ({forecast_avg} units/day) is "
        f"{trend_phrase} the recent average ({recent_avg} units/day)."
    )

    return DemandForecastResponse(
        model_version=settings.AI_MODEL_VERSION,
        selected_model=selected_model,
        historical_orders_used=len(valid_orders),
        sufficient_data=sufficiency["sufficient"],
        insufficient_data_warning=sufficiency["warning"],
        recent_daily_average=recent_avg,
        forecast_daily_average=forecast_avg,
        evaluation_metrics=eval_metrics,
        daily_forecasts=daily_forecasts,
        category_breakdown=category_breakdown,
        summary=summary,
        generated_at=now_iso,
    )
