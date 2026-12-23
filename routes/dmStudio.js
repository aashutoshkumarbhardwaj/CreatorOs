const router = require('express').Router();
const { rateLimit } = require('express-rate-limit');
const { preventContributorWrites } = require('../middleware/auth');
const { aiGenerationLimiter } = require('../middleware/rateLimiters');
const Account = require('../model/dmConnectedAccount');
const { Link, Outcome, Review } = require('../model/dmConversation');
const { decryptToken } = require('../utils/dmTokenCrypto');
const Delivery = require('../model/dmDelivery');
const Comment = require('../model/dmCommentTrigger');
const Direct = require('../model/dmTrigger');
const provider = require('../services/instagramLoginProvider');
const queue = require('../services/dmQueueService');
const { getDecryptedAccount } = require('../services/instagramAccountService');
const { products, draft, blocked, owns, requireValid } = require('../services/dmStudio');

function validId(id) {
  requireValid(typeof id === 'string' && /^[a-f0-9]{24}$/i.test(id), 'Invalid identifier.');
  return id;
}

function serialize(rule, comment) {
  return {
    id: rule._id,
    accountId: rule.accountId,
    comment,
    version: +rule.updatedAt,
    created: +rule.createdAt,
    status: comment ? rule.status : rule.isActive ? 'active' : rule.activatedAt ? 'paused' : 'draft',
    keywords: rule.keywords.length ? rule.keywords : [rule.keyword].filter(Boolean),
    matchType: rule.matchType,
    responseText: rule.responseText || rule.responseUrl,
    mediaId: rule.studio?.storyId || rule.studio?.sharedId || rule.mediaId,
    boundMediaId: rule.boundMediaId,
    legacy: !rule.studio,
    name: rule.responseText || rule.keyword,
    kind: comment ? 'post' : 'dm',
    scope: comment ? 'one' : 'any',
    link: rule.resourceUrl,
    ...rule.studio,
  };
}

router.use(rateLimit({ windowMs: 60000, limit: 90, keyGenerator: (req) => String(req.user.id) }));
router.use((req, res, next) => {
  res.set('Cache-Control', 'private, no-store');
  if (req.method === 'GET') return next();
  return preventContributorWrites(req, res, next);
});

router.get('/', async (req, res) => {
  const ownerId = new (require('mongoose').Types.ObjectId)(req.user.id);
  // Seven UTC buckets in the existing aggregates, without loading delivery histories.
  const start = new Date();
  start.setUTCHours(0, 0, 0, 0);
  const days = Array.from({ length: 7 }, (_, i) =>
    new Date(+start + (i - 6) * 86400000).toISOString().slice(0, 10),
  );
  const daily = (key, field, ok = true) =>
    Object.fromEntries(
      days.map((day, i) => [
        key + i,
        {
          $sum: {
            $cond: [
              {
                $and: [
                  ok,
                  { $gte: [field, new Date(day)] },
                  { $lt: [field, new Date(+new Date(day) + 86400000)] },
                ],
              },
              1,
              0,
            ],
          },
        },
      ]),
    );
  const [accounts, direct, comments, health, outcomes, clicks] = await Promise.all([
    Account.find({ ownerId, provider: 'instagram' })
      .select(
        'username status tokenExpiresAt permissions webhook profileTools preferredAt triage signupForms',
      )
      .sort({ preferredAt: -1, createdAt: 1 })
      .lean(),
    Direct.find({ creatorId: ownerId }).lean(),
    Comment.find({ ownerId }).lean(),
    queue.getWorkerHealth(),
    Outcome.aggregate([
      { $match: { ownerId } },
      {
        $group: {
          _id: '$workflowId',
          ...daily('emails', '$consentAt'),
          ...daily('followers', '$followedAt'),
          emails: { $sum: { $cond: ['$consentAt', 1, 0] } },
          followers: { $sum: { $cond: ['$followedAt', 1, 0] } },
        },
      },
    ]),
    Link.aggregate([
      { $match: { ownerId } },
      { $group: { _id: '$workflowId', clicks: { $sum: '$clicks' } } },
    ]),
  ]);
  const counts = await Delivery.aggregate([
    { $match: { creatorId: { $in: accounts.map((a) => a._id) } } },
    {
      $group: {
        _id: '$workflowId',
        ...daily('sent', '$createdAt', { $eq: ['$status', 'sent'] }),
        runs: {
          $sum: { $cond: [{ $and: [{ $eq: ['$stage', 'initial'] }, { $eq: ['$status', 'sent'] }] }, 1, 0] },
        },
        sent: { $sum: { $cond: [{ $eq: ['$status', 'sent'] }, 1, 0] } },
        unknown: { $sum: { $cond: [{ $eq: ['$status', 'unknown'] }, 1, 0] } },
        publicSent: { $sum: { $cond: [{ $eq: ['$publicReplyStatus', 'sent'] }, 1, 0] } },
        publicIssues: { $sum: { $cond: [{ $in: ['$publicReplyStatus', ['failed', 'unknown']] }, 1, 0] } },
      },
    },
  ]);
  const stats = Object.fromEntries(counts.map((row) => [String(row._id), row]));
  for (const row of [...outcomes, ...clicks]) stats[row._id] = { ...stats[row._id], ...row };
  const series = {};
  for (const key of ['sent', 'emails', 'followers']) {
    series[key] = days.map((day, i) =>
      Object.values(stats).reduce((n, row) => {
        const value = row[key + i] || 0;
        delete row[key + i];
        return n + value;
      }, 0),
    );
  }
  const rules = [...direct.map((r) => serialize(r, false)), ...comments.map((r) => serialize(r, true))];
  for (const rule of rules) rule.stats = stats[rule.id];
  const totals = {};
  for (const key of [
    'sent',
    'unknown',
    'publicSent',
    'publicIssues',
    'emails',
    'followers',
    'clicks',
    'runs',
  ])
    totals[key] = Object.values(stats).reduce((n, row) => n + (row[key] || 0), 0);
  res.json({
    rules,
    totals,
    series,
    days,
    worker: health.status,
    intentReady: require('../services/dmStudio').intentReady(),
    publicOrigin: require('../services/dmConversation').origin(),
    vaultUpload: process.env.NODE_ENV !== 'production',
    accounts: accounts.map((a) => ({
      id: a._id,
      username: a.username,
      preferred:
        !!a.preferredAt &&
        accounts.find((x) => x.preferredAt && x.status === 'connected' && x.tokenExpiresAt > new Date()) ===
          a,
      profile: {
        menu: a.profileTools?.menu || [],
        questions: (a.profileTools?.questions || []).map(({ title, rule, version }) => ({
          title,
          rule,
          version,
        })),
        revision: a.profileTools?.revision || 0,
      },
      triage: a.triage,
      signupForms: a.signupForms || {},
      profileReady:
        process.env.INSTAGRAM_PROFILE_VERIFIED === 'true' &&
        a.webhook?.subscribedFields?.includes('messaging_postbacks') &&
        !blocked(a, 'dm'),
      status: a.status === 'connected' && a.tokenExpiresAt <= new Date() ? 'reconnect_required' : a.status,
      subscribed: a.webhook?.subscribed ? a.webhook.subscribedFields : [],
      expiresAt: a.tokenExpiresAt,
      problems: Object.fromEntries(
        ['post', 'reel', 'live', 'dm', 'story', 'share', 'mention', 'feed'].map((kind) => [
          kind,
          blocked(a, kind),
        ]),
      ),
    })),
  });
});

async function connection(accountId, ownerId) {
  const result = await getDecryptedAccount(validId(accountId), ownerId);
  requireValid(
    result && result.account.tokenExpiresAt > new Date(),
    'Reconnect your Instagram account.',
    409,
  );
  return result;
}

router.post('/accounts/:id/default', async (req, res) => {
  current(
    await Account.findOneAndUpdate(
      {
        _id: validId(req.params.id),
        ownerId: req.user.id,
        status: 'connected',
        tokenExpiresAt: { $gt: new Date() },
      },
      { $set: { preferredAt: new Date() } },
      { timestamps: false },
    ),
  );
  res.json({ success: true });
});

router.put('/accounts/:id/profile', async (req, res) => {
  const { section, items, revision, approve } = req.body;
  const menu = section === 'menu';
  requireValid(menu || section === 'questions', 'Choose a DM menu or ice breakers.');
  requireValid(
    approve === true && Number.isSafeInteger(revision),
    'Review and approve this version first.',
    409,
  );
  requireValid(Array.isArray(items) && items.length <= (menu ? 3 : 4), 'Too many profile actions.');
  const { account, accessToken } = await connection(req.params.id, req.user.id);
  requireValid(
    process.env.INSTAGRAM_PROFILE_VERIFIED === 'true' &&
      !blocked(account, 'dm') &&
      account.webhook.subscribedFields.includes('messaging_postbacks'),
    'Verify Instagram profile API access and postback subscriptions.',
    409,
  );
  const rows = [];
  for (const item of items) {
    const title = typeof item?.title === 'string' && item.title.trim();
    requireValid(title && title.length <= (menu ? 30 : 80), 'Each entry needs a short title.');
    if (menu) {
      const url = require('../services/dmStudio').link(item.url);
      requireValid(url, 'Add a public HTTPS URL.');
      rows.push({ title, url });
    } else {
      requireValid(Number.isSafeInteger(item.version), 'Review this automation again.', 409);
      current(
        await Direct.exists({
          _id: validId(item.rule),
          creatorId: req.user.id,
          accountId: account.id,
          isActive: true,
          'studio.kind': 'dm',
          updatedAt: new Date(item.version),
        }),
      );
      rows.push({
        title,
        rule: item.rule,
        version: item.version,
        key: 'creatoros:' + require('node:crypto').randomBytes(16).toString('hex'),
      });
    }
  }
  const actions = rows.map((row) =>
    menu ? { type: 'web_url', title: row.title, url: row.url } : { question: row.title, payload: row.key },
  );
  const where = { _id: account.id, ownerId: req.user.id, status: 'connected' };
  const until = new Date(Date.now() + 30000);
  current(
    await Account.findOneAndUpdate(
      {
        ...where,
        'profileTools.revision': revision || { $in: [0, null] },
        $or: [{ 'profileTools.pendingUntil': null }, { 'profileTools.pendingUntil': { $lt: new Date() } }],
      },
      { $set: { 'profileTools.pendingUntil': until } },
      { timestamps: false },
    ),
  );
  try {
    const result = await provider.setProfile(
      account.providerUserId,
      menu ? 'persistent_menu' : 'ice_breakers',
      actions,
      accessToken,
    );
    requireValid(
      result?.result === 'success' || result?.success === true,
      'Instagram did not confirm the change. Verify the profile before retrying.',
      503,
    );
    current(
      await Account.findOneAndUpdate(
        { ...where, 'profileTools.pendingUntil': until },
        { $set: { ['profileTools.' + section]: rows }, $inc: { 'profileTools.revision': 1 } },
        { timestamps: false },
      ),
    );
    res.json({ success: true });
  } finally {
    await Account.updateOne(
      { ...where, 'profileTools.pendingUntil': until },
      { $unset: { 'profileTools.pendingUntil': 1 } },
      { timestamps: false },
    );
  }
});

router.put('/accounts/:id/forms', async (req, res) => {
  const forms = {};
  for (const key of ['Kit', 'Mailchimp', 'Klaviyo']) {
    requireValid(typeof req.body[key] === 'string', 'Check the three signup form fields.');
    forms[key] = require('../services/dmStudio').link(req.body[key]);
  }
  current(
    await Account.findOneAndUpdate(
      { _id: validId(req.params.id), ownerId: req.user.id, status: 'connected' },
      { $set: { signupForms: forms } },
      { timestamps: false },
    ),
  );
  res.json({ success: true });
});

router.put('/accounts/:id/triage', async (req, res) => {
  const { leads, brands, comments, terms = [], except = [] } = req.body;
  requireValid(
    req.body.approve === true && [leads, brands, comments].every((v) => typeof v === 'boolean'),
    'Review your settings first.',
  );
  requireValid(
    Array.isArray(terms) &&
      terms.length <= 20 &&
      terms.every((t) => typeof t === 'string' && t.trim() && t.length <= 80),
    'Choose up to 20 terms.',
  );
  requireValid(
    Array.isArray(except) &&
      except.length <= 20 &&
      except.every((t) => typeof t === 'string' && /^\d{1,40}$/.test(t)),
    'Enter up to 20 post IDs.',
  );
  const triage = {
    leads,
    brands,
    comments,
    terms: terms.map((t) => t.trim().toLowerCase()),
    except,
    since: new Date(),
  };
  current(
    await Account.findOneAndUpdate(
      { _id: validId(req.params.id), ownerId: req.user.id, status: 'connected' },
      { $set: { triage } },
      { timestamps: false },
    ),
  );
  res.json({ success: true });
});

router.get('/accounts/:id/reviews', preventContributorWrites, async (req, res) => {
  const filter = { accountId: validId(req.params.id), ownerId: req.user.id, expiresAt: { $gt: new Date() } };
  if (req.query.after) filter._id = { $lt: validId(req.query.after) };
  if (['brands', 'comments', 'leads'].includes(req.query.family)) filter.family = req.query.family;
  const rows = await Review.find(filter).select('+ciphertext').sort({ _id: -1 }).limit(31);
  res.json({
    items: rows.slice(0, 30).map((row) => ({
      id: row.id,
      category: row.category,
      received: row.received,
      hidden: row.hidden,
      mediaId: row.mediaId,
      ...JSON.parse(decryptToken(row.ciphertext)),
    })),
    after: rows.length > 30 ? rows[29].id : null,
  });
});

router.delete('/reviews/:id', async (req, res) => {
  current(await Review.findOneAndDelete({ _id: validId(req.params.id), ownerId: req.user.id }));
  res.json({ success: true });
});

router.post('/reviews/:id/visibility', async (req, res) => {
  const { hidden, approve } = req.body;
  requireValid(approve === true && typeof hidden === 'boolean', 'Approve the visibility change.', 409);
  const row = current(
    await Review.findOne({
      _id: validId(req.params.id),
      ownerId: req.user.id,
      family: 'comments',
      hidden: !hidden,
      expiresAt: { $gt: new Date() },
    }),
  );
  const { account, accessToken } = await connection(String(row.accountId), req.user.id);
  requireValid(
    process.env.INSTAGRAM_MODERATION_VERIFIED === 'true' && !blocked(account, 'post'),
    'Verify Instagram moderation access first.',
    409,
  );
  const details = await provider.getCommentDetails(row.commentId, accessToken);
  requireValid(
    String(details.media?.id) === row.mediaId &&
      owns(account, await provider.getMediaProductType(row.mediaId, accessToken)),
    'Cannot verify this comment.',
    409,
  );
  const result = await provider.hideComment(row.commentId, hidden, accessToken);
  requireValid(result.success === true, 'Visibility change not confirmed.', 503);
  row.hidden = hidden;
  await row.save();
  res.json({ success: true });
});

router.get('/audience', preventContributorWrites, async (req, res) => {
  const where = { ownerId: req.user.id, consentAt: { $exists: true } };
  if (req.query.rule) where.workflowId = validId(req.query.rule);
  if (req.query.after) where._id = { $lt: validId(req.query.after) };
  const rows = await Outcome.find(where).select('+emailCiphertext').sort({ _id: -1 }).limit(101);
  res.json({
    items: rows.slice(0, 100).map((row) => ({
      id: row.id,
      email: JSON.parse(decryptToken(row.emailCiphertext)).email,
      name: row.name,
      accountId: row.accountId,
      consentAt: row.consentAt,
    })),
    after: rows.length > 100 ? rows[99].id : null,
  });
});

router.delete('/audience/:id', async (req, res) => {
  current(
    await Outcome.findOneAndDelete({
      ownerId: req.user.id,
      _id: validId(req.params.id),
      consentAt: { $exists: true },
    }),
  );
  res.json({ success: true });
});

router.get('/resources', async (req, res) => {
  const userId = req.user.id;
  const [pages, files] = await Promise.all([
    require('../model/resourcePage')
      .find({ userId, status: 'published' })
      .select('slug title')
      .sort({ updatedAt: -1 })
      .limit(100)
      .lean(),
    require('../model/vaultFile')
      .find({ userId, visibility: 'public', shareToken: { $exists: true } })
      .select('shareToken originalName mimetype')
      .sort({ createdAt: -1 })
      .limit(100)
      .lean(),
  ]);
  res.json({
    items: [
      ...pages.map((p) => ({
        name: p.title,
        path: '/resources/' + encodeURIComponent(p.slug),
        type: 'page',
      })),
      ...files.map((f) => ({
        name: f.originalName,
        path: '/resources/files/' + encodeURIComponent(f.shareToken),
        type: f.mimetype,
      })),
    ],
  });
});

router.get('/media', async (req, res) => {
  const { accountId, after = '' } = req.query;
  requireValid(typeof after === 'string' && after.length <= 2048, 'Invalid media cursor.');
  const { account, accessToken } = await connection(accountId, req.user.id);
  const stories = req.query.kind === 'story';
  const page = await provider.getMediaPage(
    account.providerUserId,
    accessToken,
    after,
    ...(stories ? [true] : []),
  );
  const items = page.items
    .filter((item) => stories || ['FEED', 'REELS'].includes(item.media_product_type))
    .map((item) => {
      const preview = item.thumbnail_url || (item.media_type !== 'VIDEO' && item.media_url);
      return {
        id: item.id,
        caption: String(item.caption || '').slice(0, 150),
        type: stories ? 'STORY' : item.media_product_type,
        date: item.timestamp,
        preview: /^https:\/\/[\w.-]+\.(cdninstagram\.com|fbcdn\.net)\//i.test(preview) ? preview : '',
      };
    });
  res.json({ items, after: page.after });
});

router.post('/assist', aiGenerationLimiter, async (req, res) => {
  const { text, kind } = req.body;
  requireValid(
    ['post', 'reel', 'dm', 'live', 'story', 'share', 'mention', 'feed'].includes(kind) &&
      typeof text === 'string' &&
      text.trim() &&
      text.length <= 800,
    'Describe your rule in up to 800 characters.',
  );
  const result = await require('../services/aiAssistantService').generateConversationalResponse({
    prompt:
      'Draft a concise Instagram reply for a ' +
      kind +
      ' trigger. Return only the reply in content and short trigger words in keywords. Never invent URLs or promotions. Brief: ' +
      JSON.stringify(text),
    tone: 'friendly',
    length: 'short',
    platform: 'instagram',
    actorId: req.user.id,
  });
  requireValid(result.content?.trim(), 'No suggestion available.', 503);
  res.json({
    suggestion: result.content.trim(),
    keywords: (result.keywords || []).filter((k) => typeof k === 'string').slice(0, 10),
  });
});

router.post('/rewrite', aiGenerationLimiter, async (req, res) => {
  const { text } = req.body;
  requireValid(
    typeof text === 'string' && text.trim() && text.length <= 1000,
    'Write some reply text first.',
  );
  const result = await require('../services/aiAssistantService').generateConversationalResponse({
    prompt:
      (req.body.variants === true
        ? 'Write two different short public comment acknowledgements based on this one. Keep the original language and meaning. No new claims, links or engagement demands. Return both as separate strings in suggestions, each at most 140 characters. Original: '
        : 'Rewrite this Instagram reply concisely in its original language. Retain its meaning, avoid invented claims, links, engagement demands and hashtags. Return only the new reply as content. Original: ') +
      JSON.stringify(text),
    tone: 'friendly',
    length: 'short',
    platform: 'instagram',
    actorId: req.user.id,
  });
  if (req.body.variants === true) {
    const options = (result.suggestions || [])
      .filter((t) => typeof t === 'string')
      .map((t) => t.trim())
      .filter((t) => t && t !== text.trim() && t.length <= 140);
    const variants = [...new Set(options)].slice(0, 2);
    requireValid(
      variants.length === 2,
      'Could not generate two distinct replies. You can enter them manually.',
      503,
    );
    return res.json({ variants });
  }
  requireValid(result.content?.trim(), 'No suggestion available.', 503);
  res.json({ suggestion: result.content.trim() });
});

function target(req) {
  const comment = req.params.type === 'comment';
  requireValid(comment || req.params.type === 'direct', 'Invalid workflow type.');
  const where = { _id: validId(req.params.id), [comment ? 'ownerId' : 'creatorId']: req.user.id };
  requireValid(Number.isSafeInteger(req.body.version), 'Review the current version.', 409);
  where.updatedAt = new Date(req.body.version);
  return { Model: comment ? Comment : Direct, where, comment };
}

function current(rule) {
  requireValid(rule, 'Automation changed or unavailable. Reload and review it again.', 409);
  return rule;
}

async function save(req, res) {
  const data = draft(req.body);
  const comment = Boolean(products[data.studio.kind]);
  const account = await Account.exists({
    _id: validId(data.accountId),
    ownerId: req.user.id,
    provider: 'instagram',
    status: 'connected',
  });
  requireValid(account, 'Choose a connected Instagram account.', 409);
  let saved;
  if (req.params.id) {
    const t = target(req);
    requireValid(comment === t.comment, 'Create a new automation to change trigger families.');
    saved = current(
      await t.Model.findOneAndUpdate(
        { ...t.where, studio: { $exists: true } },
        { $set: data, ...(comment ? { $unset: { boundMediaId: 1 } } : {}) },
        { new: true, runValidators: true },
      ).lean(),
    );
  } else {
    const created = comment
      ? await Comment.create({ ...data, ownerId: req.user.id })
      : await Direct.create({ ...data, creatorId: req.user.id, isActive: false });
    saved = created.toObject();
  }
  res.status(req.params.id ? 200 : 201).json(serialize(saved, comment));
}
router.post('/rules', save);
router.patch('/rules/:type/:id', save);

router.post('/rules/:type/:id/activate', async (req, res) => {
  const { Model, where, comment } = target(req);
  requireValid(req.body.approve === true, 'Explicit approval required.', 409);
  const rule = current(await Model.findOne(where).lean());
  requireValid(
    rule.studio && !(comment ? rule.status === 'active' : rule.isActive),
    'Review a saved draft first.',
    409,
  );
  const account = await Account.findOne({ _id: rule.accountId, ownerId: req.user.id, provider: 'instagram' });
  const reason = blocked(account, rule.studio.kind);
  requireValid(!reason, reason, 409);
  requireValid((await queue.getWorkerHealth()).status === 'healthy', 'The delivery worker is offline.', 409);
  const credentials = await connection(rule.accountId.toString(), req.user.id);
  requireValid(
    credentials.accessToken && process.env.INSTAGRAM_APP_SECRET && process.env.INSTAGRAM_WEBHOOK_VERIFY_TOKEN,
    'Configure signed Instagram webhooks before activation.',
    409,
  );
  if (rule.studio.intent)
    requireValid(
      require('../services/dmStudio').intentReady(),
      'Enable and configure the AI provider before activating intent matching.',
      409,
    );
  if (rule.studio.extraButtons?.some((b) => b.answer))
    requireValid(
      account.webhook.subscribedFields.includes('messaging_postbacks'),
      'Reconnect for Instagram message button actions.',
      409,
    );
  if (rule.studio.track)
    requireValid(
      require('../services/dmConversation').origin(),
      'Set a public HTTPS APP_URL to track clicks.',
      409,
    );
  const metadata = {};
  if (rule.studio.scope === 'one') {
    const info = await provider.getMediaProductType(
      rule.studio.storyId || rule.studio.sharedId || rule.mediaId,
      credentials.accessToken,
      true,
    );
    metadata['studio.caption'] = String(info.caption || '').slice(0, 500);
    metadata['studio.permalink'] = /^https:\/\/(www\.)?instagram\.com\//i.test(info.permalink)
      ? info.permalink
      : '';
    requireValid(
      owns(account, info) &&
        (['feed', 'share'].includes(rule.studio.kind)
          ? ['FEED', 'REELS'].includes(info.media_product_type)
          : info.media_product_type === (comment ? rule.mediaProductType : 'STORY')),
      'This media could not be verified on your account.',
      409,
    );
  }
  const update = {
    ...metadata,
    activatedAt: new Date(),
    ...(comment ? { status: 'active' } : { isActive: true }),
  };
  current(await Model.findOneAndUpdate(where, { $set: update }));
  res.json({ success: true });
});

// Metadata edits cannot change approved content. Disabling a public acknowledgement
// also invalidates queued deliveries for the prior revision.
router.patch('/rules/:type/:id/details', async (req, res) => {
  const { Model, where, comment } = target(req);
  const changes = {};
  if (req.body.name !== undefined) {
    const name = typeof req.body.name === 'string' && req.body.name.trim();
    requireValid(name && name.length <= 80, 'Enter a name of up to 80 characters.');
    changes['studio.name'] = name;
  }
  if (comment && req.body.disablePublic === true) {
    changes['studio.publicReply'] = '';
    changes['studio.alternatives'] = [];
  }
  requireValid(Object.keys(changes).length, 'Choose a change.');
  current(
    await Model.findOneAndUpdate(
      { ...where, studio: { $exists: true } },
      { $set: changes },
      { runValidators: true, ...(req.body.disablePublic === true ? {} : { timestamps: false }) },
    ),
  );
  res.json({ success: true });
});

router.post('/rules/:type/:id/pause', async (req, res) => {
  const { Model, where, comment } = target(req);
  current(
    await Model.findOneAndUpdate(where, { $set: comment ? { status: 'paused' } : { isActive: false } }),
  );
  res.json({ success: true });
});

router.delete('/rules/:type/:id', async (req, res) => {
  const { Model, where, comment } = target(req);
  current(
    await Model.findOneAndDelete({
      ...where,
      ...(comment ? { status: { $ne: 'active' } } : { isActive: false }),
    }),
  );
  res.json({ success: true });
});

router.use((error, req, res, next) => {
  if (res.headersSent) return next(error);
  res.status(error.studioStatus || (error.status === 429 ? 429 : 503)).json({
    message: error.studioStatus
      ? error.message
      : error.status === 429
        ? 'Limit reached. Try again later.'
        : ['/rewrite', '/assist'].includes(req.path)
          ? 'AI rewrite is unavailable. Keep editing your original.'
          : 'Service unavailable. Check your connection and permissions, then retry.',
  });
});
module.exports = router;
