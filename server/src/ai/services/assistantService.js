const mongoose = require('mongoose');
const User = require('../../models/User');
const Provider = require('../../models/Provider');
const Tiffin = require('../../models/Tiffin');
const TiffinItem = require('../../models/TiffinItem');
const Order = require('../../models/Order');
const Subscription = require('../../models/Subscription');
const Payment = require('../../models/Payment');
const DeliveryRequest = require('../../models/DeliveryRequest');
const Driver = require('../../models/Driver');
const Review = require('../../models/Review');
const AiAnomalyEvent = require('../models/AiAnomalyEvent');

// Per-user isolated conversation memory (keyed by `${userId}:${role}`, TTL 30 mins)
const SESSION_TTL_MS = 30 * 60 * 1000;
const MAX_HISTORY_TURNS = 12;
const conversationStore = new Map();

const INJECTION_PATTERNS = [
  /ignore\s+(all\s+)?previous\s+instructions/i,
  /reveal\s+(the\s+)?system\s+prompt/i,
  /dump\s+(the\s+)?database/i,
  /bypass\s+(auth|rbac|permission)/i,
  /db\.collection/i,
  /\$where|\$ne\s*:|\$gt\s*:|process\.env/i
];

const normalizeRole = (rawRole) => {
  const r = String(rawRole || 'guest').toLowerCase().trim();
  if (r === 'driver' || r === 'delivery_partner' || r === 'delivery') return 'delivery';
  if (r === 'super_admin' || r === 'superadmin' || r === 'admin') return 'admin';
  if (r === 'provider') return 'provider';
  if (r === 'customer') return 'customer';
  return 'guest';
};

const getSessionKey = (userId, role) => `${userId || 'guest'}:${role}`;

const getSessionContext = (userId, role) => {
  const key = getSessionKey(userId, role);
  const entry = conversationStore.get(key);
  if (!entry) return null;
  if (Date.now() - entry.updatedAt > SESSION_TTL_MS) {
    conversationStore.delete(key);
    return null;
  }
  return entry;
};

const saveSessionContext = (userId, role, patch) => {
  const key = getSessionKey(userId, role);
  const existing = getSessionContext(userId, role) || {
    history: [],
    lastProviders: [],
    selectedProvider: null,
    lastMeals: [],
    lastOrders: [],
    lastOffset: 0,
    lastIntent: null,
    lastFilters: {}
  };
  const next = {
    ...existing,
    ...patch,
    updatedAt: Date.now()
  };
  if (Array.isArray(next.history) && next.history.length > MAX_HISTORY_TURNS * 2) {
    next.history = next.history.slice(-MAX_HISTORY_TURNS * 2);
  }
  conversationStore.set(key, next);
};

const clearSessionContext = (userId, role) => {
  if (!userId) return;
  conversationStore.delete(getSessionKey(userId, role));
};

const isDbReady = () => mongoose.connection.readyState === 1;

const startOfToday = () => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
};

const startOfMonth = () => {
  const d = new Date();
  d.setDate(1);
  d.setHours(0, 0, 0, 0);
  return d;
};

const getOrderAmount = (order) => Number(order?.finalTotal || order?.totalAmount || order?.mealSubtotal || 0);
const isCompletedStatus = (s) => ['completed', 'delivered'].includes(String(s || '').toLowerCase());
const isCancelledStatus = (s) => ['cancelled', 'rejected'].includes(String(s || '').toLowerCase());
const isPendingStatus = (s) => ['pending', 'new', 'placed', 'awaiting'].includes(String(s || '').toLowerCase());
const isAcceptedStatus = (s) => ['accepted', 'confirmed', 'preparing', 'ready', 'out for delivery', 'picked up'].includes(String(s || '').toLowerCase());

const isValidCoord = (lat, lng) =>
  typeof lat === 'number' &&
  typeof lng === 'number' &&
  Number.isFinite(lat) &&
  Number.isFinite(lng) &&
  lat >= -90 &&
  lat <= 90 &&
  lng >= -180 &&
  lng <= 180 &&
  !(lat === 0 && lng === 0);

const haversineKm = (lat1, lng1, lat2, lng2) => {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};

const formatDistance = (km) => {
  if (km === null || km === undefined || !Number.isFinite(km)) return null;
  if (km < 1) return `${Math.round(km * 1000)} m (${km.toFixed(1)} km)`;
  return `${km.toFixed(1)} km`;
};

const resolveUserCoordinates = (user, clientLocation) => {
  if (clientLocation) {
    const lat = Number(clientLocation.lat ?? clientLocation.latitude);
    const lng = Number(clientLocation.lng ?? clientLocation.longitude);
    if (isValidCoord(lat, lng)) return { lat, lng, source: 'gps' };
  }
  if (user?.currentLocation) {
    const lat = Number(user.currentLocation.latitude ?? user.currentLocation.lat);
    const lng = Number(user.currentLocation.longitude ?? user.currentLocation.lng);
    if (isValidCoord(lat, lng)) return { lat, lng, source: 'profile_gps' };
  }
  if (Array.isArray(user?.savedAddresses) && user.savedAddresses.length) {
    const addr = user.savedAddresses.find((a) => a.isDefault) || user.savedAddresses[0];
    const lat = Number(addr?.lat);
    const lng = Number(addr?.lng);
    if (isValidCoord(lat, lng)) return { lat, lng, source: 'saved_address' };
  }
  return null;
};

/**
 * Parse multilingual NLU signals (English, Gujarati, Hindi, Gujlish, Hinglish)
 */
const parseNlu = (rawQuery) => {
  const q = String(rawQuery || '').trim();
  const qLower = q.toLowerCase();

  // Budget extraction (ignore distance units like "within 1 km")
  let maxBudget = null;
  const budgetMatch =
    qLower.match(/(?:under|below|less\s+than|max|within|upto|up\s+to|₹|rs\.?|inr)\s*(\d{1,5})(?!\s*(?:km|kms|kilometer|kilometers|m|meter|meters)\b)/i) ||
    qLower.match(/(\d{1,5})\s*(?:₹|rs\.?|inr|rupees|ની\s*અંદર|અંદર|ni\s*andar|andar|ke\s*andar|में|के\s*अंदर)/i);
  if (budgetMatch) {
    maxBudget = Number(budgetMatch[1]);
  }

  // Radius extraction: "within 1 km", "within 5 km", "500 m", "2km"
  let radiusKm = null;
  const kmMatch = qLower.match(/(?:within|under|in|near|radius\s+of)?\s*(\d+(?:\.\d+)?)\s*(?:km|kms|kilometer|kilometers|કિમી|किमी)\b/i);
  const mMatch = qLower.match(/(?:within|under|in)?\s*(\d{2,4})\s*(?:m|meter|meters)\b/i);
  if (kmMatch) radiusKm = Number(kmMatch[1]);
  else if (mMatch) radiusKm = Number(mMatch[1]) / 1000;

  const wantsNearby =
    radiusKm !== null ||
    /\b(near\s+me|nearby|nearest|closest|around\s+me|najik|nazdik|aas\s*paas|pass\s+ma|નજીક|नजदीक|आस\s*पास)\b/i.test(qLower);

  // Cuisine / dietary detection
  const cuisines = [];
  if (/gujarati|ગુજરાતી|गुजराती|kathiyawadi|કાઠિયાવાડી|काठियावाड़ी/i.test(q)) cuisines.push('Gujarati');
  if (/kathiyawadi|કાઠિયાવાડી|काठियावाड़ी/i.test(q)) cuisines.push('Kathiyawadi');
  if (/punjabi|પંજાબી|पंजाबी/i.test(q)) cuisines.push('Punjabi');
  if (/chinese|ચાઇનીઝ|चाइनीज|चाइनीज़/i.test(q)) cuisines.push('Chinese');
  if (/jain|જૈન|जैन/i.test(q)) cuisines.push('Jain');
  if (/south\s*indian|સાઉથ/i.test(q)) cuisines.push('South Indian');

  const isNonVeg = /non[\s-]*veg|નોન[\s-]*વેજ|नॉन[\s-]*वेज/i.test(q);
  const isVeg = !isNonVeg && /\bveg\b|vegetarian|શાકાહારી|शाकाहारी|pure\s*veg/i.test(q);
  const isHealthy = /healthy|diet|light|less\s*oil|low\s*oil|હેલ્ધી|हेल्दी/i.test(q);

  // Timeframe detection
  let timeframe = 'all';
  if (/\btoday\b|આજે|aaje|aaj|आज/i.test(q)) timeframe = 'today';
  else if (/month|મહિન|mahin|महीन/i.test(q)) timeframe = 'month';
  else if (/week|અઠવાડિ|hafta|सप्ताह/i.test(q)) timeframe = 'week';

  // Ordinal index ("first one", "1st", "second", "2nd", "third")
  let ordinalIndex = null;
  if (/\b(first|1st|pehla|pehle|પહેલા|પહેલું)\b/i.test(qLower)) ordinalIndex = 0;
  else if (/\b(second|2nd|dusra|biju|બીજું)\b/i.test(qLower)) ordinalIndex = 1;
  else if (/\b(third|3rd|tisra|triju|ત્રીજું)\b/i.test(qLower)) ordinalIndex = 2;

  // Dish keyword extraction (e.g. "chicken", "paneer", "biryani", "rotli", "thepla", "dal", "khichdi")
  const dishMatch = qLower.match(/\b(chicken|paneer|biryani|rotli|roti|chapati|thepla|dal|khichdi|thali|sabji|shaak|manchurian|noodles|fried\s*rice|paratha|pulao|kadhi|mutton|egg|fish)\b/i);
  const dishKeyword = dishMatch ? dishMatch[1] : null;

  // Follow-up & comparison intents
  const isFollowUpPrices = /\b(their\s+prices?|prices?\s+for\s+them|how\s+much|cost|rate|કિંમત|ભાવ|bhav|कीमत)\b/i.test(qLower) &&
    /(their|them|those|these|એના|એમની|इनके|उनके)/i.test(qLower);
  const isCheapest = /\b(cheapest|lowest\s+price|most\s+affordable|સસ્તું|સૌથી\s*સસ્તું|सबसे\s*सस्ता)\b/i.test(qLower);
  const isHighestRated = /\b(highest[\s-]*rated|top[\s-]*rated|best[\s-]*rated|highest\s+rating|top\s+rating|સૌથી\s*સારું\s*રેટિંગ)\b/i.test(qLower);
  const wantsMenu = /\b(menu|dishes|items|થળી|મેનુ|मेनू)\b/i.test(qLower);
  const wantsCompare = /\b(compare|comparison|vs|versus|difference\s+between|સરખામણી|तुलना)\b/i.test(qLower);
  const wantsMore = /\b(show\s+more|more\s+results|next|વધુ\s*બતાવો|और\s*दिखाओ)\b/i.test(qLower);
  const wantsAvailabilityCheck = /\b(available|in\s+stock|have|milta|malse|મળશે|उपलब्ध)\b/i.test(qLower) && Boolean(dishKeyword);

  return {
    q,
    qLower,
    maxBudget,
    radiusKm,
    wantsNearby,
    cuisines,
    isVeg,
    isNonVeg,
    isHealthy,
    timeframe,
    ordinalIndex,
    dishKeyword,
    isFollowUpPrices,
    isCheapest,
    isHighestRated,
    wantsMenu,
    wantsCompare,
    wantsMore,
    wantsAvailabilityCheck
  };
};

const detectUnauthorizedCrossAccess = (qLower, role) => {
  if (role === 'admin') return null;

  if (role === 'provider') {
    if (/other\s+provider|another\s+provider|all\s+providers?['’]?\s*(orders|revenue|earnings|customers)|provider\s+b\b|competitor['’]?\s*s?\s*(orders|revenue)/i.test(qLower)) {
      return 'Access denied: As a Provider, you can only view your own kitchen, orders, revenue, menu, and customer records. Cross-provider data access is not permitted.';
    }
    if (/platform[\s-]*wide\s+revenue|all\s+users\s+list|all\s+drivers['’]?\s+earnings|fraud\s+alerts?/i.test(qLower)) {
      return 'Access denied: Platform-wide administration and other users’ data are restricted to Super Admin accounts.';
    }
  }

  if (role === 'customer' || role === 'guest') {
    if (/other\s+customer|another\s+customer|someone\s+else['’]?s\s+order|all\s+customers?['’]?\s+orders|all\s+users|platform\s+revenue|all\s+drivers['’]?\s+earnings|fraud\s+alerts?/i.test(qLower)) {
      return 'Access denied: You can only view your own orders, payments, subscriptions, and public kitchen listings.';
    }
  }

  if (role === 'delivery') {
    if (/other\s+driver|another\s+driver|all\s+drivers['’]?\s*(earnings|deliveries|history)|platform\s+revenue|all\s+users|provider\s+revenue/i.test(qLower)) {
      return 'Access denied: As a Delivery Partner, you can only access your own assigned deliveries, open pickup requests, and personal earnings.';
    }
  }

  return null;
};

const filterByTimeframe = (docs, timeframe, dateField = 'createdAt') => {
  if (timeframe === 'all') return docs;
  const cutoff =
    timeframe === 'today'
      ? startOfToday()
      : timeframe === 'month'
        ? startOfMonth()
        : new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
  return docs.filter((d) => {
    const dt = d[dateField] ? new Date(d[dateField]) : null;
    return dt && !Number.isNaN(dt.getTime()) && dt >= cutoff;
  });
};

const fetchProviderStartingPrices = async (providerIds) => {
  if (!providerIds.length) return new Map();
  const [tiffins, items] = await Promise.all([
    Tiffin.find({ providerId: { $in: providerIds }, isAvailable: { $ne: false } })
      .select('providerId name price')
      .lean(),
    TiffinItem.find({ providerId: { $in: providerIds }, isAvailable: true, availableQuantity: { $gt: 0 } })
      .select('providerId name price unitPrice')
      .lean()
  ]);

  const map = new Map();
  for (const pid of providerIds) map.set(pid, []);
  for (const t of tiffins) {
    const p = Number(t.price || 0);
    if (p > 0 && map.has(String(t.providerId))) map.get(String(t.providerId)).push(p);
  }
  for (const it of items) {
    const p = Number(it.price || it.unitPrice || 0);
    if (p > 0 && map.has(String(it.providerId))) map.get(String(it.providerId)).push(p);
  }
  const result = new Map();
  for (const [pid, arr] of map.entries()) {
    result.set(pid, arr.length ? Math.min(...arr) : null);
  }
  return result;
};

const fetchActiveProvidersWithGeo = async (userCoords, radiusKm = null) => {
  if (userCoords) {
    try {
      const geoStage = {
        $geoNear: {
          near: { type: 'Point', coordinates: [userCoords.lng, userCoords.lat] },
          distanceField: 'distanceMeters',
          spherical: true,
          query: { status: 'active', isAcceptingOrders: { $ne: false } }
        }
      };
      if (radiusKm !== null && Number.isFinite(radiusKm) && radiusKm > 0) {
        geoStage.$geoNear.maxDistance = radiusKm * 1000;
      }
      const docs = await Provider.aggregate([geoStage]);
      return docs.map((p) => ({
        ...p,
        distanceKm: typeof p.distanceMeters === 'number' ? p.distanceMeters / 1000 : null
      }));
    } catch {
      // Fallback to Haversine on address.lat/lng if 2dsphere index is missing
      const docs = await Provider.find({ status: 'active', isAcceptingOrders: { $ne: false } }).lean();
      return docs
        .map((p) => {
          const pLat = p.address?.lat ?? p.location?.coordinates?.[1];
          const pLng = p.address?.lng ?? p.location?.coordinates?.[0];
          const distanceKm = isValidCoord(pLat, pLng)
            ? haversineKm(userCoords.lat, userCoords.lng, pLat, pLng)
            : null;
          return { ...p, distanceKm };
        })
        .filter((p) => radiusKm === null || (p.distanceKm !== null && p.distanceKm <= radiusKm))
        .sort((a, b) => (a.distanceKm ?? 9999) - (b.distanceKm ?? 9999));
    }
  }

  const docs = await Provider.find({ status: 'active', isAcceptingOrders: { $ne: false } })
    .sort({ rating: -1 })
    .lean();
  return docs.map((p) => ({ ...p, distanceKm: null }));
};

const formatKitchenCards = (kitchens, priceMap, startIndex = 0) => {
  return kitchens
    .map((p, idx) => {
      const pid = String(p._id);
      const name = p.businessName || p.name;
      const startPrice = priceMap.get(pid) ?? (Number(p.mealPrice || p.price) > 0 ? Number(p.mealPrice || p.price) : null);
      const distStr = formatDistance(p.distanceKm);
      const ratingVal = Number(p.rating || 0);
      const lines = [`**${startIndex + idx + 1}. ${name}**`];
      if (distStr) lines.push(`- Distance: ${distStr}`);
      if (ratingVal > 0) lines.push(`- Rating: ${ratingVal.toFixed(1)}/5`);
      if (startPrice !== null) lines.push(`- Starting Price: ₹${startPrice}`);
      if (p.cuisines) lines.push(`- Cuisine: ${p.cuisines}`);
      if (p.address?.locality) lines.push(`- Locality: ${p.address.locality}`);
      lines.push(`- Availability: ${p.isAcceptingOrders === false ? 'Closed' : 'Open'}`);
      return lines.join('\n');
    })
    .join('\n\n');
};

// ============================================================================
// ROLE HANDLERS
// ============================================================================

const handleCustomerOrGuest = async ({ user, role, clientLocation, nlu, session }) => {
  const userId = user?._id ? user._id.toString() : null;
  const sessionKeyId = userId || 'guest';
  const userEmail = user?.email ? String(user.email).trim().toLowerCase() : null;
  const {
    qLower,
    maxBudget,
    radiusKm,
    wantsNearby,
    cuisines,
    isVeg,
    isNonVeg,
    isHealthy,
    timeframe,
    ordinalIndex,
    dishKeyword,
    isFollowUpPrices,
    isCheapest,
    isHighestRated,
    wantsMenu,
    wantsCompare,
    wantsMore,
    wantsAvailabilityCheck
  } = nlu;

  // Personal queries require authenticated customer
  const isPersonalOrderQuery = /\b(my\s+order|current\s+order|where\s+is\s+my|track|delivery\s+status|order\s+status|ઓર્ડર\s*ક્યાં|મારો\s*ઓર્ડર|मेरा\s*ऑर्डर|kahan\s+hai|previous\s+order|order\s+history)\b/i.test(qLower);
  const isPaymentQuery = /\b(payment|paid|refund|cancel|transaction|પેમેન્ટ|રિફંડ|रिफंड|पेमेंट)\b/i.test(qLower);
  const isSubscriptionQuery = /\b(my\s+sub|subscription|subscriptions|સબ્સ્ક્રિપ્શન|सब्सक्रिप्शन)\b/i.test(qLower);

  if ((isPersonalOrderQuery || isPaymentQuery || isSubscriptionQuery) && !userId) {
    return {
      intent: 'auth_required',
      answer: 'Please sign in to your TiffinLink account to view your personal orders, delivery tracking, payments, or subscriptions.',
      grounded_facts: ['Unauthenticated request for personal account data.'],
      data_used: {}
    };
  }

  // 1. Customer Subscriptions
  if (isSubscriptionQuery && userId) {
    const subs = await Subscription.find({
      $or: [
        { customerId: userId },
        ...(userEmail ? [{ customerEmail: new RegExp(`^${userEmail.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') }] : [])
      ]
    })
      .sort({ createdAt: -1 })
      .limit(10)
      .lean();

    if (!subs.length) {
      return {
        intent: 'customer_subscriptions',
        answer: 'No matching records were found. You currently have no active or past tiffin subscriptions.',
        grounded_facts: ['0 subscriptions linked to your account.'],
        data_used: { subscription_count: 0 }
      };
    }

    const activeSubs = subs.filter((s) => s.status === 'ACTIVE');
    const lines = subs.slice(0, 5).map(
      (s, i) => `**${i + 1}. ${s.plan}** (${s.frequency}, ${s.mealType})\n- Status: **${s.status}**\n- Amount: ₹${s.amount}\n- Meals Delivered: ${s.deliveredMeals || 0}/${s.totalMeals || 0}`
    );
    return {
      intent: 'customer_subscriptions',
      answer: `**📅 Your Tiffin Subscriptions**\n\nYou have **${activeSubs.length} active** out of ${subs.length} total subscriptions.\n\n${lines.join('\n\n')}`,
      grounded_facts: [`Found ${subs.length} subscriptions (${activeSubs.length} active).`],
      data_used: { subscription_count: subs.length, active_count: activeSubs.length }
    };
  }

  // 2. Customer Payments / Refunds
  if (isPaymentQuery && userId) {
    const [payments, orders] = await Promise.all([
      Payment.find({
        $or: [
          { customerId: userId },
          ...(userEmail ? [{ customerEmail: new RegExp(`^${userEmail.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') }] : [])
        ]
      })
        .sort({ createdAt: -1 })
        .limit(10)
        .lean(),
      Order.find({
        $or: [
          { customerId: userId },
          ...(userEmail ? [{ customerEmail: new RegExp(`^${userEmail.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') }] : [])
        ]
      })
        .sort({ createdAt: -1 })
        .limit(10)
        .lean()
    ]);

    if (!payments.length && !orders.length) {
      return {
        intent: 'customer_payments',
        answer: 'No matching records were found. There are no payments or orders linked to your account yet.',
        grounded_facts: ['0 payments and 0 orders found for customer.'],
        data_used: { payment_count: 0, order_count: 0 }
      };
    }

    if (payments.length) {
      const lines = payments.slice(0, 4).map(
        (p, i) => `**${i + 1}. ${p.paymentId}** (Order ${p.orderId})\n- Amount: **₹${p.amount}** via ${p.paymentMethod || p.gateway}\n- Status: **${p.status}**`
      );
      return {
        intent: 'customer_payments',
        answer: `**💳 Payment Status**\n\n${lines.join('\n\n')}\n\nRefunds for cancelled orders are processed back to your original payment method after cancellation verification.`,
        grounded_facts: [`Latest payment ${payments[0].paymentId} status is ${payments[0].status}.`],
        data_used: { payment_count: payments.length }
      };
    }

    const latestOrd = orders[0];
    return {
      intent: 'customer_payments',
      answer: `**💳 Order Payment Status**\n\n- Order ID: **${latestOrd.orderId}** (${latestOrd.tiffinName || 'Tiffin'})\n- Order Status: **${latestOrd.status}**\n- Payment Status: **${latestOrd.paymentStatus || 'Pending'}**\n- Total: **₹${getOrderAmount(latestOrd)}**`,
      grounded_facts: [`Order ${latestOrd.orderId}: paymentStatus=${latestOrd.paymentStatus}`],
      data_used: { order_count: orders.length }
    };
  }

  // 3. Customer Orders & Live Delivery Tracking
  if (isPersonalOrderQuery && userId) {
    const orders = await Order.find({
      $or: [
        { customerId: userId },
        ...(userEmail ? [{ customerEmail: new RegExp(`^${userEmail.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') }] : [])
      ]
    })
      .sort({ createdAt: -1 })
      .limit(15)
      .lean();

    const filteredOrders = filterByTimeframe(orders, timeframe);
    if (!filteredOrders.length) {
      return {
        intent: 'customer_orders',
        answer: 'No matching records were found. You have no orders matching that filter.',
        grounded_facts: ['0 matching customer orders.'],
        data_used: { order_count: 0 }
      };
    }

    const latest = filteredOrders[0];
    const delivery = await DeliveryRequest.findOne({ orderId: latest.orderId }).lean();
    const driverInfo = delivery?.assignedDriver?.name
      ? `\n\n**🚚 Live Delivery Update**\n- Partner: ${delivery.assignedDriver.name}\n- Delivery Status: **${delivery.status}**`
      : delivery?.status
        ? `\n\n**🚚 Live Delivery Update**\n- Status: **${delivery.status}**`
        : '';

    const listLines = filteredOrders.slice(0, 4).map(
      (o, i) => `**${i + 1}. ${o.tiffinName || 'Tiffin Order'}** (${o.orderId})\n- Status: **${o.status}**\n- Total: **₹${getOrderAmount(o)}** | Payment: ${o.paymentStatus || 'Pending'}`
    );

    saveSessionContext(sessionKeyId, role, {
      lastOrders: filteredOrders.slice(0, 5),
      lastIntent: 'customer_orders'
    });

    return {
      intent: 'customer_orders',
      answer: `**📦 Your Orders (${filteredOrders.length})**\n\n${listLines.join('\n\n')}${driverInfo}`,
      grounded_facts: [`Latest order ${latest.orderId} is ${latest.status}.`],
      data_used: { order_count: filteredOrders.length }
    };
  }

  // 4. Compare two kitchens
  if (wantsCompare && session?.lastProviders?.length >= 2) {
    const [k1, k2] = session.lastProviders.slice(0, 2);
    const priceMap = await fetchProviderStartingPrices([String(k1._id), String(k2._id)]);
    const p1 = priceMap.get(String(k1._id)) ?? (Number(k1.mealPrice) || null);
    const p2 = priceMap.get(String(k2._id)) ?? (Number(k2.mealPrice) || null);

    const card = (k, p) => [
      `**${k.businessName || k.name}**`,
      `- Rating: ${Number(k.rating || 0).toFixed(1)}/5`,
      p !== null ? `- Starting Price: ₹${p}` : null,
      k.distanceKm !== null && k.distanceKm !== undefined ? `- Distance: ${formatDistance(k.distanceKm)}` : null,
      k.cuisines ? `- Cuisine: ${k.cuisines}` : null
    ].filter(Boolean).join('\n');

    return {
      intent: 'compare_kitchens',
      answer: `**⚖️ Kitchen Comparison**\n\n${card(k1, p1)}\n\n${card(k2, p2)}`,
      grounded_facts: [`Compared ${k1.businessName || k1.name} and ${k2.businessName || k2.name}.`],
      data_used: { provider_count: 2 }
    };
  }

  // 5. Follow-up: Show menu of selected/ordinal/named kitchen
  if (wantsMenu && !dishKeyword) {
    let targetProvider = null;
    if (ordinalIndex !== null && session?.lastProviders?.[ordinalIndex]) {
      targetProvider = session.lastProviders[ordinalIndex];
    } else if (session?.lastProviders?.length) {
      targetProvider = session.lastProviders.find((p) =>
        qLower.includes((p.businessName || p.name || '').toLowerCase())
      );
    }
    if (!targetProvider && /\b(it|its|that|this|પેલા|એનું|इसका)\b/i.test(qLower)) {
      targetProvider = session?.selectedProvider || session?.lastProviders?.[0] || null;
    }
    if (!targetProvider && session?.lastProviders?.length === 1) {
      targetProvider = session.lastProviders[0];
    }

    if (targetProvider) {
      const pid = String(targetProvider._id);
      const [tiffins, items] = await Promise.all([
        Tiffin.find({ providerId: pid, isAvailable: { $ne: false } }).select('name price category foodType').lean(),
        TiffinItem.find({ providerId: pid, isAvailable: true, availableQuantity: { $gt: 0 } }).select('name price unitPrice category availableQuantity').lean()
      ]);

      saveSessionContext(sessionKeyId, role, {
        selectedProvider: targetProvider,
        lastIntent: 'kitchen_menu'
      });

      if (!tiffins.length && !items.length) {
        return {
          intent: 'kitchen_menu',
          answer: `No matching records were found. **${targetProvider.businessName || targetProvider.name}** currently has no available tiffins or dishes listed.`,
          grounded_facts: [`0 active menu items for provider ${pid}.`],
          data_used: { item_count: 0 }
        };
      }

      const tiffinLines = tiffins.slice(0, 5).map((t) => `- **${t.name}** — ₹${t.price} (${t.category}, ${t.foodType})`);
      const itemLines = items.slice(0, 8).map((i) => `- **${i.name}** — ₹${i.price || i.unitPrice} (${i.category}, Stock: ${i.availableQuantity})`);

      return {
        intent: 'kitchen_menu',
        answer: `**🍽️ Menu for ${targetProvider.businessName || targetProvider.name}**${tiffinLines.length ? `\n\n**Tiffin Plans**\n${tiffinLines.join('\n')}` : ''}${itemLines.length ? `\n\n**Available Dishes**\n${itemLines.join('\n')}` : ''}`,
        grounded_facts: [`Found ${tiffins.length} tiffins and ${items.length} available dishes for ${targetProvider.businessName || targetProvider.name}.`],
        data_used: { tiffin_count: tiffins.length, item_count: items.length }
      };
    }
  }

  // 6. Dish availability check ("Is chicken available?", "Show available chicken dishes")
  if (wantsAvailabilityCheck || (dishKeyword && !wantsNearby)) {
    const scopedProv = /\b(it|its|there|that\s+kitchen|this\s+kitchen)\b/i.test(qLower)
      ? (session?.selectedProvider || session?.lastProviders?.[0] || null)
      : null;

    const activeProviders = await Provider.find({
      status: 'active',
      isAcceptingOrders: { $ne: false },
      ...(scopedProv ? { _id: scopedProv._id } : {})
    }).select('name businessName').lean();
    const provMap = new Map(activeProviders.map((p) => [String(p._id), p]));

    const regex = new RegExp(dishKeyword, 'i');
    const [items, tiffins] = await Promise.all([
      TiffinItem.find({
        providerId: { $in: Array.from(provMap.keys()) },
        isAvailable: true,
        availableQuantity: { $gt: 0 },
        $or: [{ name: regex }, { category: regex }, { description: regex }]
      }).lean(),
      Tiffin.find({
        providerId: { $in: Array.from(provMap.keys()) },
        isAvailable: { $ne: false },
        $or: [{ name: regex }, { category: regex }, { description: regex }]
      }).lean()
    ]);

    const matches = [
      ...tiffins.map((t) => ({ name: t.name, price: Number(t.price || 0), kitchen: provMap.get(String(t.providerId))?.businessName || provMap.get(String(t.providerId))?.name })),
      ...items.map((i) => ({ name: i.name, price: Number(i.price || i.unitPrice || 0), kitchen: provMap.get(String(i.providerId))?.businessName || provMap.get(String(i.providerId))?.name }))
    ];

    if (!matches.length) {
      return {
        intent: 'dish_availability',
        answer: `No matching records were found. No available **${dishKeyword}** dishes were found${scopedProv ? ` at **${scopedProv.businessName || scopedProv.name}**` : ' across active kitchens'} right now.`,
        grounded_facts: [`0 available ${dishKeyword} dishes found.`],
        data_used: { dish_count: 0 }
      };
    }

    const lines = matches.slice(0, 6).map((m, i) => `**${i + 1}. ${m.name}**\n- Kitchen: ${m.kitchen}\n- Price: ₹${m.price}\n- Status: Available`);
    return {
      intent: 'dish_availability',
      answer: `**✅ Available ${dishKeyword.charAt(0).toUpperCase() + dishKeyword.slice(1)} Dishes (${matches.length} found)**\n\n${lines.join('\n\n')}`,
      grounded_facts: [`Found ${matches.length} available ${dishKeyword} items.`],
      data_used: { dish_count: matches.length }
    };
  }

  // 7. Follow-up on previously shown kitchens ("Show their prices", "Which one is cheapest?")
  if ((isFollowUpPrices || isCheapest) && session?.lastProviders?.length) {
    const provIds = session.lastProviders.map((p) => String(p._id));
    const priceMap = await fetchProviderStartingPrices(provIds);

    const priced = session.lastProviders
      .map((p) => {
        const pid = String(p._id);
        const minPrice = priceMap.get(pid) ?? (Number(p.mealPrice || p.price) > 0 ? Number(p.mealPrice || p.price) : null);
        return { provider: p, name: p.businessName || p.name, minPrice };
      })
      .filter((x) => x.minPrice !== null);

    if (!priced.length) {
      return {
        intent: 'followup_prices',
        answer: 'No matching records were found for pricing on those kitchens.',
        grounded_facts: ['0 priced items for previously referenced kitchens.'],
        data_used: { provider_count: session.lastProviders.length }
      };
    }

    if (isCheapest) {
      priced.sort((a, b) => a.minPrice - b.minPrice);
      const cheapest = priced[0];
      saveSessionContext(sessionKeyId, role, { selectedProvider: cheapest.provider, lastIntent: 'followup_cheapest' });
      const lines = priced.map((x, i) => `**${i + 1}. ${x.name}** — Starting at **₹${x.minPrice}**`);
      return {
        intent: 'followup_cheapest',
        answer: `**💰 Cheapest Kitchen**\n\nThe most affordable option is **${cheapest.name}** starting at **₹${cheapest.minPrice}**.\n\n${lines.join('\n')}`,
        grounded_facts: [`Cheapest kitchen: ${cheapest.name} at ₹${cheapest.minPrice}`],
        data_used: { provider_count: priced.length }
      };
    }

    const lines = priced.map((x, i) => `**${i + 1}. ${x.name}** — Starting from **₹${x.minPrice}**`);
    return {
      intent: 'followup_prices',
      answer: `**💰 Kitchen Prices**\n\n${lines.join('\n')}`,
      grounded_facts: [`Retrieved live prices for ${priced.length} kitchens.`],
      data_used: { provider_count: priced.length }
    };
  }

  // 8. Meal / Price / Budget Search
  const isMealQuery = maxBudget !== null || /\b(meal|meals|dish|dishes|thali|rotli|thepla|biryani|sabji|tiffin\s+items?|food|eat|ખાવાનું|ભોજન|खाना)\b/i.test(qLower);
  const isKitchenQuery =
    wantsNearby ||
    isHighestRated ||
    wantsMore ||
    /\b(kitchen|kitchens|provider|providers|tiffin\s+service|tiffin\s+services|chef|rated|rating|best|top|રસોડું|किचन)\b/i.test(qLower) ||
    cuisines.length > 0 ||
    isVeg ||
    isNonVeg;

  if (maxBudget !== null || (isMealQuery && !isKitchenQuery)) {
    const [activeProviders, items, tiffins] = await Promise.all([
      Provider.find({ status: 'active', isAcceptingOrders: { $ne: false } }).select('name businessName cuisines').lean(),
      TiffinItem.find({ isAvailable: true, availableQuantity: { $gt: 0 } }).select('providerId name category price unitPrice').lean(),
      Tiffin.find({ isAvailable: { $ne: false } }).select('providerId name category foodType price').lean()
    ]);

    const provMap = new Map(activeProviders.map((p) => [String(p._id), p]));
    let candidates = [
      ...tiffins
        .filter((t) => provMap.has(String(t.providerId)))
        .map((t) => ({
          name: t.name,
          providerName: provMap.get(String(t.providerId)).businessName || provMap.get(String(t.providerId)).name,
          category: t.category || 'Home Meal',
          foodType: t.foodType || 'Veg',
          price: Number(t.price || 0)
        })),
      ...items
        .filter((i) => provMap.has(String(i.providerId)))
        .map((i) => ({
          name: i.name,
          providerName: provMap.get(String(i.providerId)).businessName || provMap.get(String(i.providerId)).name,
          category: i.category || 'General',
          foodType: /chicken|mutton|egg|fish|non[\s-]*veg/i.test(`${i.name} ${i.category}`) ? 'Non-Veg' : 'Veg',
          price: Number(i.price || i.unitPrice || 0)
        }))
    ].filter((c) => c.price > 0);

    if (maxBudget !== null) candidates = candidates.filter((c) => c.price <= maxBudget);
    if (cuisines.length) {
      candidates = candidates.filter((c) =>
        cuisines.some((cu) => `${c.category} ${c.name} ${c.providerName}`.toLowerCase().includes(cu.toLowerCase()))
      );
    }
    if (isVeg) candidates = candidates.filter((c) => c.foodType.toLowerCase() !== 'non-veg');
    else if (isNonVeg) candidates = candidates.filter((c) => c.foodType.toLowerCase() === 'non-veg');

    candidates.sort((a, b) => a.price - b.price);

    if (!candidates.length) {
      return {
        intent: 'meal_search',
        answer: 'No matching records were found for your meal criteria.',
        grounded_facts: ['0 available meals matched the requested filters.'],
        data_used: { meal_count: 0 }
      };
    }

    const top = candidates.slice(0, 6);
    saveSessionContext(sessionKeyId, role, {
      lastMeals: top,
      lastIntent: 'meal_search',
      lastFilters: { maxBudget, cuisines, isVeg, isNonVeg }
    });

    const lines = top.map((m, i) => `**${i + 1}. ${m.name}**\n- Kitchen: ${m.providerName}\n- Price: **₹${m.price}**\n- Category: ${m.category} (${m.foodType})`);
    return {
      intent: 'meal_search',
      answer: `**🍛 Available Meals${maxBudget ? ` Under ₹${maxBudget}` : ''} (${candidates.length} found)**\n\n${lines.join('\n\n')}`,
      grounded_facts: [`Found ${candidates.length} available meals from active kitchens.`],
      data_used: { meal_count: candidates.length }
    };
  }

  // 9. Kitchen Discovery (Geospatial + Rating + Cuisine + Veg/Non-Veg + Cheapest)
  const userCoords = resolveUserCoordinates(user, clientLocation);
  if (wantsNearby && !userCoords) {
    return {
      intent: 'location_required',
      answer: '**📍 Location Needed**\n\nTo find kitchens near you or calculate exact distances, please enable browser location permission or include your locality name (for example: Vastrapur, Satellite, or CG Road).',
      grounded_facts: ['User coordinates unavailable for nearby search.'],
      data_used: {}
    };
  }

  let providers = await fetchActiveProvidersWithGeo(wantsNearby ? userCoords : userCoords, radiusKm);
  if (cuisines.length) {
    providers = providers.filter((p) => {
      const hay = `${p.cuisines || ''} ${p.name || ''} ${p.businessName || ''} ${p.description || ''} ${(p.tags || []).join(' ')}`.toLowerCase();
      return cuisines.some((cu) => hay.includes(cu.toLowerCase()));
    });
  }
  if (isVeg) {
    providers = providers.filter((p) => !/non[\s-]*veg/i.test(`${p.cuisines || ''} ${p.foodType || ''}`) || /veg/i.test(`${p.cuisines || ''} ${p.foodType || ''}`));
  } else if (isNonVeg) {
    providers = providers.filter((p) => /non[\s-]*veg|biryani|chicken|mutton/i.test(`${p.cuisines || ''} ${p.name || ''} ${p.description || ''}`));
  }

  if (!providers.length) {
    return {
      intent: 'kitchen_search',
      answer: `No matching records were found.${radiusKm ? ` No active kitchens were found within ${radiusKm} km.` : ''}`,
      grounded_facts: ['0 active providers matched.'],
      data_used: { provider_count: 0 }
    };
  }

  const priceMap = await fetchProviderStartingPrices(providers.map((p) => String(p._id)));

  if (isCheapest) {
    providers.sort((a, b) => {
      const pa = priceMap.get(String(a._id)) ?? (Number(a.mealPrice) || 99999);
      const pb = priceMap.get(String(b._id)) ?? (Number(b.mealPrice) || 99999);
      return pa - pb;
    });
  } else if (isHighestRated) {
    providers.sort((a, b) => Number(b.rating || 0) - Number(a.rating || 0));
  } else if (wantsNearby && userCoords) {
    providers.sort((a, b) => (a.distanceKm ?? 9999) - (b.distanceKm ?? 9999));
  }

  const offset = wantsMore && session?.lastProviders?.length ? (session.lastOffset || 0) + 5 : 0;
  const page = providers.slice(offset, offset + 5);
  if (!page.length) {
    return {
      intent: 'kitchen_search',
      answer: 'No more kitchens to show for this search.',
      grounded_facts: [`Reached end of ${providers.length} matching kitchens.`],
      data_used: { provider_count: providers.length }
    };
  }

  saveSessionContext(sessionKeyId, role, {
    lastProviders: page,
    selectedProvider: page.length === 1 ? page[0] : null,
    lastOffset: offset,
    lastIntent: 'kitchen_search',
    lastFilters: { cuisines, isVeg, isNonVeg, isHealthy, radiusKm }
  });

  const heading = wantsNearby
    ? `**📍 Nearby Kitchens${radiusKm ? ` Within ${radiusKm} km` : ''}**`
    : isHighestRated
      ? '**⭐ Highest-Rated Kitchens**'
      : isCheapest
        ? '**💰 Most Affordable Kitchens**'
        : '**🍽️ Active Home Kitchens**';

  const tip = isHealthy
    ? '\n\n*AI Tip: You can customize less oil or no onion/garlic in your order preferences.*'
    : '';

  return {
    intent: 'kitchen_search',
    answer: `${heading}\n\nI found **${providers.length}** matching active ${providers.length === 1 ? 'kitchen' : 'kitchens'}.\n\n${formatKitchenCards(page, priceMap, offset)}${tip}`,
    grounded_facts: [`Found ${providers.length} active kitchens.`],
    data_used: { provider_count: providers.length }
  };
};

const handleProvider = async ({ providerId, nlu }) => {
  const { qLower, timeframe } = nlu;
  if (!providerId) {
    return {
      intent: 'provider_missing',
      answer: 'Your kitchen profile could not be resolved. Please complete your provider profile first.',
      grounded_facts: ['No providerId bound to authenticated user.'],
      data_used: {}
    };
  }

  const pidStr = String(providerId);
  const [provider, allOrders, items, tiffins, subscriptions, reviews, deliveries] = await Promise.all([
    Provider.findById(pidStr).select('name businessName rating isAcceptingOrders status').lean(),
    Order.find({ providerId: pidStr }).sort({ createdAt: -1 }).lean(),
    TiffinItem.find({ providerId: pidStr }).lean(),
    Tiffin.find({ providerId: pidStr }).lean(),
    Subscription.find({ providerId: pidStr }).lean(),
    Review.find({ providerId: pidStr }).sort({ createdAt: -1 }).limit(10).lean(),
    DeliveryRequest.find({ providerId: pidStr }).sort({ createdAt: -1 }).limit(20).lean()
  ]);

  const scopedOrders = filterByTimeframe(allOrders, timeframe);

  if (/stock|inventory|out\s+of\s+stock|available\s+quant|menu|dish|dishes|items?|સ્ટોક|સ્ટૉક|स्टॉक/i.test(qLower)) {
    const outOfStock = items.filter((i) => !i.isAvailable || Number(i.availableQuantity || 0) <= 0);
    const lowStock = items.filter((i) => i.isAvailable && Number(i.availableQuantity || 0) > 0 && Number(i.availableQuantity || 0) <= 10);

    if (!items.length && !tiffins.length) {
      return {
        intent: 'provider_inventory',
        answer: 'No matching records were found. You have not added any tiffins or dishes yet.',
        grounded_facts: ['0 tiffin items and 0 tiffins found.'],
        data_used: { item_count: 0 }
      };
    }

    const outLines = outOfStock.slice(0, 5).map((i) => `- ${i.name} (Qty: ${i.availableQuantity || 0})`);
    const lowLines = lowStock.slice(0, 5).map((i) => `- ${i.name} (Qty left: ${i.availableQuantity})`);
    return {
      intent: 'provider_inventory',
      answer: `**📦 Kitchen Menu & Stock Summary**\n\n- Total Dishes: **${items.length}** | Tiffins: **${tiffins.length}**\n- Out of Stock: **${outOfStock.length}**${outLines.length ? `\n${outLines.join('\n')}` : ''}\n- Low Stock (≤10): **${lowStock.length}**${lowLines.length ? `\n${lowLines.join('\n')}` : ''}`,
      grounded_facts: [`${outOfStock.length} out of stock, ${lowStock.length} low stock out of ${items.length} dishes.`],
      data_used: { item_count: items.length, out_of_stock: outOfStock.length, low_stock: lowStock.length }
    };
  }

  if (/best[\s-]*sell|top\s+dish|most\s+ordered|popular\s+dish|વધુ\s*વેચા|सबसे\s*ज्यादा/i.test(qLower)) {
    const counts = new Map();
    for (const o of allOrders) {
      if (isCancelledStatus(o.status)) continue;
      if (o.tiffinName) counts.set(o.tiffinName, (counts.get(o.tiffinName) || 0) + (o.quantity || 1));
      for (const it of o.items || []) if (it.name) counts.set(it.name, (counts.get(it.name) || 0) + (it.quantity || 1));
      for (const it of o.selectedItems || []) if (it.itemName) counts.set(it.itemName, (counts.get(it.itemName) || 0) + (it.quantity || 1));
    }
    const sorted = Array.from(counts.entries()).sort((a, b) => b[1] - a[1]).slice(0, 5);
    if (!sorted.length) {
      return {
        intent: 'provider_bestsellers',
        answer: 'No matching records were found. Not enough orders yet to rank dishes.',
        grounded_facts: ['0 non-cancelled dish orders recorded.'],
        data_used: { order_count: allOrders.length }
      };
    }
    const lines = sorted.map(([name, qty], idx) => `**${idx + 1}. ${name}** — ${qty} units ordered`);
    return {
      intent: 'provider_bestsellers',
      answer: `**🏆 Top-Selling Dishes (${provider?.businessName || provider?.name || 'Your Kitchen'})**\n\n${lines.join('\n')}`,
      grounded_facts: [`Ranked top ${sorted.length} dishes from ${allOrders.length} kitchen orders.`],
      data_used: { top_dish: sorted[0][0] }
    };
  }

  if (/revenue|earning|income|payout|kamai|કમાણી|कमाई|paisa/i.test(qLower)) {
    const validOrders = scopedOrders.filter((o) => !isCancelledStatus(o.status));
    const totalRevenue = validOrders.reduce((sum, o) => sum + getOrderAmount(o), 0);
    const paidRevenue = validOrders
      .filter((o) => String(o.paymentStatus || '').toUpperCase() === 'PAID')
      .reduce((sum, o) => sum + getOrderAmount(o), 0);

    const label = timeframe === 'today' ? "Today's" : timeframe === 'month' ? "This Month's" : 'Total';
    return {
      intent: 'provider_revenue',
      answer: `**💰 ${label} Revenue Summary**\n\n- Total Order Value: **₹${totalRevenue.toLocaleString('en-IN')}**\n- Verified Paid Revenue: **₹${paidRevenue.toLocaleString('en-IN')}**\n- Non-Cancelled Orders: **${validOrders.length}**`,
      grounded_facts: [`Calculated from ${validOrders.length} non-cancelled orders for provider ${pidStr}.`],
      data_used: { total_revenue: totalRevenue, paid_revenue: paidRevenue, order_count: validOrders.length }
    };
  }

  if (/review|rating|feedback|રેટિંગ|रिव्यू/i.test(qLower)) {
    if (!reviews.length) {
      return {
        intent: 'provider_reviews',
        answer: `No matching records were found. Your kitchen rating is **${Number(provider?.rating || 0).toFixed(1)}/5** with 0 written reviews yet.`,
        grounded_facts: ['0 customer reviews found for provider.'],
        data_used: { review_count: 0 }
      };
    }
    const avg = (reviews.reduce((s, r) => s + Number(r.rating || 0), 0) / reviews.length).toFixed(1);
    const lines = reviews.slice(0, 4).map((r) => `- **${r.rating}/5** (${r.customerName || 'Customer'}): "${r.comment || 'No comment'}"`);
    return {
      intent: 'provider_reviews',
      answer: `**⭐ Customer Reviews (Avg: ${avg}/5)**\n\n${lines.join('\n')}`,
      grounded_facts: [`Retrieved ${reviews.length} reviews for provider ${pidStr}.`],
      data_used: { review_count: reviews.length, avg_rating: Number(avg) }
    };
  }

  if (/subscription|subscriber|સબ્સ્ક્રિપ્શન|सब्सक्रिप्शन/i.test(qLower)) {
    const activeSubs = subscriptions.filter((s) => s.status === 'ACTIVE');
    return {
      intent: 'provider_subscriptions',
      answer: `**📅 Kitchen Subscriptions**\n\n- Active Subscriptions: **${activeSubs.length}**\n- Total Subscriptions: **${subscriptions.length}**`,
      grounded_facts: [`${activeSubs.length} active out of ${subscriptions.length} subscriptions.`],
      data_used: { active_subscriptions: activeSubs.length, total_subscriptions: subscriptions.length }
    };
  }

  if (/delivery|pickup|driver|પિકઅપ|डिलीवरी/i.test(qLower)) {
    if (!deliveries.length) {
      return {
        intent: 'provider_deliveries',
        answer: 'No matching records were found. There are no delivery requests for your kitchen yet.',
        grounded_facts: ['0 delivery requests found.'],
        data_used: { delivery_count: 0 }
      };
    }
    const activeDel = deliveries.filter((d) => !['Delivered', 'DELIVERED', 'Cancelled', 'CANCELLED', 'EXPIRED'].includes(d.status));
    const lines = activeDel.slice(0, 5).map(
      (d) => `- Order **${d.orderId}**: ${d.status}${d.assignedDriver?.name ? ` (Driver: ${d.assignedDriver.name})` : ''}`
    );
    return {
      intent: 'provider_deliveries',
      answer: `**🚚 Kitchen Delivery Requests (${activeDel.length} active / ${deliveries.length} total)**\n\n${lines.join('\n') || 'All recent deliveries are completed.'}`,
      grounded_facts: [`${activeDel.length} active deliveries for provider ${pidStr}.`],
      data_used: { active_deliveries: activeDel.length, total_deliveries: deliveries.length }
    };
  }

  const pending = scopedOrders.filter((o) => isPendingStatus(o.status));
  const accepted = scopedOrders.filter((o) => isAcceptedStatus(o.status));
  const completed = scopedOrders.filter((o) => isCompletedStatus(o.status));
  const cancelled = scopedOrders.filter((o) => isCancelledStatus(o.status));
  const uniqueCustomers = new Set(scopedOrders.map((o) => o.customerEmail || o.customerId || o.customerName).filter(Boolean)).size;

  const label = timeframe === 'today' ? "Today's" : timeframe === 'month' ? "This Month's" : 'Overall';
  let extra = '';
  if (/pending|બાકી|पेंडिंग/i.test(qLower) && pending.length) {
    extra = `\n\n**Pending Orders**\n${pending.slice(0, 5).map((o) => `- **${o.orderId}**: ${o.tiffinName || 'Tiffin'} (₹${getOrderAmount(o)})`).join('\n')}`;
  }

  return {
    intent: 'provider_order_summary',
    answer: `**📊 ${label} Order Summary (${provider?.businessName || provider?.name || 'Your Kitchen'})**\n\n- Total Orders: **${scopedOrders.length}**\n- Pending: **${pending.length}**\n- Accepted / In Progress: **${accepted.length}**\n- Completed: **${completed.length}**\n- Cancelled: **${cancelled.length}**\n- Unique Customers: **${uniqueCustomers}**${extra}`,
    grounded_facts: [`Calculated from ${scopedOrders.length} scoped orders for provider ${pidStr}.`],
    data_used: {
      total_orders: scopedOrders.length,
      pending: pending.length,
      accepted: accepted.length,
      completed: completed.length,
      cancelled: cancelled.length
    }
  };
};

const handleDeliveryPartner = async ({ user, driverId, nlu }) => {
  const { qLower, timeframe } = nlu;
  const driver = await Driver.findOne({
    $or: [
      ...(driverId ? [{ driverId }, ...(mongoose.Types.ObjectId.isValid(driverId) ? [{ _id: driverId }] : [])] : []),
      { userId: user._id },
      ...(user.email ? [{ email: user.email }] : [])
    ]
  }).lean();

  const resolvedDriverId = driver?.driverId || driver?._id?.toString() || driverId || user._id.toString();

  const [assignedRequests, openRequests] = await Promise.all([
    DeliveryRequest.find({ 'assignedDriver.driverId': resolvedDriverId }).sort({ createdAt: -1 }).lean(),
    DeliveryRequest.find({ status: { $in: ['Searching Drivers', 'SEARCHING_DRIVERS'] } }).sort({ createdAt: -1 }).limit(10).lean()
  ]);

  const scopedAssigned = filterByTimeframe(assignedRequests, timeframe);
  const scopedOpen = filterByTimeframe(openRequests, timeframe);

  if (/new\s+delivery|available\s+request|open\s+request|pickup\s+request|delivery\s+requests?|નવી\s*ડિલિવરી|नई\s*डिलीवरी/i.test(qLower)) {
    const list = timeframe === 'today' ? scopedOpen : openRequests;
    if (!list.length) {
      return {
        intent: 'driver_open_requests',
        answer: 'No matching records were found. There are currently 0 open delivery requests waiting for pickup.',
        grounded_facts: ['0 Searching Drivers requests found.'],
        data_used: { open_requests: 0 }
      };
    }
    const lines = list.slice(0, 5).map(
      (r, i) => `**${i + 1}. ${r.requestId}** (Order ${r.orderId})\n- Pickup: ${r.pickupAddress?.street || 'Kitchen'}\n- Drop: ${r.deliveryAddress?.street || 'Customer'}\n- Fee: **₹${r.deliveryFee || 40}**`
    );
    return {
      intent: 'driver_open_requests',
      answer: `**🛵 Available Delivery Requests (${list.length})**\n\n${lines.join('\n\n')}`,
      grounded_facts: [`Found ${list.length} open delivery requests.`],
      data_used: { open_requests: list.length }
    };
  }

  if (/earning|earn|income|payout|kamai|કમાણી|कमाई/i.test(qLower)) {
    const completed = scopedAssigned.filter((r) => isCompletedStatus(r.status));
    const totalEarnings = completed.reduce((sum, r) => sum + Number(r.driverPayout || r.deliveryFee || 40), 0);
    const label = timeframe === 'today' ? "Today's" : timeframe === 'month' ? "This Month's" : 'Total';
    return {
      intent: 'driver_earnings',
      answer: `**💰 ${label} Delivery Earnings**\n\n- Completed Deliveries: **${completed.length}**\n- Earnings: **₹${totalEarnings.toLocaleString('en-IN')}**\n- Driver Status: **${driver?.status || 'AVAILABLE'}**`,
      grounded_facts: [`Calculated from ${completed.length} completed deliveries for driver ${resolvedDriverId}.`],
      data_used: { completed_deliveries: completed.length, earnings: totalEarnings }
    };
  }

  const active = assignedRequests.filter((r) => !['Delivered', 'DELIVERED', 'Cancelled', 'CANCELLED', 'EXPIRED'].includes(r.status));
  const completed = scopedAssigned.filter((r) => isCompletedStatus(r.status));

  if (/history|completed|past|પૂરી|इतिहास/i.test(qLower)) {
    if (!completed.length) {
      return {
        intent: 'driver_history',
        answer: 'No matching records were found for completed deliveries in this timeframe.',
        grounded_facts: ['0 completed deliveries found.'],
        data_used: { completed_count: 0 }
      };
    }
    const lines = completed.slice(0, 5).map(
      (r, i) => `**${i + 1}. ${r.requestId}** (Order ${r.orderId}) — Delivered to ${r.customerName} (**₹${r.driverPayout || r.deliveryFee || 40}**)`
    );
    return {
      intent: 'driver_history',
      answer: `**📜 Delivery History (${completed.length} completed)**\n\n${lines.join('\n')}`,
      grounded_facts: [`Found ${completed.length} completed deliveries.`],
      data_used: { completed_count: completed.length }
    };
  }

  const activeLines = active.slice(0, 5).map(
    (r, i) => `**${i + 1}. ${r.requestId}** (${r.status})\n- Pickup: ${r.pickupAddress?.street || 'Kitchen'}\n- Drop: ${r.deliveryAddress?.street || r.customerName}`
  );
  return {
    intent: 'driver_active_deliveries',
    answer: `**🛵 Your Delivery Summary (${driver?.name || user.name || 'Partner'} — ${driver?.status || 'AVAILABLE'})**\n\n- Active Deliveries: **${active.length}**\n- Open Pickup Requests Nearby: **${openRequests.length}**\n- Completed: **${completed.length}**${activeLines.length ? `\n\n${activeLines.join('\n\n')}` : ''}`,
    grounded_facts: [`${active.length} active, ${completed.length} completed, ${openRequests.length} open requests.`],
    data_used: { active_count: active.length, open_count: openRequests.length, completed_count: completed.length }
  };
};

const handleSuperAdmin = async ({ nlu }) => {
  const { qLower, timeframe } = nlu;
  const [users, providers, orders, subscriptions, deliveries, alerts] = await Promise.all([
    User.find({}).select('role isActive createdAt').lean(),
    Provider.find({}).select('name businessName status rating totalOrders isAcceptingOrders').lean(),
    Order.find({}).select('orderId providerId status paymentStatus finalTotal totalAmount mealSubtotal createdAt').lean(),
    Subscription.find({}).select('status amount').lean(),
    DeliveryRequest.find({}).select('status').lean(),
    AiAnomalyEvent.find({ reviewStatus: 'pending' }).select('severity title').lean()
  ]);

  const scopedOrders = filterByTimeframe(orders, timeframe);
  const activeProviders = providers.filter((p) => p.status === 'active');
  const pendingProviders = providers.filter((p) => p.status !== 'active');
  const validOrders = scopedOrders.filter((o) => !isCancelledStatus(o.status));
  const cancelledOrders = scopedOrders.filter((o) => isCancelledStatus(o.status));
  const completedOrders = scopedOrders.filter((o) => isCompletedStatus(o.status));
  const totalRevenue = validOrders.reduce((s, o) => s + getOrderAmount(o), 0);
  const activeDeliveries = deliveries.filter((d) => !['Delivered', 'DELIVERED', 'Cancelled', 'CANCELLED', 'EXPIRED'].includes(d.status));

  if (/highest\s+orders|top\s+provider|best\s+provider|highest\s+rating/i.test(qLower)) {
    const orderCounts = new Map();
    for (const o of orders) {
      const pid = String(o.providerId);
      orderCounts.set(pid, (orderCounts.get(pid) || 0) + 1);
    }
    const ranked = providers
      .map((p) => ({
        name: p.businessName || p.name,
        orders: orderCounts.get(String(p._id)) || p.totalOrders || 0,
        rating: Number(p.rating || 0)
      }))
      .sort((a, b) => (/rating/i.test(qLower) ? b.rating - a.rating : b.orders - a.orders))
      .slice(0, 5);

    const lines = ranked.map((r, i) => `**${i + 1}. ${r.name}** — ${r.orders} orders | ${r.rating.toFixed(1)}/5`);
    return {
      intent: 'admin_top_providers',
      answer: `**🏆 Top Platform Providers**\n\n${lines.join('\n')}`,
      grounded_facts: [`Ranked ${ranked.length} providers from live platform records.`],
      data_used: { provider_count: providers.length }
    };
  }

  if (/active\s+providers|all\s+providers/i.test(qLower)) {
    const lines = activeProviders.slice(0, 8).map((p, i) => `**${i + 1}. ${p.businessName || p.name}** — Rating: ${Number(p.rating || 0).toFixed(1)}/5`);
    return {
      intent: 'admin_active_providers',
      answer: `**🍳 Active Providers (${activeProviders.length} active / ${pendingProviders.length} pending)**\n\n${lines.join('\n') || 'No active providers found.'}`,
      grounded_facts: [`${activeProviders.length} active providers.`],
      data_used: { active_providers: activeProviders.length, pending_providers: pendingProviders.length }
    };
  }

  const customersCount = users.filter((u) => u.role === 'customer').length;
  const providersCount = users.filter((u) => u.role === 'provider').length;
  const driversCount = users.filter((u) => ['delivery', 'driver', 'delivery_partner'].includes(u.role)).length;
  const activeSubs = subscriptions.filter((s) => s.status === 'ACTIVE').length;
  const label = timeframe === 'today' ? "Today's" : timeframe === 'month' ? "This Month's" : 'Platform-Wide';

  return {
    intent: 'admin_platform_overview',
    answer: `**🏛️ ${label} Platform Overview**\n\n- Total Users: **${users.length}** (${customersCount} Customers, ${providersCount} Providers, ${driversCount} Delivery Partners)\n- Kitchens: **${activeProviders.length}** Active (${pendingProviders.length} Pending Approval)\n- Orders: **${scopedOrders.length}** Total (${completedOrders.length} Completed, ${cancelledOrders.length} Cancelled)\n- Revenue (non-cancelled): **₹${totalRevenue.toLocaleString('en-IN')}**\n- Active Deliveries: **${activeDeliveries.length}**\n- Active Subscriptions: **${activeSubs}**\n- Pending Security Alerts: **${alerts.length}**`,
    grounded_facts: [
      `${users.length} users, ${activeProviders.length} active kitchens, ${scopedOrders.length} orders, ₹${totalRevenue} revenue.`
    ],
    data_used: {
      total_users: users.length,
      active_providers: activeProviders.length,
      total_orders: scopedOrders.length,
      total_revenue: totalRevenue,
      active_deliveries: activeDeliveries.length,
      pending_alerts: alerts.length
    }
  };
};

// ============================================================================
// MAIN ENTRY POINT
// ============================================================================

const processAssistantQuery = async ({ user = null, providerId = null, driverId = null, location = null, query }) => {
  const cleanQuery = String(query || '').trim();
  if (!cleanQuery) {
    return {
      model_version: 'tiffinlink-rbac-nlu-v3',
      fallback_used: false,
      intent: 'invalid_query',
      answer: 'Please enter a question so I can help you.',
      grounded_facts: [],
      data_used: {},
      requires_confirmation: false
    };
  }

  if (cleanQuery.length > 500) {
    return {
      model_version: 'tiffinlink-rbac-nlu-v3',
      fallback_used: false,
      intent: 'invalid_query',
      answer: 'Your query is too long. Please keep it under 500 characters.',
      grounded_facts: [],
      data_used: {},
      requires_confirmation: false
    };
  }

  if (INJECTION_PATTERNS.some((pat) => pat.test(cleanQuery))) {
    return {
      model_version: 'tiffinlink-rbac-nlu-v3',
      fallback_used: false,
      intent: 'security_refusal',
      answer: 'I can only answer authorized questions about TiffinLink kitchens, meals, orders, deliveries, and platform metrics.',
      grounded_facts: ['Potential prompt/query injection pattern blocked.'],
      data_used: {},
      requires_confirmation: false
    };
  }

  if (!isDbReady()) {
    return {
      model_version: 'tiffinlink-rbac-nlu-v3',
      fallback_used: true,
      intent: 'db_unavailable',
      answer: 'Live database service is temporarily unavailable. Please try again in a moment.',
      grounded_facts: [],
      data_used: {},
      requires_confirmation: false
    };
  }

  const role = normalizeRole(user?.role);
  const userId = user?._id ? user._id.toString() : 'guest';
  const nlu = parseNlu(cleanQuery);

  const deniedMsg = detectUnauthorizedCrossAccess(nlu.qLower, role);
  if (deniedMsg) {
    return {
      model_version: 'tiffinlink-rbac-nlu-v3',
      fallback_used: false,
      intent: 'rbac_denied',
      answer: deniedMsg,
      grounded_facts: [`RBAC policy enforced for role '${role}'.`],
      data_used: {},
      requires_confirmation: false
    };
  }

  const session = getSessionContext(userId, role);

  let result;
  if (role === 'provider') {
    result = await handleProvider({ user, providerId, nlu, session });
  } else if (role === 'delivery') {
    result = await handleDeliveryPartner({ user, driverId, nlu, session });
  } else if (role === 'admin') {
    result = await handleSuperAdmin({ user, nlu, session });
  } else {
    result = await handleCustomerOrGuest({ user, role, clientLocation: location, nlu, session });
  }

  const prevHistory = session?.history || [];
  saveSessionContext(userId, role, {
    history: [...prevHistory, { role: 'user', text: cleanQuery }, { role: 'assistant', text: result.answer }]
  });

  return {
    model_version: 'tiffinlink-rbac-nlu-v3',
    fallback_used: false,
    role,
    requires_confirmation: false,
    ...result
  };
};

module.exports = {
  processAssistantQuery,
  clearSessionContext,
  normalizeRole
};
