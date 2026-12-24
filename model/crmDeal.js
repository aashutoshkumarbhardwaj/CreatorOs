const mongoose = require("mongoose");

const crmTaskSchema = new mongoose.Schema({
  title: {
    type: String,
    required: true,
    trim: true,
  },
  dueDate: {
    type: Date,
  },
  completed: {
    type: Boolean,
    default: false,
  },
  priority: {
    type: String,
    enum: ["low", "medium", "high"],
    default: "medium",
  },
});

const crmContractSchema = new mongoose.Schema({
  title: {
    type: String,
    required: true,
    trim: true,
  },
  status: {
    type: String,
    enum: ["draft", "sent", "signed", "expired"],
    default: "draft",
  },
  fileUrl: {
    type: String,
    default: "",
  },
  signedDate: {
    type: Date,
  },
});

const crmDealSchema = new mongoose.Schema(
  {
    creatorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      immutable: true,
      index: true,
    },
    brandId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "CrmBrand",
    },
    contactId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "CrmContact",
      default: null,
      index: true,
    },
    pipelineType: {
      type: String,
      enum: ["agency", "sponsorship", "freelance", "collaboration", "general"],
      default: "general",
    },
    expectedCloseDate: { type: Date, default: null },
    priority: { type: String, enum: ["low", "medium", "high", "urgent"], default: "medium" },
    stageHistory: [{
      stage: { type: String, trim: true },
      changedAt: { type: Date, default: Date.now },
      changedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
      reason: { type: String, trim: true, maxlength: 500, default: "" },
    }],
    lostReason: { type: String, trim: true, maxlength: 500, default: "" },
    dealName: {
      type: String,
      required: true,
      trim: true,
    },
    companyName: {
      type: String,
      required: true,
      trim: true,
    },
    category: {
      type: String,
      default: "Tech",
      trim: true,
    },
    contactName: {
      type: String,
      trim: true,
    },
    contactEmail: {
      type: String,
      trim: true,
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, "A valid contact email is required"],
    },
    stage: {
      type: String,
      enum: ["lead", "qualified", "contacted", "meeting_scheduled", "proposal_sent", "negotiation", "closed_won", "closed_lost", "outreach", "contract"],
      default: "lead",
    },
    amount: {
      type: Number,
      default: 0,
      min: [0, 'Deal amount cannot be negative'],
    },
    currency: {
      type: String,
      enum: ["INR", "USD", "EUR", "GBP", "AUD", "CAD"],
      default: undefined,
    },
    deliverables: {
      type: String,
      default: "",
    },
    notes: {
      type: String,
      default: "",
    },
    emailedBadge: {
      type: Boolean,
      default: false,
    },
    statusTag: {
      type: String,
      default: "",
    },
    tasks: [crmTaskSchema],
    contracts: [crmContractSchema],
  },
  { timestamps: true }
);

crmDealSchema.index({ creatorId: 1, createdAt: -1 });

module.exports =
  mongoose.models.CrmDeal || mongoose.model("CrmDeal", crmDealSchema);
