const { savedProfiles, normalizeProfile } = require('./savedProfiles');
const { MAX_PAGE_WORDS, documentWords, descriptionText } = require('../src/creator-pages/limits');
const { ownerPageWordLimit } = require('./creatorPageEntitlements');
const crypto = require("crypto");
const ResourcePage = require("../model/resourcePage");
const User = require("../model/user");
const { templates } = require("../public/js/bio-registry");

const MAX_CONTENT_CHARS = 200000;
const BLOCK_TYPES = new Set(["doc", "paragraph", "codeBlock", "text", "heading", "bulletList", "orderedList", "listItem", "blockquote", "horizontalRule", "hardBreak", "image", "youtube", "table", "tableRow", "tableCell", "tableHeader", "taskList", "taskItem"]);

function normalizeDocument(value, wordLimit = MAX_PAGE_WORDS) {
  if (!value || typeof value !== "object" || JSON.stringify(value).length > MAX_CONTENT_CHARS) {
    const error = new Error("Page content is missing or too large."); error.status = 400; throw error;
  }
  function clean(node, depth = 0) {
    if (depth > 20 || !node || typeof node !== "object" || !BLOCK_TYPES.has(node.type)) return null;
    const out = { type: node.type };
    if (node.type === "text") {
      out.text = String(node.text || "");
      if (out.text.length > 10000) {
        throw Object.assign(new Error("Split long text into sections of at most 10,000 characters."), { status: 400 });
      }
      if (Array.isArray(node.marks)) out.marks = node.marks.filter(mark => ["bold", "italic", "strike", "code", "link", "highlight", "underline"].includes(mark?.type)).slice(0, 15).map(mark => ({ type: mark.type, ...(mark.type === "link" && /^https?:\/\//i.test(mark.attrs?.href || "") ? { attrs: { href: String(mark.attrs.href).slice(0, 1000) } } : {}) }));
    }
    if (node.type === "orderedList") out.attrs = { start: Math.max(1, Math.min(10000, Number(node.attrs?.start) || 1)) };
    if (node.type === "heading") out.attrs = { level: [1, 2, 3].includes(Number(node.attrs?.level)) ? Number(node.attrs.level) : 2 };
    if (node.type === "image") {
      const src = safeUrl(node.attrs?.src);
      if (!src) return null;
      out.attrs = { src, alt: String(node.attrs?.alt || "").slice(0, 300), title: String(node.attrs?.title || "").slice(0, 200) };
    }
    if (node.type === "youtube") {
      const src = String(node.attrs?.src || "");
      const videoId = src.match(/(?:(?:www\.)?(?:youtube\.com|youtube-nocookie\.com)\/(?:watch\?v=|embed\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/i)?.[1];
      if (!videoId) return null;
      out.attrs = { src: `https://www.youtube-nocookie.com/embed/${videoId}`, width: 640, height: 360 };
    }
    if (["tableCell", "tableHeader"].includes(node.type)) out.attrs = { colspan: Math.max(1, Math.min(10, Number(node.attrs?.colspan) || 1)), rowspan: Math.max(1, Math.min(20, Number(node.attrs?.rowspan) || 1)), colwidth: null };
    if (node.type === "taskItem") out.attrs = { checked: Boolean(node.attrs?.checked) };
    if (Array.isArray(node.content)) {
      if (node.content.length > 500) {
        throw Object.assign(new Error("Use at most 500 blocks per section."), { status: 400 });
      }
      out.content = node.content.map(child => clean(child, depth + 1)).filter(Boolean);
    }
    return out;
  }
  const document = clean(value);
  if (!document || document.type !== "doc") { const error = new Error("Page content format is invalid."); error.status = 400; throw error; }
  if (documentWords(document) > wordLimit) {
    throw Object.assign(new Error(`Page content must be ${wordLimit} words or fewer. Older long drafts may be shortened without growing them.`), { status: 400 });
  }
  return document;
}

function makeSlug(title) {
  const base = String(title || "resource").toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 50) || "resource";
  return `${base}-${crypto.randomBytes(3).toString("hex")}`;
}

async function createPage(userId, title, profile = {}) {
  const existing = await User.findById(userId).select("name alias avatar bio").lean();
  const identity = { name: existing?.name, username: existing?.alias, avatarUrl: existing?.avatar, description: existing?.bio, ...profile };
  const socials = await savedProfiles(userId);
  return ResourcePage.create({ userId, socialsConfigured: true, useSavedProfiles: true, slug: makeSlug(title), title: String(title || "Untitled resource").trim().slice(0, 120), creator: { socials: socials.slice(0, 15), name: String(identity.name || "").slice(0, 80), username: String(identity.username || "").replace(/^@/, "").slice(0, 40), description: String(identity.description || "").slice(0, 300), avatarUrl: safeUrl(identity.avatarUrl), website: safeUrl(identity.website) } });
}

async function saveDraft(userId, id, changes) {
  const update = {};
  const current = await ResourcePage.findOne({ _id:id, userId }).lean();
  if (!current) return null;
  if (changes.useSavedProfiles !== undefined && typeof changes.useSavedProfiles !== 'boolean') throw Object.assign(new Error('Choose whether to use saved profiles.'), {status:400});
  if (changes.useSavedProfiles !== undefined) update.useSavedProfiles = changes.useSavedProfiles;
  if (changes.typography !== undefined) {
    if (!ResourcePage.schema.path("typography").enumValues.includes(changes.typography)) {
      throw Object.assign(new Error("Unknown font."), { status: 400 });
    }
    update.typography = changes.typography;
  }
  if (changes.linksLayout !== undefined) {
    if (!ResourcePage.schema.path("linksLayout").enumValues.includes(changes.linksLayout)) {
      throw Object.assign(new Error("Unknown links layout."), { status: 400 });
    }
    update.linksLayout = changes.linksLayout;
  }
  if (Array.isArray(changes.socialOptions)) {
    if (changes.socialOptions.some(url => String(url || "").trim() && !normalizeProfile(url))) {
      throw Object.assign(new Error("Use up to 15 public HTTPS profile options, without credentials."), { status: 400 });
    }
    const cleanedOptions = [...new Set(changes.socialOptions.map(normalizeProfile).filter(Boolean))].slice(0, 15);
    update.socialOptions = cleanedOptions;
  }
  if (changes.templateId !== undefined) {
    if (!templates.some(t => t.id === changes.templateId)) throw Object.assign(new Error("Unknown page template."), { status: 400 });
    update.templateId = changes.templateId;
  }
  if (typeof changes.title === "string") update.title = changes.title.trim().slice(0, 120) || "Untitled resource";
  if (typeof changes.description === "string") update.description = descriptionText(changes.description);
  if (changes.content) update.content = normalizeDocument(changes.content, Math.max(await ownerPageWordLimit(userId),documentWords(current.content)));
  if (changes.creator && typeof changes.creator === "object") {
    const rawSocials = Array.isArray(changes.creator.socials) ? changes.creator.socials : [];
    if (rawSocials.some(url => String(url || "").trim() && !normalizeProfile(url)) || (changes.creator.website && !normalizeProfile(changes.creator.website))) {
      throw Object.assign(new Error("Use up to 15 public HTTPS social profiles and a public HTTPS website, without credentials."), { status: 400 });
    }
    const cleanedSocials = [...new Set(rawSocials.map(normalizeProfile).filter(Boolean))].slice(0, 15);
    const cleanedWebsite = changes.creator.website ? normalizeProfile(changes.creator.website) : '';
    update.socialsConfigured = true;
    if (changes.useSavedProfiles === undefined) update.useSavedProfiles = false;
    update.creator = {
      name: String(changes.creator.name || "").slice(0, 80),
      username: String(changes.creator.username || "").replace(/^@/, "").slice(0, 40),
      description: String(changes.creator.description || "").slice(0, 300),
      socials: cleanedSocials,
      avatarUrl: safeUrl(changes.creator.avatarUrl),
      website: cleanedWebsite,
    };
  }
  const query = { _id: id, userId };
  query.draftVersion = versionMatch(changes.draftVersion === undefined ? current.draftVersion || 0 : changes.draftVersion);
  const saved = await ResourcePage.findOneAndUpdate(query, { $set: update, $inc: { draftVersion: 1 } }, { new: true, runValidators: true });
  if (saved) {
    const {pageDestinations}=require('./savedProfiles');
    const known = new Set(pageDestinations(current));
    const selected=update.creator ? [...(!update.useSavedProfiles ? update.creator.socials : []),update.creator.website] : [];
    const warning=await require('./savedProfiles').rememberForDraft(userId, [...(update.socialOptions || []),...selected,...pageDestinations({content:update.content})].filter(url => url && !known.has(url)));
    if (warning) return {...saved.toObject(),profileSyncWarning:warning};
  }
  return saved;
}

function versionMatch(version) {
  if (!Number.isSafeInteger(version) || version < 0) throw Object.assign(new Error('Invalid revision.'), { status: 400 });
  return version === 0 ? { $in: [0, null] } : version;
}

async function publishPage(page, version = page.draftVersion || 0, extraSet = {}) {
  normalizeDocument(page.content, await ownerPageWordLimit(page.userId));
  descriptionText(page.description || "");
  const socials=page.creator?.socials || [];
  if (socials.some(url=>!normalizeProfile(url)) || (page.creator?.website && !normalizeProfile(page.creator.website))) {
    throw Object.assign(new Error('Review the public HTTPS profile links before publishing.'), {status:400});
  }
  const inherited=page.useSavedProfiles === true || (page.useSavedProfiles === undefined && !socials.length && !page.creator?.website);
  if (inherited && JSON.stringify(socials.map(normalizeProfile)) !== JSON.stringify((await savedProfiles(page.userId)).slice(0,15))) {
    throw Object.assign(new Error('Saved profiles changed. Reopen the page, review its icons and save before publishing.'), {status:409});
  }
  const published = await ResourcePage.findOneAndUpdate(
    { _id: page._id, userId: page.userId, draftVersion: versionMatch(version) },
    { $set: { ...extraSet, publishedContent: pageSnapshot(page), publishedAt: new Date(), status: "published" } },
    { new: true, runValidators: true }
  );
  if (!published) throw Object.assign(new Error("Page changed. Review the latest draft."), { status: 409 });
  return published;
}

function safeUrl(input) {
  const value = String(input || "").trim();
  if (!value) return "";
  if (/^\/resources\/files\/[A-Za-z0-9_-]{20,80}$/.test(value)) return value;
  try { const parsed = new URL(value); return parsed.protocol === "https:" ? value.slice(0, 500) : ""; } catch { return ""; }
}

function pageSnapshot(page) {
  return { title: page.title, description: page.description, typography: page.typography || "theme", linksLayout: page.linksLayout || "vertical", templateId: page.templateId || "aurora",
    seo: page.seo?.toObject ? page.seo.toObject() : (page.seo || undefined),
    creator: page.creator?.toObject ? page.creator.toObject() : page.creator, content: page.content };
}

module.exports = { publishPage, normalizeDocument, makeSlug, createPage, saveDraft, pageSnapshot, templates };
