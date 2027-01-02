const express=require('express'),request=require('supertest'),mongoose=require('mongoose');
const provider=require('../../services/instagramLoginProvider'),service=require('../../services/instagramAccountService');
const original={...process.env};let app,owner;
beforeEach(()=>{Object.assign(process.env,{INSTAGRAM_APP_ID:'12345',INSTAGRAM_APP_SECRET:'test-secret',INSTAGRAM_LOGIN_CONFIG_ID:'45678',INSTAGRAM_LOGIN_MODE:'unified',INSTAGRAM_OAUTH_REDIRECT_URI:'https://creatorstool.in/api/instagram/oauth/callback',DM_TOKEN_ENCRYPTION_KEY:Buffer.alloc(32,7).toString('base64')});owner=String(new mongoose.Types.ObjectId());app=express();app.use(require('cookie-parser')());app.use((req,res,next)=>{req.user={id:owner,role:'user'};next();});jest.spyOn(require('../../middleware/auth'),'protect').mockImplementation((req,res,next)=>next());delete require.cache[require.resolve('../../routes/instagram')];app.use('/api/instagram',require('../../routes/instagram'));});
afterEach(()=>{jest.restoreAllMocks();process.env={...original};});
test('protected readiness reports both missing settings without exposing credentials; Connect stays blocked',async()=>{
 delete process.env.INSTAGRAM_LOGIN_CONFIG_ID;delete process.env.DM_TOKEN_ENCRYPTION_KEY;
 const response=await request(app).get('/api/instagram/configuration');expect(response.status).toBe(200);expect(response.headers['cache-control']).toBe('private, no-store');expect(response.body.ready).toBe(false);
 expect(response.body.checks.filter(c=>c.status==='missing').map(c=>c.name)).toEqual(['INSTAGRAM_LOGIN_CONFIG_ID','DM_TOKEN_ENCRYPTION_KEY']);
 expect(JSON.stringify(response.body)).not.toContain('test-secret');
 const connection=await request(app).get('/api/instagram/oauth/connect');expect(connection.headers.location).toBe('/services/dm-automation?instagram=not-configured');expect(connection.headers['set-cookie']).toBeUndefined();
});
test('production Meta entry switches to the configured callback host before issuing state',async()=>{
 process.env.NODE_ENV='production';const response=await request(app).get('/api/instagram/oauth/connect').set('Host','officialcreatoros.vercel.app');expect(response.status).toBe(302);expect(response.headers.location).toBe('https://creatorstool.in/api/instagram/oauth/connect');expect(response.headers['set-cookie']).toBeUndefined();
});
test('OAuth callback rejects missing state, browser changes and code/state replay',async()=>{
 const start=await request(app).get('/api/instagram/oauth/connect');expect(start.status).toBe(302);const url=new URL(start.headers.location);const state=url.searchParams.get('state'),cookie=start.headers['set-cookie'].find(x=>x.startsWith('instagram_oauth=')).split(';')[0];
 expect((await request(app).get('/api/instagram/oauth/callback?code=fake&state='+state)).status).toBe(400);
 expect((await request(app).get('/api/instagram/oauth/callback?code=fake&state='+state).set('Cookie',cookie)).status).toBe(400);
 expect((await request(app).get('/api/instagram/oauth/callback?state=missing')).status).toBe(400);
});
test('valid browser-bound cancellation consumes state without exchanging a token',async()=>{
 const start=await request(app).get('/api/instagram/oauth/connect');const state=new URL(start.headers.location).searchParams.get('state'),cookie=start.headers['set-cookie'].find(x=>x.startsWith('instagram_oauth=')).split(';')[0];const exchange=jest.spyOn(provider.unified,'exchangeAuthorizationCode');
 const response=await request(app).get('/api/instagram/oauth/callback?error=access_denied&state='+state).set('Cookie',cookie);expect(response.headers.location).toBe('/services/dm-automation?instagram=cancelled');expect(exchange).not.toHaveBeenCalled();expect(await service.consumeOAuthState(state)).toBeNull();
});
test('provider validation failure logs only its safe code and preserves the public failure redirect',async()=>{
 const start=await request(app).get('/api/instagram/oauth/connect');const state=new URL(start.headers.location).searchParams.get('state'),cookie=start.headers['set-cookie'].find(x=>x.startsWith('instagram_oauth=')).split(';')[0];
 jest.spyOn(service,'completeOAuth').mockRejectedValue(Object.assign(new Error('fixture-private-provider-payload'),{code:'INSTAGRAM_TOKEN_EXPIRY_UNVERIFIED'}));
 const warn=jest.spyOn(console,'warn').mockImplementation(()=>{});
 const response=await request(app).get('/api/instagram/oauth/callback?code=fixture-private-code&state='+state).set('Cookie',cookie);
 expect(response.headers.location).toBe('/services/dm-automation?instagram=failed');
 expect(warn).toHaveBeenCalledWith('[Instagram OAuth] Connection failed: INSTAGRAM_TOKEN_EXPIRY_UNVERIFIED');
 expect(JSON.stringify(warn.mock.calls)).not.toContain('fixture-private-provider-payload');
 expect(JSON.stringify(warn.mock.calls)).not.toContain('fixture-private-code');
 expect(await service.consumeOAuthState(state)).toBeNull();
});
