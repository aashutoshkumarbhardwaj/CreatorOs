const asyncHandler = require("../utils/asyncHandler");
const { calculateCreatorValuation, PLATFORM_HEURISTIC_MODELS } = require("../services/sponsorshipPricingService");
const { autoEstimateFromHandle } = require("../services/sponsorshipAutoEstimate");
const SponsorshipEstimate = require("../model/sponsorshipEstimate");
const { reviewSponsorshipRate } = require('../services/sponsorshipAiReview');

const reviewSponsorship = asyncHandler(async (req, res) => {
  const parsed = require('../utils/sponsorshipInput').sponsorshipInput.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ success: false, message: 'Check your sponsorship inputs before requesting an AI review.' });
  try {
    const data = await reviewSponsorshipRate(parsed.data, String(req.user?._id || req.user?.id || req.user));
    return res.status(200).json({ success: true, data });
  } catch (error) {
    if (error instanceof TypeError || error instanceof RangeError) return res.status(400).json({ success: false, message: error.message });
    if (error.code?.startsWith('AI_') || error.code === 'INVALID_AI_RESPONSE') return res.status(error.status || 503).json({ success: false, message: error.message, code: error.code });
    throw error;
  }
});

const listPlatformModels = asyncHandler(async (_req, res) => {
  return res.status(200).json({ success: true, data: PLATFORM_HEURISTIC_MODELS });
});

const calculateSponsorshipRate = asyncHandler(async (req, res) => {
  if (!req.body || typeof req.body !== "object" || Array.isArray(req.body)) {
    return res.status(400).json({ success: false, message: "Request body must be a JSON object" });
  }
  try {
    const data = await calculateCreatorValuation(req.body);
    return res.status(200).json({ success: true, data });
  } catch (error) {
    if (!(error instanceof TypeError) && !(error instanceof RangeError)) throw error;
    return res.status(400).json({ success: false, message: error.message || "Invalid sponsorship estimate inputs" });
  }
});

const saveEstimate = asyncHandler(async (req, res) => {
  if (!req.body || typeof req.body !== "object" || Array.isArray(req.body)) {
    return res.status(400).json({ success: false, message: "Request body must be a JSON object" });
  }
  let snapshot;
  try {
    snapshot = await calculateCreatorValuation(req.body);
  } catch (error) {
    if (!(error instanceof TypeError) && !(error instanceof RangeError)) throw error;
    return res.status(400).json({ success: false, message: error.message });
  }
  if (snapshot.status === "benchmark_unavailable") {
    return res.status(422).json({ success: false, message: "Add a user-entered quote before saving a scenario without a matching benchmark." });
  }
  const input = req.body;
  const inputs = Object.fromEntries([
    "estimateMode", "market", "currency", "platform", "contentType", "followers", "subredditSize",
    "avgViews", "engagementRate", "avgShares", "avgReplies", "avgBookmarks", "avgUpvotes", "avgComments",
    "deliverables", "campaignDuration", "manualRate", "productionCost", "usageRightsFee", "exclusivityFee",
    "agencyCommissionPercent", "minimumAcceptableRate",
  ].filter((key) => input[key] !== undefined).map((key) => [key, input[key]]));
  const creatorId = String(req.user?._id || req.user?.id || req.user);
  const estimate = await SponsorshipEstimate.create({
    creatorId,
    inputs,
    snapshot,
    methodologyVersion: snapshot.methodologyVersion,
  });
  return res.status(201).json({ success: true, data: estimate });
});

const listEstimates = asyncHandler(async (req, res) => {
  const creatorId = String(req.user?._id || req.user?.id || req.user);
  const parsedLimit = Number.parseInt(req.query.limit, 10);
  const limit = Number.isSafeInteger(parsedLimit) ? Math.min(50, Math.max(1, parsedLimit)) : 20;
  const estimates = await SponsorshipEstimate.find({ creatorId })
    .select("inputs snapshot methodologyVersion createdAt")
    .sort({ createdAt: -1, _id: -1 })
    .limit(limit)
    .lean();
  return res.status(200).json({ success: true, data: estimates, count: estimates.length });
});

const autoEstimateSponsorship = asyncHandler(async (req, res) => {
  if (!req.body || typeof req.body !== "object" || Array.isArray(req.body)) {
    return res.status(400).json({ success: false, message: "Request body must be a JSON object" });
  }
  try {
    const userId = req.user?._id || req.user?.id || null;
    const data = await autoEstimateFromHandle({ ...req.body, userId });
    return res.status(200).json({ success: true, data });
  } catch (error) {
    if (!(error instanceof TypeError) && !(error instanceof RangeError)) throw error;
    return res.status(400).json({ success: false, message: error.message || "Invalid username or platform." });
  }
});

module.exports = { calculateSponsorshipRate, saveEstimate, listEstimates, listPlatformModels, autoEstimateSponsorship, reviewSponsorship };
