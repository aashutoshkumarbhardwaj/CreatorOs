const crypto = require("crypto");
const IdempotencyKey = require("../model/idempotencyKey");

const DEFAULT_TTL_SECONDS = 24 * 60 * 60;
const MAX_KEY_LENGTH = 200;

function canonicalize(value) {
  if (Array.isArray(value)) return value.map(canonicalize);
  if (value && typeof value === "object") {
    const sorted = {};
    for (const key of Object.keys(value).sort()) {
      sorted[key] = canonicalize(value[key]);
    }
    return sorted;
  }
  return value;
}

function hashRequestBody(body) {
  const payload = body === undefined ? "" : JSON.stringify(canonicalize(body));
  return crypto.createHash("sha256").update(payload).digest("hex");
}

/**
 * Reusable stateless Idempotency-Key middleware backed by MongoDB TTL records.
 * When a client omits the header, the request proceeds normally.
 * When provided, duplicate completed requests replay the stored JSON response,
 * mismatched payloads return 409, and in-flight duplicates return 409.
 */
function idempotencyMiddleware({ scopePrefix = "http", ttlSeconds = DEFAULT_TTL_SECONDS } = {}) {
  return async (req, res, next) => {
    const rawKey = req.headers["idempotency-key"];
    if (!rawKey) return next();

    const key = String(rawKey).trim();
    if (!key || key.length > MAX_KEY_LENGTH) {
      return res.status(400).json({
        success: false,
        message: "Invalid Idempotency-Key header",
      });
    }

    const actor = req.user?.id ? `user:${req.user.id}` : `ip:${req.ip || "anon"}`;
    const scope = `${scopePrefix}:${actor}:${req.method}:${req.baseUrl || ""}${req.path || ""}`;
    const requestHash = hashRequestBody(req.body);
    const expiresAt = new Date(Date.now() + Math.max(60, ttlSeconds) * 1000);

    let record;
    try {
      record = await IdempotencyKey.create({
        scope,
        key,
        requestHash,
        status: "processing",
        expiresAt,
      });
    } catch (err) {
      if (err && err.code === 11000) {
        const existing = await IdempotencyKey.findOne({ scope, key }).lean();
        if (!existing) {
          return res.status(409).json({
            success: false,
            message: "Duplicate request is already being processed",
          });
        }
        if (existing.requestHash !== requestHash) {
          return res.status(409).json({
            success: false,
            message: "Idempotency-Key was already used with a different request payload",
          });
        }
        if (existing.status === "completed") {
          res.setHeader("Idempotent-Replayed", "true");
          return res.status(existing.statusCode || 200).json(existing.responseBody);
        }
        if (existing.status === "processing") {
          return res.status(409).json({
            success: false,
            message: "A request with this Idempotency-Key is currently in progress",
          });
        }
        // Failed previous attempt: atomically reclaim it so concurrent retries cannot both run.
        const reclaimed = await IdempotencyKey.findOneAndUpdate(
          { _id: existing._id, status: "failed" },
          { $set: { status: "processing", expiresAt } },
        );
        if (!reclaimed) {
          return res.status(409).json({
            success: false,
            message: "A request with this Idempotency-Key is currently in progress",
          });
        }
        record = reclaimed;
      } else {
        return next(err);
      }
    }

    const originalJson = res.json.bind(res);
    res.json = (body) => {
      const statusCode = res.statusCode || 200;
      const status = statusCode >= 500 ? "failed" : "completed";
      IdempotencyKey.updateOne(
        { scope, key },
        {
          $set: {
            status,
            statusCode,
            responseBody: status === "completed" ? body : null,
            expiresAt,
          },
        },
      ).catch(() => {});
      return originalJson(body);
    };

    res.on("close", () => {
      if (!res.writableEnded && record) {
        IdempotencyKey.updateOne(
          { scope, key, status: "processing" },
          { $set: { status: "failed" } },
        ).catch(() => {});
      }
    });

    return next();
  };
}

module.exports = {
  idempotencyMiddleware,
  hashRequestBody,
};
