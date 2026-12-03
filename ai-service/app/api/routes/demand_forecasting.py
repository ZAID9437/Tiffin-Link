from fastapi import APIRouter, Depends, HTTPException, status
from app.core.authentication import verify_internal_api_key
from app.core.config import get_settings
from app.schemas.requests import DemandForecastRequest
from app.schemas.responses import DemandForecastResponse
from app.services.forecasting_service import forecast_demand

router = APIRouter(tags=["Demand Forecasting"])


@router.post("/ai/demand-forecast", response_model=DemandForecastResponse)
async def get_demand_forecast(
    payload: DemandForecastRequest,
    _: str = Depends(verify_internal_api_key),
):
    if not get_settings().AI_DEMAND_FORECASTING_ENABLED:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="AI demand forecasting module is disabled by feature flag.",
        )
    return forecast_demand(payload)
