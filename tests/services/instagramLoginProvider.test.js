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

  it('uses the official Graph host, bearer headers and opaque cursors for media, Live and public replies', async () => {
    const fetch = jest.spyOn(global, 'fetch')
      .mockResolvedValueOnce({ok:true,json:async()=>({data:[{id:'12'}],paging:{next:'never-forward-this',cursors:{after:'cursor2'}}})})
      .mockResolvedValueOnce({ok:true,json:async()=>({data:[{id:'12'}]})})
      .mockResolvedValueOnce({ok:true,json:async()=>({id:'reply'})});
    expect(await provider.getMediaPage('123','fixture','cursor1')).toEqual({items:[{id:'12'}],after:'cursor2'});
    expect(await provider.liveNow('123','12','fixture')).toBe(true);
    expect(await provider.replyToComment('456','Thanks!','fixture')).toEqual({id:'reply'});
    for(const [url,options] of fetch.mock.calls){
      expect(new URL(url).origin).toBe('https://graph.instagram.com');
      expect(options.headers.Authorization).toBe('Bearer fixture');
    }
    expect(fetch.mock.calls[0][0].searchParams.get('after')).toBe('cursor1');
    expect(fetch.mock.calls[2][0]).toMatch(/456\/replies$/);
    expect(fetch.mock.calls[2][1].body.get('message')).toBe('Thanks!');
  });

  it('uses the account Stories edge, scoped profile fields and a native URL button', async () => {
    const fetch = jest.spyOn(global,'fetch')
      .mockResolvedValueOnce({ok:true,json:async()=>({data:[{id:'321'}]})})
      .mockResolvedValueOnce({ok:true,json:async()=>({follower_count:100,is_user_follow_business:true})})
      .mockResolvedValueOnce({ok:true,json:async()=>({message_id:'msg'})});
    await provider.getMediaPage('111','fixture','',true);
    expect(fetch.mock.calls[0][0].pathname).toContain('/111/stories');
    await provider.getContact('123','fixture');
    expect(fetch.mock.calls[1][0].searchParams.get('fields')).toContain('is_user_follow_business');
    await provider.sendButton('111','123','Here','Guide','https://example.org','fixture');
    const [url,request]=fetch.mock.calls[2];
    expect(new URL(url).pathname).toContain('/111/messages');
    expect(JSON.parse(request.body)).toMatchObject({recipient:{id:'123'},message:{attachment:{
        type:'template',payload:{template_type:'button',buttons:[{title:'Guide',type:'web_url',url:'https://example.org'}]}}}});
  });

  it('normalizes provider failures without returning token material', async () => {
    process.env.INSTAGRAM_APP_ID = '  test-app-id \n';
    process.env.INSTAGRAM_APP_SECRET = ' test-app-secret ';
    process.env.INSTAGRAM_OAUTH_REDIRECT_URI = ' https://creator.example/api/instagram/oauth/callback ';
    jest.spyOn(global, 'fetch').mockResolvedValue({
      ok: false,
      status: 400,
      json: async () => ({
        error: {
          code: 190,
          error_subcode: 463,
          type: 'OAuthException',
          fbtrace_id: 'trace-abc',
          message: 'Invalid token IGAA1234567890abcdefghij',
        },
      }),
    });
    await expect(provider.exchangeAuthorizationCode('bad-code')).rejects.toMatchObject({
      status: 400,
      code: 190,
      operation: 'authorization code exchange',
      errorSubcode: 463,
      errorType: 'OAuthException',
      fbtraceId: 'trace-abc',
    });
  });

  it('uses unversioned graph.instagram.com endpoints for long-lived exchange and refresh', async () => {
    process.env.INSTAGRAM_APP_ID = 'test-app-id';
    process.env.INSTAGRAM_APP_SECRET = 'test-app-secret';
    process.env.INSTAGRAM_OAUTH_REDIRECT_URI = 'https://creator.example/api/instagram/oauth/callback';
    const fetch = jest.spyOn(global, 'fetch')
      .mockResolvedValueOnce({ ok: true, json: async () => ({ access_token: 'long-token', expires_in: 5184000 }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ access_token: 'refreshed-token', expires_in: 5184000 }) });

    await provider.exchangeLongLivedToken('short-token');
    await provider.refreshLongLivedToken('long-token');

    expect(fetch.mock.calls[0][0].origin + fetch.mock.calls[0][0].pathname).toBe('https://graph.instagram.com/access_token');
    expect(fetch.mock.calls[1][0].origin + fetch.mock.calls[1][0].pathname).toBe('https://graph.instagram.com/refresh_access_token');
  });
});

test('profile updates and rich messages use bearer auth, fixed paths and Instagram payloads',async()=>{
  const fetch=jest.spyOn(global,'fetch').mockResolvedValue({ok:true,json:async()=>({result:'success'})});
  try{
   const actions=[{question:'Pricing?',payload:'opaque'}];
   await provider.setProfile('123','ice_breakers',actions,'fixture');
   await provider.setProfile('123','persistent_menu',[],'fixture');
   const attachment={type:'audio',payload:{url:'https://example.org/audio.m4a'}};
   await provider.sendAttachment('123','456',attachment,'fixture');
   await provider.hideComment('789',true,'fixture');
   expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({ice_breakers:[{locale:'default',call_to_actions:actions}]});
   expect(fetch.mock.calls[1][1].method).toBe('DELETE');
   expect(JSON.parse(fetch.mock.calls[2][1].body)).toEqual({recipient:{id:'456'},message:{attachment}});
   expect(fetch.mock.calls[3][1].body.get('hide')).toBe('true');
   for(const [url,init] of fetch.mock.calls){
     expect(new URL(url).origin).toBe('https://graph.instagram.com');
     expect(init.headers.Authorization).toBe('Bearer fixture');
   }
  }finally{fetch.mockRestore()}
});
