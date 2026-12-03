const parseBool = (val, defaultVal = true) => {
  if (val === undefined || val === null || val === '') return defaultVal;
  return String(val).toLowerCase() === 'true';
};

module.exports = {
  aiServiceUrl: process.env.AI_SERVICE_URL || 'http://127.0.0.1:8001',
  aiInternalApiKey: process.env.AI_INTERNAL_API_KEY || 'tiffinlink_internal_ai_key_2026',
  requestTimeoutMs: Number(process.env.AI_REQUEST_TIMEOUT_MS) || 1800,
  circuitBreakerThreshold: 2,
  circuitBreakerCooldownMs: 15000,
  featureFlags: {
    providerMatching: parseBool(process.env.AI_PROVIDER_MATCHING_ENABLED, true),
    mealRecommendations: parseBool(process.env.AI_MEAL_RECOMMENDATIONS_ENABLED, true),
    demandForecasting: parseBool(process.env.AI_DEMAND_FORECASTING_ENABLED, true),
    fraudDetection: parseBool(process.env.AI_FRAUD_DETECTION_ENABLED, true),
    deliveryIntelligence: parseBool(process.env.AI_DELIVERY_INTELLIGENCE_ENABLED, true),
    assistant: parseBool(process.env.AI_ASSISTANT_ENABLED, true)
  }
};
