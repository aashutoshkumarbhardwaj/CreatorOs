const mongoose = require('mongoose');
const DmOAuthState = require('../../model/dmOAuthState');
const DmConnectedAccount = require('../../model/dmConnectedAccount');
const service = require('../../services/instagramAccountService');
const crypto = require('crypto');

describe('Instagram OAuth state', () => {
  const originalMode = process.env.INSTAGRAM_LOGIN_MODE;
  const originalEncryptionKey = process.env.DM_TOKEN_ENCRYPTION_KEY;
  beforeAll(() => { process.env.DM_TOKEN_ENCRYPTION_KEY = require('crypto').randomBytes(32).toString('base64'); });
  afterAll(() => {
    if (originalMode === undefined) delete process.env.INSTAGRAM_LOGIN_MODE; else process.env.INSTAGRAM_LOGIN_MODE = originalMode;
    if (originalEncryptionKey === undefined) delete process.env.DM_TOKEN_ENCRYPTION_KEY;
    else process.env.DM_TOKEN_ENCRYPTION_KEY = originalEncryptionKey;
  });

  beforeEach(async () => {
    process.env.INSTAGRAM_LOGIN_MODE = "legacy";
    await DmOAuthState.deleteMany({});
    await DmConnectedAccount.deleteMany({});
  });

  it('stores only a hash, binds state to its owner, and consumes it once', async () => {
    const ownerId = new mongoose.Types.ObjectId();
    const state = await service.createOAuthState(ownerId);
    const stored = await DmOAuthState.findOne({});
    expect(state).not.toBe(stored.stateHash);
    expect(stored.stateHash).toBe(service.hashState(state));
    expect(String(stored.ownerId)).toBe(String(ownerId));
    expect(await service.consumeOAuthState(state)).toMatchObject({ ownerId });
    expect(await service.consumeOAuthState(state)).toBeNull();
  });

  it('rejects malformed and expired states', async () => {
    expect(await service.consumeOAuthState('short')).toBeNull();
    const state = 'x'.repeat(48);
    await DmOAuthState.create({
      stateHash: service.hashState(state),
      ownerId: new mongoose.Types.ObjectId(),
      expiresAt: new Date(Date.now() - 1000),
    });
    expect(await service.consumeOAuthState(state)).toBeNull();
  });

  it('persists a professional account with encrypted token and actual granted scopes', async () => {
    const original = {
      appId: process.env.INSTAGRAM_APP_ID,
      appSecret: process.env.INSTAGRAM_APP_SECRET,
      callback: process.env.INSTAGRAM_OAUTH_REDIRECT_URI,
      key: process.env.DM_TOKEN_ENCRYPTION_KEY,
      fetch: global.fetch,
    };
    process.env.INSTAGRAM_APP_ID = '123456789';
    process.env.INSTAGRAM_APP_SECRET = 'test-secret';
    process.env.INSTAGRAM_OAUTH_REDIRECT_URI = 'https://creator.example/api/instagram/oauth/callback';
    process.env.DM_TOKEN_ENCRYPTION_KEY = crypto.randomBytes(32).toString('base64');
    const responses = [
      { data: [{ access_token: 'short-lived-token', user_id: 'ig-123', permissions: 'instagram_business_basic,instagram_business_manage_messages,instagram_business_manage_comments' }] },
      { access_token: 'long-lived-token-value', expires_in: 5184000 },
      { user_id: 'ig-123', id: 'app-scoped-123', username: 'creator', account_type: 'Media_Creator', profile_picture_url: 'https://cdn.example/avatar.jpg' },
      { success: true },
    ];
    global.fetch = jest.fn(async () => ({ ok: true, json: async () => responses.shift() }));
    try {
      const ownerId = new mongoose.Types.ObjectId();
      const account = await service.completeOAuth(ownerId, 'single-use-code');
      const stored = await DmConnectedAccount.findById(account.id).select('+accessTokenCiphertext');
      expect(account).toMatchObject({ username: 'creator', accountType: 'Media_Creator', status: 'connected' });
      expect(account.webhook.subscribed).toBe(true);
      expect(account.permissions).toContain('instagram_business_manage_messages');
      expect(stored.accessTokenCiphertext).not.toContain('long-lived-token-value');
      expect((await service.getDecryptedAccount(account.id, ownerId)).accessToken).toBe('long-lived-token-value');
      expect(global.fetch).toHaveBeenCalledTimes(4);
    } finally {
      if (original.appId === undefined) delete process.env.INSTAGRAM_APP_ID; else process.env.INSTAGRAM_APP_ID = original.appId;
      if (original.appSecret === undefined) delete process.env.INSTAGRAM_APP_SECRET; else process.env.INSTAGRAM_APP_SECRET = original.appSecret;
      if (original.callback === undefined) delete process.env.INSTAGRAM_OAUTH_REDIRECT_URI; else process.env.INSTAGRAM_OAUTH_REDIRECT_URI = original.callback;
      if (original.key === undefined) delete process.env.DM_TOKEN_ENCRYPTION_KEY; else process.env.DM_TOKEN_ENCRYPTION_KEY = original.key;
      global.fetch = original.fetch;
    }
  });
});
