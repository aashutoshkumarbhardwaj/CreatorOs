const provider = require('../../services/instagramLoginProvider');

describe('Instagram Login provider', () => {
  const originalEnv = { ...process.env };
  afterEach(() => {
    process.env = { ...originalEnv };
    jest.restoreAllMocks();
  });

  it('requires server-side OAuth configuration and requests only needed current scopes', () => {
    delete process.env.INSTAGRAM_APP_ID;
    expect(() => provider.authorizationUrl('opaque-state')).toThrow(/not configured/i);

    process.env.INSTAGRAM_APP_ID = 'test-app-id';
    process.env.INSTAGRAM_APP_SECRET = 'test-app-secret';
    process.env.INSTAGRAM_OAUTH_REDIRECT_URI = 'https://creator.example/api/instagram/oauth/callback';
    const url = new URL(provider.authorizationUrl('opaque-state'));
    expect(url.origin + url.pathname).toBe('https://www.instagram.com/oauth/authorize');
    expect(url.searchParams.get('client_id')).toBe('test-app-id');
    expect(url.searchParams.get('state')).toBe('opaque-state');
    expect(url.searchParams.get('scope').split(',')).toEqual(provider.REQUIRED_PERMISSIONS);
    expect(provider.API_VERSION).toMatch(/^v\d+\.0$/);
  });

  it('exchanges a one-time code server-side and strips Meta callback suffix', async () => {
    process.env.INSTAGRAM_APP_ID = 'test-app-id';
    process.env.INSTAGRAM_APP_SECRET = 'server-only-secret';
    process.env.INSTAGRAM_OAUTH_REDIRECT_URI = 'https://creator.example/api/instagram/oauth/callback';
    const fetch = jest.spyOn(global, 'fetch').mockResolvedValue({ ok: true, json: async () => ({ access_token: 'short-access-token', user_id: '123' }) });
    const result = await provider.exchangeAuthorizationCode('single-use-code#_');
    expect(result.user_id).toBe('123');
    expect(fetch).toHaveBeenCalledWith('https://api.instagram.com/oauth/access_token', expect.objectContaining({ method: 'POST' }));
    const request = fetch.mock.calls[0][1];
    expect(request.body.get('code')).toBe('single-use-code');
    expect(request.body.get('client_secret')).toBe('server-only-secret');
    expect(request.headers).toBeUndefined();
  });

  it('normalizes provider failures without returning token material', async () => {
    process.env.INSTAGRAM_APP_ID = 'test-app-id';
    process.env.INSTAGRAM_APP_SECRET = 'test-app-secret';
    process.env.INSTAGRAM_OAUTH_REDIRECT_URI = 'https://creator.example/api/instagram/oauth/callback';
    jest.spyOn(global, 'fetch').mockResolvedValue({ ok: false, status: 400, json: async () => ({ error: { code: 190, message: 'Invalid token' } }) });
    await expect(provider.exchangeAuthorizationCode('bad-code')).rejects.toMatchObject({ status: 400, code: 190 });
  });
});
