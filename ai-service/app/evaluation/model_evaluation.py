from typing import Callable, Dict, List, Optional, Tuple
from app.evaluation.metrics import regression_metrics


def evaluate_and_select_forecaster(
    daily_series: List[float],
    candidates: Dict[str, Callable[[List[float]], float]],
) -> Tuple[str, Dict[str, Optional[float]]]:
    """
    Walk-forward evaluation of candidate forecasting functions on actual daily series.
    Selects the model with lowest validation MAE (never picks complexity without measured win).
    """
    if len(daily_series) < 6:
        return "moving_average_baseline", {"mae": None, "rmse": None}

    split_idx = max(3, int(len(daily_series) * 0.7))
    best_name = "moving_average_baseline"
    best_mae = float("inf")
    best_metrics: Dict[str, Optional[float]] = {"mae": None, "rmse": None}

    for name, fn in candidates.items():
        y_true: List[float] = []
        y_pred: List[float] = []
        for idx in range(split_idx, len(daily_series)):
            history = daily_series[:idx]
            pred = fn(history)
            y_true.append(daily_series[idx])
            y_pred.append(pred)

        metrics = regression_metrics(y_true, y_pred)
        mae = metrics.get("mae")
        if mae is not None and mae < best_mae:
            best_mae = mae
            best_name = name
            best_metrics = metrics

    return best_name, best_metrics
