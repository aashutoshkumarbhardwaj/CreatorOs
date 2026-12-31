const mongoose = require("mongoose");
const Creator = require("../model/creator");
const AnalyticsSnapshot = require("../model/analyticsSnapshot");
const EngagementHistory = require("../model/engagementHistory");
const asyncHandler = require("../utils/asyncHandler");
const { fetchInstagramAnalytics } = require("../utils/instagramApi");
const { analyzeContentUrl } = require("../utils/contentUrlAnalyzer");

const verifyCreatorOwnership = async (creatorId, userId) => {
    if (!mongoose.Types.ObjectId.isValid(creatorId)) return false;
    const creator = await Creator.findById(creatorId);
    if (!creator) return false;
    return creator.userId.toString() === userId.toString();
};

// GET /api/analytics/:creatorId/snapshots
const getSnapshots = asyncHandler(async (req, res) => {
    const isOwner = await verifyCreatorOwnership(req.params.creatorId, req.user.id);
    if (!isOwner) {
        return res.status(403).json({ success: false, message: "Unauthorized access to creator analytics" });
    }

    const snapshots = await AnalyticsSnapshot.find({
        creatorId: req.params.creatorId,
    }).select('creatorId platform followers following totalPosts totalLikes totalComments totalViews engagementRate engagementAvailable snapshotDate createdAt updatedAt').sort({ createdAt: -1 });

    res.json({ success: true, data: snapshots });
});

// GET /api/analytics/:creatorId/snapshots/latest
const getLatestSnapshot = asyncHandler(async (req, res) => {
    const isOwner = await verifyCreatorOwnership(req.params.creatorId, req.user.id);
    if (!isOwner) {
        return res.status(403).json({ success: false, message: "Unauthorized access to creator analytics" });
    }

    const snapshot = await AnalyticsSnapshot.findOne(
        { creatorId: req.params.creatorId },
        {},
        { sort: { createdAt: -1 } }
    ).select('creatorId platform followers following totalPosts totalLikes totalComments totalViews engagementRate engagementAvailable snapshotDate createdAt updatedAt');

    if (!snapshot) {
        return res.status(404).json({ success: false, message: "No snapshot found" });
    }

    res.json({ success: true, data: snapshot });
});

// GET /api/analytics/:creatorId/engagement-history
const getEngagementHistory = asyncHandler(async (req, res) => {
    const isOwner = await verifyCreatorOwnership(req.params.creatorId, req.user.id);
    if (!isOwner) {
        return res.status(403).json({ success: false, message: "Unauthorized access to creator analytics" });
    }

    const history = await EngagementHistory.find({
        creatorId: req.params.creatorId,
    }).select('creatorId engagementMetric value timestamp createdAt updatedAt').sort({ createdAt: -1 });

    res.json({ success: true, data: history });
});

// POST /api/analytics/:creatorId/refresh
const triggerRefresh = asyncHandler(async (req, res) => {
    if (!mongoose.Types.ObjectId.isValid(req.params.creatorId)) {
        return res.status(400).json({ success: false, message: "Invalid creatorId" });
    }

    const creator = await Creator.findById(req.params.creatorId);
    if (!creator) {
        return res.status(404).json({ success: false, message: "Creator not found" });
    }

    if (creator.userId.toString() !== req.user.id) {
        return res.status(403).json({ success: false, message: "Unauthorized access to creator analytics" });
    }

    let fetchedData;
    try {
        fetchedData = await fetchInstagramAnalytics(creator);
    } catch (error) {
        return res.status(502).json({ success: false, message: "Failed to fetch data from external API", error: error.message });
    }

    const snapshot = await AnalyticsSnapshot.create({
        creatorId: creator._id,
        platform: creator.platform,
        ...fetchedData,
        snapshotDate: new Date(),
    });

    await Creator.findByIdAndUpdate(creator._id, {
        lastRefreshedAt: new Date(),
    });

    res.json({ success: true, message: "Refresh successful", data: snapshot });
});

const { getLiveCounts } = require("../utils/analyticsHelper");

// GET /api/analytics/summary
const getAnalyticsSummary = asyncHandler(async (req, res) => {
    const userId = req.user ? req.user.id : "mock_user_id";
    const data = await require("../services/analyticsCache").summary(userId, {
        refresh:req.query.refresh === "1",
        range: req.query.range || "30",
        creatorId: req.query.creatorId || null,
        shortLinkId: req.query.link || null,
    });
    res.setHeader("Cache-Control", "private, no-store");
    res.json({ success: true, data });
});

// GET /api/analytics/live-count
const getLiveCount = asyncHandler(async (req, res) => {
    const userId = req.user ? req.user.id : "mock_user_id";
    const counts = await getLiveCounts(userId);
    res.setHeader("Cache-Control", "private, no-store");
    res.json({
        success: true,
        ...counts,
        timestamp: new Date(),
    });
});

// GET /api/analytics/export
const exportAnalyticsCsv = asyncHandler(async (req, res) => {
    const userId = req.user ? req.user.id : "mock_user_id";
    const range = req.query.range || "30";
    const data = await require("../services/analyticsCache").summary(userId, { range, shortLinkId:req.query.link || null, creatorId:req.query.creatorId || null });

    const cell=value=>{
        const text=String(value ?? '');
        return '"'+(/^[\s]*[=+@\-]|^[\t\r]/.test(text)?"'":'')+text.replace(/"/g,'""')+'"';
    };
    const rows=[
        ['CreatorOS Unified Analytics Report'],['Generated At',data.generatedAt],
        ['Date Range',`Last ${data.rangeDays} days · UTC`],['Short-link filter',data.scope.shortLinkId||'All owned links'],
        ['Social account context',data.scope.creatorId||'All owned accounts'],
        ['Unavailable sources',data.issues.join('; ')],[],
        ['--- OVERVIEW METRICS ---'],['Metric','Value','Data status'],
        ['Recorded short-link clicks',data.summaryCards.traffic.value,data.sources.links.partial?'retained history; lower bound':'recorded period events'],
        ['Bio page views',data.report.bioViews,'recorded period events;180-day retention'],
        ['Bio link clicks',data.report.bioClicks,'recorded period events;180-day retention'],
        ['Pages & Files period views',data.report.pageViews,'recorded daily totals;60-day retention'],
        ['Pages & Files lifetime views',data.summaryCards.pages.value,'lifetime; not period-filtered'],
        ['Vault downloads',data.summaryCards.downloads.value,'lifetime; dates not recorded'],
        ['Total clicks',data.summaryCards.clicks.value,'lifetime short-link and Bio counters'],
        ['Followers',data.summaryCards.followers.value,'latest owned account snapshot; not period-filtered'],
        ['Engagement rate',data.summaryCards.engagementRate.value,'stored social post totals; not period-filtered'],
        ['Revenue','','currency and payment reconciliation unavailable'],[],
        ['--- MODULE BREAKDOWN ---'],['Module','Lifetime count'],
        ['URL Shortener',data.moduleMetrics.urlShortener.totalLinks],
        ['Smart Bio',data.moduleMetrics.smartBio.pages],
        ['Creator CRM closed-won deals',data.moduleMetrics.creatorCrm.closedWon],
        ['DM active keyword triggers',data.moduleMetrics.dmAutomation.activeTriggers],
        ['Content OS scheduled items',data.moduleMetrics.contentOs.scheduled],[],
        ['--- TOP PERFORMING CONTENT ---'],['Title','Source Module','Metric Summary','Workspace or public URL'],
        ...data.topContent.map(item=>[item.title,item.source,item.metrics,item.url]),[],
        ['--- DAILY RECORDED EVENTS ---'],['UTC date','Short-link clicks','Bio views','Bio clicks','Page views'],
        ...data.period.dates.map((date,index)=>[date,data.charts.clicks[index],data.charts.bioViews[index],data.charts.bioClicks[index],data.charts.pageViews[index]])
    ];
    const csvContent=rows.map(row=>row.map(cell).join(',')).join('\r\n');
    res.setHeader("Cache-Control", "private, no-store");
    res.setHeader("Content-Type", "text/csv");
    res.setHeader("Content-Disposition", `attachment; filename="creatoros_analytics_${range}d_${Date.now()}.csv"`);
    res.status(200).send(csvContent);
});

// GET /api/analytics/creators
const getCreatorsByUser = asyncHandler(async (req, res) => {
    const creators = await Creator.find({ userId: req.user ? req.user.id : "mock_user_id" })
        .select('_id username platform profileUrl avatar')
        .lean();

    res.json({ success: true, data: creators });
});

// POST /api/analytics/analyze-url — only provider APIs on fixed hosts are fetched.
const analyzeUrl = asyncHandler(async (req, res) => {
    try {
        const data = await analyzeContentUrl(req.body.url);
        return res.json({ success: true, data });
    } catch (error) {
        const clientError = /^(Enter |Only |Private or local)/.test(error.message);
        const unavailable = /could not|unavailable|quota|configured/i.test(error.message);
        return res.status(clientError ? 400 : (unavailable ? 502 : 500)).json({
            success: false,
            message: error.message || "The link could not be analyzed.",
        });
    }
});

module.exports = {
    getSnapshots,
    getLatestSnapshot,
    triggerRefresh,
    getEngagementHistory,
    getCreatorsByUser,
    getAnalyticsSummary,
    getLiveCount,
    exportAnalyticsCsv,
    analyzeUrl,
};
