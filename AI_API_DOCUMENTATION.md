# TiffinLink AI API Documentation

## 1. Node.js Public/Authenticated Endpoints (`/api/ai/*`)
Mounted additively in `server/src/routes/index.js` via `server/src/ai/routes/aiRoutes.js`.

- `GET /api/ai/status` — Returns AI service reachability, circuit-breaker state, and independent feature flags.
- `POST /api/ai/provider-matching` (`protect`) — Ranks active providers using real MongoDB records and optional `dietary`, `budget`, `lat`, `lng`, `maxDistanceKm`, and `weights`.
- `GET /api/ai/meal-recommendations?limit=6&budget=` (`protect`) — Returns personalized or cold-start meal recommendations.
- `GET /api/ai/demand-forecast?horizonDays=7&providerId=` (`protect`, `authorizeRoles('provider','admin')`) — Returns daily lunch/dinner demand forecast, prediction intervals, and selected model.
- `POST /api/ai/fraud-analysis` (`protect`, `authorizeRoles('admin')`) — Runs anomaly detection and persists pending human-review events in `ai_anomaly_events`.
- `GET /api/ai/fraud-alerts` (`protect`, `authorizeRoles('admin')`) — Lists flagged anomaly events.
- `PATCH /api/ai/fraud-alerts/:id/review` (`protect`, `authorizeRoles('admin')`) — Records human review (`confirmed_risk`, `false_positive`, `dismissed`).
- `GET /api/ai/delivery-recommendations` (`protect`, `authorizeRoles('admin','delivery','driver','provider')`) — Returns driver assignment recommendations, overload flags, and batch suggestions.
- `POST /api/ai/assistant/query` (`protect`) — Answers customer/provider queries strictly from authorized backend context.
- `POST /api/ai/feedback` (`protect`) — Records user helpfulness feedback into `ai_feedback_records`.

## 2. Internal Python FastAPI Endpoints (`http://127.0.0.1:8001/ai/*`)
All `/ai/*` endpoints (except `GET /ai/health`) require header `X-AI-Internal-Key`:
- `GET /ai/health`
- `GET /ai/model-status`
- `POST /ai/provider-matching`
- `POST /ai/meal-recommendations`
- `POST /ai/demand-forecast`
- `POST /ai/fraud-analysis`
- `POST /ai/delivery-recommendations`
- `POST /ai/assistant/query`
