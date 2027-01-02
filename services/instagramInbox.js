const crypto = require('crypto');
const Thread = require('../model/instagramThread');
const Message = require('../model/inboxMessage');
const Account = require('../model/dmConnectedAccount');
const { encryptToken, decryptToken } = require('../utils/dmTokenCrypto');
const provider = require('./instagramLoginProvider');
const deadline = () => new Date(Date.now() + 30 * 86400000);

async function threadFor(account, senderId) {
  await Thread.init();
  try { return await Thread.findOneAndUpdate({ accountId: account._id, ownerId: account.ownerId, senderId: String(senderId) }, { $setOnInsert: { handedOff: false } }, { new: true, upsert: true }); }
  catch (error) { if (error.code !== 11000) throw error; return Thread.findOne({ accountId: account._id, ownerId: account.ownerId, senderId: String(senderId) }); }
}

async function recordIncoming(account, data) {
  const time = Number(data.timestamp);
  if (!data.senderId || !data.eventId || !Number.isFinite(time) || time <= 0 || time > Date.now() + 300000) return;
  const thread = await threadFor(account, data.senderId);
  await Message.init();
  await Message.updateOne({ accountId: account._id, eventKey: 'in:' + data.eventId }, { $setOnInsert: {
    userId: account.ownerId, accountId: account._id, threadId: thread._id, channel: 'Instagram', sender: String(data.senderId),
    subject: 'Instagram conversation', encryptedBody: encryptToken(JSON.stringify({ text: String(data.message || (data.attachmentTypes?.length ? '[' + data.attachmentTypes.join(', ') + ' attachment]' : '')).slice(0, 4000) })),
    providerMessageId: data.messageId || '', direction: 'incoming', source: 'instagram', deliveryStatus: 'received',
    occurredAt: new Date(time), expiresAt: deadline(), read: false,
  } }, { upsert: true, runValidators: true });
  await Thread.updateOne({ _id: thread._id }, { $max: { lastInboundAt: new Date(time), lastMessageAt: new Date(time) } });
  return thread;
}

async function prepareOutgoing(account, senderId, eventId, text, source = 'automation') {
  const thread = await threadFor(account, senderId);
  await Message.init();
  await Message.updateOne({ accountId: account._id, eventKey: 'out:' + eventId }, { $setOnInsert: {
    userId: account.ownerId, accountId: account._id, threadId: thread._id, channel: 'Instagram', sender: account.username,
    subject: 'Instagram reply', encryptedBody: encryptToken(JSON.stringify({ text })), direction: 'outgoing', source, deliveryStatus: 'pending',
    occurredAt: new Date(), expiresAt: deadline(), read: true,
  } }, { upsert: true, runValidators: true });
  return thread;
}


async function reconcileReceipt(accountId, messageId) {
  if (!messageId) return;
  const receipt = await require('../model/instagramReceipt').findOne({ accountId, messageId }).lean();
  if (!receipt) return;
  const thread = await Thread.findOne({ accountId, senderId: receipt.senderId }).select('_id').lean();
  if (!thread) return;
  await Message.updateOne({ accountId, threadId: thread._id, providerMessageId: messageId, direction: 'outgoing' },
    { $set: { ...(receipt.readAt ? { deliveryStatus: 'read' } : {}), ...(receipt.reaction?.at ? { reaction: receipt.reaction } : {}) } });
}
async function settle(account, eventId, status, messageId) {
  const row = await Message.findOneAndUpdate({ accountId: account._id, eventKey: 'out:' + eventId, deliveryStatus: { $ne: 'read' } }, { $set: {
    deliveryStatus: status, ...(messageId ? { providerMessageId: messageId } : {}),
  } }, { new: true });
  if (row) await Thread.updateOne({ _id: row.threadId }, { $max: { lastMessageAt: row.occurredAt } });
  if (messageId) await reconcileReceipt(account._id, messageId);
}
async function processStatus(data) {
  const account = await Account.findOne({ providerUserId: String(data.accountId), provider: 'instagram', status: 'connected' });
  if (!account || !data.senderId) return { skipped: true, reason: 'unknown_connected_account' };
  // Instagram read receipts identify a message by MID. A timestamp alone must
  // never turn unrelated API-accepted requests into claimed reads.
  if (typeof data.messageId !== 'string' || !data.messageId || data.messageId.length > 1024) return { skipped: true, reason: 'receipt_message_id_missing' };
  const time = Number(data.watermark);
  if (!Number.isFinite(time) || time <= 0 || time > Date.now() + 300000) return { skipped: true, reason: 'invalid_receipt_time' };
  const Receipt = require('../model/instagramReceipt'); await Receipt.init();
  const where = { accountId: account._id, messageId: data.messageId };
  await Receipt.updateOne(where, { $setOnInsert: { senderId: String(data.senderId), expiresAt: deadline() } }, { upsert: true });
  const scoped = { ...where, senderId: String(data.senderId) };
  if (data.kind === 'seen') await Receipt.updateOne(scoped, { $max: { readAt: new Date(time) } });
  if (data.kind === 'reaction') await Receipt.updateOne({ ...scoped, $or: [{ 'reaction.at': null }, { 'reaction.at': { $lte: new Date(time) } }] },
    { $set: { reaction: { emoji: data.emoji, action: data.action === 'unreact' ? 'removed' : 'reacted', at: new Date(time) } } });
  await reconcileReceipt(account._id, data.messageId);
  return { success: true };
}

const textOf = row => row.encryptedBody ? JSON.parse(decryptToken(row.encryptedBody)).text : row.body || '';
const replyError = (message, status = 409) => Object.assign(new Error(message), { status });
async function previewReply(ownerId, threadId, text) {
  if (typeof text !== 'string' || !text.trim() || Buffer.byteLength(text.trim(), 'utf8') > 1000) throw replyError('Write a reply of at most 1,000 UTF-8 bytes.', 422);
  const thread = await Thread.findOne({ _id: threadId, ownerId });
  if (!thread || !thread.lastInboundAt || Date.now() - +thread.lastInboundAt >= 86400000) throw replyError('This conversation is outside the permitted reply window.');
  if (thread.pendingReply?.claimedAt && thread.pendingReply.expiresAt > new Date()) throw replyError('A reply is already being sent. Wait for its result before composing another.');
  const nonce = crypto.randomBytes(24).toString('hex');
  const pendingReply = { ciphertext: encryptToken(JSON.stringify({ text: text.trim() })), nonce, expiresAt: new Date(Date.now() + 300000), inboundAt: thread.lastInboundAt };
  const saved = await Thread.findOneAndUpdate({ _id: thread._id, ownerId, updatedAt: thread.updatedAt,
    $or: [{ 'pendingReply.claimedAt': null }, { 'pendingReply.expiresAt': { $lte: new Date() } }],
  }, { $set: { pendingReply } });
  if (!saved) throw replyError('Conversation changed while reviewing. Review the current reply again.');
  return { nonce, text: text.trim(), recipientId: thread.senderId, expiresAt: pendingReply.expiresAt };
}

async function queueApprovedReply(ownerId, threadId, nonce) {
  const thread = await Thread.findOne({ _id: threadId, ownerId, 'pendingReply.nonce': nonce, 'pendingReply.expiresAt': { $gt: new Date() } }).select('+pendingReply.ciphertext');
  if (!thread) throw replyError('Reply review expired or changed. Review again.');
  await Thread.updateOne({ _id: thread._id, ownerId, 'pendingReply.nonce': nonce }, { $set: { handedOff: true } });
  const eventId = 'manual-' + nonce;
  await require('./dmQueueService').dmQueue.add('instagram-manual-reply', { ownerId: String(ownerId), accountId: String(thread.accountId), threadId: thread.id, nonce, eventId }, { jobId: eventId, attempts: 1, removeOnComplete: 5000 });
  return { queued: true, eventId };
}

async function sendManual(data) {
  const thread = await Thread.findOne({ _id: data.threadId, ownerId: data.ownerId, 'pendingReply.nonce': data.nonce, 'pendingReply.expiresAt': { $gt: new Date() } }).select('+pendingReply.ciphertext');
  if (!thread) return { skipped: true, reason: 'reply_review_expired' };
  const current = await require('./instagramAccountService').getDecryptedAccount(thread.accountId, data.ownerId);
  if (!current || !provider.isTokenCurrent(current.account) || !provider.hasPermission(current.account, 'manage_messages') ||
      !thread.lastInboundAt || Date.now() - +thread.lastInboundAt >= 86400000 ||
      !require('./dmStudio').accessAllowed(current.account) ||
      await require('../model/dmSuppressedContact').exists({ accountId: thread.accountId, recipientId: thread.senderId })) return { skipped: true, reason: 'manual_reply_ineligible' };
  const text = JSON.parse(decryptToken(thread.pendingReply.ciphertext)).text;
  const delivery = require('./dmDeliveryService');
  const claim = await delivery.reserveDmDelivery(current.account._id, data.eventId);
  if (!claim.claimed) return { skipped: true, reason: 'already_handled' };
  let dispatchStarted = false;
  try {
    await prepareOutgoing(current.account, thread.senderId, data.eventId, text, 'manual');
    await require('./dmQueueService').enforcePerAccountRateLimit(thread.accountId);
    const [connected, suppressed] = await Promise.all([
      Account.exists({ _id: current.account._id, ownerId: data.ownerId, updatedAt: current.account.updatedAt,
        status: 'connected', ...provider.tokenValidityQuery() }),
      require('../model/dmSuppressedContact').exists({ accountId: thread.accountId, recipientId: thread.senderId }),
    ]);
    if (!connected || suppressed || Date.now() - +thread.lastInboundAt >= 86400000 || !require('./dmStudio').accessAllowed(current.account)) {
      await delivery.releaseDmDelivery(thread.accountId, data.eventId);
      await settle(current.account, data.eventId, 'failed');
      return { skipped: true, reason: 'manual_reply_withdrawn' };
    }
    const approved = await Thread.findOneAndUpdate({ _id: thread._id, ownerId: data.ownerId,
      handedOff: true, lastInboundAt: thread.lastInboundAt, 'pendingReply.nonce': data.nonce,
      'pendingReply.expiresAt': { $gt: new Date() }, 'pendingReply.claimedAt': null,
    }, { $set: { 'pendingReply.claimedAt': new Date() } });
    if (!approved) {
      await delivery.releaseDmDelivery(thread.accountId, data.eventId);
      await settle(current.account, data.eventId, 'failed');
      return { skipped: true, reason: 'manual_reply_review_changed' };
    }
    dispatchStarted = true;
    const result = await provider.forAccount(current.account).sendMessage(current.account.providerUserId, thread.senderId, text, current.accessToken);
    if (!result.message_id) throw Object.assign(new Error('Meta did not confirm message acceptance.'), { code: 'DM_DELIVERY_AMBIGUOUS' });
    await delivery.markDmDeliverySent(thread.accountId, data.eventId, result.message_id);
    await settle(current.account, data.eventId, 'accepted', result.message_id);
    await Thread.updateOne({ _id: thread._id, 'pendingReply.nonce': data.nonce }, { $unset: { pendingReply: 1 }, $set: { handedOff: true } });
    return { success: true, messageId: result.message_id };
  } catch (error) {
    await require('./instagramAccountService').recordProviderFailure(current.account, error);
    const unknown = dispatchStarted && (!error.status || error.status >= 500);
    if (unknown) await delivery.markDmDeliveryUnknown(thread.accountId, data.eventId, String(error.code || 'MANUAL_REPLY_UNKNOWN'));
    else await delivery.releaseDmDelivery(thread.accountId, data.eventId);
    await settle(current.account, data.eventId, unknown ? 'unknown' : 'failed');
    throw error;
  }
}
module.exports = { threadFor, recordIncoming, prepareOutgoing, settle, processStatus, textOf, previewReply, queueApprovedReply, sendManual };
