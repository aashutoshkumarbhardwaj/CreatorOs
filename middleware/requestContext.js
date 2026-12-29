const crypto = require("crypto");
const { performance } = require("node:perf_hooks");
const { createLogger } = require("../utils/logger");
const { createTraceContext, startSpan } = require("../utils/tracing");

// Histogram buckets in milliseconds for HTTP latency (supports Prometheus histogram_quantile P95/P99)
const BUCKETS_MS = [5, 10, 25, 50, 100, 250, 500, 1000, 2500, 5000];
const MAX_SAMPLE_WINDOW = 2000;

const bucketCounts = new Array(BUCKETS_MS.length).fill(0);
let totalRequests = 0;
let totalDurationMs = 0;
const recentSamples = [];

function recordLatency(durationMs) {
  totalRequests += 1;
  totalDurationMs += durationMs;
  for (let i = 0; i < BUCKETS_MS.length; i += 1) {
    if (durationMs <= BUCKETS_MS[i]) {
      bucketCounts[i] += 1;
    }
  }
  if (recentSamples.length >= MAX_SAMPLE_WINDOW) {
    recentSamples.shift();
  }
  recentSamples.push(durationMs);
}

function percentile(values, p) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil(p * sorted.length) - 1));
  return Math.round(sorted[idx] * 100) / 100;
}

function getLatencyMetrics() {
  return {
    buckets: BUCKETS_MS.map((le, idx) => ({ le, count: bucketCounts[idx] })),
    count: totalRequests,
    sumMs: Math.round(totalDurationMs * 100) / 100,
    p50Ms: percentile(recentSamples, 0.5),
    p95Ms: percentile(recentSamples, 0.95),
    p99Ms: percentile(recentSamples, 0.99),
  };
}

function resetLatencyMetrics() {
  bucketCounts.fill(0);
  totalRequests = 0;
  totalDurationMs = 0;
  recentSamples.length = 0;
}

function requestContext(req, res, next) {
  const incomingId = req.headers["x-request-id"];
  const requestId =
    typeof incomingId === "string" && /^[a-zA-Z0-9._-]{1,128}$/.test(incomingId.trim())
      ? incomingId.trim()
      : crypto.randomUUID();

  const trace = createTraceContext(req.headers["traceparent"]);
  req.requestId = requestId;
  req.traceContext = trace;
  req.log = createLogger({ entryPoint: "http", requestId, traceId: trace.traceId });

  res.setHeader("X-Request-Id", requestId);
  res.setHeader("traceparent", trace.traceparent);

  const startedAt = performance.now();
  const span = startSpan(`${req.method} ${req.path}`, {
    "http.method": req.method,
    "http.target": req.path,
    "request.id": requestId,
  });

  res.on("finish", () => {
    const durationMs = Math.max(0, performance.now() - startedAt);
    recordLatency(durationMs);
    span.end({ attributes: { "http.status_code": res.statusCode } });

    if (req.path === "/health" || req.path === "/metrics") return;
    req.log.info("http_request", {
      method: req.method,
      path: req.path,
      status: res.statusCode,
      durationMs: Math.round(durationMs * 100) / 100,
      userId: req.user?.id || undefined,
    });
  });

  next();
}

module.exports = {
  requestContext,
  getLatencyMetrics,
  resetLatencyMetrics,
  BUCKETS_MS,
};
