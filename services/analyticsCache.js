'use strict';

const {
  build,
  options
} = require('./analyticsWorkspace');
const shared = require('../utils/redisCache');
const TTL_MS = 15000,
  MAX_ENTRIES = 128,
  MAX_ACTIVE = 8,
  MAX_ENTRY_BYTES = 131072;
const cache = new Map(),
  pending = new Map();
let active = 0;
const overloaded = () => Object.assign(new Error('Analytics is busy. Please try again in a moment.'), {
  status: 503, retryAfter:2
});
async function summary(owner, input = {}) {
  const normalized = options(input);
  const key = 'analytics:v4:' + JSON.stringify([String(owner), normalized.range, normalized.shortLinkId, normalized.creatorId]);
  const force = input.refresh === true;
  const cached = cache.get(key);
  if (!force && cached && cached.until > Date.now()) return cached.value;
  if (pending.has(key)) return pending.get(key);
  if (active >= MAX_ACTIVE) throw overloaded();
  active++;
  const task = (async () => {
    if (!force) {
      const saved = await shared.getJson(key);
      const age=Date.now()-Date.parse(saved?.generatedAt);
      if (saved?.generatedAt && age>=0 && age<TTL_MS) {
        remember(key, saved);
        return saved;
      }
    }
    const value = await build(owner, normalized);
    if (!value.issues.length && remember(key, value)) await shared.setJson(key, value, TTL_MS / 1000);
    return value;
  })();
  pending.set(key, task);
  try {
    return await task;
  } finally {
    pending.delete(key);
    active--;
  }
}
function remember(key, value) {
  if (Buffer.byteLength(JSON.stringify(value)) > MAX_ENTRY_BYTES) return false;
  cache.delete(key);
  if (cache.size >= MAX_ENTRIES) cache.delete(cache.keys().next().value);
  cache.set(key, {
    value,
    until: Date.parse(value.generatedAt) + TTL_MS
  });
  return true;
}
function reset() {
  cache.clear();
  pending.clear();
  active = 0;
}
module.exports = {
  summary,
  reset,
  TTL_MS,
  MAX_ENTRIES,
  MAX_ACTIVE,
  MAX_ENTRY_BYTES
};
