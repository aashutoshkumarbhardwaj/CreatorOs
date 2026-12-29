const dayLabel = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
const contentDate = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" });

// Each module can be unavailable independently. Catch synchronous query
// construction errors as well as asynchronous failures.
async function optional(load, fallback = []) {
  try {
    return (await load()) ?? fallback;
  } catch {
    return fallback;
  }
}

/**
 * Aggregates analytics across all CreatorOS modules:
 * 1. Smart Bio (all pages + v2 BioAnalyticsEvent)
 * 2. URL Shortener (Titli)
 * 3. Pages & Files (ResourcePage + VaultFile + Upload)
 * 4. Creator CRM
 * 5. DM Automation
 * 6. Content OS & Posts
 * 7. Built-in RUM & Web Vitals Telemetry
 */
async function buildUnifiedAnalyticsData(userId, options = {}) {
  const range = options.range || "30";
  const shortLinkId = options.shortLinkId || null;
  const creatorIdFilter = options.creatorId || null;

  const daysCount = range === "7" ? 7 : range === "90" ? 90 : range === "365" || range === "all" ? 365 : 30;
  const now = new Date();
  const cutoffDate = new Date(now.getTime() - daysCount * 24 * 60 * 60 * 1000);
  const prevCutoffDate = new Date(now.getTime() - daysCount * 2 * 24 * 60 * 60 * 1000);

  // Lazy require models safely
  let Url, BioProfile, VaultFile, Upload, ResourcePage, CrmDeal, DmTrigger, ContentOs, Post, Creator, AnalyticsSnapshot;
  let BioAnalyticsEvent, telemetryService;
  try { Url = require("../model/url"); } catch {}
  try { BioProfile = require("../model/bioProfile"); } catch {}
  try { VaultFile = require("../model/vaultFile"); } catch {}
  try { Upload = require("../model/upload"); } catch {}
  try { ResourcePage = require("../model/resourcePage"); } catch {}
  try { CrmDeal = require("../model/crmDeal"); } catch {}
  try { DmTrigger = require("../model/dmTrigger"); } catch {}
  try { ContentOs = require("../model/contentOs"); } catch {}
  try { Post = require("../model/post"); } catch {}
  try { Creator = require("../model/creator"); } catch {}
  try { AnalyticsSnapshot = require("../model/analyticsSnapshot"); } catch {}
  try { BioAnalyticsEvent = require("../model/bioAnalyticsEvent"); } catch {}
  try { telemetryService = require("../services/telemetryService"); } catch {}

  const owner = { userId };
  const scoped = { $or: [{ creatorId: userId }, { userId }] };

  const [
    userUrls,
    bioProfilesRaw,
    vaultFiles,
    uploads,
    resourcePages,
    crmDeals,
    dmTriggers,
    contentOsItems,
    posts,
    audience,
  ] = await Promise.all([
    optional(() => Url.find(
      shortLinkId ? { userId, shortId: shortLinkId } : owner,
      "shortId redirectUrl title totalClicks createdAt visitHistory",
    ).lean()),
    optional(() => BioProfile.find(owner, "stats links schemaVersion handle username publishingStatus").lean()),
    optional(() => VaultFile.find(owner, "originalName size downloads createdAt").lean()),
    optional(() => Upload.find(owner, "size createdAt").lean()),
    optional(() => ResourcePage.find(owner, "title slug status viewCount dailyViews publishedAt updatedAt createdAt").lean()),
    optional(() => CrmDeal.find(scoped, "stage createdAt").lean()),
    optional(() => DmTrigger.find(scoped, "isActive createdAt").lean()),
    optional(() => ContentOs.find(owner, "status type createdAt").lean()),
    optional(() => Post.find(scoped, "views likes comments postedAt createdAt").lean()),
    optional(async () => {
      const creator = await Creator.findOne(creatorIdFilter ? { _id: creatorIdFilter, userId } : owner).lean();
      if (!creator) return null;
      const snapshot = await optional(() => AnalyticsSnapshot.findOne(
        { creatorId: creator._id },
        { followers: 1 },
        { sort: { createdAt: -1 } },
      ).lean(), null);
      return snapshot?.followers ?? creator.followersCount ?? null;
    }, null),
  ]);

  const bioProfiles = Array.isArray(bioProfilesRaw) ? bioProfilesRaw : (bioProfilesRaw ? [bioProfilesRaw] : []);
  const bioProfile = bioProfiles[0] || null;

  // Use the same UTC buckets as the chart, independent of the rolling cutoff.
  const firstDay = Math.floor(now.getTime() / 86400000) - daysCount + 1;
  const dailyClicks = Array(daysCount).fill(0);
  let totalShortClicks = 0;
  let periodShortClicks = 0;
  let prevShortClicks = 0;
  const breakdown = { device: {}, browser: {}, referrer: {}, country: {} };
  const timestampsList = [];

  (userUrls || []).forEach((url) => {
    totalShortClicks += (url.totalClicks || 0);
    (url.visitHistory || []).forEach((v) => {
      const vDate = new Date(v.timestamp || v.date);
      if (!Number.isFinite(vDate.getTime())) return;
      const index = Math.floor(vDate.getTime() / 86400000) - firstDay;
      if (index >= 0 && index < daysCount) dailyClicks[index]++;
      if (vDate >= cutoffDate && vDate <= now) {
        periodShortClicks++;
        timestampsList.push(vDate);
        if (v.device) breakdown.device[v.device] = (breakdown.device[v.device] || 0) + 1;
        if (v.browser) breakdown.browser[v.browser] = (breakdown.browser[v.browser] || 0) + 1;
        if (v.referrer) breakdown.referrer[v.referrer] = (breakdown.referrer[v.referrer] || 0) + 1;
        if (v.country) breakdown.country[v.country] = (breakdown.country[v.country] || 0) + 1;
      } else if (vDate >= prevCutoffDate && vDate < cutoffDate && vDate <= now) {
        prevShortClicks++;
      }
    });
  });

  // 2. SMART BIO DATA (aggregated across all user Smart Bio pages)
  const bioViews = bioProfiles.reduce((sum, p) => sum + (p?.stats?.views || 0), 0);
  const bioClicks = bioProfiles.reduce((sum, p) => sum + (p?.stats?.clicks || 0), 0);
  const bioLinksCount = bioProfiles.reduce((sum, p) => sum + (p?.links?.length || 0), 0);
  const bioEventCounts = new Map();
  let bioEventCoverage = "not_configured";
  let bioFirstEventDate = null;

  const v2BioIds = bioProfiles.filter((p) => p?.schemaVersion === 2 && p?._id).map((p) => p._id);
  if (v2BioIds.length > 0 && BioAnalyticsEvent) {
    const retentionStart = new Date(now.getTime() - 180 * 24 * 60 * 60 * 1000);
    const eventStart = cutoffDate > retentionStart ? cutoffDate : retentionStart;
    try {
      const [eventData] = await BioAnalyticsEvent.aggregate([
        { $match: { pageId: { $in: v2BioIds }, timestamp: { $gte: retentionStart, $lte: now } } },
        {
          $facet: {
            daily: [
              { $match: { timestamp: { $gte: eventStart } } },
              {
                $group: {
                  _id: {
                    date: { $dateToString: { format: "%Y-%m-%d", date: "$timestamp", timezone: "UTC" } },
                    type: "$type",
                  },
                  count: { $sum: 1 },
                },
              },
            ],
            firstEvent: [{ $group: { _id: null, first: { $min: "$timestamp" } } }],
          },
        },
      ]).option({ maxTimeMS: 10000 });
      (eventData?.daily || []).forEach(({ _id, count }) => bioEventCounts.set(`${_id.date}:${_id.type}`, count));
      bioFirstEventDate = eventData?.firstEvent?.[0]?.first || null;
      bioEventCoverage = bioFirstEventDate ? "observed" : "no_observed_events";
    } catch {
      bioEventCoverage = "unavailable";
    }
  }

  // 3. PAGES & FILES (Vault + Uploads + ResourcePages)
  const totalVaultFiles = (vaultFiles?.length || 0) + (uploads?.length || 0);
  const totalStorageBytes = [...(vaultFiles || []), ...(uploads || [])].reduce((sum, f) => sum + (f.size || 0), 0);
  const totalStorageMB = (totalStorageBytes / (1024 * 1024)).toFixed(1);
  const totalDownloads = (vaultFiles || []).reduce((sum, f) => sum + (Number(f.downloads) || 0), 0);

  [...(vaultFiles || []), ...(uploads || [])].forEach((f) => {
    if (f.createdAt) timestampsList.push(new Date(f.createdAt));
  });

  const totalPages = (resourcePages || []).length;
  const publishedPages = (resourcePages || []).filter((p) => p.status === "published").length;
  const draftPages = totalPages - publishedPages;
  const totalPageViews = (resourcePages || []).reduce((sum, p) => sum + (Number(p.viewCount) || 0), 0);
  const pageViewsByDay = new Map();

  (resourcePages || []).forEach((p) => {
    if (p.updatedAt || p.createdAt) timestampsList.push(new Date(p.updatedAt || p.createdAt));
    if (p.dailyViews && typeof p.dailyViews === "object") {
      const entries = p.dailyViews instanceof Map ? Array.from(p.dailyViews.entries()) : Object.entries(p.dailyViews);
      entries.forEach(([day, count]) => {
        pageViewsByDay.set(day, (pageViewsByDay.get(day) || 0) + (Number(count) || 0));
      });
    }
  });

  // 4. CREATOR CRM DATA
  const totalDeals = (crmDeals || []).length;
  const closedWonDeals = (crmDeals || []).filter((d) => d.stage === "closed_won").length;
  const conversionRate = totalDeals > 0 ? Number(((closedWonDeals / totalDeals) * 100).toFixed(1)) : null;
  const totalRevenue = null;

  (crmDeals || []).forEach((d) => { if (d.createdAt) timestampsList.push(new Date(d.createdAt)); });

  const pipelineStages = {
    lead: (crmDeals || []).filter((d) => d.stage === "lead").length,
    outreach: (crmDeals || []).filter((d) => d.stage === "outreach").length,
    negotiation: (crmDeals || []).filter((d) => d.stage === "negotiation").length,
    contract: (crmDeals || []).filter((d) => d.stage === "contract").length,
    closed_won: closedWonDeals,
    closed_lost: (crmDeals || []).filter((d) => d.stage === "closed_lost").length,
  };

  // 5. DM AUTOMATION DATA
  const activeDmTriggers = (dmTriggers || []).filter((t) => t.isActive).length;
  const totalDmTriggers = (dmTriggers || []).length;
  const dmExecutionsCount = null;

  (dmTriggers || []).forEach((t) => { if (t.createdAt) timestampsList.push(new Date(t.createdAt)); });

  // 6. CONTENT OS & POSTS DATA
  const ideasCount = (contentOsItems || []).filter((c) => c.status === "idea" || c.type === "idea").length;
  const scheduledCount = (contentOsItems || []).filter((c) => c.status === "scheduled").length;
  const publishedCount = (contentOsItems || []).filter((c) => c.status === "published").length + (posts || []).length;

  const totalPostViews = (posts || []).reduce((sum, p) => sum + (p.views || 0), 0);
  const totalPostLikes = (posts || []).reduce((sum, p) => sum + (p.likes || 0), 0);
  const totalPostComments = (posts || []).reduce((sum, p) => sum + (p.comments || 0), 0);

  const avgEngagementRate = totalPostViews > 0
    ? Number((((totalPostLikes + totalPostComments) / totalPostViews) * 100).toFixed(2))
    : null;

  (contentOsItems || []).forEach((c) => { if (c.createdAt) timestampsList.push(new Date(c.createdAt)); });
  (posts || []).forEach((p) => { if (p.postedAt || p.createdAt) timestampsList.push(new Date(p.postedAt || p.createdAt)); });

  // 7. FOLLOWERS & CREATORS
  const followersCount = audience;

  // 8. DAILY TIMELINE DATA GENERATION (for charts)
  const labels = [];
  const dates = [];
  for (let i = 0; i < daysCount; i++) {
    const d = new Date((firstDay + i) * 86400000);
    labels.push(dayLabel.format(d));
    dates.push(d.toISOString().slice(0, 10));
  }

  const bioDaily = { views: [], clicks: [] };
  const pageDailyViews = [];
  const hasAnyPageDaily = pageViewsByDay.size > 0;

  dates.forEach((day) => {
    const dayDate = new Date(`${day}T00:00:00.000Z`);
    const covered = bioEventCoverage === "observed" && dayDate >= new Date(bioFirstEventDate).setUTCHours(0, 0, 0, 0);
    for (const type of ["view", "click"]) {
      const key = type === "view" ? "views" : "clicks";
      bioDaily[key].push(covered ? (bioEventCounts.get(`${day}:${type}`) || 0) : null);
    }
    pageDailyViews.push(hasAnyPageDaily ? (pageViewsByDay.get(day) || 0) : null);
  });

  // 9. 7x24 ACTIVITY HEATMAP MATRIX
  const heatmapMatrix = Array.from({ length: 7 }, () => Array(24).fill(0));
  timestampsList.forEach((ts) => {
    if (!Number.isFinite(ts.getTime())) return;
    heatmapMatrix[ts.getDay()][ts.getHours()]++;
  });

  let maxHeat = 0;
  for (let d = 0; d < 7; d++) {
    for (let h = 0; h < 24; h++) {
      if (heatmapMatrix[d][h] > maxHeat) maxHeat = heatmapMatrix[d][h];
    }
  }

  const normalizedHeatmap = heatmapMatrix.map((row) =>
    row.map((val) => (maxHeat > 0 ? Math.round((val / maxHeat) * 100) : 0)),
  );

  // 10. TOP PERFORMING CONTENT (Short Links + Published Pages & Files + Vault Files)
  const topContentItems = [];

  (userUrls || [])
    .slice()
    .sort((a, b) => (b.totalClicks || 0) - (a.totalClicks || 0))
    .slice(0, 10)
    .forEach((u) => {
      topContentItems.push({
        title: u.title || u.redirectUrl?.slice(0, 48) || `Shortlink /${u.shortId}`,
        source: "Titli Shortener",
        sourceType: "link",
        metrics: `${(u.totalClicks || 0).toLocaleString()} clicks`,
        score: u.totalClicks || 0,
        date: u.createdAt ? contentDate.format(new Date(u.createdAt)) : "Recent",
        url: `/u/${u.shortId}`,
      });
    });

  (resourcePages || [])
    .filter((p) => (p.viewCount || 0) > 0 || p.status === "published")
    .slice()
    .sort((a, b) => (b.viewCount || 0) - (a.viewCount || 0))
    .slice(0, 5)
    .forEach((p) => {
      topContentItems.push({
        title: p.title || `Page /p/${p.slug}`,
        source: "Pages & Files",
        sourceType: "page",
        metrics: `${(p.viewCount || 0).toLocaleString()} views`,
        score: p.viewCount || 0,
        date: p.publishedAt || p.updatedAt ? contentDate.format(new Date(p.publishedAt || p.updatedAt)) : "Recent",
        url: p.slug ? `/p/${p.slug}` : "/services/creator-pages",
      });
    });

  topContentItems.sort((a, b) => (b.score || 0) - (a.score || 0));

  // 11. LIVE WEB VITALS & RUM TELEMETRY SNAPSHOT
  let telemetry = null;
  try {
    if (telemetryService && typeof telemetryService.getTelemetrySummary === "function") {
      telemetry = telemetryService.getTelemetrySummary();
    }
  } catch {
    telemetry = null;
  }

  // 12. TOTAL UNIFIED METRICS & GROWTH CALCULATIONS
  const totalClicks = totalShortClicks + bioClicks;
  const hasViewSources = bioProfiles.length > 0 || totalPages > 0 || (posts || []).length > 0;
  const totalViews = hasViewSources ? bioViews + totalPageViews + totalPostViews : null;

  const trafficGrowthRate = prevShortClicks > 0
    ? Number((((periodShortClicks - prevShortClicks) / prevShortClicks) * 100).toFixed(1))
    : null;

  return {
    selectedRange: range === "all" ? "365" : range,
    rangeDays: daysCount,
    lastUpdated: new Date().toLocaleString("en-US", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
    }),
    summaryCards: {
      traffic: { value: periodShortClicks, growth: trafficGrowthRate, label: "Period Short-link Clicks" },
      clicks: { value: totalClicks, growth: null, label: "Total Lifetime Clicks" },
      views: { value: totalViews, growth: null, label: "Total Audience Views" },
      pages: { value: totalPageViews, published: publishedPages, total: totalPages, label: "Pages & Files Views" },
      downloads: { value: totalDownloads, growth: null, label: "Vault Downloads" },
      uploads: { value: totalVaultFiles, storageMB: totalStorageMB, label: "Files Uploaded" },
      followers: { value: followersCount, growth: null, label: "Total Followers" },
      conversions: { value: closedWonDeals, rate: conversionRate, growth: null, label: "CRM Closed-won Deals" },
      revenue: { value: totalRevenue, growth: null, label: "Revenue (not normalized)" },
      engagementRate: { value: avgEngagementRate, growth: null, label: "Avg Engagement %" },
    },
    moduleMetrics: {
      smartBio: {
        pages: bioProfiles.length,
        views: bioViews,
        clicks: bioClicks,
        links: bioLinksCount,
        handle: bioProfile?.handle || bioProfile?.username || null,
      },
      urlShortener: { totalLinks: (userUrls || []).length, totalClicks: totalShortClicks },
      resourcePages: { totalPages, publishedPages, draftPages, totalViews: totalPageViews },
      fileUpload: { totalFiles: totalVaultFiles, storageMB: totalStorageMB, downloads: totalDownloads },
      creatorCrm: { deals: totalDeals, closedWon: closedWonDeals, conversionRate, revenue: totalRevenue, pipeline: pipelineStages },
      dmAutomation: { activeTriggers: activeDmTriggers, totalTriggers: totalDmTriggers, executions: dmExecutionsCount },
      contentOs: { ideas: ideasCount, scheduled: scheduledCount, published: publishedCount, engagementRate: avgEngagementRate },
    },
    sources: {
      smartBioEvents: { status: bioEventCoverage, retentionDays: 180, firstObservedAt: bioFirstEventDate },
    },
    charts: {
      labels,
      clicks: dailyClicks,
      bioViews: bioDaily.views,
      bioClicks: bioDaily.clicks,
      pageViews: pageDailyViews,
    },
    heatmap: {
      matrix: normalizedHeatmap,
      days: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
      hours: Array.from({ length: 24 }, (_, i) => `${i}:00`),
    },
    topContent: topContentItems.slice(0, 12),
    topPosts: topContentItems.slice(0, 12),
    breakdown,
    telemetry,
    totalClicks,
  };
}

// The 15-second counter needs lifetime totals only. Do not load visit histories,
// build charts or call unrelated modules on each poll.
async function getLiveCounts(userId) {
  const owner = { userId };
  let ResourcePage, VaultFile;
  try { ResourcePage = require("../model/resourcePage"); } catch {}
  try { VaultFile = require("../model/vaultFile"); } catch {}

  const [links, bios, posts, triggers, pages, vaultFiles] = await Promise.all([
    optional(() => require("../model/url").find(owner, "totalClicks -_id").lean()),
    optional(() => require("../model/bioProfile").find(owner, "stats.views stats.clicks -_id").lean()),
    optional(() => require("../model/post").find({ $or: [{ creatorId: userId }, owner] }, "views -_id").lean()),
    optional(() => require("../model/dmTrigger").countDocuments({ $or: [{ creatorId: userId }, owner], isActive: true }), 0),
    optional(() => ResourcePage ? ResourcePage.find(owner, "viewCount -_id").lean() : []),
    optional(() => VaultFile ? VaultFile.find(owner, "downloads -_id").lean() : []),
  ]);

  const bioClicks = (bios || []).reduce((sum, b) => sum + (b?.stats?.clicks || 0), 0);
  const bioViews = (bios || []).reduce((sum, b) => sum + (b?.stats?.views || 0), 0);
  const pageViews = (pages || []).reduce((sum, p) => sum + (Number(p.viewCount) || 0), 0);
  const postViews = (posts || []).reduce((sum, post) => sum + (post.views || 0), 0);
  const totalDownloads = (vaultFiles || []).reduce((sum, f) => sum + (Number(f.downloads) || 0), 0);

  return {
    totalClicks: (links || []).reduce((sum, link) => sum + (link.totalClicks || 0), bioClicks),
    totalViews: (bios || []).length || (pages || []).length || (posts || []).length
      ? bioViews + pageViews + postViews
      : null,
    totalDownloads,
    totalRevenue: null,
    activeTriggers: triggers,
  };
}

module.exports = { buildUnifiedAnalyticsData, getLiveCounts };
