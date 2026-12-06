const BASE_URL = 'http://localhost:5000/api/ai';

const aiFetch = async (path, { method = 'GET', body = null } = {}) => {
  const token = localStorage.getItem('tiffinlink_access_token');
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${BASE_URL}${path}`, {
    method,
    headers,
    credentials: 'include',
    body: body ? JSON.stringify(body) : undefined
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401) {
      throw new Error('Your session has expired. Please sign in again.');
    }
    throw new Error(data.message || `AI API error (${res.status})`);
  }
  return data;
};

export const getAiStatus = () => aiFetch('/status');
export const fetchSmartProviderMatches = (params = {}) => {
  const hasToken = Boolean(localStorage.getItem('tiffinlink_access_token'));
  return aiFetch(hasToken ? '/provider-matching' : '/public/provider-matching', {
    method: 'POST',
    body: params
  });
};
export const fetchMealRecommendations = (limit = 6, budget = '') => {
  const hasToken = Boolean(localStorage.getItem('tiffinlink_access_token'));
  const base = hasToken ? '/meal-recommendations' : '/public/meal-recommendations';
  return aiFetch(`${base}?limit=${limit}${budget ? `&budget=${budget}` : ''}`);
};
export const fetchDemandForecast = (horizonDays = 7, providerId = '') =>
  aiFetch(`/demand-forecast?horizonDays=${horizonDays}${providerId ? `&providerId=${providerId}` : ''}`);
export const runFraudAnalysis = () =>
  aiFetch('/fraud-analysis', { method: 'POST' });
export const fetchFraudAlerts = () => aiFetch('/fraud-alerts');
export const reviewFraudAlert = (id, reviewStatus, reviewNotes = '') =>
  aiFetch(`/fraud-alerts/${id}/review`, {
    method: 'PATCH',
    body: { reviewStatus, reviewNotes }
  });
export const fetchDeliveryRecommendations = () => aiFetch('/delivery-recommendations');
export const queryAiAssistant = (query, location = null) => {
  const hasToken = Boolean(localStorage.getItem('tiffinlink_access_token'));
  return aiFetch(hasToken ? '/assistant/query' : '/public/assistant', {
    method: 'POST',
    body: { query, ...(location ? { location } : {}) }
  });
};
export const submitAiFeedback = (module, targetId, helpful, comment = '') =>
  aiFetch('/feedback', { method: 'POST', body: { module, targetId, helpful, comment } });
