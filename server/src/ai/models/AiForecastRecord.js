const mongoose = require('mongoose');

const aiForecastRecordSchema = new mongoose.Schema(
  {
    providerId: { type: String, default: 'platform', index: true },
    selectedModel: { type: String, required: true },
    modelVersion: { type: String, default: '1.0.0' },
    historicalOrdersUsed: { type: Number, default: 0 },
    sufficientData: { type: Boolean, default: false },
    recentDailyAverage: { type: Number, default: 0 },
    forecastDailyAverage: { type: Number, default: 0 },
    evaluationMetrics: { type: mongoose.Schema.Types.Mixed, default: {} },
    summary: { type: String, default: '' }
  },
  {
    timestamps: true,
    collection: 'ai_forecast_records'
  }
);

module.exports = mongoose.model('AiForecastRecord', aiForecastRecordSchema);
