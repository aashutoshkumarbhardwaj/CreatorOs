const LEVELS = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
  silent: 100,
};

const REDACTED_KEY_RE =
  /password|secret|token|authorization|cookie|api[-_]?key|private[-_]?key|credit[-_]?card|cvv|\botp\b|totp|refresh/i;

function getConfiguredLevel() {
  const envLevel = String(process.env.LOG_LEVEL || "").toLowerCase();
  if (envLevel in LEVELS) return LEVELS[envLevel];
  if (process.env.NODE_ENV === "test") return LEVELS.silent;
  return LEVELS.info;
}

function redactValue(value, depth = 0) {
  if (depth > 4 || value === null || value === undefined) return value;
  if (value instanceof Error) {
    return {
      name: value.name,
      message: value.message,
      code: value.code,
      stack: process.env.NODE_ENV === "production" ? undefined : value.stack,
    };
  }
  if (Array.isArray(value)) {
    return value.slice(0, 25).map((item) => redactValue(item, depth + 1));
  }
  if (typeof value === "object") {
    const out = {};
    for (const [key, val] of Object.entries(value)) {
      if (REDACTED_KEY_RE.test(key)) {
        out[key] = "[REDACTED]";
      } else {
        out[key] = redactValue(val, depth + 1);
      }
    }
    return out;
  }
  return value;
}

function emit(level, message, meta = {}, sink = process.stdout) {
  const threshold = getConfiguredLevel();
  if ((LEVELS[level] ?? LEVELS.info) < threshold) return null;

  const entry = {
    timestamp: new Date().toISOString(),
    level,
    service: process.env.SERVICE_NAME || "creatoros",
    message: String(message),
    ...redactValue(meta),
  };

  const line = JSON.stringify(entry);
  const stream = level === "error" || level === "warn" ? process.stderr : sink;
  if (stream && typeof stream.write === "function") {
    stream.write(line + "\n");
  }
  return entry;
}

function createLogger(bindings = {}) {
  const log = (level, message, meta = {}) => emit(level, message, { ...bindings, ...meta });
  return {
    debug: (message, meta) => log("debug", message, meta),
    info: (message, meta) => log("info", message, meta),
    warn: (message, meta) => log("warn", message, meta),
    error: (message, meta) => log("error", message, meta),
    child: (extra = {}) => createLogger({ ...bindings, ...extra }),
  };
}

const logger = createLogger();

module.exports = {
  logger,
  createLogger,
  redactValue,
  LEVELS,
};
