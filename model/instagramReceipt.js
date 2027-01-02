const mongoose = require('mongoose');
const schema = new mongoose.Schema({
  accountId: { type: mongoose.Schema.Types.ObjectId, required: true },
  senderId: { type: String, required: true },
  messageId: { type: String, required: true },
  readAt: Date,
  reaction: { emoji: String, action: String, at: Date },
  expiresAt: { type: Date, required: true, expires: 0 },
});
schema.index({ accountId: 1, messageId: 1 }, { unique: true });
module.exports = mongoose.models.InstagramReceipt || mongoose.model('InstagramReceipt', schema);
