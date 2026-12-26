const redisUrl = process.env.REDIS_URI || process.env.REDIS_URL;
let queue = null;
if (redisUrl) {
  const { Queue } = require('bullmq');
  const IORedis = require('ioredis');
  const connection = new IORedis(redisUrl, { maxRetriesPerRequest: null, connectTimeout: 5000, lazyConnect: true });
  connection.on('error', error => console.error(JSON.stringify({ event: 'assistant_queue_redis_error', code: error.code || 'REDIS_ERROR' })));
  queue = new Queue('creatoros-ai-agent', { connection, defaultJobOptions: { attempts: 3, backoff: { type: 'exponential', delay: 1500 }, removeOnComplete: 500, removeOnFail: 1000 } });
}

async function enqueue(task) {
  if (!queue) { const error = new Error('Durable assistant tasks require REDIS_URI or REDIS_URL.'); error.status = 503; error.code = 'ASSISTANT_QUEUE_UNAVAILABLE'; throw error; }
  await queue.add('run-agent-task', { taskId: String(task._id) }, { jobId: String(task._id) });
}
async function getHealth() {
  if (!queue) return { configured: false, status: 'unavailable' };
  const counts = await queue.getJobCounts('waiting', 'active', 'delayed', 'failed', 'completed');
  return { configured: true, status: 'configured', counts };
}
async function cancel(jobId) {
  if (!queue) return false;
  const job = await queue.getJob(String(jobId));
  if (!job) return false;
  try { await job.remove(); return true; } catch (_) { return false; }
}
async function getJobState(jobId) {
  if (!queue) return null;
  const job = await queue.getJob(String(jobId));
  return job ? { state: await job.getState(), progress: job.progress } : null;
}
async function close() { if (queue) await queue.close(); }

module.exports = { queue, enqueue, getHealth, cancel, getJobState, close };
