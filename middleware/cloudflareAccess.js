const crypto = require("crypto");
const { fetchWithTimeout } = require("../utils/httpClient");

const JWKS_CACHE_TTL_MS = 60 * 60 * 1000; // 1 hour
const jwksCache = new Map();

function normalizeTeamDomain(raw) {
  const value = String(raw || "").trim().replace(/^https?:\/\//, "").replace(/\/+$/, "");
  if (!value) return "";
  if (!/^[a-z0-9.-]+$/i.test(value)) return "";
  return value.toLowerCase();
}

function getAccessConfig(env = process.env) {
  const enabled = env.CLOUDFLARE_ACCESS_ENABLED === "true";
  const teamDomain = normalizeTeamDomain(env.CLOUDFLARE_ACCESS_TEAM_DOMAIN);
  const audience = String(env.CLOUDFLARE_ACCESS_AUD || "").trim();
  if (!enabled || !teamDomain || !audience) {
    return null;
  }
  return {
    enabled: true,
    teamDomain,
    issuer: `https://${teamDomain}`,
    certsUrl: `https://${teamDomain}/cdn-cgi/access/certs`,
    audience,
  };
}

function decodeBase64UrlJson(segment) {
  const raw = Buffer.from(String(segment), "base64url").toString("utf8");
  return JSON.parse(raw);
}

async function fetchJwks(certsUrl, { forceRefresh = false } = {}) {
  const cached = jwksCache.get(certsUrl);
  if (!forceRefresh && cached && Date.now() < cached.expiresAt) {
    return cached.keys;
  }

  const response = await fetchWithTimeout(certsUrl, {
    method: "GET",
    timeoutMs: 5000,
    breakerName: "cloudflare-access-jwks",
  });
  if (!response.ok) {
    const err = new Error(`Failed to fetch Cloudflare Access JWKS (${response.status})`);
    err.status = 503;
    throw err;
  }
  const data = await response.json();
  const keys = Array.isArray(data?.keys) ? data.keys : [];
  jwksCache.set(certsUrl, { keys, expiresAt: Date.now() + JWKS_CACHE_TTL_MS });
  return keys;
}

/**
 * Verifies a Cloudflare Zero Trust Access JWT (RS256) against the team's JWKS.
 * Performs signature, issuer, audience, nbf, and exp validation, and refreshes
 * JWKS once when an unknown `kid` is encountered (key rotation).
 */
async function verifyAccessJwt(token, config = getAccessConfig(), options = {}) {
  if (!config) {
    const err = new Error("Cloudflare Access is not configured");
    err.status = 503;
    throw err;
  }
  if (typeof token !== "string") {
    const err = new Error("Missing Cloudflare Access JWT");
    err.status = 401;
    throw err;
  }

  const parts = token.trim().split(".");
  if (parts.length !== 3) {
    const err = new Error("Malformed Cloudflare Access JWT");
    err.status = 401;
    throw err;
  }

  let header;
  let payload;
  try {
    header = decodeBase64UrlJson(parts[0]);
    payload = decodeBase64UrlJson(parts[1]);
  } catch {
    const err = new Error("Invalid Cloudflare Access JWT encoding");
    err.status = 401;
    throw err;
  }

  if (header?.alg !== "RS256" || !header?.kid) {
    const err = new Error("Unsupported Cloudflare Access JWT algorithm");
    err.status = 401;
    throw err;
  }

  const nowSec = Math.floor((options.nowMs ?? Date.now()) / 1000);
  if (typeof payload?.exp !== "number" || payload.exp <= nowSec) {
    const err = new Error("Cloudflare Access JWT has expired");
    err.status = 401;
    throw err;
  }
  if (typeof payload?.nbf === "number" && payload.nbf > nowSec + 30) {
    const err = new Error("Cloudflare Access JWT is not yet valid");
    err.status = 401;
    throw err;
  }
  if (payload?.iss !== config.issuer) {
    const err = new Error("Invalid Cloudflare Access JWT issuer");
    err.status = 401;
    throw err;
  }
  const audList = Array.isArray(payload?.aud) ? payload.aud : [payload?.aud];
  if (!audList.includes(config.audience)) {
    const err = new Error("Invalid Cloudflare Access JWT audience");
    err.status = 401;
    throw err;
  }

  const jwksLoader = options.fetchJwks || fetchJwks;
  let keys = await jwksLoader(config.certsUrl, { forceRefresh: false });
  let jwk = keys.find((k) => k && k.kid === header.kid);
  if (!jwk) {
    // Handle key rotation with a single forced refresh
    keys = await jwksLoader(config.certsUrl, { forceRefresh: true });
    jwk = keys.find((k) => k && k.kid === header.kid);
  }
  if (!jwk) {
    const err = new Error("Unknown Cloudflare Access signing key");
    err.status = 401;
    throw err;
  }

  const publicKey = crypto.createPublicKey({ key: jwk, format: "jwk" });
  const signingInput = Buffer.from(`${parts[0]}.${parts[1]}`, "utf8");
  const signature = Buffer.from(parts[2], "base64url");
  const valid = crypto.verify("RSA-SHA256", signingInput, publicKey, signature);
  if (!valid) {
    const err = new Error("Invalid Cloudflare Access JWT signature");
    err.status = 401;
    throw err;
  }

  return payload;
}

/**
 * Express middleware that enforces Cloudflare Access JWT assertions when
 * CLOUDFLARE_ACCESS_ENABLED=true. Passes through when disabled so existing
 * authentication stays untouched in local/non-Cloudflare deployments.
 */
function requireCloudflareAccess(options = {}) {
  return async (req, res, next) => {
    const config = options.config || getAccessConfig();
    if (!config) return next();

    const token =
      req.headers["cf-access-jwt-assertion"] ||
      req.cookies?.CF_Authorization ||
      "";
    try {
      const claims = await verifyAccessJwt(token, config, options);
      req.cloudflareAccess = {
        email: claims.email || null,
        sub: claims.sub || null,
        country: claims.country || null,
        commonName: claims.common_name || null,
      };
      return next();
    } catch (err) {
      return res.status(err.status || 401).json({
        success: false,
        error: "CLOUDFLARE_ACCESS_DENIED",
        message: err.message || "Cloudflare Access verification failed",
      });
    }
  };
}

function getCloudflareClientIp(req) {
  if (process.env.CLOUDFLARE_TRUST_PROXY === "true") {
    const cfIp = req.headers["cf-connecting-ip"];
    if (typeof cfIp === "string" && cfIp.trim()) return cfIp.trim();
  }
  return req.ip;
}

function clearJwksCache() {
  jwksCache.clear();
}

module.exports = {
  getAccessConfig,
  verifyAccessJwt,
  requireCloudflareAccess,
  getCloudflareClientIp,
  clearJwksCache,
};
