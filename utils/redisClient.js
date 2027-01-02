const redisUrl = (process.env.REDIS_URI || process.env.REDIS_URL || '').trim();
const upstashRestUrl = (process.env.UPSTASH_REDIS_REST_URL || '').trim();
const upstashRestToken = (process.env.UPSTASH_REDIS_REST_TOKEN || '').trim();

function getUpstashTimeoutMs() {
    const parsed = Number(process.env.UPSTASH_REDIS_TIMEOUT_MS);
    if (Number.isFinite(parsed) && parsed >= 500 && parsed <= 5000) return Math.floor(parsed);
    return 2000;
}

function createUpstashRestClient(url, token) {
    const endpoint = url.replace(/\/$/, '');
    const timeoutMs = getUpstashTimeoutMs();

    async function command(args) {
        const response = await fetch(`${endpoint}/pipeline`, {
            method: 'POST',
            headers: {
                Authorization: `Bearer ${token}`,
                'Content-Type': 'application/json',
            },
            body: JSON.stringify([args]),
            signal: AbortSignal.timeout(timeoutMs),
        });

        if (!response.ok) {
            throw new Error(`Upstash Redis request failed with status ${response.status}`);
        }

        const [result] = await response.json();
        if (result?.error) {
            throw new Error(result.error);
        }

        return result?.result;
    }

    return {
        mode: 'upstash-rest',
        get: (key) => command(['GET', key]),
        set: (key, value, ...options) => command(['SET', key, value, ...options]),
        setex: (key, seconds, value) => command(['SETEX', key, seconds, value]),
        incr: (key) => command(['INCR', key]),
        expire: (key, seconds) => command(['EXPIRE', key, seconds]),
        ttl: (key) => command(['TTL', key]),
        del: (key) => command(['DEL', key]),
        quit: async () => undefined,
    };
}

function createRedisClient(options = {}) {
    if (redisUrl) {
        const IORedis = require('ioredis');
        return new IORedis(redisUrl, {
            maxRetriesPerRequest: options.failFast ? 1 : null,
            connectTimeout: options.failFast ? 800 : 5000,
            commandTimeout: options.failFast ? 300 : undefined,
            enableOfflineQueue: options.failFast ? false : true,
            lazyConnect: true,
            enableReadyCheck: false,
        });
    }

    if (upstashRestUrl && upstashRestToken) {
        return createUpstashRestClient(upstashRestUrl, upstashRestToken);
    }

    return null;
}

function createCacheRedisClient() {
    return createRedisClient({ failFast: true });
}

function hasRedisConfig() {
    return Boolean(redisUrl || (upstashRestUrl && upstashRestToken));
}

module.exports = {
    createRedisClient,
    createCacheRedisClient,
    hasRedisConfig,
};
