jest.mock('../services/instagramLoginProvider', () => { const actual=jest.requireActual('../services/instagramLoginProvider'); const mocked={ ...actual,
  sendMessage: jest.fn().mockResolvedValue({ message_id: 'meta-message-1' }),
  getCommentDetails: jest.fn().mockImplementation(async () => ({ timestamp: new Date(Date.now() - 60_000).toISOString(), text: 'roadmap please', from: { id: 'igsid-user' }, media: { id: 'media-1' } })),
  getMediaProductType: jest.fn().mockResolvedValue({ media_product_type: 'FEED' }),
  sendCommentPrivateReply: jest.fn().mockResolvedValue({ message_id: 'meta-private-reply-1' }),
}; mocked.forAccount=()=>mocked; return mocked; });

const mongoose = require('mongoose');
const DmConnectedAccount = require('../model/dmConnectedAccount');
const DmTrigger = require('../model/dmTrigger');
const DmDelivery = require('../model/dmDelivery');
const DmCommentTrigger = require('../model/dmCommentTrigger');
const DmSuppressedContact = require('../model/dmSuppressedContact');
const { encryptToken } = require('../utils/dmTokenCrypto');
const provider = require('../services/instagramLoginProvider');
const { processIncomingDm, processInstagramComment } = require('../services/dmQueueService');

describe('account-scoped incoming Instagram automation', () => {
  const originalEnv = { ...process.env };
  let account;

  beforeAll(async () => {
    process.env.INSTAGRAM_APP_REVIEW_APPROVED = 'true';
    process.env.INSTAGRAM_REELS_VERIFIED = 'false';
    process.env.DM_TOKEN_ENCRYPTION_KEY = require('crypto').randomBytes(32).toString('base64');
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  beforeEach(async () => {
    await DmConnectedAccount.deleteMany({});
    await DmTrigger.deleteMany({});
    await DmDelivery.deleteMany({});
    await DmCommentTrigger.deleteMany({});
    await DmSuppressedContact.deleteMany({});
    provider.sendMessage.mockClear();
    provider.getCommentDetails.mockClear();
    provider.sendCommentPrivateReply.mockClear();
    account = await DmConnectedAccount.create({
      ownerId: new mongoose.Types.ObjectId(), provider: 'instagram', providerUserId: 'ig-account-1',
      appScopedUserId: 'app-account-1', username: 'creator', accountType: 'Media_Creator',
      accessTokenCiphertext: encryptToken('long-lived-provider-token'), tokenIssuedAt: new Date(Date.now() - 30 * 86400000),
      tokenExpiresAt: new Date(Date.now() + 30 * 86400000), permissions: ['instagram_business_basic','instagram_business_manage_comments', 'instagram_business_manage_messages'],
      webhook: { subscribed: true, subscribedFields: ['messages','comments'] },
    });
  });

  it('matches the account-owned keyword, sends once through Instagram Login and records the result', async () => {
    await DmTrigger.create({
      creatorId: account.ownerId, accountId: account._id, keyword: 'roadmap', keywords: ['roadmap', 'guide'],
      responseText: 'https://creatoros.example/r/roadmap', responseUrl: 'https://creatoros.example/r/roadmap', isActive: true,
    });
    const job = { id: 'event-1', data: { senderId: 'igsid-user', recipientId: account.providerUserId, message: 'Can I get the ROADMAP?', eventId: 'event-1', timestamp: Date.now() } };

    const result = await processIncomingDm(job);
    const duplicate = await processIncomingDm(job);

    expect(result).toEqual({ success: true, messageId: 'meta-message-1' });
    expect(duplicate).toMatchObject({ skipped: true, reason: 'already_sent' });
    expect(provider.sendMessage).toHaveBeenCalledTimes(1);
    expect(provider.sendMessage).toHaveBeenCalledWith('ig-account-1', 'igsid-user', 'https://creatoros.example/r/roadmap', 'long-lived-provider-token', 15000);
    expect(await DmDelivery.findOne({ eventId: 'event-1' })).toMatchObject({ status: 'sent', messageId: 'meta-message-1' });
  });

  it('does not fall back to legacy Creator credentials when no connected account exists', async () => {
    const result = await processIncomingDm({ id: 'legacy-event', data: { senderId: 'user', recipientId: 'unknown-account', message: 'roadmap', eventId: 'legacy-event', timestamp: Date.now() } });
    expect(result).toMatchObject({ skipped: true, reason: 'unknown_connected_account' });
    expect(provider.sendMessage).not.toHaveBeenCalled();
  });

  it('persists STOP opt-outs across DM and comment workflows until explicit START', async () => {
    await DmTrigger.create({ creatorId: account.ownerId, accountId: account._id, keyword: 'roadmap', keywords: ['roadmap'], responseText: 'Here is the guide', responseUrl: 'Here is the guide', isActive: true });
    const base = { senderId: 'igsid-user', recipientId: account.providerUserId, eventId: 'opt-out-1', timestamp: Date.now() };
    const optedOut = await processIncomingDm({ id: 'opt-out-1', data: { ...base, message: 'STOP' } });
    const suppressedReply = await processIncomingDm({ id: 'after-stop', data: { ...base, eventId: 'after-stop', message: 'ROADMAP' } });
    expect(optedOut).toMatchObject({ skipped: true, reason: 'recipient_opted_out' });
    expect(suppressedReply).toMatchObject({ skipped: true, reason: 'recipient_opted_out' });
    expect(await DmSuppressedContact.countDocuments({ accountId: account._id, recipientId: 'igsid-user' })).toBe(1);
    expect(provider.sendMessage).not.toHaveBeenCalled();
    const optedIn = await processIncomingDm({ id: 'opt-in', data: { ...base, eventId: 'opt-in', message: 'START' } });
    expect(optedIn).toMatchObject({ skipped: true, reason: 'recipient_opt_in_recorded' });
    expect(await DmSuppressedContact.countDocuments({ accountId: account._id, recipientId: 'igsid-user' })).toBe(0);
  });

  it('sends one separate private reply to an eligible post comment and deduplicates replay', async () => {
    await DmCommentTrigger.create({ ownerId: account.ownerId, accountId: account._id, mediaId: 'media-1', mediaProductType: 'FEED', keywords: ['roadmap'], responseText: 'Here is the guide', resourceUrl: 'https://creator.example/roadmap', status: 'active' });
    const job = { id: 'comment-event-1', name: 'process-comment', data: { accountId: 'ig-account-1', commentId: 'comment-1', eventId: 'comment-event-1', fromId: 'igsid-user', mediaId: 'media-1', mediaProductType: 'FEED' } };
    const result = await processInstagramComment(job);
    const duplicate = await processInstagramComment(job);
    expect(result).toMatchObject({ success: true, privateReply: true, messageId: 'meta-private-reply-1' });
    expect(duplicate).toMatchObject({ skipped: true, reason: 'already_sent' });
    expect(provider.sendCommentPrivateReply).toHaveBeenCalledTimes(1);
    expect(provider.sendCommentPrivateReply).toHaveBeenCalledWith('ig-account-1', 'comment-1', 'Here is the guide\nhttps://creator.example/roadmap', 'long-lived-provider-token');
  });

  it('blocks Reels comments before private reply delivery', async () => {
    provider.getMediaProductType.mockResolvedValueOnce({ media_product_type: 'REELS' });
    await DmCommentTrigger.create({ ownerId: account.ownerId, accountId: account._id, mediaId: 'media-1', mediaProductType: 'FEED', keywords: ['roadmap'], responseText: 'Here is the guide', status: 'active' });
    const result = await processInstagramComment({ id: 'comment-reel', name: 'process-comment', data: { accountId: 'ig-account-1', commentId: 'comment-reel', eventId: 'comment-reel', mediaId: 'media-1' } });
    expect(result).toMatchObject({ skipped: true, reason: 'reels_comment_webhook_not_supported' });
    expect(provider.sendCommentPrivateReply).not.toHaveBeenCalled();
  });
});
