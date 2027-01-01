const router = require('express').Router();
const { preventContributorWrites } = require('../middleware/auth');
const { instagramWorkspaceLimiter } = require('../middleware/rateLimiters');
const asyncHandler = require('../utils/asyncHandler');
const Thread = require('../model/instagramThread');
const Message = require('../model/inboxMessage');
const service = require('../services/instagramInbox');
const idValid = value => typeof value === 'string' && /^[a-f0-9]{24}$/i.test(value);
router.use(instagramWorkspaceLimiter, (req, res, next) => { res.set('Cache-Control', 'private, no-store'); next(); });
router.get('/threads', asyncHandler(async (req, res) => {
  const where = { ownerId: req.user.id };
  if (req.query.accountId) { if (!idValid(req.query.accountId)) return res.sendStatus(422); where.accountId = req.query.accountId; }
  const page = Math.min(100, Math.max(1, Number.parseInt(req.query.page, 10) || 1));
  const items = await Thread.find(where).select('-pendingReply').sort({ lastMessageAt: -1 }).skip((page - 1) * 30).limit(31).lean();
  res.json({ items: items.slice(0, 30), hasMore: items.length > 30, page });
}));
router.use('/threads/:id', (req, res, next) => idValid(req.params.id) ? next() : res.sendStatus(422));
router.get('/threads/:id', asyncHandler(async (req, res) => {
  const thread = await Thread.findOne({ _id: req.params.id, ownerId: req.user.id }).select('-pendingReply').lean();
  if (!thread) return res.sendStatus(404);
  const page = Math.min(100, Math.max(1, Number.parseInt(req.query.page, 10) || 1));
  const rows = await Message.find({ threadId: thread._id, userId: req.user.id, accountId: thread.accountId, expiresAt: { $gt: new Date() } })
    .select('+encryptedBody').sort({ occurredAt: -1, _id: -1 }).skip((page - 1) * 30).limit(31).lean();
  res.json({ thread, messages: rows.slice(0, 30).reverse().map(row => ({ id: row._id, text: service.textOf(row), direction: row.direction,
    source: row.source, status: row.deliveryStatus, occurredAt: row.occurredAt, reaction: row.reaction })), page, hasMore: rows.length > 30 });
}));
router.patch('/threads/:id', preventContributorWrites, asyncHandler(async (req, res) => {
  const updates = {};
  if (typeof req.body.handedOff === 'boolean') updates.handedOff = req.body.handedOff;
  if (req.body.tags !== undefined) {
    if (!Array.isArray(req.body.tags) || req.body.tags.length > 20 || req.body.tags.some(x => typeof x !== 'string' || !x.trim() || x.length > 40)) return res.sendStatus(422);
    updates.tags = [...new Set(req.body.tags.map(x => x.trim()))];
  }
  if (req.body.customFields !== undefined) {
    const entries = Object.entries(req.body.customFields || {});
    if (Array.isArray(req.body.customFields) || entries.length > 20 || entries.some(([key, value]) => !/^[a-zA-Z][a-zA-Z0-9_]{0,39}$/.test(key) || typeof value !== 'string' || value.length > 500)) return res.sendStatus(422);
    updates.customFields = req.body.customFields;
  }
  if (!Object.keys(updates).length) return res.sendStatus(422);
  const thread = await Thread.findOneAndUpdate({ _id: req.params.id, ownerId: req.user.id }, { $set: updates }, { new: true }).select('-pendingReply').lean();
  if (!thread) return res.sendStatus(404);
  res.json({ thread });
}));
router.post('/threads/:id/reply-preview', preventContributorWrites, asyncHandler(async (req, res) => {
  res.json(await service.previewReply(req.user.id, req.params.id, req.body.text));
}));
router.post('/threads/:id/reply', preventContributorWrites, asyncHandler(async (req, res) => {
  if (req.body.approve !== true || !/^[a-f0-9]{48}$/.test(req.body.nonce || '')) return res.status(422).json({ message: 'Review and explicitly confirm the reply.' });
  res.status(202).json(await service.queueApprovedReply(req.user.id, req.params.id, req.body.nonce));
}));
module.exports = router;
