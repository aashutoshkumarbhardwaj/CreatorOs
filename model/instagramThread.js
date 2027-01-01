const mongoose = require('mongoose');
const schema = new mongoose.Schema({
  ownerId: { type: mongoose.Schema.Types.ObjectId, required: true },
  accountId: { type: mongoose.Schema.Types.ObjectId, required: true },
  senderId: { type: String, required: true },
  lastInboundAt: Date,
  lastMessageAt: Date,
  handedOff: { type: Boolean, default: false },
  tags: { type: [String], default: [] },
  customFields: { type: Map, of: String },
  pendingReply: { ciphertext: { type: String, select: false }, nonce: String, expiresAt: Date, inboundAt: Date, claimedAt: Date },
}, { timestamps: true });
schema.index({ accountId: 1, senderId: 1 }, { unique: true });
schema.index({ ownerId: 1, lastMessageAt: -1 });
module.exports = mongoose.models.InstagramThread || mongoose.model('InstagramThread', schema);
