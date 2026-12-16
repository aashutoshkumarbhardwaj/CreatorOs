const { z } = require('zod');
const mongoose = require('mongoose');
const crypto = require('crypto');
const Url = require('../model/url');
const Upload = require('../model/upload');
const VaultFile = require('../model/vaultFile');
const ResourcePage = require('../model/resourcePage');
const { createPage, saveDraft } = require('./creatorPageService');
const bioService = require('./smartBioService');
const { draftInput, snapshot } = require('../utils/smartBioValidation');
const bioRegistry = require('../public/js/bio-registry');
const DmConnectedAccount = require('../model/dmConnectedAccount');
const DmTrigger = require('../model/dmTrigger');
const dmQueueService = require('./dmQueueService');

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

const tools = {
  shorten_url: {
    description: 'Create an owned short link using CreatorOS URL validation and duplicate checks.',
    risk: 'low',
    input: z.object({
      redirectUrl: z.string().trim().url().max(2048),
      customSlug: z.string().trim().max(50).optional(),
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
      const links = await Url.listForUser(context.actorId, { limit, cursor: null, includeArchived: false, archivedOnly: false, favoriteOnly: false });
      return links.map(({ shortId, redirectUrl, title, totalClicks, createdAt, expiresAt, archived }) => ({ shortId, redirectUrl, title, totalClicks, createdAt, expiresAt, archived }));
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
  edit_resource_page: {
    description: 'Update an owned resource page draft. Published snapshots remain unchanged until a creator publishes again.',
    risk: 'low',
    input: z.object({ pageId: z.string().refine(mongoose.isValidObjectId), title: z.string().trim().max(120).optional(), description: z.string().max(300).optional(), content: z.record(z.string(), z.unknown()).optional() }).strict(),
    execute: async ({ pageId, ...changes }, context) => {
      const page = await saveDraft(context.actorId, pageId, changes);
      if (!page) { const error = new Error('Resource page not found.'); error.status = 404; throw error; }
      return { id: String(page._id), title: page.title, status: page.status, updatedAt: page.updatedAt };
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
      };
      return { workflowId: String(workflow._id), checks, ready: Object.values(checks).every(Boolean), activationRequiresExplicitUserApproval: true };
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
  get_worker_health: {
    description: 'Read DM queue and separately hosted worker health without exposing infrastructure credentials.',
    risk: 'read',
    input: z.object({}).strict(),
    execute: async () => dmQueueService.getWorkerHealth(),
  },
};

async function executeTool(name, rawInput, actor) {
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
  const result = await tool.execute(parsed.data, {
    actorId: actor.id,
    role: actor.role,
    origin: process.env.BASE_URL || process.env.APP_URL || null,
  });
  return { tool: name, risk: tool.risk, result };
}

module.exports = { tools, executeTool };
