const mongoose = require('mongoose');
const schema = new mongoose.Schema({
  requestHash: { type: String, required: true, unique: true },
  subjectId: { type: String, required: true, select: false },
  confirmation: { type: String, required: true, unique: true, select: false },
  status: { type: String, enum: ['pending', 'completed'], default: 'pending' },
  completedAt: Date,
  expiresAt: { type: Date, required: true, expires: 0 },
}, { timestamps: true });
module.exports = mongoose.models.InstagramDeletionRequest || mongoose.model('InstagramDeletionRequest', schema);
