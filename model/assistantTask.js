const mongoose = require('mongoose');

const schema = new mongoose.Schema({
  actorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, immutable: true, index: true },
  actorRole: { type: String, default: 'creator', immutable: true, maxlength: 40 },
  prompt: { type: String, required: true, maxlength: 4000, select: false },
  chatId: { type: mongoose.Schema.Types.ObjectId, ref: 'AssistantChat', default: null },
  context: { type: mongoose.Schema.Types.Mixed, default: {} },
  status: { type: String, enum: ['queued', 'running', 'completed', 'failed', 'cancel_requested', 'cancelled'], default: 'queued', index: true },
  progress: { type: Number, default: 0, min: 0, max: 100 },
  completedSteps: { type: Number, default: 0, min: 0, max: 4 },
  result: { type: mongoose.Schema.Types.Mixed, default: null },
  errorCode: { type: String, default: '', maxlength: 80 },
  cancelRequestedAt: { type: Date, default: null },
  startedAt: { type: Date, default: null },
  completedAt: { type: Date, default: null },
}, { timestamps: true });
schema.index({ actorId: 1, createdAt: -1 });

module.exports = mongoose.models.AssistantTask || mongoose.model('AssistantTask', schema);
