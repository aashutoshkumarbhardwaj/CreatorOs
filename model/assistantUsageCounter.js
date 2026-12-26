const mongoose = require('mongoose');
const schema = new mongoose.Schema({
  actorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, immutable: true },
  day: { type: String, required: true },
  calls: { type: Number, default: 0, min: 0 },
  inputTokens: { type: Number, default: 0, min: 0 },
  outputTokens: { type: Number, default: 0, min: 0 },
}, { timestamps: true });
schema.index({ actorId: 1, day: 1 }, { unique: true });
schema.index({ updatedAt: 1 }, { expireAfterSeconds: 90 * 24 * 60 * 60 });
module.exports = mongoose.models.AssistantUsageCounter || mongoose.model('AssistantUsageCounter', schema);
