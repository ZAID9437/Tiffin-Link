from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field


class ScoreBreakdown(BaseModel):
    location_score: float
    preference_score: float
    budget_score: float
    reliability_score: float
    rating_score: float
    prep_score: float
    history_score: float


class RankedProvider(BaseModel):
    provider_id: str
    name: str
    suitability_score: float
    confidence: float
    distance_km: Optional[float] = None
    is_orderable: bool
    breakdown: ScoreBreakdown
    explanation: str
    missing_fields: List[str] = Field(default_factory=list)


class ProviderMatchingResponse(BaseModel):
    model_version: str
    is_cold_start: bool
    total_candidates_evaluated: int
    eligible_count: int
    weights_used: Dict[str, float]
    recommendations: List[RankedProvider]
    warnings: List[str] = Field(default_factory=list)


class RecommendedMeal(BaseModel):
    item_id: str
    provider_id: str
    provider_name: str
    name: str
    category: str
    price: float
    relevance_score: float
    strategy: str
    explanation: str


class MealRecommendationResponse(BaseModel):
    model_version: str
    is_cold_start: bool
    strategy_used: str
    customer_order_count: int
    recommendations: List[RecommendedMeal]
    warnings: List[str] = Field(default_factory=list)


class CategoryForecast(BaseModel):
    category: str
    expected_daily_orders: float
    lower_bound: float
    upper_bound: float


class DailyForecastPoint(BaseModel):
    date: str
    day_of_week: str
    expected_total_orders: float
    expected_lunch_orders: float
    expected_dinner_orders: float
    lower_bound: float
    upper_bound: float


class DemandForecastResponse(BaseModel):
    model_version: str
    selected_model: str
    historical_orders_used: int
    sufficient_data: bool
    insufficient_data_warning: Optional[str] = None
    recent_daily_average: float
    forecast_daily_average: float
    evaluation_metrics: Dict[str, Optional[float]] = Field(default_factory=dict)
    daily_forecasts: List[DailyForecastPoint] = Field(default_factory=list)
    category_breakdown: List[CategoryForecast] = Field(default_factory=list)
    summary: str
    generated_at: str


class FlaggedAnomaly(BaseModel):
    risk_score: float
    risk_category: str
    detection_reason: str
    event_reference: str
    entity_id: str
    timestamp: str
    recommended_review_action: str
    detector: str


class FraudAnalysisResponse(BaseModel):
    model_version: str
    records_analyzed: int
    anomaly_count: int
    flagged_events: List[FlaggedAnomaly] = Field(default_factory=list)
    warnings: List[str] = Field(default_factory=list)


class DriverRecommendation(BaseModel):
    driver_id: str
    name: str
    suitability_score: float
    distance_to_pickup_km: Optional[float] = None
    active_deliveries: int
    is_overloaded: bool
    estimated_total_delivery_min: float
    explanation: str


class BatchSuggestion(BaseModel):
    batch_id: str
    request_ids: List[str]
    provider_id: str
    reason: str


class DeliveryAssignmentPlan(BaseModel):
    request_id: str
    order_id: str
    delay_risk: str
    estimated_delivery_min: float
    recommended_drivers: List[DriverRecommendation] = Field(default_factory=list)


class DeliveryIntelligenceResponse(BaseModel):
    model_version: str
    eta_model_used: str
    overloaded_drivers: List[str] = Field(default_factory=list)
    assignments: List[DeliveryAssignmentPlan] = Field(default_factory=list)
    batch_suggestions: List[BatchSuggestion] = Field(default_factory=list)
    warnings: List[str] = Field(default_factory=list)


class AssistantQueryResponse(BaseModel):
    model_version: str
    intent: str
    answer: str
    grounded_facts: List[str] = Field(default_factory=list)
    data_used: Dict[str, Any] = Field(default_factory=dict)
    requires_confirmation: bool = False
    warnings: List[str] = Field(default_factory=list)
