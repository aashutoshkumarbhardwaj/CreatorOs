const Url = require('../model/url');

const DAY_MS = 24 * 60 * 60 * 1000;
const ACTIVITY_DAYS = 30;

function dayKey(date) {
    return date.toISOString().slice(0, 10);
}

function formatDay(date) {
    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
}

/**
 * Builds the dashboard from persisted URL counters and bounded aggregates.
 * Visit-history charts describe retained visit events, while the total-click
 * card uses the authoritative per-link counters.
 */
async function getDashboardData(userDoc) {
    const userId = userDoc?._id || null;
    const [urlStats, recentUrlDocs] = await Promise.all([
        userId ? Url.getStatsForUser(userId) : Promise.resolve({ totalLinks: 0, totalClicks: 0, topLink: null }),
        userId ? Url.listForUser(userId, { limit: 5 }) : Promise.resolve([]),
    ]);

    const today = new Date();
    const utcToday = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
    const firstDay = new Date(utcToday - (ACTIVITY_DAYS - 1) * DAY_MS);
    const activity = userId ? await Url.getVisitActivityForUser(userId, firstDay) : [];
    const clickByDay = new Map();
    const referrerCounts = new Map([['direct', 0], ['qr', 0], ['unknown', 0]]);

    activity.forEach((item) => {
        if (clickByDay.has(item.day)) clickByDay.set(item.day, clickByDay.get(item.day) + item.count);
        else clickByDay.set(item.day, item.count);
        const source = referrerCounts.has(item.source) ? item.source : 'unknown';
        referrerCounts.set(source, referrerCounts.get(source) + item.count);
    });

    const labels = [];
    const clicks = [];
    for (let index = 0; index < ACTIVITY_DAYS; index += 1) {
        const day = new Date(utcToday - (ACTIVITY_DAYS - 1 - index) * DAY_MS);
        labels.push(formatDay(day));
        clicks.push(clickByDay.get(dayKey(day)) || 0);
    }

    const referrerTotal = [...referrerCounts.values()].reduce((sum, value) => sum + value, 0);
    const referrerPercent = (source) => referrerTotal
        ? Math.round((referrerCounts.get(source) / referrerTotal) * 100)
        : 0;
    const topLink = urlStats.topLink;

    return {
        stats: {
            totalLinks: urlStats.totalLinks || 0,
            totalClicks: urlStats.totalClicks || 0,
            topPerforming: topLink?.totalClicks || 0,
            joinedOn: userDoc?.createdAt
                ? new Date(userDoc.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
                : 'Unavailable',
        },
        charts: {
            clicksOverview: { labels, data: clicks, hasData: clicks.some((count) => count > 0) },
            topReferrers: {
                labels: ['Direct', 'QR Code', 'Unknown'],
                data: [referrerPercent('direct'), referrerPercent('qr'), referrerPercent('unknown')],
                hasData: referrerTotal > 0,
            },
        },
        recentLinks: (recentUrlDocs || []).map((link) => ({
            originalUrl: link.redirectUrl,
            shortUrl: link.shortId,
            clicks: link.totalClicks || 0,
            date: new Date(link.createdAt || link.linkedAt || Date.now())
                .toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
        })),
    };
}

module.exports = { getDashboardData };
