const mongoose = require('mongoose');
const schema = new mongoose.Schema({
  ownerId: { type: mongoose.Schema.Types.ObjectId, required: true },
  accountId: { type: mongoose.Schema.Types.ObjectId, required: true },
  eventId: { type: String, required: true },
  kind: { type: String, enum: ['comment', 'dm'], required: true },
  signatureVerified: Boolean,
  workflowId: mongoose.Schema.Types.ObjectId,
  matchedAt: Date,
  attempts: { type: Number, default: 0 },
  outcome: { type: String, enum: ['received', 'accepted', 'failed', 'unknown'], default: 'received' },
  failureCode: String,
  observedAt: { type: Date, required: true },
  expiresAt: { type: Date, required: true, expires: 0 },
});
schema.index({ accountId: 1, eventId: 1 }, { unique: true });
schema.index({ ownerId: 1, observedAt: -1 });
module.exports = mongoose.models.InstagramEvent || mongoose.model('InstagramEvent', schema);
