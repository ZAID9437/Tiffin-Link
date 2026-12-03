# TiffinLink AI Intelligence Engine (`ai-service`)

Independent Python/FastAPI microservice providing AI/ML inference for TiffinLink without modifying existing Node.js or MongoDB business ownership.

## Run Locally

```bash
cd ai-service
uvicorn app.main:app --host 127.0.0.1 --port 8001 --reload
```

## Run Tests

```bash
cd ai-service
pytest -v
```
