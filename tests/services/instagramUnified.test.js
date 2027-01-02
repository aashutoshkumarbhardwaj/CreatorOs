const mongoose = require('mongoose');
const provider = require('../../services/instagramLoginProvider');
const unified = provider.unified;
const accounts = require('../../services/instagramAccountService');
const Account = require('../../model/dmConnectedAccount');
const { decryptToken } = require('../../utils/dmTokenCrypto');
const original = { ...process.env };
const granted = ['instagram_basic','instagram_manage_messages','instagram_manage_comments'];
function configure() { Object.assign(process.env, {INSTAGRAM_LOGIN_MODE:'unified',INSTAGRAM_APP_ID:'12345',INSTAGRAM_APP_SECRET:'synthetic-secret',INSTAGRAM_LOGIN_CONFIG_ID:'45678',INSTAGRAM_OAUTH_REDIRECT_URI:'https://creatorstool.in/api/instagram/oauth/callback',DM_TOKEN_ENCRYPTION_KEY:Buffer.alloc(32,7).toString('base64')}); }
function response(data, status=200) { return { ok:status===200,status,headers:new Headers(),json:async()=>data }; }
beforeEach(async()=>{configure();await Account.deleteMany({});});
afterEach(()=>{jest.restoreAllMocks();process.env={...original};});
test('Unified Login uses configuration/code grant without legacy scope or secrets in login URL',()=>{
 const url=new URL(provider.authorizationUrl('opaque-state'));
 expect(url.origin+url.pathname).toBe('https://www.facebook.com/dialog/oauth');
 expect(Object.fromEntries(url.searchParams)).toMatchObject({config_id:'45678',response_type:'code',state:'opaque-state',prompt:'login'});
 expect(url.searchParams.has('scope')).toBe(false);expect(url.href).not.toContain('synthetic-secret');
 delete process.env.INSTAGRAM_LOGIN_CONFIG_ID;expect(()=>provider.authorizationUrl('state')).toThrow(/configure/i);
});
test('code exchange and token introspection use Meta host and validate app/type/expiry',async()=>{
 const fetch=jest.spyOn(global,'fetch').mockResolvedValueOnce(response({access_token:'suat'})).mockResolvedValueOnce(response({data:{is_valid:true,app_id:'12345',type:'SYSTEM_USER',expires_at:0,scopes:granted}}));
 expect((await unified.exchangeAuthorizationCode('one-time-code')).access_token).toBe('suat');
 expect(new URL(fetch.mock.calls[0][0]).origin).toBe('https://graph.facebook.com');
 expect(new URL(fetch.mock.calls[0][0]).searchParams.get('code')).toBe('one-time-code');
 expect((await unified.inspectToken('suat')).expiresAt).toBeNull();
 fetch.mockResolvedValue(response({data:{is_valid:true,app_id:'other-app',type:'USER',expires_at:0}}));
 await expect(unified.inspectToken('suat')).rejects.toMatchObject({code:'INSTAGRAM_TOKEN_INVALID'});
});
test.each([
 ['code exchange',()=>unified.exchangeAuthorizationCode('fixture-code'),'INSTAGRAM_CODE_EXCHANGE_INVALID_JSON'],
 ['token inspection',()=>unified.inspectToken('fixture-token'),'INSTAGRAM_TOKEN_INSPECTION_INVALID_JSON'],
 ['business discovery',()=>unified.discoverAccounts('fixture-token'),'INSTAGRAM_BUSINESS_DISCOVERY_INVALID_JSON'],
 ['profile read',()=>unified.getAccountProfile('fixture-token','333'),'INSTAGRAM_PROFILE_READ_INVALID_JSON'],
])('%s identifies non-JSON responses without exposing response content',async(_name,run,code)=>{
 jest.spyOn(global,'fetch').mockResolvedValue({ok:true,status:200,json:async()=>{throw new Error('fixture-private-response');}});
 let failure;try{await run();}catch(error){failure=error;}
 expect(failure).toMatchObject({code});expect(String(failure)).not.toContain('fixture-private-response');
 expect(String(failure)).not.toContain('fixture-token');
});
test('code exchange rejects a JSON array with a stage-specific code',async()=>{
 jest.spyOn(global,'fetch').mockResolvedValue(response([]));
 await expect(unified.exchangeAuthorizationCode('fixture-code')).rejects.toMatchObject({code:'INSTAGRAM_CODE_EXCHANGE_INVALID_BODY'});
});
test.each([undefined,null,-1,1.5,'0'])('unverified token expiry remains rejected (%s)',async(expires_at)=>{
 jest.spyOn(global,'fetch').mockResolvedValue(response({data:{is_valid:true,app_id:'12345',type:'SYSTEM_USER',expires_at,scopes:granted}}));
 await expect(unified.inspectToken('fixture-token')).rejects.toMatchObject({code:'INSTAGRAM_TOKEN_EXPIRY_UNVERIFIED'});
});
test.each([
 [[{id:'111'}],'INSTAGRAM_CLIENT_BUSINESS_ID_MISSING'],
 [[{id:'111',client_business_id:null}],'INSTAGRAM_CLIENT_BUSINESS_ID_MISSING'],
 [[{id:'111',client_business_id:{id:'222'}}],'INSTAGRAM_CLIENT_BUSINESS_ID_INVALID'],
 [[{client_business_id:'222'}],'INSTAGRAM_SYSTEM_USER_ID_INVALID'],
 [[{id:'111',client_business_id:'222'},{data:{}}],'INSTAGRAM_ASSET_LIST_INVALID'],
 [[{id:'111',client_business_id:'222'},{data:[{id:'333'}]}],'INSTAGRAM_ASSET_IDENTITY_INVALID'],
 [[{id:'111',client_business_id:'222'},{data:[],paging:{next:'https://untrusted.example'}}],'INSTAGRAM_ASSET_CURSOR_INVALID'],
])('invalid discovery metadata has a distinct safe code (%s)',async(responses,code)=>{
 const fetch=jest.spyOn(global,'fetch');for(const data of responses)fetch.mockResolvedValueOnce(response(data));
 await expect(unified.discoverAccounts('fixture-token')).rejects.toMatchObject({code});
});
test('asset discovery rebuilds paginated trusted URLs and keeps all authorized accounts',async()=>{
 const fetch=jest.spyOn(global,'fetch').mockResolvedValueOnce(response({id:'111',client_business_id:'222'})).mockResolvedValueOnce(response({data:[{id:'333',username:'first'}],paging:{next:'https://untrusted.example/token',cursors:{after:'cursor'}}})).mockResolvedValueOnce(response({data:[{id:'444',username:'second'}]}));
 const result=await unified.discoverAccounts('suat');expect(result.accounts.map(x=>x.id)).toEqual(['333','444']);
 expect(fetch.mock.calls.every(([url])=>new URL(url).origin==='https://graph.facebook.com')).toBe(true);
 expect(new URL(fetch.mock.calls[2][0]).searchParams.get('after')).toBe('cursor');
});
test('token family dispatch never refreshes SUAT through Instagram endpoints',()=>{
 expect(provider.forAccount({loginMode:'unified'}).GRAPH_ORIGIN).toBe('https://graph.facebook.com');
 expect(provider.forAccount({}).GRAPH_ORIGIN).toBe('https://graph.instagram.com');
 expect(provider.isTokenCurrent({loginMode:'unified',tokenExpiryKnown:true,tokenExpiresAt:null})).toBe(true);
 expect(provider.isTokenCurrent({loginMode:'legacy',tokenExpiresAt:null})).toBe(false);
 expect(provider.hasPermission({loginMode:'unified',permissions:granted},'manage_messages')).toBe(true);
 expect(provider.hasPermission({loginMode:'unified',permissions:['instagram_business_manage_messages']},'manage_messages')).toBe(false);
});
function mockedConnection() {
 jest.spyOn(unified,'exchangeAuthorizationCode').mockResolvedValue({access_token:'suat-secret'});
 jest.spyOn(unified,'inspectToken').mockResolvedValue({scopes:granted,expiresAt:null});
 jest.spyOn(unified,'discoverAccounts').mockResolvedValue({identity:{id:'111',client_business_id:'222'},accounts:[{id:'333',username:'first'},{id:'444',username:'second'}]});
 jest.spyOn(unified,'subscribeWebhooks').mockResolvedValue({success:true});
 jest.spyOn(unified,'getAccountProfile').mockImplementation(async(token,id)=>({id,username:'profile'}));
}
test('multiple professional assets are encrypted and stored with real grant metadata, no invented expiry',async()=>{
 mockedConnection();const owner=new mongoose.Types.ObjectId();const rows=await accounts.completeOAuth(owner,'code');expect(rows).toHaveLength(2);
 expect(JSON.stringify(rows)).not.toContain('suat-secret');
 const stored=await Account.findOne({providerUserId:'333'}).select('+accessTokenCiphertext');
 expect(decryptToken(stored.accessTokenCiphertext)).toBe('suat-secret');expect(stored.tokenExpiresAt).toBeNull();expect(stored.clientBusinessId).toBe('222');expect(stored.loginMode).toBe('unified');expect(stored.webhook.subscribed).toBe(true);
 const refreshed=await accounts.refreshAccount(stored.id,owner);expect(refreshed.tokenValid).toBe(true);
});
test('asset already belonging to another creator is rejected before any subscription',async()=>{
 mockedConnection();await Account.create({ownerId:new mongoose.Types.ObjectId(),providerUserId:'333',appScopedUserId:'333',username:'other',accountType:'Business',accessTokenCiphertext:'existing',tokenIssuedAt:new Date(),tokenExpiresAt:new Date(Date.now()+100000)});
 await expect(accounts.completeOAuth(new mongoose.Types.ObjectId(),'code')).rejects.toMatchObject({code:'INSTAGRAM_ACCOUNT_ALREADY_CONNECTED'});expect(unified.subscribeWebhooks).not.toHaveBeenCalled();
});
test('failed migration retains legacy authorization and avoids losing a working token',async()=>{
 mockedConnection();unified.subscribeWebhooks.mockRejectedValue({code:200});const owner=new mongoose.Types.ObjectId();
 await Account.create({ownerId:owner,providerUserId:'333',appScopedUserId:'333',username:'first',accountType:'Business',accessTokenCiphertext:'unchanged',tokenIssuedAt:new Date(),tokenExpiresAt:new Date(Date.now()+100000)});
 await expect(accounts.completeOAuth(owner,'code')).rejects.toMatchObject({code:'INSTAGRAM_MIGRATION_NOT_READY'});
 const stored=await Account.findOne({providerUserId:'333'}).select('+accessTokenCiphertext');expect(stored.accessTokenCiphertext).toBe('unchanged');expect(stored.loginMode).toBe('legacy');
});
test('OAuth awaiting a provider response cannot recreate an existing account after completed deletion',async()=>{
 mockedConnection();const owner=new mongoose.Types.ObjectId();await accounts.completeUnifiedOAuth(owner,'initial');
 const previous=await Account.findOne({providerUserId:'333'});const oldToken=(await Account.findById(previous.id).select('+accessTokenCiphertext')).accessTokenCiphertext;
 unified.getAccountProfile.mockImplementationOnce(async(token,id)=>{
  await Account.updateOne({_id:previous.id},{$set:{providerUserId:'deleted-'+previous.id,appScopedUserId:'deleted-'+previous.id,status:'disconnected'},$unset:{accessTokenCiphertext:1}});
  return {id,username:'late-response'};
 });
 await expect(accounts.completeUnifiedOAuth(owner,'late-code')).rejects.toMatchObject({code:'INSTAGRAM_CONNECTION_CHANGED'});
 expect(await Account.findOne({providerUserId:'333'})).toBeNull();expect((await Account.findById(previous.id).select('+accessTokenCiphertext')).accessTokenCiphertext).toBeUndefined();expect(oldToken).toBeDefined();
});
test('private replies use explicit Instagram account ID on Meta Graph with comment recipient',async()=>{
 const fetch=jest.spyOn(global,'fetch').mockResolvedValue(response({message_id:'accepted-id'}));
 await provider.forAccount({loginMode:'unified'}).sendCommentPrivateReply('333','555','Your guide','suat');
 expect(String(fetch.mock.calls[0][0])).toBe('https://graph.facebook.com/v27.0/333/messages');expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({recipient:{comment_id:'555'},message:{text:'Your guide'}});
});

test('migration is staged until a newly received signed event verifies the replacement path',async()=>{
 mockedConnection();const owner=new mongoose.Types.ObjectId();const previous=await Account.create({ownerId:owner,providerUserId:'333',appScopedUserId:'legacy-scoped',username:'first',accountType:'Business',accessTokenCiphertext:require('../../utils/dmTokenCrypto').encryptToken('old-legacy-token'),tokenIssuedAt:new Date(),tokenExpiresAt:new Date(Date.now()+100000),permissions:['instagram_business_basic','instagram_business_manage_messages','instagram_business_manage_comments']});
 const rows=await accounts.completeOAuth(owner,'code');expect(rows.find(a=>a.providerUserId==='333').migrationPending).toBe(true);
 let saved=await Account.findById(previous.id).select('+accessTokenCiphertext');expect(saved.loginMode).toBe('legacy');expect(decryptToken(saved.accessTokenCiphertext)).toBe('old-legacy-token');
 expect((await accounts.promotePendingAuthorization(saved,{signatureVerified:false,receivedAt:Date.now()})).loginMode).toBe('legacy');
 saved=await accounts.promotePendingAuthorization(saved,{signatureVerified:true,receivedAt:Date.now()+1});expect(saved.loginMode).toBe('unified');expect(decryptToken(saved.accessTokenCiphertext)).toBe('suat-secret');expect(saved.pendingAuthorization?.stagedAt).toBeUndefined();
});
test('migration cannot replace an existing messaging grant with a comments-only authorization',async()=>{
 mockedConnection();unified.inspectToken.mockResolvedValue({scopes:['instagram_basic','instagram_manage_comments'],expiresAt:null});const owner=new mongoose.Types.ObjectId();
 await Account.create({ownerId:owner,providerUserId:'333',appScopedUserId:'legacy-scoped',username:'first',accountType:'Business',accessTokenCiphertext:'unchanged',tokenIssuedAt:new Date(),tokenExpiresAt:new Date(Date.now()+100000),permissions:['instagram_business_manage_messages']});
 await expect(accounts.completeOAuth(owner,'code')).rejects.toMatchObject({code:'INSTAGRAM_MIGRATION_NOT_READY'});expect(unified.subscribeWebhooks).not.toHaveBeenCalled();
});
test('owner-only legacy health reconciliation uses verified app-scoped identity',async()=>{
 const owner=new mongoose.Types.ObjectId();const stored=await Account.create({ownerId:owner,providerUserId:'333',appScopedUserId:'wrong-legacy-id',username:'first',accountType:'Business',accessTokenCiphertext:require('../../utils/dmTokenCrypto').encryptToken('old-legacy-token'),tokenIssuedAt:new Date(),tokenExpiresAt:new Date(Date.now()+100000)});
 jest.spyOn(provider,'getAccountProfile').mockResolvedValue({user_id:'333',id:'999',username:'first'});
 expect(await accounts.checkLegacyIdentity(stored.id,new mongoose.Types.ObjectId())).toBeNull();await accounts.checkLegacyIdentity(stored.id,owner);expect((await Account.findById(stored.id)).appScopedUserId).toBe('999');
});
