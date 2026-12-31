const dmQueueService = require("../services/dmQueueService");
const asyncHandler = require("../utils/asyncHandler");

const crypto = require("crypto");

// Prefer exported dmQueue when present (#981 may add the export separately).
const dmQueue = dmQueueService && dmQueueService.dmQueue;

function buildEventId(senderId, recipientId, message, timestamp) {
  const messageId = message?.mid;
  const stableIdentity = messageId
    ? `${recipientId}:${senderId}:mid:${messageId}`
    : `${recipientId}:${senderId}:message:${message?.text || ""}:timestamp:${timestamp || ""}`;

  return crypto.createHash("sha256").update(stableIdentity).digest("hex");
}

// Verify the webhook from Meta (Instagram Login / Unified Login API)
const verifyWebhook = (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const verifyToken = String(process.env.INSTAGRAM_WEBHOOK_VERIFY_TOKEN || "").trim();

  if (!verifyToken) {
    console.error("[Webhook] INSTAGRAM_WEBHOOK_VERIFY_TOKEN is not configured");
    return res.sendStatus(500);
  }

  const mode = req.query["hub.mode"] ?? req.query["hub_mode"];
  const token = req.query["hub.verify_token"] ?? req.query["hub_verify_token"];
  const challenge = req.query["hub.challenge"] ?? req.query["hub_challenge"];

  if (
    typeof mode !== "string" ||
    typeof token !== "string" ||
    typeof challenge !== "string" ||
    !mode ||
    !token ||
    !challenge
  ) {
    return res.status(400).type("text/plain").send("Missing hub variables");
  }

  const expectedBuf = Buffer.from(verifyToken, "utf8");
  const receivedBuf = Buffer.from(token, "utf8");
  const tokenMatches =
    expectedBuf.length === receivedBuf.length &&
    crypto.timingSafeEqual(expectedBuf, receivedBuf);

  if (mode === "subscribe" && tokenMatches) {
    console.log("[Webhook] Meta webhook verified");
    return res.status(200).type("text/plain").send(challenge);
  }

  return res.sendStatus(403);
};

const verifyWebhookSignature = (req, res, next) => {
  const signature = req.headers["x-hub-signature-256"];

  if (!signature || typeof signature !== "string") {
    console.warn("[Webhook] Missing X-Hub-Signature-256 header");
    return res.sendStatus(403);
  }

  const APP_SECRET = String(process.env.INSTAGRAM_APP_SECRET || "").trim();

  if (!APP_SECRET) {
    console.error("[Webhook] INSTAGRAM_APP_SECRET is not configured");
    return res.sendStatus(500);
  }

  const payload = req.rawBody;

  if (!payload) {
    console.error(
      "[Webhook] Raw body is missing. Ensure express.json({verify: ...}) is configured.",
    );
    return res.sendStatus(500);
  }

  const expectedSignature =
    "sha256=" +
    crypto.createHmac("sha256", APP_SECRET).update(payload).digest("hex");

  try {
    if (
      crypto.timingSafeEqual(
        Buffer.from(signature),
        Buffer.from(expectedSignature),
      )
    ) {
      return next();
    }
  } catch (e) {
    // catch error if buffer lengths don't match
  }

  console.warn("[Webhook] Invalid signature");
  return res.sendStatus(403);
};

async function enqueueDmEvent(eventId, senderId, messageText, recipientId, timestamp, story, context) {
  if (!dmQueue || typeof dmQueue.add !== "function") {
    throw new Error("DM queue unavailable");
  }

  await dmQueue.add(
    "process-dm",
    {
      senderId: senderId,
      recipientId: recipientId,
      ...(/^email\s/i.test(messageText.trim()) ?
        { protectedReply:require('../utils/dmTokenCrypto').encryptToken(JSON.stringify({message:messageText})) } :
        { message:messageText, triggerKeyword:messageText.toLowerCase() }),
      provider: "instagram",
      eventId: eventId,
      timestamp,
      ...context,
      ...(story ? { story: true, ...(story.id ? { storyId:String(story.id) } : {}) } : {}),
    },
    {
      attempts: 5,
      backoff: {
        type: "exponential",
        delay: 2000,
        jitter: 0.2,
      },
      jobId: eventId,
      removeOnComplete: 5000,
    },
  );
}

async function enqueueInstagramCommentEvent(accountId, value, notificationTime, live) {
  const commentId = value?.id;
  if (!accountId || !commentId || !dmQueue || typeof dmQueue.add !== "function") {
    throw new Error("Instagram comment event is incomplete or the DM queue is unavailable.");
  }
  const eventId = crypto.createHash("sha256").update(`instagram:${accountId}:comment:${commentId}`).digest("hex");
  await dmQueue.add("process-comment", {
    provider: "instagram",
    accountId: String(accountId),
    commentId: String(commentId),
    eventId,
    fromId: value.from?.id ? String(value.from.id) : null,
    mediaId: value.media?.id ? String(value.media.id) : null,
    mediaProductType: value.media?.media_product_type || null,
    notificationTime,
    ...(live ? { live: true, liveText: String(value.text || "") } : {}),
  }, {
    attempts: 5,
    backoff: { type: "exponential", delay: 2000, jitter: 0.2 },
    jobId: eventId,
    removeOnComplete: 5000,
  });
}

// Handle incoming webhook events
const handleWebhook = asyncHandler(async (req, res, next) => {
  const body = req.body || {};
  let enqueueFailed = false;

  if (body.object === "instagram") {
    if (body.entry && body.entry.length > 0) {
      for (const entry of body.entry) {
        const recipientId = entry.id;
        if (entry.messaging && entry.messaging.length > 0) {
          for (const webhookEvent of entry.messaging) {
            const senderId = webhookEvent?.sender?.id;
            const postback=webhookEvent?.postback;
            const action=/^creatoros:[a-f0-9]{32}$/.test(postback?.payload)?postback.payload:null;
            const message = action?{mid:postback.mid,text:action}:webhookEvent?.message;
            const timestamp = webhookEvent?.timestamp;

            const parts=Array.isArray(message?.attachments)?message.attachments:[];
            const share=parts.find(a=>['ig_reel','ig_post'].includes(a?.type))||parts.find(a=>a?.type==='share');
            const sharedId=String(share?.payload?.media_id || share?.payload?.video_id || share?.payload?.id || '');
            const context=action?{postback:action}:parts.some(a=>a?.type==='story_mention')?{mention:true}:share?{sharedId:/^\d{1,40}$/.test(sharedId)?sharedId:'unavailable'}:null;
            if (senderId && String(senderId) !== String(recipientId) && message && (message.text || context) && !message.is_echo) {
              // Deduplicate each platform message independently. A request-level
              // X-Event-ID cannot safely identify multiple messages in one request.
              const eventId = buildEventId(
                senderId,
                recipientId,
                message,
                timestamp,
              );

              console.log(`[Webhook] Received Instagram message event ${eventId}`);

              try {
                await enqueueDmEvent(
                  eventId,
                  senderId,
                  message.text || "",
                  recipientId,
                  timestamp,
                  message.reply_to?.story,
                  context,
                );
              } catch (error) {
                enqueueFailed = true;
                console.warn(
                  `[Webhook] DM queue enqueue failed: ${error.message}`,
                );
              }
            }
          }
        }
        if (Array.isArray(entry.changes)) {
          for (const change of entry.changes) {
            if (!["comments", "live_comments"].includes(change?.field) || !change.value?.id) continue;
            try {
              await enqueueInstagramCommentEvent(recipientId, change.value, entry.time, change.field === "live_comments");
            } catch (error) {
              enqueueFailed = true;
              console.warn(`[Webhook] Comment event enqueue failed: ${error.message}`);
            }
          }
        }
      }
    }

    if (enqueueFailed) {
      return res.status(503).send("SERVICE_UNAVAILABLE");
    }

    return res.status(200).send("EVENT_RECEIVED");
  } else {
    return res.sendStatus(404);
  }
});

module.exports = {
  verifyWebhook,
  verifyWebhookSignature,
  handleWebhook,
  buildEventId,
  enqueueInstagramCommentEvent,
};
