const crypto = require("crypto");
const DmConnectedAccount = require("../model/dmConnectedAccount");
const DmTrigger = require("../model/dmTrigger");
const DmCommentTrigger = require("../model/dmCommentTrigger");
const DmSuppressedContact = require("../model/dmSuppressedContact");
const { decryptToken, encryptToken } = require("../utils/dmTokenCrypto");
const instagramProvider = require("./instagramLoginProvider");
const {
  reserveDmDelivery,
  markDmDeliverySent,
  markDmDeliveryUnknown,
  releaseDmDelivery,
} = require("./dmDeliveryService");

const REDIS_URI = process.env.REDIS_URI || process.env.REDIS_URL;
const { UPSTASH_REDIS_REST_URL, UPSTASH_REDIS_REST_TOKEN } = process.env;
const DEFAULT_DM_REQUEST_TIMEOUT_MS = 15000;
const INSTAGRAM_STANDARD_MESSAGING_WINDOW_MS = 24 * 60 * 60 * 1000;

function isWithinInstagramMessagingWindow(timestamp, now = Date.now()) {
  const receivedAt = Number(timestamp);
  if (!Number.isFinite(receivedAt) || receivedAt <= 0) return false;
  if (receivedAt > now + 5 * 60 * 1000) return false;
  return now - receivedAt < INSTAGRAM_STANDARD_MESSAGING_WINDOW_MS;
}

async function enforcePerAccountRateLimit(accountId) {
  const client = dmQueue?.client;
  if (!client) return; // Unit/integration simulations without Redis never send externally.
  const redis = await client;
  const max = Math.max(1, Number(process.env.DM_ACCOUNT_RATE_MAX || 30));
  const windowMs = Math.max(1000, Number(process.env.DM_ACCOUNT_RATE_WINDOW_MS || 10000));
  const keySuffix = crypto.createHash("sha256").update(String(accountId)).digest("hex");
  const result = await redis.eval(
    "local n=redis.call('INCR',KEYS[1]); if n==1 then redis.call('PEXPIRE',KEYS[1],ARGV[1]); end; return {n,redis.call('PTTL',KEYS[1])}",
    1,
    `creatoros:dm:account-rate:${keySuffix}`,
    windowMs,
  );
  const count = Number(result?.[0] || 0);
  if (count > max) {
    const error = new Error("Per-account DM sending limit reached; the job will retry after the rate window.");
    error.code = "DM_ACCOUNT_RATE_LIMITED";
    error.status = 429;
    error.retryAfterMs = Number(result?.[1] || windowMs);
    throw error;
  }
}

function createFallbackQueue() {
  return {
    async add() {
      const error = new Error(
        "DM Automation is unavailable because the durable Redis queue is not configured.",
      );
      error.code = "DM_QUEUE_UNAVAILABLE";
      throw error;
    },
  };
}

let dmQueue = createFallbackQueue();
let dmWorker = null;
let dmDeadLetterQueue = null;

function createRedisConnection(label) {
  const IORedis = require("ioredis");
  const connection = new IORedis(REDIS_URI, {
    maxRetriesPerRequest: null,
    connectTimeout: 5000,
    lazyConnect: true,
  });

  connection.on("error", (err) => {
    console.error(`❌ Redis Connection Error (${label}):`, err.message);
  });

  return connection;
}

if (REDIS_URI) {
  const { Queue } = require("bullmq");
  const queueConnection = createRedisConnection("dm-queue");
  dmQueue = new Queue("dm-automation-queue", { connection: queueConnection });
  dmDeadLetterQueue = new Queue("dm-automation-dead-letter", {
    connection: createRedisConnection("dm-dead-letter"),
  });

  console.log("📦 DM Automation Queue initialized");
} else {
  console.warn(
    "📦 BullMQ DM Automation Queue disabled: REDIS_URI/REDIS_URL is not set.",
  );
}

if (UPSTASH_REDIS_REST_URL && UPSTASH_REDIS_REST_TOKEN) {
  console.log("📦 Upstash Redis REST client configured.");
}

async function processIncomingDm(job) {
  const { senderId, recipientId, message, eventId, timestamp } = job.data;
  const connected = await DmConnectedAccount.findOne({
    provider: "instagram",
    providerUserId: String(recipientId || ""),
    status: "connected",
  }).select("+accessTokenCiphertext");
  if (!connected) return { skipped: true, reason: "unknown_connected_account" };
  const normalizedMessage = String(message || "").trim().toLowerCase();
  if (['stop', 'unsubscribe', 'cancel', 'end', 'quit'].includes(normalizedMessage)) {
    await DmSuppressedContact.updateOne(
      { accountId: connected._id, recipientId: String(senderId) },
      { $set: { ownerId: connected.ownerId, reason: 'user_opt_out' } },
      { upsert: true, runValidators: true },
    );
    return { skipped: true, reason: "recipient_opted_out" };
  }
  if (['start', 'subscribe'].includes(normalizedMessage)) {
    await DmSuppressedContact.deleteOne({ accountId: connected._id, recipientId: String(senderId) });
    return { skipped: true, reason: "recipient_opt_in_recorded" };
  }
  if (await DmSuppressedContact.exists({ accountId: connected._id, recipientId: String(senderId) })) {
    return { skipped: true, reason: "recipient_opted_out" };
  }
  if (!isWithinInstagramMessagingWindow(timestamp)) {
    return { skipped: true, reason: "messaging_window_expired" };
  }
  if (connected.tokenExpiresAt <= new Date()) {
    await DmConnectedAccount.updateOne({ _id: connected._id }, { $set: { status: "reconnect_required", healthErrorCode: "TOKEN_EXPIRED" } });
    return { skipped: true, reason: "account_token_expired" };
  }
  await refreshTokenIfNeeded(connected);
  if (!connected.webhook?.subscribed) return { skipped: true, reason: "webhook_not_subscribed" };

  const triggers = await DmTrigger.find({
    creatorId: connected.ownerId,
    accountId: connected._id,
    isActive: true,
  });
  const matchedTrigger = triggers.find((trigger) => {
    const keywords = [...(trigger.keywords || []), trigger.keyword].filter(Boolean).map((word) => word.trim().toLowerCase());
    return keywords.some((word) => trigger.matchType === 'exact' ? normalizedMessage === word : normalizedMessage.includes(word));
  });
  if (!matchedTrigger) return { skipped: true, reason: "no_matching_trigger" };

  const responseText = String(matchedTrigger.responseText || matchedTrigger.responseUrl || "").trim();
  if (!responseText) return { skipped: true, reason: "workflow_has_no_message" };
  if (Buffer.byteLength(responseText, "utf8") > 1000) return { skipped: true, reason: "workflow_message_exceeds_provider_limit" };
  const deliveryEventId = eventId || job.id;
  const reservation = await reserveDmDelivery(connected._id, deliveryEventId);
  if (!reservation.claimed) {
    return { skipped: true, reason: reservation.delivery.status === "sent" ? "already_sent" : reservation.delivery.status === "unknown" ? "delivery_status_unknown" : "already_reserved" };
  }

  try {
    await enforcePerAccountRateLimit(connected._id);
    const result = await sendInstagramDM(senderId, responseText, {
      accountId: connected.providerUserId,
      accessToken: decryptToken(connected.accessTokenCiphertext),
    });
    await markDmDeliverySent(connected._id, deliveryEventId, result.messageId);
    return result;
  } catch (error) {
    // Provider timeouts may have accepted the request before the connection
    // failed. Retaining the reservation prevents a blind duplicate send.
    if (error.code === "DM_REQUEST_TIMEOUT" || error.code === "DM_DELIVERY_AMBIGUOUS" || error.status >= 500) {
      await markDmDeliveryUnknown(connected._id, deliveryEventId, error.code || `PROVIDER_${error.status}`);
      throw error;
    }
    await releaseDmDelivery(connected._id, deliveryEventId);
    throw error;
  }
}

function normalizeTimestamp(timestamp) {
  if (typeof timestamp === "number" || /^\d+$/.test(String(timestamp || ""))) {
    const numeric = Number(timestamp);
    return numeric < 100000000000 ? numeric * 1000 : numeric;
  }
  return Date.parse(timestamp);
}

async function refreshTokenIfNeeded(account) {
  const now = Date.now();
  const remaining = account.tokenExpiresAt.getTime() - now;
  if (remaining <= 0) return false;
  if (remaining > 7 * 24 * 60 * 60 * 1000 || now - account.tokenIssuedAt.getTime() < 24 * 60 * 60 * 1000) return true;
  if (!account.permissions?.includes('instagram_business_basic')) return true;
  const refreshed = await instagramProvider.refreshLongLivedToken(decryptToken(account.accessTokenCiphertext));
  account.accessTokenCiphertext = encryptToken(refreshed.access_token);
  account.tokenIssuedAt = new Date();
  account.tokenExpiresAt = new Date(Date.now() + Number(refreshed.expires_in || 5184000) * 1000);
  await account.save();
  return true;
}

async function processInstagramComment(job) {
  const { accountId, commentId, eventId, fromId } = job.data;
  if (!accountId || !commentId || !eventId) return { skipped: true, reason: "invalid_comment_event" };
  const account = await DmConnectedAccount.findOne({ provider: "instagram", providerUserId: String(accountId), status: "connected" }).select("+accessTokenCiphertext");
  if (!account) return { skipped: true, reason: "unknown_connected_account" };
  if (account.tokenExpiresAt <= new Date()) {
    await DmConnectedAccount.updateOne({ _id: account._id }, { $set: { status: "reconnect_required", healthErrorCode: "TOKEN_EXPIRED" } });
    return { skipped: true, reason: "account_token_expired" };
  }
  await refreshTokenIfNeeded(account);
  if (!account.permissions?.includes("instagram_business_manage_comments") || !account.permissions?.includes("instagram_business_manage_messages")) {
    return { skipped: true, reason: "comment_reply_permissions_unverified" };
  }
  if (!account.webhook?.subscribed || !account.webhook?.subscribedFields?.includes("comments")) {
    return { skipped: true, reason: "comment_webhook_not_subscribed" };
  }

  const accessToken = decryptToken(account.accessTokenCiphertext);
  const details = await instagramProvider.getCommentDetails(commentId, accessToken);
  const createdAt = normalizeTimestamp(details.timestamp);
  const age = Date.now() - createdAt;
  if (!Number.isFinite(createdAt) || createdAt > Date.now() + 5 * 60 * 1000 || age < 0 || age > 7 * 24 * 60 * 60 * 1000) {
    return { skipped: true, reason: "comment_private_reply_deadline_expired_or_unknown" };
  }
  if (fromId && String(fromId) === String(account.providerUserId)) {
    return { skipped: true, reason: "own_comment" };
  }
  if (fromId && await DmSuppressedContact.exists({ accountId: account._id, recipientId: String(fromId) })) {
    return { skipped: true, reason: "recipient_opted_out" };
  }
  const commentText = String(details.text || "").trim().toLowerCase();
  const mediaId = String(details.media?.id || job.data.mediaId || "");
  if (!mediaId) return { skipped: true, reason: "comment_media_unavailable" };
  const mediaInfo = await instagramProvider.getMediaProductType(mediaId, accessToken);
  const mediaType = mediaInfo.media_product_type || details.media?.media_product_type || job.data.mediaProductType;
  if (mediaType === "REELS") return { skipped: true, reason: "reels_comment_webhook_not_supported" };
  if (!mediaType) return { skipped: true, reason: "comment_media_type_unavailable" };
  if (!['FEED', 'AD'].includes(mediaType)) return { skipped: true, reason: "unsupported_comment_media_type" };

  const workflows = await DmCommentTrigger.find({
    ownerId: account.ownerId,
    accountId: account._id,
    mediaId,
    status: "active",
  });
  const workflow = workflows.find((item) => {
    if (item.activatedAt && createdAt < item.activatedAt.getTime()) return false;
    return item.keywords.some((keyword) => item.matchType === 'exact' ? commentText === keyword : commentText.includes(keyword));
  });
  if (!workflow) return { skipped: true, reason: "no_matching_comment_workflow" };
  const reply = [workflow.responseText, workflow.resourceUrl].filter(Boolean).join("\n");
  if (Buffer.byteLength(reply, "utf8") > 1000) return { skipped: true, reason: "workflow_message_exceeds_provider_limit" };

  const reservation = await reserveDmDelivery(account._id, `comment:${eventId}`);
  if (!reservation.claimed) {
    return { skipped: true, reason: reservation.delivery.status === "sent" ? "already_sent" : reservation.delivery.status === "unknown" ? "delivery_status_unknown" : "already_reserved" };
  }
  try {
    await enforcePerAccountRateLimit(account._id);
    const result = await instagramProvider.sendCommentPrivateReply(account.providerUserId, commentId, reply, accessToken);
    await markDmDeliverySent(account._id, `comment:${eventId}`, result.message_id);
    return { success: true, privateReply: true, messageId: result.message_id || null };
  } catch (error) {
    if (error.code === "DM_REQUEST_TIMEOUT" || error.code === "DM_DELIVERY_AMBIGUOUS" || error.status >= 500 || error.name === "TimeoutError" || error.name === "AbortError") {
      const failureCode = error.code || (error.name === "TimeoutError" || error.name === "AbortError" ? "DM_REQUEST_TIMEOUT" : `PROVIDER_${error.status}`);
      await markDmDeliveryUnknown(account._id, `comment:${eventId}`, failureCode);
      error.code = failureCode;
      throw error;
    }
    await releaseDmDelivery(account._id, `comment:${eventId}`);
    throw error;
  }
}

async function processDmJob(job) {
  return job.name === "process-comment" ? processInstagramComment(job) : processIncomingDm(job);
}

function startDmWorker(options = {}) {
  if (!REDIS_URI) {
    const error = new Error("Cannot start the DM worker without REDIS_URI or REDIS_URL.");
    error.code = "DM_QUEUE_UNAVAILABLE";
    throw error;
  }
  if (dmWorker) return dmWorker;
  const { Worker } = require("bullmq");
  const connection = createRedisConnection("dm-worker");
  dmWorker = new Worker("dm-automation-queue", processDmJob, {
    connection,
    concurrency: options.concurrency || Number(process.env.DM_WORKER_CONCURRENCY || 10),
    limiter: { max: Number(process.env.DM_GLOBAL_RATE_MAX || 50), duration: Number(process.env.DM_GLOBAL_RATE_DURATION_MS || 10000) },
  });
  dmWorker.on("completed", (job, result) => {
    console.log(JSON.stringify({ event: "dm_job_completed", jobId: job.id, result: result?.skipped ? result.reason : "delivered" }));
  });
  dmWorker.on("failed", async (job, error) => {
    console.error(JSON.stringify({ event: "dm_job_failed", jobId: job?.id || null, code: error?.code || "UNKNOWN", attemptsMade: job?.attemptsMade || 0 }));
    if (job && job.opts?.attempts && job.attemptsMade >= job.opts.attempts && dmDeadLetterQueue) {
      try {
        await dmDeadLetterQueue.add("failed-dm", {
          originalJobId: job.id,
          eventId: job.data?.eventId,
          provider: job.data?.provider || "instagram",
          accountId: job.data?.recipientId,
          failedAt: new Date().toISOString(),
          failureCode: error?.code || "UNKNOWN",
        }, { jobId: `failed-${job.id}` });
      } catch (dlqError) {
        console.error(JSON.stringify({ event: "dm_dead_letter_enqueue_failed", jobId: job.id, code: dlqError?.code || "UNKNOWN" }));
      }
    }
  });
  return dmWorker;
}

async function closeDmWorker() {
  const closing = [];
  if (dmWorker) {
    closing.push(dmWorker.close());
    dmWorker = null;
  }
  if (dmDeadLetterQueue) closing.push(dmDeadLetterQueue.close());
  if (REDIS_URI && dmQueue?.close) closing.push(dmQueue.close());
  await Promise.allSettled(closing);
}

async function getWorkerHealth() {
  if (!REDIS_URI) return { configured: false, status: "redis_not_configured", queueDepth: null };
  const connection = createRedisConnection("dm-health");
  try {
    await connection.connect();
    const [heartbeat, counts] = await Promise.all([
      connection.get("creatoros:dm-worker:heartbeat"),
      dmQueue.getJobCounts("waiting", "active", "delayed", "failed"),
    ]);
    let worker = null;
    try { worker = heartbeat ? JSON.parse(heartbeat) : null; } catch (_) { worker = null; }
    const healthy = Boolean(worker && worker.status === "running" && Date.now() - Date.parse(worker.updatedAt) < 30000);
    return {
      configured: true,
      status: healthy ? "healthy" : "worker_heartbeat_missing_or_stale",
      workerUpdatedAt: worker?.updatedAt || null,
      queueDepth: {
        waiting: counts.waiting || 0,
        active: counts.active || 0,
        delayed: counts.delayed || 0,
        failed: counts.failed || 0,
      },
    };
  } catch (error) {
    return { configured: true, status: "redis_unavailable", code: error.code || "REDIS_UNAVAILABLE", queueDepth: null };
  } finally {
    connection.disconnect();
  }
}

async function sendInstagramDM(recipientId, text, options = {}) {
  const accessToken = options.accessToken;
  const accountId = options.accountId;
  const timeoutMs = options.timeoutMs ?? DEFAULT_DM_REQUEST_TIMEOUT_MS;

  if (!accessToken) {
    const error = new Error(
      "Instagram creator access token is required for outbound DM delivery.",
    );
    error.code = "DM_CREDENTIAL_MISSING";
    throw error;
  }

  if (!recipientId || !accountId || !text) {
    throw new Error(
      "Recipient ID and message text are required for Instagram DM delivery.",
    );
  }

  let response;
  try {
    const result = await instagramProvider.sendMessage(accountId, recipientId, text, accessToken, timeoutMs);
    return { success: true, messageId: result?.message_id || null };
  } catch (error) {
    if (error?.name === "TimeoutError" || error?.name === "AbortError") {
      const timeoutError = new Error(
        `Instagram DM request timed out after ${timeoutMs}ms`,
        { cause: error },
      );
      timeoutError.code = "DM_REQUEST_TIMEOUT";
      throw timeoutError;
    }
    throw error;
  }

}

const exported = {
  dmQueue,
  startDmWorker,
  closeDmWorker,
  processIncomingDm,
  processInstagramComment,
  getWorkerHealth,
  queueConfigured: Boolean(REDIS_URI),
  sendInstagramDM,
  isWithinInstagramMessagingWindow,
};
Object.defineProperty(exported, "dmWorker", { enumerable: true, get: () => dmWorker });
module.exports = exported;
