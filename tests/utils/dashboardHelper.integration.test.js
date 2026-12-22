process.env.USE_MOCK_DB = 'false';
const mongoose = require('mongoose');
const Url = require('../../model/url');
const { getDashboardData } = require('../../utils/dashboardHelper');

describe('dashboard helper MongoDB integration', () => {
  const ownerId = new mongoose.Types.ObjectId();
  const otherOwnerId = new mongoose.Types.ObjectId();

  afterAll(async () => {
    await Url.deleteMany({ userId: { $in: [ownerId, otherOwnerId] } });
  });

  test('aggregates persisted owner metrics and retained visit events without loading all links', async () => {
    const recent = new Date();
    const stale = new Date(Date.now() - 45 * 24 * 60 * 60 * 1000);
    await Url.create({
      shortId: `dashboard-${ownerId.toString()}`,
      redirectUrl: 'https://creator.example/resource',
      userId: ownerId,
      totalClicks: 3,
      visitHistory: [
        { timestamp: recent, source: 'qr' },
        { timestamp: recent, source: 'direct' },
        { timestamp: stale, source: 'direct' },
      ],
    });
    await Url.create({
      shortId: `dashboard-other-${otherOwnerId.toString()}`,
      redirectUrl: 'https://other.example/',
      userId: otherOwnerId,
      totalClicks: 800,
      visitHistory: [{ timestamp: recent, source: 'direct' }],
    });

    const result = await getDashboardData({ _id: ownerId, createdAt: recent });
    expect(result.stats).toMatchObject({ totalLinks: 1, totalClicks: 3, topPerforming: 3 });
    expect(result.recentLinks).toHaveLength(1);
    expect(result.recentLinks[0].shortUrl).toBe(`dashboard-${ownerId.toString()}`);
    expect(result.charts.clicksOverview.data.reduce((sum, value) => sum + value, 0)).toBe(2);
    expect(result.charts.topReferrers.data).toEqual([50, 50, 0]);
  });
});
