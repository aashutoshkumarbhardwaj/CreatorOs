if (!["production", "test"].includes(process.env.NODE_ENV)) {
  require("dotenv").config();
  require("dotenv").config({ path: ".env.local", override: true });
}

const os = require("os");
const IORedis = require("ioredis");
const mongoose = require("mongoose");
const connectDB = require("../connect");
const { startDmWorker, closeDmWorker, queueConfigured } = require("../services/dmQueueService");

const HEARTBEAT_KEY = "creatoros:dm-worker:heartbeat";
const HEARTBEAT_TTL_SECONDS = 30;
let heartbeatConnection;
let heartbeatTimer;
let shuttingDown = false;

async function start() {
  if (!queueConfigured) throw new Error("REDIS_URI or REDIS_URL is required to start the DM worker.");
  if (!process.env.MONGODB_URI) throw new Error("MONGODB_URI is required to start the DM worker.");
  await connectDB();
  await Promise.all([require('../model/dmDelivery'),require('../model/dmSuppressedContact'),
    ...Object.values(require('../model/dmConversation'))].map(model => model.init()));
  const unique = (await require('../model/dmDelivery').collection.indexes()).some(index =>
    index.unique && index.key.creatorId === 1 && index.key.eventId === 1 && Object.keys(index.key).length === 2);
  if (!unique) throw new Error('DM delivery requires a unique account/event index.');
  const worker = startDmWorker();
  await worker.waitUntilReady();
  heartbeatConnection = new IORedis(process.env.REDIS_URI || process.env.REDIS_URL, {
    maxRetriesPerRequest: null,
    connectTimeout: 5000,
  });
  const writeHeartbeat = () => heartbeatConnection.set(
    HEARTBEAT_KEY,
    JSON.stringify({ status: "running", instance: os.hostname(), updatedAt: new Date().toISOString() }),
    "EX",
    HEARTBEAT_TTL_SECONDS,
  );
  await writeHeartbeat();
  heartbeatTimer = setInterval(() => writeHeartbeat().catch((error) => {
    console.error(JSON.stringify({ event: "dm_worker_heartbeat_failed", code: error.code || "UNKNOWN" }));
  }), 10000);
  heartbeatTimer.unref();
  console.log(JSON.stringify({ event: "dm_worker_started", instance: os.hostname(), concurrency: process.env.DM_WORKER_CONCURRENCY || 10 }));
}

async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(JSON.stringify({ event: "dm_worker_shutdown", signal }));
  if (heartbeatTimer) clearInterval(heartbeatTimer);
  if (heartbeatConnection) {
    try { await heartbeatConnection.del(HEARTBEAT_KEY); } catch (_) { /* Redis may already be down. */ }
    heartbeatConnection.disconnect();
  }
  await closeDmWorker();
  if (mongoose.connection.readyState !== 0) await mongoose.disconnect();
}

if (require.main === module) {
  process.on("SIGTERM", () => shutdown("SIGTERM").finally(() => process.exit(0)));
  process.on("SIGINT", () => shutdown("SIGINT").finally(() => process.exit(0)));
  start().catch((error) => {
    console.error(JSON.stringify({ event: "dm_worker_start_failed", code: error.code || "UNKNOWN", message: error.message }));
    shutdown("START_FAILURE").finally(() => process.exit(1));
  });
}

module.exports = { start, shutdown, HEARTBEAT_KEY, HEARTBEAT_TTL_SECONDS };
