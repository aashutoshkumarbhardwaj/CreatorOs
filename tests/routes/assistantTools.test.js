process.env.USE_MOCK_DB = 'false';
process.env.JWT_SECRET = 'assistant-tool-isolated-secret';
delete process.env.MONGODB_URI;
for (const key of ['REDIS_URI', 'REDIS_URL', 'UPSTASH_REDIS_REST_URL', 'UPSTASH_REDIS_REST_TOKEN', 'OPENAI_API_KEY']) delete process.env[key];

const request = require('supertest');
const jwt = require('jsonwebtoken');
const dns = require('dns');
const mongoose = require('mongoose');
const User = require('../../model/user');
const Url = require('../../model/url');
const BioProfile = require('../../model/bioProfile');
const bioService = require('../../services/smartBioService');
const DmConnectedAccount = require('../../model/dmConnectedAccount');
const DmTrigger = require('../../model/dmTrigger');
const app = require('../../index');
const { executeTool } = require('../../services/assistantToolRegistry');

describe('authenticated assistant service tools', () => {
  let ownerId, cookie, otherCookie;
  const csrf = { 'x-csrf-token': 'assistant-tools', Accept: 'application/json' };
  const call = (method, path, authCookie = cookie) => request(app)[method](path).set('Cookie', authCookie).set(csrf);

  beforeAll(async () => {
    await mongoose.model('Url').init();
    const [owner, other] = await User.create([
      { name: 'Tool Owner', email: 'tools-owner@test.example', password: 'test-password', isVerified: true },
      { name: 'Other Owner', email: 'tools-other@test.example', password: 'test-password', isVerified: true },
    ]);
    ownerId = String(owner._id);
    const cookiesFor = user => [`token=${jwt.sign({ id: String(user._id), email: user.email, name: user.name }, process.env.JWT_SECRET)}`, '_csrf=assistant-tools'];
    cookie = cookiesFor(owner);
    otherCookie = cookiesFor(other);
    const lookup = dns.lookup.bind(dns);
    jest.spyOn(dns, 'lookup').mockImplementation((hostname, options, callback) => hostname === 'example.org'
      ? callback(null, [{ address: '93.184.215.14', family: 4 }])
      : lookup(hostname, options, callback));
  });

  beforeEach(async () => {
    await Url.deleteMany({});
    await BioProfile.deleteMany({ userId: ownerId });
    await DmConnectedAccount.deleteMany({ ownerId });
    await DmTrigger.deleteMany({ creatorId: ownerId });
  });
  afterAll(async () => {
    jest.restoreAllMocks();
    await Url.deleteMany({});
    await BioProfile.deleteMany({ userId: ownerId });
    await DmConnectedAccount.deleteMany({ ownerId });
    await DmTrigger.deleteMany({ creatorId: ownerId });
    await User.deleteMany({ email: { $in: ['tools-owner@test.example', 'tools-other@test.example'] } });
  });

  it('creates a real short link through the same validated service logic', async () => {
    const result = await call('post', '/services/ai-assistant/api/tools/execute').send({
      tool: 'shorten_url', input: { redirectUrl: 'https://example.org/creator-roadmap', customSlug: 'assistant-roadmap' },
    });
    expect(result.status).toBe(200);
    expect(result.body.data.result.link.shortId).toBe('assistant-roadmap');
    expect(String((await Url.findOne({ shortId: 'assistant-roadmap' })).userId)).toBe(ownerId);
  });

  it('validates tool input and denies actions for contributor roles', async () => {
    const invalid = await call('post', '/services/ai-assistant/api/tools/execute').send({ tool: 'shorten_url', input: { redirectUrl: 'javascript:alert(1)' } });
    expect(invalid.status).toBe(400);
    await expect(executeTool('shorten_url', { redirectUrl: 'https://example.org/creator-roadmap' }, { id: ownerId, role: 'guest_contributor' })).rejects.toMatchObject({ status: 403 });
  });

  it('lists only links owned by the authenticated creator', async () => {
    await call('post', '/api/urls').send({ redirectUrl: 'https://example.org/creator-roadmap' });
    const result = await call('post', '/services/ai-assistant/api/tools/execute', otherCookie).send({ tool: 'list_links', input: {} });
    expect(result.status).toBe(200);
    expect(result.body.data.result).toEqual([]);
  });

  it('saves a revision-checked Smart Bio draft without publishing it', async () => {
    const created = await bioService.create(ownerId, 'tool-creator');
    const content = created.draftContent;
    content.profile.name = 'Updated by Assistant';
    const result = await call('post', '/services/ai-assistant/api/tools/execute').send({
      tool: 'update_smart_bio_draft', input: { revision: created.revision, content },
    });
    expect(result.status).toBe(200);
    expect(result.body.data.result.draft.profile.name).toBe('Updated by Assistant');
    expect(result.body.data.result.status).toBe('draft');
    const saved = await BioProfile.findById(created._id);
    expect(saved.draftContent.profile.name).toBe('Updated by Assistant');
    expect(saved.publishedContent).toBeUndefined();
  });

  it('provides focused, revision-checked Smart Bio draft actions without publishing', async () => {
    const created = await bioService.create(ownerId, 'focused-bio-tools');
    const add = await executeTool('add_bio_link', {
      revision: created.revision, title: 'Coding roadmap', url: 'https://example.org/roadmap', description: 'Free learning path', featured: true,
    }, { id: ownerId, role: 'creator' });
    expect(add.risk).toBe('low');
    expect(add.result.draft.blocks).toHaveLength(1);
    expect(add.result.draft.blocks[0]).toMatchObject({ type: 'featured', content: { title: 'Coding roadmap', url: 'https://example.org/roadmap' } });
    const second = await executeTool('add_bio_link', {
      revision: add.result.revision, title: 'Newsletter', url: 'https://example.org/newsletter',
    }, { id: ownerId, role: 'creator' });
    const [roadmap, newsletter] = second.result.draft.blocks;
    const reordered = await executeTool('reorder_bio_links', {
      revision: second.result.revision, blockIds: [newsletter.id, roadmap.id],
    }, { id: ownerId, role: 'creator' });
    expect(reordered.result.draft.blocks.map(block => block.id)).toEqual([newsletter.id, roadmap.id]);

    const template = await executeTool('change_bio_template', {
      revision: reordered.result.revision, templateId: 'developer',
    }, { id: ownerId, role: 'creator' });
    const design = await executeTool('update_bio_design', {
      revision: template.result.revision, appearance: { font: 'mono', layout: 'bento' },
    }, { id: ownerId, role: 'creator' });
    expect(design.result.draft.templateId).toBe('developer');
    expect(design.result.draft.appearance).toMatchObject({ font: 'mono', layout: 'bento' });

    const saved = await BioProfile.findById(created._id).lean();
    expect(saved.draftContent.blocks).toHaveLength(2);
    expect(saved.publishedContent).toBeUndefined();
    await expect(executeTool('add_bio_link', {
      revision: created.revision, title: 'Stale action', url: 'https://example.org/stale',
    }, { id: ownerId, role: 'creator' })).rejects.toMatchObject({ status: 409, code: 'REVISION_CONFLICT' });
  });

  it('creates only paused account-owned DM drafts and reports actual activation checks', async () => {
    const account = await DmConnectedAccount.create({
      ownerId, provider: 'instagram', providerUserId: 'assistant-ig-account', appScopedUserId: 'assistant-ig-app',
      username: 'assistant_creator', accountType: 'Business', accessTokenCiphertext: 'v1.a.b.c',
      tokenIssuedAt: new Date(), tokenExpiresAt: new Date(Date.now() + 86400000), permissions: ['instagram_business_basic'],
    });
    const created = await executeTool('create_dm_workflow', {
      accountId: String(account._id), keywords: ['ROADMAP', 'GUIDE'], matchType: 'contains', responseText: 'Here is the link',
    }, { id: ownerId, role: 'creator' });
    expect(created.result.status).toBe('paused_draft');
    expect((await DmTrigger.findById(created.result.id)).isActive).toBe(false);
    const validation = await executeTool('validate_dm_workflow', { workflowId: created.result.id }, { id: ownerId, role: 'creator' });
    expect(validation.result.ready).toBe(false);
    expect(validation.result.checks).toMatchObject({ messagingPermission: false, webhookSubscribed: false });
    await expect(executeTool('create_dm_workflow', {
      accountId: new mongoose.Types.ObjectId().toString(), keywords: ['ROADMAP'], responseText: 'Here is the link',
    }, { id: ownerId, role: 'creator' })).rejects.toMatchObject({ status: 404 });
  });
});
