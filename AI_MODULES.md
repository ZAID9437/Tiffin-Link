# TiffinLink AI Modules

| Module | Status | Approach | Data Readiness |
| :--- | :--- | :--- | :--- |
| **1. Smart Provider Matching** | Implemented & Tested | Configurable 7-factor weighted scoring (`matching_service.py`) | Ready (uses `providers`, `orders`, `reviews`, `tiffinitems`) |
| **2. Personalised Meal Recommendations** | Implemented & Tested | `TfidfVectorizer` cosine similarity + popularity + budget + cold-start fallback (`recommendation_service.py`) | Ready for content-based; collaborative filtering awaits higher order density |
| **3. Demand Forecasting** | Implemented & Tested | Walk-forward model selection across Moving Average, Exponential Smoothing, and `RandomForestRegressor` (`forecasting_service.py`) | Ready with `orders` (37 records); displays insufficient-data warning below 14 valid orders per kitchen |
| **4. Fraud & Anomaly Detection** | Implemented & Tested | Rule-based velocity/cancellation checks + `IsolationForest` outlier detection (`anomaly_service.py`) | Ready for human-review queue (`ai_anomaly_events`); no automated bans |
| **5. Delivery Intelligence** | Implemented & Tested | `LinearRegression` ETA (when >=8 historical records) + 22 km/h baseline + overload detection + same-kitchen batching (`delivery_service.py`) | Ready (`drivers`: 2, `deliveryrequests`: 30; note 97% of `deliveryrequests` lack `createdAt`) |
| **6. Context-Aware AI Order Assistant** | Implemented & Tested | Prompt-injection guard + tool-grounded synthesis over authorized Node.js context (`assistant_service.py`) | Ready; optional `GEMINI_API_KEY` / `OPENAI_API_KEY` supported in config |
| **Optional: Food Image Intelligence** | Evaluated (Not Implemented) | Deferred | Deferred to avoid modifying existing upload flows and until provider image-tagging workflow is requested |
