const mongoose = require('mongoose');
const schema = new mongoose.Schema({
  pageId: { type: mongoose.Schema.Types.ObjectId, required: true },
  blockId: { type: String, maxlength: 140, default: '' },
  type: { type: String, enum: ['view', 'click'], required: true },
  visitorId: { type: String, maxlength: 64, required: true },
  source: { type: String, maxlength: 120, default: 'Direct' },
  device: { type: String, enum: ['Mobile', 'Tablet', 'Desktop'], default: 'Desktop' },
  browser: { type: String, maxlength: 30, default: 'Other' },
  timestamp: { type: Date, default: Date.now },
});
schema.index({ pageId: 1, timestamp: -1, type: 1 });
schema.index({ pageId: 1, visitorId: 1, timestamp: -1 });
schema.index({ timestamp: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 180 });
module.exports = mongoose.models.BioAnalyticsEvent || mongoose.model('BioAnalyticsEvent', schema);
