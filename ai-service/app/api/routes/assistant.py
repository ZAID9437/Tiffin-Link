from fastapi import APIRouter, Depends, HTTPException, status
from app.core.authentication import verify_internal_api_key
from app.core.config import get_settings
from app.schemas.requests import AssistantQueryRequest
from app.schemas.responses import AssistantQueryResponse
from app.services.assistant_service import answer_assistant_query

router = APIRouter(tags=["Order Assistant"])


@router.post("/ai/assistant/query", response_model=AssistantQueryResponse)
async def query_assistant(
    payload: AssistantQueryRequest,
    _: str = Depends(verify_internal_api_key),
):
    if not get_settings().AI_ASSISTANT_ENABLED:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="AI assistant module is disabled by feature flag.",
        )
    return answer_assistant_query(payload)
