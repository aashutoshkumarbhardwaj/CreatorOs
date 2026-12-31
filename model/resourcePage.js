const mongoose = require("mongoose");

const resourcePageSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  slug: { type: String, required: true, lowercase: true, trim: true },
  title: { type: String, required: true, maxlength: 120, default: "Untitled resource" },
  description: { type: String, maxlength: 20000, validate: { validator: require("../src/creator-pages/limits").validDescription, message: "Description must be 500 words or fewer." }, default: "" },
  templateId: { type: String, default: "aurora", enum: require("../public/js/bio-registry").templates.map(t => t.id) },
  typography: { type: String, enum: ["theme", "sans", "grotesk", "rounded", "serif", "book", "slab", "mono"], default: "theme" },
  linksLayout: { type: String, enum: ["vertical", "horizontal"], default: "vertical" },
  socialsConfigured: { type: Boolean, default: false },
  useSavedProfiles: { type:Boolean },
  socialOptions: { type: [String], default: [] },
  creator: {
    name: { type: String, maxlength: 80, default: "" },
    username: { type: String, maxlength: 40, default: "" },
    description: { type: String, maxlength: 300, default: "" },
    avatarUrl: { type: String, maxlength: 500, default: "" },
    socials: { type: [String], default: [] },
    website: { type: String, maxlength: 500, default: "" },
  },
  content: { type: mongoose.Schema.Types.Mixed, default: { type: "doc", content: [{ type: "paragraph" }] } },
  seo: {
    title: { type: String, maxlength: 120, default: "" },
    description: { type: String, maxlength: 220, default: "" },
    keywords: { type: [String], default: [] },
    indexable: { type: Boolean, default: true },
    aiGenerated: { type: Boolean, default: false },
  },
  draftVersion: { type: Number, default: 0 },
  publishedContent: { type: mongoose.Schema.Types.Mixed, default: null },
  status: { type: String, enum: ["draft", "published"], default: "draft", index: true },
  publishedAt: { type: Date, default: null },
  viewCount: { type: Number, default: 0 },
  dailyViews: { type: Map, of: Number, select: false },
  viewTrackingSince: { type: Date, select: false },
}, { timestamps: true, minimize: false });

// Keep two 30-day windows of anonymous daily totals. The lifetime counter
// and bucket change in one write, even for simultaneous public requests.
function viewIncrement(now) {
  const day = now.toISOString().slice(0, 10);
  const cutoff = new Date(now.getTime() - 59 * 86400000).toISOString().slice(0, 10);
  const retained = { $filter: {
    input: { $objectToArray: { $ifNull: ["$dailyViews", {}] } },
    as: "bucket", cond: { $gte: ["$$bucket.k", cutoff] },
  } };
  return [{ $set: {
    viewCount: { $add: [{ $ifNull: ["$viewCount", 0] }, 1] },
    viewTrackingSince: { $ifNull: ["$viewTrackingSince", now] },
    dailyViews: { $mergeObjects: [
      { $arrayToObject: retained },
      { [day]: { $add: [{ $ifNull: ["$dailyViews." + day, 0] }, 1] } },
    ] },
  } }];
}

resourcePageSchema.statics.recordView = function (id, now = new Date()) {
  return this.updateOne({ _id: id, status: "published" }, viewIncrement(now), { timestamps: false });
};

// Read the published snapshot and count its visit in a single database round trip.
resourcePageSchema.statics.openPublished = function (slug, countView) {
  const filter = { slug, status: "published", publishedContent: { $ne: null } };
  const fields = { publishedContent: 1, _id: 0 };
  if (!countView) return this.findOne(filter, fields).lean();
  return this.findOneAndUpdate(filter, viewIncrement(new Date()), {
    projection: fields, timestamps: false, updatePipeline: true,
  }).lean();
};

resourcePageSchema.index({ userId: 1, updatedAt: -1 });
resourcePageSchema.index({ slug: 1 }, { unique: true });

module.exports = mongoose.models.ResourcePage || mongoose.model("ResourcePage", resourcePageSchema);
