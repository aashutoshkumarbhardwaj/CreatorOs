const AssistantUsageCounter = require('../model/assistantUsageCounter');

function utcDay(date = new Date()) { return date.toISOString().slice(0, 10); }
async function reserveCall(actorId) {
  const limit = Math.max(1, Math.min(1000, Number.parseInt(process.env.AI_AGENT_DAILY_CALL_LIMIT, 10) || 100));
  const day = utcDay();
  const counter = await AssistantUsageCounter.findOneAndUpdate({ actorId, day }, { $inc: { calls: 1 }, $setOnInsert: { actorId, day } }, { upsert: true, new: true, runValidators: true });
  if (counter.calls > limit) {
    await AssistantUsageCounter.updateOne({ _id: counter._id }, { $inc: { calls: -1 } });
    const error = new Error('Your daily CreatorOS Assistant model-call limit has been reached. Try again tomorrow.'); error.status = 429; error.code = 'AI_DAILY_LIMIT'; throw error;
  }
  return counter;
}
async function recordTokens(actorId, usage = {}) {
  const inputTokens = Number(usage.prompt_tokens ?? usage.input_tokens ?? usage.promptTokenCount ?? 0) || 0;
  const outputTokens = Number(usage.completion_tokens ?? usage.output_tokens ?? usage.candidatesTokenCount ?? 0) || 0;
  await AssistantUsageCounter.updateOne({ actorId, day: utcDay() }, { $inc: { inputTokens, outputTokens } });
  return { inputTokens, outputTokens };
}

module.exports = { utcDay, reserveCall, recordTokens };
