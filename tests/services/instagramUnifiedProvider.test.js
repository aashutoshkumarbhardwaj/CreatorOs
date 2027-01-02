const unified = require('../../services/instagramUnifiedProvider');

describe('Instagram Unified Login provider', () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    process.env.NODE_ENV = 'test';
    process.env.INSTAGRAM_LOGIN_MODE = 'unified';
    process.env.INSTAGRAM_APP_ID = '123456789';
    process.env.INSTAGRAM_APP_SECRET = 'test-app-secret';
    process.env.INSTAGRAM_LOGIN_CONFIG_ID = '987654321';
    process.env.INSTAGRAM_OAUTH_REDIRECT_URI = 'https://creatorstool.in/api/instagram/oauth/callback';
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    jest.restoreAllMocks();
  });

  test('resolveIdentity accepts numeric /me id and client_business_id', () => {
    const resolved = unified.resolveIdentity({ id: ' 10001 ', client_business_id: ' 20002 ' }, { user_id: '99999', type: 'SYSTEM_USER' });
    expect(resolved).toMatchObject({ id: '10001', client_business_id: '20002', idSource: 'me' });
  });

  test('resolveIdentity falls back to verified debug_token user_id when /me omits id', () => {
    const resolved = unified.resolveIdentity({ client_business_id: '20002' }, { user_id: '30003', type: 'SYSTEM_USER' });
    expect(resolved).toMatchObject({ id: '30003', client_business_id: '20002', idSource: 'debug_token' });
  });

  test('resolveIdentity rejects missing id without debug_token user_id and reports safe diagnostics', () => {
    let caught;
    try {
      unified.resolveIdentity({ client_business_id: '20002' }, { type: 'BUSINESS_INTEGRATION_SYSTEM_USER' });
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeDefined();
    expect(caught.code).toBe('INSTAGRAM_SYSTEM_USER_ID_INVALID');
    expect(caught.details).toEqual({
      operation: 'BUSINESS_DISCOVERY',
      returnedKeys: ['client_business_id'],
      hasId: false,
      hasClientBusinessId: true,
      idType: 'undefined',
      idLength: 0,
      hasDebugUserId: false,
      tokenType: 'BUSINESS_INTEGRATION_SYSTEM_USER',
    });
    expect(JSON.stringify(caught.details)).not.toContain('20002');
  });

  test('resolveIdentity rejects non-numeric /me id even when debug_token user_id exists', () => {
    let caught;
    try {
      unified.resolveIdentity({ id: 'unexpected-id', client_business_id: '20002' }, { user_id: '30003', type: 'SYSTEM_USER' });
    } catch (error) {
      caught = error;
    }
    expect(caught.code).toBe('INSTAGRAM_SYSTEM_USER_ID_INVALID');
    expect(caught.details).toMatchObject({
      hasId: true,
      idType: 'string',
      idLength: 'unexpected-id'.length,
      hasDebugUserId: true,
    });
    expect(JSON.stringify(caught.details)).not.toContain('unexpected-id');
  });

  test('discoverAccounts with deferUserId returns trimmed identity without throwing early', async () => {
    jest.spyOn(global, 'fetch')
      .mockResolvedValueOnce({ ok: true, json: async () => ({ client_business_id: ' 20002 ' }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ data: [{ id: '40004', username: 'creator' }] }) });

    const result = await unified.discoverAccounts('synthetic-token', { deferUserId: true });
    expect(result.identity).toEqual({ id: '', client_business_id: '20002' });
    expect(result.accounts).toEqual([{ id: '40004', username: 'creator' }]);
  });

  test('request attaches safe diagnostic metadata and redacts token material on errors', async () => {
    jest.spyOn(global, 'fetch').mockResolvedValueOnce({
      ok: false,
      status: 400,
      headers: { get: () => null },
      json: async () => ({
        error: {
          code: 190,
          error_subcode: 463,
          type: 'OAuthException',
          fbtrace_id: 'trace-abc',
          message: 'Bad token EAAB1234567890abcdef',
        },
      }),
    });

    await expect(unified.request('me', 'synthetic-token', { fields: 'id,client_business_id' })).rejects.toMatchObject({
      code: 190,
      operation: 'BUSINESS_DISCOVERY',
      status: 400,
      errorSubcode: 463,
      errorType: 'OAuthException',
      fbtraceId: 'trace-abc',
      providerMessage: 'Bad token [REDACTED]',
    });
  });

  test('exchangeAuthorizationCode trims code and strips trailing #_ suffix', async () => {
    const fetchSpy = jest.spyOn(global, 'fetch').mockResolvedValueOnce({
      ok: true,
      json: async () => ({ access_token: 'synthetic-access-token' }),
    });
    await unified.exchangeAuthorizationCode('  abc123#_  ');
    const calledUrl = new URL(fetchSpy.mock.calls[0][0]);
    expect(calledUrl.searchParams.get('code')).toBe('abc123');
  });

  test('inspectToken attaches safe diagnostics when Meta returns a non-system-user token', async () => {
    jest.spyOn(global, 'fetch').mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        data: { is_valid: true, app_id: '123456789', type: 'USER', user_id: '77777' },
      }),
    });
    await expect(unified.inspectToken('synthetic-token')).rejects.toMatchObject({
      code: 'INSTAGRAM_TOKEN_INVALID',
      operation: 'TOKEN_INSPECTION',
      details: {
        isValid: true,
        appIdMatch: true,
        tokenType: 'USER',
        hasDebugUserId: true,
      },
    });
  });

  test('discoverAccounts trims asset id and username', async () => {
    jest.spyOn(global, 'fetch')
      .mockResolvedValueOnce({ ok: true, json: async () => ({ id: '10001', client_business_id: '20002' }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ data: [{ id: ' 40004 ', username: ' creator ' }] }) });

    const result = await unified.discoverAccounts('synthetic-token');
    expect(result.accounts).toEqual([{ id: '40004', username: 'creator' }]);
  });
});
