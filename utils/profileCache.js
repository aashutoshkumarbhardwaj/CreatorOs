const redisCache = require("./redisCache");

const PROFILE_TTL = 5 * 60; // 5 minutes in seconds

function getProfileCacheKey(identifier) {
    return `profile:${(identifier || '').toString().toLowerCase()}`;
}

async function getProfileFromCache(identifier) {
    const key = getProfileCacheKey(identifier);
    const data = await redisCache.getJson(key);
    if (data !== null) {
        return { data, fromCache: true };
    }
    return null;
}

async function setProfileInCache(identifier, profileData) {
    const key = getProfileCacheKey(identifier);
    await redisCache.setJson(key, profileData, PROFILE_TTL);
}

async function invalidateProfileCache(identifier) {
    const key = getProfileCacheKey(identifier);
    await redisCache.del(key);
}

module.exports = {
    getProfileCacheKey,
    getProfileFromCache,
    setProfileInCache,
    invalidateProfileCache,
    PROFILE_TTL,
};