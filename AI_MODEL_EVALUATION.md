# TiffinLink AI Model Evaluation & Cold-Start Policy

## 1. Honest Evaluation Philosophy
- **No fabricated metrics or synthetic training data:** Models operate strictly on real MongoDB records.
- **Walk-forward validation for Demand Forecasting:** `evaluate_and_select_forecaster()` in `ai-service/app/evaluation/model_evaluation.py` splits historical daily order series (70/30) and computes **MAE** and **RMSE** across:
  1. `moving_average_baseline`
  2. `exponential_smoothing`
  3. `random_forest_regressor` (only evaluated when `>= 10` active days exist)
  The model with the lowest validation MAE is selected automatically.
- **Cold-start handling:**
  - When a customer has `0` historical orders, `recommend_meals()` uses `cold_start_preference_popularity` (declared dietary preferences + real catalog popularity + budget) and sets `is_cold_start: true`.
  - When a provider has `< 14` valid orders, `forecast_demand()` sets `sufficient_data: false` and attaches an explicit `insufficient_data_warning`.
  - When `< 10` orders are available for fraud analysis, `IsolationForest` is skipped and only deterministic rule checks run.
  - When `< 8` historical deliveries have valid `distanceKm` and `etaMinutes`, `LinearRegression` is skipped and a `22 km/h` urban baseline is used.
