const { savedProfiles } = require('../services/savedProfiles');
const mongoose = require('mongoose');
const { z } = require('zod');
const BioProfile = require('../model/bioProfile');
const Lead = require('../model/bioLead');
const Report = require('../model/bioAbuseReport');
const User = require('../model/user');
const service = require('../services/smartBioService');
const analytics = require('../services/bioAnalyticsService');
const media = require('../services/bioMediaService');
const { draftInput, parse, validateHandle, isHttpUrl } = require('../utils/smartBioValidation');
const { buildPublishedProfileJsonLd } = require('../utils/smartBioSeo');
const { generateSmartSeo } = require('../services/aiSeoService');
const renderer = require('../public/js/bio-renderer');

function ok(res, data, status = 200) { return res.status(status).json({ success: true, data }); }
function noCache(res) { res.set('Cache-Control', 'no-store, max-age=0'); res.set('Vercel-CDN-Cache-Control', 'no-store'); res.set('CDN-Cache-Control', 'no-store'); }
function jsonForHtml(value) { return JSON.stringify(value).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029'); }
function bioHeaders(req, res, next) {
  const preview = /^\/bio(?:\/|$)/.test(req.originalUrl);
  res.set('Content-Security-Policy', `default-src 'self'; script-src 'self' 'nonce-${res.locals.nonce}'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' https: data:; connect-src 'self'; frame-src 'self' https://www.youtube-nocookie.com https://open.spotify.com; frame-ancestors ${preview ? "'self'" : "'none'"}; object-src 'none'; base-uri 'none'; form-action 'self'`);
  res.set('X-Frame-Options', preview ? 'SAMEORIGIN' : 'DENY');
  next();
}
async function editor(req, res) {
  service.requirePersistence();
  const startedAt = performance.now();
  const isNewMode = req.query.new === '1';
  const requestedPageId = typeof req.query.page === 'string' && req.query.page.trim() ? req.query.page.trim() : null;
  const [allDocs, user, suggestions] = await Promise.all([
    service.listOwned(req.user.id),
    req.verifiedAccount ?? User.findById(req.user.id).select('name email bio avatar').lean(),
    savedProfiles(req.user.id),
  ]);
  res.locals.recordServerTiming?.('workspace_data', performance.now() - startedAt);
  const pages = allDocs.map(doc => service.state(doc));
  const page = isNewMode ? null : (requestedPageId ? pages.find(p => p.id === requestedPageId) || null : (pages[0] || null));
  if (!user) service.fail(401, 'UNAUTHORIZED', 'Sign in to edit your page.');
  const displayName = user.name || 'Creator';
  const initials = displayName
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map(part => part[0]?.toUpperCase() || '')
    .join('') || 'C';
  const draft = service.inheritProfiles(page?.draft || service.blankContent(user.name, user.bio || ''), suggestions);
  noCache(res);
  return res.render('bio-studio', {
    bootstrap: jsonForHtml({
      page,
      pages,
      draft,
      savedProfiles: suggestions,
      csrfToken: res.locals.csrfToken,
      origin: service.publicOrigin(),
      mediaAvailable: media.available(),
      customDomainsAvailable: false,
      maxPages: service.MAX_PAGES_PER_USER,
    }),
    section: ['editor', 'blocks', 'templates'].includes(req.path.split('/')[2]) ? req.path.split('/')[2] : 'editor',
    user: { id: req.user.id, name: displayName, email: user.email || '', bio: user.bio || '', avatar: user.avatar || '', initials },
    csrfToken: res.locals.csrfToken,
    activeNav: 'smart-bio',
  });
}
async function listPages(req, res) {
  noCache(res);
  const docs = await service.listOwned(req.user.id);
  return ok(res, docs.map(doc => service.state(doc)));
}
async function getPage(req, res) {
  noCache(res);
  const pageId = typeof req.query.pageId === 'string' && req.query.pageId ? req.query.pageId : undefined;
  return ok(res, service.state(await service.withSharedProfiles(req.user.id, await service.owned(req.user.id, pageId))));
}
async function create(req, res) {
  noCache(res);
  const input = parse(z.object({ username: z.string().max(64), content: z.any().optional(), templateId: z.enum(require('../public/js/bio-registry').templates.map(template => template.id)).optional(), backgroundDescription: z.string().trim().min(1).max(500).optional() }).strict(), req.body);
  return ok(res, service.state(await service.create(req.user.id, input.username, input.content, input)), 201);
}
async function availability(req, res) {
  service.requirePersistence(); noCache(res);
  const checked = validateHandle(req.params.handle);
  if (!checked.valid) return res.json({ success: true, available: false, reason: checked.message });
  const taken = await BioProfile.exists({ handle: checked.clean });
  return res.json({ success: true, available: !taken, handle: checked.clean, reason: taken ? 'This username is already claimed.' : '' });
}
async function draft(req, res) {
  const input = parse(draftInput, req.body);
  const pageId = typeof req.body?.pageId === 'string' && req.body.pageId ? req.body.pageId : undefined;
  await service.owned(req.user.id, pageId);
  const doc = await service.mutate(req.user.id, input.revision, { draftContent: input.content }, pageId);
  noCache(res); return ok(res, service.state(doc));
}
async function publish(req, res) {
  const input = parse(z.object({ revision: z.number().int().min(0), pageId: z.string().max(64).optional(), enableAiSeo: z.boolean().optional() }).strict(), req.body);
  let activeRevision = input.revision;
  let seoApplied = null;
  if (input.enableAiSeo) {
    const ownedDoc = await service.owned(req.user.id, input.pageId);
    const currentDraft = ownedDoc.draftContent || {};
    seoApplied = await generateSmartSeo({ kind: 'smart_bio', data: { ...currentDraft, username: ownedDoc.handle } });
    const nextDraft = {
      ...currentDraft,
      seo: {
        ...(currentDraft.seo || {}),
        title: seoApplied.title.slice(0, 70),
        description: seoApplied.description.slice(0, 180),
        indexable: true,
      },
    };
    const updated = await service.mutate(req.user.id, activeRevision, { draftContent: nextDraft }, input.pageId);
    activeRevision = updated.revision;
  }
  noCache(res);
  const state = service.state(await service.publish(req.user.id, activeRevision, input.pageId));
  return ok(res, seoApplied ? { ...state, seoApplied } : state);
}
async function unpublish(req, res) {
  const input = parse(z.object({ revision: z.number().int().min(0), pageId: z.string().max(64).optional() }).strict(), req.body);
  await service.owned(req.user.id, input.pageId);
  noCache(res); return ok(res, service.state(await service.mutate(req.user.id, input.revision, { publishingStatus: 'unpublished' }, input.pageId)));
}
function publicHtml(req, res, doc, content, preview) {
  noCache(res); res.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  const canonical = service.state(doc).publicUrl || '';
  const robots = preview || !content.seo.indexable ? 'noindex, nofollow' : 'index, follow';
  res.set('X-Robots-Tag', robots);
  if (preview) {
    return res.render('bio-saved-preview', {
      title: content.profile.name,
      previewHtml: renderer.previewDocument(content, { pageId: String(doc._id), username: doc.handle }),
    });
  }
  const profileJsonLd = !preview && content.seo?.indexable !== false
    ? buildPublishedProfileJsonLd(content, canonical, doc.handle)
    : null;
  return res.render('bio-public', { content, canonical, robots, preview, username: doc.handle, profileJsonLd, markup: renderer.render(content, { pageId: String(doc._id), username: doc.handle, csrfToken: res.locals.csrfToken, preview }) });
}
async function publicPage(req, res) {
  bioHeaders(req, res, () => {});
  const doc = await service.publicPage(req.params.handle);
  if (!doc) { noCache(res); res.set('X-Robots-Tag', 'noindex'); return res.status(404).render('bio-not-found'); }
  await analytics.record(req, res, doc._id, 'view');
  return publicHtml(req, res, doc, doc.publishedContent, false);
}
async function preview(req, res) {
  const pageId = typeof req.query.page === 'string' && req.query.page ? req.query.page : (typeof req.query.pageId === 'string' && req.query.pageId ? req.query.pageId : undefined);
  const doc = await service.owned(req.user.id, pageId);
  if (!doc) return res.redirect('/bio');
  const displayed = await service.withSharedProfiles(req.user.id, doc);
  return publicHtml(req, res, doc, displayed.draftContent, true);
}
async function redirect(req, res) {
  service.requirePersistence(); noCache(res);
  const parts = String(req.params.linkId).split('.');
  if (parts.length < 2 || parts.length > 3 || !/^[a-f0-9]{24}$/.test(parts[0]) || parts.slice(1).some(p => !/^[\w-]{8,64}$/.test(p))) service.fail(404, 'NOT_FOUND', 'This link is no longer available.');
  const doc = await service.migrateLegacy(await BioProfile.findById(parts[0]).lean());
  if (!doc || doc.publishingStatus !== 'published') service.fail(404, 'NOT_FOUND', 'This link is no longer available.');
  const token = parts.slice(1).join('.');
  const url = service.destination(doc, token);
  if (!url || (!isHttpUrl(url) && !/^(mailto:[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+|tel:\+?[0-9]{7,24})$/.test(url))) service.fail(404, 'NOT_FOUND', 'This link is no longer available.');
  await analytics.record(req, res, doc._id, 'click', token);
  return require('../services/superLink').redirect(req, res, url, doc.publishedContent.superLink);
}
async function getAnalytics(req, res) {
  const pageId = typeof req.query.pageId === 'string' && req.query.pageId ? req.query.pageId : undefined;
  const doc = await service.owned(req.user.id, pageId);
  if (!doc) service.fail(404, 'NOT_FOUND', 'Create your page first.');
  noCache(res); return ok(res, await analytics.summary(doc._id, req.query));
}
async function exportAnalytics(req, res) {
  const pageId = typeof req.query.pageId === 'string' && req.query.pageId ? req.query.pageId : undefined;
  const doc = await service.owned(req.user.id, pageId);
  if (!doc) service.fail(404, 'NOT_FOUND', 'Create your page first.');
  const data = await analytics.summary(doc._id, req.query);
  const lines = [['date_utc', 'page_views', 'link_clicks'], ...data.daily.map(d => [d.date, d.views, d.clicks])];
  noCache(res); res.attachment(`bio-analytics-${doc.handle}.csv`).type('text/csv');
  return res.send(lines.map(row => row.map(analytics.csvCell).join(',')).join('\r\n'));
}
async function qr(req, res) {
  const pageId = typeof req.query.pageId === 'string' && req.query.pageId ? req.query.pageId : undefined;
  const doc = await service.owned(req.user.id, pageId);
  if (!doc || doc.publishingStatus !== 'published') service.fail(409, 'NOT_PUBLISHED', 'Publish your page before creating a QR code.');
  const url = service.state(doc).publicUrl;
  if (!url) service.fail(503, 'PUBLIC_ORIGIN_REQUIRED', 'Configure your public domain first.');
  const format = req.query.format === 'svg' ? 'svg' : 'png';
  const QR = require('qrcode');
  noCache(res); res.attachment(`bio-${doc.handle}.${format}`).type(format === 'svg' ? 'image/svg+xml' : 'image/png');
  return res.send(format === 'svg' ? await QR.toString(url, { type: 'svg', margin: 2 }) : await QR.toBuffer(url, { type: 'png', width: 768, margin: 2 }));
}
async function upload(req, res) { service.requirePersistence(); noCache(res); return ok(res, await media.storeImage(req.file, req.user.id), 201); }
async function legacyAvatarAccess(req, res, next) {
  service.requirePersistence();
  if (!/^[a-f0-9]{24}$/.test(req.params.pageId)) service.fail(404, 'NOT_FOUND', 'Image not found.');
  const doc = await BioProfile.findById(req.params.pageId).select('avatarUrl userId publishingStatus schemaVersion').lean();
  if (!doc || typeof doc.avatarUrl !== 'string' || doc.avatarUrl.length > 2800000 || !/^data:image\/(png|jpe?g|gif|webp);base64,[a-zA-Z0-9+/=\s]+$/.test(doc.avatarUrl)) service.fail(404, 'NOT_FOUND', 'Image not found.');
  req.bioLegacyImage = doc;
  if (doc.publishingStatus === 'published' || doc.schemaVersion !== 2) return next();
  return require('../middleware/auth').protect(req, res, next);
}
async function legacyAvatar(req, res) {
  const doc = req.bioLegacyImage;
  if (doc.schemaVersion === 2 && doc.publishingStatus !== 'published' && String(doc.userId) !== req.user?.id) service.fail(404, 'NOT_FOUND', 'Image not found.');
  let image;
  try {
    const sharp = require('sharp');
    const buffer = Buffer.from(doc.avatarUrl.slice(doc.avatarUrl.indexOf(',') + 1), 'base64');
    const pipeline = sharp(buffer, { limitInputPixels: 20000000, animated: false });
    const meta = await pipeline.metadata();
    if (!['png', 'jpeg', 'webp', 'gif'].includes(meta.format)) service.fail(404, 'NOT_FOUND', 'Image not found.');
    image = await pipeline.rotate().resize({ width: 512, height: 512, fit: 'inside', withoutEnlargement: true }).webp({ quality: 82 }).toBuffer();
  } catch { service.fail(404, 'NOT_FOUND', 'Image not found.'); }
  noCache(res); return res.type('image/webp').send(image);
}
async function submitLead(req, res) {
  service.requirePersistence(); noCache(res);
  if (!mongoose.isValidObjectId(req.params.pageId)) service.fail(404, 'NOT_FOUND', 'Page not found.');
  const doc = await BioProfile.findOne({ _id: req.params.pageId, publishingStatus: 'published' }).lean();
  const block = doc?.publishedContent?.blocks.find(b => b.id === req.params.blockId && b.enabled && ['newsletter', 'lead', 'collaboration'].includes(b.type));
  if (!block) service.fail(404, 'NOT_FOUND', 'This form is no longer available.');
  if (req.body.website) return ok(res, { message: 'Thank you.' }, 201);
  const input = parse(z.object({ name: z.string().trim().max(100).optional().default(''), email: z.string().trim().email().max(254), message: z.string().trim().max(2000).optional().default(''), consent: z.union([z.literal(true), z.literal('true')]).transform(() => true), _csrf: z.string().optional(), website: z.string().max(100).optional() }).strict(), req.body);
  await Lead.create({ pageId: doc._id, blockId: block.id, name: input.name, email: input.email.toLowerCase(), message: input.message, consent: true, consentText: block.content.consentText });
  if (req.accepts(['html', 'json']) === 'html') return res.status(201).render('bio-message', { title: 'Message received', message: 'Your details were sent to the creator.', back: `/u/${doc.handle}`, csrfToken: res.locals.csrfToken });
  return ok(res, { message: 'Thank you. Your details were sent to the creator.' }, 201);
}
async function leads(req, res) {
  const pageId = typeof req.query.pageId === 'string' && req.query.pageId ? req.query.pageId : undefined;
  const doc = await service.owned(req.user.id, pageId);
  if (!doc) service.fail(404, 'NOT_FOUND', 'Create your page first.');
  const limit = 50;
  const cursor = req.query.before;
  if (cursor !== undefined && (typeof cursor !== 'string' || !/^[a-f0-9]{24}$/.test(cursor))) service.fail(400, 'INVALID_CURSOR', 'Invalid lead cursor.');
  const data = await Lead.find({ pageId: doc._id, ...(cursor ? { _id: { $lt: new mongoose.Types.ObjectId(cursor) } } : {}) }).sort({ _id: -1 }).limit(limit).select('_id blockId name email message consent consentText createdAt').lean();
  noCache(res); return ok(res, { items: data, next: data.length === limit ? String(data[data.length - 1]._id) : null });
}
async function deleteLead(req, res) {
  const pageId = typeof req.query.pageId === 'string' && req.query.pageId ? req.query.pageId : undefined;
  const doc = await service.owned(req.user.id, pageId);
  if (!doc || !mongoose.isValidObjectId(req.params.leadId)) service.fail(404, 'NOT_FOUND', 'Lead not found.');
  const result = await Lead.deleteOne({ _id: req.params.leadId, pageId: doc._id });
  if (!result.deletedCount) service.fail(404, 'NOT_FOUND', 'Lead not found.');
  noCache(res); return ok(res, { deleted: true });
}
async function reportForm(req, res) {
  if (!mongoose.isValidObjectId(req.params.pageId)) service.fail(404, 'NOT_FOUND', 'Page not found.');
  noCache(res); return res.render('bio-report', { pageId: req.params.pageId });
}
async function report(req, res) {
  service.requirePersistence();
  if (!mongoose.isValidObjectId(req.params.pageId) || !await BioProfile.exists({ _id: req.params.pageId, publishingStatus: 'published' })) service.fail(404, 'NOT_FOUND', 'Page not found.');
  const input = parse(z.object({ reason: z.string().trim().min(10).max(1000), _csrf: z.string().optional() }).strict(), req.body);
  await Report.create({ pageId: req.params.pageId, reason: input.reason });
  noCache(res); return res.render('bio-message', { title: 'Report received', message: 'The site operator can review your report. Thank you for helping keep CreatorOS safe.', back: '/', csrfToken: res.locals.csrfToken });
}
// Legacy save URLs remain valid, but now save drafts only. Never mutate User.alias.
async function legacySave(req, res) {
  const old = require('../utils/bioProfileValidation').validateBioProfileInput(req.body);
  if (!old.success) service.fail(400, 'VALIDATION', old.message);
  let doc = await service.owned(req.user.id);
  if (doc && !Number.isSafeInteger(req.body.revision)) service.fail(428, 'REVISION_REQUIRED', 'Include the current revision when saving, or use the Smart Bio editor.');
  if (!doc) doc = await service.create(req.user.id, req.body.handle);
  if (req.body.handle && req.body.handle.toLowerCase() !== doc.handle) service.fail(409, 'IMMUTABLE_USERNAME', 'Your permanent username cannot be changed here.');
  const converted = service.legacyContent({ ...doc, ...old.data, handle: doc.handle });
  const next = parse(require('../utils/smartBioValidation').snapshot, doc.draftContent);
  for (const key of ['name', 'bio', 'avatarUrl']) if (req.body[key] !== undefined) next.profile[key] = converted.profile[key];
  if (req.body.links !== undefined) next.blocks = [...converted.blocks.filter(b => b.type !== 'contact'), ...next.blocks.filter(b => !['link', 'featured'].includes(b.type))];
  if (req.body.contactButton !== undefined) {
    next.blocks = next.blocks.filter(b => b.id !== 'legacy-contact');
    const contact = converted.blocks.find(b => b.id === 'legacy-contact');
    if (contact) next.blocks.push(contact);
  }
  if (req.body.theme !== undefined) next.templateId = converted.templateId;
  if (req.body.layout !== undefined) next.appearance.layout = converted.appearance.layout;
  if (req.body.background !== undefined) next.appearance.background = converted.appearance.background;
  if (req.body.socials !== undefined) next.profile.socials = converted.profile.socials;
  if (req.body.seoTitle !== undefined) next.seo.title = req.body.seoTitle;
  if (req.body.seoDescription !== undefined) next.seo.description = req.body.seoDescription;
  parse(require('../utils/smartBioValidation').snapshot, next);
  const updated = await service.mutate(req.user.id, Number.isSafeInteger(req.body.revision) ? req.body.revision : doc.revision, { draftContent: next });
  noCache(res); return ok(res, { ...service.state(updated), handle: updated.handle, theme: req.body.theme, layout: req.body.layout, links: old.data.links });
}
module.exports = { bioHeaders, editor, listPages, getPage, create, availability, draft, publish, unpublish, publicPage, preview, redirect, getAnalytics, exportAnalytics, qr, upload, legacyAvatarAccess, legacyAvatar, submitLead, leads, deleteLead, reportForm, report, legacySave };
