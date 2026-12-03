const mongoose = require('mongoose');

const aiFeedbackRecordSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true, index: true },
    module: { type: String, required: true },
    targetId: { type: String, required: true },
    helpful: { type: Boolean, required: true },
    comment: { type: String, default: '' }
  },
  {
    timestamps: true,
    collection: 'ai_feedback_records'
  }
);

module.exports = mongoose.model('AiFeedbackRecord', aiFeedbackRecordSchema);
