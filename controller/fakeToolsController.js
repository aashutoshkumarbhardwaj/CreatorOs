'use strict';

const asyncHandler = require('../utils/asyncHandler');
const { optimizeStickerPng, QUALITY_TIERS } = require('../services/stickerOptimizer');

function sanitizeDownloadName(rawName) {
  const cleaned = String(rawName || 'creatoros-sticker')
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  return (cleaned || 'creatoros-sticker') + '.png';
}

const optimizeSticker = asyncHandler(async (req, res) => {
  if (!req.file || !req.file.buffer) {
    return res.status(400).json({
      success: false,
      message: 'Missing PNG sticker file in "sticker" form field.',
    });
  }

  const quality = req.body?.quality || 'hd';
  const filename = sanitizeDownloadName(req.body?.filename);

  try {
    const result = await optimizeStickerPng(req.file.buffer, quality);
    res.set({
      'Content-Type': 'image/png',
      'Content-Length': String(result.optimizedBytes),
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Cache-Control': 'private, no-store',
      'X-Original-Bytes': String(result.originalBytes),
      'X-Optimized-Bytes': String(result.optimizedBytes),
      'X-Savings-Percent': String(result.savingsPercent),
      'X-Quality-Tier': result.tier,
      'X-Image-Width': String(result.width),
      'X-Image-Height': String(result.height),
    });
    return res.status(200).send(result.buffer);
  } catch (err) {
    const status = err.statusCode || 500;
    return res.status(status).json({
      success: false,
      message: status < 500 ? err.message : 'Failed to optimize sticker image.',
    });
  }
});

const getQualityTiers = (req, res) => {
  return res.status(200).json({
    success: true,
    data: Object.values(QUALITY_TIERS).map(({ id, label, scale, maxWidth }) => ({
      id,
      label,
      scale,
      maxWidth,
    })),
  });
};

module.exports = {
  optimizeSticker,
  getQualityTiers,
  sanitizeDownloadName,
};
