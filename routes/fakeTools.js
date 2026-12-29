'use strict';

const express = require('express');
const multer = require('multer');
const { protect } = require('../middleware/auth');
const { MAX_INPUT_BYTES } = require('../services/stickerOptimizer');
const { optimizeSticker, getQualityTiers } = require('../controller/fakeToolsController');

const router = express.Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_INPUT_BYTES,
    files: 1,
    fields: 5,
  },
  fileFilter: (req, file, cb) => {
    if (file.mimetype === 'image/png' || file.mimetype === 'application/octet-stream') {
      return cb(null, true);
    }
    const err = new Error('Only PNG images are accepted for sticker optimization.');
    err.statusCode = 400;
    return cb(err, false);
  },
});

router.use(protect);

router.get('/tiers', getQualityTiers);
router.post('/optimize', (req, res, next) => {
  upload.single('sticker')(req, res, (err) => {
    if (!err) return next();
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(413).json({
        success: false,
        message: 'Sticker payload exceeds maximum allowed size (4 MB).',
      });
    }
    return res.status(err.statusCode || 400).json({
      success: false,
      message: err.message || 'Invalid sticker upload.',
    });
  });
}, optimizeSticker);

module.exports = router;
