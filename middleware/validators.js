const { z } = require('zod');
const parseAlias = require('../public/js/titli-alias');
const { wantsHtml } = require('../utils/requestType');
const contentWorkspace = require('../services/contentWorkspaceService');

const signupSchema = z.object({
  name: z.string().trim().min(1, 'Name is required'),
  email: z.string().trim().toLowerCase().email('Invalid email format'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
});

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Invalid email format'),
  password: z.string().min(1, 'Password is required'),
  allowUnverifiedLogin: z.string().optional(),
  remember: z.union([z.boolean(), z.string(), z.number()]).optional(),
});

// Guest contributor login creates a session without creator credentials.
const contributorLoginSchema = z.object({}).passthrough();

const resendVerificationSchema = z.object({
  email: z.string().trim().toLowerCase().email('Invalid email format'),
});

const collaborationInviteSchema = z.object({
  email: z.string().email('Invalid email format'),
  projectName: z.string().optional(),
  message: z.string().optional(),
});

const collaborationAcceptSchema = z.object({
  inviteToken: z.string().min(1, 'Invite token is required'),
});

const urlShortenSchema = z.object({
  redirectUrl: z.string().url('A valid HTTP or HTTPS URL is required').optional(),
  url: z.string().url('A valid HTTP or HTTPS URL is required').optional(),
  title: z.string().trim().max(200, 'Title must be at most 200 characters').optional(),
  customSlug: z.string().max(100).transform((value, ctx) => {
    const parsed = parseAlias(value);
    if (parsed.error) {
      ctx.addIssue({ code: 'custom', message: parsed.error });
      return z.NEVER;
    }
    return parsed.alias;
  }).optional(),
  campaignName: z.string().optional(),
  qrFgColor: z.string().regex(/^#([0-9A-Fa-f]{3}|[0-9A-Fa-f]{6})$/, 'Invalid qrFgColor hex value').optional(),
  qrBgColor: z.string().regex(/^#([0-9A-Fa-f]{3}|[0-9A-Fa-f]{6})$/, 'Invalid qrBgColor hex value').optional(),
  tag: z.enum(['active', 'social', 'campaign', 'general']).optional().or(z.literal('')),
  tags: z.array(z.string().trim().min(1).max(30)).max(10).optional(),
  utmSource: z.string().trim().max(100).optional().or(z.literal('')),
  utmMedium: z.string().trim().max(100).optional().or(z.literal('')),
  utmCampaign: z.string().trim().max(100).optional().or(z.literal('')),
  expiresAt: z.string().datetime({ offset: true, message: 'Invalid expiration date' })
    .refine(value => new Date(value) > new Date(), 'Expiration date must be in the future')
    .optional().nullable().or(z.literal('')),
  // bcrypt only uses the first 72 UTF-8 bytes; reject silent truncation.
  password: z.string().min(4, 'Password must be at least 4 characters')
    .refine(value => Buffer.byteLength(value, 'utf8') <= 72, 'Password must be at most 72 bytes')
    .optional().or(z.literal('')),
  force: z.boolean().optional(),
  superLink: z.boolean().optional(),
}).refine(data => data.redirectUrl || data.url, {
  message: "A valid HTTP or HTTPS URL is required",
  path: ["redirectUrl"]
});

const urlQRColorsSchema = z.object({
  qrFgColor: z.string().regex(/^#([0-9A-Fa-f]{3}|[0-9A-Fa-f]{6})$/, 'Invalid qrFgColor hex value').optional(),
  qrBgColor: z.string().regex(/^#([0-9A-Fa-f]{3}|[0-9A-Fa-f]{6})$/, 'Invalid qrBgColor hex value').optional(),
});

const urlUpdateSchema = z.object({
  redirectUrl: z.string().url().max(2048).optional(),
  title: z.string().trim().max(200).optional(),
  tag: z.enum(['active', 'social', 'campaign', 'general']).optional(),
  tags: z.array(z.string().trim().min(1).max(30)).max(10).optional(),
  expiresAt: z.string().datetime({ offset: true }).refine(value => new Date(value) > new Date(), 'Expiration date must be in the future').optional().nullable().or(z.literal('')),
  password: z.string().min(4).refine(value => Buffer.byteLength(value, 'utf8') <= 72, 'Password must be at most 72 bytes').optional(),
  removePassword: z.boolean().optional(),
  superLink: z.boolean().optional(),
}).strict().refine(data => Object.keys(data).length > 0, 'Provide at least one field to update');

const suggestionSchema = z.object({
  topic: z.string().trim().min(1, 'Topic is required').max(2000),
  platform: z.enum(['instagram', 'linkedin', 'twitter', 'x', 'threads', 'facebook', 'youtube', 'youtube_shorts', 'tiktok', 'reddit']).optional().default('instagram'),
  tone: z.string().trim().max(80).optional().default('conversational'),
  length: z.enum(['short', 'medium', 'long']).optional().default('medium'),
  language: z.string().trim().max(40).optional().default('english'),
  objective: z.enum(['engagement', 'growth', 'leads', 'sales', 'education', 'personal_brand', 'storytelling', 'community', 'sponsorship']).optional().default('engagement'),
  contentType: z.enum(['reel', 'carousel', 'post', 'video', 'short', 'thread', 'article', 'reddit_post']).optional().default('post'),
  profileId: z.string().regex(/^[a-f\d]{24}$/i).optional(),
  includeEmojis: z.boolean().optional().default(true),
  includeCta: z.boolean().optional().default(true),
});

const updateProfileSchema = z.object({
  name: z.string().min(1, 'Name is required').max(100, 'Name must be at most 100 characters').optional(),
  alias: z.string().min(1, 'Alias is required').max(50, 'Alias must be at most 50 characters').regex(/^[a-zA-Z0-9_-]+$/, 'Alias can only contain letters, numbers, hyphens and underscores').optional(),
  bio: z.string().max(500, 'Bio must be at most 500 characters').optional(),
}).refine((data) => Object.keys(data).length > 0, {
  message: 'At least one profile field is required',
});

const objectIdParamSchema = z.object({
  creatorId: z.string().regex(/^[a-f\d]{24}$/i, 'Invalid creatorId'),
});

const shortIdParamSchema = z.object({
  shortId: z.string().min(1, 'Short ID is required'),
});

const contentOsItemSchema = z.object({
  sponsored: z.boolean().optional(),
  productionChecklist: contentWorkspace.checklist.optional(),
  integrations: contentWorkspace.fields.integrations.optional(),
  deadlineAt: z.string().datetime({offset:true}).optional().nullable().or(z.literal('')),
  platforms: z.array(contentWorkspace.fields.platform).max(12).optional(),
  performance: z.object({views:z.number().min(0).optional(),engagementRate:z.number().min(0).max(100).optional(),clicks:z.number().min(0).optional(),likes:z.number().min(0).optional()}).optional(),
  title: z.string().trim().min(1, 'Title is required').max(200, 'Title must be at most 200 characters'),
  description: z.string().max(5000).optional().or(z.literal('')),
  type: z.enum(['idea', 'script', 'post', 'template', 'draft']).optional(),
  status: z.enum(['idea', 'scripting', 'filming', 'editing', 'ready', 'scheduled', 'published']).optional(),
  platform: z.enum(['instagram', 'youtube', 'youtube_shorts', 'twitter', 'x', 'threads', 'tiktok', 'linkedin', 'facebook', 'reddit', 'blog', 'general']).optional(),
  priority: z.enum(['low', 'medium', 'high', 'urgent']).optional(),
  folderId: z.string().optional().nullable().or(z.literal('')),
  tags: z.union([z.array(z.string()), z.string()]).optional(),
  scriptDetails: z.object({
    hook: z.string().optional(),
    body: z.string().optional(),
    cta: z.string().optional(),
    teleprompterNotes: z.string().optional(),
    scenes: z.array(z.object({ seconds: z.number().min(0).max(600), visual: z.string().max(500), voiceover: z.string().max(1000), onScreen: z.string().max(300) }).strict()).max(20).optional(),
  }).optional(),
  mediaAssets: z.array(z.object({
    url: z.string(),
    type: z.string().optional(),
    name: z.string().optional(),
  })).optional(),
  scheduledAt: z.string().optional().nullable().or(z.literal('')),
  aiGenerated: z.boolean().optional(),
});

const contentOsFolderSchema = z.object({
  name: z.string().trim().min(1, 'Folder name is required').max(100, 'Folder name must be at most 100 characters'),
  color: z.string().regex(/^#([0-9A-Fa-f]{3}|[0-9A-Fa-f]{6})$/, 'Invalid hex color').optional(),
  description: z.string().max(500).optional().or(z.literal('')),
});

const contentOsAiSchema = z.object({
  prompt: z.string().trim().min(1, 'Prompt is required').max(2000),
  mode: z.enum(['idea', 'hook', 'script', 'caption']).optional(),
  niche: z.string().trim().max(100).optional(),
  platform: z.enum(['instagram', 'youtube', 'youtube_shorts', 'twitter', 'x', 'threads', 'tiktok', 'linkedin', 'facebook', 'reddit', 'blog', 'general']).optional(),
  profileId: z.string().regex(/^[a-f\d]{24}$/i).optional(),
  language: z.string().trim().max(40).default('english'),
  tone: z.string().trim().max(80).default('conversational'),
  objective: z.enum(['engagement', 'growth', 'leads', 'sales', 'education', 'personal_brand', 'storytelling', 'community', 'sponsorship']).default('engagement'),
  contentType: z.enum(['reel', 'carousel', 'post', 'video', 'short', 'thread', 'article', 'reddit_post']).default('post'),
}).strict();

const contentVoiceFields = {
  niche: z.string().trim().max(100).optional(),
  targetAudience: z.string().trim().max(500).optional(),
  categories: z.array(z.string().trim().min(1).max(60)).max(20).optional(),
  businessObjective: z.string().trim().max(120).optional(),
  preferredLanguages: z.array(z.string().trim().min(1).max(30)).max(10).optional(),
  voice: z.object({
    tone: z.string().trim().max(120).optional(),
    description: z.string().trim().max(1000).optional(),
    sampleCaptions: z.array(z.string().trim().min(1).max(2000)).max(10).optional(),
    preferredTerms: z.array(z.string().trim().min(1).max(60)).max(30).optional(),
    prohibitedTerms: z.array(z.string().trim().min(1).max(60)).max(30).optional(),
    emojiUse: z.enum(['none', 'light', 'regular']).optional(),
  }).strict().optional(),
  brandedHashtags: z.array(z.string().trim().regex(/^#[\p{L}\p{N}_]+$/u).max(60)).max(10).optional(),
  competitorAccounts: z.array(z.object({ platform: z.string().trim().min(1).max(40), handle: z.string().trim().min(1).max(100) }).strict()).max(20).optional(),
};
const contentBrandProfileCreateSchema = z.object({ name: z.string().trim().min(1).max(80), ...contentVoiceFields }).strict();
const contentBrandProfileUpdateSchema = z.object({ name: z.string().trim().min(1).max(80).optional(), ...contentVoiceFields }).strict().refine(value => Object.keys(value).length > 0, 'Provide at least one profile field to update');
const contentBrandFeedbackSchema = z.object({ feedback: z.string().trim().min(1).max(500) }).strict();
const contentGenerationSchema = z.object({
  topic: z.string().trim().min(1).max(2000),
  platform: z.enum(['instagram', 'youtube', 'youtube_shorts', 'linkedin', 'x', 'twitter', 'facebook', 'reddit', 'tiktok', 'blog', 'general']).default('instagram'),
  tone: z.string().trim().max(80).default('conversational'),
  length: z.enum(['short', 'medium', 'long']).default('medium'),
  language: z.string().trim().max(40).default('english'),
  objective: z.enum(['engagement', 'growth', 'leads', 'sales', 'education', 'personal_brand', 'storytelling', 'community', 'sponsorship']).default('engagement'),
  contentType: z.enum(['reel', 'carousel', 'post', 'video', 'short', 'thread', 'article', 'reddit_post']).default('post'),
  includeEmojis: z.boolean().default(false),
  includeCta: z.boolean().default(true),
  profileId: z.string().regex(/^[a-f\d]{24}$/i).optional(),
}).strict();

function validate(schema, source = 'body', viewName, buildLocals = () => ({})) {
  return (req, res, next) => {
    const result = schema.safeParse(req[source]);
    if (!result.success) {
      const message = result.error.issues?.[0]?.message || "Invalid request data";
      if (wantsHtml(req) && viewName) {
        return res.status(400).render(viewName, {
            ...buildLocals(req),
            error: message,
        });
      }
      return res.status(400).json({ success: false, message, error: message });
    }
    req[source] = result.data;
    next();
  };
}

module.exports = { 
    signupSchema, 
    loginSchema, 
    contributorLoginSchema,
    resendVerificationSchema,
    collaborationInviteSchema,
    collaborationAcceptSchema,
    urlShortenSchema,
    urlQRColorsSchema,
    suggestionSchema,
    updateProfileSchema,
    objectIdParamSchema,
    shortIdParamSchema,
    contentOsItemSchema,
    contentOsFolderSchema,
    contentOsAiSchema,
    contentBrandProfileCreateSchema,
    contentBrandProfileUpdateSchema,
    contentBrandFeedbackSchema,
    contentGenerationSchema,
    validate,
    signupValidator: validate(signupSchema, 'body', 'signup'),
    loginValidator: validate(loginSchema, 'body', 'login', () => ({
        googleAuthConfigured: Boolean(process.env.GOOGLE_CLIENT_ID)
    })),
    contributorLoginValidator: validate(contributorLoginSchema, 'body'),
    resendVerificationValidator: validate(resendVerificationSchema, 'body', 'resend-verification'),
    shortenUrlValidator: validate(urlShortenSchema, 'body'),
    urlUpdateValidator: validate(urlUpdateSchema, 'body'),
    updateQrColorsValidator: validate(urlQRColorsSchema, 'body'),
    inviteCollaboratorValidator: validate(collaborationInviteSchema, 'body'),
    generateSuggestionValidator: validate(suggestionSchema, 'body'),
    contentOsItemValidator: validate(contentOsItemSchema, 'body'),
    contentOsFolderValidator: validate(contentOsFolderSchema, 'body'),
    contentOsAiValidator: validate(contentOsAiSchema, 'body'),
    contentBrandProfileCreateValidator: validate(contentBrandProfileCreateSchema, 'body'),
    contentBrandProfileUpdateValidator: validate(contentBrandProfileUpdateSchema, 'body'),
    contentBrandFeedbackValidator: validate(contentBrandFeedbackSchema, 'body'),
    contentGenerationValidator: validate(contentGenerationSchema, 'body'),
};
