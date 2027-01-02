const crypto = require('crypto');
const Account = require('../model/dmConnectedAccount');
const Requests = require('../model/instagramDeletionRequest');
const { getSiteUrl } = require('../utils/seoCore');

function verifySignedRequest(value) {
  if (typeof value !== 'string' || value.length > 16384 || !/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(value)) return null;
  const secret = process.env.INSTAGRAM_APP_SECRET?.trim();
  if (!secret) return null;
  const [signature, encoded] = value.split('.');
  const actual = Buffer.from(signature, 'base64url');
  const expected = crypto.createHmac('sha256', secret).update(encoded).digest();
  if (actual.length !== expected.length || !crypto.timingSafeEqual(actual, expected)) return null;
  try {
    const data = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
    if (data.algorithm !== 'HMAC-SHA256' || !/^\d{1,40}$/.test(String(data.user_id || '')) ||
        !Number.isSafeInteger(data.issued_at) || data.issued_at * 1000 > Date.now() + 300000 ||
        data.issued_at * 1000 < Date.now() - 86400000) return null;
    return data;
  } catch { return null; }
}

async function pauseAccounts(subjectId, deletionRequestId) {
  await Account.updateMany({ appScopedUserId: { $ne: subjectId }, 'pendingAuthorization.appScopedUserId': subjectId }, { $unset: { pendingAuthorization: 1 } });
  const rows = await Account.find({ appScopedUserId: subjectId }).select('_id +deletionRequestId').lean();
  const claimed = [];
  for (const row of rows) {
    if (deletionRequestId && row.deletionRequestId && String(row.deletionRequestId) !== String(deletionRequestId))
      throw Object.assign(new Error('Another deletion owns this account; retry later.'), { code: 'DELETION_IN_PROGRESS' });
    const account = await Account.findOneAndUpdate({ _id: row._id, appScopedUserId: subjectId,
      ...(deletionRequestId ? { $or: [{ deletionRequestId: { $exists: false } }, { deletionRequestId }] } : {}),
    }, { $set: { status: 'disconnected', disconnectedAt: new Date(), 'webhook.subscribed': false,
      ...(deletionRequestId ? { deletionRequestId } : {}),
    }, $unset: { accessTokenCiphertext: 1, triage: 1, pendingAuthorization: 1 } }, { new: true }).select('_id providerUserId');
    if (account) claimed.push(account);
    else if (deletionRequestId && await Account.exists({ _id: row._id, appScopedUserId: subjectId, deletionRequestId: { $exists: true } }))
      throw Object.assign(new Error('Another deletion owns this account; retry later.'), { code: 'DELETION_IN_PROGRESS' });
  }
  const ids = claimed.map(a => a._id);
  await Promise.all([
    require('../model/dmTrigger').updateMany({ accountId: { $in: ids } }, { $set: { isActive: false } }),
    require('../model/dmCommentTrigger').updateMany({ accountId: { $in: ids } }, { $set: { status: 'paused' } }),
  ]);
  return claimed;
}

async function deauthorize(req, res) {
  res.set('Cache-Control', 'no-store');
  const data = verifySignedRequest(req.body?.signed_request);
  if (!data) return res.sendStatus(403);
  await pauseAccounts(String(data.user_id));
  return res.status(200).json({ success: true });
}

async function requestDeletion(req, res) {
  res.set('Cache-Control', 'no-store');
  const data = verifySignedRequest(req.body?.signed_request);
  if (!data) return res.sendStatus(403);
  const requestHash = crypto.createHash('sha256').update(req.body.signed_request).digest('hex');
  await Requests.init();
  const row = await Requests.findOneAndUpdate({ requestHash }, { $setOnInsert: {
    subjectId: String(data.user_id), confirmation: crypto.randomBytes(24).toString('hex'), expiresAt: new Date(Date.now() + 30 * 86400000),
  } }, { upsert: true, new: true, setDefaultsOnInsert: true }).select('+confirmation');
  try {
    await require('./dmQueueService').dmQueue.add('instagram-data-deletion', { requestId: row.id }, {
      jobId: 'instagram-delete-' + row.id, attempts: 5, backoff: { type: 'exponential', delay: 2000 }, removeOnComplete: 5000,
    });
  } catch (error) {
    if (error.code === 'DM_QUEUE_UNAVAILABLE') {
      return res.status(503).json({ error: 'Data deletion queue is temporarily unavailable. Retry shortly.' });
    }
    throw error;
  }
  return res.json({ url: getSiteUrl() + '/data-deletion/status/' + row.confirmation, confirmation_code: row.confirmation });
}

async function processDeletion({ requestId }) {
  const row = await Requests.findById(requestId).select('+subjectId');
  if (!row || row.status === 'completed') return { skipped: true, reason: 'already_deleted_or_expired' };
  const accounts = await pauseAccounts(row.subjectId, row._id);
  const providerIds = new Set(accounts.map(a => a.providerUserId));
  const ids = accounts.map(a => a._id);
  await require('./dmQueueService').purgeAccountJobs(providerIds, ids);
  const scoped = { accountId: { $in: ids } };
  const { Session, Outcome, Link, Review } = require('../model/dmConversation');
  await Promise.all([
    ...[Session, Outcome, Link, Review, require('../model/dmTrigger'), require('../model/dmCommentTrigger'), require('../model/dmSuppressedContact'), require('../model/inboxMessage'), require('../model/instagramThread'), require('../model/instagramEvent'), require('../model/instagramReceipt')].map(Model => Model.deleteMany(scoped)),
    require('../model/dmDelivery').deleteMany({ creatorId: { $in: ids } }),
  ]);
  // Retain only CreatorOS-owned record IDs for audit; remove Meta identity.
  await Promise.all(ids.map(id => Account.updateOne({ _id: id, appScopedUserId: row.subjectId, deletionRequestId: row._id }, { $set: { providerUserId: 'deleted-' + String(id), appScopedUserId: 'deleted-' + String(id), username: 'Deleted Instagram account', profilePictureUrl: '', permissions: [], clientBusinessId: '', loginConfigId: '' }, $unset: { profileTools: 1, signupForms: 1, preferredAt: 1, deletionRequestId: 1 } })));
  row.subjectId = 'deleted'; row.status = 'completed'; row.completedAt = new Date(); await row.save();
  return { success: true };
}

async function deletionStatus(req, res) {
  res.set({ 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' });
  if (!/^[a-f0-9]{48}$/.test(req.params.code || '')) return res.sendStatus(404);
  const row = await Requests.findOne({ confirmation: req.params.code, expiresAt: { $gt: new Date() } }).select('status completedAt').lean();
  if (!row) return res.sendStatus(404);
  res.type('text/plain').send(row.status === 'completed' ? 'Instagram data deletion completed.' : 'Instagram data deletion is processing.');
}
module.exports = { verifySignedRequest, pauseAccounts, deauthorize, requestDeletion, processDeletion, deletionStatus };
