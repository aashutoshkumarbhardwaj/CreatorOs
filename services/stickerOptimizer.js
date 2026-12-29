'use strict';

const sharp = require('sharp');

const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const MAX_INPUT_BYTES = 4 * 1024 * 1024; // 4 MB raw PNG ceiling
const MAX_DIMENSION = 4096;

/**
 * Quality tiers designed to keep every export sharp AND very small in file size.
 * - full_hd: 3x retina / Full HD (up to 1080px+ crisp overlay), high-fidelity PNG-8 palette
 * - hd:      2x HD (balanced retina social overlay), compact palette
 * - sd:      1x SD (standard definition, lightweight)
 * - low:     Low quality / ultra-tiny file size for instant mobile sharing
 */
const QUALITY_TIERS = Object.freeze({
  low: {
    id: 'low',
    label: 'Low',
    scale: 0.65,
    maxWidth: 420,
    colors: 64,
    quality: 55,
    compressionLevel: 9,
    effort: 8,
    dither: 0.4,
  },
  sd: {
    id: 'sd',
    label: 'SD',
    scale: 1,
    maxWidth: 640,
    colors: 128,
    quality: 75,
    compressionLevel: 9,
    effort: 8,
    dither: 0.6,
  },
  hd: {
    id: 'hd',
    label: 'HD',
    scale: 2,
    maxWidth: 1080,
    colors: 192,
    quality: 86,
    compressionLevel: 9,
    effort: 8,
    dither: 0.8,
  },
  full_hd: {
    id: 'full_hd',
    label: 'Full HD',
    scale: 3,
    maxWidth: 1620,
    colors: 256,
    quality: 94,
    compressionLevel: 9,
    effort: 8,
    dither: 0.9,
  },
});

function isValidPngBuffer(buffer) {
  return Buffer.isBuffer(buffer) && buffer.length >= PNG_MAGIC.length && buffer.subarray(0, 8).equals(PNG_MAGIC);
}

function getTierConfig(tier) {
  const normalized = String(tier || 'hd').trim().toLowerCase();
  return QUALITY_TIERS[normalized] || null;
}

/**
 * Optimize a transparent PNG buffer for the requested quality tier while
 * minimizing file size via palette quantization and max zlib compression.
 *
 * @param {Buffer} inputBuffer
 * @param {string} tier - 'low' | 'sd' | 'hd' | 'full_hd'
 * @returns {Promise<{ buffer: Buffer, width: number, height: number, originalBytes: number, optimizedBytes: number, savingsPercent: number, tier: string }>}
 */
async function optimizeStickerPng(inputBuffer, tier = 'hd') {
  const config = getTierConfig(tier);
  if (!config) {
    const err = new Error('Invalid quality tier. Expected one of: low, sd, hd, full_hd.');
    err.statusCode = 400;
    throw err;
  }

  if (!isValidPngBuffer(inputBuffer)) {
    const err = new Error('Invalid sticker image. Only valid PNG buffers are supported.');
    err.statusCode = 400;
    throw err;
  }

  if (inputBuffer.length > MAX_INPUT_BYTES) {
    const err = new Error('Sticker payload exceeds maximum allowed size (4 MB).');
    err.statusCode = 413;
    throw err;
  }

  let metadata;
  try {
    metadata = await sharp(inputBuffer, { limitInputPixels: MAX_DIMENSION * MAX_DIMENSION }).metadata();
  } catch (_e) {
    const err = new Error('Could not decode PNG sticker image.');
    err.statusCode = 400;
    throw err;
  }

  if (!metadata || !metadata.width || !metadata.height || metadata.format !== 'png') {
    const err = new Error('Uploaded image must be a valid PNG with non-zero dimensions.');
    err.statusCode = 400;
    throw err;
  }

  if (metadata.width > MAX_DIMENSION || metadata.height > MAX_DIMENSION) {
    const err = new Error(`Image dimensions exceed ${MAX_DIMENSION}px limit.`);
    err.statusCode = 400;
    throw err;
  }

  let pipeline = sharp(inputBuffer, { limitInputPixels: MAX_DIMENSION * MAX_DIMENSION }).ensureAlpha();

  if (metadata.width > config.maxWidth) {
    pipeline = pipeline.resize({
      width: config.maxWidth,
      withoutEnlargement: true,
      fit: 'inside',
    });
  }

  const { data: optimizedBuffer, info } = await pipeline
    .png({
      palette: true,
      colors: config.colors,
      quality: config.quality,
      compressionLevel: config.compressionLevel,
      effort: config.effort,
      dither: config.dither,
      adaptiveFiltering: true,
    })
    .toBuffer({ resolveWithObject: true });

  const originalBytes = inputBuffer.length;
  const optimizedBytes = optimizedBuffer.length;
  const savingsPercent =
    originalBytes > 0
      ? Math.max(0, Math.round(((originalBytes - optimizedBytes) / originalBytes) * 100))
      : 0;

  return {
    buffer: optimizedBuffer,
    width: info.width,
    height: info.height,
    originalBytes,
    optimizedBytes,
    savingsPercent,
    tier: config.id,
  };
}

module.exports = {
  QUALITY_TIERS,
  MAX_INPUT_BYTES,
  MAX_DIMENSION,
  isValidPngBuffer,
  getTierConfig,
  optimizeStickerPng,
};
