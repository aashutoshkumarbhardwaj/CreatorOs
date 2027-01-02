jest.mock('../../model/sponsorshipBenchmark', () => ({
  updateOne: jest.fn().mockResolvedValue({ acknowledged: true }),
  findOne: jest.fn(),
}));

const Benchmark = require('../../model/sponsorshipBenchmark');
const { calculateCreatorValuation, SEED_BENCHMARKS } = require('../../services/sponsorshipPricingService');

describe('sponsorship pricing service', () => {
  beforeEach(() => {
    Benchmark.findOne.mockReturnValue({
      sort: () => ({ lean: () => Promise.resolve({
        source: 'Verified source', sourceUrl: 'https://example.com/report', license: 'CC BY 4.0',
        publicationDate: null, observedPeriod: '2026-10', version: '2026.10',
        creatorTier: 'Micro', sampleSize: 237, statistic: 'asking_rate_median',
        methodology: 'Published asking rates grouped by audience tier.', limitations: ['Not completed deal prices.'],
        low: 25000, median: 40000, high: 55000,
      }) }),
    });
  });

  it('uses source range and deterministic user-entered cost adjustments without performance multipliers', async () => {
    const result = await calculateCreatorValuation({
      followers: 25000, platform: 'instagram', contentType: 'reel', market: 'IN', currency: 'INR',
      deliverables: 2, productionCost: 5000, usageRightsFee: 3000, exclusivityFee: 0, agencyCommissionPercent: 10,
      avgViews: 90000, engagementRate: 8, minimumAcceptableRate: 30000,
    });
    expect(result.status).toBe('calculated');
    expect(result.mode).toBe('evidence_benchmark');
    expect(result.range).toEqual({ low: 53000, median: 83000, high: 113000 });
    expect(result.agencyCommission).toBe(8300);
    expect(result.estimatedNetEarnings).toBe(69700);
    expect(result.assumptions.performanceAdjusted).toBe(false);
    expect(result.assumptions.minimumAcceptableRate).toBe(30000);
    expect(result.benchmark.sampleSize).toBe(237);
    expect(result.benchmark.observedPeriod).toBe('2026-10');
    expect(result.benchmark.publicationDate).toBeNull();
    expect(result.benchmark.limitations).toContain('Not completed deal prices.');
  });

  it('does not claim a valuation when the market-format-cohort has no benchmark or user rate', async () => {
    Benchmark.findOne.mockReturnValue({ sort: () => ({ lean: () => Promise.resolve(null) }) });
    const result = await calculateCreatorValuation({ estimateMode: 'evidence', followers: 4000, platform: 'instagram', contentType: 'reel' });
    expect(result.status).toBe('benchmark_unavailable');
    expect(result.range).toBeUndefined();
  });

  it('supports an explicitly user-entered scenario without implying market evidence', async () => {
    Benchmark.findOne.mockReturnValue({ sort: () => ({ lean: () => Promise.resolve(null) }) });
    const result = await calculateCreatorValuation({ followers: 12000, platform: 'youtube', contentType: 'youtube_video', currency: 'USD', manualRate: 125.5, deliverables: 2 });
    expect(result.mode).toBe('user_scenario');
    expect(result.range).toEqual({ low: 251, median: 251, high: 251 });
    expect(result.benchmark).toBeNull();
    expect(result.disclaimer).toMatch(/not a market valuation/i);
  });

  it('rejects invalid financial inputs and keeps source coverage narrow', async () => {
    await expect(calculateCreatorValuation({ followers: -1, manualRate: 100 })).rejects.toThrow(/followers/);
    await expect(calculateCreatorValuation({ followers: 10000, agencyCommissionPercent: 101 })).rejects.toThrow(/agencyCommissionPercent/);
    await expect(calculateCreatorValuation({ platform: 'instagram', contentType: 'youtube_video' })).rejects.toThrow(/format is not supported/);
    await expect(calculateCreatorValuation({ currency: 'FAKE', manualRate: 1 })).rejects.toThrow(/currency is not supported/);
    expect(SEED_BENCHMARKS).toHaveLength(4);
    expect(SEED_BENCHMARKS.some((item) => item.min < 10000)).toBe(false);
  });

  describe('multi-platform metric-based heuristic mode', () => {
    it.each([
      ['instagram', 'reel', { followers: 50000, avgViews: 25000, engagementRate: 5.5 }],
      ['facebook', 'facebook_video', { followers: 80000, avgViews: 30000, engagementRate: 2.5, avgShares: 120 }],
      ['threads', 'threads_thread', { followers: 20000, avgViews: 12000, engagementRate: 4.8, avgReplies: 80 }],
      ['x', 'x_thread', { followers: 40000, avgViews: 60000, engagementRate: 3.1, avgBookmarks: 300 }],
      ['reddit', 'reddit_post', { subredditSize: 150000, avgViews: 40000, avgUpvotes: 450, avgComments: 90 }],
    ])('calculates a transparent heuristic range for %s (%s)', async (platform, contentType, metrics) => {
      const result = await calculateCreatorValuation({
        estimateMode: 'platform_heuristic',
        platform,
        contentType,
        currency: 'INR',
        market: 'IN',
        deliverables: 2,
        productionCost: 1000,
        agencyCommissionPercent: 10,
        ...metrics,
      });

      expect(result.status).toBe('calculated');
      expect(result.mode).toBe('platform_heuristic');
      expect(result.benchmark).toBeNull();
      expect(result.assumptions.performanceAdjusted).toBe(true);
      expect(result.range.low).toBeLessThan(result.suggestedQuote);
      expect(result.range.high).toBeGreaterThan(result.suggestedQuote);
      expect(result.platformModel.platform).toBe(platform);
      expect(result.platformModel.engagementTier).not.toBe('Not provided');
      expect(result.disclaimer).toMatch(/not a verified market benchmark/i);
      expect(result.breakdown.some((row) => row.kind === 'heuristic')).toBe(true);
    });

    it('rejects empty metrics in heuristic mode and supports format multipliers', async () => {
      await expect(
        calculateCreatorValuation({
          estimateMode: 'platform_heuristic',
          platform: 'threads',
          contentType: 'threads_post',
          followers: 0,
          avgViews: 0,
        }),
      ).rejects.toThrow(/at least one metric/i);

      const post = await calculateCreatorValuation({
        estimateMode: 'platform_heuristic',
        platform: 'x',
        contentType: 'x_post',
        followers: 25000,
        avgViews: 20000,
        engagementRate: 2.2,
      });
      const thread = await calculateCreatorValuation({
        estimateMode: 'platform_heuristic',
        platform: 'x',
        contentType: 'x_thread',
        followers: 25000,
        avgViews: 20000,
        engagementRate: 2.2,
      });
      expect(thread.suggestedQuote).toBeGreaterThan(post.suggestedQuote);
    });
  });
});


describe('automatic selection without a manual quote', () => {
  const { PLATFORM_HEURISTIC_MODELS } = require('../../services/sponsorshipPricingService');
  test.each(Object.entries(PLATFORM_HEURISTIC_MODELS).flatMap(([platform, model]) =>
    Object.keys(model.formatMultipliers).flatMap(contentType => ['INR', 'USD', 'GBP', 'EUR'].map(currency => [platform, contentType, currency]))
  ))('%s %s %s computes a finite labeled range without a benchmark', async (platform, contentType, currency) => {
    const input = { platform, contentType, currency, followers: 4000, avgViews: 1200, deliverables: 2, productionCost: 100, agencyCommissionPercent: 10 };
    const result = await calculateCreatorValuation(input, { offline: true });
    expect(result.mode).toBe('platform_heuristic');
    expect(result.benchmark).toBeNull();
    expect(result.fallbackReason).toMatch(/No documented benchmark/);
    expect(result.range.low).toBeLessThanOrEqual(result.suggestedQuote);
    expect(result.range.high).toBeGreaterThanOrEqual(result.suggestedQuote);
    expect(Number.isFinite(result.estimatedNetEarnings)).toBe(true);
    expect(result.platformModel.viewsBasis).toBe('user_entered');
  });
  test('audience-only estimates explain assumed reach and lower confidence', async () => {
    const result = await calculateCreatorValuation({ followers: 1000 }, { offline: true });
    expect(result.confidence).toBe('low');
    expect(result.platformModel).toMatchObject({ effectiveViews: 150, viewsBasis: 'assumed_15_percent_of_audience' });
    expect(result.missingInputs).toContain('avgViews');
  });
  test('empty or invalid inputs require metrics instead of inventing audience data', async () => {
    await expect(calculateCreatorValuation({}, { offline: true })).rejects.toThrow(/at least one metric/);
    await expect(calculateCreatorValuation({ followers: 1000, estimateMode: 'ai' })).rejects.toThrow(/estimateMode/);
    await expect(calculateCreatorValuation({ followers: 1000, avgViews: -1 }, { offline: true })).rejects.toThrow(/avgViews/);
  });
  test('offline and connected paths share manual validation, including zero quotes', async () => {
    expect((await calculateCreatorValuation({ manualRate: 0 }, { offline: true })).mode).toBe('user_scenario');
    await expect(calculateCreatorValuation({ manualRate: -1 }, { offline: true })).rejects.toThrow(/manualRate/);
    await expect(calculateCreatorValuation({ manualRate: 1, deliverables: 1.5 }, { offline: true })).rejects.toThrow(/deliverables/);
  });
});
