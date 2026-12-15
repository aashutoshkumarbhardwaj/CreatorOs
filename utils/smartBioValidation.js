const { z } = require('zod');
const net = require('net');
const { isPrivateIP } = require('./ssrf');
const registry = require('../public/js/bio-registry');

const RESERVED_HANDLES = new Set(['admin', 'login', 'signup', 'dashboard', 'bio', 'api', 'services', 'invites', 'logout', 'settings', 'profile', 'health', 'metrics', 'docs', 'auth', 'billing', 'domain', 'suggestions', 'analytics', 'instagram', 'sponsors', 'content', 'urls', 'ai', 'css', 'js', 'images', 'public', 'support', 'help', 'terms', 'privacy', 'about', 'contact', 'home', 'u', 'b', 'r', 'assets', 'uploads', 'robots', 'sitemap', 'editor', 'appearance', 'templates', 'preview']);
function validateHandle(value) {
  if (typeof value !== 'string') return { valid: false, message: 'Username is required' };
  const clean = value.trim().toLowerCase().replace(/^@/, '');
  if (!/^[a-z0-9_-]{3,30}$/.test(clean)) return { valid: false, message: 'Username must be 3–30 letters, numbers, hyphens, or underscores' };
  if (RESERVED_HANDLES.has(clean)) return { valid: false, message: 'This username is reserved' };
  return { valid: true, clean };
}
function isHttpUrl(value) {
  try {
    if (typeof value !== 'string' || value.length > 2048 || /[\u0000-\u0020\\]/.test(value)) return false;
    const u = new URL(value);
    const host = u.hostname.replace(/^\[|\]$/g, '').replace(/\.$/, '').toLowerCase();
    return ['http:', 'https:'].includes(u.protocol) && !u.username && !u.password && !!host && host.includes('.') && host !== 'localhost' && !host.endsWith('.localhost') && !host.endsWith('.local') && !(net.isIP(host) && isPrivateIP(host));
  } catch { return false; }
}
const str = (n) => z.string().trim().max(n).default('');
const url = z.string().trim().max(2048).refine(v => !v || isHttpUrl(v), 'Use a public HTTP or HTTPS URL').default('');
const image = z.string().trim().max(2048).refine(v => !v || isHttpUrl(v) || /^\/bio-media\/[a-f0-9-]+\.webp$/.test(v) || /^\/bio\/legacy-avatar\/[a-f0-9]{24}$/.test(v), 'Use an uploaded image or a public HTTP(S) image URL').default('');
const id = z.string().regex(/^[a-zA-Z0-9_-]{8,64}$/);
const color = z.string().regex(/^#[a-fA-F0-9]{6}$/);
const item = z.object({ id, title: str(120), text: str(1200), url, imageUrl: image, alt: str(160), price: str(60) }).strict();
const content = z.object({
  title: str(120), text: str(4000), url, imageUrl: image, alt: str(160), price: str(60),
  email: z.string().max(254).refine(v => !v || /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(v), 'Use a valid email').default(''),
  phone: z.string().max(24).refine(v => !v || (/^\+?[0-9 ()-]{7,24}$/.test(v) && v.replace(/\D/g, '').length >= 7 && v.replace(/\D/g, '').length <= 15), 'Use a valid phone number with 7–15 digits').default(''),
  endsAt: z.string().max(40).refine(v => !v || (!Number.isNaN(Date.parse(v)) && /(?:Z|[+-]\d\d:\d\d)$/.test(v)), 'Use an ISO date including a timezone').default(''),
  size: z.number().int().min(8).max(160).default(32), consentText: str(300), items: z.array(item).max(12).default([]),
}).strict();
const block = z.object({ id, type: z.enum(Object.keys(registry.blocks)), enabled: z.boolean().default(true), content, appearance: z.object({ span: z.enum(['normal', 'wide']).default('normal') }).strict().default({}) }).strict().superRefine((b, ctx) => {
  const seen = new Set();
  for (const i of b.content.items) { if (seen.has(i.id)) ctx.addIssue({ code: 'custom', message: 'Item IDs must be unique' }); seen.add(i.id); }
});
const appearance = z.object({
  backgroundType: z.enum(['solid', 'gradient', 'image', 'animated']).optional(),
  background: color.optional(), gradientEnd: color.optional(), foreground: color.optional(), accent: color.optional(), card: color.optional(),
  backgroundImage: image.optional(), overlay: z.number().min(0).max(0.85).optional(),
  font: z.enum(['sans', 'serif', 'mono']).optional(), fontSize: z.number().int().min(14).max(24).optional(),
  radius: z.number().int().min(0).max(40).optional(), gap: z.number().int().min(4).max(48).optional(),
  padding: z.number().int().min(12).max(48).optional(), width: z.number().int().min(320).max(1100).optional(),
  shadow: z.enum(['none', 'hard', 'soft']).optional(), border: z.boolean().optional(), glass: z.boolean().optional(),
  header: z.enum(['center', 'left', 'split']).optional(), avatarShape: z.enum(['circle', 'square', 'rounded']).optional(),
  layout: z.enum(['list', 'grid', 'cards', 'bento', 'editorial']).optional(), iconStyle: z.enum(['label', 'outline', 'filled']).optional(),
}).strict();
const snapshot = z.object({
  profile: z.object({ name: z.string().trim().min(1).max(100), bio: str(500), avatarUrl: image, coverImageUrl: image, profession: str(100), location: str(100), contactEmail: z.string().max(254).refine(v => !v || /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(v), 'Use a valid contact email').default(''), socials: z.array(z.object({ id, url: url.refine(Boolean, 'Social URL is required') }).strict()).max(15).default([]) }).strict(),
  templateId: z.enum(registry.templates.map(t => t.id)).default('minimal'), appearance: appearance.default({}),
  seo: z.object({ title: str(70), description: str(180), imageUrl: image, indexable: z.boolean().default(true) }).strict().default({}),
  blocks: z.array(block).max(60).default([]),
}).strict().superRefine((s, ctx) => {
  const ids = s.blocks.map(b => b.id).concat(s.profile.socials.map(social => social.id));
  if (new Set(ids).size !== ids.length) ctx.addIssue({ code: 'custom', message: 'Block and social IDs must be unique' });
  if (Buffer.byteLength(JSON.stringify(s)) > 180000) ctx.addIssue({ code: 'custom', message: 'Page exceeds the 180 KB content limit' });
});
const draftInput = z.object({ revision: z.number().int().min(0), content: snapshot }).strict();
function parse(schema, value) {
  const result = schema.safeParse(value);
  if (!result.success) {
    const err = new Error('Validation failed'); err.status = 400; err.code = 'VALIDATION';
    err.fields = result.error.issues.map(i => ({ path: i.path.join('.'), message: i.message })); throw err;
  }
  return result.data;
}
module.exports = { validateHandle, RESERVED_HANDLES, isHttpUrl, snapshot, draftInput, parse, id };
