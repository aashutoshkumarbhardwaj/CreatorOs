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
  const producer = ["dm-queue", "dm-dead-letter"].includes(label);
  const connection = new IORedis(REDIS_URI, {
    maxRetriesPerRequest: producer ? 1 : null,
    connectTimeout: 5000,
    ...(label === "dm-health" ? { commandTimeout: 3000, retryStrategy: () => null } : {}),
    ...(producer ? { commandTimeout: 5000, retryStrategy: attempt => attempt <= 2 ? 100 * attempt : null } : {}),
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

const studio = require('./dmStudio');
const conversation = require('./dmConversation');

async function deferReply(job, rule, timestamp) {
  if (!rule.studio?.delay) return false;
  const delay = timestamp + rule.studio.delay * 1000 - Date.now();
  if (delay <= 0) return false;
  const planned = { id: String(rule._id), version: +rule.updatedAt };
  await dmQueue.add(job.name, { ...job.data, planned }, {
    delay, jobId: 'delayed-' + job.data.eventId, attempts: 5,
    backoff: { type: 'exponential', delay: 2000 }, removeOnComplete: 5000,
  });
  return true;
}

// An ambiguous outcome must never release a reservation for another send.
function ambiguous(error) {
  return !error.status || error.status >= 500 || ['DM_REQUEST_TIMEOUT', 'DM_DELIVERY_AMBIGUOUS'].includes(error.code);
}

function confirmed(id) {
  if (!id) throw Object.assign(new Error('Missing delivery confirmation'), { code: 'DM_DELIVERY_AMBIGUOUS' });
  return id;
}

// A withdrawal, disconnect or edit may arrive while Graph lookups run.
async function stillApproved(account, rule, senderId, isComment) {
  const [active, connected, suppressed, handedOff] = await Promise.all([
    (isComment ? DmCommentTrigger : DmTrigger).exists({
      _id: rule._id, accountId: account._id, updatedAt: rule.updatedAt,
      ...(isComment ? {status: 'active', ownerId: account.ownerId} : {isActive:true, creatorId:account.ownerId})
    }),
    DmConnectedAccount.exists({ _id: account._id, ownerId:account.ownerId, updatedAt: account.updatedAt,
      status:'connected', ...instagramProvider.tokenValidityQuery() }),
    DmSuppressedContact.exists({ accountId: account._id, recipientId: String(senderId) }),
    require("../model/instagramThread").exists({ accountId: account._id, senderId: String(senderId), handedOff: true }),
  ]);
  return active && connected && !suppressed && !handedOff;
}

async function processIncomingDm(job) {
  const { senderId, recipientId, message, eventId, timestamp } = job.data;
  let connected = await DmConnectedAccount.findOne({
    provider: "instagram",
    providerUserId: String(recipientId || ""),
    status: "connected",
  }).select("+accessTokenCiphertext");
  if (!connected) return { skipped: true, reason: "unknown_connected_account" };
  connected = await require("./instagramAccountService").promotePendingAuthorization(connected, job.data);
  await require("./instagramEvents").received(connected, job.data, "dm");
  if (!senderId || [connected.providerUserId, connected.appScopedUserId].includes(String(senderId))) return { skipped: true, reason: 'own_message' };
  const inboxData = job.data.protectedReply ? { ...job.data, ...JSON.parse(decryptToken(job.data.protectedReply)) } : job.data;
  await require("./instagramInbox").recordIncoming(connected, inboxData);
  if (inboxData.inboxOnly) return { skipped: true, reason: "attachment_without_text_recorded" };
  const normalizedMessage = String(inboxData.message || "").trim().toLowerCase();
  if (['stop', 'unsubscribe', 'cancel', 'end', 'quit'].includes(normalizedMessage)) {
    await DmSuppressedContact.updateOne(
      { accountId: connected._id, recipientId: String(senderId) },
      { $set: { ownerId: connected.ownerId, reason: 'user_opt_out' } },
      { upsert: true, runValidators: true },
    );
    await conversation.clear(connected,senderId);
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
  if (!instagramProvider.isTokenCurrent(connected)) {
    await DmConnectedAccount.updateOne({ _id: connected._id }, { $set: { status: "reconnect_required", healthErrorCode: "TOKEN_EXPIRED" } });
    return { skipped: true, reason: "account_token_expired" };
  }
  await refreshTokenIfNeeded(connected);
  if (!connected.webhook?.subscribed) return { skipped: true, reason: "webhook_not_subscribed" };

  const data=job.data.protectedReply ? {...job.data,...JSON.parse(decryptToken(job.data.protectedReply))} : job.data;
  const token=decryptToken(connected.accessTokenCiphertext);
  const flow=await conversation.resume(connected,data,token);
  if(flow?.skip)return {skipped:true,reason:'conversation_ineligible'};
  const triggers = flow ? [] : await DmTrigger.find({
    creatorId: connected.ownerId,
    accountId: connected._id,
    isActive: true,
  });
  const kind = data.mention ? 'mention' : data.sharedId ? 'share' : data.story ? 'story' : 'dm';
  const priority = rule => (rule.studio?.any ? 2 : 0) + (rule.studio?.storyId ? 0 : 1);
  const question = data.postback && connected.profileTools?.questions?.find(q=>q.key===data.postback);
  if(data.postback && (!question || process.env.INSTAGRAM_PROFILE_VERIFIED!=='true'|| !connected.webhook.subscribedFields.includes('messaging_postbacks')))
    return {skipped:true,reason:'unknown_postback'};
  const matchedTrigger = flow?.rule || (question?triggers.find(r=>r.id===question.rule&&r.studio?.kind==='dm'&&+r.updatedAt===question.version&&r.activatedAt&&+r.activatedAt<=timestamp):triggers
    .sort((a,b) => priority(a)-priority(b))
    .find(rule => (!rule.studio?.sharedId || rule.studio.sharedId===data.sharedId) && (!rule.studio?.storyId || rule.studio.storyId===job.data.storyId) && (rule.studio?.kind || 'dm') === kind && studio.matches(rule, normalizedMessage, timestamp, job.data.planned)));
  if (!matchedTrigger) {
    if(kind==='dm' && !data.postback && !data.planned && !data.protectedReply && !studio.blocked(connected,kind))
      await require('./dmReview').capture(connected,data);
    return { skipped: true, reason: "no_matching_trigger" };
  }
  await require("./instagramEvents").matched(connected, eventId, matchedTrigger._id);
  if (studio.blocked(connected, kind)) return { skipped: true, reason: 'delivery_blocked' };
  if (!flow && await deferReply(job,matchedTrigger,Number(timestamp))) return { delayed: true };
  const responseText = flow ? flow.text : matchedTrigger.studio ?
    studio.composeDm.starter(matchedTrigger.studio) || studio.composeDm(matchedTrigger.responseText,matchedTrigger.studio)
    : String(matchedTrigger.responseText || matchedTrigger.responseUrl || "").trim();
  if (!responseText) return { skipped: true, reason: "workflow_has_no_message" };
  if (Buffer.byteLength(responseText, "utf8") > 1000) return { skipped: true, reason: "workflow_message_exceeds_provider_limit" };
  const deliveryEventId = eventId || job.id;
  const reservation = await reserveDmDelivery(connected._id, deliveryEventId, matchedTrigger._id,flow?.stage);
  if (!reservation.claimed) {
    return { skipped: true, reason: reservation.delivery.status === "sent" ? "already_sent" : reservation.delivery.status === "unknown" ? "delivery_status_unknown" : "already_reserved" };
  }

  let claimedFlow=false;
  try {
    await enforcePerAccountRateLimit(connected._id);
    if (!await stillApproved(connected, matchedTrigger, senderId, flow?.session.comment) || !isWithinInstagramMessagingWindow(timestamp)) {
      await releaseDmDelivery(connected._id, deliveryEventId);
      return { skipped: true, reason: 'delivery_no_longer_authorized' };
    }
    const attachment=await conversation.buildPrimary(connected,flow);
    if(flow && !await conversation.claim(flow)){
      await releaseDmDelivery(connected._id,deliveryEventId);
      return {skipped:true,reason:'already_handled'};
    }
    claimedFlow=Boolean(flow);
    await require("./instagramInbox").prepareOutgoing(connected, senderId, deliveryEventId, responseText);
    await require("./instagramEvents").attempt(connected, eventId);
    const result = attachment ? {success:true,messageId:(attachment.single ?
      await instagramProvider.forAccount(connected).sendButton(connected.providerUserId,senderId,responseText,attachment.single.title,attachment.single.url,token)
      : await instagramProvider.forAccount(connected).sendAttachment(connected.providerUserId,senderId,attachment,token)).message_id}
      : await sendInstagramDM(senderId,responseText,{accountId:connected.providerUserId,accessToken:token,account:connected});
    claimedFlow=false;
    await markDmDeliverySent(connected._id, deliveryEventId, confirmed(result.messageId));
    await require("./instagramInbox").settle(connected, deliveryEventId, "accepted", result.messageId);
    await require("./instagramEvents").outcome(connected, eventId, "accepted");
    if(flow) await conversation.complete(flow,data,dmQueue);
    else await conversation.open(connected,matchedTrigger,senderId,false);
    return result;
  } catch (error) {
    await require("./instagramAccountService").recordProviderFailure(connected, error);
    await require("./instagramEvents").outcome(connected, eventId, ambiguous(error) ? "unknown" : "failed", error.code);
    await require("./instagramInbox").settle(connected, deliveryEventId, ambiguous(error) ? "unknown" : "failed");
    // Provider timeouts may have accepted the request before the connection
    // failed. Retaining the reservation prevents a blind duplicate send.
    if (ambiguous(error)) {
      await markDmDeliveryUnknown(connected._id, deliveryEventId, error.code || `PROVIDER_${error.status}`);
      throw error;
    }
    if(claimedFlow) await conversation.restore(flow);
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
  if (account.loginMode === "unified") return instagramProvider.isTokenCurrent(account);
  if (!account.tokenExpiresAt) return false;
  const now = Date.now();
  const remaining = account.tokenExpiresAt.getTime() - now;
  if (remaining <= 0) return false;
  if (remaining > 7 * 24 * 60 * 60 * 1000 || now - account.tokenIssuedAt.getTime() < 24 * 60 * 60 * 1000) return true;
  if (!account.permissions?.includes('instagram_business_basic')) return true;
  const refreshed = await instagramProvider.refreshLongLivedToken(decryptToken(account.accessTokenCiphertext));
  account.accessTokenCiphertext = encryptToken(refreshed.access_token);
  account.tokenIssuedAt = new Date();
  account.tokenExpiresAt = new Date(Date.now() + Number(refreshed.expires_in || 5184000) * 1000);
  const saved = await DmConnectedAccount.findOneAndUpdate({ _id: account._id, ownerId: account.ownerId,
    updatedAt: account.updatedAt, status: 'connected', deletionRequestId: { $exists: false },
  }, { $set: { accessTokenCiphertext: account.accessTokenCiphertext, tokenIssuedAt: account.tokenIssuedAt, tokenExpiresAt: account.tokenExpiresAt } }, { new: true }).select('+accessTokenCiphertext');
  if (!saved) throw Object.assign(new Error('Instagram authorization changed during refresh.'), { code: 'INSTAGRAM_CONNECTION_CHANGED' });
  account.updatedAt = saved.updatedAt;
  return true;
}

async function processInstagramComment(job) {
  const { accountId, commentId, eventId, live } = job.data;
  if (!accountId || !commentId || !eventId) return { skipped: true, reason: "invalid_comment_event" };
  let account = await DmConnectedAccount.findOne({ provider: "instagram", providerUserId: String(accountId), status: "connected" }).select("+accessTokenCiphertext");
  if (!account) return { skipped: true, reason: "unknown_connected_account" };
  account = await require("./instagramAccountService").promotePendingAuthorization(account, job.data);
  await require("./instagramEvents").received(account, job.data, "comment");
  if (!instagramProvider.isTokenCurrent(account)) {
    await DmConnectedAccount.updateOne({ _id: account._id }, { $set: { status: "reconnect_required", healthErrorCode: "TOKEN_EXPIRED" } });
    return { skipped: true, reason: "account_token_expired" };
  }
  await refreshTokenIfNeeded(account);
  if (!instagramProvider.hasPermission(account, 'manage_comments') || !instagramProvider.hasPermission(account, 'manage_messages')) {
    return { skipped: true, reason: "comment_reply_permissions_unverified" };
  }
  if (!account.webhook?.subscribed || !account.webhook?.subscribedFields?.includes(live ? "live_comments" : "comments")) {
    return { skipped: true, reason: "comment_webhook_not_subscribed" };
  }

  if (studio.blocked(account, live ? 'live' : 'post')) return { skipped:true, reason:'delivery_blocked' };
  const accessToken = decryptToken(account.accessTokenCiphertext);
  const details = live ? { timestamp: job.data.notificationTime, text: job.data.liveText }
    : await instagramProvider.forAccount(account).getCommentDetails(commentId, accessToken);
  const fromId = details.from?.id || job.data.fromId;
  if (!fromId || (job.data.fromId && String(fromId) !== String(job.data.fromId))) return { skipped: true, reason: 'sender_unverified' };
  const createdAt = normalizeTimestamp(details.timestamp);
  const age = Date.now() - createdAt;
  if (!Number.isFinite(createdAt) || createdAt > Date.now() + 5 * 60 * 1000 || age < 0 || age >= (live ? 60000 : 7 * 24 * 60 * 60 * 1000)) {
    return { skipped: true, reason: "comment_private_reply_deadline_expired_or_unknown" };
  }
  if ([account.providerUserId, account.appScopedUserId].includes(String(fromId))) {
    return { skipped: true, reason: "own_comment" };
  }
  if (fromId && await DmSuppressedContact.exists({ accountId: account._id, recipientId: String(fromId) })) {
    return { skipped: true, reason: "recipient_opted_out" };
  }
  const commentText = String(details.text || "").trim().toLowerCase();
  if (['stop','unsubscribe','cancel','end','quit'].includes(commentText)) {
    await DmSuppressedContact.updateOne(
      { accountId: account._id, recipientId: String(fromId) },
      { $set: { ownerId: account.ownerId, reason: 'user_opt_out' } },
      { upsert: true, runValidators: true },
    );
    await conversation.clear(account,fromId);
    return { skipped: true, reason: 'recipient_opted_out' };
  }
  const mediaId = String(details.media?.id || job.data.mediaId || "");
  if (!mediaId) return { skipped: true, reason: "comment_media_unavailable" };
  const mediaInfo = live ? { media_product_type: 'LIVE' } : await instagramProvider.forAccount(account).getMediaProductType(mediaId, accessToken);
  const mediaType = mediaInfo.media_product_type || details.media?.media_product_type || job.data.mediaProductType;
  if (!mediaType) return { skipped: true, reason: "comment_media_type_unavailable" };
  if (mediaType === 'REELS' && process.env.INSTAGRAM_REELS_VERIFIED !== 'true') return { skipped: true, reason: 'reels_comment_webhook_not_supported' };
  if (!['FEED','AD','REELS'].includes(mediaType) && !live) return { skipped: true, reason: 'unsupported_comment_media_type' };
  if(!live && account.triage?.comments && studio.owns(account,mediaInfo)){
    const flagged=await require('./dmReview').capture(account,{eventId,commentId,mediaId,senderId:fromId,message:details.text,timestamp:createdAt});
    if(flagged)return {skipped:true,reason:'comment_needs_review'};
  }
  const workflows = await DmCommentTrigger.find({
    ownerId: account.ownerId, accountId: account._id, status: 'active',
    mediaId: { $in: [mediaId, '@any', '@next'] }, mediaProductType: ['FEED','REELS'].includes(mediaType)?{$in:[mediaType,'FEED_OR_REELS']}:mediaType,
  });
  // A specific target and keyword take priority over broad catch-all rules.
  const rank = rule => (rule.studio?.any ? 3 : 0) + (rule.mediaId === mediaId ? 0 : rule.mediaId === '@next' ? 1 : 2);
  let workflow, candidate;
  for (const item of workflows.sort((a,b) => rank(a) - rank(b))) {
    const matched=studio.matches(item, commentText, createdAt, job.data.planned);
    if (!matched && (candidate || !item.studio?.intent || !studio.matches(item,commentText,createdAt,job.data.planned,true)))continue;
    if (item.studio) {
      if (studio.blocked(account,item.studio.kind) || (!live && !studio.owns(account, mediaInfo))) continue;
      if (item.studio.scope === 'next' && !await studio.nextMatches(item,account,mediaId,accessToken)) continue;
    }
    if(!matched){candidate=item;continue}
    workflow = item;
    break;
  }
  // Spend at most one metered call when deterministic matching finds no reply.
  if (!workflow && candidate && await studio.intentMatch(account,candidate,commentText)) workflow=candidate;
  if (!workflow) return { skipped: true, reason: "no_matching_comment_workflow" };
  await require("./instagramEvents").matched(account, eventId, workflow._id);
  if (await deferReply(job,workflow,createdAt)) return { delayed: true };
  const reply = workflow.studio ? studio.composeDm.starter(workflow.studio) || studio.composeDm(workflow.responseText,workflow.studio) : [workflow.responseText, workflow.resourceUrl].filter(Boolean).join("\n");
  if (Buffer.byteLength(reply, "utf8") > 1000) return { skipped: true, reason: "workflow_message_exceeds_provider_limit" };

  const reservation = await reserveDmDelivery(account._id, `comment:${eventId}`, workflow._id);
  if (!reservation.claimed) {
    return { skipped: true, reason: reservation.delivery.status === "sent" ? "already_sent" : reservation.delivery.status === "unknown" ? "delivery_status_unknown" : "already_reserved" };
  }
  try {
    await enforcePerAccountRateLimit(account._id);
    if (!await stillApproved(account,workflow,fromId,true) || Date.now()-createdAt >= (live ? 60000 : 7*86400000)) {
      await releaseDmDelivery(account._id, `comment:${eventId}`);
      return { skipped: true, reason: 'delivery_no_longer_authorized' };
    }
    if (live && !await instagramProvider.forAccount(account).liveNow(account.providerUserId,mediaId,accessToken)) {
      await releaseDmDelivery(account._id, `comment:${eventId}`);
      return { skipped: true, reason: 'broadcast_not_active' };
    }
    await require("./instagramInbox").prepareOutgoing(account, fromId, `comment:${eventId}`, reply);
    await require("./instagramEvents").attempt(account, eventId);
    const result = await instagramProvider.forAccount(account).sendCommentPrivateReply(account.providerUserId, commentId, reply, accessToken);
    await markDmDeliverySent(account._id, `comment:${eventId}`, confirmed(result.message_id));
    await require("./instagramInbox").settle(account, `comment:${eventId}`, "accepted", result.message_id);
    await require("./instagramEvents").outcome(account, eventId, "accepted");
    await conversation.open(account,workflow,fromId,true);
    // Only acknowledge publicly after private acceptance. Never replay either
    // side effect when the second request fails or its outcome is ambiguous.
    if (workflow.studio?.publicReply && await stillApproved(account,workflow,fromId,true)) {
      let publicReplyStatus;
      try {
        await enforcePerAccountRateLimit(account._id);
        const choices=[workflow.studio.publicReply,...(workflow.studio.alternatives||[])];
        const response = await instagramProvider.forAccount(account).replyToComment(commentId, choices[require('node:crypto').randomInt(choices.length)], accessToken);
        publicReplyStatus = response?.id ? 'sent' : 'unknown';
      } catch (err) { publicReplyStatus = ambiguous(err) ? 'unknown' : 'failed'; }
      await require('../model/dmDelivery').updateOne({ _id: reservation.delivery._id }, { $set: { publicReplyStatus } });
    }
    return { success: true, privateReply: true, messageId: result.message_id || null };
  } catch (error) {
    await require("./instagramAccountService").recordProviderFailure(account, error);
    await require("./instagramEvents").outcome(account, eventId, ambiguous(error) ? "unknown" : "failed", error.code);
    await require("./instagramInbox").settle(account, `comment:${eventId}`, ambiguous(error) ? "unknown" : "failed");
    if (ambiguous(error)) {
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
  if (job.name === "instagram-status") return require("./instagramInbox").processStatus(job.data);
  if (job.name === "instagram-manual-reply") return require("./instagramInbox").sendManual(job.data);
  if (job.name === "instagram-data-deletion") return require("./instagramLifecycle").processDeletion(job.data);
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
    console.log(JSON.stringify({ event: "dm_job_completed", jobId: job.id, result: result?.skipped ? result.reason : result?.delayed ? "scheduled" : "api_accepted" }));
  });
  dmWorker.on("failed", async (job, error) => {
    console.error(JSON.stringify({ event: "dm_job_failed", jobId: job?.id || null, code: error?.code || "UNKNOWN", attemptsMade: job?.attemptsMade || 0 }));
    if (job && job.opts?.attempts && job.attemptsMade >= job.opts.attempts && dmDeadLetterQueue) {
      try {
        await dmDeadLetterQueue.add("failed-dm", {
          originalJobId: job.id,
          eventId: job.data?.eventId,
          provider: job.data?.provider || "instagram",
          accountId: job.data?.recipientId || job.data?.accountId,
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

async function purgeAccountJobs(providerIds, accountIds) {
  const threads = await require('../model/instagramThread').find({ accountId: { $in: accountIds } }).select('_id').limit(10001).lean();
  if (threads.length > 10000) throw Object.assign(new Error('Conversation deletion scan requires operator review.'), { code: 'DELETION_QUEUE_SCAN_LIMIT' });
  const threadIds = new Set(threads.map(row => String(row._id)));
  for (const queue of [dmQueue, dmDeadLetterQueue].filter(Boolean)) {
    if (typeof queue.getJobs !== 'function') continue;
    const count = await queue.getJobCounts('waiting', 'active', 'delayed', 'failed', 'completed');
    if (Object.values(count).reduce((sum, n) => sum + n, 0) > 10000) throw Object.assign(new Error('Queue exceeds bounded deletion scan; operator review required.'), { code: 'DELETION_QUEUE_SCAN_LIMIT' });
    const jobs = await queue.getJobs(['waiting', 'active', 'delayed', 'failed', 'completed'], 0, 9999);
    const affected = jobs.filter(job => providerIds.has(String(job.data?.recipientId || job.data?.accountId)) || accountIds.some(id => String(id) === String(job.data?.accountId)) || threadIds.has(String(job.data?.threadId)));
    for (const job of affected) {
      if (await job.isActive()) throw Object.assign(new Error('An associated job is still active; deletion will retry.'), { code: 'DELETION_WAITING_FOR_JOB' });
      await job.remove();
    }
  }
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
    const result = await instagramProvider.forAccount(options.account).sendMessage(accountId, recipientId, text, accessToken, timeoutMs);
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
  enforcePerAccountRateLimit,
  purgeAccountJobs,
};
Object.defineProperty(exported, "dmWorker", { enumerable: true, get: () => dmWorker });
module.exports = exported;
