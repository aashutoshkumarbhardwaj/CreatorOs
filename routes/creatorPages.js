const { savedProfiles } = require('../services/savedProfiles');
const express = require("express");
const multer = require("multer");
const fs = require("fs/promises");
const path = require("path");
const crypto = require("crypto");
const mongoose = require("mongoose");
const { protect, preventContributorWrites } = require("../middleware/auth");
const ResourcePage = require("../model/resourcePage");
const readerMarkup = require("../public/js/pages/creator-resource-public");
const VaultFile = require("../model/vaultFile");
const Upload = require("../model/upload");
const User = require("../model/user");
const { aiGenerationLimiter, uploadLimiter } = require("../middleware/rateLimiters");
const { createPage, saveDraft, pageSnapshot, templates } = require("../services/creatorPageService");
const { generateResourcePageDraft } = require("../services/aiAssistantService");
const { generateSmartSeo } = require("../services/aiSeoService");
const { getSiteUrl } = require("../utils/sponsorshipSeo");
const { ownerPageWordLimit } = require('../services/creatorPageEntitlements');
const { MAX_PAGE_SOCIALS } = require('../src/creator-pages/limits');

const router = express.Router();
const publicRouter = express.Router();
const storageRoot = () => path.resolve(process.env.VAULT_STORAGE_PATH || path.join(process.cwd(), "uploads", "vault"));
const USER_STORAGE_QUOTA = 200 * 1024 * 1024;
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 25 * 1024 * 1024, files: 1 } }).single("file");
const run = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

function jsonError(res, status, message) { return res.status(status).json({ success: false, error: { message } }); }
function storedPath(file) {
  const root = storageRoot();
  const destination = path.resolve(root, file.storedFilename);
  if (!destination.startsWith(`${root}${path.sep}`)) { const error = new Error("File path is invalid."); error.status = 404; throw error; }
  return destination;
}
function validFileSignature(file) {
  const b = file.buffer;
  const type = file.mimetype;
  if (type === "audio/wav") return b.subarray(0,4).toString()==='RIFF'&&b.subarray(8,12).toString()==='WAVE';
  if (type === "audio/mp4" || type === "video/mp4") return b.subarray(4,8).toString()==='ftyp'&&['M4A ','isom','mp41','mp42','iso2','avc1'].includes(b.subarray(8,12).toString());
  if (type === "video/webm") return b.subarray(0,4).equals(Buffer.from([26,69,223,163]))&&b.subarray(4,128).includes('webm');
  if (type === "image/gif") return ['GIF87a','GIF89a'].includes(b.subarray(0,6).toString());
  if (type === "application/pdf") return b.subarray(0, 5).toString() === "%PDF-";
  if (type === "image/png") return b.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
  if (type === "image/jpeg") return b[0] === 255 && b[1] === 216 && b[2] === 255;
  if (type === "image/webp") return b.subarray(0, 4).toString() === "RIFF" && b.subarray(8, 12).toString() === "WEBP";
  if (type === "application/zip" || type.startsWith("application/vnd.openxmlformats-officedocument.")) return ["PK\u0003\u0004", "PK\u0005\u0006", "PK\u0007\u0008"].includes(b.subarray(0, 4).toString());
  return false;
}

router.get("/pages/:id/edit", protect, run(async (req, res) => {
  const page = await ResourcePage.findOne({ _id: req.params.id, userId: req.user.id }).lean();
  if (!page) return res.status(404).render("bio-message", { title: "Page not found", message: "This resource page is unavailable.", back: "/file-upload", csrfToken: res.locals.csrfToken });
  const baseDraft = {...pageSnapshot(page),useSavedProfiles:page.useSavedProfiles,socialOptions:page.socialOptions || []};
  const [suggestedSocials, wordLimit] = await Promise.all([savedProfiles(req.user.id), ownerPageWordLimit(req.user.id)]);
  page.useSavedProfiles = typeof page.useSavedProfiles === 'boolean' ? page.useSavedProfiles : !(page.creator?.socials?.length || page.creator?.website);
  if (page.useSavedProfiles) {
    if (page.creator?.website) page.socialOptions=[...new Set([...(page.socialOptions || []),page.creator.website])].slice(0,15);
    page.creator = { ...page.creator, socials: suggestedSocials.slice(0, MAX_PAGE_SOCIALS), website:'' };
  }
  return res.render("creator-page-editor", { title: page.title, page, baseDraft, wordLimit, templates, suggestedSocials, readerMarkup, user: req.user, csrfToken: res.locals.csrfToken });
}));
router.get('/pages/:id/draft', protect, run(async(req,res)=>{
  const page=await ResourcePage.findOne({_id:req.params.id,userId:req.user.id}).select('-publishedContent').lean();
  if (!page) return jsonError(res,404,'Resource page not found. Your local recovery copy has been kept.');
  res.set('Cache-Control','no-store');
  return res.json({success:true,page});
}));
router.get("/pages", protect, run(async (req, res) => {
  const rawLimit = Number.parseInt(req.query?.limit, 10);
  const limit = Number.isFinite(rawLimit) ? Math.min(Math.max(rawLimit, 1), 100) : 50;
  const rawPage = Number.parseInt(req.query?.page, 10);
  const page = Number.isFinite(rawPage) && rawPage > 0 ? rawPage : 1;
  const skip = (page - 1) * limit;
  const [pageRows, fileRows, legacyRows, usage] = await Promise.all([
    ResourcePage.find({ userId: req.user.id }).sort({ updatedAt: -1 }).skip(skip).limit(limit + 1).lean(),
    VaultFile.find({ userId: req.user.id }).sort({ createdAt: -1 }).skip(skip).limit(limit + 1).lean(),
    Upload.find({ userId: req.user.id, folder: { $ne: "smart-bio" } }).select("filename url mimetype size createdAt").sort({ createdAt: -1 }).skip(skip).limit(limit + 1).lean(),
    VaultFile.aggregate([{ $match: { userId: new mongoose.Types.ObjectId(req.user.id) } }, { $group: { _id: null, bytes: { $sum: "$size" } } }]),
  ]);
  const hasMorePages = pageRows.length > limit;
  const hasMoreFiles = fileRows.length > limit;
  const hasMoreLegacyFiles = legacyRows.length > limit;
  const pages = hasMorePages ? pageRows.slice(0, limit) : pageRows;
  const files = hasMoreFiles ? fileRows.slice(0, limit) : fileRows;
  const legacyFiles = hasMoreLegacyFiles ? legacyRows.slice(0, limit) : legacyRows;
  return res.json({
    success: true,
    pages,
    files,
    legacyFiles,
    storage: { used: usage[0]?.bytes || 0, quota: USER_STORAGE_QUOTA },
    pagination: { page, limit, hasMorePages, hasMoreFiles, hasMoreLegacyFiles },
  });
}));
router.post("/pages", protect, preventContributorWrites, run(async (req, res) => {
  const page = await createPage(req.user.id, req.body?.title);
  return res.status(201).json({ success: true, page });
}));
router.post("/ai/draft", protect, preventContributorWrites, aiGenerationLimiter, run(async (req, res) => {
  const draft = await generateResourcePageDraft({ prompt: req.body?.prompt, language: ["English", "Hindi", "Hinglish"].includes(req.body?.language) ? req.body.language : "English", actorId: String(req.user.id) });
  const page = await createPage(req.user.id, draft.title);
  const saved = await saveDraft(req.user.id, page._id, draft);
  return res.status(201).json({ success: true, page: saved });
}));
router.patch("/pages/:id", protect, preventContributorWrites, run(async (req, res) => {
  let page;
  try {
    page = await saveDraft(req.user.id, req.params.id, req.body || {});
  } catch (error) {
    if (error.status === 400) return jsonError(res, 400, error.message);
    throw error;
  }
  if (!page && req.body?.draftVersion !== undefined) {
    const latest=await ResourcePage.findOne({_id:req.params.id,userId:req.user.id}).select('-publishedContent').lean();
    if (!latest) return jsonError(res,404,'Resource page not found. Your local recovery copy has been kept.');
    return res.status(409).json({success:false,error:{message:'This draft changed in another editor. Your local edits are retained for review.'},page:latest});
  }
  if (!page) return jsonError(res, 404, "Resource page not found.");
  return res.json({ success: true, page });
}));
router.post("/pages/:id/publish", protect, preventContributorWrites, run(async (req, res) => {
  const page = await ResourcePage.findOne({ _id: req.params.id, userId: req.user.id });
  if (!page) return jsonError(res, 404, "Resource page not found.");
  const version = req.body?.draftVersion;
  if (version !== undefined && version !== (page.draftVersion || 0)) {
    return jsonError(res, 409, "The draft changed before publishing. Reload and review it first.");
  }
  let seoApplied = null;
  let extraSet = {};
  if (req.body?.enableAiSeo === true) {
    seoApplied = await generateSmartSeo({ kind: "creator_page", data: page.toObject ? page.toObject() : page });
    page.seo = {
      title: seoApplied.title,
      description: seoApplied.description,
      keywords: seoApplied.keywords || [],
      indexable: true,
      aiGenerated: true,
    };
    extraSet = { seo: page.seo };
  }
  let published;
  try {
    published = await require("../services/creatorPageService").publishPage(page, page.draftVersion || 0, extraSet);
  } catch (error) {
    if ([400, 409].includes(error.status)) return jsonError(res, error.status, error.message);
    throw error;
  }
  return res.json({ success: true, url: `/resources/${published.slug}`, page: published, ...(seoApplied ? { seoApplied } : {}) });
}));
router.delete("/pages/:id", protect, preventContributorWrites, run(async (req, res) => {
  const deleted = await ResourcePage.deleteOne({ _id: req.params.id, userId: req.user.id });
  if (!deleted.deletedCount) return jsonError(res, 404, "Resource page not found.");
  return res.json({ success: true });
}));
router.post("/files/upload", protect, preventContributorWrites, uploadLimiter, (req, res, next) => {
  if (process.env.NODE_ENV === "production") return jsonError(res, 503, "Persistent object storage is not configured for Creator Pages. No upload was saved.");
  return upload(req, res, error => {
    if (error) return jsonError(res, error.code === "LIMIT_FILE_SIZE" ? 413 : 400, error.code === "LIMIT_FILE_SIZE" ? "Choose a file smaller than 25 MB." : "The upload request could not be read.");
    return next();
  });
}, run(async (req, res) => {
  if (!req.file) return jsonError(res, 400, "Choose one supported PDF, image, audio, video, ZIP, or Office file up to 25 MB.");
  if (!validFileSignature(req.file)) return jsonError(res, 415, "This file type is not supported or its contents do not match its extension.");
  const used = await VaultFile.aggregate([{ $match: { userId: new mongoose.Types.ObjectId(req.user.id) } }, { $group: { _id: null, bytes: { $sum: "$size" } } }]);
  if ((used[0]?.bytes || 0) + req.file.size > USER_STORAGE_QUOTA) return jsonError(res, 413, "Your 200 MB workspace storage limit has been reached. Remove a file to continue.");
  const userDir = String(req.user.id).replace(/[^a-f0-9]/gi, "");
  const extension = path.extname(req.file.originalname).toLowerCase().slice(0, 12);
  const storedFilename = `${userDir}/${crypto.randomUUID()}${extension}`;
  const destination = path.resolve(storageRoot(), storedFilename);
  await fs.mkdir(path.dirname(destination), { recursive: true });
  await fs.writeFile(destination, req.file.buffer, { flag: "wx", mode: 0o600 });
  try {
    const file = await VaultFile.create({ userId: req.user.id, originalName: path.basename(req.file.originalname).slice(0, 180), storedFilename, size: req.file.size, mimetype: req.file.mimetype, shareToken: crypto.randomBytes(24).toString("base64url"), visibility: "private" });
    return res.status(201).json({ success: true, file });
  } catch (error) { await fs.rm(destination, { force: true }); throw error; }
}));
router.patch("/files/:id", protect, preventContributorWrites, run(async (req, res) => {
  const update = {};
  if (typeof req.body?.originalName === "string") {
    update.originalName = path.basename(req.body.originalName).trim().slice(0, 180);
    if (!update.originalName) return jsonError(res, 400, "File name cannot be empty.");
  }
  if (req.body?.description !== undefined) update.description = require("../src/creator-pages/limits").descriptionText(req.body.description);
  if (["public", "private"].includes(req.body?.visibility)) update.visibility = req.body.visibility;
  const file = await VaultFile.findOneAndUpdate({ _id: req.params.id, userId: req.user.id }, { $set: update }, { new: true, runValidators: true });
  if (!file) return jsonError(res, 404, "File not found.");
  return res.json({ success: true, file, shareUrl: file.visibility === "public" ? `/resources/files/${file.shareToken}` : null });
}));
router.delete("/files/:id", protect, preventContributorWrites, run(async (req, res) => {
  const file = await VaultFile.findOne({ _id: req.params.id, userId: req.user.id });
  if (!file) return jsonError(res, 404, "File not found.");
  await fs.rm(storedPath(file), { force: true }); await file.deleteOne();
  return res.json({ success: true });
}));
router.get("/files/:id/download", protect, run(async (req, res) => {
  const file = await VaultFile.findOne({ _id: req.params.id, userId: req.user.id });
  if (!file) return res.status(404).send("File not found.");
  await VaultFile.updateOne({ _id: file._id }, { $inc: { downloads: 1 } });
  res.set("X-Content-Type-Options", "nosniff");
  res.set("Content-Disposition", `attachment; filename*=UTF-8''${encodeURIComponent(file.originalName)}`);
  return res.sendFile(storedPath(file), { dotfiles: "deny" });
}));

publicRouter.get("/:slug", run(async (req, res) => {
  const page = await ResourcePage.openPublished(req.params.slug, req.method === "GET");
  if (!page?.publishedContent) return res.status(404).render("bio-message", { title: "Resource not found", message: "This creator resource is not published or is no longer available.", back: "/" });
  const theme = templates.find(t => t.id === page.publishedContent.templateId) || templates.find(t => t.id === "aurora");
  const canonical = `${getSiteUrl(req)}/resources/${encodeURIComponent(req.params.slug)}`;
  res.set("X-Robots-Tag", page.publishedContent.seo?.indexable === false ? "noindex, nofollow" : "index, follow, max-image-preview:large");
  return res.render("creator-resource-public", { page: page.publishedContent, templates: [theme], readerMarkup, canonical, cache: true });
}));
publicRouter.get("/files/:token", run(async (req, res) => {
  const file = await VaultFile.findOne({ shareToken: req.params.token, visibility: "public" }).lean();
  if (!file) return res.status(404).send("This shared file is unavailable.");
  res.set("X-Content-Type-Options", "nosniff");
  await VaultFile.updateOne({ _id: file._id }, { $inc: { downloads: 1 } });
  const inline = ["image/jpeg", "image/png", "image/webp"].includes(file.mimetype);
  res.set("Content-Disposition", `${inline ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(file.originalName)}`);
  res.type(file.mimetype);
  return res.sendFile(storedPath(file), { dotfiles: "deny", acceptRanges: true }, error => error && !res.headersSent && res.status(404).end());
}));

module.exports = { router, publicRouter };
