const mongoose = require("mongoose");
const CrmContact = require("../model/crmContact");
const CrmBrand = require("../model/crmBrand");
const CrmDeal = require("../model/crmDeal");
const Task = require("../model/task");
const { parseCsv, stringifyContacts } = require("../services/crmCsvService");
const asyncHandler = require("../utils/asyncHandler");

function ownerId(req) { return req.user?.id || req.user?._id; }
function bindCrmVersion(req, res, query, set) {
  if (req.body.updatedAt === undefined) return true;
  const parsed = require('../services/crmWorkspaceService').time.safeParse(req.body.updatedAt);
  if (!parsed.success) { res.status(400).json({success:false,message:'A valid updatedAt version is required.'}); return false; }
  query.updatedAt = new Date(parsed.data);
  set.updatedAt = new Date(Math.max(Date.now(),query.updatedAt.getTime()+1));
  return true;
}

function escapeRegex(value) { return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }
function duplicateError(res, existing) {
  return res.status(409).json({ success: false, message: "A contact with this email already exists.", duplicateId: String(existing._id) });
}
function safeRegex(value) { return new RegExp(escapeRegex(value), "i"); }

async function validateOwnedCompany(userId, companyId) {
  if (!companyId) return true;
  if (!mongoose.Types.ObjectId.isValid(companyId)) return false;
  return Boolean(await CrmBrand.exists({ _id: companyId, creatorId: userId }));
}

function normalizeContactInput(input) {
  const fields = ["companyId", "name", "profileImageUrl", "jobTitle", "email", "phone", "website", "socialProfiles", "industry", "niche", "tags", "notes", "customFields", "leadSource"];
  const data = Object.fromEntries(fields.filter(field => input[field] !== undefined).map(field => [field, input[field]]));
  if (data.companyId === "") data.companyId = null;
  if (typeof data.email === "string") data.email = data.email.trim().toLowerCase() || undefined;
  if (Array.isArray(data.tags)) data.tags = [...new Set(data.tags.map(tag => tag.trim().toLowerCase()).filter(Boolean))];
  return data;
}

function validId(req, res, next) {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) return res.status(400).json({ success: false, message: "Invalid contact ID." });
  return next();
}

const listContacts = asyncHandler(async (req, res) => {
  const creatorId = ownerId(req);
  const page = Math.max(1, Math.min(100000, Number.parseInt(req.query.page, 10) || 1));
  const limit = Math.max(1, Math.min(100, Number.parseInt(req.query.limit, 10) || 25));
  const query = { creatorId };
  const search = typeof req.query.q === "string" ? req.query.q.trim().slice(0, 100) : "";
  if (search) {
    const regex = safeRegex(search);
    query.$or = [{ name: regex }, { email: regex }, { phone: regex }, { jobTitle: regex }, { industry: regex }, { niche: regex }, { tags: regex }];
  }
  if (req.query.companyId && mongoose.Types.ObjectId.isValid(req.query.companyId)) query.companyId = req.query.companyId;
  if (req.query.tag) query.tags = String(req.query.tag).trim().toLowerCase().slice(0, 40);
  if (["unknown", "pending", "consented", "withdrawn"].includes(req.query.consent)) query["consent.status"] = req.query.consent;
  if (req.query.leadSource) query.leadSource = safeRegex(String(req.query.leadSource).slice(0, 80));

  const [data, total] = await Promise.all([
    CrmContact.find(query).populate("companyId", "companyName").sort({ updatedAt: -1, _id: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    CrmContact.countDocuments(query),
  ]);
  return res.json({ success: true, data, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
});

const createContact = asyncHandler(async (req, res) => {
  const creatorId = ownerId(req);
  const input = normalizeContactInput(req.body);
  if (!input.name) return res.status(400).json({ success: false, message: "Contact name is required." });
  if (!(await validateOwnedCompany(creatorId, input.companyId))) return res.status(404).json({ success: false, message: "Company not found in this CRM." });
  if (req.body.consent?.status) {
    input.consent = { status: req.body.consent.status, source: req.body.consent.source || "", capturedAt: req.body.consent.status === "consented" ? new Date() : null };
  }
  if (input.email) {
    const existing = await CrmContact.findOne({ creatorId, email: input.email }).select("_id").lean();
    if (existing) return duplicateError(res, existing);
  }
  try {
    const contact = await CrmContact.create({ ...input, creatorId });
    return res.status(201).json({ success: true, data: contact });
  } catch (error) {
    if (error.code === 11000 && input.email) {
      const existing = await CrmContact.findOne({ creatorId, email: input.email }).select("_id").lean();
      if (existing) return duplicateError(res, existing);
    }
    throw error;
  }
});

const updateContact = asyncHandler(async (req, res) => {
  const creatorId = ownerId(req);
  const input = normalizeContactInput(req.body);
  if (Object.prototype.hasOwnProperty.call(input, "companyId") && !(await validateOwnedCompany(creatorId, input.companyId))) {
    return res.status(404).json({ success: false, message: "Company not found in this CRM." });
  }
  if (req.body.consent?.status) {
    const current = await CrmContact.findOne({_id:req.params.id,creatorId}).select('consent').lean();
    if (!current) return res.status(404).json({success:false,message:'Contact not found.'});
    const status=req.body.consent.status, source=req.body.consent.source||'';
    if (status!==current.consent?.status || source!==(current.consent?.source||'')) {
      input.consent={status,source,capturedAt:status==='consented'?new Date():null};
    }
  }
  if (input.email) {
    const duplicate = await CrmContact.findOne({ creatorId, email: input.email, _id: { $ne: req.params.id } }).select("_id").lean();
    if (duplicate) return duplicateError(res, duplicate);
  }
  const query={_id:req.params.id,creatorId};
  if(!bindCrmVersion(req,res,query,input))return;
  const update={$set:input};
  if(typeof req.body.email==='string' && !req.body.email.trim()){delete input.email;update.$unset={email:1};}
  const contact = await CrmContact.findOneAndUpdate(query,update,{new:true,runValidators:true,timestamps:req.body.updatedAt===undefined}).populate("companyId","companyName");
  if (!contact) {
    if(req.body.updatedAt!==undefined && await CrmContact.exists({_id:req.params.id,creatorId}))return res.status(409).json({success:false,message:"Contact changed. Reload before saving."});
    return res.status(404).json({success:false,message:"Contact not found."});
  }
  return res.json({ success: true, data: contact });
});

const deleteContact = asyncHandler(async (req, res) => {
  const creatorId = ownerId(req);
  const contact = await CrmContact.findOneAndDelete({ _id: req.params.id, creatorId });
  if (!contact) return res.status(404).json({ success: false, message: "Contact not found." });
  await Promise.all([
    CrmDeal.updateMany({ creatorId, contactId: contact._id }, { $unset: { contactId: 1 } }),
    Task.updateMany({ creatorId, crmContactId: contact._id }, { $unset: { crmContactId: 1 } }),
  ]);
  return res.json({ success: true });
});

const addContactActivity = asyncHandler(async (req, res) => {
  const creatorId = ownerId(req);
  const contact = await CrmContact.findOneAndUpdate(
    { _id: req.params.id, creatorId },
    { $push: { activity: { $each: [{ type: req.body.type || "note", summary: req.body.summary.trim(), source: "manual" }], $position: 0, $slice: 100 } } },
    { new: true, runValidators: true },
  );
  if (!contact) return res.status(404).json({ success: false, message: "Contact not found." });
  return res.status(201).json({ success: true, data: contact });
});

const exportContacts = asyncHandler(async (req, res) => {
  const creatorId = ownerId(req);
  const query = { creatorId };
  if (req.query.q) {
    const regex = safeRegex(String(req.query.q).trim().slice(0, 100));
    query.$or = [{ name: regex }, { email: regex }, { phone: regex }, { jobTitle: regex }, { industry: regex }, { niche: regex }, { tags: regex }];
  }
  const contacts = await CrmContact.find(query).populate("companyId", "companyName").sort({ createdAt: -1 }).limit(5000).lean();
  res.set("Content-Disposition", 'attachment; filename="creatoros-contacts.csv"');
  res.type("text/csv; charset=utf-8");
  return res.send(stringifyContacts(contacts));
});

const importContacts = asyncHandler(async (req, res) => {
  const creatorId = ownerId(req);
  const rows = parseCsv(req.body.csv);
  const candidates = [];
  const duplicates = [];
  const errors = [];
  const seen = new Set();
  const emails = [...new Set(rows.map(row => String(row.data.email || "").trim().toLowerCase()).filter(Boolean))];
  const existing = await CrmContact.find({ creatorId, email: { $in: emails } }).select("_id email").lean();
  const existingEmails = new Map(existing.map(contact => [contact.email, String(contact._id)]));

  for (const { row, data } of rows) {
    const name = String(data.name || "").trim();
    const email = String(data.email || "").trim().toLowerCase();
    if (!name || name.length > 150) { errors.push({ row, message: "Name is required and must be 150 characters or fewer." }); continue; }
    if (email && (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) { errors.push({ row, message: "Email is invalid." }); continue; }
    const website = String(data.website || "").trim();
    if (website && !/^https?:\/\//i.test(website)) { errors.push({ row, message: "Website must use http or https." }); continue; }
    if (email && (existingEmails.has(email) || seen.has(email))) {
      duplicates.push({ row, email, contactId: existingEmails.get(email) || null });
      continue;
    }
    if (email) seen.add(email);
    candidates.push({
      creatorId, name, ...(email ? { email } : {}), phone: String(data.phone || "").slice(0, 40),
      jobTitle: String(data.jobTitle || "").slice(0, 120), website: website.slice(0, 500),
      industry: String(data.industry || "").slice(0, 100), niche: String(data.niche || "").slice(0, 100),
      leadSource: String(data.leadSource || "CSV import").slice(0, 120),
      tags: String(data.tags || "").split(/[|;]/).map(tag => tag.trim().toLowerCase()).filter(Boolean).slice(0, 20),
    });
  }
  if (errors.length) return res.status(400).json({ success: false, message: "Correct invalid rows before importing.", errors, duplicates });
  if (candidates.length) await CrmContact.insertMany(candidates, { ordered: true });
  return res.json({ success: true, importedCount: candidates.length, duplicates });
});

module.exports = { listContacts, createContact, updateContact, deleteContact, addContactActivity, exportContacts, importContacts, validId };
