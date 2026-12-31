const express = require("express");
const router = express.Router();
const rateLimit = require("express-rate-limit");
const { z } = require("zod");
const {
    getSnapshots,
    getLatestSnapshot,
    triggerRefresh,
    getEngagementHistory,
    getCreatorsByUser,
    getAnalyticsSummary,
    getLiveCount,
    exportAnalyticsCsv,
    analyzeUrl,
} = require("../controller/analytics");
const { validate, objectIdParamSchema } = require("../middleware/validators");
const { instagramLimiter } = require("../middleware/rateLimiters");

const validateCreatorId = validate(objectIdParamSchema, 'params');

const refreshLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 5, // Limit each IP to 5 requests per windowMs
    message: "Too many refresh attempts, please try again after 15 minutes.",
});

const analyzeLinkLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 20,
    standardHeaders: true,
    legacyHeaders: false,
    message: { success: false, message: "Too many link analyses. Try again in a few minutes." },
});
const validateAnalyzeLink = (req, res, next) => {
    const parsed = z.object({ url: z.string().trim().min(1).max(2048) }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ success: false, message: "Enter a public link up to 2,048 characters." });
    req.body = parsed.data;
    next();
};

router.post("/analyze-url", analyzeLinkLimiter, validateAnalyzeLink, analyzeUrl);
const readLimiter=rateLimit({windowMs:60000,max:60,keyGenerator:req=>String(req.user.id),standardHeaders:true,legacyHeaders:false,message:{success:false,message:'Please wait a moment before refreshing analytics again.'}});
router.get("/summary", readLimiter, getAnalyticsSummary);
router.get("/live-count", readLimiter, getLiveCount);
router.get("/export", exportAnalyticsCsv);
router.get("/creators", getCreatorsByUser);
router.get("/:creatorId/snapshots", validateCreatorId, instagramLimiter, getSnapshots);
router.get("/:creatorId/snapshots/latest", validateCreatorId, instagramLimiter, getLatestSnapshot);
router.get("/:creatorId/engagement-history", validateCreatorId, instagramLimiter, getEngagementHistory);
router.post("/:creatorId/refresh", validateCreatorId, refreshLimiter, instagramLimiter, triggerRefresh);

module.exports = router;
