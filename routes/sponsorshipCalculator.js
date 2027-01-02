const express = require("express");
const { calculateSponsorshipRate, saveEstimate, listEstimates, listPlatformModels, autoEstimateSponsorship, reviewSponsorship } = require("../controller/sponsorshipCalculator");
const { protect } = require("../middleware/auth");
const { aiGenerationLimiter } = require('../middleware/rateLimiters');

const router = express.Router();

router.use(protect);

/**
 * @swagger
 * /api/sponsorship/calculate:
 *   post:
 *     summary: Compare a sponsorship asking rate or calculate an explicit scenario
 *     description: Automatic mode uses a documented matching cohort or a labeled nine-platform metric estimate. Manual quotes override automatic or evidence mode. No automatic FX conversion. Duration is context only.
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               estimateMode:
 *                 type: string
 *                 enum: [auto, evidence, platform_heuristic]
 *               platform:
 *                 type: string
 *                 enum: [instagram, facebook, threads, x, reddit, youtube, linkedin, podcast, newsletter]
 *               contentType:
 *                 type: string
 *                 description: A format supported by the selected platform
 *               market:
 *                 type: string
 *                 enum: [IN, US, GB, OTHER]
 *               currency:
 *                 type: string
 *                 enum: [INR, USD, GBP, EUR]
 *               followers:
 *                 type: integer
 *                 minimum: 0
 *                 maximum: 1000000000
 *               avgViews:
 *                 type: number
 *                 minimum: 0
 *               engagementRate:
 *                 type: number
 *                 minimum: 0
 *                 maximum: 100
 *               deliverables:
 *                 type: integer
 *                 minimum: 1
 *                 maximum: 100
 *               campaignDuration:
 *                 type: integer
 *                 minimum: 1
 *                 maximum: 365
 *               manualRate:
 *                 type: number
 *                 minimum: 0
 *                 description: Per-deliverable manual quote; overrides benchmark in evidence mode
 *               productionCost:
 *                 type: number
 *                 minimum: 0
 *               usageRightsFee:
 *                 type: number
 *                 minimum: 0
 *               exclusivityFee:
 *                 type: number
 *                 minimum: 0
 *               agencyCommissionPercent:
 *                 type: number
 *                 minimum: 0
 *                 maximum: 100
 *               minimumAcceptableRate:
 *                 type: number
 *                 minimum: 0
 *                 description: Private preference; does not alter the quote
 *     responses:
 *       200:
 *         description: Calculated comparison/scenario or explicitly unavailable benchmark
 *       400:
 *         description: Invalid or unsupported input combination
 *       401:
 *         description: Authentication required
 */
router.get("/platforms", listPlatformModels);
router.post("/calculate", calculateSponsorshipRate);
router.post('/review', aiGenerationLimiter, reviewSponsorship);
router.post("/auto-estimate", autoEstimateSponsorship);
router.get("/estimates", listEstimates);
router.post("/estimates", saveEstimate);

module.exports = router;
