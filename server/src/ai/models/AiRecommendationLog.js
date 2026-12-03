const mongoose = require('mongoose');

const aiRecommendationLogSchema = new mongoose.Schema(
  {
    module: {
      type: String,
      enum: ['provider_matching', 'meal_recommendations'],
      required: true,
      index: true
    },
    userId: { type: String, required: true, index: true },
    modelVersion: { type: String, default: '1.0.0' },
    isColdStart: { type: Boolean, default: false },
    fallbackUsed: { type: Boolean, default: false },
    resultCount: { type: Number, default: 0 },
    topRecommendationIds: [{ type: String }]
  },
  {
    timestamps: true,
    collection: 'ai_recommendation_logs'
  }
);

aiRecommendationLogSchema.index({ createdAt: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 30 });

module.exports = mongoose.model('AiRecommendationLog', aiRecommendationLogSchema);
