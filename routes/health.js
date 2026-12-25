const express = require("express");
const mongoose = require("mongoose");
const packageJson = require("../package.json");
const redisClientModule = require("../utils/redisClient");
const { getLatencyMetrics } = require("../middleware/requestContext");
const { getAllCircuitBreakerSnapshots } = require("../utils/circuitBreaker");
const { isOpenTelemetryLoaded } = require("../utils/tracing");

const router = express.Router();

/**
 * GET /health
 * Diagnostic health check endpoint for production uptime monitoring,
 * load balancers (Nginx), and Railway container probes.
 */
router.get("/health", async (req, res) => {
  const dbState = mongoose.connection.readyState;
  const isMockDb = process.env.USE_MOCK_DB === "true";

  let dbStatus = "disconnected";
  if (isMockDb) {
    dbStatus = "mock";
  } else if (dbState === 1) {
    dbStatus = "connected";
  } else if (dbState === 2) {
    dbStatus = "connecting";
  } else if (dbState === 3) {
    dbStatus = "disconnecting";
  }

  const isHealthy = dbState === 1 || isMockDb;

  let redisStatus = "not_configured";
  if (redisClientModule.hasRedisConfig()) {
    const redisClient = redisClientModule.createCacheRedisClient();
    if (redisClient) {
      let timeoutId;
      try {
        const REDIS_HEALTH_TIMEOUT_MS = 2000;
        const pingPromise =
          typeof redisClient.ping === "function"
            ? redisClient.ping()
            : typeof redisClient.get === "function"
              ? redisClient.get("__healthcheck__")
              : Promise.reject(new Error("Unsupported redis client"));

        const timeoutPromise = new Promise((_, reject) => {
          timeoutId = setTimeout(
            () => reject(new Error("Redis health check timeout")),
            REDIS_HEALTH_TIMEOUT_MS,
          );
        });

        await Promise.race([pingPromise, timeoutPromise]);
        redisStatus = "connected";
      } catch (err) {
        redisStatus = "error";
      } finally {
        if (timeoutId) {
          clearTimeout(timeoutId);
        }
        try {
          if (typeof redisClient.disconnect === "function") {
            redisClient.disconnect();
          } else if (typeof redisClient.quit === "function") {
            redisClient.quit().catch(() => {});
          }
        } catch (_) {}
      }
    }
  }

  const memory = process.memoryUsage();

  const status = {
    status: isHealthy ? "ok" : "degraded",
    timestamp: new Date().toISOString(),
    uptime: Math.floor(process.uptime()),
    database: dbStatus,
    redis: redisStatus,
    version: process.env.npm_package_version || packageJson.version || "1.0.0",
    memory: {
      rssMb: Math.round((memory.rss / (1024 * 1024)) * 100) / 100,
      heapTotalMb: Math.round((memory.heapTotal / (1024 * 1024)) * 100) / 100,
      heapUsedMb: Math.round((memory.heapUsed / (1024 * 1024)) * 100) / 100,
    },
  };

  const httpStatus = isHealthy ? 200 : 503;
  res.status(httpStatus).json(status);
});

/**
 * GET /metrics
 * Metrics endpoint for production observability.
 * Supports Prometheus text exposition format (default) and JSON format.
 */
router.get("/metrics", async (req, res) => {
  const isMockDb = process.env.USE_MOCK_DB === "true";
  const dbConnected = mongoose.connection.readyState === 1 || isMockDb ? 1 : 0;
  const redisConfigured = redisClientModule.hasRedisConfig() ? 1 : 0;
  const memory = process.memoryUsage();
  const cpu = process.cpuUsage();
  const uptime = process.uptime();

  const acceptsJson =
    req.query.format === "json" ||
    (req.headers.accept && req.headers.accept.includes("application/json"));

  const latency = getLatencyMetrics();
  const circuitBreakers = getAllCircuitBreakerSnapshots();
  const otelLoaded = isOpenTelemetryLoaded();

  if (acceptsJson) {
    return res.json({
      uptime_seconds: uptime,
      process_cpu_user_seconds: cpu.user / 1e6,
      process_cpu_system_seconds: cpu.system / 1e6,
      memory_bytes: {
        rss: memory.rss,
        heapTotal: memory.heapTotal,
        heapUsed: memory.heapUsed,
        external: memory.external || 0,
      },
      http_latency_ms: {
        p50: latency.p50Ms,
        p95: latency.p95Ms,
        p99: latency.p99Ms,
        count: latency.count,
        sum: latency.sumMs,
      },
      circuit_breakers: circuitBreakers,
      opentelemetry_loaded: otelLoaded,
      database_connected: dbConnected,
      redis_configured: redisConfigured,
      timestamp: new Date().toISOString(),
    });
  }

  const histogramLines = [
    "# HELP creatoros_http_request_duration_ms HTTP request duration in milliseconds.",
    "# TYPE creatoros_http_request_duration_ms histogram",
    ...latency.buckets.map(
      (b) => `creatoros_http_request_duration_ms_bucket{le="${b.le}"} ${b.count}`,
    ),
    `creatoros_http_request_duration_ms_bucket{le="+Inf"} ${latency.count}`,
    `creatoros_http_request_duration_ms_sum ${latency.sumMs}`,
    `creatoros_http_request_duration_ms_count ${latency.count}`,
    "",
    "# HELP creatoros_http_request_duration_p95_ms Rolling P95 HTTP request latency in milliseconds.",
    "# TYPE creatoros_http_request_duration_p95_ms gauge",
    `creatoros_http_request_duration_p95_ms ${latency.p95Ms}`,
    "",
    "# HELP creatoros_http_request_duration_p99_ms Rolling P99 HTTP request latency in milliseconds.",
    "# TYPE creatoros_http_request_duration_p99_ms gauge",
    `creatoros_http_request_duration_p99_ms ${latency.p99Ms}`,
    "",
  ];

  const metricsText = [
    "# HELP process_uptime_seconds Process uptime in seconds.",
    "# TYPE process_uptime_seconds gauge",
    `process_uptime_seconds ${uptime}`,
    "",
    "# HELP process_cpu_user_seconds_total Total user CPU time spent in seconds.",
    "# TYPE process_cpu_user_seconds_total counter",
    `process_cpu_user_seconds_total ${(cpu.user / 1e6).toFixed(6)}`,
    "",
    "# HELP process_cpu_system_seconds_total Total system CPU time spent in seconds.",
    "# TYPE process_cpu_system_seconds_total counter",
    `process_cpu_system_seconds_total ${(cpu.system / 1e6).toFixed(6)}`,
    "",
    "# HELP nodejs_heap_size_total_bytes Process memory heap total bytes.",
    "# TYPE nodejs_heap_size_total_bytes gauge",
    `nodejs_heap_size_total_bytes ${memory.heapTotal}`,
    "",
    "# HELP nodejs_heap_size_used_bytes Process memory heap used bytes.",
    "# TYPE nodejs_heap_size_used_bytes gauge",
    `nodejs_heap_size_used_bytes ${memory.heapUsed}`,
    "",
    "# HELP nodejs_external_memory_bytes Process external memory bytes.",
    "# TYPE nodejs_external_memory_bytes gauge",
    `nodejs_external_memory_bytes ${memory.external || 0}`,
    "",
    "# HELP creatoros_database_connected Database connection status (1 = connected, 0 = disconnected).",
    "# TYPE creatoros_database_connected gauge",
    `creatoros_database_connected ${dbConnected}`,
    "",
    "# HELP creatoros_redis_configured Redis configuration status (1 = configured, 0 = not configured).",
    "# TYPE creatoros_redis_configured gauge",
    `creatoros_redis_configured ${redisConfigured}`,
    "",
    ...histogramLines,
  ].join("\n");

  res.setHeader("Content-Type", "text/plain; version=0.0.4; charset=utf-8");
  res.send(metricsText);
});

module.exports = router;
