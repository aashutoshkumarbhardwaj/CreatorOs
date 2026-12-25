const crypto = require("crypto");

/**
 * OpenTelemetry-compatible tracing wrapper.
 * If @opentelemetry/api is installed and an SDK is registered, spans automatically
 * delegate to the real OpenTelemetry tracer. Otherwise, W3C traceparent IDs are
 * still parsed/generated and propagated cleanly with zero extra runtime overhead.
 */
let otelApi = null;
try {
  // Optional peer dependency — loaded only when present.
  otelApi = require("@opentelemetry/api");
} catch {
  otelApi = null;
}

const TRACEPARENT_RE = /^00-([0-9a-f]{32})-([0-9a-f]{16})-([0-9a-f]{2})$/i;

function parseTraceparent(header) {
  if (typeof header !== "string") return null;
  const match = TRACEPARENT_RE.exec(header.trim());
  if (!match) return null;
  return {
    traceId: match[1].toLowerCase(),
    parentSpanId: match[2].toLowerCase(),
    traceFlags: match[3].toLowerCase(),
  };
}

function formatTraceparent(traceId, spanId, traceFlags = "01") {
  return `00-${traceId}-${spanId}-${traceFlags}`;
}

function createTraceContext(incomingTraceparent) {
  const parsed = parseTraceparent(incomingTraceparent);
  const traceId = parsed ? parsed.traceId : crypto.randomBytes(16).toString("hex");
  const spanId = crypto.randomBytes(8).toString("hex");
  return {
    traceId,
    spanId,
    parentSpanId: parsed ? parsed.parentSpanId : null,
    traceFlags: parsed ? parsed.traceFlags : "01",
    traceparent: formatTraceparent(traceId, spanId, parsed ? parsed.traceFlags : "01"),
  };
}

function startSpan(name, attributes = {}) {
  if (otelApi && otelApi.trace) {
    const tracer = otelApi.trace.getTracer(process.env.SERVICE_NAME || "creatoros");
    const span = tracer.startSpan(name, { attributes });
    return {
      end: (extra = {}) => {
        if (extra.error) {
          span.recordException(extra.error);
          if (otelApi.SpanStatusCode) {
            span.setStatus({ code: otelApi.SpanStatusCode.ERROR, message: extra.error.message });
          }
        }
        if (extra.attributes && typeof span.setAttributes === "function") {
          span.setAttributes(extra.attributes);
        }
        span.end();
      },
    };
  }

  const startedAt = process.hrtime.bigint();
  return {
    name,
    attributes,
    end: () => Number(process.hrtime.bigint() - startedAt) / 1e6,
  };
}

function isOpenTelemetryLoaded() {
  return Boolean(otelApi);
}

module.exports = {
  parseTraceparent,
  formatTraceparent,
  createTraceContext,
  startSpan,
  isOpenTelemetryLoaded,
};
