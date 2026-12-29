const Url = require('../model/url');
const { overview } = require('../services/dashboardOverview');
const redisCache = require('./redisCache');

const DASHBOARD_CACHE_TTL_SECONDS = 30;
const dashboardCacheKey = (userId, days) => `dashboard:v1:${String(userId)}:${days}`;
async function invalidateDashboardCache(userId) {
  if (!userId) return;
  await redisCache.del(dashboardCacheKey(userId, 7), dashboardCacheKey(userId, 30));
}

const DAY_MS = 86400000;
const dayKey = (date) => date.toISOString().slice(0, 10);
const formatDay = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });

function series(keys, rows, field, days, incomplete = false) {
  if (!rows) return null;
  const byDay = new Map();
  for (const row of rows) {
    const key = row.day || row._id;
    byDay.set(key, (byDay.get(key) || 0) + row[field]);
  }
  const values = keys.map((key) => byDay.get(key) || 0);
  const sum = (a, b) => a + b;
  const previous = values.slice(0, days).reduce(sum, 0);
  const data = values.slice(days);
  const total = data.reduce(sum, 0);
  return {
    data,
    total,
    previous,
    incomplete,
    growth: incomplete || !previous ? null : ((total - previous) * 100) / previous,
  };
}

async function getDashboardDataInner(userDoc, range) {
  const userId = userDoc?._id;
  const days = range === '7' ? 7 : 30;
  const now = new Date();
  const midnight = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const dates = Array.from({ length: 2 * days }, (_, i) => new Date(midnight - (2 * days - 1 - i) * DAY_MS));
  const keys = dates.map(dayKey);
  const start = dates[days];
  const labels = dates.slice(days).map((date) => formatDay.format(date));
  const [urlStats, recent, activity, services] = await Promise.all([
    userId ? Url.getStatsForUser(userId) : { totalLinks: 0, totalClicks: 0 },
    userId ? Url.listForUser(userId, { limit: 5, dashboardSummary: true }) : [],
    userId ? Url.getVisitActivityForUser(userId, dates[0]) : [],
    overview(userId, dates[0], start, now),
  ]);
  const metrics = {
    links: series(keys, activity, 'count', days, activity.some((row) => row.partial)),
    pages: series(keys, services.pages?.daily, 'count', days, services.pages?.unknownBefore >= dates[0]),
    views: series(keys, services.bio?.daily, 'views', days),
    clicks: series(keys, services.bio?.daily, 'clicks', days),
  };
  const sources = { direct: 0, qr: 0, unknown: 0 };
  for (const row of activity) {
    if (row.day >= keys[days] && row.day <= keys.at(-1))
      sources[Object.hasOwn(sources, row.source) ? row.source : 'unknown'] += row.count;
  }
  const visits = metrics.links.total;
  return {
    days,
    services,
    metrics,
    labels,
    sources,
    guest: !userId,
    stats: {
      totalLinks: urlStats.totalLinks || 0,
      totalClicks: urlStats.totalClicks || 0,
      topPerforming: urlStats.topLink?.totalClicks || 0,
      joinedOn: userDoc?.createdAt
        ? new Date(userDoc.createdAt).toLocaleDateString('en-US', {
            month: 'short',
            day: 'numeric',
            year: 'numeric',
          })
        : 'Unavailable',
    },
    charts: {
      clicksOverview: { labels, data: metrics.links.data, hasData: visits > 0 },
      topReferrers: {
        labels: ['Direct', 'QR Code', 'Unknown'],
        data: Object.values(sources).map((n) => (visits ? Math.round((100 * n) / visits) : 0)),
        hasData: visits > 0,
      },
    },
    recentLinks: recent.map((link) => ({
      originalUrl: link.redirectUrl,
      shortUrl: link.shortId,
      clicks: link.totalClicks || 0,
      date: new Date(link.createdAt || link.linkedAt || now).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      }),
    })),
  };
}

async function getDashboardDataCached(userDoc, range) {
  const userId = userDoc?._id;
  const days = range === '7' ? 7 : 30;
  const cacheKey = userId ? dashboardCacheKey(userId, days) : null;
  if (cacheKey) {
    const cached = await redisCache.getJson(cacheKey);
    if (cached) return cached;
  }
  const result = await getDashboardDataInner(userDoc, range);
  if (cacheKey) {
    await redisCache.setJson(cacheKey, result, DASHBOARD_CACHE_TTL_SECONDS);
  }
  return result;
}
module.exports = { getDashboardData: getDashboardDataCached, invalidateDashboardCache, dashboardCacheKey };
