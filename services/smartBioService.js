const textRules = require('../public/js/bio-text');
const mongoose = require('mongoose');
const crypto = require('crypto');
const BioProfile = require('../model/bioProfile');
const User = require('../model/user');
const { selectTemplate } = require('./bioTemplates');
const { snapshot, parse, isHttpUrl, validateHandle, bioWordLimitIssue, truncateBioWords } = require('../utils/smartBioValidation');

function fail(status, code, message, fields) {
  const error = new Error(message); Object.assign(error, { status, code, fields }); throw error;
}
function requirePersistence() {
  if (process.env.USE_MOCK_DB === 'true' || mongoose.connection.readyState !== 1) fail(503, 'PERSISTENCE_UNAVAILABLE', 'Smart Bio requires a connected MongoDB database. Your changes have not been saved.');
}
function publicOrigin() {
  const raw = process.env.SITE_URL || process.env.BIO_PUBLIC_ORIGIN || process.env.APP_URL || process.env.BASE_URL;
  if (!raw) return process.env.NODE_ENV === 'production' ? null : `http://localhost:${process.env.PORT || 3000}`;
  try {
    const value = new URL(raw);
    if (value.username || value.password || (value.pathname !== '/' && value.pathname !== '') || value.search || value.hash) return null;
    if (process.env.NODE_ENV === 'production' && (value.protocol !== 'https:' || !isHttpUrl(value.origin))) return null;
    if (!['http:', 'https:'].includes(value.protocol)) return null;
    return value.origin;
  } catch { return null; }
}
function blankContent(name = 'Your name', bio = '') {
  return parse(snapshot, { templateId: selectTemplate().id, profile: { name: String(name || 'Your name').trim().slice(0, 100) || 'Your name', bio: textRules.clean(truncateBioWords(bio)) }, blocks: [] });
}
function inheritProfiles(content, profiles) {
  const draft = structuredClone(content);
  if (!draft.profile.socialsConfigured && !draft.profile.socials.length) {
    const normalize = require('./savedProfiles').normalizeProfile;
    draft.profile.socials = [...new Set(profiles.map(normalize).filter(Boolean))].slice(0, 15)
      .map(url => ({ id: crypto.randomUUID(), url }));
  }
  return draft;
}
async function withSharedProfiles(ownerId, doc) {
  if (!doc || doc.draftContent.profile.socialsConfigured || doc.draftContent.profile.socials.length) return doc;
  return { ...doc, draftContent: inheritProfiles(doc.draftContent, await require('./savedProfiles').savedProfiles(ownerId)) };
}
function legacyContent(doc) {
  const content = blankContent(String(doc.name || doc.handle).slice(0, 100), String(doc.bio || '').slice(0, 500));
  const safeImage = value => typeof value === 'string' && isHttpUrl(value) ? value : '';
  content.profile.avatarUrl = safeImage(doc.avatarUrl);
  if (doc._id && typeof doc.avatarUrl === 'string' && doc.avatarUrl.length <= 2800000 && /^data:image\/(png|jpe?g|gif|webp);base64,[a-zA-Z0-9+/=\s]+$/.test(doc.avatarUrl)) content.profile.avatarUrl = `/bio/legacy-avatar/${doc._id}`;
  content.templateId = { dark: 'midnight', neon: 'developer', gradient: 'aurora' }[doc.theme] || 'minimal';
  content.appearance.layout = ['grid', 'cards'].includes(doc.layout) ? doc.layout : 'list';
  if (/^#[0-9a-f]{6}$/i.test(doc.background || '')) content.appearance.background = doc.background;
  content.seo.title = (doc.seo?.title || '').slice(0, 70);
  content.seo.description = (doc.seo?.description || '').slice(0, 180);
  content.blocks = (doc.links || []).slice(0, 60).map(link => ({
    id: String(link._id || crypto.randomUUID()), type: link.featured ? 'featured' : 'link', enabled: link.isEnabled !== false && isHttpUrl(link.url),
    content: { title: String(link.label || 'Link').slice(0, 120), url: isHttpUrl(link.url) ? link.url : '' }, appearance: {},
  }));
  content.profile.socials = (doc.socials || []).filter(s => isHttpUrl(s.url)).slice(0, 15).map(s => ({ id: String(s._id || crypto.randomUUID()), url: s.url }));
  if (doc.contactButton?.url && isHttpUrl(doc.contactButton.url) && content.blocks.length < 60) content.blocks.push({ id: 'legacy-contact', type: 'contact', enabled: true, content: { title: doc.contactButton.label || 'Get in touch', url: doc.contactButton.url }, appearance: {} });
  return parse(snapshot, content);
}
async function migrateLegacy(doc) {
  if (!doc || doc.schemaVersion === 2) return doc;
  const content = legacyContent(doc);
  return await BioProfile.findOneAndUpdate({ _id: doc._id, schemaVersion: { $ne: 2 } }, { $set: { schemaVersion: 2, draftContent: content, publishedContent: content, publishingStatus: 'published', revision: 0, publishedRevision: 0, publishedAt: doc.updatedAt || new Date() } }, { new: true }).lean() || await BioProfile.findById(doc._id).lean();
}
const MAX_PAGES_PER_USER = 25;

async function listOwned(ownerId) {
  requirePersistence();
  const docs = await BioProfile.find({ userId: ownerId }).sort({ createdAt: 1, _id: 1 }).lean();
  const migrated = [];
  for (const doc of docs) migrated.push(await migrateLegacy(doc));
  return migrated.filter(Boolean);
}
async function owned(ownerId, pageId) {
  requirePersistence();
  if (pageId) {
    if (!mongoose.isValidObjectId(pageId)) fail(400, 'INVALID_PAGE_ID', 'Invalid Smart Bio page ID.');
    return migrateLegacy(await BioProfile.findOne({ _id: pageId, userId: ownerId }).lean());
  }
  return migrateLegacy(await BioProfile.findOne({ userId: ownerId }).sort({ createdAt: 1, _id: 1 }).lean());
}
function state(doc) {
  if (!doc) return null;
  const origin = publicOrigin();
  doc.draftContent = parse(snapshot, doc.draftContent);
  return { ...(doc.profileSyncWarning ? {profileSyncWarning:doc.profileSyncWarning} : {}), id: String(doc._id), username: doc.handle, revision: doc.revision, publishedRevision: doc.publishedRevision, hasUnpublishedChanges: JSON.stringify(doc.draftContent) !== JSON.stringify(doc.publishedContent), status: doc.publishingStatus, publishedAt: doc.publishedAt || null, updatedAt: doc.updatedAt, draft: doc.draftContent, publicUrl: origin ? `${origin}/b/${encodeURIComponent(doc.handle)}` : null };
}
async function create(ownerId, rawUsername, initialDraft, templateOptions = {}) {
  requirePersistence();
  try { await BioProfile.init(); } catch { fail(503, 'USERNAME_INDEX_UNAVAILABLE', 'Username registration is unavailable until the site operator repairs the database indexes.'); }
  const check = validateHandle(rawUsername);
  if (!check.valid) fail(400, 'INVALID_USERNAME', check.message);
  const count = await BioProfile.countDocuments({ userId: ownerId });
  if (count >= MAX_PAGES_PER_USER) fail(409, 'PAGE_LIMIT_REACHED', `You can create up to ${MAX_PAGES_PER_USER} Smart Bio pages per account.`);
  const user = await User.findById(ownerId).select('name bio avatar socialProfiles socialProfilesConfigured').lean();
  if (!user) fail(401, 'UNAUTHORIZED', 'Your account was not found. Please sign in again.');
  let content = initialDraft ? parse(snapshot, { ...initialDraft, templateId: initialDraft.templateId || selectTemplate(templateOptions).id }) : blankContent(user.name, user.bio || '');
  const providedDestinations=require('./savedProfiles').bioDestinations(content);
  if (templateOptions.templateId || templateOptions.backgroundDescription) {
    content.templateId = selectTemplate(templateOptions).id;
    content.appearance = {};
  }
  const hasOwnSocials = content.profile.socialsConfigured || content.profile.socials.length > 0;
  if (!hasOwnSocials) {
    const defaults = user.socialProfilesConfigured ? user.socialProfiles || [] : await require('./savedProfiles').savedProfiles(ownerId);
    content = inheritProfiles(content, defaults);
    // Freeze the displayed defaults into this new private draft. Later Settings
    // changes never rewrite it or an already published snapshot.
    if (content.profile.socials.length) content.profile.socialsConfigured = true;
  }
  // Remembering a new block URL must not feed that URL back into this draft as
  // an unreviewed profile icon and make its just-saved version unpublishable.
  if(!content.profile.socials.length && providedDestinations.length)content.profile.socialsConfigured=true;
  if (!initialDraft && isHttpUrl(user.avatar)) content.profile.avatarUrl = user.avatar;
  assertBioWordLimit(content);
  const textIssue = textRules.issue(content);
  if (textIssue) fail(400, "PROFILE_TEXT", textIssue.message, [textIssue]);
  try {
    const doc = await BioProfile.create({ userId: ownerId, handle: check.clean, name: content.profile.name || user.name, schemaVersion: 2, revision: 0, publishingStatus: 'draft', draftContent: content });
    const result=doc.toObject();
    result.profileSyncWarning=await require('./savedProfiles').rememberForDraft(ownerId,providedDestinations);
    return result;
  } catch (error) {
    if (error.code === 11000) fail(409, 'USERNAME_TAKEN', 'This username is already claimed. Choose another handle.');
    throw error;
  }
}
async function mutate(ownerId, revision, updates, pageId) {
  requirePersistence();
  if (updates?.draftContent) {
    assertBioWordLimit(updates.draftContent);
    const textIssue = textRules.issue(updates.draftContent);
    if (textIssue) fail(400, 'PROFILE_TEXT', textIssue.message, [textIssue]);
  }
  if (!Number.isSafeInteger(revision) || revision < 0) fail(400, 'REVISION_REQUIRED', 'A valid page revision is required.');
  const filter = { userId: ownerId, schemaVersion: 2, revision };
  if (pageId) {
    if (!mongoose.isValidObjectId(pageId)) fail(400, 'INVALID_PAGE_ID', 'Invalid Smart Bio page ID.');
    filter._id = pageId;
  }
  const previous = updates.draftContent ? await BioProfile.findOne(filter).select('draftContent.profile.socials.url draftContent.blocks.type draftContent.blocks.content.url draftContent.blocks.content.items.url').lean() : null;
  if(updates.draftContent && !updates.draftContent.profile.socials.length){
    const {bioDestinations}=require('./savedProfiles');
    const known=new Set(bioDestinations(previous?.draftContent));
    if(bioDestinations(updates.draftContent).some(url=>!known.has(url)))updates.draftContent.profile.socialsConfigured=true;
  }
  const doc = await BioProfile.findOneAndUpdate(filter, { $set: updates, $inc: { revision: 1 } }, { new: true, runValidators: true }).lean();
  if (!doc) {
    const existsFilter = pageId ? { _id: pageId, userId: ownerId } : { userId: ownerId };
    if (!await BioProfile.exists(existsFilter)) fail(404, 'NOT_FOUND', 'Create your page first.');
    fail(409, 'REVISION_CONFLICT', 'This page changed in another tab. Download your draft, then reload the latest version.');
  }
  if (updates.draftContent) {
    const {bioDestinations,rememberForDraft}=require('./savedProfiles');
    const known = new Set(bioDestinations(previous?.draftContent));
    doc.profileSyncWarning=await rememberForDraft(ownerId,bioDestinations(doc.draftContent).filter(url => !known.has(url)));
  }
  return doc;
}
function checkPublish(content) {
  parse(snapshot, content);
  assertBioWordLimit(content);
  const textIssue = textRules.issue(content);
  if (textIssue) fail(400, "PROFILE_TEXT", textIssue.message, [textIssue]);
  const errors = [];
  if (!content.profile.name.trim()) errors.push({ path: 'profile.name', message: 'Enter a display name before publishing.' });
  const theme = require('../public/js/bio-renderer').tokens(content);
  const { readablePalette } = require('../public/js/bio-registry');
  if (!readablePalette(theme)) errors.push({ path: 'appearance', message: 'Text and accent colors must contrast at least 4.5:1 against the card and page colors.' });
  const needsUrl = new Set(['link', 'featured', 'contact', 'podcast', 'portfolio', 'product', 'affiliate', 'booking', 'download', 'content', 'youtube', 'spotify']);
  for (const b of content.blocks.filter(b => b.enabled)) {
    const c = b.content;
    if (needsUrl.has(b.type) && !c.url) errors.push({ path: b.id, message: `${b.type}: add a destination URL or hide the block.` });
    if (b.type === 'image' && (!c.imageUrl || !c.alt)) errors.push({ path: b.id, message: 'Image blocks need an image and an image description.' });
    if (['social', 'gallery', 'testimonials', 'faq', 'bento', 'columns', 'updates'].includes(b.type) && !c.items.length) errors.push({ path: b.id, message: `${b.type}: add at least one item.` });
    if (b.type === 'social' && c.items.some(i => !i.url)) errors.push({ path: b.id, message: 'Every social account needs a URL.' });
    if (b.type === 'gallery' && c.items.some(i => !i.imageUrl || !i.alt)) errors.push({ path: b.id, message: 'Every gallery image needs an image URL and description.' });
    if (['faq', 'testimonials'].includes(b.type) && c.items.some(i => !i.title || !i.text)) errors.push({ path: b.id, message: 'Each FAQ or testimonial needs a title and text.' });
    if (b.type === 'updates' && c.items.some(i => !i.title || !i.text)) errors.push({ path: b.id, message: 'Each creator update needs a title and short description.' });
    if (b.type === 'email' && !c.email) errors.push({ path: b.id, message: 'Add an email address.' });
    if (['phone', 'whatsapp'].includes(b.type) && !c.phone) errors.push({ path: b.id, message: 'Add a phone number.' });
    if (b.type === 'whatsapp' && c.phone && !c.phone.startsWith('+')) errors.push({ path: b.id, message: 'Use an international WhatsApp number starting with + and the country code.' });
    if (b.type === 'countdown' && !c.endsAt) errors.push({ path: b.id, message: 'Add a countdown end date with a timezone.' });
    if (['newsletter', 'lead', 'collaboration'].includes(b.type) && !c.consentText) errors.push({ path: b.id, message: 'Lead forms require an explicit consent statement.' });
  }
  if (errors.length) fail(400, 'INCOMPLETE_BLOCKS', 'Complete or hide the highlighted blocks before publishing.', errors);
}
function assertBioWordLimit(content) {
  const issue = bioWordLimitIssue(content);
  if (!issue) return;
  fail(400, 'BIO_WORD_LIMIT', issue.message, [issue]);
}
async function publish(ownerId, revision, pageId) {
  const doc = await owned(ownerId, pageId);
  if (!doc) fail(404, 'NOT_FOUND', 'Create your page first.');
  if (doc.revision !== revision) fail(409, 'REVISION_CONFLICT', 'The saved version changed. Reload before publishing.');
  const displayed = await withSharedProfiles(ownerId, doc);
  if (displayed.draftContent.profile.socials.length !== doc.draftContent.profile.socials.length) {
    fail(409, 'PROFILE_DEFAULTS_UNSAVED', 'Save the displayed shared profiles to your draft before publishing.');
  }
  if (!publicOrigin()) fail(503, 'PUBLIC_ORIGIN_REQUIRED', 'Publishing is unavailable until the site operator configures a real public HTTPS domain.');
  if (process.env.NODE_ENV === 'production' && !process.env.BIO_ANALYTICS_SECRET && !process.env.JWT_SECRET) fail(503, 'ANALYTICS_CONFIG_REQUIRED', 'An analytics secret is required before publishing.');
  checkPublish(doc.draftContent);
  return mutate(ownerId, revision, { publishedContent: doc.draftContent, publishedRevision: revision, publishedAt: new Date(), publishingStatus: 'published' }, pageId);
}
async function publicPage(handle) {
  requirePersistence();
  // Reserved names block new claims. Existing records still resolve through
  // unambiguous public aliases; registered application routes take priority.
  if (typeof handle !== 'string' || !/^[a-z0-9_-]{3,50}$/i.test(handle)) return null;
  const doc = await migrateLegacy(await BioProfile.findOne({ handle: handle.toLowerCase() }).lean());
  return doc?.publishingStatus === 'published' && doc.publishedContent ? doc : null;
}
function destination(doc, token) {
  const parts = token.split('.');
  const id = parts[0]; const itemId = parts[1];
  if (parts.length > 2) return null;
  return require('../public/js/bio-renderer').destination(doc.publishedContent, id, itemId);
}
module.exports = { fail, requirePersistence, publicOrigin, blankContent, inheritProfiles, withSharedProfiles, legacyContent, migrateLegacy, listOwned, owned, state, create, mutate, checkPublish, publish, publicPage, destination, MAX_PAGES_PER_USER };
