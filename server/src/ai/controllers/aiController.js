const aiConfig = require('../config/aiConfig');
const { isCircuitOpen, requestAiService } = require('../clients/aiServiceClient');
const AiAnomalyEvent = require('../models/AiAnomalyEvent');
const AiFeedbackRecord = require('../models/AiFeedbackRecord');
const orchestration = require('../services/aiOrchestrationService');

const getStatus = async (req, res) => {
  const health = await requestAiService('/ai/health', { method: 'GET' });
  res.json({
    success: true,
    aiServiceReachable: Boolean(health.ok),
    circuitBreakerOpen: isCircuitOpen(),
    featureFlags: aiConfig.featureFlags,
    aiHealth: health.ok ? health.data : null
  });
};

const matchProviders = async (req, res, next) => {
  try {
    const result = await orchestration.getSmartProviderMatches({
      user: req.user,
      queryParams: req.body || {}
    });
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
};

const recommendMeals = async (req, res, next) => {
  try {
    const result = await orchestration.getPersonalizedMealRecommendations({
      user: req.user,
      limit: req.query.limit,
      budget: req.query.budget
    });
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
};

const demandForecast = async (req, res, next) => {
  try {
    const requestedProviderId = req.user.role === 'provider'
      ? req.providerId
      : (req.query.providerId || null);

    const result = await orchestration.getDemandForecast({
      providerId: requestedProviderId,
      horizonDays: req.query.horizonDays || 7
    });
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
};

const analyzeFraud = async (req, res, next) => {
  try {
    const result = await orchestration.runFraudAnalysis();
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
};

const listFraudAlerts = async (req, res, next) => {
  try {
    const alerts = await AiAnomalyEvent.find({}).sort({ createdAt: -1 }).limit(50).lean();
    res.json({ success: true, data: alerts });
  } catch (err) {
    next(err);
  }
};

const reviewFraudAlert = async (req, res, next) => {
  try {
    const { reviewStatus, reviewNotes } = req.body || {};
    const allowed = ['confirmed_risk', 'false_positive', 'dismissed', 'pending_review'];
    if (!allowed.includes(reviewStatus)) {
      return res.status(400).json({ success: false, message: 'Invalid reviewStatus value.' });
    }
    const updated = await AiAnomalyEvent.findByIdAndUpdate(
      req.params.id,
      {
        $set: {
          reviewStatus,
          reviewNotes: reviewNotes || '',
          reviewedBy: req.user?._id?.toString() || 'admin',
          reviewedAt: new Date()
        }
      },
      { new: true }
    );
    if (!updated) {
      return res.status(404).json({ success: false, message: 'AI anomaly event not found.' });
    }
    res.json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
};

const deliveryRecommendations = async (req, res, next) => {
  try {
    const result = await orchestration.getDeliveryRecommendations();
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
};

const assistantQuery = async (req, res, next) => {
  try {
    const query = String(req.body?.query || '').trim();
    if (!query) {
      return res.status(400).json({ success: false, message: 'Query text is required.' });
    }
    const rawLoc = req.body?.location;
    const location =
      rawLoc && typeof rawLoc === 'object' && rawLoc.lat !== undefined && rawLoc.lng !== undefined
        ? { lat: Number(rawLoc.lat), lng: Number(rawLoc.lng) }
        : null;
    const result = await orchestration.queryOrderAssistant({
      user: req.user || null,
      providerId: req.providerId || null,
      driverId: req.driverId || null,
      location,
      query
    });
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
};

const clearAssistantSession = async (req, res) => {
  if (req.user?._id) {
    const { normalizeRole } = require('../services/assistantService');
    orchestration.clearAssistantSession(req.user._id.toString(), normalizeRole(req.user.role));
  }
  res.json({ success: true, message: 'Assistant session cleared.' });
};

const submitFeedback = async (req, res, next) => {
  try {
    const { module, targetId, helpful, comment } = req.body || {};
    if (!module || !targetId || typeof helpful !== 'boolean') {
      return res.status(400).json({ success: false, message: 'module, targetId, and helpful(boolean) are required.' });
    }
    const record = await AiFeedbackRecord.create({
      userId: req.user._id.toString(),
      module,
      targetId,
      helpful,
      comment: comment || ''
    });
    res.status(201).json({ success: true, data: record });
  } catch (err) {
    next(err);
  }
};

module.exports = {
  getStatus,
  matchProviders,
  recommendMeals,
  demandForecast,
  analyzeFraud,
  listFraudAlerts,
  reviewFraudAlert,
  deliveryRecommendations,
  assistantQuery,
  clearAssistantSession,
  submitFeedback
};
