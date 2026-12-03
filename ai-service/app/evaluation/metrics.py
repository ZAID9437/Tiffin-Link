import math
from typing import Dict, List, Optional


def regression_metrics(y_true: List[float], y_pred: List[float]) -> Dict[str, Optional[float]]:
    """Compute MAE and RMSE on aligned prediction arrays."""
    if not y_true or len(y_true) != len(y_pred):
        return {"mae": None, "rmse": None}

    n = len(y_true)
    abs_errors = [abs(a - b) for a, b in zip(y_true, y_pred)]
    sq_errors = [(a - b) ** 2 for a, b in zip(y_true, y_pred)]
    mae = round(sum(abs_errors) / n, 3)
    rmse = round(math.sqrt(sum(sq_errors) / n), 3)
    return {"mae": mae, "rmse": rmse}
