from fastapi import APIRouter, Depends, HTTPException, status
from app.core.authentication import verify_internal_api_key
from app.core.config import get_settings
from app.schemas.requests import DeliveryIntelligenceRequest
from app.schemas.responses import DeliveryIntelligenceResponse
from app.services.delivery_service import recommend_deliveries

router = APIRouter(tags=["Delivery Intelligence"])


@router.post("/ai/delivery-recommendations", response_model=DeliveryIntelligenceResponse)
async def get_delivery_recommendations(
    payload: DeliveryIntelligenceRequest,
    _: str = Depends(verify_internal_api_key),
):
    if not get_settings().AI_DELIVERY_INTELLIGENCE_ENABLED:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="AI delivery intelligence module is disabled by feature flag.",
        )
    return recommend_deliveries(payload)
