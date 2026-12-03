from fastapi import APIRouter, Depends, HTTPException, status
from app.core.authentication import verify_internal_api_key
from app.core.config import get_settings
from app.schemas.requests import ProviderMatchingRequest
from app.schemas.responses import ProviderMatchingResponse
from app.services.matching_service import rank_providers

router = APIRouter(tags=["Provider Matching"])


@router.post("/ai/provider-matching", response_model=ProviderMatchingResponse)
async def match_providers(
    payload: ProviderMatchingRequest,
    _: str = Depends(verify_internal_api_key),
):
    if not get_settings().AI_PROVIDER_MATCHING_ENABLED:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="AI provider matching module is disabled by feature flag.",
        )
    return rank_providers(payload)
