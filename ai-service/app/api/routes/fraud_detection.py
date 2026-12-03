from fastapi import APIRouter, Depends, HTTPException, status
from app.core.authentication import verify_internal_api_key
from app.core.config import get_settings
from app.schemas.requests import FraudAnalysisRequest
from app.schemas.responses import FraudAnalysisResponse
from app.services.anomaly_service import analyze_anomalies

router = APIRouter(tags=["Fraud Detection"])


@router.post("/ai/fraud-analysis", response_model=FraudAnalysisResponse)
async def run_fraud_analysis(
    payload: FraudAnalysisRequest,
    _: str = Depends(verify_internal_api_key),
):
    if not get_settings().AI_FRAUD_DETECTION_ENABLED:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="AI fraud detection module is disabled by feature flag.",
        )
    return analyze_anomalies(payload)
