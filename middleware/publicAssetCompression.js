const fsp = require("fs/promises");
const path = require("path");
const zlib = require("zlib");
const { promisify } = require("util");

const brotliCompress = promisify(zlib.brotliCompress);
const gzipCompress = promisify(zlib.gzip);

const MIN_COMPRESS_BYTES = 1024;
const MAX_CACHE_ENTRIES = 64;
const MAX_CACHE_BYTES = 4 * 1024 * 1024; // 4 MB compressed cache cap
const CACHE_CONTROL = "public, max-age=3600, s-maxage=86400, stale-while-revalidate=86400";

const CONTENT_TYPES = {
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
};

function negotiateEncoding(acceptEncoding = "") {
  const header = String(acceptEncoding).toLowerCase();
  if (/\bbr\b/.test(header)) return "br";
  if (/\bgzip\b/.test(header)) return "gzip";
  return null;
}

/**
 * Serves public /css/*.css and /js/*.js files with Brotli (or gzip fallback)
 * using Node's built-in zlib module and a bounded in-memory compressed buffer
 * cache keyed by path + encoding (validated against mtimeMs + size).
 * Never touches authenticated/dynamic routes or Range requests.
 */
function createPublicAssetCompression(publicDir) {
  const rootDir = path.resolve(publicDir);
  const cache = new Map();
  let cachedBytes = 0;

  function setCacheEntry(key, entry) {
    if (entry.buffer.length > MAX_CACHE_BYTES) return;
    if (cache.has(key)) {
      cachedBytes -= cache.get(key).buffer.length;
      cache.delete(key);
    }
    while (
      cache.size >= MAX_CACHE_ENTRIES ||
      cachedBytes + entry.buffer.length > MAX_CACHE_BYTES
    ) {
      const oldestKey = cache.keys().next().value;
      if (oldestKey === undefined) break;
      cachedBytes -= cache.get(oldestKey).buffer.length;
      cache.delete(oldestKey);
    }
    cache.set(key, entry);
    cachedBytes += entry.buffer.length;
  }

  return async (req, res, next) => {
    if (!["GET", "HEAD"].includes(req.method) || req.headers.range) {
      return next();
    }

    const match = req.path.match(/^\/(css|js)\/(.+\.(css|js))$/i);
    if (!match) {
      return next();
    }

    const encoding = negotiateEncoding(req.headers["accept-encoding"]);
    if (!encoding) {
      return next();
    }

    let decodedPath;
    try {
      decodedPath = decodeURIComponent(req.path);
    } catch {
      return next();
    }

    const candidate = path.resolve(rootDir, "." + decodedPath);
    if (!candidate.startsWith(rootDir + path.sep)) {
      return next();
    }

    let stat;
    try {
      stat = await fsp.stat(candidate);
      if (!stat.isFile() || stat.size < MIN_COMPRESS_BYTES) {
        return next();
      }
    } catch {
      return next();
    }

    const ext = path.extname(candidate).toLowerCase();
    const contentType = CONTENT_TYPES[ext];
    if (!contentType) {
      return next();
    }

    const etag = `W/"${stat.size.toString(16)}-${Math.floor(stat.mtimeMs).toString(16)}-${encoding}"`;
    res.setHeader("Vary", "Accept-Encoding");
    res.setHeader("ETag", etag);
    res.setHeader("Last-Modified", stat.mtime.toUTCString());
    res.setHeader("Cache-Control", CACHE_CONTROL);
    res.setHeader("Content-Type", contentType);
    res.setHeader("Content-Encoding", encoding);
    res.locals.publicAsset = true;

    if (req.headers["if-none-match"] === etag) {
      return res.status(304).end();
    }

    if (req.method === "HEAD") {
      return res.status(200).end();
    }

    const cacheKey = `${candidate}:${encoding}`;
    const existing = cache.get(cacheKey);
    if (existing && existing.etag === etag) {
      // Refresh LRU order
      cache.delete(cacheKey);
      cache.set(cacheKey, existing);
      res.setHeader("Content-Length", existing.buffer.length);
      return res.status(200).send(existing.buffer);
    }

    try {
      const raw = await fsp.readFile(candidate);
      const compressed =
        encoding === "br"
          ? await brotliCompress(raw, {
              params: {
                [zlib.constants.BROTLI_PARAM_QUALITY]: 4,
              },
            })
          : await gzipCompress(raw, { level: 6 });

      setCacheEntry(cacheKey, { etag, buffer: compressed });
      res.setHeader("Content-Length", compressed.length);
      return res.status(200).send(compressed);
    } catch (err) {
      if (err && err.code === "ENOENT") return next();
      return next(err);
    }
  };
}

module.exports = { createPublicAssetCompression, negotiateEncoding };
