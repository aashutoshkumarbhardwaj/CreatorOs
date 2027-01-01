const mongoose = require('mongoose');
const ResourcePage = require('../model/resourcePage');
const BioProfile = require('../model/bioProfile');
const BioEvent = require('../model/bioAnalyticsEvent');
const Creator = require('../model/creator');
const Snapshot = require('../model/analyticsSnapshot');
const Account = require('../model/dmConnectedAccount');
const Delivery = require('../model/dmDelivery');
const Trigger = require('../model/dmTrigger');
const Comment = require('../model/dmCommentTrigger');
const { Operation } = require('../model/mcp');

const limit = { maxTimeMS: 2500 };
const dayKey = (date) => date.toISOString().slice(0, 10);

async function pages(userId, start) {
  const [result] = await ResourcePage.aggregate([
    { $match: { userId } },
    {
      $project: {
        status: 1,
        viewCount: 1,
        viewTrackingSince: 1,
        days: { $objectToArray: { $ifNull: ['$dailyViews', {}] } },
      },
    },
    {
      $facet: {
        totals: [
          {
            $group: {
              _id: null,
              count: { $sum: 1 },
              published: { $sum: { $cond: [{ $eq: ['$status', 'published'] }, 1, 0] } },
              views: { $sum: '$viewCount' },
              // Legacy lifetime counts cannot be attributed to a calendar date.
              unknownBefore: {
                $max: {
                  $cond: [
                    { $gt: ['$viewCount', { $sum: '$days.v' }] },
                    { $ifNull: ['$viewTrackingSince', new Date()] },
                    null,
                  ],
                },
              },
            },
          },
        ],
        daily: [
          { $unwind: '$days' },
          { $match: { 'days.k': { $gte: dayKey(start) } } },
          { $group: { _id: '$days.k', count: { $sum: '$days.v' } } },
        ],
      },
    },
  ]).option(limit);
  return { ...(result.totals[0] || { count: 0, published: 0, views: 0 }), daily: result.daily };
}

async function bio(userId, start, now) {
  const profile = await BioProfile.findOne({ userId }).select('publishingStatus').lean();
  if (!profile) return { daily: [], leads: 0 };
  const [daily, leads] = await Promise.all([
    BioEvent.aggregate([
      { $match: { pageId: profile._id, timestamp: { $gte: start, $lte: now } } },
      {
        $group: {
          _id: { $dateToString: { date: '$timestamp', format: '%Y-%m-%d', timezone: 'UTC' } },
          views: { $sum: { $cond: [{ $eq: ['$type', 'view'] }, 1, 0] } },
          clicks: { $sum: { $cond: [{ $eq: ['$type', 'click'] }, 1, 0] } },
        },
      },
    ]).option(limit),
    require('../model/bioLead').countDocuments({ pageId: profile._id, consent: true }),
  ]);
  return { daily, leads, status: profile.publishingStatus };
}

async function audience(userId, start, now) {
  const creator = await Creator.findOne({ userId }).select('platform').lean();
  if (!creator) return {};
  const filter = { creatorId: creator._id, platform: creator.platform };
  const snapshots = (dates, order = -1) =>
    Snapshot.findOne({ ...filter, snapshotDate: dates })
      .select('followers snapshotDate engagementAvailable engagementRate')
      .sort({ snapshotDate: order, _id: order })
      .lean();
  const [latest, baseline] = await Promise.all([
    snapshots({ $lte: now }),
    snapshots({ $lt: start }),
  ]);
  if (!latest) return {};
  let prior = null;
  if (latest.snapshotDate >= start) {
    prior = baseline;
    if (!prior) prior = await snapshots({ $gte: start, $lt: latest.snapshotDate }, 1);
  }
  return {
    platform: creator.platform,
    followers: latest.followers,
    asOf: dayKey(latest.snapshotDate),
    change: prior ? latest.followers - prior.followers : null,
    since: prior && dayKey(prior.snapshotDate),
    engagement: latest.engagementAvailable ? latest.engagementRate : null,
  };
}

async function automation(ownerId, start, now) {
  const accounts = await Account.find({ ownerId, provider: 'instagram' })
    .select('status loginMode tokenExpiryKnown tokenExpiresAt permissions webhook.subscribed webhook.subscribedFields')
    .lean();
  if (!accounts.length) return { active: 0, connected: 0, rules: [], sent: 0, unknown: 0, pending: 0 };
  const connected = accounts.filter((a) => a.status === 'connected' && require('./instagramLoginProvider').isTokenCurrent(a, now));
  const ready = connected.filter(
    (a) => a.webhook?.subscribed && require('./instagramLoginProvider').hasPermission(a, 'manage_messages'),
  );
  const comments = ready.filter(
    (a) =>
      require('./instagramLoginProvider').hasPermission(a, 'manage_comments') &&
      a.webhook.subscribedFields?.includes('comments'),
  );
  const ids = (list) => list.map((a) => a._id);
  const rules = (model, match) =>
    model
      .aggregate([
        { $match: match },
        {
          $facet: {
            total: [{ $count: 'count' }],
            preview: [
              { $sort: { updatedAt: -1 } },
              { $limit: 3 },
              { $project: { 'studio.name': 1, keyword: 1, keywords: { $slice: [{ $ifNull: ['$keywords', []] }, 2] } } },
            ],
          },
        },
      ])
      .option(limit);
  const [deliveries, [dm], [comment]] = await Promise.all([
    Delivery.aggregate([
      { $match: { creatorId: { $in: ids(accounts) }, updatedAt: { $gte: start, $lte: now } } },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]).option(limit),
    rules(Trigger, { creatorId: ownerId, accountId: { $in: ids(ready) }, isActive: true }),
    rules(Comment, { ownerId, accountId: { $in: ids(comments) }, status: 'active' }),
  ]);
  const names = (data, type) =>
    data.preview.map((rule) => ({ type, name: rule.studio?.name || rule.keywords.join(', ') || rule.keyword || 'All comments' }));
  const status = Object.fromEntries(deliveries.map((d) => [d._id, d.count]));
  return {
    connected: connected.length,
    reconnect: accounts.some(
      (a) => a.status === 'reconnect_required' || (a.status === 'connected' && !require('./instagramLoginProvider').isTokenCurrent(a, now)),
    ),
    sent: status.sent || 0,
    unknown: status.unknown || 0,
    pending: status.reserved || 0,
    active: (dm.total[0]?.count || 0) + (comment.total[0]?.count || 0),
    rules: [...names(dm, 'DM'), ...names(comment, 'Comment')],
    queue: require('./dmQueueService').queueConfigured,
  };
}

// Limit concurrency and isolate individual service failures from the main page.
async function sections(loaders) {
  const entries = Object.entries(loaders);
  const result = {};
  async function worker() {
    while (entries.length) {
      const [name, load] = entries.shift();
      try {
        result[name] = await load();
      } catch {
        result[name] = null;
        console.warn('Dashboard section unavailable', name);
      }
    }
  }
  await Promise.all(Array.from({ length: 4 }, worker));
  return result;
}

async function overview(id, previousStart, start, now) {
  if (!id || process.env.USE_MOCK_DB === 'true') return {};
  const userId = new mongoose.Types.ObjectId(id);
  const count = (model, filter) => () => model.countDocuments(filter).maxTimeMS(limit.maxTimeMS);
  async function totals(model, field) {
    const [row] = await model
      .aggregate([
        { $match: { userId } },
        { $group: { _id: null, count: { $sum: 1 }, events: { $sum: field } } },
      ])
      .option(limit);
    return row || { count: 0, events: 0 };
  }
  const workspace = {
    tasks: count(require('../model/task'), {
      creatorId: userId,
      isArchived: { $ne: true },
      status: { $in: ['todo', 'in_progress', 'review'] },
    }),
    inbox: count(require('../model/inboxMessage'), { userId, archived: { $ne: true }, read: false }),
    meetings: count(require('../model/meetingBooking'), {
      userId,
      status: 'scheduled',
      startTime: { $gte: now },
    }),
    deals: count(require('../model/crmDeal'), {
      creatorId: userId,
      stage: { $nin: ['closed_won', 'closed_lost'] },
    }),
    content: count(require('../model/contentOs'), { userId, status: 'scheduled' }),
    files: async () => {
      const [vault, legacy] = await Promise.all([
        totals(require('../model/vaultFile'), '$downloads'),
        require('../model/upload').countDocuments({ userId, folder: { $ne: 'smart-bio' } }),
      ]);
      return { count: vault.count + legacy, downloads: vault.events };
    },
    qr: () => totals(require('../model/qrCode'), '$totalScans'),
    notifications: () => require('./smartNotificationService').getUnreadCount(userId),
    ideas: count(require('../model/contentOs'), { userId, status: 'idea' }),
    estimates: count(require('../model/sponsorshipEstimate'), { creatorId: userId }),
    chats: count(require('../model/assistantChat'), { userId }),
    approvals: count(Operation, { owner: userId, status: 'pending', reviewUntil: { $gt: now } }),
  };
  const result = await sections({
    pages: () => pages(userId, previousStart),
    bio: () => bio(userId, previousStart, now),
    audience: () => audience(userId, start, now),
    dm: () => automation(userId, start, now),
    ...workspace,
  });
  return {
    ...result,
    files: result.files?.count ?? null,
    downloads: result.files?.downloads ?? null,
    qr: result.qr?.count ?? null,
    scans: result.qr?.events ?? null,
  };
}
module.exports = { overview };
