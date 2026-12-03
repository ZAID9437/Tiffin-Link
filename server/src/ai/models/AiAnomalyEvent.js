const mongoose = require('mongoose');

const aiAnomalyEventSchema = new mongoose.Schema(
  {
    riskScore: { type: Number, required: true },
    riskCategory: { type: String, required: true, index: true },
    detectionReason: { type: String, required: true },
    eventReference: { type: String, required: true },
    entityId: { type: String, default: '' },
    detector: { type: String, default: 'rule_engine' },
    recommendedReviewAction: { type: String, default: '' },
    reviewStatus: {
      type: String,
      enum: ['pending_review', 'confirmed_risk', 'false_positive', 'dismissed'],
      default: 'pending_review',
      index: true
    },
    reviewedBy: { type: String, default: '' },
    reviewNotes: { type: String, default: '' },
    reviewedAt: { type: Date }
  },
  {
    timestamps: true,
    collection: 'ai_anomaly_events'
  }
);

module.exports = mongoose.model('AiAnomalyEvent', aiAnomalyEventSchema);
