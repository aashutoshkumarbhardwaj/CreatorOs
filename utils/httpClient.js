const { getCircuitBreaker } = require("./circuitBreaker");

const DEFAULT_TIMEOUT_MS = 10_000;

/**
 * Outbound HTTP helper built on global fetch with mandatory timeout
 * (via AbortSignal.timeout) and optional circuit breaker isolation.
 */
async function fetchWithTimeout(url, options = {}) {
  const {
    timeoutMs = DEFAULT_TIMEOUT_MS,
    breakerName,
    breakerOptions,
    signal: callerSignal,
    ...fetchOptions
  } = options;

  const effectiveTimeout = Number.isFinite(timeoutMs) && timeoutMs > 0 ? timeoutMs : DEFAULT_TIMEOUT_MS;
  const timeoutSignal = AbortSignal.timeout(effectiveTimeout);
  const signal =
    callerSignal && typeof AbortSignal.any === "function"
      ? AbortSignal.any([callerSignal, timeoutSignal])
      : callerSignal || timeoutSignal;

  const perform = async () => {
    const response = await fetch(url, { ...fetchOptions, signal });
    // Treat 5xx upstream errors as circuit failures when a breaker is enabled
    if (breakerName && response.status >= 500) {
      const error = new Error(`Upstream HTTP ${response.status}`);
      error.status = response.status;
      error.response = response;
      throw error;
    }
    return response;
  };

  if (!breakerName) {
    return perform();
  }

  const breaker = getCircuitBreaker(breakerName, breakerOptions);
  return breaker.execute(perform);
}

module.exports = {
  fetchWithTimeout,
  DEFAULT_TIMEOUT_MS,
};
