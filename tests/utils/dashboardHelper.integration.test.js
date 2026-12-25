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

  test('hides growth if the retained link history cuts into the reporting window', async () => {
    const userId = new mongoose.Types.ObjectId();
    try {
      await Url.create({
        shortId: 'limited-' + userId,
        userId,
        redirectUrl: 'https://example.test',
        totalClicks: 1200,
        visitHistory: [{ timestamp: new Date(), source: 'direct' }],
      });
      const result = await getDashboardData({ _id: userId }, '7');
      expect(result.metrics.links).toMatchObject({ total: 1, incomplete: true, growth: null });
      expect(result.stats.totalClicks).toBe(1200);
    } finally {
      await Url.deleteMany({ userId });
    }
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

describe('Creator overview', () => {
  const Page = require('../../model/resourcePage');
  const Profile = require('../../model/bioProfile');
  const Event = require('../../model/bioAnalyticsEvent');
  const Account = require('../../model/dmConnectedAccount');
  const Delivery = require('../../model/dmDelivery');
  const Trigger = require('../../model/dmTrigger');
  const Creator = require('../../model/creator');
  const Snapshot = require('../../model/analyticsSnapshot');
  const Inbox = require('../../model/inboxMessage');
  const owner = new mongoose.Types.ObjectId();
  const other = new mongoose.Types.ObjectId();
  const now = new Date();
  const ago = (n) => new Date(now.getTime() - n * 86400000);
  const day = (n) => ago(n).toISOString().slice(0, 10);
  const read = () => getDashboardData({ _id: owner }, '7');
  const accounts = [];
  const profiles = [];
  const creators = [];

  beforeAll(async () => {
    for (const id of [owner, other]) {
      const profile = await Profile.create({ userId: id, name: 'Creator', handle: 'user' + id });
      profiles.push(profile._id);
      for (const [type, n] of [
        ['view', 1],
        ['view', 2],
        ['view', 7],
        ['click', 13],
        ['click', 14],
      ]) {
        await Event.create({ pageId: profile.id, visitorId: 'visitor', type, timestamp: ago(n) });
      }
      const account = await Account.create({
        ownerId: id,
        username: 'test',
        providerUserId: String(id),
        appScopedUserId: String(id),
        accountType: 'Business',
        accessTokenCiphertext: 'fixture',
        tokenIssuedAt: ago(1),
        tokenExpiresAt: ago(-1),
        webhook: { subscribed: true },
        permissions: ['instagram_business_manage_messages'],
      });
      accounts.push(account._id);
      await Trigger.create({
        creatorId: id,
        accountId: account.id,
        keyword: 'offer',
        responseText: 'ok',
        responseUrl: 'https://example.test/',
      });
      for (const status of ['reserved', 'sent', 'unknown']) {
        await Delivery.create({ creatorId: account.id, eventId: status, status });
      }
      const creator = await Creator.create({ userId: id, platform: 'instagram', username: 'owner' });
      creators.push(creator._id);
      for (const [n, followers] of [
        [10, 100],
        [1, 96],
      ]) {
        await Snapshot.create({
          creatorId: creator.id,
          platform: 'instagram',
          snapshotDate: ago(n),
          followers,
        });
      }
      await Inbox.create({ userId: id, channel: 'Email', sender: 'Fixture' });
      await Page.create({
        userId: id,
        slug: 'page' + id,
        status: 'published',
        viewCount: 9,
        dailyViews: { [day(0)]: 6, [day(7)]: 3 },
      });
    }
  });

  afterAll(async () => {
    const userId = { $in: [owner, other] };
    await Promise.all([
      Page.deleteMany({ userId }),
      Inbox.deleteMany({ userId }),
      Profile.deleteMany({ userId }),
      Event.deleteMany({ pageId: { $in: profiles } }),
      Trigger.deleteMany({ creatorId: userId }),
      Account.deleteMany({ ownerId: userId }),
      Delivery.deleteMany({ creatorId: { $in: accounts } }),
      Snapshot.deleteMany({ creatorId: { $in: creators } }),
      ...[owner, other].map((id) => Creator.deleteOne({ userId: id })),
    ]);
  });

  test('compares adjacent UTC windows without mixing accounts, message states or follower gains', async () => {
    const { metrics, services, days } = await read();
    expect(days).toBe(7);
    expect(metrics.pages).toMatchObject({ total: 6, previous: 3, growth: 100 });
    expect(metrics.views).toMatchObject({ total: 2, previous: 1, growth: 100 });
    expect(metrics.clicks).toMatchObject({ total: 0, previous: 1, growth: -100 });
    expect(services.inbox).toBe(1);
    expect(services.dm).toMatchObject({
      sent: 1,
      active: 1,
      unknown: 1,
      pending: 1,
      rules: [{ name: 'offer', type: 'DM' }],
    });
    expect(services.audience).toMatchObject({ followers: 96, change: -4 });
    expect(Object.values(services)).not.toContain(null);
    expect((await getDashboardData(null)).services).toEqual({});
    expect((await getDashboardData({ _id: other }, '90')).days).toBe(30);
  });

  test('expired connections stop showing active workflows while preserving recorded sends', async () => {
    await Account.updateOne({ ownerId: owner }, { $set: { tokenExpiresAt: ago(1) } });
    expect((await read()).services.dm).toMatchObject({ sent: 1, active: 0, reconnect: true, rules: [] });
  });

  test('concurrent views keep lifetime counts, prune expired buckets and suppress legacy growth', async () => {
    const page = await Page.create({
      userId: owner,
      slug: 'legacy' + owner,
      status: 'published',
      viewCount: 100,
      dailyViews: { [day(61)]: 12 },
    });
    await Promise.all(Array.from({ length: 8 }, () => Page.recordView(page._id, now)));
    const stored = await Page.findById(page.id).select('+dailyViews').lean();
    expect(stored.viewCount).toBe(108);
    expect(stored.dailyViews).toEqual({ [day(0)]: 8 });
    expect(stored.updatedAt).toEqual(page.updatedAt);
    expect((await read()).metrics.pages).toMatchObject({
      total: 14,
      previous: 3,
      growth: null,
      incomplete: true,
    });
  });

  test('a failed data source leaves other sections available', async () => {
    const spy = jest.spyOn(Inbox, 'countDocuments').mockImplementationOnce(() => {
      throw Error('Unavailable');
    });
    try {
      const { services } = await read();
      expect(services.inbox).toBeNull();
      expect(services.audience.followers).toBe(96);
    } finally {
      spy.mockRestore();
    }
  });
});

test('public link projections retain cursor ids and omit histories and private fields', async () => {
  const userId = new mongoose.Types.ObjectId();
  try {
    await Url.create({ userId, shortId: 'projection-' + userId, redirectUrl: 'https://example.org',
      title: 'Preview', password: 'fixture', totalClicks: 1, visitHistory: [{ timestamp: new Date() }] });
    const [link] = await Url.listForUser(userId, { publicFieldsOnly: true });
    expect(link).toMatchObject({ title: 'Preview', _id: expect.anything() });
    expect(Object.keys(link).every(k => ['_id','title','shortId','archived','expiresAt'].includes(k))).toBe(true);
    const stats = await Url.getStatsForUser(String(userId));
    expect(stats).toMatchObject({ totalLinks: 1, totalClicks: 1 });
  } finally {
    await Url.deleteMany({ userId });
  }
});

test('activity filters before expansion without losing UTC boundaries or confusing retained history with a partial period', async () => {
  const userId = new mongoose.Types.ObjectId();
  const start = new Date('2026-04-01T00:00:00.000Z');
  const link = { userId, redirectUrl: 'https://example.org' };
  try {
    await Url.create({ ...link, shortId: 'boundary-' + userId, totalClicks: 1200, visitHistory: [
      { timestamp: new Date(start.getTime() - 1), source: 'direct' },
      { timestamp: start, source: 'qr' },
      { timestamp: new Date(start.getTime() + 86400000), source: 'direct' },
    ] });
    await Url.create({ ...link, shortId: 'archived-' + userId, archived: true, visitHistory: [{ timestamp: start }] });
    const records = await Url.getVisitActivityForUser(userId, start);
    expect(records.sort((a, b) => a.day.localeCompare(b.day))).toEqual([
      { day: '2026-04-01', source: 'qr', count: 1, partial: false },
      { day: '2026-04-02', source: 'direct', count: 1, partial: false },
    ]);
  } finally {
    await Url.deleteMany({ userId });
  }
});
