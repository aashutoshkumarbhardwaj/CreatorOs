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
    const todayMorning = new Date(midnight.getTime() + 10 * 3600000);
    await BioAnalyticsEvent.create([
      { pageId, type: 'view', visitorId: 'visitor-a', timestamp: twoDaysAgo },
      { pageId, type: 'view', visitorId: 'visitor-b', timestamp: todayMorning },
      { pageId, type: 'view', visitorId: 'visitor-c', timestamp: todayMorning },
      { pageId, type: 'click', visitorId: 'visitor-a', blockId: 'block-12345678', timestamp: todayMorning },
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
