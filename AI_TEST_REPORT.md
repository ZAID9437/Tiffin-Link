# TiffinLink AI Test & Regression Report

## 1. Python AI Service Tests (`pytest`)
- **Command:** `python -m pytest d:\Tiffin-Link-main\ai-service\tests -v`
- **Result:** **8 / 8 PASSED** (23.14s)
  - `test_health_endpoint`: Verified `/ai/health` returns `200 OK` and `healthy`.
  - `test_internal_auth_required`: Verified missing/invalid `X-AI-Internal-Key` returns `401 Unauthorized` and valid key returns `200 OK`.
  - `test_provider_matching_ranking_and_unavailable`: Verified multi-factor ranking, explanation generation, and unavailable provider (`is_orderable: false`) handling.
  - `test_meal_recommendations_cold_start_and_history`: Verified honest cold-start fallback vs personalized TF-IDF history matching.
  - `test_demand_forecasting_insufficient_and_sufficient`: Verified empty/insufficient data warning and 5-day walk-forward forecast generation.
  - `test_fraud_analysis_rules_and_isolation_forest`: Verified rule-based cancellation detection + `IsolationForest` outlier detection.
  - `test_delivery_intelligence_overload_and_batching`: Verified overloaded driver flagging (`active_deliveries >= 3`), driver ranking, and same-kitchen batch suggestions.
  - `test_assistant_prompt_injection_and_grounded_order`: Verified prompt-injection refusal and grounded order status lookup.

## 2. Node.js Integration, Live End-to-End & Regression Tests (`node --test`)
- **Command (Offline AI Fallback + Regression):** `node --test d:\Tiffin-Link-main\server\src\ai\tests\aiIntegration.test.js` -> **3 / 3 PASSED**
- **Command (Live Python FastAPI on 8001 + Node.js + MongoDB):** `uvicorn` + `node --test d:\Tiffin-Link-main\server\src\ai\tests\aiIntegration.test.js` -> **3 / 3 PASSED**
  - Verified existing `GET /`, `GET /api/providers`, and `GET /api/categories` continue working unchanged against live MongoDB (`tiffinlink`).
  - Verified unauthenticated `/api/ai/provider-matching` returns `401` and non-admin `/api/ai/fraud-analysis` returns `403`.
  - Verified `/api/ai/status`, `/api/ai/provider-matching`, `/api/ai/meal-recommendations`, `/api/ai/assistant/query`, and `/api/ai/demand-forecast` work both with live Python AI inference and with graceful non-AI fallback when Python is offline.

## 3. Frontend Production Build (`vite build`)
- **Command:** `npm run build --prefix client`
- **Result:** **PASSED** (`1779 modules transformed`, built in `3.43s`, `dist/` generated cleanly).
