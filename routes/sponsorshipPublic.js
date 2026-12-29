'use strict';

const express = require('express');
const mongoose = require('mongoose');
const rateLimit = require('express-rate-limit');
const { calculateCreatorValuation } = require('../services/sponsorshipPricingService');
const { autoEstimateFromHandle } = require('../services/sponsorshipAutoEstimate');
const {
  SPONSORSHIP_PLATFORMS,
  BENCHMARK_SUMMARY,
  getSiteUrl,
  getPlatformSeo,
  buildSponsorshipJsonLd,
} = require('../utils/sponsorshipSeo');

const router = express.Router();

const publicCalcLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many calculations. Please wait a moment and try again.' },
});

const FALLBACK_TIERS = [
  { tier: 'Micro', min: 10000, max: 100000, low: 25000, median: 40000, high: 55000, sampleSize: 237 },
  { tier: 'Mid-tier', min: 100000, max: 500000, low: 50000, median: 70000, high: 91000, sampleSize: 378 },
  { tier: 'Macro', min: 500000, max: 1000000, low: 69000, median: 100000, high: 180000, sampleSize: 82 },
  { tier: 'Mega', min: 1000000, max: Infinity, low: 100000, median: 200000, high: 300000, sampleSize: 94 },
];

function computeFallbackEvidence(body) {
  const followers = Number(body.followers || 0);
  const deliverables = Math.max(1, Math.min(100, Number.parseInt(body.deliverables || 1, 10) || 1));
  const usageRightsFee = Math.max(0, Number(body.usageRightsFee || 0));
  const exclusivityFee = Math.max(0, Number(body.exclusivityFee || 0));
  const productionCost = Math.max(0, Number(body.productionCost || 0));
  const agencyPct = Math.max(0, Math.min(100, Number(body.agencyCommissionPercent || 0)));
  const manualRate = Number(body.manualRate || 0);

  if (manualRate > 0) {
    const target = Math.round((manualRate * deliverables + usageRightsFee + exclusivityFee) * 100) / 100;
    const agencyFee = Math.round(((target * agencyPct) / 100) * 100) / 100;
    return {
      status: 'calculated',
      mode: 'user_scenario',
      currency: body.currency || 'INR',
      market: body.market || 'IN',
      platform: body.platform || 'instagram',
      format: body.contentType || 'reel',
      range: { low: target, median: target, high: target },
      suggestedQuote: target,
      agencyCommission: agencyFee,
      estimatedNetEarnings: Math.round((target - productionCost - agencyFee) * 100) / 100,
      benchmark: null,
      disclaimer: 'User-entered manual scenario.',
    };
  }

  const isIndiaIgReel =
    (body.market || 'IN') === 'IN' &&
    (body.currency || 'INR') === 'INR' &&
    (body.platform || 'instagram') === 'instagram' &&
    (body.contentType || 'reel') === 'reel';
  const cohort = isIndiaIgReel ? FALLBACK_TIERS.find((t) => followers >= t.min && followers < t.max) : null;
  if (!cohort) {
    return {
      status: 'benchmark_unavailable',
      mode: 'evidence_benchmark',
      message: 'No published benchmark matches this combination. Switch to Heuristic mode or enter your manual quote.',
    };
  }
  const fixed = usageRightsFee + exclusivityFee;
  const low = cohort.low * deliverables + fixed;
  const median = cohort.median * deliverables + fixed;
  const high = cohort.high * deliverables + fixed;
  const agencyFee = Math.round(((median * agencyPct) / 100) * 100) / 100;
  return {
    status: 'calculated',
    mode: 'evidence_benchmark',
    currency: 'INR',
    market: 'IN',
    platform: 'instagram',
    format: 'reel',
    range: { low, median, high },
    suggestedQuote: median,
    agencyCommission: agencyFee,
    estimatedNetEarnings: Math.round((median - productionCost - agencyFee) * 100) / 100,
    benchmark: {
      tier: cohort.tier,
      sampleSize: cohort.sampleSize,
      source: 'Digital Berries, Influencer Pricing Report India 2026',
      sourceUrl: 'https://www.digitalberries.co.in/insights/influencer-pricing-report-india-2026',
    },
    disclaimer: 'Published asking-rate snapshot before negotiation; excludes GST and production.',
  };
}

function renderPublicCalculator(req, res) {
  const slug = req.params.platform || '';
  const pageMeta = getPlatformSeo(slug);
  if (!pageMeta) {
    return res.status(404).render('404', { url: req.originalUrl });
  }
  const siteUrl = getSiteUrl(req);
  const canonical = pageMeta.slug
    ? `${siteUrl}/sponsorship-calculator/${pageMeta.slug}`
    : `${siteUrl}/sponsorship-calculator`;

  res.set('Cache-Control', 'public, max-age=300, s-maxage=3600, stale-while-revalidate=86400');
  return res.render('sponsorship-calculator-public', {
    pageMeta,
    canonical,
    siteUrl,
    platforms: SPONSORSHIP_PLATFORMS,
    benchmarks: BENCHMARK_SUMMARY,
    jsonLd: buildSponsorshipJsonLd(pageMeta, siteUrl),
    activePlatform: pageMeta.slug || 'instagram',
  });
}

router.get('/sponsorship-calculator', renderPublicCalculator);
router.get('/sponsorship-calculator/:platform', renderPublicCalculator);

router.post('/api/public/sponsorship/calculate', publicCalcLimiter, async (req, res) => {
  if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
    return res.status(400).json({ success: false, message: 'Request body must be a JSON object.' });
  }
  try {
    const needsDb = (req.body.estimateMode || 'evidence') !== 'platform_heuristic' && !req.body.manualRate;
    const dbReady = mongoose.connection.readyState === 1;
    const data = needsDb && !dbReady
      ? computeFallbackEvidence(req.body)
      : await calculateCreatorValuation(req.body);
    return res.status(200).json({ success: true, data });
  } catch (error) {
    if (error instanceof TypeError || error instanceof RangeError) {
      return res.status(400).json({ success: false, message: error.message || 'Invalid sponsorship inputs.' });
    }
    return res.status(500).json({ success: false, message: 'Could not calculate sponsorship rate right now.' });
  }
});

router.post('/api/public/sponsorship/auto-estimate', publicCalcLimiter, async (req, res) => {
  if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
    return res.status(400).json({ success: false, message: 'Request body must be a JSON object.' });
  }
  try {
    const data = await autoEstimateFromHandle({ ...req.body, userId: null });
    return res.status(200).json({ success: true, data });
  } catch (error) {
    if (error instanceof TypeError || error instanceof RangeError) {
      return res.status(400).json({ success: false, message: error.message || 'Invalid username or platform.' });
    }
    return res.status(500).json({ success: false, message: 'Could not auto-estimate right now.' });
  }
});

module.exports = router;
