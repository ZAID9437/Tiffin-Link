const Provider = require('../../models/Provider');
const Order = require('../../models/Order');
const TiffinItem = require('../../models/TiffinItem');
const Review = require('../../models/Review');
const DeliveryRequest = require('../../models/DeliveryRequest');
const Driver = require('../../models/Driver');
const { getIO } = require('../../services/socketService');

const aiConfig = require('../config/aiConfig');
const { requestAiService } = require('../clients/aiServiceClient');
const AiRecommendationLog = require('../models/AiRecommendationLog');
const AiForecastRecord = require('../models/AiForecastRecord');
const AiAnomalyEvent = require('../models/AiAnomalyEvent');

const parsePrepMinutes = (raw) => {
  if (!raw) return null;
  const num = parseInt(String(raw).replace(/\D/g, ''), 10);
  return Number.isFinite(num) && num > 0 ? num : null;
};

const extractProviderLatLng = (provider) => {
  if (provider.address && typeof provider.address.lat === 'number' && typeof provider.address.lng === 'number') {
    return { lat: provider.address.lat, lng: provider.address.lng };
  }
  if (Array.isArray(provider.location?.coordinates) && provider.location.coordinates.length === 2) {
    return { lat: provider.location.coordinates[1], lng: provider.location.coordinates[0] };
  }
  return null;
};

const emitAiEventToRoom = (room, eventName, payload) => {
  try {
    const io = getIO();
    if (io && room) {
      io.to(room).emit(eventName, payload);
    }
  } catch {
    // Socket emission is best-effort and must never break REST responses
  }
};

const getSmartProviderMatches = async ({ user, queryParams = {} }) => {
  const userId = user?._id?.toString() || 'guest';
  const providers = await Provider.find({ status: 'active' }).lean();
  const tiffinItems = await TiffinItem.find({ isAvailable: true }).lean();
  const orders = await Order.find({}).select('providerId customerId status').lean();
  const userReviews = user?._id
    ? await Review.find({ customerId: userId }).select('providerId rating').lean()
    : [];

  const menuCategoriesByProv = new Map();
  for (const item of tiffinItems) {
    const pid = String(item.providerId);
    if (!menuCategoriesByProv.has(pid)) menuCategoriesByProv.set(pid, new Set());
    if (item.category) menuCategoriesByProv.get(pid).add(item.category);
  }

  const orderStatsByProv = new Map();
  const userPastByProv = new Map();
  for (const ord of orders) {
    const pid = String(ord.providerId);
    if (!orderStatsByProv.has(pid)) {
      orderStatsByProv.set(pid, { total: 0, completed: 0, cancelled: 0 });
    }
    const stat = orderStatsByProv.get(pid);
    stat.total += 1;
    const st = String(ord.status || '').toLowerCase();
    if (st === 'completed' || st === 'delivered') stat.completed += 1;
    if (st === 'cancelled' || st === 'rejected') stat.cancelled += 1;

    if (user?._id && String(ord.customerId) === userId) {
      userPastByProv.set(pid, (userPastByProv.get(pid) || 0) + 1);
    }
  }

  const userRatingByProv = new Map();
  for (const rev of userReviews) {
    const pid = String(rev.providerId);
    if (!userRatingByProv.has(pid)) userRatingByProv.set(pid, []);
    userRatingByProv.get(pid).push(Number(rev.rating));
  }

  const candidates = providers.map((p) => {
    const pid = p._id.toString();
    const stat = orderStatsByProv.get(pid) || { total: 0, completed: 0, cancelled: 0 };
    const ratings = userRatingByProv.get(pid) || [];
    const avgUserRating = ratings.length
      ? ratings.reduce((a, b) => a + b, 0) / ratings.length
      : null;

    return {
      provider_id: pid,
      name: p.businessName || p.name,
      cuisines: p.cuisines || '',
      tags: Array.isArray(p.tags) ? p.tags : [],
      description: p.description || '',
      rating: Number(p.rating) || 0,
      avg_prep_time_min: parsePrepMinutes(p.avgPrepTime || p.mealPrepTime),
      meal_price: Number(p.mealPrice || p.price) || null,
      is_accepting_orders: p.isAcceptingOrders !== false,
      status: p.status || 'active',
      location: extractProviderLatLng(p),
      completed_orders: stat.completed,
      cancelled_orders: stat.cancelled,
      total_orders: stat.total,
      customer_past_orders_with_provider: userPastByProv.get(pid) || 0,
      customer_avg_rating_for_provider: avgUserRating,
      menu_categories: Array.from(menuCategoriesByProv.get(pid) || [])
    };
  });

  const savedAddr = Array.isArray(user?.savedAddresses)
    ? user.savedAddresses.find((a) => a.isDefault) || user.savedAddresses[0]
    : null;
  const customerLocation = queryParams.lat && queryParams.lng
    ? { lat: Number(queryParams.lat), lng: Number(queryParams.lng) }
    : savedAddr?.lat && savedAddr?.lng
      ? { lat: savedAddr.lat, lng: savedAddr.lng }
      : user?.currentLocation?.latitude && user?.currentLocation?.longitude
        ? { lat: user.currentLocation.latitude, lng: user.currentLocation.longitude }
        : null;

  const payload = {
    customer_id: userId,
    customer_location: customerLocation,
    dietary_preference: queryParams.dietary || user?.preferences?.dietary || '',
    preferred_categories: Array.isArray(queryParams.categories) ? queryParams.categories : [],
    budget: queryParams.budget ? Number(queryParams.budget) : null,
    max_distance_km: queryParams.maxDistanceKm ? Number(queryParams.maxDistanceKm) : 12.0,
    weights: queryParams.weights || null,
    candidates
  };

  if (!aiConfig.featureFlags.providerMatching) {
    return buildFallbackProviderResult(candidates, 'AI provider matching disabled by feature flag.');
  }

  const aiRes = await requestAiService('/ai/provider-matching', { method: 'POST', body: payload });
  if (!aiRes.ok) {
    return buildFallbackProviderResult(candidates, `AI service unavailable (${aiRes.reason}); showing non-AI active provider order.`);
  }

  const result = aiRes.data;
  await AiRecommendationLog.create({
    module: 'provider_matching',
    userId,
    modelVersion: result.model_version,
    isColdStart: result.is_cold_start,
    fallbackUsed: false,
    resultCount: result.recommendations?.length || 0,
    topRecommendationIds: (result.recommendations || []).slice(0, 5).map((r) => r.provider_id)
  }).catch(() => {});

  if (user?._id) {
    emitAiEventToRoom(`customer:${userId}`, 'ai.recommendations.updated', {
      module: 'provider_matching',
      count: result.recommendations?.length || 0
    });
  }

  return { ...result, fallback_used: false };
};

const buildFallbackProviderResult = (candidates, reason) => {
  const sorted = [...candidates].sort((a, b) => {
    if (a.is_accepting_orders !== b.is_accepting_orders) return a.is_accepting_orders ? -1 : 1;
    return (b.rating || 0) - (a.rating || 0);
  });
  return {
    model_version: 'non-ai-fallback',
    is_cold_start: true,
    fallback_used: true,
    total_candidates_evaluated: candidates.length,
    eligible_count: candidates.filter((c) => c.is_accepting_orders).length,
    weights_used: {},
    recommendations: sorted.map((c) => ({
      provider_id: c.provider_id,
      name: c.name,
      suitability_score: Math.round((c.rating || 3.5) * 20),
      confidence: 0.4,
      distance_km: null,
      is_orderable: c.is_accepting_orders,
      breakdown: null,
      explanation: 'Top-rated active kitchen currently accepting orders.',
      missing_fields: []
    })),
    warnings: [reason]
  };
};

const getPersonalizedMealRecommendations = async ({ user, limit = 10, budget = null }) => {
  const userId = user?._id?.toString();
  const [items, providers, allOrders, customerOrders, customerReviews] = await Promise.all([
    TiffinItem.find({ isAvailable: true }).lean(),
    Provider.find({ status: 'active', isAcceptingOrders: { $ne: false } }).select('name businessName tags').lean(),
    Order.find({}).select('tiffinName items').lean(),
    userId ? Order.find({ customerId: userId }).sort({ createdAt: -1 }).limit(30).lean() : [],
    userId ? Review.find({ customerId: userId }).lean() : []
  ]);

  const providerMap = new Map(providers.map((p) => [p._id.toString(), p]));
  const itemPopularity = new Map();
  for (const ord of allOrders) {
    if (ord.tiffinName) {
      itemPopularity.set(ord.tiffinName, (itemPopularity.get(ord.tiffinName) || 0) + 1);
    }
    if (Array.isArray(ord.items)) {
      for (const it of ord.items) {
        if (it.name) itemPopularity.set(it.name, (itemPopularity.get(it.name) || 0) + 1);
      }
    }
  }

  const menuItems = items
    .filter((it) => providerMap.has(String(it.providerId)))
    .map((it) => {
      const prov = providerMap.get(String(it.providerId));
      return {
        item_id: it._id.toString(),
        provider_id: String(it.providerId),
        provider_name: prov?.businessName || prov?.name || 'Local Kitchen',
        name: it.name,
        category: it.category || 'General',
        description: it.description || '',
        price: Number(it.price || it.unitPrice || 0),
        is_available: it.isAvailable !== false,
        tags: Array.isArray(prov?.tags) ? prov.tags : [],
        order_count_total: itemPopularity.get(it.name) || 0
      };
    });

  if (!aiConfig.featureFlags.mealRecommendations) {
    return {
      model_version: 'non-ai-fallback',
      is_cold_start: customerOrders.length === 0,
      fallback_used: true,
      strategy_used: 'feature_flag_disabled_fallback',
      customer_order_count: customerOrders.length,
      recommendations: menuItems.slice(0, limit).map((m) => ({
        ...m,
        relevance_score: 50,
        strategy: 'non_ai_catalog_order',
        explanation: 'Non-AI fallback: active marketplace menu item.'
      })),
      warnings: ['AI meal recommendations disabled by feature flag.']
    };
  }

  const payload = {
    customer_id: userId || 'guest',
    dietary_preference: user?.preferences?.dietary || '',
    spice_level: user?.preferences?.spiceLevel || '',
    no_onion_garlic: Boolean(user?.preferences?.noOnionGarlic),
    less_oil: Boolean(user?.preferences?.lessOil),
    budget: budget ? Number(budget) : null,
    limit: Number(limit) || 10,
    order_history: customerOrders.map((o) => ({
      order_id: o.orderId,
      provider_id: o.providerId,
      tiffin_name: o.tiffinName || '',
      tiffin_category: o.tiffinCategory || '',
      total_amount: Number(o.totalAmount || 0),
      status: o.status || '',
      created_at: o.createdAt ? new Date(o.createdAt).toISOString() : null
    })),
    reviews: customerReviews.map((r) => ({
      provider_id: r.providerId,
      tiffin_name: r.tiffinName || '',
      tiffin_category: r.tiffinCategory || '',
      rating: Number(r.rating || 5),
      food_quality_rating: Number(r.foodQualityRating || r.rating || 5)
    })),
    menu_items: menuItems
  };

  const aiRes = await requestAiService('/ai/meal-recommendations', { method: 'POST', body: payload });
  if (!aiRes.ok) {
    return {
      model_version: 'non-ai-fallback',
      is_cold_start: customerOrders.length === 0,
      fallback_used: true,
      strategy_used: 'service_unavailable_fallback',
      customer_order_count: customerOrders.length,
      recommendations: menuItems.slice(0, limit).map((m) => ({
        ...m,
        relevance_score: 50,
        strategy: 'non_ai_popularity_fallback',
        explanation: `Popular choice in ${m.category}.`
      })),
      warnings: [`AI service unavailable (${aiRes.reason}).`]
    };
  }

  const result = aiRes.data;
  await AiRecommendationLog.create({
    module: 'meal_recommendations',
    userId: userId || 'guest',
    modelVersion: result.model_version,
    isColdStart: result.is_cold_start,
    fallbackUsed: false,
    resultCount: result.recommendations?.length || 0,
    topRecommendationIds: (result.recommendations || []).slice(0, 5).map((r) => r.item_id)
  }).catch(() => {});

  return { ...result, fallback_used: false };
};

const getDemandForecast = async ({ providerId = null, horizonDays = 7 }) => {
  const filter = providerId ? { providerId: String(providerId) } : {};
  const orders = await Order.find(filter)
    .select('orderId providerId tiffinCategory quantity totalAmount status deliverySlot createdAt')
    .sort({ createdAt: 1 })
    .lean();

  if (!aiConfig.featureFlags.demandForecasting) {
    return {
      model_version: 'non-ai-fallback',
      fallback_used: true,
      selected_model: 'disabled',
      historical_orders_used: orders.length,
      sufficient_data: false,
      insufficient_data_warning: 'Demand forecasting disabled by feature flag.',
      recent_daily_average: 0,
      forecast_daily_average: 0,
      daily_forecasts: [],
      category_breakdown: [],
      summary: 'AI demand forecasting is currently disabled.'
    };
  }

  const payload = {
    provider_id: providerId ? String(providerId) : null,
    horizon_days: Number(horizonDays) || 7,
    historical_orders: orders
      .filter((o) => o.createdAt)
      .map((o) => ({
        order_id: o.orderId,
        provider_id: o.providerId,
        tiffin_category: o.tiffinCategory || '',
        quantity: Number(o.quantity || 1),
        total_amount: Number(o.totalAmount || 0),
        status: o.status || '',
        delivery_slot: o.deliverySlot || '',
        created_at: new Date(o.createdAt).toISOString()
      }))
  };

  const aiRes = await requestAiService('/ai/demand-forecast', { method: 'POST', body: payload });
  if (!aiRes.ok) {
    return {
      model_version: 'non-ai-fallback',
      fallback_used: true,
      selected_model: 'unavailable',
      historical_orders_used: orders.length,
      sufficient_data: false,
      insufficient_data_warning: `AI service unavailable (${aiRes.reason}).`,
      recent_daily_average: 0,
      forecast_daily_average: 0,
      daily_forecasts: [],
      category_breakdown: [],
      summary: 'AI demand forecasting service is temporarily unavailable.'
    };
  }

  const result = aiRes.data;
  await AiForecastRecord.create({
    providerId: providerId ? String(providerId) : 'platform',
    selectedModel: result.selected_model,
    modelVersion: result.model_version,
    historicalOrdersUsed: result.historical_orders_used,
    sufficientData: result.sufficient_data,
    recentDailyAverage: result.recent_daily_average,
    forecastDailyAverage: result.forecast_daily_average,
    evaluationMetrics: result.evaluation_metrics || {},
    summary: result.summary
  }).catch(() => {});

  if (providerId) {
    emitAiEventToRoom(`provider:${providerId}`, 'ai.demand.forecast.updated', {
      providerId,
      selectedModel: result.selected_model,
      forecastDailyAverage: result.forecast_daily_average
    });
  }

  return { ...result, fallback_used: false };
};

const runFraudAnalysis = async () => {
  if (!aiConfig.featureFlags.fraudDetection) {
    return {
      model_version: 'non-ai-fallback',
      fallback_used: true,
      records_analyzed: 0,
      anomaly_count: 0,
      flagged_events: [],
      warnings: ['AI fraud detection disabled by feature flag.']
    };
  }

  const [orders, reviews] = await Promise.all([
    Order.find({}).select('orderId customerId providerId totalAmount status paymentStatus createdAt').lean(),
    Review.find({}).select('_id customerId providerId rating createdAt').lean()
  ]);

  const payload = {
    orders: orders.map((o) => ({
      order_id: o.orderId,
      customer_id: o.customerId || '',
      provider_id: o.providerId || '',
      total_amount: Number(o.totalAmount || 0),
      status: o.status || '',
      payment_status: o.paymentStatus || '',
      created_at: o.createdAt ? new Date(o.createdAt).toISOString() : null
    })),
    reviews: reviews.map((r) => ({
      review_id: r._id.toString(),
      customer_id: r.customerId || '',
      provider_id: r.providerId || '',
      rating: Number(r.rating || 5),
      created_at: r.createdAt ? new Date(r.createdAt).toISOString() : null
    }))
  };

  const aiRes = await requestAiService('/ai/fraud-analysis', { method: 'POST', body: payload });
  if (!aiRes.ok) {
    return {
      model_version: 'non-ai-fallback',
      fallback_used: true,
      records_analyzed: orders.length + reviews.length,
      anomaly_count: 0,
      flagged_events: [],
      warnings: [`AI service unavailable (${aiRes.reason}).`]
    };
  }

  const result = aiRes.data;
  for (const ev of result.flagged_events || []) {
    await AiAnomalyEvent.findOneAndUpdate(
      { eventReference: ev.event_reference, riskCategory: ev.risk_category },
      {
        $setOnInsert: {
          riskScore: ev.risk_score,
          riskCategory: ev.risk_category,
          detectionReason: ev.detection_reason,
          eventReference: ev.event_reference,
          entityId: ev.entity_id,
          detector: ev.detector,
          recommendedReviewAction: ev.recommended_review_action,
          reviewStatus: 'pending_review'
        }
      },
      { upsert: true, new: true }
    ).catch(() => {});
  }

  return { ...result, fallback_used: false };
};

const getDeliveryRecommendations = async () => {
  if (!aiConfig.featureFlags.deliveryIntelligence) {
    return {
      model_version: 'non-ai-fallback',
      fallback_used: true,
      eta_model_used: 'disabled',
      overloaded_drivers: [],
      assignments: [],
      batch_suggestions: [],
      warnings: ['AI delivery intelligence disabled by feature flag.']
    };
  }

  const [pendingReqs, drivers, historicalReqs] = await Promise.all([
    DeliveryRequest.find({
      status: { $in: ['Searching Drivers', 'SEARCHING_DRIVERS', 'Driver Assigned', 'Assigned'] }
    }).limit(25).lean(),
    Driver.find({}).lean(),
    DeliveryRequest.find({ status: { $in: ['Delivered', 'DELIVERED'] } })
      .select('distanceKm etaMinutes status')
      .limit(100)
      .lean()
  ]);

  const payload = {
    pending_deliveries: pendingReqs.map((r) => ({
      request_id: r.requestId || r._id.toString(),
      order_id: r.orderId,
      provider_id: r.providerId,
      pickup_location: r.pickupAddress?.lat && r.pickupAddress?.lng
        ? { lat: r.pickupAddress.lat, lng: r.pickupAddress.lng }
        : null,
      dropoff_location: r.deliveryAddress?.lat && r.deliveryAddress?.lng
        ? { lat: r.deliveryAddress.lat, lng: r.deliveryAddress.lng }
        : null,
      distance_km: r.distanceKm || null
    })),
    drivers: drivers.map((d) => ({
      driver_id: d.driverId || d._id.toString(),
      name: d.name,
      status: d.status || 'AVAILABLE',
      active_deliveries: Number(d.activeDeliveries || 0),
      rating: typeof d.rating === 'number' ? d.rating : null,
      rating_count: Number(d.ratingCount || 0),
      current_location: d.currentLocation?.lat && d.currentLocation?.lng
        ? { lat: d.currentLocation.lat, lng: d.currentLocation.lng }
        : null,
      vehicle_type: d.vehicleType || 'Bike'
    })),
    historical_deliveries: historicalReqs.map((h) => ({
      distance_km: Number(h.distanceKm || 0),
      eta_minutes: Number(h.etaMinutes || 0),
      status: h.status || ''
    }))
  };

  const aiRes = await requestAiService('/ai/delivery-recommendations', { method: 'POST', body: payload });
  if (!aiRes.ok) {
    return {
      model_version: 'non-ai-fallback',
      fallback_used: true,
      eta_model_used: 'unavailable',
      overloaded_drivers: [],
      assignments: [],
      batch_suggestions: [],
      warnings: [`AI service unavailable (${aiRes.reason}).`]
    };
  }

  return { ...aiRes.data, fallback_used: false };
};

const queryOrderAssistant = async ({ user, providerId = null, query }) => {
  if (!aiConfig.featureFlags.assistant) {
    return {
      model_version: 'non-ai-fallback',
      fallback_used: true,
      intent: 'disabled',
      answer: 'The AI Order Assistant is currently disabled.',
      grounded_facts: [],
      data_used: {},
      requires_confirmation: false
    };
  }

  const userId = user?._id ? user._id.toString() : 'guest';
  const role = user?.role || 'customer';
  const context = {};

  if (role === 'provider' && providerId) {
    const [orders, forecast] = await Promise.all([
      Order.find({ providerId }).sort({ createdAt: -1 }).limit(30).select('orderId status paymentStatus tiffinName totalAmount createdAt').lean(),
      getDemandForecast({ providerId, horizonDays: 7 }).catch(() => null)
    ]);
    context.orders = orders;
    context.demand_forecast = forecast;
  } else {
    const [orders, providers, meals] = await Promise.all([
      user?._id
        ? Order.find({ customerId: userId }).sort({ createdAt: -1 }).limit(10).select('orderId status paymentStatus tiffinName totalAmount createdAt').lean()
        : Promise.resolve([]),
      Provider.find({ status: 'active', isAcceptingOrders: { $ne: false } }).limit(5).select('name businessName cuisines rating').lean(),
      TiffinItem.find({ isAvailable: true }).limit(8).select('name category price').lean()
    ]);
    context.orders = orders;
    context.providers = providers.map((p) => ({ name: p.businessName || p.name, cuisines: p.cuisines, rating: p.rating }));
    context.meals = meals;
  }

  const aiRes = await requestAiService('/ai/assistant/query', {
    method: 'POST',
    body: { user_id: userId, role, query, context }
  });

  if (!aiRes.ok) {
    const qLower = String(query || '').toLowerCase();
    let fallbackAnswer = 'I can help you explore local kitchens, meals, and order statuses.';

    if (qLower.includes('order') || qLower.includes('status') || qLower.includes('refund')) {
      if (context.orders?.length) {
        const latest = context.orders[0];
        fallbackAnswer = `Your latest order ${latest.orderId} (${latest.tiffinName}) is currently '${latest.status}' (Payment: ${latest.paymentStatus}).`;
      } else {
        fallbackAnswer = user?._id
          ? 'I found no orders linked to your account yet.'
          : 'Please sign in to check your personal order status or refund details.';
      }
    } else if (context.providers?.length || context.meals?.length) {
      const provNames = (context.providers || []).slice(0, 3).map((p) => p.name).filter(Boolean);
      const mealNames = (context.meals || []).slice(0, 3).map((m) => `${m.name} (₹${m.price})`).filter(Boolean);
      fallbackAnswer = `Active kitchens right now include ${provNames.join(', ') || 'local home kitchens'}${mealNames.length ? `, with meals such as ${mealNames.join(', ')}` : ''}.`;
    }

    return {
      model_version: 'non-ai-fallback',
      fallback_used: true,
      intent: 'fallback_grounded',
      answer: fallbackAnswer,
      grounded_facts: [],
      data_used: {
        provider_count: context.providers?.length || 0,
        meal_count: context.meals?.length || 0,
        order_count: context.orders?.length || 0
      },
      requires_confirmation: false
    };
  }

  return { ...aiRes.data, fallback_used: false };
};

module.exports = {
  getSmartProviderMatches,
  getPersonalizedMealRecommendations,
  getDemandForecast,
  runFraudAnalysis,
  getDeliveryRecommendations,
  queryOrderAssistant
};
