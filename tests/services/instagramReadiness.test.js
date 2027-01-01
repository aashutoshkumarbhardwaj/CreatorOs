const { getReadiness } = require('../../services/instagramReadiness');
const provider = require('../../services/instagramLoginProvider');
const { encryptToken, decryptToken } = require('../../utils/dmTokenCrypto');
const original = { ...process.env };
beforeEach(() => {
  Object.assign(process.env, { NODE_ENV:'test', INSTAGRAM_LOGIN_MODE:'unified', INSTAGRAM_APP_ID:'12345',
    INSTAGRAM_APP_SECRET:'test-private-app-secret', INSTAGRAM_LOGIN_CONFIG_ID:'45678',
    INSTAGRAM_OAUTH_REDIRECT_URI:'https://creatorstool.in/api/instagram/oauth/callback',
    DM_TOKEN_ENCRYPTION_KEY:Buffer.alloc(32,9).toString('base64') });
});
afterEach(() => { process.env = { ...original }; });
test('readiness and actual provider/encryption validation agree and never return secret values', () => {
  const status=getReadiness();expect(status.ready).toBe(true);expect(status.providerVerified).toBe(false);
  expect(provider.unified.config().id).toBe('12345');expect(decryptToken(encryptToken('synthetic-access-token'))).toBe('synthetic-access-token');
  const serialized=JSON.stringify(status);
  for(const value of [process.env.INSTAGRAM_APP_SECRET,process.env.DM_TOKEN_ENCRYPTION_KEY,'12345','45678'])expect(serialized).not.toContain(value);
});
test.each(['INSTAGRAM_APP_ID','INSTAGRAM_APP_SECRET','INSTAGRAM_LOGIN_CONFIG_ID','INSTAGRAM_OAUTH_REDIRECT_URI','DM_TOKEN_ENCRYPTION_KEY'])('missing %s is reported by its exact name', name => {
  delete process.env[name];const result=getReadiness();expect(result.ready).toBe(false);expect(result.checks.filter(c=>c.status!=='ready')).toEqual([expect.objectContaining({name,status:'missing'})]);
});
test.each(['not-base64',Buffer.alloc(16,9).toString('base64'),Buffer.alloc(32,9).toString('base64')+'\n'])('invalid encryption format is blocked without modifying the configured key', key => {
  process.env.DM_TOKEN_ENCRYPTION_KEY=key;expect(getReadiness().checks).toContainEqual(expect.objectContaining({name:'DM_TOKEN_ENCRYPTION_KEY',status:'invalid'}));expect(process.env.DM_TOKEN_ENCRYPTION_KEY).toBe(key);
});
test('alternate legacy names are diagnosed, never silently used or exposed as values', () => {
  delete process.env.INSTAGRAM_LOGIN_CONFIG_ID;process.env.FACEBOOK_LOGIN_CONFIG_ID='private-alias-value';
  const status=getReadiness();expect(status.ready).toBe(false);expect(status.alternateNames).toContainEqual({expected:'INSTAGRAM_LOGIN_CONFIG_ID',found:'FACEBOOK_LOGIN_CONFIG_ID'});expect(JSON.stringify(status)).not.toContain('private-alias-value');
});
test('production rejects www/old-host callbacks and keeps an exact canonical callback', () => {
  process.env.NODE_ENV='production';process.env.SITE_URL='https://creatorstool.in';
  for(const value of ['https://officialcreatoros.vercel.app/api/instagram/oauth/callback','https://www.creatorstool.in/api/instagram/oauth/callback','https://creatorstool.in/api/instagram/oauth/callback?extra=1']){
    process.env.INSTAGRAM_OAUTH_REDIRECT_URI=value;expect(getReadiness().ready).toBe(false);expect(()=>provider.unified.config()).toThrow();
  }
  process.env.INSTAGRAM_OAUTH_REDIRECT_URI='https://creatorstool.in/api/instagram/oauth/callback';expect(getReadiness().ready).toBe(true);
});
test('legacy uses the same secure common checks but does not require a Unified Configuration ID', () => {
  process.env.INSTAGRAM_LOGIN_MODE='legacy';delete process.env.INSTAGRAM_LOGIN_CONFIG_ID;process.env.NODE_ENV='production';process.env.SITE_URL='https://creatorstool.in';
  expect(getReadiness().ready).toBe(true);expect(new URL(provider.authorizationUrl('state')).hostname).toBe('www.instagram.com');
  for(const callback of ['https://officialcreatoros.vercel.app/api/instagram/oauth/callback','http://creatorstool.in/api/instagram/oauth/callback']){
    process.env.INSTAGRAM_OAUTH_REDIRECT_URI=callback;expect(getReadiness().ready).toBe(false);expect(()=>provider.authorizationUrl('state')).toThrow();
  }
  process.env.INSTAGRAM_OAUTH_REDIRECT_URI='https://creatorstool.in/api/instagram/oauth/callback';process.env.INSTAGRAM_APP_ID='   ';expect(getReadiness().ready).toBe(false);expect(()=>provider.authorizationUrl('state')).toThrow();
});
