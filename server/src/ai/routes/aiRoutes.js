const express = require('express');
const router = express.Router();
const { protect } = require('../../middleware/authMiddleware');
const { authorizeRoles } = require('../../middleware/roleMiddleware');
const aiController = require('../controllers/aiController');

router.get('/status', aiController.getStatus);
router.post('/public/provider-matching', aiController.matchProviders);
router.get('/public/meal-recommendations', aiController.recommendMeals);
router.post('/public/assistant', aiController.assistantQuery);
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
router.post('/assistant/query', protect, aiController.assistantQuery);
router.post('/feedback', protect, aiController.submitFeedback);

module.exports = router;
