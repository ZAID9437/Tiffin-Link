from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field


class GeoPoint(BaseModel):
    lat: Optional[float] = None
    lng: Optional[float] = None


class ProviderCandidate(BaseModel):
    provider_id: str
    name: str
    cuisines: str = ""
    tags: List[str] = Field(default_factory=list)
    description: str = ""
    rating: float = 0.0
    avg_prep_time_min: Optional[float] = None
    meal_price: Optional[float] = None
    is_accepting_orders: bool = True
    status: str = "active"
    location: Optional[GeoPoint] = None
    completed_orders: int = 0
    cancelled_orders: int = 0
    total_orders: int = 0
    customer_past_orders_with_provider: int = 0
    customer_avg_rating_for_provider: Optional[float] = None
    menu_categories: List[str] = Field(default_factory=list)


class MatchingWeights(BaseModel):
    location: float = 0.25
    preference: float = 0.20
    budget: float = 0.15
    reliability: float = 0.15
    rating: float = 0.10
    prep: float = 0.10
    history: float = 0.05


class ProviderMatchingRequest(BaseModel):
    customer_id: Optional[str] = None
    customer_location: Optional[GeoPoint] = None
    dietary_preference: str = ""
    preferred_categories: List[str] = Field(default_factory=list)
    budget: Optional[float] = None
    max_distance_km: float = 12.0
    weights: Optional[MatchingWeights] = None
    candidates: List[ProviderCandidate] = Field(default_factory=list)


class MenuItemCandidate(BaseModel):
    item_id: str
    provider_id: str
    provider_name: str = ""
    name: str
    category: str = "General"
    description: str = ""
    price: float = 0.0
    is_available: bool = True
    tags: List[str] = Field(default_factory=list)
    order_count_total: int = 0
    avg_rating: Optional[float] = None


class CustomerOrderHistoryItem(BaseModel):
    order_id: str
    provider_id: str
    tiffin_name: str = ""
    tiffin_category: str = ""
    total_amount: float = 0.0
    status: str = ""
    created_at: Optional[str] = None


class CustomerReviewItem(BaseModel):
    provider_id: str
    tiffin_name: str = ""
    tiffin_category: str = ""
    rating: float
    food_quality_rating: Optional[float] = None


class MealRecommendationRequest(BaseModel):
    customer_id: str
    dietary_preference: str = ""
    spice_level: str = ""
    no_onion_garlic: bool = False
    less_oil: bool = False
    budget: Optional[float] = None
    limit: int = 10
    order_history: List[CustomerOrderHistoryItem] = Field(default_factory=list)
    reviews: List[CustomerReviewItem] = Field(default_factory=list)
    menu_items: List[MenuItemCandidate] = Field(default_factory=list)


class HistoricalOrderRecord(BaseModel):
    order_id: str
    provider_id: str
    tiffin_category: str = ""
    quantity: int = 1
    total_amount: float = 0.0
    status: str = ""
    delivery_slot: str = ""
    created_at: str


class DemandForecastRequest(BaseModel):
    provider_id: Optional[str] = None
    locality: Optional[str] = None
    horizon_days: int = 7
    historical_orders: List[HistoricalOrderRecord] = Field(default_factory=list)


class FraudOrderEvent(BaseModel):
    order_id: str
    customer_id: str = ""
    provider_id: str = ""
    total_amount: float = 0.0
    status: str = ""
    payment_status: str = ""
    created_at: Optional[str] = None


class FraudReviewEvent(BaseModel):
    review_id: str = ""
    customer_id: str = ""
    provider_id: str = ""
    rating: float = 5.0
    created_at: Optional[str] = None


class FraudAnalysisRequest(BaseModel):
    orders: List[FraudOrderEvent] = Field(default_factory=list)
    reviews: List[FraudReviewEvent] = Field(default_factory=list)
    target_user_id: Optional[str] = None


class DeliveryDriverCandidate(BaseModel):
    driver_id: str
    name: str
    status: str = "AVAILABLE"
    active_deliveries: int = 0
    rating: Optional[float] = None
    rating_count: int = 0
    current_location: Optional[GeoPoint] = None
    vehicle_type: str = "Bike"


class PendingDeliveryOrder(BaseModel):
    request_id: str
    order_id: str
    provider_id: str
    pickup_location: Optional[GeoPoint] = None
    dropoff_location: Optional[GeoPoint] = None
    distance_km: Optional[float] = None
    estimated_prep_min: Optional[float] = None


class HistoricalDeliveryRecord(BaseModel):
    distance_km: float = 0.0
    eta_minutes: float = 0.0
    status: str = ""


class DeliveryIntelligenceRequest(BaseModel):
    pending_deliveries: List[PendingDeliveryOrder] = Field(default_factory=list)
    drivers: List[DeliveryDriverCandidate] = Field(default_factory=list)
    historical_deliveries: List[HistoricalDeliveryRecord] = Field(default_factory=list)


class AssistantQueryRequest(BaseModel):
    user_id: str
    role: str = "customer"
    query: str
    context: Dict[str, Any] = Field(default_factory=dict)
