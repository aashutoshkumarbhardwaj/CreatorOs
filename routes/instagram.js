const express = require('express');
const { getInstagramProfile } = require('../controller/instagramController');

const router = express.Router();

const { protect, preventContributorWrites } = require('../middleware/auth');
const { instagramProfileLimiter, instagramLimiter, instagramWorkspaceLimiter } = require('../middleware/rateLimiters');
const instagramProvider = require('../services/instagramLoginProvider');
const instagramAccounts = require('../services/instagramAccountService');
const dmQueueService = require('../services/dmQueueService');
const { getProviderCapabilities } = require('../services/dmProviderRegistry');
const DmTrigger = require('../model/dmTrigger');
const asyncHandler = require('../utils/asyncHandler');
const { validateDmTrigger } = require('../middleware/validators/instagramValidator');

/**
 * @swagger
 * /profile:
 *   get:
 *     summary: GET request for /profile
 *     description: Retrieves the authenticated user's profile information.
 *     responses:
 *       200:
 *         description: Successful response
 *       400:
 *         description: Bad request
 *       401:
 *         description: Unauthorized
 *       500:
 *         description: Internal server error
 */
router.get('/profile', protect, instagramProfileLimiter, getInstagramProfile);

router.get('/configuration', protect, instagramWorkspaceLimiter, (req, res) => {
    res.set('Cache-Control', 'private, no-store').json(require('../services/instagramReadiness').getReadiness());
});

// Unified Login, with an explicit adapter for existing legacy accounts. OAuth state is opaque,
// single-use, short-lived, and stored only as a hash.
router.get('/oauth/connect', protect, preventContributorWrites, instagramLimiter, asyncHandler(async (req, res) => {
    try {
        if (!require('../services/instagramReadiness').getReadiness().ready)
            return res.redirect('/services/dm-automation?instagram=not-configured');
        const trimmedRedirectUri = String(process.env.INSTAGRAM_OAUTH_REDIRECT_URI || '').trim();
        const callback = new URL(trimmedRedirectUri || 'https://creatorstool.in/api/instagram/oauth/callback');
        if (process.env.NODE_ENV === 'production' && req.hostname !== callback.hostname)
            return res.redirect(callback.origin + '/api/instagram/oauth/connect');
        const loginMode = instagramProvider.loginMode();
        instagramProvider.authorizationUrl('validate-configuration');
        const binding = require('crypto').randomBytes(32).toString('base64url');
        const state = await instagramAccounts.createOAuthState(req.user.id, { loginMode,
            loginConfigId: loginMode === 'unified' ? instagramProvider.unified.config().configId : '',
            redirectUri: trimmedRedirectUri, browserBindingHash: instagramAccounts.hashState(binding) });
        res.cookie('instagram_oauth', binding, { httpOnly: true, secure: process.env.NODE_ENV === 'production',
            sameSite: 'lax', maxAge: 600000, path: '/api/instagram' });
        res.redirect(instagramProvider.authorizationUrl(state));
    } catch (error) {
        if (['DM_TOKEN_ENCRYPTION_NOT_CONFIGURED', 'DM_TOKEN_ENCRYPTION_KEY_INVALID', 'INSTAGRAM_OAUTH_NOT_CONFIGURED'].includes(error.code)) {
            return res.redirect('/services/dm-automation?instagram=not-configured');
        }
        throw error;
    }
}));

router.get('/oauth/callback', instagramLimiter, asyncHandler(async (req, res) => {
    const state = await instagramAccounts.consumeOAuthState(req.query.state);
    if (!state) return res.status(400).send('Instagram connection expired or invalid. Return to DM Automation and try again.');
    res.clearCookie('instagram_oauth', { path: '/api/instagram', httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production' });
    if (state.browserBindingHash && (typeof req.cookies?.instagram_oauth !== 'string' ||
        !require('../middleware/csrf').timingSafeEqual(state.browserBindingHash, instagramAccounts.hashState(req.cookies.instagram_oauth))))
        return res.status(400).send('Instagram connection browser changed. Return to AutoDM and reconnect.');
    if (state.redirectUri && String(state.redirectUri).trim() !== String(process.env.INSTAGRAM_OAUTH_REDIRECT_URI || '').trim())
        return res.status(400).send('Instagram connection configuration changed. Reconnect.');
    if (state.loginMode === 'unified' && String(state.loginConfigId || '').trim() !== String(process.env.INSTAGRAM_LOGIN_CONFIG_ID || '').trim())
        return res.status(400).send('Instagram connection configuration changed. Reconnect.');
    if (req.query.error || typeof req.query.code !== 'string' || !req.query.code || req.query.code.length > 8192) {
        return res.redirect('/services/dm-automation?instagram=cancelled');
    }
    try {
        const connected = await instagramAccounts.completeOAuth(state.ownerId, req.query.code, state.loginMode || "legacy");
        return res.redirect('/services/dm-automation?instagram=' + (Array.isArray(connected) && connected.some(a => a.migrationPending) ? 'migration-pending' : 'connected'));
    } catch (error) {
        const code = error.code || 'INSTAGRAM_CONNECTION_FAILED';
        const details = {};
        if (error.operation) details.operation = error.operation;
        if (error.status) details.status = error.status;
        if (error.errorSubcode !== undefined) details.subcode = error.errorSubcode;
        if (error.errorType) details.type = error.errorType;
        if (error.fbtraceId) details.fbtraceId = error.fbtraceId;
        if (error.providerMessage) details.providerMessage = error.providerMessage;
        if (error.details && typeof error.details === 'object') {
            for (const key of ['returnedKeys', 'hasId', 'hasClientBusinessId', 'idType', 'idLength', 'hasDebugUserId', 'tokenType', 'isValid', 'appIdMatch']) {
                if (error.details[key] !== undefined) details[key] = error.details[key];
            }
        }
        if (Object.keys(details).length) {
            console.warn(`[Instagram OAuth] Connection failed: ${code}`, details);
        } else {
            console.warn(`[Instagram OAuth] Connection failed: ${code}`);
        }
        const status = code === 'INSTAGRAM_ACCOUNT_ALREADY_CONNECTED' ? 'already-connected' :
            code === 'INSTAGRAM_ACCOUNT_NOT_ELIGIBLE' ? 'ineligible' : 'failed';
        return res.redirect(`/services/dm-automation?instagram=${status}`);
    }
}));

router.get('/accounts', protect, instagramWorkspaceLimiter, asyncHandler(async (req, res) => {
    const DmConnectedAccount = require('../model/dmConnectedAccount');
    const accounts = await DmConnectedAccount.find({ ownerId: req.user.id, provider: 'instagram', status: { $ne: 'disconnected' } })
        .sort({ createdAt: -1 }).lean();
    res.json({ success: true, data: accounts.map(instagramAccounts.publicAccount) });
}));

router.get('/worker-health', protect, instagramWorkspaceLimiter, asyncHandler(async (req, res) => {
    const health = await dmQueueService.getWorkerHealth();
    res.json({ success: true, data: health });
}));

router.get('/deliveries', protect, instagramWorkspaceLimiter, asyncHandler(async (req, res) => {
    const DmConnectedAccount = require('../model/dmConnectedAccount');
    const DmDelivery = require('../model/dmDelivery');
    const accountIds = (await DmConnectedAccount.find({ ownerId: req.user.id, provider: 'instagram' }).select('_id').lean()).map((account) => account._id);
    const events = await DmDelivery.find({ creatorId: { $in: accountIds } }).sort({ updatedAt: -1 }).limit(100)
        .select('eventId status messageId failureCode createdAt updatedAt').lean();
    res.json({ success: true, data: events, meta: { limit: 100 } });
}));

router.get('/automation-analytics', protect, instagramWorkspaceLimiter, asyncHandler(async (req, res) => {
    const DmConnectedAccount = require('../model/dmConnectedAccount');
    const DmDelivery = require('../model/dmDelivery');
    const accountIds = (await DmConnectedAccount.find({ ownerId: req.user.id, provider: 'instagram' }).select('_id').lean()).map((account) => account._id);
    const rows = await DmDelivery.aggregate([
        { $match: { creatorId: { $in: accountIds } } },
        { $group: { _id: '$status', count: { $sum: 1 } } },
    ]);
    const counts = Object.fromEntries(rows.map((row) => [row._id, row.count]));
    const telemetry = await require('../model/inboxMessage').aggregate([{ $match: { accountId: { $in: accountIds }, direction: 'outgoing' } }, { $group: { _id: '$deliveryStatus', count: { $sum: 1 } } }]);
    const receipts = Object.fromEntries(telemetry.map(row => [row._id, row.count]));
    const recent = await require('../model/instagramEvent').aggregate([
      { $match: { accountId: { $in: accountIds }, signatureVerified: true, observedAt: { $gte: new Date(Date.now() - 30 * 86400000) } } },
      { $group: { _id: '$kind', received: { $sum: 1 }, matched: { $sum: { $cond: ['$matchedAt', 1, 0] } }, attempts: { $sum: '$attempts' } } },
    ]);
    const contacts = await require('../model/instagramThread').countDocuments({ accountId: { $in: accountIds } });
    res.json({ success: true, data: { sent: counts.sent || 0, inProgress: counts.reserved || 0, deliveryUnknown: counts.unknown || 0, recentEvents: recent, eventRetentionDays: 30, uniqueContacts: contacts, apiAccepted: counts.sent || 0, confirmedDelivered: null, readReceipts: receipts.read || 0, failed: receipts.failed || 0, source: 'persisted_provider_delivery_events' } });
}));

router.get('/providers/capabilities', protect, instagramWorkspaceLimiter, (req, res) => {
    res.json({ success: true, data: getProviderCapabilities() });
});

router.post('/accounts/:id/health', protect, preventContributorWrites, instagramLimiter, asyncHandler(async (req, res) => {
    const account = await instagramAccounts.checkLegacyIdentity(req.params.id, req.user.id);
    if (!account) return res.status(404).json({ message: 'Connected account not found.' });
    res.json({ success: true, data: account });
}));

router.post('/accounts/:id/refresh', protect, preventContributorWrites, instagramLimiter, asyncHandler(async (req, res) => {
    const account = await instagramAccounts.refreshAccount(req.params.id, req.user.id);
    if (!account) return res.status(404).json({ success: false, message: 'Connected account not found.' });
    res.json({ success: true, data: account });
}));

router.delete('/accounts/:id', protect, preventContributorWrites, instagramWorkspaceLimiter, asyncHandler(async (req, res) => {
    const DmConnectedAccount = require('../model/dmConnectedAccount');
    const result = await DmConnectedAccount.updateOne(
        { _id: req.params.id, ownerId: req.user.id, provider: 'instagram', status: { $ne: 'disconnected' } },
        { $set: { status: 'disconnected', disconnectedAt: new Date() }, $unset: { accessTokenCiphertext: 1, pendingAuthorization: 1, triage:1, preferredAt:1 } },
    );
    if (!result.modifiedCount) return res.status(404).json({ success: false, message: 'Connected account not found.' });
    await Promise.all([
      DmTrigger.updateMany({ creatorId: req.user.id, accountId: req.params.id, isActive: true }, { $set: { isActive: false } }),
      require('../model/dmCommentTrigger').updateMany({ ownerId: req.user.id, accountId: req.params.id, status:'active' }, { $set: { status:'paused' } }),
    ]);
    res.json({ success: true });
}));

router.get('/accounts/:id/media', protect, instagramLimiter, asyncHandler(async (req, res) => {
    const current = await instagramAccounts.getDecryptedAccount(req.params.id, req.user.id);
    if (!current) return res.status(404).json({ success: false, message: 'Connected Instagram account not found.' });
    const media = await instagramProvider.forAccount(current.account).getRecentMedia(current.account.providerUserId, current.accessToken);
    res.json({ success: true, data: media.map((item) => ({
        id: String(item.id), caption: String(item.caption || '').slice(0, 500), mediaType: item.media_product_type || null,
        timestamp: item.timestamp || null, permalink: item.permalink || null,
        eligibleForCommentPrivateReply: ['FEED', 'AD'].includes(item.media_product_type) || (item.media_product_type === 'REELS' && process.env.INSTAGRAM_REELS_VERIFIED === 'true'),
        limitation: item.media_product_type === 'REELS' && process.env.INSTAGRAM_REELS_VERIFIED !== 'true' ? 'Verify Reel comment access for this app before enabling replies.' : null,
    })) });
}));

router.get('/comment-triggers', protect, instagramWorkspaceLimiter, asyncHandler(async (req, res) => {
    const DmCommentTrigger = require('../model/dmCommentTrigger');
    const workflows = await DmCommentTrigger.find({ ownerId: req.user.id }).sort({ updatedAt: -1 }).lean();
    res.json({ success: true, data: workflows });
}));

router.post('/comment-triggers', protect, preventContributorWrites, instagramWorkspaceLimiter, asyncHandler(async (req, res) => {
    const { accountId, mediaId, keywords, responseText, resourceUrl, matchType } = req.body || {};
    const words = Array.isArray(keywords) ? keywords.map((word) => String(word).trim().toLowerCase()).filter(Boolean) : [];
    if (!accountId || !mediaId || !words.length || words.length > 10 || words.some((word) => word.length > 100) || !responseText || String(responseText).trim().length > 1000) {
        return res.status(422).json({ success: false, message: 'Select a post, add 1–10 keywords, and write a reply of at most 1,000 characters.' });
    }
    if (resourceUrl) {
        try { if (new URL(resourceUrl).protocol !== 'https:') throw new Error('https required'); }
        catch (_) { return res.status(422).json({ success: false, message: 'Resource URL must be a valid HTTPS link.' }); }
    }
    const current = await instagramAccounts.getDecryptedAccount(accountId, req.user.id);
    if (!current) return res.status(404).json({ success: false, message: 'Connected Instagram account not found.' });
    const ownMedia = await instagramProvider.forAccount(current.account).getRecentMedia(current.account.providerUserId, current.accessToken);
    const selectedMedia = ownMedia.find((item) => String(item.id) === String(mediaId));
    if (!selectedMedia) return res.status(422).json({ success: false, message: 'Choose a post returned by the connected Instagram account.' });
    const verifiedMediaProductType = selectedMedia.media_product_type;
    if (!['FEED', 'AD'].includes(verifiedMediaProductType) && !(verifiedMediaProductType === 'REELS' && process.env.INSTAGRAM_REELS_VERIFIED === 'true')) return res.status(422).json({ success: false, message: 'Only supported feed posts can use comment private replies. Reels are currently unsupported by Meta comment webhooks.' });
    const DmCommentTrigger = require('../model/dmCommentTrigger');
    const workflow = await DmCommentTrigger.create({ ownerId: req.user.id, accountId: current.account._id, mediaId: String(mediaId), mediaProductType: verifiedMediaProductType, keywords: words, matchType: matchType === 'exact' ? 'exact' : 'contains', responseText: String(responseText).trim(), resourceUrl: String(resourceUrl || '').trim(), status: 'draft' });
    res.status(201).json({ success: true, data: workflow });
}));

router.post('/comment-triggers/:id/activate', protect, preventContributorWrites, instagramWorkspaceLimiter, asyncHandler(async (req, res) => {
    const DmCommentTrigger = require('../model/dmCommentTrigger');
    const workflow = await DmCommentTrigger.findOne({ _id: req.params.id, ownerId: req.user.id });
    if (workflow?.studio) return res.status(409).json({ message: 'Review this workflow in AutoDM.' });
    if (!workflow) return res.status(404).json({ success: false, message: 'Comment workflow not found.' });
    const DmConnectedAccount = require('../model/dmConnectedAccount');
    const account = await DmConnectedAccount.findOne({ _id: workflow.accountId, ownerId: req.user.id, status: 'connected', provider: 'instagram' });
    if (!account || !instagramProvider.isTokenCurrent(account)) return res.status(409).json({ success: false, message: 'Reconnect the Instagram account before activation.' });
    if (!account.webhook?.subscribed || !account.webhook?.subscribedFields?.includes('comments')) return res.status(409).json({ success: false, message: 'The comments webhook is not subscribed.' });
    if (!instagramProvider.hasPermission(account, 'manage_comments') || !instagramProvider.hasPermission(account, 'manage_messages')) return res.status(409).json({ success: false, message: 'Meta did not confirm both comment and messaging permissions.' });
    if (!['FEED', 'AD'].includes(workflow.mediaProductType) && !(workflow.mediaProductType === 'REELS' && process.env.INSTAGRAM_REELS_VERIFIED === 'true')) return res.status(409).json({ success: false, message: 'This media type is not supported for comment private replies.' });
    const reason = require('../services/dmStudio').blocked(account,'post');
    if (reason) return res.status(409).json({ message: reason });
    workflow.status = 'active';
    workflow.activatedAt = new Date();
    await workflow.save();
    res.json({ success: true, data: workflow });
}));

router.post('/comment-triggers/:id/pause', protect, preventContributorWrites, instagramWorkspaceLimiter, asyncHandler(async (req, res) => {
    const DmCommentTrigger = require('../model/dmCommentTrigger');
    const workflow = await DmCommentTrigger.findOneAndUpdate({ _id: req.params.id, ownerId: req.user.id }, { $set: { status: 'paused' } }, { new: true });
    if (!workflow) return res.status(404).json({ success: false, message: 'Comment workflow not found.' });
    res.json({ success: true, data: workflow });
}));

router.get('/triggers', protect, instagramWorkspaceLimiter, asyncHandler(async (req, res) => {
    const triggers = await DmTrigger.find({ creatorId: req.user.id });
    res.json({ success: true, data: triggers });
}));

router.post('/triggers', protect, preventContributorWrites, validateDmTrigger, asyncHandler(async (req, res) => {
    const { user_id, userId, ...safeBody } = req.body;
    const DmConnectedAccount = require('../model/dmConnectedAccount');
    if (!safeBody.accountId) return res.status(400).json({ success: false, message: 'Choose a connected Instagram account.' });
    const account = await DmConnectedAccount.findOne({ _id: safeBody.accountId, ownerId: req.user.id, provider: 'instagram', status: 'connected' }).select('_id');
    if (!account) return res.status(404).json({ success: false, message: 'Connected Instagram account not found.' });
    const keywords = Array.isArray(safeBody.keywords) ? safeBody.keywords : [safeBody.keyword];
    const responseText = String(safeBody.responseText || '').trim();
    const trigger = await DmTrigger.create({
        creatorId: req.user.id,
        accountId: account._id,
        keyword: String(safeBody.keyword || keywords[0] || '').toLowerCase(),
        keywords: keywords.map((word) => String(word).toLowerCase()),
        matchType: safeBody.matchType === 'exact' ? 'exact' : 'contains',
        responseText,
        responseUrl: responseText,
        isActive: false,
    });
    res.status(201).json({ success: true, data: trigger });
}));

router.patch('/triggers/:id', protect, preventContributorWrites, validateDmTrigger, instagramWorkspaceLimiter, asyncHandler(async (req, res) => {
    const trigger = await DmTrigger.findOne({ _id: req.params.id, creatorId: req.user.id });
    if (trigger?.studio) return res.status(409).json({ message: 'Review this workflow in AutoDM.' });
    if (!trigger) return res.status(404).json({ success: false, message: 'Workflow not found.' });
    const accountId = req.body.accountId || trigger.accountId;
    const DmConnectedAccount = require('../model/dmConnectedAccount');
    const account = await DmConnectedAccount.findOne({ _id: accountId, ownerId: req.user.id, provider: 'instagram', status: 'connected' }).select('_id');
    if (!account) return res.status(404).json({ success: false, message: 'Connected Instagram account not found.' });
    const keywords = Array.isArray(req.body.keywords) ? req.body.keywords : [req.body.keyword];
    trigger.accountId = account._id;
    trigger.keyword = String(req.body.keyword || keywords[0] || '').toLowerCase();
    trigger.keywords = keywords.map((word) => String(word).toLowerCase());
    trigger.matchType = req.body.matchType === 'exact' ? 'exact' : 'contains';
    trigger.responseText = String(req.body.responseText || '').trim();
    trigger.responseUrl = trigger.responseText;
    trigger.isActive = false;
    await trigger.save();
    res.json({ success: true, data: trigger, message: 'Workflow saved as a paused draft. Activate it after reviewing the account and reply.' });
}));

router.post('/triggers/:id/activate', protect, preventContributorWrites, instagramWorkspaceLimiter, asyncHandler(async (req, res) => {
    const trigger = await DmTrigger.findOne({ _id: req.params.id, creatorId: req.user.id });
    if (trigger?.studio) return res.status(409).json({ message: 'Review this workflow in AutoDM.' });
    if (!trigger) return res.status(404).json({ success: false, message: 'Workflow not found.' });
    const DmConnectedAccount = require('../model/dmConnectedAccount');
    const account = await DmConnectedAccount.findOne({ _id: trigger.accountId, ownerId: req.user.id, provider: 'instagram', status: 'connected' });
    if (!account || !instagramProvider.isTokenCurrent(account)) return res.status(409).json({ success: false, message: 'Reconnect the Instagram account before activation.' });
    if (!account.webhook?.subscribed) return res.status(409).json({ success: false, message: 'Instagram webhook subscription is not healthy.' });
    if (!instagramProvider.hasPermission(account, 'manage_messages')) return res.status(409).json({ success: false, message: 'Meta did not confirm the Instagram messaging permission for this account.' });
    if (!trigger.responseText || !trigger.keyword) return res.status(409).json({ success: false, message: 'Complete the trigger and reply before activation.' });
    const reason = require('../services/dmStudio').blocked(account,'dm');
    if (reason) return res.status(409).json({ message: reason });
    trigger.activatedAt = new Date();
    trigger.isActive = true;
    await trigger.save();
    res.json({ success: true, data: trigger });
}));

router.post('/triggers/:id/pause', protect, preventContributorWrites, instagramWorkspaceLimiter, asyncHandler(async (req, res) => {
    const trigger = await DmTrigger.findOneAndUpdate(
        { _id: req.params.id, creatorId: req.user.id },
        { $set: { isActive: false } },
        { new: true },
    );
    if (!trigger) return res.status(404).json({ success: false, message: 'Workflow not found.' });
    res.json({ success: true, data: trigger });
}));

router.delete('/triggers/:id', protect, preventContributorWrites, instagramWorkspaceLimiter, asyncHandler(async (req, res) => {
    const trigger = await DmTrigger.findOneAndDelete({ _id: req.params.id, creatorId: req.user.id });
    if (!trigger) return res.status(404).json({ success: false, message: 'Trigger not found' });
    res.json({ success: true, message: 'Trigger deleted' });
}));

module.exports = router;
