# TiffinLink AI Security & Privacy Controls

1. **Authentication & RBAC Enforcement:**
   - All `/api/ai/*` endpoints (except `GET /api/ai/status`) require valid JWT/Session authentication via existing `protect` middleware.
   - Provider demand forecasts require `provider` or `admin` role; fraud analysis and review actions require `admin` role; delivery recommendations require `admin`, `delivery`, `driver`, or `provider` role.
   - Providers querying `/api/ai/demand-forecast` are scoped strictly to `req.providerId`.
2. **Internal Service Authentication:**
   - Python FastAPI endpoints validate `X-AI-Internal-Key` using constant-time `hmac.compare_digest` (`app/core/authentication.py`).
   - Python AI service is bound to `127.0.0.1:8001` by default and never exposed directly to the public internet.
3. **No Direct Database Access from AI Layer:**
   - Python has no MongoDB connection string and never reads or mutates MongoDB directly.
4. **Prompt Injection & Safe Assistant Guardrails:**
   - `assistant_service.py` screens queries for prompt-injection patterns (`ignore previous instructions`, `system prompt`, `dump database`, `bypass auth`, `db.collection`) and refuses safely.
   - Assistant answers only from authorized context passed by Node.js and sets `requires_confirmation: true` for sensitive actions like cancellations/refunds.
5. **No Automated Punitive Decisions:**
   - Fraud detection only creates `pending_review` records in `ai_anomaly_events` for authorized human review; it never bans users, suspends providers, or rejects payments.
6. **Log Retention:**
   - `ai_recommendation_logs` includes a 30-day MongoDB TTL index (`expireAfterSeconds: 2592000`).
