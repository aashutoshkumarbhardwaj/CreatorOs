const mongoose = require("mongoose");

const activitySchema = new mongoose.Schema({
  type: { type: String, enum: ["email", "call", "meeting", "note", "message", "system"], default: "note" },
  summary: { type: String, required: true, trim: true, maxlength: 2000 },
  occurredAt: { type: Date, default: Date.now },
  source: { type: String, trim: true, maxlength: 80, default: "manual" },
}, { timestamps: true });

const crmContactSchema = new mongoose.Schema({
  creatorId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, immutable: true },
  companyId: { type: mongoose.Schema.Types.ObjectId, ref: "CrmBrand", default: null, index: true },
  name: { type: String, required: true, trim: true, maxlength: 150 },
  profileImageUrl: { type: String, trim: true, maxlength: 500, default: "" },
  jobTitle: { type: String, trim: true, maxlength: 120, default: "" },
  email: { type: String, trim: true, lowercase: true, maxlength: 254, default: undefined },
  phone: { type: String, trim: true, maxlength: 40, default: "" },
  website: { type: String, trim: true, maxlength: 500, default: "" },
  socialProfiles: {
    instagram: { type: String, trim: true, maxlength: 500, default: "" },
    youtube: { type: String, trim: true, maxlength: 500, default: "" },
    linkedin: { type: String, trim: true, maxlength: 500, default: "" },
    x: { type: String, trim: true, maxlength: 500, default: "" },
  },
  industry: { type: String, trim: true, maxlength: 100, default: "" },
  niche: { type: String, trim: true, maxlength: 100, default: "" },
  tags: [{ type: String, trim: true, lowercase: true, maxlength: 40 }],
  notes: { type: String, trim: true, maxlength: 5000, default: "" },
  customFields: [{ key: { type: String, trim: true, maxlength: 60 }, value: { type: String, trim: true, maxlength: 500 } }],
  leadSource: { type: String, trim: true, maxlength: 120, default: "" },
  consent: {
    status: { type: String, enum: ["unknown", "pending", "consented", "withdrawn"], default: "unknown" },
    source: { type: String, trim: true, maxlength: 120, default: "" },
    capturedAt: { type: Date, default: null },
  },
  activity: { type: [activitySchema], default: [] },
}, { timestamps: true });

crmContactSchema.index({ creatorId: 1, updatedAt: -1 });
crmContactSchema.index({ creatorId: 1, email: 1 }, { unique: true, partialFilterExpression: { email: { $type: "string" } } });
crmContactSchema.index({ creatorId: 1, companyId: 1, createdAt: -1 });
crmContactSchema.index({ creatorId: 1, tags: 1 });
crmContactSchema.index({ creatorId: 1, "consent.status": 1 });
crmContactSchema.index({ name: "text", email: "text", jobTitle: "text", industry: "text", niche: "text" });

module.exports = mongoose.models.CrmContact || mongoose.model("CrmContact", crmContactSchema);
