const { z } = require('zod');
const mongoose = require('mongoose');
const crypto = require('crypto');
const Url = require('../model/url');
const Upload = require('../model/upload');
const VaultFile = require('../model/vaultFile');
const ResourcePage = require('../model/resourcePage');
const { createPage, saveDraft, publishPage } = require('./creatorPageService');
const bioService = require('./smartBioService');
const { draftInput, snapshot } = require('../utils/smartBioValidation');
const bioRegistry = require('../public/js/bio-registry');
const DmConnectedAccount = require('../model/dmConnectedAccount');
const DmTrigger = require('../model/dmTrigger');
const dmQueueService = require('./dmQueueService');
const CrmContact = require('../model/crmContact');
const CrmBrand = require('../model/crmBrand');
const CrmDeal = require('../model/crmDeal');
const CrmInvoice = require('../model/crmInvoice');
const Task = require('../model/task');
const { buildCrmSummary } = require('../controller/creatorCrmController');
const ContentBrandProfile = require('../model/contentBrandProfile');
const ContentOs = require('../model/contentOs');
const { AssistantExecution, AssistantApproval } = require('../model/assistantExecution');
const AssistantIdempotency = require('../model/assistantIdempotency');

async function ownedContentProfile(profileId, actorId) {
  if (!profileId || !mongoose.isValidObjectId(profileId)) {
    const error = new Error('A valid content brand profile is required.'); error.status = 400; throw error;
  }
  const profile = await ContentBrandProfile.findOne({ _id: profileId, userId: actorId });
  if (!profile) { const error = new Error('Content brand profile not found.'); error.status = 404; throw error; }
  return profile;
}

async function runContentGeneration(mode, input, context) {
  const profile = input.profileId ? await ownedContentProfile(input.profileId, context.actorId) : null;
  const { generateContent } = require('./contentIntelligenceAi');
  return generateContent(mode, { ...input, actorId: context.actorId, profile: profile?.toObject?.() || profile });
}

async function updateBioDraft(actorId, revision, update) {
  const current = await bioService.owned(actorId);
  if (!current) {
    const error = new Error('Create a Smart Bio page before editing it.');
    error.status = 404;
    throw error;
  }
  if (current.revision !== revision) {
    const error = new Error('The Smart Bio draft changed. Reload it before applying this action.');
    error.status = 409;
    error.code = 'REVISION_CONFLICT';
    throw error;
  }
  const content = require('../utils/smartBioValidation').parse(snapshot, current.draftContent);
  const next = update(structuredClone(content));
  const validated = require('../utils/smartBioValidation').parse(snapshot, next);
  return bioService.state(await bioService.mutate(actorId, revision, { draftContent: validated }));
}

// The PNG encodes only the public URL. Always recheck ownership and
// read current password/expiry metadata before looking up the image.
const qrImages = new Map();
async function qrImage(shortUrl) {
  if (qrImages.has(shortUrl)) return qrImages.get(shortUrl);
  const png = await require('qrcode').toDataURL(shortUrl, { type: 'image/png', margin: 2, errorCorrectionLevel: 'M' });
  if (png.length <= 32768) {
    if (qrImages.size >= 128) qrImages.delete(qrImages.keys().next().value);
    qrImages.set(shortUrl, png);
  }
  return png;
}

const tools = {
  shorten_url: {
    description: 'Create an owned short link using CreatorOS URL validation and duplicate checks.',
    risk: 'low',
    input: z.object({
      redirectUrl: z.string().trim().url().max(2048),
      customSlug: z.string().trim().max(50).optional(),
      superLink: z.boolean().optional(),
      title: z.string().trim().max(120).optional(),
    }).strict(),
    execute: async (input, context) => {
      const { createShortLinkForUser } = require('../controller/url');
      return createShortLinkForUser({
        input,
        actor: { id: context.actorId, role: context.role },
        origin: context.origin,
      });
    },
  },
  list_links: {
    description: 'List a small page of the signed-in creator’s own short links.',
    risk: 'read',
    input: z.object({ limit: z.number().int().min(1).max(50).default(20) }).strict(),
    execute: async ({ limit }, context) => {
      const links = await Url.listForUser(context.actorId, { limit, omitVisits: true, cursor: null, includeArchived: false, archivedOnly: false, favoriteOnly: false });
      return links.map(({ shortId, redirectUrl, title, totalClicks, createdAt, expiresAt, archived }) => ({ shortId, redirectUrl, title, totalClicks, createdAt, expiresAt, archived }));
    },
  },
  get_link_analytics: {
    description: 'Retrieve measured click totals and recent click-event summaries for an owned short link.',
    risk: 'read',
    input: z.object({ shortId: z.string().trim().min(1).max(80) }).strict(),
    execute: async ({ shortId }, context) => {
      const link = await Url.findOne({ shortId, userId: context.actorId }).select('shortId title redirectUrl totalClicks visitHistory createdAt expiresAt').lean();
      if (!link) { const error = new Error('Short link not found.'); error.status = 404; throw error; }
      const visits = Array.isArray(link.visitHistory) ? link.visitHistory : [];
      return { shortId: link.shortId, totalClicks: link.totalClicks || 0, createdAt: link.createdAt, expiresAt: link.expiresAt || null, observedEventsIncluded: visits.length, recentEvents: visits.slice(-25).map(event => ({ clickedAt: event.clickedAt, source: event.source || 'direct', country: event.country || null })) };
    },
  },
  generate_qr_code: {
    description: 'Generate a downloadable PNG QR code for an owned short link, respecting its password/expiry behavior.',
    risk: 'read',
    input: z.object({ shortId: z.string().trim().min(1).max(80) }).strict(),
    execute: async ({ shortId }, context) => {
      const link = await Url.findOne({ shortId, userId: context.actorId }).select('shortId password expiresAt').lean();
      if (!link) { const error = new Error('Short link not found.'); error.status = 404; throw error; }
      const origin = String(context.origin || process.env.BASE_URL || process.env.APP_URL || 'https://officialcreatoros.vercel.app').replace(/\/$/, '');
      const shortUrl = `${origin}/u/${encodeURIComponent(link.shortId)}`;
      return { shortId: link.shortId, shortUrl, dataUrl: await qrImage(shortUrl), downloadPath: `/api/urls/qr/${encodeURIComponent(link.shortId)}/download`, passwordProtected: Boolean(link.password), expiresAt: link.expiresAt || null };
    },
  },
  list_files: {
    description: 'List the signed-in creator’s uploaded file metadata and storage usage.',
    risk: 'read',
    input: z.object({ limit: z.number().int().min(1).max(50).default(20) }).strict(),
    execute: async ({ limit }, context) => {
      const [files, total] = await Promise.all([
        Upload.find({ userId: context.actorId }).select('filename url mimetype size folder createdAt').sort({ createdAt: -1 }).limit(limit).lean(),
        Upload.countDocuments({ userId: context.actorId }),
      ]);
      const vaultFiles = await VaultFile.find({ userId: context.actorId }).select('originalName mimetype size visibility downloads createdAt').sort({ createdAt: -1 }).limit(limit).lean();
      return { files, vaultFiles, total: total + await VaultFile.countDocuments({ userId: context.actorId }) };
    },
  },
  list_resource_pages: {
    description: 'List a small page of the signed-in creator’s owned resource pages and publication status.',
    risk: 'read',
    input: z.object({ limit: z.number().int().min(1).max(50).default(20) }).strict(),
    execute: async ({ limit }, context) => ResourcePage.find({ userId: context.actorId }).select('title slug status updatedAt viewCount').sort({ updatedAt: -1 }).limit(limit).lean(),
  },
  create_resource_page: {
    description: 'Create a private, unpublished resource page draft for the signed-in creator.',
    risk: 'low',
    input: z.object({ title: z.string().trim().max(120).default('Untitled resource') }).strict(),
    execute: async ({ title }, context) => {
      const page = await createPage(context.actorId, title);
      return { id: String(page._id), title: page.title, status: page.status, editPath: `/services/creator-pages/pages/${page._id}/edit` };
    },
  },
  suggest_resource_edit: {
    description: 'Suggest a reversible plain-text edit for the creator to review in an owned page editor. Does not save or publish.',
    risk: 'read',
    input: z.object({
      pageId: z.string().refine(mongoose.isValidObjectId),
      target: z.enum(['selection', 'paragraph', 'insert', 'title', 'description', 'body']),
      text: z.string().max(9000),
      instruction: z.string().trim().min(1).max(800),
    }).strict(),
    execute: async ({ pageId, ...input }, context) => {
      if (!await ResourcePage.exists({ _id: pageId, userId: context.actorId })) {
        throw Object.assign(new Error('Resource page not found.'), { status: 404 });
      }
      return require('./aiAssistantService').suggestResourceEdit(input, context.actorId);
    },
  },
  edit_resource_page: {
    description: 'Update an owned resource page draft. Published snapshots remain unchanged until a creator publishes again.',
    risk: 'low',
    input: z.object({ pageId: z.string().refine(mongoose.isValidObjectId), title: z.string().trim().max(120).optional(), description: z.string().max(300).optional(), templateId: z.enum(bioRegistry.templates.map(t => t.id)).optional(), content: z.record(z.string(), z.unknown()).optional() }).strict(),
    execute: async ({ pageId, ...changes }, context) => {
      const page = await saveDraft(context.actorId, pageId, changes);
      if (!page) { const error = new Error('Resource page not found.'); error.status = 404; throw error; }
      return { id: String(page._id), title: page.title, status: page.status, updatedAt: page.updatedAt };
    },
  },
  publish_resource_page: {
    description: 'Publish an owned Creator Page draft as a public page. Requires an exact user approval preview.',
    risk: 'approval_required',
    input: z.object({ pageId: z.string().refine(mongoose.isValidObjectId) }).strict(),
    execute: async ({ pageId }, context) => {
      const page = await ResourcePage.findOne({ _id: pageId, userId: context.actorId });
      if (!page) { const error = new Error('Resource page not found.'); error.status = 404; throw error; }
      const published = await publishPage(page, context.draftVersion);
      return { pageId: String(page._id), title: page.title, status: published.status, publicPath: `/resources/${page.slug}`, publishedAt: published.publishedAt };
    },
  },
  get_smart_bio: {
    description: 'Read the signed-in creator’s Smart Bio draft and publication state.',
    risk: 'read',
    input: z.object({}).strict(),
    execute: async (_input, context) => bioService.state(await bioService.owned(context.actorId)),
  },
  update_smart_bio_draft: {
    description: 'Save an owned Smart Bio draft with optimistic revision checks. This never publishes the page.',
    risk: 'low',
    input: draftInput,
    execute: async (input, context) => {
      const current = await bioService.owned(context.actorId);
      if (!current) {
        const error = new Error('Create a Smart Bio page before editing it.');
        error.status = 404;
        throw error;
      }
      const updated = await bioService.mutate(context.actorId, input.revision, { draftContent: input.content });
      return bioService.state(updated);
    },
  },
  publish_smart_bio: {
    description: 'Publish the current owned Smart Bio draft revision publicly. Requires exact user approval and revision match.',
    risk: 'approval_required',
    input: z.object({ revision: z.number().int().min(0) }).strict(),
    execute: async ({ revision }, context) => {
      const published = await bioService.publish(context.actorId, revision);
      return { status: published.publishingStatus, publishedRevision: published.publishedRevision, handle: published.handle, publicPath: `/b/${published.handle}` };
    },
  },
  add_bio_link: {
    description: 'Add a website or resource link to the signed-in creator’s Smart Bio draft. The public page is unchanged until the creator publishes.',
    risk: 'low',
    input: z.object({ revision: z.number().int().min(0), title: z.string().trim().min(1).max(120), url: z.string().trim().url().max(2048), description: z.string().trim().max(1200).optional().default(''), featured: z.boolean().optional().default(false) }).strict(),
    execute: async ({ revision, title, url, description, featured }, context) => updateBioDraft(context.actorId, revision, content => {
      if (content.blocks.length >= 60) {
        const error = new Error('A Smart Bio page can contain up to 60 blocks.'); error.status = 400; throw error;
      }
      content.blocks.push({ id: crypto.randomUUID(), type: featured ? 'featured' : 'link', enabled: true, content: { title, url, text: description }, appearance: {} });
      return content;
    }),
  },
  reorder_bio_links: {
    description: 'Reorder existing Smart Bio blocks in the signed-in creator’s draft without changing their content or publishing.',
    risk: 'low',
    input: z.object({ revision: z.number().int().min(0), blockIds: z.array(z.string().regex(/^[a-zA-Z0-9_-]{8,64}$/)).min(1).max(60) }).strict().superRefine((value, ctx) => {
      if (new Set(value.blockIds).size !== value.blockIds.length) ctx.addIssue({ code: 'custom', message: 'Block IDs must be unique.' });
    }),
    execute: async ({ revision, blockIds }, context) => updateBioDraft(context.actorId, revision, content => {
      const byId = new Map(content.blocks.map(block => [block.id, block]));
      if (blockIds.some(id => !byId.has(id))) {
        const error = new Error('One or more Smart Bio blocks are no longer available.'); error.status = 400; throw error;
      }
      content.blocks = [...blockIds.map(id => byId.get(id)), ...content.blocks.filter(block => !blockIds.includes(block.id))];
      return content;
    }),
  },
  change_bio_template: {
    description: 'Change the signed-in creator’s Smart Bio draft template while preserving profile, links, blocks and current design overrides.',
    risk: 'low',
    input: z.object({ revision: z.number().int().min(0), templateId: z.enum(bioRegistry.templates.map(template => template.id)) }).strict(),
    execute: async ({ revision, templateId }, context) => updateBioDraft(context.actorId, revision, content => { content.templateId = templateId; return content; }),
  },
  update_bio_design: {
    description: 'Update safe visual settings on the signed-in creator’s Smart Bio draft. Content and published state are preserved.',
    risk: 'low',
    input: z.object({
      revision: z.number().int().min(0),
      appearance: z.object({
        background: z.string().regex(/^#[a-fA-F0-9]{6}$/).optional(), foreground: z.string().regex(/^#[a-fA-F0-9]{6}$/).optional(), accent: z.string().regex(/^#[a-fA-F0-9]{6}$/).optional(), card: z.string().regex(/^#[a-fA-F0-9]{6}$/).optional(),
        font: z.enum(['sans', 'serif', 'mono']).optional(), layout: z.enum(['list', 'grid', 'cards', 'bento', 'editorial']).optional(), header: z.enum(['center', 'left', 'split']).optional(),
      }).strict().refine(value => Object.keys(value).length > 0, 'Choose at least one design setting.'),
    }).strict(),
    execute: async ({ revision, appearance }, context) => updateBioDraft(context.actorId, revision, content => { content.appearance = { ...content.appearance, ...appearance }; return content; }),
  },
  list_connected_accounts: {
    description: 'List the signed-in creator’s connected DM accounts without returning credentials.',
    risk: 'read',
    input: z.object({}).strict(),
    execute: async (_input, context) => DmConnectedAccount.find({ ownerId: context.actorId, status: { $ne: 'disconnected' } })
      .select('provider providerUserId username accountType permissions status tokenExpiresAt webhook healthErrorCode')
      .sort({ createdAt: -1 }).lean(),
  },
  list_dm_workflows: {
    description: 'List the signed-in creator’s saved DM workflows across their own connected accounts.',
    risk: 'read',
    input: z.object({ limit: z.number().int().min(1).max(50).default(20) }).strict(),
    execute: async ({ limit }, context) => DmTrigger.find({ creatorId: context.actorId })
      .select('accountId keyword keywords matchType responseText isActive createdAt updatedAt')
      .sort({ updatedAt: -1 }).limit(limit).lean(),
  },
  create_dm_workflow: {
    description: 'Create a paused, account-scoped Instagram DM keyword draft. This never activates or sends messages.',
    risk: 'low',
    input: z.object({
      accountId: z.string().refine(mongoose.isValidObjectId),
      keywords: z.array(z.string().trim().min(1).max(100)).min(1).max(10),
      matchType: z.enum(['exact', 'contains']).default('contains'),
      responseText: z.string().trim().min(1).max(1000),
    }).strict(),
    execute: async ({ accountId, keywords, matchType, responseText }, context) => {
      const account = await DmConnectedAccount.findOne({ _id: accountId, ownerId: context.actorId, provider: 'instagram', status: 'connected' }).select('_id');
      if (!account) { const error = new Error('Connected Instagram account not found.'); error.status = 404; throw error; }
      const normalized = keywords.map((word) => word.toLowerCase());
      const trigger = await DmTrigger.create({ creatorId: context.actorId, accountId: account._id, keyword: normalized[0], keywords: normalized, matchType, responseText, responseUrl: responseText, isActive: false });
      return { id: String(trigger._id), accountId: String(trigger.accountId), keywords: trigger.keywords, status: 'paused_draft' };
    },
  },
  validate_dm_workflow: {
    description: 'Check account ownership, permissions, expiry and webhook readiness for an owned Instagram workflow. Does not activate it.',
    risk: 'read',
    input: z.object({ workflowId: z.string().refine(mongoose.isValidObjectId) }).strict(),
    execute: async ({ workflowId }, context) => {
      const workflow = await DmTrigger.findOne({ _id: workflowId, creatorId: context.actorId });
      if (!workflow) { const error = new Error('Workflow not found.'); error.status = 404; throw error; }
      const account = await DmConnectedAccount.findOne({ _id: workflow.accountId, ownerId: context.actorId, provider: 'instagram' }).select('status permissions tokenExpiresAt webhook');
      const checks = {
        connected: account?.status === 'connected',
        tokenValid: Boolean(account && account.tokenExpiresAt > new Date()),
        messagingPermission: Boolean(account?.permissions?.includes('instagram_business_manage_messages')),
        webhookSubscribed: Boolean(account?.webhook?.subscribed),
        messagePresent: Boolean(workflow.responseText),
        eligibleForAssistantActivation: !workflow.studio && !require('./dmStudio').blocked(account,'dm'),
      };
      return { workflowId: String(workflow._id), checks, ready: Object.values(checks).every(Boolean), activationRequiresExplicitUserApproval: true };
    },
  },
  activate_dm_workflow: {
    description: 'Activate an owned Instagram DM keyword workflow only after checking account eligibility, token, webhook, permissions and reply content. Requires exact user approval.',
    risk: 'approval_required',
    input: z.object({ workflowId: z.string().refine(mongoose.isValidObjectId) }).strict(),
    execute: async ({ workflowId }, context) => {
      const workflow = await DmTrigger.findOne({ _id: workflowId, creatorId: context.actorId });
      if (!workflow) { const error = new Error('Workflow not found.'); error.status = 404; throw error; }
      const account = await DmConnectedAccount.findOne({ _id: workflow.accountId, ownerId: context.actorId, provider: 'instagram', status: 'connected' });
      if (!account || account.tokenExpiresAt <= new Date() || !account.webhook?.subscribed || !account.permissions?.includes('instagram_business_manage_messages') || !workflow.responseText || !workflow.keyword) {
        const error = new Error('Workflow is not ready: verify connected account, token, subscribed webhook, messaging permission and reply content.'); error.status = 409; throw error;
      }
      if (workflow.studio) throw Object.assign(new Error('Review this workflow in AutoDM.'), { status: 409 });
      const blocked = require('./dmStudio').blocked(account,'dm');
      if (blocked) throw Object.assign(new Error(blocked), { status: 409 });
      const match = { _id: workflow._id, creatorId: context.actorId, updatedAt: context.workflowVersion || workflow.updatedAt };
      if (!await DmTrigger.findOneAndUpdate(match, { $set: { isActive: true, activatedAt: new Date() } })) {
        throw Object.assign(new Error('Workflow changed. Review it again.'), { status: 409 });
      }
      return { workflowId: String(workflow._id), status: 'active', accountId: String(account._id), provider: 'instagram' };
    },
  },
  pause_dm_workflow: {
    description: 'Pause an owned Instagram DM workflow so it stops matching new inbound events.',
    risk: 'low',
    input: z.object({ workflowId: z.string().refine(mongoose.isValidObjectId) }).strict(),
    execute: async ({ workflowId }, context) => {
      const workflow = await DmTrigger.findOneAndUpdate({ _id: workflowId, creatorId: context.actorId }, { $set: { isActive: false } }, { new: true });
      if (!workflow) { const error = new Error('Workflow not found.'); error.status = 404; throw error; }
      return { workflowId: String(workflow._id), status: 'paused' };
    },
  },
  search_contacts: {
    description: 'Search only the signed-in creator’s CRM contacts. Returns contact details relevant to business follow-up, never other accounts.',
    risk: 'read',
    input: z.object({ q: z.string().trim().max(100).optional(), tag: z.string().trim().max(40).optional(), limit: z.number().int().min(1).max(50).default(20) }).strict(),
    execute: async ({ q, tag, limit }, context) => {
      const query = { creatorId: context.actorId };
      if (tag) query.tags = tag.toLowerCase();
      if (q) {
        const regex = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
        query.$or = [{ name: regex }, { email: regex }, { phone: regex }, { jobTitle: regex }, { industry: regex }, { niche: regex }, { tags: regex }];
      }
      return CrmContact.find(query).select('name email phone jobTitle companyId tags leadSource consent.status updatedAt').populate('companyId', 'companyName').sort({ updatedAt: -1 }).limit(limit).lean();
    },
  },
  create_contact: {
    description: 'Create an owner-scoped CRM contact draft. AI-created contacts always start with unknown consent; consent must never be inferred.',
    risk: 'low',
    input: z.object({ name: z.string().trim().min(1).max(150), email: z.string().trim().email().max(254).optional(), phone: z.string().trim().max(40).optional(), jobTitle: z.string().trim().max(120).optional(), companyId: z.string().refine(mongoose.isValidObjectId).optional(), leadSource: z.string().trim().max(120).optional(), tags: z.array(z.string().trim().min(1).max(40)).max(20).optional() }).strict(),
    execute: async (input, context) => {
      const email = input.email?.toLowerCase();
      if (input.companyId && !(await CrmBrand.exists({ _id: input.companyId, creatorId: context.actorId }))) { const error = new Error('Company not found.'); error.status = 404; throw error; }
      if (email && await CrmContact.exists({ creatorId: context.actorId, email })) { const error = new Error('A CRM contact with this email already exists.'); error.status = 409; throw error; }
      const contact = await CrmContact.create({ ...input, email, consent: { status: 'unknown', source: '', capturedAt: null }, creatorId: context.actorId });
      return { id: String(contact._id), name: contact.name, email: contact.email || null, consent: contact.consent.status };
    },
  },
  create_company: {
    description: 'Create a company or brand in the signed-in creator’s CRM.',
    risk: 'low',
    input: z.object({ companyName: z.string().trim().min(1).max(150), category: z.string().trim().max(80).optional(), website: z.string().url().max(500).optional() }).strict(),
    execute: async (input, context) => {
      const existing = await CrmBrand.findOne({ creatorId: context.actorId, companyName: new RegExp(`^${input.companyName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') }).select('_id companyName').lean();
      if (existing) { const error = new Error('This company already exists in the CRM.'); error.status = 409; throw error; }
      const company = await CrmBrand.create({ creatorId: context.actorId, companyName: input.companyName, category: input.category || 'Other', website: input.website || '', status: 'lead' });
      return { id: String(company._id), companyName: company.companyName, status: company.status };
    },
  },
  create_deal: {
    description: 'Create an owner-scoped deal draft with an initial stage record. Amount is expected value, not received revenue.',
    risk: 'low',
    input: z.object({ dealName: z.string().trim().min(1).max(200), companyName: z.string().trim().min(1).max(150), amount: z.number().min(0).max(100000000000).default(0), currency: z.enum(['INR', 'USD', 'EUR', 'GBP', 'AUD', 'CAD']).default('INR'), stage: z.enum(['lead', 'qualified', 'contacted', 'meeting_scheduled', 'proposal_sent', 'negotiation', 'closed_won', 'closed_lost']).default('lead'), pipelineType: z.enum(['agency', 'sponsorship', 'freelance', 'collaboration', 'general']).default('general'), contactId: z.string().refine(mongoose.isValidObjectId).optional(), expectedCloseDate: z.string().datetime().optional(), priority: z.enum(['low', 'medium', 'high', 'urgent']).default('medium') }).strict(),
    execute: async (input, context) => {
      if (input.contactId && !(await CrmContact.exists({ _id: input.contactId, creatorId: context.actorId }))) { const error = new Error('Contact not found.'); error.status = 404; throw error; }
      const deal = await CrmDeal.create({ ...input, creatorId: context.actorId, expectedCloseDate: input.expectedCloseDate || null, stageHistory: [{ stage: input.stage, changedBy: context.actorId, reason: 'Deal created through Creator Assistant' }] });
      return { id: String(deal._id), dealName: deal.dealName, companyName: deal.companyName, stage: deal.stage, expectedAmount: deal.amount, currency: deal.currency };
    },
  },
  update_deal_stage: {
    description: 'Move an owned CRM deal to a stage and append the actual stage transition to its timeline.',
    risk: 'low',
    input: z.object({ dealId: z.string().refine(mongoose.isValidObjectId), stage: z.enum(['lead', 'qualified', 'contacted', 'meeting_scheduled', 'proposal_sent', 'negotiation', 'closed_won', 'closed_lost']), reason: z.string().trim().max(500).optional() }).strict(),
    execute: async ({ dealId, stage, reason }, context) => {
      const current = await CrmDeal.findOne({ _id: dealId, creatorId: context.actorId }).select('stage stageHistory').lean();
      if (!current) { const error = new Error('Deal not found.'); error.status = 404; throw error; }
      if (current.stage === stage) return { dealId, stage, changed: false };
      const changedAt = new Date();
      const history = [];
      if (!current.stageHistory?.length) history.push({ stage: current.stage, changedBy: context.actorId, changedAt, reason: 'First tracked stage; earlier transition history is unavailable.' });
      history.push({ stage, changedBy: context.actorId, changedAt, reason: reason || '' });
      const updated = await CrmDeal.findOneAndUpdate({ _id: dealId, creatorId: context.actorId, stage: current.stage }, { $set: { stage, ...(stage === 'closed_lost' && reason ? { lostReason: reason } : {}) }, $push: { stageHistory: { $each: history } } }, { new: true, runValidators: true });
      if (!updated) { const error = new Error('Deal changed while this action was running. Reload and retry.'); error.status = 409; throw error; }
      return { dealId, stage: updated.stage, changed: true, changedAt };
    },
  },
  create_followup: {
    description: 'Create a real owner-scoped reminder task, optionally linked to an owned CRM contact or deal.',
    risk: 'low',
    input: z.object({ title: z.string().trim().min(1).max(200), dueDate: z.string().datetime(), priority: z.enum(['low', 'medium', 'high', 'urgent']).default('medium'), description: z.string().trim().max(2000).optional(), contactId: z.string().refine(mongoose.isValidObjectId).optional(), dealId: z.string().refine(mongoose.isValidObjectId).optional() }).strict(),
    execute: async ({ title, dueDate, priority, description, contactId, dealId }, context) => {
      if (contactId && !(await CrmContact.exists({ _id: contactId, creatorId: context.actorId }))) { const error = new Error('Contact not found.'); error.status = 404; throw error; }
      if (dealId && !(await CrmDeal.exists({ _id: dealId, creatorId: context.actorId }))) { const error = new Error('Deal not found.'); error.status = 404; throw error; }
      const task = await Task.create({ creatorId: context.actorId, title, description: description || '', category: 'sponsorship', tags: ['crm-follow-up'], dueDate: new Date(dueDate), priority, crmContactId: contactId || null, crmDealId: dealId || null });
      return { id: String(task._id), title: task.title, dueDate: task.dueDate, status: task.status };
    },
  },
  list_pending_tasks: {
    description: 'List the signed-in creator’s incomplete tasks ordered by due date.',
    risk: 'read',
    input: z.object({ limit: z.number().int().min(1).max(50).default(20) }).strict(),
    execute: async ({ limit }, context) => Task.find({ creatorId: context.actorId, isArchived: false, status: { $nin: ['completed', 'cancelled'] } }).sort({ dueDate: 1, createdAt: -1 }).limit(limit).select('title description status priority dueDate crmContactId crmDealId').lean(),
  },
  get_revenue_summary: {
    description: 'Summarize the signed-in creator’s persisted deal and invoice figures, keeping currencies separate and expected amounts distinct from receipts.',
    risk: 'read',
    input: z.object({}).strict(),
    execute: async (_input, context) => {
      const [deals, brands, invoices] = await Promise.all([CrmDeal.find({ creatorId: context.actorId }).lean(), CrmBrand.find({ creatorId: context.actorId }).lean(), CrmInvoice.find({ creatorId: context.actorId }).lean()]);
      const summary = buildCrmSummary(deals, brands, invoices);
      return { expectedRevenueByCurrency: summary.expectedRevenueByCurrency, receivedPaymentsByCurrency: summary.actualRevenueByCurrency, outstandingBalanceByCurrency: summary.outstandingByCurrency, dataSource: 'Persisted CRM deals and invoice payment records' };
    },
  },
  get_pipeline_analytics: {
    description: 'Return actual CRM stage counts, final closed-deal win rate and stale open deals without predicting outcomes.',
    risk: 'read',
    input: z.object({}).strict(),
    execute: async (_input, context) => {
      const deals = await CrmDeal.find({ creatorId: context.actorId }).select('dealName stage amount currency updatedAt pipelineType').lean();
      const stageCounts = {};
      const byCurrency = {};
      for (const deal of deals) {
        stageCounts[deal.stage] = (stageCounts[deal.stage] || 0) + 1;
        if (!['closed_won', 'closed_lost', 'lost'].includes(deal.stage)) byCurrency[deal.currency || 'Unspecified'] = (byCurrency[deal.currency || 'Unspecified'] || 0) + (Number(deal.amount) || 0);
      }
      const closed = deals.filter(deal => ['closed_won', 'closed_lost', 'lost'].includes(deal.stage));
      const staleBefore = Date.now() - 7 * 86400000;
      const staleDeals = deals.filter(deal => !['closed_won', 'closed_lost', 'lost'].includes(deal.stage) && deal.updatedAt && new Date(deal.updatedAt).getTime() < staleBefore).map(({ _id, dealName, stage, updatedAt }) => ({ id: String(_id), dealName, stage, updatedAt }));
      return { dealCount: deals.length, stageCounts, closedDealWinRate: closed.length ? deals.filter(deal => deal.stage === 'closed_won').length / closed.length : null, expectedOpenDealValueByCurrency: byCurrency, staleDeals, staleThresholdDays: 7, metricBasis: 'Current persisted deal stages and last-updated timestamps' };
    },
  },
  create_proposal: {
    description: 'Create an editable, private proposal document draft from actual CRM deal fields. This does not publish or send it.',
    risk: 'low',
    input: z.object({ dealId: z.string().refine(mongoose.isValidObjectId), title: z.string().trim().max(120).optional() }).strict(),
    execute: async ({ dealId, title }, context) => {
      const deal = await CrmDeal.findOne({ _id: dealId, creatorId: context.actorId }).lean();
      if (!deal) { const error = new Error('Deal not found.'); error.status = 404; throw error; }
      const page = await createPage(context.actorId, title || `Proposal for ${deal.companyName}`);
      const money = deal.currency ? new Intl.NumberFormat('en-IN', { style: 'currency', currency: deal.currency, maximumFractionDigits: 2 }).format(Number(deal.amount) || 0) : `Currency not recorded · ${Number(deal.amount) || 0}`;
      const lines = [
        ['heading', 'Proposal overview'], ['paragraph', `Prepared for ${deal.companyName}.`],
        ['heading', 'Scope'], ['paragraph', deal.deliverables || 'Scope and deliverables to be confirmed with the client.'],
        ['heading', 'Commercial terms'], ['paragraph', `Current CRM expected deal value: ${money}. Confirm final terms before sharing.`],
        ['heading', 'Timeline'], ['paragraph', deal.expectedCloseDate ? `Expected close date: ${new Date(deal.expectedCloseDate).toLocaleDateString('en-IN')}. Confirm campaign delivery dates with the client.` : 'Campaign dates to be agreed.'],
        ['heading', 'Next steps'], ['paragraph', 'Confirm deliverables, usage rights, approvals, timeline and payment milestones before publishing or sending this proposal.'],
      ];
      const content = { type: 'doc', content: lines.map(([type, text]) => type === 'heading' ? { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text }] } : { type: 'paragraph', content: [{ type: 'text', text }] }) };
      const draft = await saveDraft(context.actorId, page._id, { title: title || `Proposal for ${deal.companyName}`, description: `Private proposal draft based on CRM deal ${deal.dealName}.`, content });
      return { pageId: String(draft._id), title: draft.title, status: draft.status, editPath: `/services/creator-pages/pages/${draft._id}/edit`, published: false, generatedFrom: { dealId: String(deal._id), amount: deal.amount, currency: deal.currency || null } };
    },
  },
  get_creator_profile: {
    description: 'Read the signed-in creator’s content intelligence profiles and brand voice context.',
    risk: 'read',
    input: z.object({ profileId: z.string().refine(mongoose.isValidObjectId).optional() }).strict(),
    execute: async ({ profileId }, context) => {
      const query = { userId: context.actorId };
      if (profileId) query._id = profileId;
      return ContentBrandProfile.find(query).select('-feedback').sort({ updatedAt: -1 }).limit(profileId ? 1 : 20).lean();
    },
  },
  update_brand_voice: {
    description: 'Update an owned content brand profile’s editable voice guidance; this does not publish anything.',
    risk: 'low',
    input: z.object({ profileId: z.string().refine(mongoose.isValidObjectId), voice: z.object({ tone: z.string().trim().max(120).optional(), description: z.string().trim().max(1000).optional(), sampleCaptions: z.array(z.string().trim().min(1).max(2000)).max(10).optional(), preferredTerms: z.array(z.string().trim().min(1).max(60)).max(30).optional(), prohibitedTerms: z.array(z.string().trim().min(1).max(60)).max(30).optional(), emojiUse: z.enum(['none', 'light', 'regular']).optional() }).strict().refine(value => Object.keys(value).length > 0) }).strict(),
    execute: async ({ profileId, voice }, context) => {
      const changes = Object.fromEntries(Object.entries(voice).map(([key, value]) => [`voice.${key}`, value]));
      const profile = await ContentBrandProfile.findOneAndUpdate({ _id: profileId, userId: context.actorId }, { $set: changes }, { new: true, runValidators: true }).select('-feedback').lean();
      if (!profile) { const error = new Error('Content brand profile not found.'); error.status = 404; throw error; }
      return profile;
    },
  },
  generate_caption: {
    description: 'Generate editable, evidence-labeled caption drafts using an owned brand profile where selected.',
    risk: 'low',
    input: z.object({ prompt: z.string().trim().min(3).max(2000), platform: z.enum(['instagram', 'youtube', 'youtube_shorts', 'linkedin', 'x', 'twitter', 'facebook', 'reddit']).default('instagram'), profileId: z.string().refine(mongoose.isValidObjectId).optional(), language: z.string().trim().max(40).default('English'), tone: z.string().trim().max(120).default('natural'), objective: z.string().trim().max(100).default('engagement') }).strict(),
    execute: async (input, context) => runContentGeneration('caption', input, context),
  },
  research_hashtags: {
    description: 'Suggest topic-relevant tags and keywords using AI inference only; no search-volume or trend claims are returned.',
    risk: 'low',
    input: z.object({ prompt: z.string().trim().min(3).max(2000), platform: z.enum(['instagram', 'youtube', 'youtube_shorts', 'linkedin', 'x', 'twitter', 'facebook', 'reddit']).default('instagram'), profileId: z.string().refine(mongoose.isValidObjectId).optional() }).strict(),
    execute: async (input, context) => {
      const result = await runContentGeneration('caption', input, context);
      return { hashtags: result.result.hashtags, keywords: result.result.keywords, evidence: result.result.hashtagEvidence, guidance: result.result.hashtagGuidance, generatedAt: result.generatedAt };
    },
  },
  generate_hooks: {
    description: 'Generate original, non-clickbait hooks with audience-fit explanations from the selected owned brand profile.',
    risk: 'low',
    input: z.object({ prompt: z.string().trim().min(3).max(2000), platform: z.string().trim().max(40).default('instagram'), profileId: z.string().refine(mongoose.isValidObjectId).optional(), language: z.string().trim().max(40).default('English'), objective: z.string().trim().max(100).default('engagement') }).strict(),
    execute: async (input, context) => runContentGeneration('hook', input, context),
  },
  generate_video_script: {
    description: 'Generate an editable short-form script draft from a prompt and owned brand guidance.',
    risk: 'low',
    input: z.object({ prompt: z.string().trim().min(3).max(2000), platform: z.string().trim().max(40).default('instagram'), profileId: z.string().refine(mongoose.isValidObjectId).optional(), language: z.string().trim().max(40).default('English'), tone: z.string().trim().max(120).default('natural'), objective: z.string().trim().max(100).default('education'), contentType: z.string().trim().max(60).default('short-form video') }).strict(),
    execute: async (input, context) => runContentGeneration('script', input, context),
  },
  save_content_draft: {
    description: 'Save creator-approved content as a private Content OS idea or draft. Never schedules or publishes.',
    risk: 'low',
    input: z.object({ title: z.string().trim().min(1).max(200), description: z.string().max(5000).default(''), platform: z.enum(['instagram', 'youtube', 'youtube_shorts', 'twitter', 'x', 'tiktok', 'linkedin', 'facebook', 'reddit', 'blog', 'general']).default('general'), type: z.enum(['idea', 'script', 'post', 'draft']).default('draft'), tags: z.array(z.string().trim().min(1).max(40)).max(20).default([]), scriptDetails: z.object({ hook: z.string().max(500).optional(), body: z.string().max(6000).optional(), cta: z.string().max(500).optional(), teleprompterNotes: z.string().max(1000).optional(), scenes: z.array(z.object({ seconds: z.number().min(0).max(600), visual: z.string().max(500), voiceover: z.string().max(1000), onScreen: z.string().max(300) }).strict()).max(20).optional() }).strict().optional() }).strict(),
    execute: async (input, context) => {
      const item = await ContentOs.create({ ...input, userId: context.actorId, status: 'idea', aiGenerated: false });
      return { id: String(item._id), title: item.title, status: item.status, published: false };
    },
  },
  calculate_sponsorship_rate: {
    description: 'Calculate an evidence-labeled sponsorship reference or a user-input scenario. Never treats an estimate as agreed or guaranteed income.',
    risk: 'read',
    input: z.object({ market: z.string().trim().min(2).max(5).default('IN'), currency: z.enum(['INR', 'USD', 'GBP', 'EUR']).default('INR'), platform: z.enum(['instagram', 'youtube', 'facebook', 'linkedin', 'x', 'reddit', 'podcast', 'newsletter']).default('instagram'), contentType: z.string().trim().min(1).max(60).default('reel'), followers: z.number().int().min(0).max(1000000000).default(0), deliverables: z.number().int().min(1).max(100).default(1), manualRate: z.number().min(0).max(1000000000).optional(), productionCost: z.number().min(0).max(1000000000).default(0), usageRightsFee: z.number().min(0).max(1000000000).default(0), exclusivityFee: z.number().min(0).max(1000000000).default(0), agencyCommissionPercent: z.number().min(0).max(100).default(0), minimumAcceptableRate: z.number().min(0).max(1000000000).optional() }).strict(),
    execute: async (input) => require('./sponsorshipPricingService').calculateCreatorValuation(input),
  },
  get_worker_health: {
    description: 'Read DM queue and separately hosted worker health without exposing infrastructure credentials.',
    risk: 'read',
    input: z.object({}).strict(),
    execute: async () => dmQueueService.getWorkerHealth(),
  },
  get_agent_task_health: {
    description: 'Inspect whether the assistant BullMQ queue is configured and read current queue counts without exposing Redis credentials.',
    risk: 'read',
    input: z.object({}).strict(),
    execute: async () => require('./assistantTaskQueue').getHealth(),
  },
};

async function executeTool(name, rawInput, actor, options = {}) {
  if (!actor || typeof actor.id !== 'string' || !mongoose.isValidObjectId(actor.id)) {
    const error = new Error('A valid authenticated creator is required.');
    error.status = 401;
    throw error;
  }
  if (actor.role === 'contributor' || actor.role === 'guest_contributor') {
    const error = new Error('Contributor accounts cannot run assistant tools.');
    error.status = 403;
    throw error;
  }
  const tool = tools[name];
  if (!tool) {
    const error = new Error('This assistant action is not available.');
    error.status = 404;
    throw error;
  }
  if (tool.risk === 'approval_required' && options.approved !== true) {
    const error = new Error('This action requires a current user approval preview.'); error.status = 428; error.code = 'APPROVAL_REQUIRED'; throw error;
  }
  const parsed = tool.input.safeParse(rawInput || {});
  if (!parsed.success) {
    const error = new Error(parsed.error.issues[0]?.message || 'Invalid tool input.');
    error.status = 400;
    throw error;
  }
  // CreatorOS has account ownership, but no verified agency workspace boundary yet.
  // Refuse cross-workspace execution instead of treating a claimed workspace id as trust.
  if (actor.workspaceId && String(actor.workspaceId) !== actor.id) {
    const error = new Error('This workspace is not available to the current account.');
    error.status = 403;
    throw error;
  }
  const startedAt = Date.now();
  const inputHash = crypto.createHash('sha256').update(JSON.stringify(parsed.data)).digest('hex');
  let idempotency = null;
  if (options.idempotencyKey) {
    if (typeof options.idempotencyKey !== 'string' || options.idempotencyKey.length > 200) { const error = new Error('Invalid action idempotency key.'); error.status = 400; throw error; }
    try {
      idempotency = await AssistantIdempotency.create({ actorId: actor.id, key: options.idempotencyKey, tool: name, inputHash, expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000) });
    } catch (error) {
      if (error.code !== 11000) throw error;
      const previous = await AssistantIdempotency.findOne({ actorId: actor.id, key: options.idempotencyKey }).select('+result');
      if (!previous || previous.tool !== name || previous.inputHash !== inputHash) { const conflict = new Error('Idempotency key was already used for a different action.'); conflict.status = 409; throw conflict; }
      if (previous.status === 'completed') return { tool: name, risk: tool.risk, result: previous.result, deduplicated: true };
      if (previous.status === 'running') { const conflict = new Error('This action is already in progress.'); conflict.status = 409; throw conflict; }
      previous.status = 'running'; previous.expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000); await previous.save(); idempotency = previous;
    }
  }
  try {
    const result = await tool.execute(parsed.data, { draftVersion: options.draftVersion, workflowVersion: options.workflowVersion, actorId: actor.id, role: actor.role, origin: options.origin || process.env.BASE_URL || process.env.APP_URL || null });
    if (idempotency) { idempotency.status = 'completed'; idempotency.result = result; await idempotency.save(); }
    await AssistantExecution.create({ actorId: actor.id, tool: name, risk: tool.risk, status: 'succeeded', inputHash, durationMs: Date.now() - startedAt }).catch(() => {});
    return { tool: name, risk: tool.risk, result };
  } catch (error) {
    if (idempotency) { idempotency.status = 'failed'; await idempotency.save().catch(() => {}); }
    await AssistantExecution.create({ actorId: actor.id, tool: name, risk: tool.risk, status: 'failed', inputHash, durationMs: Date.now() - startedAt, errorCode: error.code || `HTTP_${error.status || 500}` }).catch(() => {});
    throw error;
  }
}

function discoverTools() {
  return Object.entries(tools).map(([name, tool]) => ({ name, description: tool.description, risk: tool.risk, requiresApproval: tool.risk === 'approval_required' }));
}

async function requestToolApproval(name, rawInput, actor) {
  if (!actor || !mongoose.isValidObjectId(actor.id)) { const error = new Error('A valid authenticated creator is required.'); error.status = 401; throw error; }
  if (actor.role === 'contributor' || actor.role === 'guest_contributor' || (actor.workspaceId && String(actor.workspaceId) !== String(actor.id))) { const error = new Error('This account cannot approve actions in the requested workspace.'); error.status = 403; throw error; }
  const tool = tools[name];
  if (!tool || tool.risk !== 'approval_required') { const error = new Error('This action does not use the approval flow.'); error.status = 400; throw error; }
  const parsed = tool.input.safeParse(rawInput || {});
  if (!parsed.success) { const error = new Error(parsed.error.issues[0]?.message || 'Invalid tool input.'); error.status = 400; throw error; }
  if (name === 'publish_resource_page') {
    const page = await ResourcePage.findOne({ _id: parsed.data.pageId, userId: actor.id });
    if (!page) throw Object.assign(new Error('Resource page not found.'), { status: 404 });
    parsed.data.draftVersion = page.draftVersion || 0;
  }
  const serialized = JSON.stringify(parsed.data);
  const inputHash = crypto.createHash('sha256').update(serialized).digest('hex');
  const approval = await AssistantApproval.create({ actorId: actor.id, tool: name, input: parsed.data, inputHash, expiresAt: new Date(Date.now() + 10 * 60 * 1000) });
  await AssistantExecution.create({ actorId: actor.id, tool: name, risk: tool.risk, status: 'approval_pending', inputHash, durationMs: 0 });
  return { approvalId: String(approval._id), tool: name, input: parsed.data, inputHash, expiresAt: approval.expiresAt };
}

async function resolveToolApproval(approvalId, actor, decision) {
  if (!mongoose.isValidObjectId(approvalId) || !mongoose.isValidObjectId(actor?.id)) { const error = new Error('Invalid approval request.'); error.status = 400; throw error; }
  if (actor.role === 'contributor' || actor.role === 'guest_contributor' || (actor.workspaceId && String(actor.workspaceId) !== String(actor.id))) { const error = new Error('This account cannot approve actions in the requested workspace.'); error.status = 403; throw error; }
  if (!['approve', 'reject'].includes(decision)) { const error = new Error('Choose approve or reject.'); error.status = 400; throw error; }
  const approval = await AssistantApproval.findOne({ _id: approvalId, actorId: actor.id, status: 'pending', expiresAt: { $gt: new Date() } }).select('+input +inputHash');
  if (!approval) { const error = new Error('Approval is missing, expired, or already resolved.'); error.status = 404; throw error; }
  if (decision !== 'approve') {
    approval.status = 'rejected'; approval.resolvedAt = new Date(); await approval.save();
    return { status: 'rejected', tool: approval.tool };
  }
  const tool = tools[approval.tool];
  const canonical = JSON.stringify(approval.input);
  const actualHash = crypto.createHash('sha256').update(canonical).digest('hex');
  if (!tool || tool.risk !== 'approval_required' || actualHash !== approval.inputHash) { const error = new Error('The approved action changed or is no longer available.'); error.status = 409; throw error; }
  const claimed = await AssistantApproval.findOneAndUpdate({ _id: approval._id, actorId: actor.id, status: 'pending', expiresAt: { $gt: new Date() }, inputHash: actualHash }, { $set: { status: 'approved', resolvedAt: new Date() } }, { new: true }).select('+input');
  if (!claimed) { const error = new Error('This approval was already used.'); error.status = 409; throw error; }
  const { draftVersion, ...approvedInput } = claimed.input;
  const execution = await executeTool(claimed.tool, approvedInput, actor, { approved: true, draftVersion });
  return { status: 'executed', ...execution };
}

module.exports = { tools, executeTool, discoverTools, requestToolApproval, resolveToolApproval };
