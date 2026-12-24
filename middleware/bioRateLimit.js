const crypto = require('crypto');
const { ipKeyGenerator } = require('express-rate-limit');
const Bucket = require('../model/bioRateBucket');
const { requirePersistence } = require('../services/smartBioService');

// MongoDB counters are shared by serverless instances and expire automatically.
module.exports = function bioRateLimit(scope, maximum, windowMs) {
  return async (req, res, next) => {
    try {
      requirePersistence();
      const start = Math.floor(Date.now() / windowMs) * windowMs;
      const actor = req.user?.id || (req.ip ? ipKeyGenerator(req.ip) : 'unknown');
      const key = crypto.createHmac('sha256', process.env.JWT_SECRET || 'local-rate-limits').update(`${scope}:${actor}:${start}`).digest('hex');
      let record;
      try { record = await Bucket.findOneAndUpdate({ _id: key }, { $inc: { count: 1 }, $setOnInsert: { expiresAt: new Date(start + windowMs) } }, { new: true, upsert: true }); }
      catch (error) { if (error.code !== 11000) throw error; record = await Bucket.findOneAndUpdate({ _id: key }, { $inc: { count: 1 } }, { new: true }); }
      if (record.count > maximum) { res.set('Retry-After', String(Math.ceil((start + windowMs - Date.now()) / 1000))); return res.status(429).json({ success: false, error: { code: 'RATE_LIMIT', message: 'Too many requests. Please wait before trying again.' } }); }
      next();
    } catch { return res.status(503).json({ success: false, error: { code: 'PERSISTENCE_UNAVAILABLE', message: 'Smart Bio persistence is temporarily unavailable. Please retry.' } }); }
  };
};
