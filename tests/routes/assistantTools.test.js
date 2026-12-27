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
const CrmContact = require('../../model/crmContact');
const CrmBrand = require('../../model/crmBrand');
const CrmDeal = require('../../model/crmDeal');
const CrmInvoice = require('../../model/crmInvoice');
const Task = require('../../model/task');
const ResourcePage = require('../../model/resourcePage');
const ContentBrandProfile = require('../../model/contentBrandProfile');
const ContentOs = require('../../model/contentOs');
const AssistantMemory = require('../../model/assistantMemory');
const AssistantIdempotency = require('../../model/assistantIdempotency');
const { AssistantApproval, AssistantExecution } = require('../../model/assistantExecution');
const app = require('../../index');
const { executeTool, requestToolApproval, resolveToolApproval } = require('../../services/assistantToolRegistry');
const { createPage } = require('../../services/creatorPageService');
const { runAgent } = require('../../services/agentHarness');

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
    await Promise.all([CrmContact.deleteMany({ creatorId: ownerId }), CrmBrand.deleteMany({ creatorId: ownerId }), CrmDeal.deleteMany({ creatorId: ownerId }), CrmInvoice.deleteMany({ creatorId: ownerId }), Task.deleteMany({ creatorId: ownerId }), ResourcePage.deleteMany({ userId: ownerId }), ContentBrandProfile.deleteMany({ userId: ownerId }), ContentOs.deleteMany({ userId: ownerId }), AssistantMemory.deleteMany({ actorId: ownerId }), AssistantApproval.deleteMany({ actorId: ownerId }), AssistantExecution.deleteMany({ actorId: ownerId }), AssistantIdempotency.deleteMany({ actorId: ownerId })]);
  });
  afterAll(async () => {
    jest.restoreAllMocks();
    await Url.deleteMany({});
    await BioProfile.deleteMany({ userId: ownerId });
    await DmConnectedAccount.deleteMany({ ownerId });
    await DmTrigger.deleteMany({ creatorId: ownerId });
    await Promise.all([CrmContact.deleteMany({ creatorId: ownerId }), CrmBrand.deleteMany({ creatorId: ownerId }), CrmDeal.deleteMany({ creatorId: ownerId }), CrmInvoice.deleteMany({ creatorId: ownerId }), Task.deleteMany({ creatorId: ownerId }), ResourcePage.deleteMany({ userId: ownerId }), ContentBrandProfile.deleteMany({ userId: ownerId }), ContentOs.deleteMany({ userId: ownerId })]);
    await User.deleteMany({ email: { $in: ['tools-owner@test.example', 'tools-other@test.example'] } });
  });

  it('creates a real short link through the same validated service logic', async () => {
    const result = await call('post', '/services/ai-assistant/api/tools/execute').send({
      tool: 'shorten_url', input: { redirectUrl: 'https://example.org/creator-roadmap', customSlug: 'assistant-roadmap', superLink: true },
    });
    expect(result.status).toBe(200);
    expect(result.body.data.result.link.shortId).toBe('assistant-roadmap');
    expect(result.body.data.result.link.superLink).toBe(true);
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

  it('requires a one-time, owner-bound approval before publishing a resource page', async () => {
    const page = await createPage(ownerId, 'Approval test page');
    await expect(executeTool('publish_resource_page', { pageId: String(page._id) }, { id: ownerId, role: 'creator' })).rejects.toMatchObject({ status: 428, code: 'APPROVAL_REQUIRED' });
    const preview = await requestToolApproval('publish_resource_page', { pageId: String(page._id) }, { id: ownerId, role: 'creator' });
    await expect(resolveToolApproval(preview.approvalId, { id: String((await User.findOne({ email: 'tools-other@test.example' }))._id), role: 'creator' }, 'approve')).rejects.toMatchObject({ status: 404 });
    const completed = await resolveToolApproval(preview.approvalId, { id: ownerId, role: 'creator' }, 'approve');
    expect(completed.status).toBe('executed');
    expect(completed.result.status).toBe('published');
    await expect(resolveToolApproval(preview.approvalId, { id: ownerId, role: 'creator' }, 'approve')).rejects.toMatchObject({ status: 404 });
    const saved = await ResourcePage.findById(page._id);
    expect(saved.status).toBe('published');
  });

  it('keeps persistent assistant memory owner-scoped and editable', async () => {
    const saved = await call('put', '/services/ai-assistant/api/agent/memory').send({ category: 'preference', key: 'Language', value: 'Hinglish' });
    expect(saved.status).toBe(200);
    const own = await call('get', '/services/ai-assistant/api/agent/memory');
    const other = await call('get', '/services/ai-assistant/api/agent/memory', otherCookie);
    expect(own.body.data).toHaveLength(1);
    expect(own.body.data[0].value).toBe('Hinglish');
    expect(other.body.data).toEqual([]);
  });

  it('deduplicates retryable tool actions and rejects key reuse with changed parameters', async () => {
    const input = { name: 'Idempotent creator', email: 'idempotent@example.org' };
    const first = await executeTool('create_contact', input, { id: ownerId, role: 'creator' }, { idempotencyKey: 'test-run:contact:1' });
    const retry = await executeTool('create_contact', input, { id: ownerId, role: 'creator' }, { idempotencyKey: 'test-run:contact:1' });
    expect(retry.deduplicated).toBe(true);
    expect(retry.result.id).toBe(first.result.id);
    expect(await CrmContact.countDocuments({ creatorId: ownerId, email: 'idempotent@example.org' })).toBe(1);
    await expect(executeTool('create_contact', { ...input, name: 'Changed input' }, { id: ownerId, role: 'creator' }, { idempotencyKey: 'test-run:contact:1' })).rejects.toMatchObject({ status: 409 });
  });

  it('fails closed instead of returning template text as an agent response when no provider exists', async () => {
    await expect(runAgent({ actor: { id: ownerId, role: 'creator' }, prompt: 'Shorten https://example.org/guide' })).rejects.toMatchObject({ status: 503, code: 'AI_PROVIDER_UNAVAILABLE' });
    expect(await ResourcePage.countDocuments({ userId: ownerId })).toBe(0);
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

  it('exposes owner-scoped CRM tools, preserves unknown consent and records follow-ups', async () => {
    const company = await executeTool('create_company', { companyName: 'Northstar Studio', category: 'Agency' }, { id: ownerId, role: 'creator' });
    const contact = await executeTool('create_contact', { name: 'Asha Rao', email: 'ASHA@example.org', companyId: company.result.id, tags: ['prospect'] }, { id: ownerId, role: 'creator' });
    expect(contact.result).toMatchObject({ name: 'Asha Rao', email: 'asha@example.org', consent: 'unknown' });
    expect((await CrmContact.findById(contact.result.id)).companyId.toString()).toBe(company.result.id);

    const deal = await executeTool('create_deal', { dealName: 'Q1 social campaign', companyName: 'Northstar Studio', amount: 25000, contactId: contact.result.id, pipelineType: 'agency' }, { id: ownerId, role: 'creator' });
    await executeTool('update_deal_stage', { dealId: deal.result.id, stage: 'qualified', reason: 'Verified by owner' }, { id: ownerId, role: 'creator' });
    const task = await executeTool('create_followup', { title: 'Send campaign outline', dueDate: new Date(Date.now() + 86400000).toISOString(), contactId: contact.result.id, dealId: deal.result.id }, { id: ownerId, role: 'creator' });
    expect((await Task.findById(task.result.id)).crmContactId.toString()).toBe(contact.result.id);
    expect((await CrmDeal.findById(deal.result.id)).stageHistory.at(-1).stage).toBe('qualified');

    const revenue = await executeTool('get_revenue_summary', {}, { id: ownerId, role: 'creator' });
    expect(revenue.result.expectedRevenueByCurrency.INR).toBe(25000);
    expect(revenue.result.receivedPaymentsByCurrency.INR || 0).toBe(0);
    expect(revenue.result.dataSource).toMatch(/Persisted/);
    const other = await executeTool('search_contacts', { q: 'Asha' }, { id: String((await User.findOne({ email: 'tools-other@test.example' }))._id), role: 'creator' });
    expect(other.result).toHaveLength(0);
  });

  it('creates a CRM proposal as a private editable Creator Page draft only', async () => {
    const deal = await CrmDeal.create({ creatorId: ownerId, dealName: 'Campaign proposal', companyName: 'Northstar Studio', amount: 9000, currency: 'INR' });
    const result = await executeTool('create_proposal', { dealId: String(deal._id) }, { id: ownerId, role: 'creator' });
    expect(result.result).toMatchObject({ status: 'draft', published: false, generatedFrom: { amount: 9000, currency: 'INR' } });
    const page = await ResourcePage.findById(result.result.pageId).lean();
    expect(page.status).toBe('draft');
    expect(page.content.content.map(block => block.content?.[0]?.text).join(' ')).toContain('Confirm final terms');
  });

  it('exposes owner-scoped content brand voice tools and persists private content drafts', async () => {
    const profile = await ContentBrandProfile.create({ userId: ownerId, name: 'Educator voice', niche: 'Study skills', voice: { tone: 'Warm', emojiUse: 'light' } });
    const changed = await executeTool('update_brand_voice', { profileId: String(profile._id), voice: { tone: 'Direct and warm' } }, { id: ownerId, role: 'creator' });
    expect(changed.result.voice).toMatchObject({ tone: 'Direct and warm', emojiUse: 'light' });
    await expect(executeTool('update_brand_voice', { profileId: String(profile._id), voice: { tone: 'No access' } }, { id: String((await User.findOne({ email: 'tools-other@test.example' }))._id), role: 'creator' })).rejects.toMatchObject({ status: 404 });
    const draft = await executeTool('save_content_draft', { title: 'Weekly revision plan', platform: 'instagram', type: 'post', scriptDetails: { hook: 'Plan a short weekly review', body: 'Review one topic each day.' } }, { id: ownerId, role: 'creator' });
    const saved = await ContentOs.findById(draft.result.id).lean();
    expect(draft.result).toMatchObject({ status: 'idea', published: false });
    expect(String(saved.userId)).toBe(ownerId);
    expect(saved.scriptDetails.hook).toBe('Plan a short weekly review');
  });
});

test('a repeated QR reuses only the PNG and rechecks the owner and link settings', async () => {
  const { generate_qr_code: qr } = require('../../services/assistantToolRegistry').tools;
  const encode = jest.spyOn(require('qrcode'), 'toDataURL');
  const actorId = new mongoose.Types.ObjectId();
  const input = { shortId: 'reuse-' + actorId };
  const context = { actorId, origin: 'https://example.org' };
  try {
    await Url.create({ ...input, userId: actorId, redirectUrl: 'https://example.org/guide' });
    const first = await qr.execute(input, context);
    await Url.updateOne(input, { $set: { password: 'protected' } });
    const next = await qr.execute(input, context);
    expect(next.dataUrl).toBe(first.dataUrl);
    expect(encode).toHaveBeenCalledTimes(1);
    expect(next.passwordProtected).toBe(true);
    await expect(qr.execute(input, { ...context, actorId: new mongoose.Types.ObjectId() })).rejects.toMatchObject({ status: 404 });
    const other = await qr.execute(input, { ...context, origin: 'https://other.example.org' });
    expect(other.dataUrl).not.toBe(first.dataUrl);
  } finally {
    encode.mockRestore();
    await Url.deleteMany({ userId: actorId });
  }
});
