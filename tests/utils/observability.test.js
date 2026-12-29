const express = require("express");
const request = require("supertest");
const { redactValue, createLogger } = require("../../utils/logger");
const { parseTraceparent, createTraceContext, startSpan } = require("../../utils/tracing");
const {
  requestContext,
  getLatencyMetrics,
  resetLatencyMetrics,
} = require("../../middleware/requestContext");
const healthRoutes = require("../../routes/health");

describe("Observability (logger, tracing, P95 metrics)", () => {
  beforeEach(() => {
    resetLatencyMetrics();
  });

  it("redacts sensitive keys recursively in structured logs", () => {
    const cleaned = redactValue({
      user: "alice",
      password: "secret",
      headers: { Authorization: "Bearer abc", "x-api-key": "key-123" },
      nested: [{ token: "t1", ok: true }],
    });
    expect(cleaned.user).toBe("alice");
    expect(cleaned.password).toBe("[REDACTED]");
    expect(cleaned.headers.Authorization).toBe("[REDACTED]");
    expect(cleaned.headers["x-api-key"]).toBe("[REDACTED]");
    expect(cleaned.nested[0].token).toBe("[REDACTED]");
    expect(cleaned.nested[0].ok).toBe(true);
  });

  it("parses and propagates W3C traceparent headers", () => {
    const incoming = "00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01";
    const parsed = parseTraceparent(incoming);
    expect(parsed.traceId).toBe("4bf92f3577b34da6a3ce929d0e0e4736");
    expect(parsed.parentSpanId).toBe("00f067aa0ba902b7");

    const ctx = createTraceContext(incoming);
    expect(ctx.traceId).toBe(parsed.traceId);
    expect(ctx.spanId).not.toBe(parsed.parentSpanId);
    expect(ctx.traceparent).toMatch(/^00-4bf92f3577b34da6a3ce929d0e0e4736-[0-9a-f]{16}-01$/);

    const span = startSpan("test-op", { step: 1 });
    expect(() => span.end()).not.toThrow();
    expect(createLogger({ component: "test" }).child).toBeInstanceOf(Function);
  });

  it("records request IDs, traceparent, and P95/P99 latency metrics on /metrics", async () => {
    const app = express();
    app.use(requestContext);
    app.use("/", healthRoutes);
    app.get("/ping", (_req, res) => res.json({ ok: true }));

    const res = await request(app).get("/ping").set("X-Request-Id", "req-abc-123");
    expect(res.status).toBe(200);
    expect(res.headers["x-request-id"]).toBe("req-abc-123");
    expect(res.headers.traceparent).toMatch(/^00-[0-9a-f]{32}-[0-9a-f]{16}-[0-9a-f]{2}$/);

    const latency = getLatencyMetrics();
    expect(latency.count).toBe(1);
    expect(latency.p95Ms).toBeGreaterThanOrEqual(0);

    const metricsJson = await request(app).get("/metrics?format=json");
    expect(metricsJson.status).toBe(200);
    expect(metricsJson.body.http_latency_ms).toHaveProperty("p95");
    expect(metricsJson.body.http_latency_ms).toHaveProperty("p99");

    const metricsProm = await request(app).get("/metrics");
    expect(metricsProm.status).toBe(200);
    expect(metricsProm.text).toContain("creatoros_http_request_duration_ms_bucket");
    expect(metricsProm.text).toContain("creatoros_http_request_duration_p95_ms");
  });
});
