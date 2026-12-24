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
  linkedin: new Set(["linkedin"]),
  x: new Set(["x_post", "x_thread"]),
  reddit: new Set(["reddit_post"]),
  podcast: new Set(["podcast"]),
  newsletter: new Set(["newsletter"]),
};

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

async function calculateCreatorValuation(input) {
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

  await ensureSeededBenchmarks();
  const benchmark = await SponsorshipBenchmark.findOne({
    status: "active", market, currency, platform, format,
    followerMin: { $lte: followers },
    $or: [{ followerMax: null }, { followerMax: { $gt: followers } }],
  }).sort({ createdAt: -1 }).lean();

  const manualPerDeliverable = input.manualRate === undefined || input.manualRate === ""
    ? null : parseMoney(input.manualRate, "manualRate");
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
      assumptions: { followers, deliverables, productionCost, usageRightsFee, exclusivityFee, agencyCommissionPercent, minimumAcceptableRate },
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
    assumptions: { followers, deliverables, productionCost, usageRightsFee, exclusivityFee, agencyCommissionPercent, minimumAcceptableRate, performanceAdjusted: false },
    methodologyVersion: "creator-valuation.v1",
    disclaimer: isBenchmark
      ? "Evidence-based comparison of published asking rates, not guaranteed income or a prediction of your final deal. The source does not provide view or engagement adjustments."
      : "Scenario calculation based only on amounts you entered; this is not a market valuation or income forecast.",
  };
}

module.exports = { calculateCreatorValuation, ensureSeededBenchmarks, parseMoney, parseInteger, SEED_BENCHMARKS };
