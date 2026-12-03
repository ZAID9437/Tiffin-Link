import os
from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(__file__))), ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    AI_SERVICE_HOST: str = "127.0.0.1"
    AI_SERVICE_PORT: int = 8001
    AI_INTERNAL_API_KEY: str = "tiffinlink_internal_ai_key_2026"
    AI_LOG_LEVEL: str = "INFO"
    AI_MODEL_VERSION: str = "1.0.0"

    # Independent Feature Flags
    AI_PROVIDER_MATCHING_ENABLED: bool = True
    AI_MEAL_RECOMMENDATIONS_ENABLED: bool = True
    AI_DEMAND_FORECASTING_ENABLED: bool = True
    AI_FRAUD_DETECTION_ENABLED: bool = True
    AI_DELIVERY_INTELLIGENCE_ENABLED: bool = True
    AI_ASSISTANT_ENABLED: bool = True

    GEMINI_API_KEY: str = ""
    OPENAI_API_KEY: str = ""

    # Configurable Provider Matching Weights (Sum = 1.0)
    MATCH_WEIGHT_LOCATION: float = 0.25
    MATCH_WEIGHT_PREFERENCE: float = 0.20
    MATCH_WEIGHT_BUDGET: float = 0.15
    MATCH_WEIGHT_RELIABILITY: float = 0.15
    MATCH_WEIGHT_RATING: float = 0.10
    MATCH_WEIGHT_PREP: float = 0.10
    MATCH_WEIGHT_HISTORY: float = 0.05


@lru_cache()
def get_settings() -> Settings:
    return Settings()
