const SponsorshipBenchmark = require("../model/sponsorshipBenchmark");

const SOURCE_URL = "https://www.digitalberries.co.in/insights/influencer-pricing-report-india-2026";
const SNAPSHOT_PERIOD = "2026-10";
const SOURCE_NAME = "Digital Berries, Influencer Pricing Report India 2026";
const METHODOLOGY = "Published creator asking rates, October 2026 snapshot; median and typical middle-50% range grouped by listed Instagram follower count. Values rounded to reported ₹1,000. This is an agency-network rate-card sample, not completed deal prices.";
const LIMITATIONS = [
  "Asking rates before negotiation; not verified final deal values.",
  "Excludes GST, production, usage rights and paid amplification.",
  "Network sample may not represent all Indian creators, regions, languages or niches.",
  "Follower tier is the only published segmentation used here; no engagement or view adjustment is supported by this source.",
];
const MARKETS = new Set(["IN", "US", "GB", "OTHER"]);
const CURRENCIES = new Set(["INR", "USD", "GBP", "EUR"]);
const FORMATS = {
  instagram: new Set(["reel", "story", "post"]),
  youtube: new Set(["youtube_video", "youtube_integration", "youtube_short"]),
  facebook: new Set(["facebook_video", "facebook_post"]),
  threads: new Set(["threads_post", "threads_thread"]),
  linkedin: new Set(["linkedin"]),
  x: new Set(["x_post", "x_thread"]),
  reddit: new Set(["reddit_post"]),
  podcast: new Set(["podcast"]),
  newsletter: new Set(["newsletter"]),
};

// Explicit heuristic pricing assumptions for multi-platform metric-based estimates.
// These are transparent modeling defaults — NOT sourced market benchmarks.
const PLATFORM_HEURISTIC_MODELS = Object.freeze({
  instagram: {
    label: "Instagram",
    pricingBasis: "Views/reach CPM + engagement rate + follower baseline",
    baseCpm: { INR: 250, USD: 14, GBP: 11, EUR: 13 },
    followerRatePer1k: { INR: 180, USD: 6, GBP: 5, EUR: 5.5 },
    engagementTarget: 3.5,
    formatMultipliers: { reel: 1.25, post: 1.0, story: 0.6 },
    metricFields: ["followers", "avgViews", "engagementRate"],
  },
  youtube: {
    label: "YouTube", pricingBasis: "Modeled views CPM + audience baseline and format assumptions",
    baseCpm: { INR: 500, USD: 20, GBP: 16, EUR: 18 },
    followerRatePer1k: { INR: 180, USD: 6, GBP: 5, EUR: 5.5 }, engagementTarget: 3.5,
    formatMultipliers: { youtube_video: 1.5, youtube_integration: 1, youtube_short: 0.5 },
    metricFields: ["followers", "avgViews", "engagementRate"],
  },
  linkedin: {
    label: "LinkedIn", pricingBasis: "Modeled impressions CPM + audience baseline",
    baseCpm: { INR: 350, USD: 18, GBP: 14, EUR: 16 },
    followerRatePer1k: { INR: 180, USD: 6, GBP: 5, EUR: 5.5 }, engagementTarget: 3,
    formatMultipliers: { linkedin: 1 }, metricFields: ["followers", "avgViews", "engagementRate"],
  },
  podcast: {
    label: "Podcast", pricingBasis: "Modeled listens CPM + audience baseline",
    baseCpm: { INR: 600, USD: 25, GBP: 20, EUR: 23 },
    followerRatePer1k: { INR: 180, USD: 6, GBP: 5, EUR: 5.5 }, engagementTarget: 3,
    formatMultipliers: { podcast: 1 }, metricFields: ["followers", "avgViews", "engagementRate"],
  },
  newsletter: {
    label: "Newsletter", pricingBasis: "Modeled opens CPM + subscriber baseline",
    baseCpm: { INR: 400, USD: 20, GBP: 16, EUR: 18 },
    followerRatePer1k: { INR: 180, USD: 6, GBP: 5, EUR: 5.5 }, engagementTarget: 3,
    formatMultipliers: { newsletter: 1 }, metricFields: ["followers", "avgViews", "engagementRate"],
  },
  facebook: {
    label: "Facebook",
    pricingBasis: "Reach/video views CPM + engagement rate + share velocity",
    baseCpm: { INR: 160, USD: 9, GBP: 7, EUR: 8.5 },
    followerRatePer1k: { INR: 110, USD: 3.5, GBP: 3, EUR: 3.2 },
    engagementTarget: 2.0,
    secondaryMetric: { key: "avgShares", label: "Avg shares", unitValue: { INR: 12, USD: 0.35, GBP: 0.28, EUR: 0.32 } },
    formatMultipliers: { facebook_video: 1.2, facebook_post: 0.9 },
    metricFields: ["followers", "avgViews", "engagementRate", "avgShares"],
  },
  threads: {
    label: "Threads",
    pricingBasis: "Post views CPM + engagement rate + reply conversation bonus",
    baseCpm: { INR: 190, USD: 11, GBP: 8.5, EUR: 10 },
    followerRatePer1k: { INR: 130, USD: 4.5, GBP: 3.5, EUR: 4 },
    engagementTarget: 4.0,
    secondaryMetric: { key: "avgReplies", label: "Avg replies", unitValue: { INR: 18, USD: 0.5, GBP: 0.4, EUR: 0.45 } },
    formatMultipliers: { threads_post: 1.0, threads_thread: 1.35 },
    metricFields: ["followers", "avgViews", "engagementRate", "avgReplies"],
  },
  x: {
    label: "X (Twitter)",
    pricingBasis: "Impressions CPM + engagement rate + bookmarks/reposts bonus",
    baseCpm: { INR: 180, USD: 10, GBP: 8, EUR: 9 },
    followerRatePer1k: { INR: 120, USD: 4, GBP: 3.2, EUR: 3.7 },
    engagementTarget: 2.2,
    secondaryMetric: { key: "avgBookmarks", label: "Avg bookmarks / reposts", unitValue: { INR: 15, USD: 0.45, GBP: 0.35, EUR: 0.4 } },
    formatMultipliers: { x_post: 1.0, x_thread: 1.45 },
    metricFields: ["followers", "avgViews", "engagementRate", "avgBookmarks"],
  },
  reddit: {
    label: "Reddit",
    pricingBasis: "Post impressions CPM + upvote/comment depth + community reach",
    baseCpm: { INR: 220, USD: 13, GBP: 10, EUR: 12 },
    followerRatePer1k: { INR: 90, USD: 3, GBP: 2.4, EUR: 2.8 },
    engagementTarget: 3.0,
    secondaryMetric: { key: "avgUpvotes", label: "Avg upvotes", unitValue: { INR: 8, USD: 0.25, GBP: 0.2, EUR: 0.22 } },
    tertiaryMetric: { key: "avgComments", label: "Avg comments", unitValue: { INR: 20, USD: 0.6, GBP: 0.48, EUR: 0.55 } },
    formatMultipliers: { reddit_post: 1.0 },
    metricFields: ["subredditSize", "avgViews", "avgUpvotes", "avgComments"],
  },
});

function parseOptionalMetric(value, name, { max = 1000000000 } = {}) {
  if (value === undefined || value === null || value === "") return 0;
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0 || num > max) {
    throw new TypeError(`${name} must be a number between 0 and ${max.toLocaleString()}`);
  }
  return num;
}

function classifyEngagementTier(engagementRate, target) {
  if (!engagementRate || engagementRate <= 0) return "Not provided";
  const ratio = engagementRate / Math.max(0.1, target);
  if (ratio >= 1.75) return "Standout";
  if (ratio >= 1.2) return "Strong";
  if (ratio >= 0.75) return "Healthy";
  return "Emerging";
}

function calculatePlatformHeuristic(input, normalized) {
  const { platform, format, market, currency, deliverables, followers, campaignDuration, productionCost, usageRightsFee, exclusivityFee, agencyCommissionPercent, minimumAcceptableRate } = normalized;
  const model = PLATFORM_HEURISTIC_MODELS[platform];
  if (!model) {
    throw new TypeError(`Metric-based heuristic estimation is supported for: ${Object.keys(PLATFORM_HEURISTIC_MODELS).join(", ")}`);
  }

  const avgViews = parseOptionalMetric(input.avgViews, "avgViews");
  const engagementRate = parseOptionalMetric(input.engagementRate, "engagementRate", { max: 100 });
  const subredditSize = platform === "reddit" ? parseOptionalMetric(input.subredditSize, "subredditSize") : 0;
  const audienceReach = platform === "reddit" ? (subredditSize || followers) : followers;

  const secondaryKey = model.secondaryMetric?.key;
  const secondaryCount = secondaryKey ? parseOptionalMetric(input[secondaryKey], secondaryKey) : 0;
  const tertiaryKey = model.tertiaryMetric?.key;
  const tertiaryCount = tertiaryKey ? parseOptionalMetric(input[tertiaryKey], tertiaryKey) : 0;

  if (avgViews <= 0 && audienceReach <= 0 && secondaryCount <= 0 && tertiaryCount <= 0) {
    throw new TypeError(`Enter at least one metric (audience size, views/impressions, or engagement) for ${model.label}.`);
  }

  const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
  const cpm = model.baseCpm[currency] || model.baseCpm.INR;
  const per1k = model.followerRatePer1k[currency] || model.followerRatePer1k.INR;
  const formatMultiplier = model.formatMultipliers[format] ?? 1.0;

  // Use views/impressions when supplied; otherwise fall back to a conservative 15% reach estimate of audience size.
  const effectiveViews = avgViews > 0 ? avgViews : audienceReach * 0.15;
  const viewsBase = round2((effectiveViews / 1000) * cpm);
  const audienceFloor = round2((audienceReach / 1000) * per1k * 0.35);
  const rawBase = Math.max(viewsBase, audienceFloor);

  // Engagement quality adjustment clamped between 0.8x and 1.6x so outliers never explode.
  let engagementMultiplier = 1.0;
  if (engagementRate > 0) {
    const ratio = engagementRate / model.engagementTarget;
    engagementMultiplier = Math.max(0.8, Math.min(1.6, 0.75 + ratio * 0.25));
  } else if (platform === "reddit" && effectiveViews > 0 && (secondaryCount > 0 || tertiaryCount > 0)) {
    const syntheticEr = ((secondaryCount + tertiaryCount * 2) / effectiveViews) * 100;
    const ratio = syntheticEr / model.engagementTarget;
    engagementMultiplier = Math.max(0.85, Math.min(1.6, 0.8 + ratio * 0.2));
  }

  const engagementBonus = round2(rawBase * (engagementMultiplier - 1));
  const secondaryBonus = secondaryKey
    ? round2(Math.min(secondaryCount * (model.secondaryMetric.unitValue[currency] || 0), rawBase * 0.75))
    : 0;
  const tertiaryBonus = tertiaryKey
    ? round2(Math.min(tertiaryCount * (model.tertiaryMetric.unitValue[currency] || 0), rawBase * 0.75))
    : 0;

  const subtotalBeforeFormat = Math.max(0, rawBase + engagementBonus + secondaryBonus + tertiaryBonus);
  const perDeliverableBase = round2(subtotalBeforeFormat * formatMultiplier);
  const formatAdjustment = round2(perDeliverableBase - subtotalBeforeFormat);

  const preRightsTarget = round2(perDeliverableBase * deliverables);
  const preRightsMin = round2(preRightsTarget * 0.75);
  const preRightsMax = round2(preRightsTarget * 1.35);
  const fixedFees = usageRightsFee + exclusivityFee;

  const totalMin = round2(preRightsMin + fixedFees);
  const totalTarget = round2(preRightsTarget + fixedFees);
  const totalMax = round2(preRightsMax + fixedFees);
  const agencyFee = round2((totalTarget * agencyCommissionPercent) / 100);
  const net = round2(totalTarget - productionCost - agencyFee);

  const breakdown = [
    {
      label: `${model.label} reach/views base (${Math.round(effectiveViews).toLocaleString()} est. views @ ${currency} ${cpm}/1k)`,
      target: round2(rawBase * deliverables),
      kind: "heuristic",
    },
    ...(engagementBonus !== 0 ? [{ label: `Engagement adjustment (${engagementMultiplier.toFixed(2)}×)`, target: round2(engagementBonus * deliverables), kind: "heuristic" }] : []),
    ...(secondaryBonus > 0 ? [{ label: `${model.secondaryMetric.label} bonus (${Math.round(secondaryCount).toLocaleString()})`, target: round2(secondaryBonus * deliverables), kind: "heuristic" }] : []),
    ...(tertiaryBonus > 0 ? [{ label: `${model.tertiaryMetric.label} bonus (${Math.round(tertiaryCount).toLocaleString()})`, target: round2(tertiaryBonus * deliverables), kind: "heuristic" }] : []),
    ...(formatAdjustment !== 0 ? [{ label: `Format multiplier (${format.replace(/_/g, " ")} · ${formatMultiplier}×)`, target: round2(formatAdjustment * deliverables), kind: "heuristic" }] : []),
    ...(usageRightsFee ? [{ label: "User-entered usage rights fee", target: usageRightsFee, kind: "user_input" }] : []),
    ...(exclusivityFee ? [{ label: "User-entered exclusivity fee", target: exclusivityFee, kind: "user_input" }] : []),
    ...(agencyFee ? [{ label: `Agency commission (${agencyCommissionPercent}%)`, target: -agencyFee, kind: "calculated_from_user_input" }] : []),
  ];

  const effectiveErForTier =
    engagementRate > 0
      ? engagementRate
      : platform === "reddit" && effectiveViews > 0
        ? round2(((secondaryCount + tertiaryCount * 2) / effectiveViews) * 100)
        : 0;

  return {
    status: "calculated",
    mode: "platform_heuristic",
    currency,
    market,
    platform,
    format,
    range: { low: totalMin, median: totalTarget, high: totalMax },
    suggestedQuote: totalTarget,
    estimatedProductionExpenses: productionCost,
    agencyCommission: agencyFee,
    estimatedNetEarnings: net,
    breakdown,
    benchmark: null,
    platformModel: {
      platform,
      label: model.label,
      pricingBasis: model.pricingBasis,
      baseCpm: cpm,
      formatMultiplier,
      engagementMultiplier: round2(engagementMultiplier),
      engagementTier: classifyEngagementTier(effectiveErForTier, model.engagementTarget),
      effectiveViews: Math.round(effectiveViews),
      viewsBasis: avgViews > 0 ? "user_entered" : "assumed_15_percent_of_audience",
      inputsUsed: {
        followers,
        subredditSize,
        avgViews,
        engagementRate: effectiveErForTier,
        ...(secondaryKey ? { [secondaryKey]: secondaryCount } : {}),
        ...(tertiaryKey ? { [tertiaryKey]: tertiaryCount } : {}),
      },
      formulaSummary: `max(views/1000 × ${cpm}, reach/1000 × ${per1k} × 0.35) × ${engagementMultiplier.toFixed(2)} ER + bonus × ${formatMultiplier} format × ${deliverables} deliverables`,
    },
    assumptions: {
      followers,
      subredditSize,
      avgViews,
      engagementRate: effectiveErForTier,
      deliverables,
      campaignDuration,
      productionCost,
      usageRightsFee,
      exclusivityFee,
      agencyCommissionPercent,
      minimumAcceptableRate,
      performanceAdjusted: true,
    },
    confidence: avgViews > 0 ? "medium" : "low",
    missingInputs: [!avgViews && "avgViews", !engagementRate && "engagementRate"].filter(Boolean),
    methodologyVersion: "platform-heuristic.v1",
    disclaimer:
      "Heuristic estimate calculated from your entered platform metrics and editable modeling defaults — not a verified market benchmark or guaranteed deal price.",
  };
}

const SEED_BENCHMARKS = [
  { key: "db-in-ig-reel-micro-v1", tier: "Micro", min: 10000, max: 100000, n: 237, low: 25000, median: 40000, high: 55000 },
  { key: "db-in-ig-reel-mid-v1", tier: "Mid-tier", min: 100000, max: 500000, n: 378, low: 50000, median: 70000, high: 91000 },
  { key: "db-in-ig-reel-macro-v1", tier: "Macro", min: 500000, max: 1000000, n: 82, low: 69000, median: 100000, high: 180000 },
  { key: "db-in-ig-reel-mega-v1", tier: "Mega", min: 1000000, max: null, n: 94, low: 100000, median: 200000, high: 300000 },
];

let seedPromise;
async function ensureSeededBenchmarks() {
  if (!seedPromise) {
    seedPromise = Promise.all(SEED_BENCHMARKS.map((row) => SponsorshipBenchmark.updateOne(
      { key: row.key },
      { $setOnInsert: {
        key: row.key,
        version: "2026.10-db",
        source: SOURCE_NAME,
        sourceUrl: SOURCE_URL,
        license: "Creative Commons Attribution 4.0 International",
        publicationDate: null,
        observedPeriod: SNAPSHOT_PERIOD,
        market: "IN",
        currency: "INR",
        platform: "instagram",
        format: "reel",
        creatorTier: row.tier,
        followerMin: row.min,
        followerMax: row.max,
        sampleSize: row.n,
        statistic: "asking_rate_median",
        low: row.low,
        median: row.median,
        high: row.high,
        methodology: METHODOLOGY,
        limitations: LIMITATIONS,
      } },
      { upsert: true }
    ))).catch((error) => {
      if (error.code === 11000 || error.writeErrors?.length && error.writeErrors.every((writeError) => writeError.code === 11000)) return;
      seedPromise = null;
      throw error;
    });
  }
  return seedPromise;
}

function parseMoney(value, name) {
  if (value === undefined || value === null || value === "") return 0;
  const number = Number(value);
  if (!Number.isFinite(number) || number < 0 || number > 1000000000) {
    throw new TypeError(`${name} must be a non-negative amount no greater than 1,000,000,000`);
  }
  return Math.round((number + Number.EPSILON) * 100) / 100;
}

function parseInteger(value, name, { min = 0, max = 1000000000 } = {}) {
  const number = Number(value);
  if (!Number.isSafeInteger(number) || number < min || number > max) throw new TypeError(`${name} is invalid`);
  return number;
}

async function calculateCreatorValuation(input, { offline = false } = {}) {
  const estimateMode = input.estimateMode ?? "auto";
  if (!["auto", "evidence", "platform_heuristic"].includes(estimateMode)) throw new TypeError("estimateMode must be auto, evidence or platform_heuristic");
  const platform = String(input.platform || "instagram").toLowerCase();
  const format = String(input.contentType || input.format || "reel").toLowerCase();
  const market = String(input.market || "IN").toUpperCase();
  const currency = String(input.currency || (market === "IN" ? "INR" : "USD")).toUpperCase();
  if (!MARKETS.has(market)) throw new TypeError("market is not supported");
  if (!CURRENCIES.has(currency)) throw new TypeError("currency is not supported");
  if (!FORMATS[platform]) throw new TypeError("platform is not supported");
  if (!FORMATS[platform].has(format)) throw new TypeError("format is not supported for this platform");
  const deliverables = parseInteger(input.deliverables ?? 1, "deliverables", { min: 1, max: 100 });
  const followers = parseInteger(input.followers ?? 0, "followers");
  const campaignDuration = input.campaignDuration === undefined || input.campaignDuration === ""
    ? null : parseInteger(input.campaignDuration, "campaignDuration", { min: 1, max: 365 });
  const productionCost = parseMoney(input.productionCost, "productionCost");
  const usageRightsFee = parseMoney(input.usageRightsFee, "usageRightsFee");
  const exclusivityFee = parseMoney(input.exclusivityFee, "exclusivityFee");
  const minimumAcceptableRate = input.minimumAcceptableRate === undefined || input.minimumAcceptableRate === ""
    ? null : parseMoney(input.minimumAcceptableRate, "minimumAcceptableRate");
  const agencyCommissionPercent = input.agencyCommissionPercent === undefined || input.agencyCommissionPercent === ""
    ? 0 : Number(input.agencyCommissionPercent);
  if (!Number.isFinite(agencyCommissionPercent) || agencyCommissionPercent < 0 || agencyCommissionPercent > 100) {
    throw new TypeError("agencyCommissionPercent must be between 0 and 100");
  }

  const normalized = { platform, format, market, currency, deliverables, followers, campaignDuration, productionCost, usageRightsFee, exclusivityFee, agencyCommissionPercent, minimumAcceptableRate };
  // Validate even metrics that are not used by the selected benchmark.
  for (const key of ["avgViews", "subredditSize", "avgShares", "avgReplies", "avgBookmarks", "avgUpvotes", "avgComments"]) parseOptionalMetric(input[key], key);
  parseOptionalMetric(input.engagementRate, "engagementRate", { max: 100 });
  if (estimateMode === "platform_heuristic") return calculatePlatformHeuristic(input, normalized);

  const manualPerDeliverable = input.manualRate === undefined || input.manualRate === ""
    ? null : parseMoney(input.manualRate, "manualRate");
  let benchmark = null;
  if (manualPerDeliverable === null) {
    if (offline) {
      const row = market === "IN" && currency === "INR" && platform === "instagram" && format === "reel"
        ? SEED_BENCHMARKS.find(row => followers >= row.min && (row.max === null || followers < row.max)) : null;
      if (row) benchmark = { ...row, creatorTier: row.tier, sampleSize: row.n, source: SOURCE_NAME, sourceUrl: SOURCE_URL,
        license: "Creative Commons Attribution 4.0 International", observedPeriod: SNAPSHOT_PERIOD,
        version: "2026.10-db", statistic: "asking_rate_median", methodology: METHODOLOGY, limitations: LIMITATIONS };
    } else {
      await ensureSeededBenchmarks();
      benchmark = await SponsorshipBenchmark.findOne({
        status: "active", market, currency, platform, format,
        followerMin: { $lte: followers },
        $or: [{ followerMax: null }, { followerMax: { $gt: followers } }],
      }).sort({ createdAt: -1 }).lean();
    }
    if (!benchmark && estimateMode === "auto") {
      const estimate = calculatePlatformHeuristic(input, normalized);
      estimate.fallbackReason = "No documented benchmark matches these inputs. This range uses modeling assumptions and your metrics.";
      return estimate;
    }
  }
  const appliedBenchmark = manualPerDeliverable === null ? benchmark : null;
  if (!appliedBenchmark && manualPerDeliverable === null) {
    return {
      status: "benchmark_unavailable",
      mode: "scenario",
      market,
      currency,
      platform,
      format,
      message: "No sufficiently documented benchmark is available for this market, format and audience tier. Enter your own base quote to model a scenario.",
      methodologyVersion: "scenario.v1",
      breakdown: [],
      assumptions: { followers, deliverables, campaignDuration, productionCost, usageRightsFee, exclusivityFee, agencyCommissionPercent, minimumAcceptableRate },
    };
  }

  const perDeliverable = manualPerDeliverable === null ? null : manualPerDeliverable;
  const isBenchmark = Boolean(appliedBenchmark);
  const marketMin = appliedBenchmark ? appliedBenchmark.low : perDeliverable;
  const marketMedian = appliedBenchmark ? appliedBenchmark.median : perDeliverable;
  const marketMax = appliedBenchmark ? appliedBenchmark.high : perDeliverable;
  const preRightsMin = marketMin * deliverables;
  const preRightsTarget = marketMedian * deliverables;
  const preRightsMax = marketMax * deliverables;
  const fixedFees = usageRightsFee + exclusivityFee;
  const totalMin = Math.round((preRightsMin + fixedFees) * 100) / 100;
  const totalTarget = Math.round((preRightsTarget + fixedFees) * 100) / 100;
  const totalMax = Math.round((preRightsMax + fixedFees) * 100) / 100;
  const expenses = productionCost;
  const agencyFee = Math.round((totalTarget * agencyCommissionPercent / 100) * 100) / 100;
  const net = Math.round((totalTarget - expenses - agencyFee) * 100) / 100;
  const breakdown = [
    { label: isBenchmark ? `${benchmark.creatorTier} benchmark range × ${deliverables}` : `User-entered rate × ${deliverables}`, low: preRightsMin, target: preRightsTarget, high: preRightsMax, kind: isBenchmark ? "benchmark" : "user_input" },
    ...(usageRightsFee ? [{ label: "User-entered usage rights fee", target: usageRightsFee, kind: "user_input" }] : []),
    ...(exclusivityFee ? [{ label: "User-entered exclusivity fee", target: exclusivityFee, kind: "user_input" }] : []),
    ...(agencyFee ? [{ label: `Agency commission (${agencyCommissionPercent}%)`, target: -agencyFee, kind: "calculated_from_user_input" }] : []),
  ];

  return {
    status: "calculated",
    mode: isBenchmark ? "evidence_benchmark" : "user_scenario",
    currency,
    market,
    platform,
    format,
    range: { low: totalMin, median: totalTarget, high: totalMax },
    suggestedQuote: totalTarget,
    estimatedProductionExpenses: expenses,
    agencyCommission: agencyFee,
    estimatedNetEarnings: net,
    breakdown,
    benchmark: appliedBenchmark ? {
      source: appliedBenchmark.source,
      sourceUrl: appliedBenchmark.sourceUrl,
      license: appliedBenchmark.license,
      publicationDate: appliedBenchmark.publicationDate || null,
      observedPeriod: appliedBenchmark.observedPeriod,
      version: appliedBenchmark.version,
      tier: appliedBenchmark.creatorTier,
      sampleSize: appliedBenchmark.sampleSize,
      statistic: appliedBenchmark.statistic,
      methodology: appliedBenchmark.methodology,
      limitations: appliedBenchmark.limitations,
    } : null,
    assumptions: { followers, deliverables, campaignDuration, productionCost, usageRightsFee, exclusivityFee, agencyCommissionPercent, minimumAcceptableRate, performanceAdjusted: false },
    methodologyVersion: "creator-valuation.v1",
    disclaimer: isBenchmark
      ? "Evidence-based comparison of published asking rates, not guaranteed income or a prediction of your final deal. The source does not provide view or engagement adjustments."
      : "Scenario calculation based only on amounts you entered; this is not a market valuation or income forecast.",
  };
}

module.exports = {
  calculateCreatorValuation,
  calculatePlatformHeuristic,
  ensureSeededBenchmarks,
  parseMoney,
  parseInteger,
  SEED_BENCHMARKS,
  PLATFORM_HEURISTIC_MODELS,
};
