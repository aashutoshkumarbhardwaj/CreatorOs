'use strict';

const mongoose = require('mongoose');
const Creator = require('../model/creator');
const { calculateCreatorValuation, PLATFORM_HEURISTIC_MODELS } = require('./sponsorshipPricingService');

const SUPPORTED_PLATFORMS = new Set(['instagram', 'youtube', 'facebook', 'threads', 'x', 'reddit']);
const DEFAULT_FORMAT_BY_PLATFORM = {
  instagram: 'reel',
  youtube: 'youtube_integration',
  facebook: 'facebook_video',
  threads: 'threads_post',
  x: 'x_thread',
  reddit: 'reddit_post',
};

const NICHE_MULTIPLIERS = {
  general: { label: 'General / Lifestyle', erBoost: 1.0, growthMonthly: 0.05 },
  tech: { label: 'Tech & AI', erBoost: 1.15, growthMonthly: 0.07 },
  finance: { label: 'Finance & Business', erBoost: 1.1, growthMonthly: 0.06 },
  education: { label: 'Education & Career', erBoost: 1.2, growthMonthly: 0.065 },
  fitness: { label: 'Fitness & Wellness', erBoost: 1.12, growthMonthly: 0.055 },
  entertainment: { label: 'Comedy & Entertainment', erBoost: 1.25, growthMonthly: 0.075 },
};

const PLATFORM_STARTER_PROFILES = {
  instagram: { followers: 28000, avgViews: 19500, engagementRate: 4.4 },
  youtube: { followers: 22000, avgViews: 14000, engagementRate: 4.0 },
  facebook: { followers: 32000, avgViews: 16000, engagementRate: 2.6 },
  threads: { followers: 14000, avgViews: 9500, engagementRate: 4.8 },
  x: { followers: 18000, avgViews: 15000, engagementRate: 2.8 },
  reddit: { followers: 45000, avgViews: 24000, engagementRate: 3.4 },
};

function normalizeHandle(raw) {
  const cleaned = String(raw || '')
    .trim()
    .replace(/^https?:\/\/(www\.)?(instagram\.com|youtube\.com|x\.com|twitter\.com|threads\.net|facebook\.com|reddit\.com)\/(r\/|u\/|@)?/i, '')
    .replace(/^[@/]+/, '')
    .split(/[/?#]/)[0]
    .trim();
  if (!cleaned || !/^[a-zA-Z0-9._-]{1,50}$/.test(cleaned)) {
    throw new TypeError('Enter a valid username or handle (letters, numbers, ".", "_" or "-").');
  }
  return cleaned;
}

function deterministicSeed(str) {
  let hash = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return Math.abs(hash) % 1000;
}

async function lookupConnectedCreator(userId, platform, handle) {
  if (!userId || mongoose.connection.readyState !== 1) return null;
  try {
    const escaped = handle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const doc = await Creator.findOne({
      userId,
      platform: platform === 'x' ? { $in: ['x', 'twitter'] } : platform,
      username: new RegExp(`^@?${escaped}$`, 'i'),
    })
      .select('username platform followers avgViews engagementRate')
      .lean();
    if (!doc) return null;
    const followers = Number(doc.followers || 0);
    const avgViews = Number(doc.avgViews || 0);
    const engagementRate = Number(doc.engagementRate || 0);
    if (followers <= 0 && avgViews <= 0) return null;
    return {
      followers: followers || Math.round(avgViews * 1.4),
      avgViews: avgViews || Math.round(followers * 0.45),
      engagementRate: engagementRate || PLATFORM_STARTER_PROFILES[platform].engagementRate,
      provenance: 'creatoros_synced',
      provenanceLabel: 'Synced from your CreatorOS profile',
    };
  } catch {
    return null;
  }
}

async function tryAiProfileEstimate(platform, handle, nicheKey) {
  const apiKey = (process.env.OPENAI_API_KEY || '').trim();
  if (!apiKey || process.env.NODE_ENV === 'test') return null;

  try {
    const OpenAI = require('openai');
    const client = new OpenAI({ apiKey, timeout: 6000 });
    const response = await client.chat.completions.create({
      model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
      temperature: 0.3,
      response_format: { type: 'json_object' },
      messages: [
        {
          role: 'system',
          content:
            'You are a creator-economy pricing analyst. Given a social platform, handle, and niche, return realistic starter creator metrics for a sponsorship calculator as strict JSON: {"followers": number, "avgViews": number, "engagementRate": number, "monthlyGrowthRate": number, "rationale": string}. Keep monthlyGrowthRate between 0.03 and 0.15. Never claim verified scraped data.',
        },
        {
          role: 'user',
          content: `Platform: ${platform}, Handle: @${handle}, Niche: ${nicheKey}. Return starter estimates.`,
        },
      ],
    });
    const parsed = JSON.parse(response.choices?.[0]?.message?.content || '{}');
    const followers = Math.max(1000, Math.min(50000000, Math.round(Number(parsed.followers) || 0)));
    const avgViews = Math.max(500, Math.min(50000000, Math.round(Number(parsed.avgViews) || 0)));
    const engagementRate = Math.max(0.5, Math.min(25, Math.round((Number(parsed.engagementRate) || 3.5) * 10) / 10));
    const monthlyGrowthRate = Math.max(0.03, Math.min(0.15, Number(parsed.monthlyGrowthRate) || 0.06));
    if (!followers || !avgViews) return null;
    return {
      followers,
      avgViews,
      engagementRate,
      monthlyGrowthRate,
      rationale: String(parsed.rationale || '').slice(0, 220),
      provenance: 'ai_estimate',
      provenanceLabel: 'AI-assisted starter estimate (edit any metric to refine)',
    };
  } catch {
    return null;
  }
}

function buildStarterEstimate(platform, handle, nicheKey) {
  const base = PLATFORM_STARTER_PROFILES[platform] || PLATFORM_STARTER_PROFILES.instagram;
  const niche = NICHE_MULTIPLIERS[nicheKey] || NICHE_MULTIPLIERS.general;
  const seed = deterministicSeed(`${platform}:${handle.toLowerCase()}`);
  // Gentle deterministic variation between 0.85x and 1.35x so different handles get distinct starter baselines
  const factor = 0.85 + (seed / 1000) * 0.5;
  const followers = Math.round((base.followers * factor) / 500) * 500;
  const avgViews = Math.round((base.avgViews * factor) / 500) * 500;
  const engagementRate = Math.round(base.engagementRate * niche.erBoost * 10) / 10;
  return {
    followers,
    avgViews,
    engagementRate,
    monthlyGrowthRate: niche.growthMonthly,
    rationale: `Starter ${platform} projection for @${handle} in ${niche.label}. Adjust followers or views above with your real analytics for exact pricing.`,
    provenance: 'starter_projection',
    provenanceLabel: 'Starter projection (adjust with your live analytics)',
  };
}

function buildFutureForecast({ currentQuote, currentRange, followers, avgViews, monthlyGrowthRate, currency }) {
  const horizons = [
    { months: 3, label: '3 Months', scenario: 'Conservative' },
    { months: 6, label: '6 Months', scenario: 'Steady Growth' },
    { months: 12, label: '12 Months', scenario: 'Breakout Target' },
  ];
  const r = Math.max(0.03, Math.min(0.15, Number(monthlyGrowthRate) || 0.06));

  return horizons.map(({ months, label, scenario }) => {
    const audienceMultiplier = Math.pow(1 + r, months);
    // Sponsorship rates scale slightly sub-linearly with audience (exponent 0.85) for realistic pricing
    const rateMultiplier = Math.pow(audienceMultiplier, 0.85);
    const projectedFollowers = Math.round((followers * audienceMultiplier) / 100) * 100;
    const projectedViews = Math.round((avgViews * audienceMultiplier) / 100) * 100;
    const projectedQuote = Math.round(currentQuote * rateMultiplier);
    const projectedLow = Math.round((currentRange?.low || currentQuote * 0.75) * rateMultiplier);
    const projectedHigh = Math.round((currentRange?.high || currentQuote * 1.35) * rateMultiplier);
    return {
      months,
      label,
      scenario,
      growthPercent: Math.round((audienceMultiplier - 1) * 100),
      projectedFollowers,
      projectedViews,
      projectedQuote,
      range: { low: projectedLow, high: projectedHigh },
      currency,
    };
  });
}

async function autoEstimateFromHandle({
  platform = 'instagram',
  username,
  niche = 'general',
  currency = 'INR',
  market = 'IN',
  deliverables = 1,
  userId = null,
} = {}) {
  const normalizedPlatform = String(platform || 'instagram').trim().toLowerCase();
  if (!SUPPORTED_PLATFORMS.has(normalizedPlatform)) {
    throw new TypeError(`Unsupported platform. Choose one of: ${[...SUPPORTED_PLATFORMS].join(', ')}`);
  }

  const handle = normalizeHandle(username);
  const nicheKey = NICHE_MULTIPLIERS[niche] ? niche : 'general';
  const safeCurrency = ['INR', 'USD', 'GBP', 'EUR'].includes(String(currency).toUpperCase())
    ? String(currency).toUpperCase()
    : 'INR';
  const safeMarket = ['IN', 'US', 'GB', 'OTHER'].includes(String(market).toUpperCase())
    ? String(market).toUpperCase()
    : 'IN';
  const safeDeliverables = Math.max(1, Math.min(100, Number.parseInt(deliverables, 10) || 1));

  // 1. Real connected CreatorOS data -> 2. AI estimate (if OPENAI_API_KEY) -> 3. Deterministic starter
  let profile = await lookupConnectedCreator(userId, normalizedPlatform, handle);
  if (!profile) {
    profile = await tryAiProfileEstimate(normalizedPlatform, handle, nicheKey);
  }
  if (!profile) {
    profile = buildStarterEstimate(normalizedPlatform, handle, nicheKey);
  }

  const contentType = DEFAULT_FORMAT_BY_PLATFORM[normalizedPlatform] || 'reel';
  const supportsHeuristic = Boolean(PLATFORM_HEURISTIC_MODELS[normalizedPlatform]);
  const estimateMode = supportsHeuristic ? 'platform_heuristic' : 'evidence';

  let calculation;
  if (supportsHeuristic) {
    calculation = await calculateCreatorValuation({
      estimateMode: 'platform_heuristic',
      platform: normalizedPlatform,
      contentType,
      market: safeMarket,
      currency: safeCurrency,
      followers: profile.followers,
      avgViews: profile.avgViews,
      engagementRate: profile.engagementRate,
      deliverables: safeDeliverables,
    });
  } else {
    // YouTube uses a transparent views-based CPM starter scenario (₹350 / $20 per 1K median views)
    const ytCpm = { INR: 350, USD: 20, GBP: 16, EUR: 18 }[safeCurrency] || 350;
    const starterManualRate = Math.max(1000, Math.round((profile.avgViews / 1000) * ytCpm));
    calculation = await calculateCreatorValuation({
      estimateMode: 'evidence',
      platform: normalizedPlatform,
      contentType,
      market: safeMarket,
      currency: safeCurrency,
      followers: profile.followers,
      avgViews: profile.avgViews,
      engagementRate: profile.engagementRate,
      deliverables: safeDeliverables,
      manualRate: starterManualRate,
    });
    calculation.range = {
      low: Math.round(calculation.suggestedQuote * 0.75),
      median: calculation.suggestedQuote,
      high: Math.round(calculation.suggestedQuote * 1.35),
    };
  }

  const futureForecast = buildFutureForecast({
    currentQuote: calculation.suggestedQuote,
    currentRange: calculation.range,
    followers: profile.followers,
    avgViews: profile.avgViews,
    monthlyGrowthRate: profile.monthlyGrowthRate || NICHE_MULTIPLIERS[nicheKey].growthMonthly,
    currency: safeCurrency,
  });

  return {
    handle,
    platform: normalizedPlatform,
    contentType,
    estimateMode,
    niche: nicheKey,
    provenance: profile.provenance,
    provenanceLabel: profile.provenanceLabel,
    rationale: profile.rationale || '',
    estimatedMetrics: {
      followers: profile.followers,
      avgViews: profile.avgViews,
      engagementRate: profile.engagementRate,
    },
    calculation,
    futureForecast,
  };
}

module.exports = {
  autoEstimateFromHandle,
  buildFutureForecast,
  normalizeHandle,
  NICHE_MULTIPLIERS,
};
