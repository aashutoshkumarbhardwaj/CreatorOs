const mongoose = require('mongoose');
const schema = new mongoose.Schema({
  actorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, immutable: true },
  key: { type: String, required: true, maxlength: 200 },
  tool: { type: String, required: true, maxlength: 80 },
  inputHash: { type: String, required: true },
  status: { type: String, enum: ['running', 'completed', 'failed'], default: 'running' },
  result: { type: mongoose.Schema.Types.Mixed, default: null, select: false },
  expiresAt: { type: Date, required: true, index: { expires: 0 } },
}, { timestamps: true });
schema.index({ actorId: 1, key: 1 }, { unique: true });
module.exports = mongoose.models.AssistantIdempotency || mongoose.model('AssistantIdempotency', schema);
