const mongoose = require("mongoose");

/**
 * Aggregates analytics across all 6 CreatorOS modules:
 * 1. Smart Bio
 * 2. URL Shortener
 * 3. File Upload / Vault
 * 4. Creator CRM
 * 5. DM Automation
 * 6. Content OS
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
  let Url, BioProfile, VaultFile, Upload, CrmDeal, DmTrigger, ContentOs, Post, Creator, AnalyticsSnapshot;
  try { Url = require("../model/url"); } catch (e) {}
  try { BioProfile = require("../model/bioProfile"); } catch (e) {}
  try { VaultFile = require("../model/vaultFile"); } catch (e) {}
  try { Upload = require("../model/upload"); } catch (e) {}
  try { CrmDeal = require("../model/crmDeal"); } catch (e) {}
  try { DmTrigger = require("../model/dmTrigger"); } catch (e) {}
  try { ContentOs = require("../model/contentOs"); } catch (e) {}
  try { Post = require("../model/post"); } catch (e) {}
  try { Creator = require("../model/creator"); } catch (e) {}
  try { AnalyticsSnapshot = require("../model/analyticsSnapshot"); } catch (e) {}
  let BioAnalyticsEvent;
  try { BioAnalyticsEvent = require("../model/bioAnalyticsEvent"); } catch (e) {}

  // 1. URL SHORTENER DATA
  let userUrls = [];
  if (Url) {
    try {
      let query = { userId };
      if (shortLinkId) query.shortId = shortLinkId;
      userUrls = await Url.find(query).lean();
      if ((!userUrls || userUrls.length === 0) && process.env.USE_MOCK_DB === "true") {
        userUrls = await Url.find(shortLinkId ? { shortId: shortLinkId } : {}).lean();
      }
    } catch (err) {
      userUrls = [];
    }
  }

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

  // 2. SMART BIO DATA
  let bioProfile = null;
  if (BioProfile) {
    try {
      bioProfile = await BioProfile.findOne({ userId }).lean();
    } catch (e) {}
  }
  const bioViews = bioProfile?.stats?.views || 0;
  const bioClicks = bioProfile?.stats?.clicks || 0;
  const bioLinksCount = bioProfile?.links?.length || 0;
  const bioEventCounts = new Map();
  let bioEventCoverage = "not_configured";
  let bioFirstEventDate = null;
  if (bioProfile?.schemaVersion === 2 && bioProfile?._id && BioAnalyticsEvent) {
    const retentionStart = new Date(now.getTime() - 180 * 24 * 60 * 60 * 1000);
    const eventStart = cutoffDate > retentionStart ? cutoffDate : retentionStart;
    try {
      const [eventData] = await BioAnalyticsEvent.aggregate([
        { $match: { pageId: bioProfile._id, timestamp: { $gte: retentionStart, $lte: now } } },
        { $facet: {
          daily: [
            { $match: { timestamp: { $gte: eventStart } } },
            { $group: { _id: { date: { $dateToString: { format: "%Y-%m-%d", date: "$timestamp", timezone: "UTC" } }, type: "$type" }, count: { $sum: 1 } } },
          ],
          firstEvent: [{ $group: { _id: null, first: { $min: "$timestamp" } } }],
        } },
      ]).option({ maxTimeMS: 10000 });
      (eventData?.daily || []).forEach(({ _id, count }) => bioEventCounts.set(`${_id.date}:${_id.type}`, count));
      bioFirstEventDate = eventData?.firstEvent?.[0]?.first || null;
      bioEventCoverage = bioFirstEventDate ? "observed" : "no_observed_events";
    } catch {
      bioEventCoverage = "unavailable";
    }
  }

  // 3. FILE UPLOAD / VAULT DATA
  let vaultFiles = [];
  let uploads = [];
  if (VaultFile) {
    try { vaultFiles = await VaultFile.find({ userId }).lean(); } catch (e) {}
  }
  if (Upload) {
    try { uploads = await Upload.find({ userId }).lean(); } catch (e) {}
  }
  const totalVaultFiles = (vaultFiles?.length || 0) + (uploads?.length || 0);
  const totalStorageBytes = [...vaultFiles, ...uploads].reduce((sum, f) => sum + (f.size || 0), 0);
  const totalStorageMB = (totalStorageBytes / (1024 * 1024)).toFixed(1);
  const totalDownloads = null;

  [...vaultFiles, ...uploads].forEach((f) => {
    if (f.createdAt) timestampsList.push(new Date(f.createdAt));
  });

  // 4. CREATOR CRM DATA
  let crmDeals = [];
  if (CrmDeal) {
    try {
      crmDeals = await CrmDeal.find({
        $or: [{ creatorId: userId }, { userId }]
      }).lean();
    } catch (e) {}
  }
  const totalDeals = crmDeals.length;
  const closedWonDeals = crmDeals.filter((d) => d.stage === "closed_won").length;
  const conversionRate = totalDeals > 0 ? Number(((closedWonDeals / totalDeals) * 100).toFixed(1)) : null;
  // CRM deals and invoices do not yet share a normalized currency or a
  // reconciliation rule, so they cannot safely be combined into one revenue figure.
  const totalRevenue = null;

  crmDeals.forEach((d) => { if (d.createdAt) timestampsList.push(new Date(d.createdAt)); });

  // Pipeline stage breakdown
  const pipelineStages = {
    lead: crmDeals.filter((d) => d.stage === "lead").length,
    outreach: crmDeals.filter((d) => d.stage === "outreach").length,
    negotiation: crmDeals.filter((d) => d.stage === "negotiation").length,
    contract: crmDeals.filter((d) => d.stage === "contract").length,
    closed_won: closedWonDeals,
    closed_lost: crmDeals.filter((d) => d.stage === "closed_lost").length,
  };

  // 5. DM AUTOMATION DATA
  let dmTriggers = [];
  if (DmTrigger) {
    try {
      dmTriggers = await DmTrigger.find({
        $or: [{ creatorId: userId }, { userId }]
      }).lean();
    } catch (e) {}
  }
  const activeDmTriggers = dmTriggers.filter((t) => t.isActive).length;
  const totalDmTriggers = dmTriggers.length;
  const dmExecutionsCount = null;

  dmTriggers.forEach((t) => { if (t.createdAt) timestampsList.push(new Date(t.createdAt)); });

  // 6. CONTENT OS & POSTS DATA
  let contentOsItems = [];
  let posts = [];
  if (ContentOs) {
    try { contentOsItems = await ContentOs.find({ userId }).lean(); } catch (e) {}
  }
  if (Post) {
    try {
      posts = await Post.find({
        $or: [{ creatorId: userId }, { userId }]
      }).lean();
    } catch (e) {}
  }

  const ideasCount = contentOsItems.filter((c) => c.status === "idea" || c.type === "idea").length;
  const scheduledCount = contentOsItems.filter((c) => c.status === "scheduled").length;
  const publishedCount = contentOsItems.filter((c) => c.status === "published").length + posts.length;

  let totalPostViews = posts.reduce((sum, p) => sum + (p.views || 0), 0);
  let totalPostLikes = posts.reduce((sum, p) => sum + (p.likes || 0), 0);
  let totalPostComments = posts.reduce((sum, p) => sum + (p.comments || 0), 0);

  const avgEngagementRate = totalPostViews > 0
    ? Number((((totalPostLikes + totalPostComments) / totalPostViews) * 100).toFixed(2))
    : null;

  contentOsItems.forEach((c) => { if (c.createdAt) timestampsList.push(new Date(c.createdAt)); });
  posts.forEach((p) => { if (p.postedAt || p.createdAt) timestampsList.push(new Date(p.postedAt || p.createdAt)); });

  // 7. FOLLOWERS & CREATORS
  let creatorDoc = null;
  let snapshot = null;
  if (Creator) {
    try {
      creatorDoc = creatorIdFilter
        ? await Creator.findOne({ _id: creatorIdFilter, userId }).lean()
        : await Creator.findOne({ userId }).lean();
    } catch (e) {}
  }
  if (AnalyticsSnapshot && creatorDoc) {
    try {
      snapshot = await AnalyticsSnapshot.findOne({ creatorId: creatorDoc._id }, {}, { sort: { createdAt: -1 } }).lean();
    } catch (e) {}
  }
  const followersCount = snapshot?.followers ?? creatorDoc?.followersCount ?? null;

  // 8. DAILY TIMELINE DATA GENERATION (for charts)
  const labels = [];
  const dates = [];
  const dailyClicks = [];

  for (let i = daysCount - 1; i >= 0; i--) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - i));
    const dateStr = d.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
    labels.push(dateStr);
    dates.push(d.toISOString().slice(0, 10));
    dailyClicks.push(0);
  }

  // Populate daily values from visit history
  (userUrls || []).forEach((url) => {
    (url.visitHistory || []).forEach((visit) => {
      const vDate = new Date(visit.timestamp || visit.date);
      if (!Number.isFinite(vDate.getTime())) return;
      const day = vDate.toISOString().slice(0, 10);
      const idx = dates.indexOf(day);
      if (idx !== -1) {
        dailyClicks[idx]++;
      }
    });
  });

  const bioDaily = { views: [], clicks: [] };
  dates.forEach(day => {
    const dayDate = new Date(`${day}T00:00:00.000Z`);
    // No page or no event baseline means “unknown”, not zero. Once tracking has
    // produced its first retained event, later empty dates are true zeroes.
    const covered = bioEventCoverage === "observed" && dayDate >= new Date(bioFirstEventDate).setUTCHours(0, 0, 0, 0);
    for (const type of ["view", "click"]) {
      const key = type === "view" ? "views" : "clicks";
      bioDaily[key].push(covered ? (bioEventCounts.get(`${day}:${type}`) || 0) : null);
    }
  });

  // 9. 7x24 ENGAGEMENT HEATMAP MATRIX
  // Matrix rows: 0 (Sun) to 6 (Sat). Cols: 0 to 23 hours.
  const heatmapMatrix = Array.from({ length: 7 }, () => Array(24).fill(0));
  timestampsList.forEach((ts) => {
    const day = ts.getDay();
    const hour = ts.getHours();
    heatmapMatrix[day][hour]++;
  });

  let maxHeat = 0;
  for (let d = 0; d < 7; d++) {
    for (let h = 0; h < 24; h++) {
      if (heatmapMatrix[d][h] > maxHeat) maxHeat = heatmapMatrix[d][h];
    }
  }

  // Normalize heatmap intensity (0 to 100)
  const normalizedHeatmap = heatmapMatrix.map((row) =>
    row.map((val) => (maxHeat > 0 ? Math.round((val / maxHeat) * 100) : 0))
  );

  // 10. TOP PERFORMING CONTENT
  const topContentItems = [];

  (userUrls || []).forEach((u) => {
    topContentItems.push({
      title: u.title || u.redirectUrl?.slice(0, 40) || `Shortlink /${u.shortId}`,
      source: "URL Shortener",
      sourceType: "link",
      metrics: `${u.totalClicks || 0} clicks`,
      score: u.totalClicks || 0,
      date: u.createdAt ? new Date(u.createdAt).toLocaleDateString("en-US", { month: "short", day: "numeric" }) : "Recent",
      url: `/u/${u.shortId}`,
    });
  });

  topContentItems.sort((a, b) => b.score - a.score);

  // 11. TOTAL UNIFIED METRICS & GROWTH CALCULATIONS
  const totalClicks = totalShortClicks + bioClicks;
  const totalViews = bioProfile || posts.length ? bioViews + totalPostViews : null;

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
      traffic: { value: periodShortClicks, growth: trafficGrowthRate, label: "Recorded Short-link Clicks" },
      clicks: { value: totalClicks, growth: null, label: "Total Clicks" },
      views: { value: totalViews, growth: null, label: "Total Views" },
      downloads: { value: totalDownloads, growth: null, label: "Vault Downloads" },
      uploads: { value: totalVaultFiles, storageMB: totalStorageMB, label: "Files Uploaded" },
      followers: { value: followersCount, growth: null, label: "Total Followers" },
      conversions: { value: closedWonDeals, rate: conversionRate, growth: null, label: "CRM Closed-won Deals" },
      revenue: { value: totalRevenue, growth: null, label: "Revenue (not normalized)" },
      engagementRate: { value: avgEngagementRate, growth: null, label: "Avg Engagement %" },
    },
    moduleMetrics: {
      smartBio: { views: bioViews, clicks: bioClicks, links: bioLinksCount, handle: bioProfile?.handle || null },
      urlShortener: { totalLinks: userUrls.length, totalClicks: totalShortClicks },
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
    },
    heatmap: {
      matrix: normalizedHeatmap,
      days: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
      hours: Array.from({ length: 24 }, (_, i) => `${i}:00`),
    },
    topContent: topContentItems.slice(0, 10),
    topPosts: topContentItems.slice(0, 10),
    breakdown,
    totalClicks,
  };
}

module.exports = { buildUnifiedAnalyticsData };
