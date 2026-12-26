if (process.env.NODE_ENV !== 'production') require('dotenv').config();
const { Worker } = require('bullmq');
const IORedis = require('ioredis');
const mongoose = require('mongoose');
const connectDB = require('../connect');
const AssistantTask = require('../model/assistantTask');
const { runAgent } = require('../services/agentHarness');

function createWorker() {
  const uri = process.env.REDIS_URI || process.env.REDIS_URL;
  if (!uri) throw new Error('REDIS_URI or REDIS_URL is required for assistant background tasks.');
  return new Worker('creatoros-ai-agent', async job => {
    await connectDB();
    const task = await AssistantTask.findById(job.data.taskId).select('+prompt');
    if (!task || ['cancelled', 'cancel_requested'].includes(task.status)) return { cancelled: true };
    task.status = 'running'; task.startedAt = new Date(); task.progress = 5; await task.save();
    try {
      const result = await runAgent({
        actor: { id: String(task.actorId), role: task.actorRole || 'creator' }, prompt: task.prompt,
        chatId: task.chatId ? String(task.chatId) : null, context: task.context || {}, runId: String(task._id), stepOffset: task.completedSteps || 0,
        shouldCancel: async () => Boolean(await AssistantTask.exists({ _id: task._id, status: 'cancel_requested' })),
        onChatCreated: async chatId => { await AssistantTask.updateOne({ _id: task._id }, { $set: { chatId } }); },
        onActionCompleted: async (completedSteps, chatId) => { await AssistantTask.updateOne({ _id: task._id }, { $set: { completedSteps, chatId, progress: Math.min(95, completedSteps * 20) } }); },
      });
      if (result.status === 'cancelled') {
        await AssistantTask.updateOne({ _id: task._id }, { $set: { status: 'cancelled', progress: 0, completedAt: new Date(), result } });
        return { taskId: String(task._id), status: 'cancelled' };
      }
      await AssistantTask.updateOne({ _id: task._id, status: { $ne: 'cancel_requested' } }, { $set: { status: 'completed', progress: 100, result, completedAt: new Date() } });
      await AssistantTask.updateOne({ _id: task._id, status: 'cancel_requested' }, { $set: { status: 'cancelled', completedAt: new Date() } });
      return { taskId: String(task._id), status: 'completed' };
    } catch (error) {
      await AssistantTask.updateOne({ _id: task._id }, { $set: { status: 'failed', errorCode: error.code || 'AGENT_TASK_FAILED', completedAt: new Date() } });
      throw error;
    }
  }, { connection: new IORedis(uri, { maxRetriesPerRequest: null, connectTimeout: 5000 }), concurrency: Math.max(1, Math.min(10, Number(process.env.AI_AGENT_WORKER_CONCURRENCY || 2))) });
}

async function start() {
  if (!process.env.MONGODB_URI) throw new Error('MONGODB_URI is required for assistant background tasks.');
  await connectDB();
  const worker = createWorker();
  worker.on('failed', (job, error) => console.error(JSON.stringify({ event: 'assistant_task_failed', taskId: job?.data?.taskId, code: error.code || 'AGENT_TASK_FAILED' })));
  await worker.waitUntilReady();
  return worker;
}

if (require.main === module) {
  let worker;
  const shutdown = async signal => { console.log(JSON.stringify({ event: 'assistant_worker_shutdown', signal })); if (worker) await worker.close(); if (mongoose.connection.readyState) await mongoose.disconnect(); process.exit(0); };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
  start().then(result => { worker = result; console.log(JSON.stringify({ event: 'assistant_worker_started', concurrency: worker.opts.concurrency })); }).catch(error => { console.error(JSON.stringify({ event: 'assistant_worker_start_failed', code: error.code || 'WORKER_START_FAILED', message: error.message })); process.exit(1); });
}

module.exports = { createWorker, start };
