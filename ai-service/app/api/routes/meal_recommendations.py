from fastapi import APIRouter, Depends, HTTPException, status
from app.core.authentication import verify_internal_api_key
from app.core.config import get_settings
from app.schemas.requests import MealRecommendationRequest
from app.schemas.responses import MealRecommendationResponse
from app.services.recommendation_service import recommend_meals

router = APIRouter(tags=["Meal Recommendations"])


@router.post("/ai/meal-recommendations", response_model=MealRecommendationResponse)
async def get_meal_recommendations(
    payload: MealRecommendationRequest,
    _: str = Depends(verify_internal_api_key),
):
    if not get_settings().AI_MEAL_RECOMMENDATIONS_ENABLED:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="AI meal recommendations module is disabled by feature flag.",
        )
    return recommend_meals(payload)
