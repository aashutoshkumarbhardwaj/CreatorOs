const { createCacheRedisClient, hasRedisConfig } = require("./redisClient");

const FAILURE_COOLDOWN_MS = 30_000;

let sharedClient = null;
let initialized = false;
let disabledUntil = 0;

function isCoolingDown() {
  return Date.now() < disabledUntil;
}

function tripCooldown(err) {
  disabledUntil = Date.now() + FAILURE_COOLDOWN_MS;
  const cause = err?.cause?.code || err?.cause?.message;
  const reason = cause ? `${err?.message || err} (${cause})` : (err?.message || err);
  console.warn("[RedisCache] Unavailable, bypassing cache for 30s:", reason);
}

function getClient() {
  if (!hasRedisConfig() || isCoolingDown()) {
    return null;
  }
  if (!initialized) {
    initialized = true;
    sharedClient = createCacheRedisClient();
    if (sharedClient && typeof sharedClient.on === "function") {
      sharedClient.on("error", () => {
        // Prevent unhandled error events; cooldown handles fast bypass.
        disabledUntil = Date.now() + FAILURE_COOLDOWN_MS;
      });
    }
  }
  return sharedClient;
}

async function getJson(key) {
  const client = getClient();
  if (!client) return null;
  try {
    const raw = await client.get(key);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch (err) {
    tripCooldown(err);
    return null;
  }
}

async function setJson(key, value, ttlSeconds = 60) {
  const client = getClient();
  if (!client) return false;
  try {
    await client.setex(key, Math.max(1, Math.floor(ttlSeconds)), JSON.stringify(value));
    return true;
  } catch (err) {
    tripCooldown(err);
    return false;
  }
}

async function del(...keys) {
  const flatKeys = keys.flat().filter(Boolean);
  if (!flatKeys.length) return 0;
  const client = getClient();
  if (!client) return 0;
  try {
    return await client.del(...flatKeys);
  } catch (err) {
    tripCooldown(err);
    return 0;
  }
}

async function getOrSet(key, ttlSeconds, loader) {
  const cached = await getJson(key);
  if (cached !== null) {
    return { value: cached, hit: true };
  }
  const value = await loader();
  if (value !== undefined && value !== null) {
    await setJson(key, value, ttlSeconds);
  }
  return { value, hit: false };
}

function resetClientForTests() {
  sharedClient = null;
  initialized = false;
  disabledUntil = 0;
}

module.exports = {
  getClient,
  getJson,
  setJson,
  del,
  getOrSet,
  resetClientForTests,
};
