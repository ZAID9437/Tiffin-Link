from datetime import datetime, timezone
from fastapi import Depends, FastAPI
from app.api.routes import (
    assistant,
    delivery_intelligence,
    demand_forecasting,
    fraud_detection,
    meal_recommendations,
    provider_matching,
)
from app.core.authentication import verify_internal_api_key
from app.core.config import get_settings
from app.core.logging import logger

settings = get_settings()

app = FastAPI(
    title="TiffinLink AI Intelligence Engine",
    version=settings.AI_MODEL_VERSION,
    description="Independent Python/FastAPI AI & ML service for TiffinLink.",
)

app.include_router(provider_matching.router)
app.include_router(meal_recommendations.router)
app.include_router(demand_forecasting.router)
app.include_router(fraud_detection.router)
app.include_router(delivery_intelligence.router)
app.include_router(assistant.router)


@app.get("/ai/health")
async def health_check():
    return {
        "status": "healthy",
        "service": "tiffinlink-ai-engine",
        "version": settings.AI_MODEL_VERSION,
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }


@app.get("/ai/model-status")
async def model_status(_: str = Depends(verify_internal_api_key)):
    return {
        "version": settings.AI_MODEL_VERSION,
        "modules": {
            "provider_matching": {
                "enabled": settings.AI_PROVIDER_MATCHING_ENABLED,
                "approach": "configurable_multi_factor_weighted_scoring",
            },
            "meal_recommendations": {
                "enabled": settings.AI_MEAL_RECOMMENDATIONS_ENABLED,
                "approach": "tfidf_content_based_with_cold_start_fallback",
            },
            "demand_forecasting": {
                "enabled": settings.AI_DEMAND_FORECASTING_ENABLED,
                "approach": "walk_forward_evaluated_baseline_and_random_forest",
            },
            "fraud_detection": {
                "enabled": settings.AI_FRAUD_DETECTION_ENABLED,
                "approach": "rule_engine_plus_isolation_forest",
            },
            "delivery_intelligence": {
                "enabled": settings.AI_DELIVERY_INTELLIGENCE_ENABLED,
                "approach": "linear_regression_eta_and_workload_scoring",
            },
            "assistant": {
                "enabled": settings.AI_ASSISTANT_ENABLED,
                "approach": "authorized_context_grounded_synthesis",
            },
        },
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }


logger.info("TiffinLink AI Intelligence Engine initialized (v%s)", settings.AI_MODEL_VERSION)
