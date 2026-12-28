const asyncHandler = require("../utils/asyncHandler");
const mongoose = require("mongoose");
const CrmBrand = require("../model/crmBrand");
const CrmDeal = require("../model/crmDeal");
const CrmInvoice = require("../model/crmInvoice");
const CrmMediaKit = require("../model/crmMediaKit");
const CrmContact = require("../model/crmContact");
const User = require("../model/user");

function getUserId(req) {
  return req.user?.id || req.user?._id;
}

function bindCrmVersion(req, res, query, set) {
  if (req.body.updatedAt === undefined) return true;
  const parsed = require('../services/crmWorkspaceService').time.safeParse(req.body.updatedAt);
  if (!parsed.success) { res.status(400).json({success:false,message:'A valid updatedAt version is required.'}); return false; }
  query.updatedAt = new Date(parsed.data);
  set.updatedAt = new Date(Math.max(Date.now(),query.updatedAt.getTime()+1));
  return true;
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function sumByCurrency(records) {
  return records.reduce((totals, record) => {
    const currency = record.currency || "Unspecified";
    totals[currency] = (totals[currency] || 0) + (Number(record.amount) || 0);
    return totals;
  }, {});
}

function amountReceived(invoice) {
  if (Array.isArray(invoice.payments) && invoice.payments.length) {
    return invoice.payments.reduce((total, payment) => total + (Number(payment.amount) || 0), 0);
  }
  if (invoice.status === "paid") return Number(invoice.amount) || 0;
  return Number(invoice.amountPaid) || 0;
}

function sumInvoicePaymentsByCurrency(invoices) {
  return invoices.reduce((totals, invoice) => {
    const amount = amountReceived(invoice);
    if (amount > 0) {
      const currency = invoice.currency || "Unspecified";
      totals[currency] = (totals[currency] || 0) + amount;
    }
    return totals;
  }, {});
}

function buildCrmSummary(deals, brands, invoices) {
  const activeDeals = deals.filter((deal) => !["closed_won", "closed_lost", "lost"].includes(deal.stage));
  const outstandingInvoices = invoices.filter((invoice) => ["sent", "pending", "partial", "overdue"].includes(invoice.status) && amountReceived(invoice) < Number(invoice.amount || 0));
  const paidInvoices = invoices.filter((invoice) => invoice.status === "paid");
  const outstandingByCurrency = outstandingInvoices.reduce((totals, invoice) => {
    const currency = invoice.currency || "Unspecified";
    totals[currency] = (totals[currency] || 0) + Math.max(0, Number(invoice.amount || 0) - amountReceived(invoice));
    return totals;
  }, {});

  return {
    activeDealsCount: activeDeals.length,
    totalBrandsCount: brands.length,
    activeClientsCount: brands.filter((brand) => brand.status === "partner").length,
    leadCount: brands.filter((brand) => brand.status === "lead").length,
    wonDealsCount: deals.filter((deal) => deal.stage === "closed_won").length,
    expectedRevenueByCurrency: sumByCurrency(activeDeals),
    actualRevenueByCurrency: sumInvoicePaymentsByCurrency(invoices),
    outstandingByCurrency,
    paidInvoiceCount: paidInvoices.length,
    partiallyPaidInvoiceCount: invoices.filter((invoice) => invoice.status === "partial").length,
    outstandingInvoiceCount: outstandingInvoices.length,
  };
}

// ── GET FULL CRM AGGREGATE DATA ──
const getCrmData = asyncHandler(async (req, res) => {
  const userId = getUserId(req);
  if (!userId) {
    return res.status(401).json({ success: false, message: "Authentication required" });
  }

  const { q, stage, category, status } = req.query;

  let dealQuery = { creatorId: userId };
  let brandQuery = { creatorId: userId };
  let invoiceQuery = { creatorId: userId };

  if (stage && stage !== "all") {
    dealQuery.stage = stage;
  }
  if (category && category !== "all") {
    dealQuery.category = category;
    brandQuery.category = category;
  }
  if (status && status !== "all") {
    brandQuery.status = status;
    invoiceQuery.status = status;
  }

  if (q && q.trim() !== "") {
    const searchRegex = new RegExp(escapeRegex(q.trim()), "i");
    dealQuery.$or = [
      { dealName: searchRegex },
      { companyName: searchRegex },
      { contactName: searchRegex },
      { deliverables: searchRegex },
    ];
    brandQuery.$or = [
      { companyName: searchRegex },
      { contactName: searchRegex },
      { contactEmail: searchRegex },
      { category: searchRegex },
    ];
    invoiceQuery.$or = [
      { invoiceName: searchRegex },
      { companyName: searchRegex },
      { invoiceNumber: searchRegex },
    ];
  }

  const [deals, brands, invoices, mediaKit] = await Promise.all([
    CrmDeal.find(dealQuery).sort({ createdAt: -1 }).lean(),
    CrmBrand.find(brandQuery).sort({ createdAt: -1 }).lean(),
    CrmInvoice.find(invoiceQuery).sort({ createdAt: -1 }).lean(),
    CrmMediaKit.findOne({ creatorId: userId }).lean(),
  ]);

  const summary = buildCrmSummary(deals, brands, invoices);

  res.json({
    success: true,
    data: {
      deals,
      brands,
      invoices,
      mediaKit,
      summary,
    },
  });
});

// ── BRAND CONTROLLERS ──
const getBrands = asyncHandler(async (req, res) => {
  const userId = getUserId(req);
  const brands = await CrmBrand.find({ creatorId: userId }).sort({ createdAt: -1 }).lean();
  res.json({ success: true, data: brands });
});

const createBrand = asyncHandler(async (req, res) => {
  const userId = getUserId(req);
  const { companyName, category, contactName, contactEmail, contactPhone, website, socialLinks, status, notes } = req.body;

  if (!companyName) {
    return res.status(400).json({ success: false, message: "Company name is required" });
  }

  const brand = await CrmBrand.create({
    creatorId: userId,
    companyName,
    category: category || "Tech",
    contactName,
    contactEmail,
    contactPhone,
    website,
    socialLinks: socialLinks || {},
    status: status || "lead",
    notes,
  });

  res.status(201).json({ success: true, data: brand });
});

const updateBrand = asyncHandler(async (req, res) => {
  const userId = getUserId(req);
  
  const allowedFields = ["companyName", "category", "contactName", "contactEmail", "contactPhone", "website", "socialLinks", "status", "notes"];
  const updateData = {};
  allowedFields.forEach(field => {
    if (req.body[field] !== undefined) {
      updateData[field] = req.body[field];
    }
  });

  const query = { _id:req.params.id, creatorId:userId };
  if (!bindCrmVersion(req,res,query,updateData)) return;
  const brand = await CrmBrand.findOneAndUpdate(query,{$set:updateData},{new:true,runValidators:true,timestamps:req.body.updatedAt===undefined});

  if (!brand) {
    if(req.body.updatedAt!==undefined && await CrmBrand.exists({_id:req.params.id,creatorId:userId}))return res.status(409).json({success:false,message:"Brand changed. Reload before saving."});
    return res.status(404).json({success:false,message:"Brand not found"});
  }
  res.json({ success: true, data: brand });
});

const deleteBrand = asyncHandler(async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id))
    return res.status(400).json({ success: false, message: "Invalid brand ID" });
  const userId = getUserId(req);
  const brand = await CrmBrand.findOneAndDelete({ _id: req.params.id, creatorId: userId });
  if (!brand) return res.status(404).json({ success: false, message: "Brand not found" });
  res.json({ success: true, message: "Brand deleted" });
});

const addContactHistory = asyncHandler(async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id))
    return res.status(400).json({ success: false, message: "Invalid brand ID" });
  const userId = getUserId(req);
  const { type, note } = req.body;

  if (!note) {
    return res.status(400).json({ success: false, message: "Note is required for contact history" });
  }

  const brand = await CrmBrand.findOne({ _id: req.params.id, creatorId: userId });
  if (!brand) return res.status(404).json({ success: false, message: "Brand not found" });

  brand.contactHistory.unshift({
    date: new Date(),
    type: type || "note",
    note,
    createdBy: req.user?.name || "Creator",
  });

  await brand.save();
  res.json({ success: true, data: brand });
});

// ── DEAL CONTROLLERS ──
const getDeals = asyncHandler(async (req, res) => {
  const userId = getUserId(req);
  const deals = await CrmDeal.find({ creatorId: userId }).sort({ createdAt: -1 }).lean();
  res.json({ success: true, data: deals });
});

const createDeal = asyncHandler(async (req, res) => {
  const userId = getUserId(req);
  const { dealName, companyName, category, contactName, contactEmail, stage, amount, currency, deliverables, statusTag, notes, contactId, pipelineType, expectedCloseDate, priority, lostReason } = req.body;

  if (!dealName || !companyName) {
    return res.status(400).json({ success: false, message: "Deal name and company name are required" });
  }
  if (contactId && !(await CrmContact.exists({ _id: contactId, creatorId: userId }))) {
    return res.status(404).json({ success: false, message: "Contact not found" });
  }

  const deal = await CrmDeal.create({
    creatorId: userId,
    contactId: contactId || null,
    pipelineType: pipelineType || "general",
    expectedCloseDate: expectedCloseDate || null,
    priority: priority || "medium",
    stageHistory: [{ stage: stage || "lead", changedBy: userId, reason: "Deal created" }],
    lostReason,
    dealName,
    companyName,
    category: category || "Tech",
    contactName,
    contactEmail,
    stage: stage || "lead",
    amount: Number(amount) || 0,
    currency: currency || "INR",
    deliverables,
    statusTag,
    notes,
  });

  res.status(201).json({ success: true, data: deal });
});

const updateDeal = asyncHandler(async (req, res) => {
  const userId = getUserId(req);

  const allowedFields = ["dealName", "companyName", "category", "contactName", "contactEmail", "stage", "amount", "currency", "deliverables", "statusTag", "notes", "pipelineType", "expectedCloseDate", "priority", "lostReason", "contactId"];
  const updateData = {};
  allowedFields.forEach(field => {
    if (req.body[field] !== undefined) {
      updateData[field] = req.body[field];
    }
  });
  if (updateData.contactId === "") updateData.contactId = null;
  if (updateData.expectedCloseDate === "") updateData.expectedCloseDate = null;
  if (updateData.contactId && !(await CrmContact.exists({ _id: updateData.contactId, creatorId: userId }))) {
    return res.status(404).json({ success: false, message: "Contact not found" });
  }

  const current = await CrmDeal.findOne({ _id: req.params.id, creatorId: userId }).select("stage stageHistory").lean();
  if (!current) return res.status(404).json({ success: false, message: "Deal not found" });
  const query = { _id: req.params.id, creatorId: userId };
  if (!bindCrmVersion(req,res,query,updateData)) return;
  const update = { $set: updateData };
  if (updateData.stage && updateData.stage !== current.stage) {
    query.stage = current.stage;
    const changedAt = new Date();
    const history = [];
    if (!current.stageHistory?.length) {
      history.push({ stage: current.stage, changedBy: userId, changedAt, reason: "First tracked stage; earlier transition history is unavailable." });
    }
    history.push({ stage: updateData.stage, changedBy: userId, changedAt, reason: updateData.stage === "closed_lost" ? updateData.lostReason || "" : "" });
    update.$push = { stageHistory: { $each: history } };
  }
  const deal = await CrmDeal.findOneAndUpdate(query, update, { new: true, runValidators: true,timestamps:req.body.updatedAt===undefined });

  if (!deal) return res.status(409).json({ success: false, message: "Deal stage changed concurrently. Refresh and try again." });
  res.json({ success: true, data: deal });
});

const deleteDeal = asyncHandler(async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id))
    return res.status(400).json({ success: false, message: "Invalid deal ID" });
  const userId = getUserId(req);
  const deal = await CrmDeal.findOneAndDelete({ _id: req.params.id, creatorId: userId });
  if (!deal) return res.status(404).json({ success: false, message: "Deal not found" });
  res.json({ success: true, message: "Deal deleted" });
});

const addTaskToDeal = asyncHandler(async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id))
    return res.status(400).json({ success: false, message: "Invalid deal ID" });
  const userId = getUserId(req);
  const { title, dueDate, priority } = req.body;

  if (!title) {
    return res.status(400).json({ success: false, message: "Task title is required" });
  }

  const deal = await CrmDeal.findOneAndUpdate(
    { _id: req.params.id, creatorId: userId },
    { $push: { tasks: { title, dueDate, priority: priority || "medium" } } },
    { new: true }
  );

  if (!deal) return res.status(404).json({ success: false, message: "Deal not found" });

  res.status(201).json({ success: true, data: deal });
});

const toggleDealTask = asyncHandler(async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id))
    return res.status(400).json({ success: false, message: "Invalid deal ID" });

  const userId = getUserId(req);
  const { id, taskId } = req.params;

  const deal = await CrmDeal.findOne({ _id: id, creatorId: userId });
  if (!deal) return res.status(404).json({ success: false, message: "Deal not found" });

  if (!mongoose.Types.ObjectId.isValid(taskId))
    return res.status(400).json({ success: false, message: "Invalid task ID" });

  const task = deal.tasks.id(taskId);
  if (!task) return res.status(404).json({ success: false, message: "Task not found" });

  const updatedDeal = await CrmDeal.findOneAndUpdate(
    { _id: id, creatorId: userId, "tasks._id": taskId },
    { $set: { "tasks.$.completed": !task.completed } },
    { new: true }
  );

  res.json({ success: true, data: updatedDeal || deal });
});

const addContractToDeal = asyncHandler(async (req, res) => {
  const userId = getUserId(req);
  const { title, status, fileUrl } = req.body;

  if (!title) {
    return res.status(400).json({ success: false, message: "Contract title is required" });
  }

  const deal = await CrmDeal.findOneAndUpdate(
    { _id: req.params.id, creatorId: userId },
    { $push: { contracts: { title, status: status || "draft", fileUrl } } },
    { new: true }
  );

  if (!deal) return res.status(404).json({ success: false, message: "Deal not found" });

  res.status(201).json({ success: true, data: deal });
});

// ── INVOICE CONTROLLERS ──
const getInvoices = asyncHandler(async (req, res) => {
  const userId = getUserId(req);
  const invoices = await CrmInvoice.find({ creatorId: userId }).sort({ createdAt: -1 }).lean();
  res.json({ success: true, data: invoices });
});

const createInvoice = asyncHandler(async (req, res) => {
  const userId = getUserId(req);
  const { companyName, invoiceName, amount, currency, status, dueDate, notes } = req.body;

  if (!companyName || !invoiceName || amount === undefined) {
    return res.status(400).json({ success: false, message: "Company name, invoice name, and amount are required" });
  }

  const count = await CrmInvoice.countDocuments({ creatorId: userId });
  const invoiceNumber = `INV-${new Date().getFullYear()}-${String(count + 1).padStart(3, "0")}`;

  const invoice = await CrmInvoice.create({
    creatorId: userId,
    invoiceNumber,
    companyName,
    invoiceName,
    amount: Number(amount),
    currency: currency || "INR",
    status: status || "pending",
    dueDate: dueDate ? new Date(dueDate) : new Date(Date.now() + 86400000 * 14),
    notes,
  });

  res.status(201).json({ success: true, data: invoice });
});

async function writeInvoicePayment({ invoiceId, creatorId, amount, recordedAt, method, note }) {
  const safeAmount = Math.round(Number(amount) * 100) / 100;
  const payment = {
    amount: safeAmount,
    recordedAt: recordedAt || new Date(),
    method: method || "manual",
    note: note || "",
    recordedBy: creatorId,
  };
  const nextPaid = { $add: [{ $ifNull: ["$amountPaid", 0] }, safeAmount] };
  const canRecord = await CrmInvoice.updateOne(
    {
      _id: invoiceId,
      creatorId,
      status: { $in: ["sent", "pending", "partial", "overdue"] },
      $expr: { $lte: [nextPaid, "$amount"] },
    },
    [{ $set: {
      amountPaid: nextPaid,
      payments: { $concatArrays: [{ $ifNull: ["$payments", []] }, [payment]] },
      status: { $cond: [{ $gte: [nextPaid, "$amount"] }, "paid", "partial"] },
      paidAt: { $cond: [{ $gte: [nextPaid, "$amount"] }, payment.recordedAt, "$paidAt"] },
      updatedAt: payment.recordedAt,
    } }],
  );
  if (!canRecord.matchedCount) return null;
  return CrmInvoice.findOne({ _id: invoiceId, creatorId }).lean();
}

const recordInvoicePayment = asyncHandler(async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) return res.status(400).json({ success: false, message: "Invalid invoice ID" });
  const creatorId = getUserId(req);
  const invoice = await writeInvoicePayment({ invoiceId: req.params.id, creatorId, amount: req.body.amount, recordedAt: req.body.recordedAt ? new Date(req.body.recordedAt) : new Date(), method: req.body.method, note: req.body.note?.trim() });
  if (invoice) return res.status(201).json({ success: true, data: invoice });
  const owned = await CrmInvoice.findOne({ _id: req.params.id, creatorId }).select("status amount amountPaid").lean();
  if (!owned) return res.status(404).json({ success: false, message: "Invoice not found" });
  const remaining = Math.max(0, Number(owned.amount) - Number(owned.amountPaid || 0));
  return res.status(409).json({ success: false, message: owned.status === "paid" ? "Invoice is already fully paid." : `Payment exceeds the remaining balance of ${remaining}.` });
});

const updateInvoice = asyncHandler(async (req, res) => {
  const userId = getUserId(req);

  const allowedFields = ["companyName", "invoiceName", "invoiceNumber", "amount", "currency", "status", "dueDate", "notes"];
  const updateData = {};
  allowedFields.forEach(field => {
    if (req.body[field] !== undefined) {
      updateData[field] = req.body[field];
    }
  });

  const current = await CrmInvoice.findOne({ _id: req.params.id, creatorId: userId }).lean();
  if (!current) return res.status(404).json({ success: false, message: "Invoice not found" });
  const received = amountReceived(current);
  if (updateData.amount !== undefined && Number(updateData.amount) < received) {
    return res.status(409).json({ success: false, message: "Invoice total cannot be lower than recorded payments." });
  }
  if (updateData.status === "cancelled" && received > 0) {
    return res.status(409).json({ success: false, message: "An invoice with recorded payments cannot be cancelled until its balance is resolved." });
  }

  const invoice = await CrmInvoice.findOneAndUpdate(
    { _id: req.params.id, creatorId: userId },
    { $set: updateData },
    { new: true, runValidators: true }
  );

  if (!invoice) return res.status(404).json({ success: false, message: "Invoice not found" });
  res.json({ success: true, data: invoice });
});

const deleteInvoice = asyncHandler(async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id))
    return res.status(400).json({ success: false, message: "Invalid invoice ID" });
  const userId = getUserId(req);
  const invoice = await CrmInvoice.findOneAndDelete({ _id: req.params.id, creatorId: userId });
  if (!invoice) return res.status(404).json({ success: false, message: "Invoice not found" });
  res.json({ success: true, message: "Invoice deleted" });
});

const markInvoicePaid = asyncHandler(async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id))
    return res.status(400).json({ success: false, message: "Invalid invoice ID" });
  const userId = getUserId(req);
  const current = await CrmInvoice.findOne({ _id: req.params.id, creatorId: userId }).lean();
  if (!current) return res.status(404).json({ success: false, message: "Invoice not found" });
  if (current.status === "paid") return res.json({ success: true, data: current });
  if (current.status === "cancelled" || current.status === "draft") return res.status(409).json({ success: false, message: "Only sent invoices can be marked paid." });
  const remaining = Math.round((Number(current.amount) - Number(current.amountPaid || 0)) * 100) / 100;
  if (remaining <= 0) return res.status(409).json({ success: false, message: "Invoice has no outstanding balance." });
  const invoice = await writeInvoicePayment({ invoiceId: req.params.id, creatorId: userId, amount: remaining, method: "manual", note: "Balance recorded as paid" });
  if (!invoice) return res.status(409).json({ success: false, message: "Invoice balance changed. Refresh before recording payment." });
  return res.json({ success: true, data: invoice });
});

// ── MEDIA KIT CONTROLLERS ──
const getMediaKit = asyncHandler(async (req, res) => {
  const userId = getUserId(req);
  const mediaKit = await CrmMediaKit.findOne({ creatorId: userId }).lean();
  res.json({ success: true, data: mediaKit });
});

const updateMediaKit = asyncHandler(async (req, res) => {
  const userId = getUserId(req);
  const { displayName, bio, stats, packages } = req.body;

  const mediaKit = await CrmMediaKit.findOneAndUpdate(
    { creatorId: userId },
    { $set: { displayName, bio, stats, packages } },
    { new: true, upsert: true }
  );

  res.json({ success: true, data: mediaKit });
});

module.exports = {
  buildCrmSummary,
  getCrmData,
  getBrands,
  createBrand,
  updateBrand,
  deleteBrand,
  addContactHistory,
  getDeals,
  createDeal,
  updateDeal,
  deleteDeal,
  addTaskToDeal,
  toggleDealTask,
  addContractToDeal,
  getInvoices,
  createInvoice,
  updateInvoice,
  deleteInvoice,
  markInvoicePaid,
  recordInvoicePayment,
  amountReceived,
  getMediaKit,
  updateMediaKit,
};

