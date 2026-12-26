const crypto = require("crypto");
const { fetchWithTimeout } = require("./httpClient");

const REGION = "auto";
const SERVICE = "s3";
const MAX_PRESIGN_SECONDS = 604800; // 7 days

function sha256Hex(input) {
  return crypto.createHash("sha256").update(input).digest("hex");
}

function hmac(key, data) {
  return crypto.createHmac("sha256", key).update(data).digest();
}

function deriveSigningKey(secretAccessKey, dateStamp, region = REGION, service = SERVICE) {
  const kDate = hmac(`AWS4${secretAccessKey}`, dateStamp);
  const kRegion = hmac(kDate, region);
  const kService = hmac(kRegion, service);
  return hmac(kService, "aws4_request");
}

function encodeRfc3986(value) {
  return encodeURIComponent(String(value)).replace(
    /[!'()*]/g,
    (ch) => `%${ch.charCodeAt(0).toString(16).toUpperCase()}`,
  );
}

function encodeObjectKey(key) {
  const cleaned = String(key || "").replace(/^\/+/, "");
  return cleaned.split("/").map(encodeRfc3986).join("/");
}

function formatAmzDate(date = new Date()) {
  const iso = date.toISOString().replace(/[:-]|\.\d{3}/g, "");
  return {
    amzDate: iso,
    dateStamp: iso.slice(0, 8),
  };
}

function getR2Config(env = process.env) {
  const accountId = (env.R2_ACCOUNT_ID || env.CLOUDFLARE_ACCOUNT_ID || "").trim();
  const accessKeyId = (env.R2_ACCESS_KEY_ID || "").trim();
  const secretAccessKey = (env.R2_SECRET_ACCESS_KEY || "").trim();
  const bucket = (env.R2_BUCKET || "").trim();
  const publicBaseUrl = (env.R2_PUBLIC_BASE_URL || "").trim().replace(/\/+$/, "");

  if (!accountId || !accessKeyId || !secretAccessKey || !bucket) {
    return null;
  }

  return {
    accountId,
    accessKeyId,
    secretAccessKey,
    bucket,
    publicBaseUrl,
    host: `${accountId}.r2.cloudflarestorage.com`,
  };
}

function isR2Configured(env = process.env) {
  return Boolean(getR2Config(env));
}

function assertR2Config(config) {
  if (!config) {
    const err = new Error(
      "Cloudflare R2 is not configured. Set R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, and R2_BUCKET.",
    );
    err.code = "R2_NOT_CONFIGURED";
    err.status = 503;
    throw err;
  }
}

function signRequest({
  method,
  key,
  body = Buffer.alloc(0),
  contentType,
  cacheControl,
  config = getR2Config(),
  now = new Date(),
}) {
  assertR2Config(config);
  const { amzDate, dateStamp } = formatAmzDate(now);
  const canonicalUri = `/${encodeRfc3986(config.bucket)}/${encodeObjectKey(key)}`;
  const payloadHash = sha256Hex(body);

  const headerMap = {
    host: config.host,
    "x-amz-content-sha256": payloadHash,
    "x-amz-date": amzDate,
  };
  if (contentType) headerMap["content-type"] = contentType;
  if (cacheControl) headerMap["cache-control"] = cacheControl;

  const sortedNames = Object.keys(headerMap).sort();
  const canonicalHeaders = sortedNames.map((n) => `${n}:${String(headerMap[n]).trim()}\n`).join("");
  const signedHeaders = sortedNames.join(";");

  const canonicalRequest = [
    method.toUpperCase(),
    canonicalUri,
    "",
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join("\n");

  const credentialScope = `${dateStamp}/${REGION}/${SERVICE}/aws4_request`;
  const stringToSign = [
    "AWS4-HMAC-SHA256",
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join("\n");

  const signingKey = deriveSigningKey(config.secretAccessKey, dateStamp);
  const signature = crypto.createHmac("sha256", signingKey).update(stringToSign).digest("hex");

  const headers = {
    ...headerMap,
    Authorization: `AWS4-HMAC-SHA256 Credential=${config.accessKeyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`,
  };
  delete headers.host;

  return {
    url: `https://${config.host}${canonicalUri}`,
    headers,
    canonicalRequest,
    signature,
  };
}

function getPresignedUrl({
  method = "GET",
  key,
  expiresInSeconds = 900,
  config = getR2Config(),
  now = new Date(),
}) {
  assertR2Config(config);
  const ttl = Math.max(1, Math.min(MAX_PRESIGN_SECONDS, Math.floor(Number(expiresInSeconds) || 900)));
  const { amzDate, dateStamp } = formatAmzDate(now);
  const canonicalUri = `/${encodeRfc3986(config.bucket)}/${encodeObjectKey(key)}`;
  const credentialScope = `${dateStamp}/${REGION}/${SERVICE}/aws4_request`;

  const params = new Map([
    ["X-Amz-Algorithm", "AWS4-HMAC-SHA256"],
    ["X-Amz-Credential", `${config.accessKeyId}/${credentialScope}`],
    ["X-Amz-Date", amzDate],
    ["X-Amz-Expires", String(ttl)],
    ["X-Amz-SignedHeaders", "host"],
  ]);

  const canonicalQuery = Array.from(params.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${encodeRfc3986(k)}=${encodeRfc3986(v)}`)
    .join("&");

  const canonicalRequest = [
    method.toUpperCase(),
    canonicalUri,
    canonicalQuery,
    `host:${config.host}\n`,
    "host",
    "UNSIGNED-PAYLOAD",
  ].join("\n");

  const stringToSign = [
    "AWS4-HMAC-SHA256",
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join("\n");

  const signingKey = deriveSigningKey(config.secretAccessKey, dateStamp);
  const signature = crypto.createHmac("sha256", signingKey).update(stringToSign).digest("hex");

  return `https://${config.host}${canonicalUri}?${canonicalQuery}&X-Amz-Signature=${signature}`;
}

function getPublicUrl(key, config = getR2Config()) {
  assertR2Config(config);
  const cleanKey = String(key || "").replace(/^\/+/, "");
  if (config.publicBaseUrl) {
    return `${config.publicBaseUrl}/${encodeObjectKey(cleanKey)}`;
  }
  return getPresignedUrl({ method: "GET", key: cleanKey, expiresInSeconds: 3600, config });
}

async function putObject({
  key,
  body,
  contentType = "application/octet-stream",
  cacheControl = "public, max-age=31536000, immutable",
  timeoutMs = 25000,
  config = getR2Config(),
}) {
  const payload = Buffer.isBuffer(body) ? body : Buffer.from(body);
  const signed = signRequest({
    method: "PUT",
    key,
    body: payload,
    contentType,
    cacheControl,
    config,
  });
  const response = await fetchWithTimeout(signed.url, {
    method: "PUT",
    headers: signed.headers,
    body: payload,
    timeoutMs,
    breakerName: "cloudflare-r2",
  });
  if (!response.ok) {
    const err = new Error(`Cloudflare R2 PUT failed with status ${response.status}`);
    err.code = "R2_UPLOAD_FAILED";
    err.status = 502;
    throw err;
  }
  return {
    key: String(key).replace(/^\/+/, ""),
    url: getPublicUrl(key, config),
    etag: response.headers?.get?.("etag") || null,
    size: payload.length,
  };
}

async function deleteObject({ key, timeoutMs = 15000, config = getR2Config() }) {
  const signed = signRequest({ method: "DELETE", key, config });
  const response = await fetchWithTimeout(signed.url, {
    method: "DELETE",
    headers: signed.headers,
    timeoutMs,
    breakerName: "cloudflare-r2",
  });
  if (!response.ok && response.status !== 404) {
    const err = new Error(`Cloudflare R2 DELETE failed with status ${response.status}`);
    err.code = "R2_DELETE_FAILED";
    err.status = 502;
    throw err;
  }
  return { deleted: true, key: String(key).replace(/^\/+/, "") };
}

async function headObject({ key, timeoutMs = 10000, config = getR2Config() }) {
  const signed = signRequest({ method: "HEAD", key, config });
  const response = await fetchWithTimeout(signed.url, {
    method: "HEAD",
    headers: signed.headers,
    timeoutMs,
    breakerName: "cloudflare-r2",
  });
  if (response.status === 404) return null;
  if (!response.ok) {
    const err = new Error(`Cloudflare R2 HEAD failed with status ${response.status}`);
    err.code = "R2_HEAD_FAILED";
    err.status = 502;
    throw err;
  }
  return {
    key: String(key).replace(/^\/+/, ""),
    contentType: response.headers?.get?.("content-type") || null,
    contentLength: Number(response.headers?.get?.("content-length") || 0),
    etag: response.headers?.get?.("etag") || null,
  };
}

module.exports = {
  getR2Config,
  isR2Configured,
  signRequest,
  getPresignedUrl,
  getPublicUrl,
  putObject,
  deleteObject,
  headObject,
  encodeObjectKey,
  deriveSigningKey,
};
