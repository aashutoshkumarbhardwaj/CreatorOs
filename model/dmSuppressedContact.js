const mongoose = require('mongoose');

const dmSuppressedContactSchema = new mongoose.Schema({
  ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  accountId: { type: mongoose.Schema.Types.ObjectId, ref: 'DmConnectedAccount', required: true },
  recipientId: { type: String, required: true, trim: true, maxlength: 100 },
  reason: { type: String, enum: ['user_opt_out'], default: 'user_opt_out' },
}, { timestamps: true });

dmSuppressedContactSchema.index({ accountId: 1, recipientId: 1 }, { unique: true });
dmSuppressedContactSchema.index({ ownerId: 1, createdAt: -1 });

module.exports = mongoose.models.DmSuppressedContact || mongoose.model('DmSuppressedContact', dmSuppressedContactSchema);
