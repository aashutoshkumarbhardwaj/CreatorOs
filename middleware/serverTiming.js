const { performance } = require("node:perf_hooks");

function serverTiming(req, res, next) {
  const startedAt = performance.now();
  const measurements = [];
  let completed = false;

  res.locals.recordServerTiming = (name, durationMs) => {
    if (!/^[a-zA-Z0-9_-]{1,30}$/.test(name) || !Number.isFinite(durationMs) || durationMs < 0) return;
    measurements.push(`${name};dur=${Math.max(0, durationMs).toFixed(1)}`);
  };

  const originalEnd = res.end;
  res.end = function end(...args) {
    if (!completed && !res.headersSent) {
      completed = true;
      const existing = res.getHeader("Server-Timing");
      const fields = existing ? [String(existing)] : [];
      fields.push(...measurements, `app;dur=${Math.max(0, performance.now() - startedAt).toFixed(1)}`);
      res.setHeader("Server-Timing", fields.join(", "));
    }
    return originalEnd.apply(this, args);
  };

  next();
}

module.exports = serverTiming;
