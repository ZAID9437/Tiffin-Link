const aiConfig = require('../config/aiConfig');

let consecutiveFailures = 0;
let circuitOpenedAt = null;

const isCircuitOpen = () => {
  if (!circuitOpenedAt) return false;
  if (Date.now() - circuitOpenedAt > aiConfig.circuitBreakerCooldownMs) {
    circuitOpenedAt = null;
    consecutiveFailures = 0;
    return false;
  }
  return true;
};

const recordSuccess = () => {
  consecutiveFailures = 0;
  circuitOpenedAt = null;
};

const recordFailure = () => {
  consecutiveFailures += 1;
  if (consecutiveFailures >= aiConfig.circuitBreakerThreshold) {
    circuitOpenedAt = Date.now();
  }
};

const requestAiService = async (path, { method = 'POST', body = null } = {}) => {
  if (isCircuitOpen()) {
    return {
      ok: false,
      fallback: true,
      reason: 'AI service circuit breaker open due to recent failures'
    };
  }

  const url = `${aiConfig.aiServiceUrl}${path}`;
  const attempt = async () => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), aiConfig.requestTimeoutMs);
    try {
      const response = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          'X-AI-Internal-Key': aiConfig.aiInternalApiKey
        },
        body: body ? JSON.stringify(body) : undefined,
        signal: controller.signal
      });
      clearTimeout(timer);

      if (!response.ok) {
        const text = await response.text().catch(() => '');
        return { ok: false, status: response.status, error: text || response.statusText };
      }
      const data = await response.json();
      return { ok: true, data };
    } catch (err) {
      clearTimeout(timer);
      const isConnRefused = err?.cause?.code === 'ECONNREFUSED' || String(err?.message).includes('fetch failed');
      return { ok: false, error: err.message || 'AI request failed', isConnRefused };
    }
  };

  let res = await attempt();
  if (!res.ok && !res.status && !res.isConnRefused) {
    // 1 controlled retry only on transient timeout, never on ECONNREFUSED
    res = await attempt();
  }

  if (res.ok) {
    recordSuccess();
    return { ok: true, data: res.data, fallback: false };
  }

  if (res.isConnRefused) {
    // Open circuit immediately when local AI service is offline so pages never lag
    consecutiveFailures = aiConfig.circuitBreakerThreshold;
    circuitOpenedAt = Date.now();
  } else {
    recordFailure();
  }
  return {
    ok: false,
    fallback: true,
    reason: res.error || `HTTP ${res.status || 'error'}`
  };
};

module.exports = {
  requestAiService,
  isCircuitOpen
};
