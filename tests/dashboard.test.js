process.env.USE_MOCK_DB = "true";
const mongoose = require('mongoose');
const { getDashboardData } = require('../utils/dashboardHelper');
const Url = require('../model/url');

describe('Dashboard Data Isolation', () => {
    beforeEach(async () => {
        await Url.deleteMany({});
    });

    it('should not show User B URLs when fetching dashboard data for User A', async () => {
        const userAId = new mongoose.Types.ObjectId();
        const userBId = new mongoose.Types.ObjectId();

        await Url.create({ shortId: 'user-a-link', redirectUrl: 'https://a.com', userId: userAId });
        await Url.create({ shortId: 'user-b-link', redirectUrl: 'https://b.com', userId: userBId });

        const userADoc = { _id: userAId, createdAt: new Date() };
        const data = await getDashboardData(userADoc);

        const userBLink = data.recentLinks.find(l => l.shortUrl === 'user-b-link');
        expect(userBLink).toBeUndefined();

        const userALink = data.recentLinks.find(l => l.shortUrl === 'user-a-link');
        expect(userALink).toBeDefined();
        expect(userALink.originalUrl).toBe('https://a.com');
    });

    it('uses persisted metrics and retained visit events without inventing demo values', async () => {
        const ownerId = new mongoose.Types.ObjectId();
        const otherId = new mongoose.Types.ObjectId();
        const recent = new Date();
        const stale = new Date(Date.now() - 45 * 24 * 60 * 60 * 1000);
        await Url.create({
            shortId: 'owned',
            redirectUrl: 'https://creator.example/resource',
            userId: ownerId,
            totalClicks: 4,
            visitHistory: [
                { timestamp: recent, source: 'qr' },
                { timestamp: recent, source: 'direct' },
                { timestamp: stale, source: 'direct' },
            ],
        });
        await Url.create({
            shortId: 'other',
            redirectUrl: 'https://other.example/',
            userId: otherId,
            totalClicks: 900,
            visitHistory: [{ timestamp: recent, source: 'direct' }],
        });
        await Url.create({
            shortId: 'archived',
            redirectUrl: 'https://creator.example/old',
            userId: ownerId,
            totalClicks: 50,
            archived: true,
        });

        const data = await getDashboardData({ _id: ownerId, createdAt: recent });
        expect(data.stats).toMatchObject({ totalLinks: 1, totalClicks: 4, topPerforming: 4 });
        expect(data.recentLinks.map((link) => link.shortUrl)).toEqual(['owned']);
        expect(data.charts.clicksOverview.hasData).toBe(true);
        expect(data.charts.clicksOverview.data.reduce((sum, count) => sum + count, 0)).toBe(2);
        expect(data.charts.topReferrers.data).toEqual([50, 50, 0]);
    });

    it('returns truthful empty states for a new account', async () => {
        const data = await getDashboardData({ _id: new mongoose.Types.ObjectId() });
        expect(data.stats).toMatchObject({ totalLinks: 0, totalClicks: 0, topPerforming: 0, joinedOn: 'Unavailable' });
        expect(data.recentLinks).toEqual([]);
        expect(data.charts.clicksOverview.hasData).toBe(false);
        expect(data.charts.topReferrers.hasData).toBe(false);
    });
});
