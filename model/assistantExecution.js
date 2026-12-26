const mongoose = require('mongoose');

const executionSchema = new mongoose.Schema({
  actorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  conversationId: { type: mongoose.Schema.Types.ObjectId, ref: 'AssistantChat', default: null },
  tool: { type: String, required: true, maxlength: 80 },
  risk: { type: String, enum: ['read', 'low', 'approval_required'], required: true },
  status: { type: String, enum: ['succeeded', 'failed', 'approval_pending', 'approved', 'rejected'], required: true },
  inputHash: { type: String, required: true, select: false },
  durationMs: { type: Number, default: 0, min: 0 },
  errorCode: { type: String, maxlength: 80, default: '' },
  provider: { type: String, maxlength: 40, default: '' },
  model: { type: String, maxlength: 100, default: '' },
  inputTokens: { type: Number, min: 0, default: 0 },
  outputTokens: { type: Number, min: 0, default: 0 },
}, { timestamps: true });
executionSchema.index({ actorId: 1, createdAt: -1 });
executionSchema.index({ createdAt: 1 }, { expireAfterSeconds: 365 * 24 * 60 * 60 });

const approvalSchema = new mongoose.Schema({
  actorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  tool: { type: String, required: true, maxlength: 80 },
  input: { type: mongoose.Schema.Types.Mixed, required: true, select: false },
  inputHash: { type: String, required: true, select: false },
  status: { type: String, enum: ['pending', 'approved', 'rejected', 'expired'], default: 'pending', index: true },
  expiresAt: { type: Date, required: true, index: { expires: 0 } },
  resolvedAt: { type: Date, default: null },
}, { timestamps: true });
approvalSchema.index({ actorId: 1, status: 1, createdAt: -1 });

module.exports = {
  AssistantExecution: mongoose.models.AssistantExecution || mongoose.model('AssistantExecution', executionSchema),
  AssistantApproval: mongoose.models.AssistantApproval || mongoose.model('AssistantApproval', approvalSchema),
};
