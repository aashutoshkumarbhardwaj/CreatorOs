// Only called by the isolated MongoMemoryServer browser fixture.
module.exports = async function seedDashboard(password) {
  const user = await require('../../model/user').create({
    name: 'Asha Rao',
    email: 'dashboard@bio.test',
    password,
    isVerified: true,
  });
  const userId = user._id;
  const ago = (n) => new Date(Date.now() - n * 86400000);
  const visits = [];
  const trend = [
    17, 18, 22, 19, 13, 10, 12, 15, 14, 10, 9, 8, 11, 13, 16, 11, 8, 6, 9, 9, 7, 5, 6, 8, 12, 10, 7, 6, 5, 3,
  ];
  const dailyViews = {};
  const profile = await require('../../services/smartBioService').create(user.id, 'ashastudio');
  const events = [];
  for (let i = 0; i < 60; i++) {
    const timestamp = ago(i);
    const n = trend[i] ?? 8;
    dailyViews[timestamp.toISOString().slice(0, 10)] = i < 30 ? 12 + trend[(i + 8) % 30] : 16;
    for (let j = 0; j < n; j++) {
      visits.push({ timestamp, source: j % 4 ? 'direct' : 'qr' });
    }
    for (let j = 0; j < trend[(i + 16) % 30] + 6; j++) {
      events.push({
        pageId: profile._id,
        timestamp,
        visitorId: 'fixture' + j,
        type: j < (i % 5) + 2 ? 'click' : 'view',
      });
    }
  }
  await require('../../model/url').create({
    userId,
    shortId: 'studio-kit',
    title: 'Studio kit',
    redirectUrl: 'https://example.test/studio',
    visitHistory: visits,
    totalClicks: visits.length,
  });
  await require('../../model/resourcePage').create({
    userId,
    slug: 'studio-guide',
    title: 'Studio guide',
    dailyViews,
    viewCount: Object.values(dailyViews).reduce((total, n) => total + n, 0),
  });
  await require('../../model/bioAnalyticsEvent').insertMany(events);
  await require('../../model/task').create([
    { creatorId: userId, title: 'Edit studio tour' },
    { creatorId: userId, title: 'Publish guide', status: 'completed' },
    { creatorId: userId, title: 'Check equipment', isArchived: true },
  ]);
  await require('../../model/inboxMessage').create({ userId, channel: 'Email', sender: 'Studio' });
  await require('../../model/contentOs').create({ userId, title: 'Recording setup', status: 'idea' });
  const creator = await require('../../model/creator').create({
    userId,
    username: 'ashastudio',
    platform: 'instagram',
  });
  for (const [days, followers] of [
    [31, 11800],
    [0, 12450],
  ]) {
    await require('../../model/analyticsSnapshot').create({
      creatorId: creator._id,
      platform: 'instagram',
      followers,
      snapshotDate: ago(days),
    });
  }
  const account = await require('../../model/dmConnectedAccount').create({
    ownerId: userId,
    providerUserId: 'fixture',
    appScopedUserId: 'fixture',
    username: 'ashastudio',
    accountType: 'Business',
    permissions: ['instagram_business_basic', 'instagram_business_manage_messages', 'instagram_business_manage_comments'],
    webhook: { subscribed: true, subscribedFields: ['messages', 'comments'] },
    accessTokenCiphertext: 'fixture',
    tokenIssuedAt: ago(1),
    tokenExpiresAt: ago(-1),
  });
  await require('../../model/dmTrigger').create({
    creatorId: userId,
    accountId: account.id,
    keyword: 'guide',
    responseText: 'Guide',
    responseUrl: 'https://example.test/guide',
  });
  await require('../../model/dmCommentTrigger').create({
    ownerId: userId,
    accountId: account.id,
    mediaId: 'fixture',
    keywords: ['studio'],
    responseText: 'Studio',
    status: 'active',
  });
  await require('../../model/dmDelivery').insertMany(
    Array.from({ length: 18 }, (_, i) => ({ creatorId: account.id, eventId: 'fixture' + i, status: 'sent' })),
  );
};
