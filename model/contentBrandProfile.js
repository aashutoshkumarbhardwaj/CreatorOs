const mongoose = require('mongoose');

const contentBrandProfileSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, immutable: true },
  name: { type: String, required: true, trim: true, maxlength: 80 },
  niche: { type: String, trim: true, maxlength: 100, default: '' },
  targetAudience: { type: String, trim: true, maxlength: 500, default: '' },
  categories: [{ type: String, trim: true, maxlength: 60 }],
  businessObjective: { type: String, trim: true, maxlength: 120, default: '' },
  preferredLanguages: [{ type: String, trim: true, maxlength: 30 }],
  voice: {
    tone: { type: String, trim: true, maxlength: 120, default: '' },
    description: { type: String, trim: true, maxlength: 1000, default: '' },
    sampleCaptions: [{ type: String, trim: true, maxlength: 2000 }],
    preferredTerms: [{ type: String, trim: true, maxlength: 60 }],
    prohibitedTerms: [{ type: String, trim: true, maxlength: 60 }],
    emojiUse: { type: String, enum: ['none', 'light', 'regular'], default: 'light' },
  },
  brandedHashtags: [{ type: String, trim: true, maxlength: 60 }],
  competitorAccounts: [{ platform: { type: String, trim: true, maxlength: 40 }, handle: { type: String, trim: true, maxlength: 100 } }],
  feedback: [{ text: { type: String, trim: true, maxlength: 500 }, createdAt: { type: Date, default: Date.now } }],
}, { timestamps: true });

contentBrandProfileSchema.index({ userId: 1, updatedAt: -1 });
contentBrandProfileSchema.index({ userId: 1, name: 1 }, { unique: true });

module.exports = mongoose.models.ContentBrandProfile || mongoose.model('ContentBrandProfile', contentBrandProfileSchema);
