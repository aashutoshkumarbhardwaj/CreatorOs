const mongoose = require('mongoose');

const schema = new mongoose.Schema({
  actorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, immutable: true },
  category: { type: String, enum: ['preference', 'brand_voice', 'approved_business_info', 'workflow'], required: true },
  key: { type: String, required: true, trim: true, maxlength: 80 },
  value: { type: String, required: true, trim: true, maxlength: 2000 },
  enabled: { type: Boolean, default: true },
}, { timestamps: true });
schema.index({ actorId: 1, category: 1, key: 1 }, { unique: true });
schema.index({ actorId: 1, enabled: 1, updatedAt: -1 });

module.exports = mongoose.models.AssistantMemory || mongoose.model('AssistantMemory', schema);
