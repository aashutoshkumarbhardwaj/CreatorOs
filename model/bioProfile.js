const mongoose = require("mongoose");

const linkSchema = new mongoose.Schema({
    type: { type: String, default: 'custom' },
    icon: { type: String, default: '🔗' },
    label: { type: String, required: true },
    url: { type: String, required: true },
    category: { type: String, default: 'other' },
    clicks: { type: Number, default: 0, min: [0, 'Link click count cannot be negative'] },
    isEnabled: { type: Boolean, default: true },
    order: { type: Number, default: 0, min: [0, 'Link order cannot be negative'] },
    featured: { type: Boolean, default: false }
});

const socialSchema = new mongoose.Schema({
    platform: { type: String, required: true },
    url: { type: String, required: true },
    icon: { type: String }
});

const bioProfileSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, immutable: true, index: true },
    handle: { type: String, required: true, unique: true, index: true, lowercase: true, trim: true },
    name: { type: String, required: true },
    bio: { type: String, default: '' },
    tags: [{ type: String }],
    avatarUrl: { type: String, default: null },
    initials: { type: String, default: '' },
    theme: { type: String, enum: ['light', 'dark', 'neon', 'gradient'], default: 'light' },
    layout: { type: String, enum: ["list", "grid", "cards"], default: "list" },
    background: { type: String },
    contactButton: {
      label: { type: String },
      url: { type: String },
    },
    customDomain: { type: String },
    seo: {
      title: { type: String },
      description: { type: String },
    },
    stats: {
      links: { type: Number, default: 0, min: [0, 'stats.links cannot be negative'] },
      views: { type: Number, default: 0, min: [0, 'stats.views cannot be negative'] },
      clicks: { type: Number, default: 0, min: [0, 'stats.clicks cannot be negative'] },
    },
    socials: [socialSchema],
    links: [linkSchema],
    // Legacy fields remain intact. New writes use revisioned snapshots.
    schemaVersion: { type: Number, default: 1 },
    revision: { type: Number, default: 0, min: 0 },
    publishingStatus: { type: String, enum: ['draft', 'published', 'unpublished'] },
    draftContent: { type: mongoose.Schema.Types.Mixed },
    publishedContent: { type: mongoose.Schema.Types.Mixed },
    publishedRevision: { type: Number },
    publishedAt: { type: Date },
  },
  { timestamps: true, minimize: false },
);

bioProfileSchema.index({ handle: 1 }, { unique: true, collation: { locale: 'en', strength: 2 }, name: 'bio_handle_case_insensitive' });
bioProfileSchema.index({ userId: 1, updatedAt: -1 });

module.exports =
  mongoose.models.BioProfile || mongoose.model("BioProfile", bioProfileSchema);
