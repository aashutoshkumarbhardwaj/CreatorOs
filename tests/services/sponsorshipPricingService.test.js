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
    const result = await calculateCreatorValuation({ followers: 4000, platform: 'instagram', contentType: 'reel' });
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
});
