const express = require('express');
const bioRateLimit = require('../middleware/bioRateLimit');
const multer = require('multer');
const path = require('path');
const { protect, preventContributorWrites } = require('../middleware/auth');
const c = require('../controller/smartBioController');
const router = express.Router();
const run = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(error => {
  if (res.headersSent) return next(error);
  const status = error.code === 11000 ? 409 : error instanceof multer.MulterError ? 400 : error.status || 500;
  if (status >= 500 && !error.status) console.error('[SmartBio]', error.name, error.message);
  const message = error.code === 11000 ? 'This username is already claimed.' : error.code === 'LIMIT_FILE_SIZE' ? 'Choose an image smaller than 4 MB.' : status < 500 || error.status ? error.message : 'Smart Bio is temporarily unavailable. Please retry.';
  if (req.path.includes('/api/') || req.path === '/bio/save' || req.accepts(['html', 'json']) === 'json') return res.status(status).json({ success: false, error: { code: error.code || 'BIO_ERROR', message, ...(error.fields ? { fields: error.fields } : {}) }, message });
  return res.status(status).render('bio-message', { title: status === 404 ? 'Page not found' : 'Smart Bio needs your attention', message, back: '/bio', csrfToken: res.locals.csrfToken });
});
let limiterId = 0;
const limiter = (limit, windowMs = 60000) => bioRateLimit(`bio-${++limiterId}`, limit, windowMs);
const writeLimiter = limiter(90);
const publicFormLimiter = limiter(10, 15 * 60000);
const mediaParser = multer({ storage: multer.memoryStorage(), limits: { fileSize: 4 * 1024 * 1024, files: 1, fields: 2 }, fileFilter: (req, file, cb) => cb(null, ['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.mimetype)) }).single('file');
router.use(['/bio', '/u', '/b', '/r'], c.bioHeaders);
router.get(['/bio', '/bio/editor', '/bio/appearance', '/bio/analytics', '/bio/settings', '/bio/templates'], protect, run(c.editor));
router.get('/bio/preview', protect, run(c.preview));
router.get('/bio/legacy-avatar/:pageId', run(c.legacyAvatarAccess), run(c.legacyAvatar));
router.get('/bio/privacy', (req, res) => res.render('bio-message', { title: 'Bio page privacy', message: 'CreatorOS stores page views and link clicks for 180 days. A random first-party cookie lasts 30 days to estimate visitors. Analytics store a per-page keyed hash, referrer hostname, and broad device/browser categories. Raw IP addresses and full user-agent strings are not stored in bio analytics. Forms send the details and consent you provide to the page owner; lead records expire after one year. Contact the creator to request removal.', back: '/', csrfToken: res.locals.csrfToken }));
router.get('/bio/report/:pageId', run(c.reportForm));
router.post('/bio/report/:pageId', publicFormLimiter, run(c.report));
router.post('/bio/public/:pageId/leads/:blockId', publicFormLimiter, run(c.submitLead));
router.use('/bio/api', protect, (req, res, next) => { if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return preventContributorWrites(req, res, next); next(); });
router.get('/bio/api/pages', run(c.listPages));
router.get('/bio/api/page', run(c.getPage));
router.get('/bio/api/username/:handle', limiter(60), run(c.availability));
router.post('/bio/api/page', writeLimiter, run(c.create));
router.put('/bio/api/draft', writeLimiter, run(c.draft));
router.post('/bio/api/publish', writeLimiter, run(c.publish));
router.post('/bio/api/unpublish', writeLimiter, run(c.unpublish));
router.get('/bio/api/analytics', run(c.getAnalytics));
router.get('/bio/api/analytics.csv', run(c.exportAnalytics));
router.get('/bio/api/qr', run(c.qr));
router.post('/bio/api/media', limiter(20, 3600000), (req, res, next) => mediaParser(req, res, error => error ? run(() => { throw error; })(req, res, next) : next()), run(c.upload));
router.get('/bio/api/leads', run(c.leads));
router.delete('/bio/api/leads/:leadId', writeLimiter, run(c.deleteLead));
router.use('/bio/api', (req, res) => res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Smart Bio endpoint not found.' } }));
router.get('/bio/check-handle/:handle', protect, limiter(60), run(c.availability));
router.post('/bio/save', protect, preventContributorWrites, writeLimiter, run(c.legacySave));
router.post('/bio/preferences', protect, (req, res) => res.status(409).json({ success: false, message: 'Update appearance in your draft and publish when ready.' }));
router.post('/bio/track/:linkId', (req, res) => res.status(410).json({ success: false, message: 'Use the published page’s tracked links.' }));
router.get('/r/:linkId', run(c.redirect));
router.get('/u/:handle', run(async (req, res, next) => {
  // This namespace predates Smart Bio and also serves URL shortener records.
  if (process.env.USE_MOCK_DB === 'true' || await require('../model/url').findOne({ shortId: req.params.handle })) return next();
  return c.publicPage(req, res);
}));
router.get(['/@:handle', '/bio/:handle', '/b/:handle'], run(c.publicPage));
if (process.env.NODE_ENV !== 'production' && process.env.BIO_MEDIA_DRIVER === 'local') {
  router.get('/bio-media/:filename', (req, res, next) => {
    if (!/^[a-f0-9-]+\.webp$/.test(req.params.filename)) return res.sendStatus(404);
    return res.sendFile(req.params.filename, { root: path.join(__dirname, '../uploads/bio'), dotfiles: 'deny', headers: { 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'public, max-age=31536000, immutable' } }, error => error && next(error));
  });
}
module.exports = router;
module.exports = router;
