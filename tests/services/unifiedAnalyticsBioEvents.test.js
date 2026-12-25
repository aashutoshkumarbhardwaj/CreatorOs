process.env.USE_MOCK_DB = 'false';
delete process.env.MONGODB_URI;

const mongoose = require('mongoose');
const BioProfile = require('../../model/bioProfile');
const BioAnalyticsEvent = require('../../model/bioAnalyticsEvent');
const { buildUnifiedAnalyticsData } = require('../../utils/analyticsHelper');

describe('unified Smart Bio event analytics', () => {
  const userId = new mongoose.Types.ObjectId();
  let pageId;

  beforeAll(async () => {
    await Promise.all([BioProfile.init(), BioAnalyticsEvent.init()]);
  });

  beforeEach(async () => {
    if (pageId) {
      await BioAnalyticsEvent.deleteMany({ pageId });
      await BioProfile.deleteOne({ _id: pageId, userId });
    }
    const page = await BioProfile.create({ userId, handle: 'analytics-bio-owner', name: 'Analytics Bio', schemaVersion: 2, publishingStatus: 'published' });
    pageId = page._id;
  });

  afterAll(async () => {
    if (pageId) await BioAnalyticsEvent.deleteMany({ pageId });
    await BioProfile.deleteMany({ userId });
  });

  it('aggregates real dated Bio events and represents pre-baseline history as unavailable', async () => {
    const today = new Date();
    const midnight = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()));
    const twoDaysAgo = new Date(midnight.getTime() - 2 * 86400000 + 12 * 3600000);
    // Use an observed timestamp even when the suite runs before 10:00 UTC.
    await BioAnalyticsEvent.create([
      { pageId, type: 'view', visitorId: 'visitor-a', timestamp: twoDaysAgo },
      { pageId, type: 'view', visitorId: 'visitor-b', timestamp: today },
      { pageId, type: 'view', visitorId: 'future', timestamp: new Date(today.getTime() + 86400000) },
      { pageId, type: 'view', visitorId: 'visitor-c', timestamp: today },
      { pageId, type: 'click', visitorId: 'visitor-a', blockId: 'block-12345678', timestamp: today },
    ]);

    const result = await buildUnifiedAnalyticsData(userId, { range: '7' });

    expect(result.sources.smartBioEvents).toMatchObject({ status: 'observed', retentionDays: 180 });
    expect(result.charts.bioViews).toHaveLength(7);
    expect(result.charts.bioClicks).toHaveLength(7);
    expect(result.charts.bioViews.slice(0, 4)).toEqual([null, null, null, null]);
    expect(result.charts.bioViews.slice(-3)).toEqual([1, 0, 2]);
    expect(result.charts.bioClicks.slice(-3)).toEqual([0, 0, 1]);
  });
});

test('the lightweight poll matches full totals without scanning visit histories or other owners', async () => {
  const { getLiveCounts } = require('../../utils/analyticsHelper');
  const Url = require('../../model/url');
  const userId = new mongoose.Types.ObjectId();
  const other = new mongoose.Types.ObjectId();
  try {
    for (const owner of [userId, other]) {
      await Url.create({ userId: owner, shortId: 'live-' + owner, redirectUrl: 'https://example.org', totalClicks: 11 });
    }
    const summary = await buildUnifiedAnalyticsData(userId);
    const counts = await getLiveCounts(userId);
    expect(counts.totalClicks).toBe(11);
    expect(counts).toEqual({
      totalClicks: summary.summaryCards.clicks.value,
      totalViews: summary.summaryCards.views.value,
      totalRevenue: summary.summaryCards.revenue.value,
      totalDownloads: summary.summaryCards.downloads.value,
      activeTriggers: summary.moduleMetrics.dmAutomation.activeTriggers,
    });
  } finally {
    await Url.deleteMany({ userId: { $in: [userId, other] } });
  }
});
