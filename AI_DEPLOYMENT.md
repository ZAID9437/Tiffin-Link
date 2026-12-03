# TiffinLink AI Deployment Guide

## 1. Environment Variables
### Python AI Service (`ai-service/.env`)
Copy `ai-service/.env.example` to `ai-service/.env`:
- `AI_SERVICE_HOST=127.0.0.1`
- `AI_SERVICE_PORT=8001`
- `AI_INTERNAL_API_KEY=<shared-internal-secret>`
- Independent feature flags: `AI_PROVIDER_MATCHING_ENABLED`, `AI_MEAL_RECOMMENDATIONS_ENABLED`, `AI_DEMAND_FORECASTING_ENABLED`, `AI_FRAUD_DETECTION_ENABLED`, `AI_DELIVERY_INTELLIGENCE_ENABLED`, `AI_ASSISTANT_ENABLED`.

### Node.js Backend (`.env`)
Optional overrides (safe defaults exist in `server/src/ai/config/aiConfig.js`):
- `AI_SERVICE_URL=http://127.0.0.1:8001`
- `AI_INTERNAL_API_KEY=<same-shared-internal-secret>`
- `AI_REQUEST_TIMEOUT_MS=4500`

## 2. Running the Services
1. **Start Python AI Service:**
   ```bash
   cd ai-service
   python -m uvicorn app.main:app --host 127.0.0.1 --port 8001
   ```
2. **Start Existing Node.js Backend:**
   ```bash
   npm run dev --prefix server
   ```
3. **Start Existing React Frontend:**
   ```bash
   npm run dev --prefix client
   ```

## 3. Graceful Degradation
If the Python AI service is stopped or unreachable, Node.js opens its circuit breaker after 3 failures (30s cooldown) and returns clearly labeled non-AI fallbacks (`fallback_used: true`) without interrupting ordering, payments, or delivery workflows.
