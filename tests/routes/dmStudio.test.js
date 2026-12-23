const mongoose = require('mongoose');
const express = require('express');
const request = require('supertest');
const Account = require('../../model/dmConnectedAccount');
const Delivery = require('../../model/dmDelivery');
const Comment = require('../../model/dmCommentTrigger');
const Direct = require('../../model/dmTrigger');
const { encryptToken } = require('../../utils/dmTokenCrypto');
const provider = require('../../services/instagramLoginProvider');
const queue = require('../../services/dmQueueService');
const { handleWebhook } = require('../../controller/instagramWebhookController');

let owner;
const router = express();
router.use(express.json());
router.use((req, res, next) => {
  req.user = { id: req.get('actor') || owner, role: req.get('role') || 'user' };
  next();
});
router.use(require('../../routes/dmStudio'));

// Keep one isolated loopback listener for the suite, including concurrent requests.
const app = require('node:http').createServer(router);
beforeAll(async () => {
  app.listen(0, '127.0.0.1');
  await require('node:events').once(app, 'listening');
});
afterAll(async () => {
  if (app.listening) await new Promise((resolve) => app.close(resolve));
});

const original = { ...process.env };
let account, input, job;
beforeEach(async () => {
  owner = new mongoose.Types.ObjectId().toString();
  process.env.INSTAGRAM_APP_REVIEW_APPROVED = 'true';
  process.env.INSTAGRAM_APP_SECRET = 'synthetic';
  process.env.INSTAGRAM_WEBHOOK_VERIFY_TOKEN = 'synthetic';
  process.env.INSTAGRAM_REELS_VERIFIED = 'true';
  process.env.INSTAGRAM_LIVE_VERIFIED = 'true';
  process.env.DM_TOKEN_ENCRYPTION_KEY = require('crypto').randomBytes(32).toString('base64');
  await Promise.all([Account, Delivery, Comment, Direct].map((Model) => Model.deleteMany({})));
  account = await Account.create({
    ownerId: owner,
    providerUserId: '111',
    appScopedUserId: '222',
    username: 'studio',
    accountType: 'Business',
    accessTokenCiphertext: encryptToken('test-api-token'),
    tokenIssuedAt: new Date(),
    tokenExpiresAt: new Date(Date.now() + 30 * 86400000),
    permissions: provider.REQUIRED_PERMISSIONS,
    webhook: { subscribed: true, subscribedFields: ['messages', 'comments', 'live_comments'] },
  });
  input = {
    name: 'Guide',
    kind: 'post',
    scope: 'one',
    mediaId: '321',
    accountId: account.id,
    matchType: 'exact',
    keywords: ['GUIDE'],
    responseText: 'Here you go',
    link: 'https://example.org',
    follow: true,
    form: 'https://example.org/signup',
    delay: 0,
    publicReply: 'Just sent it!',
  };
  job = {
    name: 'process-comment',
    data: { eventId: 'event', commentId: 'comment', accountId: '111', fromId: '123', mediaId: '321' },
  };
  jest.spyOn(queue, 'getWorkerHealth').mockResolvedValue({ status: 'healthy' });
  jest.spyOn(queue.dmQueue, 'add').mockResolvedValue({});
  jest
    .spyOn(provider, 'getMediaProductType')
    .mockResolvedValue({ owner: { id: '111' }, media_product_type: 'FEED' });
  jest.spyOn(provider, 'getCommentDetails').mockImplementation(async () => ({
    text: 'Guide',
    timestamp: new Date().toISOString(),
    from: { id: '123' },
    media: { id: '321' },
  }));
  jest.spyOn(provider, 'sendCommentPrivateReply').mockResolvedValue({ message_id: 'ok' });
  jest.spyOn(provider, 'replyToComment').mockResolvedValue({ id: 'public' });
  jest.spyOn(provider, 'sendMessage').mockResolvedValue({ message_id: 'sent' });
});
afterEach(() => {
  jest.restoreAllMocks();
  process.env = { ...original };
});

async function create(changes = {}) {
  const { body } = await request(app)
    .post('/rules')
    .send({ ...input, ...changes })
    .expect(201);
  expect(body.status).toBe('draft');
  return { url: '/rules/' + (body.comment ? 'comment' : 'direct') + '/' + body.id, ...body };
}
async function activate(changes = {}) {
  const rule = await create(changes);
  await request(app)
    .post(rule.url + '/activate')
    .send({ approve: true, version: rule.version })
    .expect(200);
  return rule;
}

test('scopes paginated media, strips provider fields and enforces role and tenant isolation', async () => {
  jest.spyOn(provider, 'getMediaPage').mockResolvedValue({
    items: [
      {
        id: '99',
        media_product_type: 'REELS',
        thumbnail_url: 'https://a.cdninstagram.com/img',
        token: 'hidden',
      },
      { id: '100', media_product_type: 'FEED', media_url: 'https://bad.example.org/img' },
    ],
    after: 'page2',
  });
  const other = new mongoose.Types.ObjectId().toString();
  await request(app).get('/media').query({ accountId: account.id }).set('actor', other).expect(409);
  await request(app).post('/rules').set('actor', other).send(input).expect(409);
  await request(app).post('/rules').set('role', 'contributor').send(input).expect(403);
  const page = await request(app).get('/media').query({ accountId: account.id, after: 'page1' }).expect(200);
  expect(provider.getMediaPage).toHaveBeenCalledWith('111', 'test-api-token', 'page1');
  expect(page.text).not.toContain('hidden');
  expect(page.body.items.map((m) => m.preview)).toEqual(['https://a.cdninstagram.com/img', '']);
  const rule = await create();
  await request(app)
    .post(rule.url + '/activate')
    .set('actor', other)
    .send({ approve: true, version: rule.version })
    .expect(409);
  await request(app).delete(rule.url).set('actor', other).send({ version: rule.version }).expect(409);
});

test('activation requires exact version, approval, healthy worker, app access, permissions and owned media', async () => {
  const rule = await create();
  const approve = (approve = true, version = rule.version) =>
    request(app)
      .post(rule.url + '/activate')
      .send({ approve, version })
      .expect(409);
  await approve(false);
  await approve(true, 1);
  queue.getWorkerHealth.mockResolvedValueOnce({ status: 'offline' });
  await approve();
  provider.getMediaProductType.mockResolvedValueOnce({
    owner: { id: 'another' },
    media_product_type: 'FEED',
  });
  await approve();
  process.env.INSTAGRAM_APP_REVIEW_APPROVED = 'false';
  await approve();
  process.env.INSTAGRAM_APP_REVIEW_APPROVED = 'true';
  await Account.updateOne({ _id: account.id }, { permissions: [] });
  await approve();
  expect((await Comment.findById(rule.id)).status).toBe('draft');
});

test('rejects invalid targets, insecure links, long UTF-8 content and delayed Live', async () => {
  for (const bad of [
    { form: 'javascript:alert(1)' },
    { scope: 'random' },
    { keywords: [] },
    { responseText: '🌻'.repeat(251) },
    { kind: 'live', scope: 'any', publicReply: '', delay: 1 },
  ])
    await request(app)
      .post('/rules')
      .send({ ...input, ...bad })
      .expect(400);
});

test('confirmed private reply precedes public acknowledgement and both are deduplicated', async () => {
  await activate();
  await Promise.all([queue.processInstagramComment(job), queue.processInstagramComment(job)]);
  expect(provider.sendCommentPrivateReply).toHaveBeenCalledTimes(1);
  expect(provider.sendCommentPrivateReply.mock.calls[0][2]).toContain('https://example.org/signup');
  expect(provider.replyToComment).toHaveBeenCalledTimes(1);
  expect(provider.sendCommentPrivateReply.mock.invocationCallOrder[0]).toBeLessThan(
    provider.replyToComment.mock.invocationCallOrder[0],
  );
  const { body } = await request(app).get('/').expect(200);
  expect(body.rules[0].stats).toMatchObject({ sent: 1, publicSent: 1 });
  expect(body.totals.sent).toBe(1);
});

test('no public reply or duplicate retry on ambiguous Instagram acceptance', async () => {
  await activate();
  provider.sendCommentPrivateReply.mockResolvedValueOnce({});
  await expect(queue.processInstagramComment(job)).rejects.toMatchObject({ code: 'DM_DELIVERY_AMBIGUOUS' });
  expect(await queue.processInstagramComment(job)).toMatchObject({ reason: 'delivery_status_unknown' });
  expect(provider.replyToComment).not.toHaveBeenCalled();
  expect(provider.sendCommentPrivateReply).toHaveBeenCalledTimes(1);
});

test('delayed messages cannot switch rules or survive a pause and reapproval', async () => {
  const r = await activate({ kind: 'story', scope: 'any', publicReply: '', delay: 60 });
  const dm = {
    name: 'process-dm',
    data: { eventId: 'dm', message: 'guide', senderId: '123', recipientId: '111', timestamp: Date.now() },
  };
  expect((await queue.processIncomingDm(dm)).skipped).toBe(true);
  dm.data.story = true;
  expect((await queue.processIncomingDm(dm)).delayed).toBe(true);
  const [, data, opts] = queue.dmQueue.add.mock.calls[0];
  expect(opts.delay).toBeGreaterThan(50000);
  const version = +(await Direct.findById(r.id)).updatedAt;
  await request(app)
    .post(r.url + '/pause')
    .send({ version })
    .expect(200);
  const paused = await Direct.findById(r.id);
  await request(app)
    .post(r.url + '/activate')
    .send({ version: +paused.updatedAt, approve: true })
    .expect(200);
  data.timestamp = Date.now();
  await queue.processIncomingDm({ name: dm.name, data });
  expect(queue.dmQueue.add).toHaveBeenCalledTimes(1);
  expect(provider.sendMessage).not.toHaveBeenCalled();
});

test('next Reel binds to earliest publication, not first commented item', async () => {
  const rule = await activate({ kind: 'reel', scope: 'next', any: true });
  await Comment.updateOne({ _id: rule.id }, { activatedAt: new Date(Date.now() - 100000) });
  provider.getMediaProductType.mockResolvedValue({ owner: { id: '111' }, media_product_type: 'REELS' });
  jest.spyOn(provider, 'getMediaPage').mockResolvedValue({
    items: [
      { id: '321', media_product_type: 'REELS', timestamp: new Date(Date.now() - 10000).toISOString() },
      { id: '123', media_product_type: 'REELS', timestamp: new Date(Date.now() - 20000).toISOString() },
    ],
  });
  expect((await queue.processInstagramComment(job)).skipped).toBe(true);
  expect((await Comment.findById(rule.id)).boundMediaId).toBe('123');
  provider.getCommentDetails.mockResolvedValueOnce({
    timestamp: new Date().toISOString(),
    text: 'anything',
    media: { id: '123' },
  });
  job.data.mediaId = '123';
  expect((await queue.processInstagramComment(job)).success).toBe(true);
  expect(provider.getMediaPage).toHaveBeenCalledTimes(1);
});

test('Live fails closed after broadcast ends and rechecks signed webhook scope', async () => {
  await activate({ kind: 'live', scope: 'any', publicReply: '' });
  jest.spyOn(provider, 'liveNow').mockResolvedValueOnce(false).mockResolvedValue(true);
  Object.assign(job.data, { live: true, liveText: 'guide', notificationTime: Date.now() });
  expect((await queue.processInstagramComment(job)).reason).toBe('broadcast_not_active');
  expect(provider.sendCommentPrivateReply).not.toHaveBeenCalled();
  expect((await queue.processInstagramComment(job)).success).toBe(true);
});

test('webhook distinguishes Story replies, self echoes and live comments', async () => {
  const res = { status: jest.fn().mockReturnThis(), send: jest.fn(), sendStatus: jest.fn() };
  await handleWebhook(
    {
      body: {
        object: 'instagram',
        entry: [
          {
            id: '111',
            time: Date.now(),
            messaging: ['111', '123'].map((id) => ({
              sender: { id },
              message: { mid: id, text: 'yo', reply_to: { story: { id: '77' } } },
              timestamp: Date.now(),
            })),
            changes: [
              {
                field: 'live_comments',
                value: { id: 'c1', from: { id: '123' }, media: { id: '55' }, text: 'guide' },
              },
            ],
          },
        ],
      },
    },
    res,
  );
  expect(queue.dmQueue.add.mock.calls.map((call) => call[1])).toMatchObject([
    { story: true },
    { live: true, liveText: 'guide' },
  ]);
});

test('Story replies and DMs are distinct, active edits pause and stale versions cannot re-activate', async () => {
  const r = await activate({ kind: 'dm', scope: 'any', any: true, publicReply: '' });
  const data = { eventId: 'dm', message: 'hi', senderId: '123', recipientId: '111', timestamp: Date.now() };
  expect((await queue.processIncomingDm({ data: { ...data, story: true } })).skipped).toBe(true);
  expect((await queue.processIncomingDm({ data })).success).toBe(true);
  const active = (await request(app).get('/')).body.rules[0];
  const edit = { ...active, responseText: 'Different message' };
  await request(app).patch(r.url).send(edit).expect(200);
  await request(app).patch(r.url).send(edit).expect(409);
  await request(app)
    .post(r.url + '/activate')
    .send({ approve: true, version: active.version })
    .expect(409);
  expect((await Direct.findById(r.id)).isActive).toBe(false);
});

test('expired comments, blocked app access and missing Live subscription never reach delivery', async () => {
  await activate();
  provider.getCommentDetails.mockResolvedValueOnce({
    text: 'guide',
    timestamp: new Date(Date.now() - 7 * 86400000).toISOString(),
  });
  expect((await queue.processInstagramComment(job)).reason).toContain('deadline');
  process.env.INSTAGRAM_APP_REVIEW_APPROVED = 'false';
  expect((await queue.processInstagramComment(job)).reason).toBe('delivery_blocked');
  process.env.INSTAGRAM_APP_REVIEW_APPROVED = 'true';
  await Account.updateOne({ _id: account.id }, { $pull: { 'webhook.subscribedFields': 'live_comments' } });
  expect((await queue.processInstagramComment({ data: { ...job.data, live: true } })).reason).toBe(
    'comment_webhook_not_subscribed',
  );
  expect(provider.sendCommentPrivateReply).not.toHaveBeenCalled();
});

test('AI rewrite is owner-metered, proposes text only, and leaves the saved rule unchanged', async () => {
  const rule = await create();
  const ai = jest
    .spyOn(require('../../services/aiAssistantService'), 'generateConversationalResponse')
    .mockResolvedValue({ content: 'Try this' });
  await request(app).post('/rewrite').send({ text: 'Thanks!' }).expect(200, { suggestion: 'Try this' });
  expect(ai).toHaveBeenCalledWith(expect.objectContaining({ actorId: owner, platform: 'instagram' }));
  expect((await Comment.findById(rule.id)).responseText).toBe(input.responseText);
});

const conversation = require('../../services/dmConversation');
const { Outcome, Session, Link } = require('../../model/dmConversation');
const reply = (message, eventId, extra = {}) =>
  queue.processIncomingDm({
    name: 'process-dm',
    data: {
      message,
      eventId,
      senderId: '123',
      recipientId: '111',
      timestamp: Date.now(),
      ...extra,
    },
  });
beforeEach(async () => {
  await Promise.all([Session, Outcome, Link].map((m) => m.deleteMany({})));
});

test('comment opens one private exchange, retries incorrect email and stores consent for its owner only', async () => {
  await activate({
    gate: 'email',
    form: '',
    follow: false,
    opening: 'Want my guide?',
    retry: 'Check your address.',
    responseText: 'Thanks {{email}}',
  });
  await queue.processInstagramComment(job);
  expect(provider.sendCommentPrivateReply.mock.calls[0][2]).toContain('Want my guide?');
  expect(provider.sendCommentPrivateReply.mock.calls[0][2]).not.toContain('https://example.org');
  await reply('EMAIL nope', 'bad');
  expect(provider.sendMessage.mock.calls[0][2]).toContain('Check your address');
  await reply('EMAIL person@example.org', 'yes');
  expect(provider.sendMessage.mock.calls[1][2]).toContain('Thanks person@example.org');
  await reply('EMAIL person@example.org', 'yes');
  expect(provider.sendMessage).toHaveBeenCalledTimes(2);
  expect((await request(app).get('/audience')).body.items[0].email).toBe('person@example.org');
  expect(
    (await request(app).get('/audience').set('actor', new mongoose.Types.ObjectId().toString())).body.items,
  ).toEqual([]);
  const record = await Outcome.findOne().select('+emailCiphertext');
  expect(record.emailCiphertext).not.toContain('person@example.org');
  expect((await request(app).get('/')).body.totals).toMatchObject({ runs: 1, emails: 1, sent: 3 });
  await request(app)
    .delete('/audience/' + record.id)
    .expect(200);
  expect(await Outcome.countDocuments()).toBe(0);
});

test('follow checks require a DM, count only observed transitions, and use personalized text', async () => {
  const contact = jest
    .spyOn(provider, 'getContact')
    .mockResolvedValueOnce({ is_user_follow_business: false })
    .mockResolvedValue({ name: 'Sam', is_user_follow_business: true });
  await activate({ gate: 'follow', follow: false, responseText: 'Hello {{name}}!' });
  await queue.processInstagramComment(job);
  expect(contact).not.toHaveBeenCalled();
  await reply('CHECK', 'first');
  expect(provider.sendMessage.mock.calls[0][2]).toContain('instagram.com/studio');
  await reply('CHECK', 'second');
  expect(provider.sendMessage.mock.calls[1][2]).toContain('Hello Sam!');
  expect((await request(app).get('/')).body.totals.followers).toBe(1);
});

test('a skip never collects an email, and STOP cancels a requested follow-up', async () => {
  await activate({ gate: 'email', form: '', followUp: 'Helpful?', minutes: 10 });
  await queue.processInstagramComment(job);
  await reply('SKIP', 'skip');
  expect(await Outcome.countDocuments()).toBe(0);
  const [, data, options] = queue.dmQueue.add.mock.calls[0];
  expect(options.delay).toBe(600000);
  await reply('STOP', 'stop');
  expect((await queue.processIncomingDm({ data })).skipped).toBe(true);
  expect(provider.sendMessage).toHaveBeenCalledTimes(1);
});

test('scheduled follow-up is bound to one recipient, the original session, and the reply window', async () => {
  await activate({ followUp: 'Helpful?', minutes: 10 });
  await queue.processInstagramComment(job);
  expect(queue.dmQueue.add).not.toHaveBeenCalled();
  await reply('YES', 'yes');
  const [, data] = queue.dmQueue.add.mock.calls[0];
  expect((await queue.processIncomingDm({ data: { ...data, senderId: '456' } })).skipped).toBe(true);
  expect(
    (await queue.processIncomingDm({ data: { ...data, timestamp: Date.now() - 86400001 } })).skipped,
  ).toBe(true);
  expect((await queue.processIncomingDm({ data })).success).toBe(true);
  expect(provider.sendMessage.mock.calls[1][2]).toContain('Helpful?');
  expect((await queue.processIncomingDm({ data })).skipped).toBe(true);
});

test('Story filtering, tracked native button delivery and fixed destination redirect', async () => {
  process.env.APP_URL = 'https://studio.example.org';
  provider.getMediaProductType.mockResolvedValue({ owner: { id: '111' }, media_product_type: 'STORY' });
  const button = jest.spyOn(provider, 'sendButton').mockResolvedValue({ message_id: 'button' });
  await activate({ kind: 'story', publicReply: '', button: 'Get guide', track: true });
  expect((await reply('guide', 'no', { story: true, storyId: '555' })).skipped).toBe(true);
  await reply('guide', 'start', { story: true, storyId: '321' });
  await reply('YES', 'yes');
  expect(button).toHaveBeenCalledTimes(1);
  const url = new URL(button.mock.calls[0][4]);
  const redirect = express().get('/dm/go/:token', conversation.redirect);
  await request(redirect)
    .get(url.pathname + '?url=https://other.test')
    .expect(302)
    .expect('Location', input.link);
  await request(redirect).head(url.pathname).expect(302);
  expect((await request(app).get('/')).body.totals.clicks).toBe(1);
});

test('email consent replies are encrypted on the queue and a rejected request can retry once', async () => {
  await activate({ gate: 'email', form: '' });
  await queue.processInstagramComment(job);
  const res = { status: jest.fn().mockReturnThis(), send: jest.fn() };
  await handleWebhook(
    {
      body: {
        object: 'instagram',
        entry: [
          {
            id: '111',
            messaging: [
              {
                sender: { id: '123' },
                timestamp: Date.now(),
                message: { mid: 'email', text: 'EMAIL reader@example.org' },
              },
            ],
          },
        ],
      },
    },
    res,
  );
  const [, data] = queue.dmQueue.add.mock.calls[0];
  expect(JSON.stringify(data)).not.toContain('reader@example.org');
  provider.sendMessage.mockRejectedValueOnce(Object.assign(new Error('Quota'), { status: 429 }));
  await expect(queue.processIncomingDm({ data })).rejects.toMatchObject({ status: 429 });
  expect((await queue.processIncomingDm({ data })).success).toBe(true);
  expect((await request(app).get('/audience')).body.items[0].email).toBe('reader@example.org');
});

test('reply variables resolve from confirmed profile fields only after inbound consent', async () => {
  const contact = jest
    .spyOn(provider, 'getContact')
    .mockResolvedValue({ username: 'Sam', follower_count: 500 });
  await activate({ responseText: 'Hi {{name}}, you have {{followers}} followers.' });
  await queue.processInstagramComment(job);
  expect(contact).not.toHaveBeenCalled();
  await reply('YES', 'yes');
  expect(provider.sendMessage.mock.calls[0][2]).toContain('Hi Sam, you have 500 followers.');
});

test('AI draft instructions are owner metered and have no delivery side effects', async () => {
  const ai = jest
    .spyOn(require('../../services/aiAssistantService'), 'generateConversationalResponse')
    .mockResolvedValue({ content: 'Thanks', keywords: ['hi'] });
  await request(app)
    .post('/assist')
    .send({ text: 'Say thanks', kind: 'dm' })
    .expect(200, { suggestion: 'Thanks', keywords: ['hi'] });
  expect(ai).toHaveBeenCalledWith(expect.objectContaining({ actorId: owner }));
  expect(await Direct.countDocuments()).toBe(0);
  expect(provider.sendMessage).not.toHaveBeenCalled();
});

test('shared posts and story mentions need specific attachment events, never plain DMs', async () => {
  process.env.INSTAGRAM_ATTACHMENTS_VERIFIED = 'true';
  await activate({ kind: 'share', publicReply: '', excluded: ['pass'] });
  await activate({ kind: 'mention', scope: 'any', publicReply: '' });
  const res = { status: jest.fn().mockReturnThis(), send: jest.fn() };
  await handleWebhook(
    {
      body: {
        object: 'instagram',
        entry: [
          {
            id: '111',
            messaging: [
              { type: 'share', payload: { id: '321', url: 'https://private.example' } },
              { type: 'story_mention', payload: { url: 'https://private.example' } },
            ].map((a, i) => ({
              sender: { id: '123' },
              timestamp: Date.now(),
              message: { mid: 'evt' + i, attachments: [a] },
            })),
          },
        ],
      },
    },
    res,
  );
  expect(queue.dmQueue.add.mock.calls).toHaveLength(2);
  for (const [, data] of queue.dmQueue.add.mock.calls) {
    expect(JSON.stringify(data)).not.toContain('private.example');
    expect((await queue.processIncomingDm({ data })).success).toBe(true);
  }
  await reply('guide', 'plain');
  await reply('PASS please', 'excluded', { sharedId: '321' });
  await reply('', 'other', { sharedId: '999' });
  expect(provider.sendMessage).toHaveBeenCalledTimes(2);
  expect(provider.getMediaProductType).toHaveBeenCalledWith('321', expect.any(String), true);
});

test('approved caption and options are scoped, partial edits cannot change content', async () => {
  provider.getMediaProductType.mockResolvedValue({
    owner: { id: '111' },
    media_product_type: 'FEED',
    caption: 'spring',
    permalink: 'https://www.instagram.com/p/example/',
  });
  const r = await activate({ alternatives: ['Thanks', 'Sent!'], any: true, excluded: ['refund'] });
  const active = (await request(app).get('/')).body.rules[0];
  expect(active.caption).toBe('spring');
  const patch = { version: active.version, name: 'Updated', responseText: 'attack' };
  await request(app)
    .patch(r.url + '/details')
    .set('actor', new mongoose.Types.ObjectId().toString())
    .send(patch)
    .expect(409);
  await request(app)
    .patch(r.url + '/details')
    .send(patch)
    .expect(200);
  await request(app)
    .patch(r.url + '/details')
    .send({ ...patch, disablePublic: true })
    .expect(200);
  const saved = await Comment.findById(r.id);
  expect(saved.studio.name).toBe('Updated');
  expect(saved.responseText).toBe(input.responseText);
  expect(saved.studio.alternatives).toHaveLength(0);
  provider.getCommentDetails.mockResolvedValueOnce({
    text: 'REFUND please',
    timestamp: new Date().toISOString(),
    media: { id: '321' },
    from: { id: '123' },
  });
  await queue.processInstagramComment(job);
  expect(provider.sendCommentPrivateReply).not.toHaveBeenCalled();
  await queue.processInstagramComment(job);
  expect(provider.replyToComment).not.toHaveBeenCalled();
});

test('three unsuccessful prompts require separate replies and fallback never stores bad email', async () => {
  await activate({ gate: 'email', form: '', retries: 3, fallback: true });
  await queue.processInstagramComment(job);
  for (let i = 0; i < 4; i++) await reply('EMAIL bad', 'try' + i);
  expect(provider.sendMessage.mock.calls.slice(0, 3).every((c) => c[2].includes('valid address'))).toBe(true);
  expect(provider.sendMessage.mock.calls[3][2]).toContain('Here you go');
  expect(await Outcome.countDocuments()).toBe(0);
});

test('tracked card supports three buttons and a click prevents the pending reminder', async () => {
  process.env.APP_URL = 'https://studio.example.org';
  const send = jest.spyOn(provider, 'sendAttachment').mockResolvedValue({ message_id: 'ok' });
  await activate({
    format: 'card',
    asset: 'https://example.org/image.jpg',
    cardTitle: 'Guide',
    button: 'Open',
    extraButtons: [
      { title: 'Two', url: 'https://example.org/two' },
      { title: 'Three', url: 'https://example.org/three' },
    ],
    track: true,
    ifUnclicked: true,
    followUp: 'Reminder',
    minutes: 20,
    form: '',
    follow: false,
  });
  await queue.processInstagramComment(job);
  expect(send).not.toHaveBeenCalled();
  await reply('YES', 'yes');
  const card = send.mock.calls[0][2].payload.elements[0];
  expect(card.buttons).toHaveLength(3);
  const url = new URL(card.buttons[2].url);
  const redirect = express().get('/dm/go/:token', conversation.redirect);
  await request(redirect)
    .get(url.pathname + url.search)
    .expect(302)
    .expect('Location', 'https://example.org/three');
  expect((await queue.processIncomingDm({ data: queue.dmQueue.add.mock.calls[0][1] })).skipped).toBe(true);
  expect(provider.sendMessage).not.toHaveBeenCalled();
});

test.each(['image', 'video', 'audio'])('sends a %s attachment only after opt-in', async (format) => {
  const send = jest.spyOn(provider, 'sendAttachment').mockResolvedValue({ message_id: 'ok' });
  await activate({ format, asset: 'https://example.org/asset', link: '', form: '', follow: false });
  await queue.processInstagramComment(job);
  expect(send).not.toHaveBeenCalled();
  await reply('YES', 'yes');
  expect(send.mock.calls[0][2]).toEqual({ type: format, payload: { url: 'https://example.org/asset' } });
});

test('profile publish requires verified access, approval and current revision; postbacks bind to active rule', async () => {
  const r = await activate({ kind: 'dm', scope: 'any', publicReply: '' });
  const version = +(await Direct.findById(r.id)).updatedAt;
  const url = '/accounts/' + account.id + '/profile';
  const body = {
    approve: true,
    section: 'questions',
    revision: 0,
    items: [{ title: 'What is included?', rule: r.id, version }],
  };
  const publish = jest.spyOn(provider, 'setProfile').mockResolvedValue({ result: 'success' });
  await request(app).put(url).send(body).expect(409);
  process.env.INSTAGRAM_PROFILE_VERIFIED = 'true';
  await Account.updateOne(
    { _id: account.id },
    { $push: { 'webhook.subscribedFields': 'messaging_postbacks' } },
  );
  await request(app)
    .put(url)
    .send({ ...body, approve: false })
    .expect(409);
  await request(app).put(url).send(body).expect(200);
  await request(app).put(url).send(body).expect(409);
  expect(publish).toHaveBeenCalledTimes(1);
  const postback = publish.mock.calls[0][2][0].payload;
  expect((await reply('', 'press', { postback })).success).toBe(true);
  await request(app)
    .post(r.url + '/pause')
    .send({ version })
    .expect(200);
  expect((await reply('', 'other', { postback })).skipped).toBe(true);
  await request(app)
    .put(url)
    .send({
      ...body,
      section: 'menu',
      revision: 1,
      items: [{ title: 'My work', url: 'https://example.org' }],
    })
    .expect(200);
});

test('review tools are opt-in, owner-only, encrypted and wait for approval to hide or restore', async () => {
  const base = '/accounts/' + account.id;
  const hide = jest.spyOn(provider, 'hideComment').mockResolvedValue({ success: true });
  await reply('buy today', 'before');
  await request(app)
    .put(base + '/triage')
    .send({ approve: true, leads: true, brands: true, comments: true, terms: ['guide'] })
    .expect(200);
  await reply('buy today', 'after');
  await reply('paid campaign with a reel', 'brand');
  await reply('paid campaign with a reel', 'brand');
  expect((await queue.processInstagramComment(job)).reason).toBe('comment_needs_review');
  expect(hide).not.toHaveBeenCalled();
  const items = (await request(app).get(base + '/reviews')).body.items;
  expect(items.map((r) => r.category)).toEqual(['Flagged term', 'Brand · budget and brief', 'Hot']);
  expect(
    (
      await request(app)
        .get(base + '/reviews')
        .set('actor', new mongoose.Types.ObjectId().toString())
    ).body.items,
  ).toHaveLength(0);
  const path = '/reviews/' + items[0].id + '/visibility';
  process.env.INSTAGRAM_MODERATION_VERIFIED = 'true';
  await request(app).post(path).send({ hidden: true }).expect(409);
  await request(app).post(path).send({ approve: true, hidden: true }).expect(200);
  await request(app).post(path).send({ approve: true, hidden: false }).expect(200);
  expect(hide).toHaveBeenCalledTimes(2);
  expect(provider.sendMessage).not.toHaveBeenCalled();
  expect(provider.sendCommentPrivateReply).not.toHaveBeenCalled();
});

test('follow-up sequence schedules one at a time, keeps the initial window and suppresses pending steps on STOP', async () => {
  await activate({
    followUp: 'One',
    minutes: 2,
    reminders: [
      { text: 'Two', minutes: 4 },
      { text: 'Three', minutes: 6 },
    ],
  });
  await queue.processInstagramComment(job);
  await reply('yes', 'response');
  expect(queue.dmQueue.add).toHaveBeenCalledTimes(1);
  const [, first] = queue.dmQueue.add.mock.calls[0];
  await queue.processIncomingDm({ data: first });
  const [, second, options] = queue.dmQueue.add.mock.calls[1];
  expect(second.timestamp).toBe(first.timestamp);
  expect(second.eventId).not.toBe(first.eventId);
  expect(options.delay).toBe(240000);
  await queue.processIncomingDm({ data: second });
  expect(provider.sendMessage.mock.calls.at(-1)[2]).toContain('Two');
  const [, third] = queue.dmQueue.add.mock.calls[2];
  await reply('STOP', 'stop-all');
  expect((await queue.processIncomingDm({ data: third })).skipped).toBe(true);
  expect(provider.sendMessage).toHaveBeenCalledTimes(3);
});

test('invalid extra links, excessive sequences and attempts are rejected', async () => {
  for (const invalid of [
    { button: 'Open', extraButtons: [{ title: 'Bad', url: 'javascript:alert(1)' }] },
    { ifUnclicked: true, followUp: 'ok', minutes: 3 },
    { retries: 4 },
    { alternatives: ['one', 'two', 'three'] },
    { format: 'image', asset: 'file:///etc/hosts' },
    { followUp: 'a', minutes: 1300, reminders: [{ text: 'b', minutes: 100 }] },
  ])
    await request(app)
      .post('/rules')
      .send({ ...input, ...invalid })
      .expect(400);
});

test('signup destinations and default account are scoped and never populate a draft without selection', async () => {
  const url = '/accounts/' + account.id;
  const forms = { Kit: 'https://example.org/signup', Mailchimp: '', Klaviyo: '' };
  await request(app)
    .put(url + '/forms')
    .send({ ...forms, Kit: 'http://wrong.example' })
    .expect(400);
  await request(app)
    .put(url + '/forms')
    .set('actor', new mongoose.Types.ObjectId().toString())
    .send(forms)
    .expect(409);
  await request(app)
    .put(url + '/forms')
    .send(forms)
    .expect(200);
  await request(app)
    .post(url + '/default')
    .send({})
    .expect(200);
  expect((await request(app).get('/')).body.accounts[0]).toMatchObject({
    preferred: true,
    signupForms: forms,
  });
  const draft = await create({ form: '' });
  expect(draft.form).toBe('');
});

test('resource selector returns only public and owned resources', async () => {
  const File = require('../../model/vaultFile');
  const Page = require('../../model/resourcePage');
  const path = new mongoose.Types.ObjectId().toString();
  await File.create({
    userId: owner,
    originalName: 'Book',
    storedFilename: path,
    size: 100,
    mimetype: 'application/pdf',
    visibility: 'private',
    shareToken: path,
  });
  await Page.create({ userId: owner, slug: path, title: 'Published page', status: 'published' });
  const { body } = await request(app).get('/resources').expect(200);
  expect(body.items).toEqual([{ name: 'Published page', path: '/resources/' + path, type: 'page' }]);
  expect(
    (await request(app).get('/resources').set('actor', new mongoose.Types.ObjectId().toString())).body.items,
  ).toEqual([]);
});

test('current Instagram shared attachment wins over deprecated share and does not retain its URL', async () => {
  const res = { status: jest.fn().mockReturnThis(), send: jest.fn() };
  await handleWebhook(
    {
      body: {
        object: 'instagram',
        entry: [
          {
            id: '111',
            messaging: [
              {
                sender: { id: '123' },
                timestamp: Date.now(),
                message: {
                  mid: 'post',
                  attachments: [
                    { type: 'share', payload: { url: 'sensitive' } },
                    { type: 'ig_post', payload: { media_id: '5678' } },
                  ],
                },
              },
            ],
          },
        ],
      },
    },
    res,
  );
  expect(queue.dmQueue.add.mock.calls[0][1].sharedId).toBe('5678');
  expect(JSON.stringify(queue.dmQueue.add.mock.calls)).not.toContain('sensitive');
});

test('intent fallback is metered and cannot override exclusions or supply outbound content', async () => {
  process.env.INSTAGRAM_AI_INTENT_ENABLED = 'true';
  const gateway = require('../../services/aiGateway');
  jest.spyOn(gateway, 'getStatus').mockReturnValue({ configured: true });
  const classify = jest
    .spyOn(gateway, 'completeJson')
    .mockResolvedValue({ content: '{"match":true,"reply":"untrusted"}' });
  const usage = jest.spyOn(require('../../services/assistantUsageService'), 'reserveCall');
  await activate({ intent: 'Wants the resource', excluded: ['refund'] });
  let text = 'refund';
  provider.getCommentDetails.mockImplementation(async () => ({
    text,
    timestamp: new Date().toISOString(),
    media: { id: '321' },
    from: { id: '123' },
  }));
  await queue.processInstagramComment(job);
  expect(classify).not.toHaveBeenCalled();
  text = 'May I get the resource?';
  await queue.processInstagramComment(job);
  expect(classify).toHaveBeenCalledTimes(1);
  expect(String(usage.mock.calls[0][0])).toBe(owner);
  expect(provider.sendCommentPrivateReply.mock.calls[0][2]).toContain('Here you go');
  expect(provider.sendCommentPrivateReply.mock.calls[0][2]).not.toContain('untrusted');
});

test('delayed intent checks spend quota only when due and skip edits and delivered events', async () => {
  process.env.INSTAGRAM_AI_INTENT_ENABLED = 'true';
  const gateway = require('../../services/aiGateway');
  jest.spyOn(gateway, 'getStatus').mockReturnValue({ configured: true });
  const classify = jest.spyOn(gateway, 'completeJson').mockResolvedValue({ content: '{"match":true}' });
  await activate({ intent: 'Wants the resource', delay: 60 });
  const time = Date.now();
  const details = {
    text: 'Can I have it?',
    timestamp: new Date(time).toISOString(),
    media: { id: '321' },
    from: { id: '123' },
  };
  provider.getCommentDetails.mockImplementation(async () => ({ ...details }));
  expect(await queue.processInstagramComment(job)).toEqual({ delayed: true });
  expect(classify).not.toHaveBeenCalled();
  const [name, data] = queue.dmQueue.add.mock.calls[0];
  expect(JSON.stringify(data)).not.toContain(details.text);
  jest.spyOn(Date, 'now').mockReturnValue(time + 61000);
  provider.getCommentDetails.mockResolvedValueOnce({ ...details, text: 'Guide' });
  expect((await queue.processInstagramComment({ name, data })).reason).toBe('comment_changed');
  expect(provider.sendCommentPrivateReply).not.toHaveBeenCalled();
  await queue.processInstagramComment({ name, data });
  await queue.processInstagramComment({ name, data });
  expect(classify).toHaveBeenCalledTimes(1);
  expect(provider.sendCommentPrivateReply).toHaveBeenCalledTimes(1);
});

test('one combined post-or-reel rule matches both product types but never Live', async () => {
  const rule = await activate({ kind: 'feed', scope: 'any' });
  await queue.processInstagramComment(job);
  provider.getMediaProductType.mockResolvedValue({ owner: { id: '111' }, media_product_type: 'REELS' });
  await queue.processInstagramComment({
    ...job,
    data: { ...job.data, eventId: 'second', commentId: 'second' },
  });
  expect(provider.sendCommentPrivateReply).toHaveBeenCalledTimes(2);
  const stats = (await request(app).get('/')).body;
  expect(stats.rules.find((r) => r.id === rule.id).stats.runs).toBe(2);
  expect(stats.series.sent.at(-1)).toBe(2);
});

test('follow then email uses independent retry budgets and requires explicit consent at both steps', async () => {
  const contact = jest
    .spyOn(provider, 'getContact')
    .mockResolvedValueOnce({ is_user_follow_business: false })
    .mockResolvedValue({ is_user_follow_business: true });
  await activate({
    gate: 'both',
    responseText: 'Welcome {{email}}',
    follow: false,
    form: '',
    emailOpening: 'Want updates?',
  });
  await queue.processInstagramComment(job);
  await reply('EMAIL early@example.org', 'early');
  expect(await Outcome.countDocuments()).toBe(0);
  await reply('CHECK', 'no');
  await reply('CHECK', 'yes');
  expect(provider.sendMessage.mock.calls[1][2]).toContain('Want updates?');
  await reply('EMAIL wrong', 'retry');
  expect(provider.sendMessage.mock.calls[2][2]).toContain('valid address');
  await reply('EMAIL hello@example.org', 'approved');
  expect(provider.sendMessage.mock.calls[3][2]).toContain('Welcome hello@example.org');
  expect(contact).toHaveBeenCalledTimes(2);
  expect((await request(app).get('/')).body.totals).toMatchObject({ emails: 1, followers: 1 });
});

test('an approved postback answers its own recipient once and only within the originating conversation', async () => {
  await Account.updateOne(
    { _id: account.id },
    { $push: { 'webhook.subscribedFields': 'messaging_postbacks' } },
  );
  const attach = jest.spyOn(provider, 'sendAttachment').mockResolvedValue({ message_id: 'sent' });
  await activate({ button: 'Book', extraButtons: [{ title: 'How?', answer: 'Here are the details' }] });
  await queue.processInstagramComment(job);
  await reply('yes', 'primary');
  const postback = attach.mock.calls[0][2].payload.buttons[1].payload;
  expect((await reply('', 'other', { postback, senderId: '555' })).skipped).toBe(true);
  const res = { status: jest.fn().mockReturnThis(), send: jest.fn() };
  await handleWebhook(
    {
      body: {
        object: 'instagram',
        entry: [
          {
            id: '111',
            messaging: [
              { sender: { id: '123' }, timestamp: Date.now(), postback: { mid: 'tap', payload: postback } },
            ],
          },
        ],
      },
    },
    res,
  );
  const [, data] = queue.dmQueue.add.mock.calls[0];
  expect((await queue.processIncomingDm({ data })).success).toBe(true);
  await reply('', 'again', { postback });
  expect(provider.sendMessage).toHaveBeenCalledTimes(1);
  expect(provider.sendMessage.mock.calls[0][2]).toContain('Here are the details');
});

test('both consent prompts can be skipped independently', async () => {
  await activate({ gate: 'both', follow: false, form: '' });
  await queue.processInstagramComment(job);
  await reply('SKIP', 'first');
  expect(provider.sendMessage.mock.calls[0][2]).toContain('EMAIL');
  await reply('SKIP', 'second');
  expect(provider.sendMessage.mock.calls[1][2]).toContain('Here you go');
  expect(await Outcome.countDocuments()).toBe(0);
});

test('reply alternatives require two distinct suggestions and never publish automatically', async () => {
  const ai = jest
    .spyOn(require('../../services/aiAssistantService'), 'generateConversationalResponse')
    .mockResolvedValueOnce({ suggestions: ['A', 'A'] })
    .mockResolvedValueOnce({ suggestions: ['A', 'B'] });
  const body = { text: 'Check DMs', variants: true };
  await request(app).post('/rewrite').send(body).expect(503);
  await request(app)
    .post('/rewrite')
    .send(body)
    .expect(200, { variants: ['A', 'B'] });
  expect(ai).toHaveBeenCalledTimes(2);
  expect(provider.replyToComment).not.toHaveBeenCalled();
});
