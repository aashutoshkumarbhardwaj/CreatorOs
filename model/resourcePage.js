const mongoose = require("mongoose");

const resourcePageSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  slug: { type: String, required: true, lowercase: true, trim: true },
  title: { type: String, required: true, maxlength: 120, default: "Untitled resource" },
  description: { type: String, maxlength: 300, default: "" },
  templateId: { type: String, default: "aurora", enum: require("../public/js/bio-registry").templates.map(t => t.id) },
  creator: {
    name: { type: String, maxlength: 80, default: "" },
    username: { type: String, maxlength: 40, default: "" },
    description: { type: String, maxlength: 300, default: "" },
    avatarUrl: { type: String, maxlength: 500, default: "" },
    socials: { type: [String], default: [] },
    website: { type: String, maxlength: 500, default: "" },
  },
  content: { type: mongoose.Schema.Types.Mixed, default: { type: "doc", content: [{ type: "paragraph" }] } },
  draftVersion: { type: Number, default: 0 },
  publishedContent: { type: mongoose.Schema.Types.Mixed, default: null },
  status: { type: String, enum: ["draft", "published"], default: "draft", index: true },
  publishedAt: { type: Date, default: null },
  viewCount: { type: Number, default: 0 },
}, { timestamps: true, minimize: false });

resourcePageSchema.index({ userId: 1, updatedAt: -1 });
resourcePageSchema.index({ slug: 1 }, { unique: true });

module.exports = mongoose.models.ResourcePage || mongoose.model("ResourcePage", resourcePageSchema);
