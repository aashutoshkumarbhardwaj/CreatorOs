'use strict';

const express = require('express');
const multer = require('multer');
const rateLimit = require('express-rate-limit');
const { MAX_INPUT_BYTES } = require('../services/stickerOptimizer');
const { optimizeSticker } = require('../controller/fakeToolsController');
const { getSiteUrl } = require('../utils/sponsorshipSeo');
const { INSTATOOLS_PAGES, getInstaToolsSeo, buildInstaToolsJsonLd } = require('../utils/instatoolsSeo');

const router = express.Router();

const publicOptimizeLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 45,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many sticker exports. Please wait a moment.' },
});

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_INPUT_BYTES, files: 1, fields: 5 },
  fileFilter: (_req, file, cb) => {
    if (file.mimetype === 'image/png' || file.mimetype === 'application/octet-stream') {
      return cb(null, true);
    }
    const err = new Error('Only PNG images are accepted for sticker optimization.');
    err.statusCode = 400;
    return cb(err, false);
  },
});

function renderPublicInstaTools(req, res) {
  const slug = req.params.tool || '';
  const pageMeta = getInstaToolsSeo(slug);
  if (!pageMeta) {
    return res.status(404).render('404', { url: req.originalUrl });
  }
  const siteUrl = getSiteUrl(req);
  const canonical = pageMeta.slug
    ? `${siteUrl}/instatools/${pageMeta.slug}`
    : `${siteUrl}/instatools`;

  res.set('Cache-Control', 'public, max-age=300, s-maxage=3600, stale-while-revalidate=86400');
  return res.render('instatools-public', {
    pageMeta,
    canonical,
    siteUrl,
    tools: INSTATOOLS_PAGES,
    jsonLd: buildInstaToolsJsonLd(pageMeta, siteUrl),
  });
}

router.get('/instatools', renderPublicInstaTools);
router.get('/instatools/:tool', renderPublicInstaTools);

router.post(
  '/api/public/instatools/optimize',
  publicOptimizeLimiter,
  (req, res, next) => {
    upload.single('sticker')(req, res, (err) => {
      if (!err) return next();
      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(413).json({ success: false, message: 'Sticker payload exceeds 4 MB limit.' });
      }
      return res.status(err.statusCode || 400).json({ success: false, message: err.message || 'Invalid sticker upload.' });
    });
  },
  optimizeSticker
);

module.exports = router;
