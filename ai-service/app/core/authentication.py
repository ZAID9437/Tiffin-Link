import hmac
from fastapi import Header, HTTPException, status
from app.core.config import get_settings


async def verify_internal_api_key(
    x_ai_internal_key: str | None = Header(default=None, alias="X-AI-Internal-Key"),
) -> str:
    """Authenticate internal Node.js -> Python AI service requests."""
    settings = get_settings()
    if not x_ai_internal_key or not hmac.compare_digest(
        x_ai_internal_key, settings.AI_INTERNAL_API_KEY
    ):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Unauthorized internal AI service request.",
        )
    return x_ai_internal_key
