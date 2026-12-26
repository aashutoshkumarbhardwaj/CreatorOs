const mongoose = require('mongoose');

const dmCommentTriggerSchema = new mongoose.Schema({
    studio: { type: require('./dmStudioOptions'), default: undefined },
  ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  accountId: { type: mongoose.Schema.Types.ObjectId, ref: 'DmConnectedAccount', required: true, index: true },
  boundMediaId: String,
  mediaId: { type: String, required: true, trim: true, maxlength: 100 },
  mediaProductType: { type: String, enum: ['FEED', 'AD', 'REELS', 'LIVE','FEED_OR_REELS'], default: 'FEED' },
  keywords: { type: [String], default: [], set: (items) => Array.isArray(items) ? items.map((item) => String(item).trim().toLowerCase()).filter(Boolean).slice(0, 10) : [] },
  matchType: { type: String, enum: ['exact', 'contains'], default: 'contains' },
  responseText: { type: String, required: true, trim: true, maxlength: 1000 },
  resourceUrl: { type: String, default: '', trim: true, maxlength: 2048 },
  status: { type: String, enum: ['draft', 'active', 'paused'], default: 'draft', index: true },
  activatedAt: { type: Date, default: null },
}, { timestamps: true });

dmCommentTriggerSchema.index({ ownerId: 1, accountId: 1, mediaId: 1, status: 1 });

module.exports = mongoose.models.DmCommentTrigger || mongoose.model('DmCommentTrigger', dmCommentTriggerSchema);
