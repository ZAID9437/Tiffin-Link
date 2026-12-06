const express = require('express');
const rateLimit = require('express-rate-limit');
const router = express.Router();
const { protect } = require('../../middleware/authMiddleware');
const { authorizeRoles } = require('../../middleware/roleMiddleware');
const aiController = require('../controllers/aiController');

const aiAssistantLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many AI Assistant requests. Please wait a minute and try again.' }
});

router.get('/status', aiController.getStatus);
router.post('/public/provider-matching', aiController.matchProviders);
router.get('/public/meal-recommendations', aiController.recommendMeals);
router.post('/public/assistant', aiAssistantLimiter, aiController.assistantQuery);
router.post('/provider-matching', protect, aiController.matchProviders);
router.get('/meal-recommendations', protect, aiController.recommendMeals);
router.get('/demand-forecast', protect, authorizeRoles('provider', 'admin'), aiController.demandForecast);
router.post('/fraud-analysis', protect, authorizeRoles('admin'), aiController.analyzeFraud);
router.get('/fraud-alerts', protect, authorizeRoles('admin'), aiController.listFraudAlerts);
router.patch('/fraud-alerts/:id/review', protect, authorizeRoles('admin'), aiController.reviewFraudAlert);
router.get(
  '/delivery-recommendations',
  protect,
  authorizeRoles('admin', 'delivery', 'driver', 'provider'),
  aiController.deliveryRecommendations
);
router.post('/assistant/query', protect, aiAssistantLimiter, aiController.assistantQuery);
router.post('/assistant/reset', protect, aiController.clearAssistantSession);
router.post('/feedback', protect, aiController.submitFeedback);

module.exports = router;
