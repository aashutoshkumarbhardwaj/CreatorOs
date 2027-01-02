'use strict';

const express = require('express');
const rateLimit = require('express-rate-limit');
const { protect, requireAdmin } = require('../middleware/auth');
const { recordBeacon, getTelemetrySummary } = require('../services/telemetryService');

const router = express.Router();

const beaconLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  validate: { forwardedHeader: false },
  message: { success: false, message: 'Too many telemetry beacons.' },
});

// Accepts lightweight client RUM beacons (Core Web Vitals, JS errors, funnel events).
// Uses express.text + JSON parse so navigator.sendBeacon (text/plain or application/json) always succeeds.
router.post(
  '/beacon',
  beaconLimiter,
  express.text({ type: ['text/plain', 'application/json'], limit: '16kb' }),
  (req, res) => {
    let body = req.body;
    if (typeof body === 'string') {
      try {
        body = JSON.parse(body);
      } catch {
        return res.status(400).json({ success: false, message: 'Invalid telemetry payload.' });
      }
    }
    if (!body || typeof body !== 'object' || !Array.isArray(body.events)) {
      return res.status(400).json({ success: false, message: 'Expected { events: [...] }.' });
    }
    const result = recordBeacon(body, {
      traceId: req.traceContext?.traceId,
      path: req.headers.referer || '/',
      logger: req.log,
    });
    return res.status(202).json({ success: true, ...result, traceId: req.traceContext?.traceId });
  }
);

// Authenticated summary for checking real-time Web Vitals, error counts, and provider status.
router.get('/summary', protect, requireAdmin, (_req, res) => {
  res.set('Cache-Control', 'private, no-store');
  return res.status(200).json({ success: true, data: getTelemetrySummary() });
});

module.exports = router;
