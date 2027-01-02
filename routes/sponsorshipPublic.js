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
    const data = await calculateCreatorValuation(req.body, { offline: mongoose.connection.readyState !== 1 });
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
