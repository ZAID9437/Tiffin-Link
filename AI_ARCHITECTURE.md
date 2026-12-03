# TiffinLink AI Intelligence Engine — Architecture

## 1. Overview
The **TiffinLink AI Intelligence Engine** is an independent, additive Python (FastAPI + scikit-learn) microservice that integrates with the existing Node.js/Express backend and React 19 frontend without modifying or replacing any core marketplace workflow.

## 2. System Topology
```
React 19 Frontend (Additive AI Components)
        │  JWT / Cookie Auth
        ▼
Node.js + Express Backend (/api/ai/*)
  ├─ Authenticates user & enforces RBAC (protect + authorizeRoles)
  ├─ Reads authoritative MongoDB collections (Provider, Order, TiffinItem, Review, Driver, DeliveryRequest)
  ├─ Applies circuit breaker, timeout (4.5s), retry, and feature flags
  └─ Calls Python AI Service via X-AI-Internal-Key
        │
        ▼
Python FastAPI AI Service (ai-service/, port 8001)
  ├─ Smart Provider Matching (weighted multi-factor scoring)
  ├─ Personalised Meal Recommendations (TF-IDF + cold-start hybrid)
  ├─ Demand Forecasting (Moving Avg / Exp Smoothing / Random Forest)
  ├─ Fraud & Anomaly Detection (Rule engine + Isolation Forest)
  ├─ Delivery Intelligence (LinearRegression ETA + workload & batching)
  └─ Context-Aware AI Order Assistant (authorized context synthesis)
```

## 3. Ownership & Isolation Boundaries
- **Node.js remains authoritative:** All business rules, order creation, payments, and delivery state transitions stay in Node.js.
- **Python never accesses MongoDB directly:** All data is fetched, authorized, and sanitized by Node.js before being sent to Python.
- **Additive MongoDB collections:** `ai_recommendation_logs`, `ai_forecast_records`, `ai_anomaly_events`, and `ai_feedback_records` store AI outputs separately from existing collections.
