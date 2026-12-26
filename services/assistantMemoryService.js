const { z } = require('zod');
const AssistantMemory = require('../model/assistantMemory');

const inputSchema = z.object({ category: z.enum(['preference', 'brand_voice', 'approved_business_info', 'workflow']), key: z.string().trim().min(1).max(80), value: z.string().trim().min(1).max(2000), enabled: z.boolean().optional() }).strict();

async function list(actorId) {
  return AssistantMemory.find({ actorId }).select('category key value enabled createdAt updatedAt').sort({ category: 1, key: 1 }).lean();
}

async function save(actorId, raw) {
  const parsed = inputSchema.safeParse(raw);
  if (!parsed.success) { const error = new Error(parsed.error.issues[0]?.message || 'Invalid memory entry.'); error.status = 400; throw error; }
  return AssistantMemory.findOneAndUpdate({ actorId, category: parsed.data.category, key: parsed.data.key }, { $set: { value: parsed.data.value, enabled: parsed.data.enabled ?? true } }, { upsert: true, new: true, runValidators: true }).select('category key value enabled createdAt updatedAt').lean();
}

async function remove(actorId, id) {
  const row = await AssistantMemory.findOneAndDelete({ _id: id, actorId });
  if (!row) { const error = new Error('Memory entry not found.'); error.status = 404; throw error; }
  return { deleted: true };
}

async function relevant(actorId, prompt) {
  const tokens = String(prompt).toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) || [];
  const rows = await AssistantMemory.find({ actorId, enabled: true }).select('category key value').sort({ updatedAt: -1 }).limit(30).lean();
  const ranked = rows.map(row => ({ row, score: tokens.reduce((sum, token) => sum + (row.key.toLowerCase().includes(token) || row.value.toLowerCase().includes(token) ? 1 : 0), 0) })).sort((a, b) => b.score - a.score);
  return ranked.filter(item => item.score > 0).slice(0, 8).map(item => ({ category: item.row.category, key: item.row.key, value: item.row.value.slice(0, 500) }));
}

module.exports = { inputSchema, list, save, remove, relevant };
