const legacy = require('./instagramLegacyProvider');
const API_VERSION = legacy.API_VERSION;
const GRAPH_ORIGIN = 'https://graph.facebook.com';
const graph = legacy.createProvider(GRAPH_ORIGIN, ['message_reactions', 'messaging_seen']);
const numericId = value => /^\d{1,40}$/.test(String(value || ''));
const fail = (message, code = 'INSTAGRAM_PROVIDER_INVALID_RESPONSE') => Object.assign(new Error(message), { code });

function config() {
  return require('./instagramReadiness').unifiedConfig();
}

function authorizationUrl(state) {
  const { id, configId, redirect } = config();
  const url = new URL('https://www.facebook.com/dialog/oauth');
  for (const [key, value] of Object.entries({ client_id: id, config_id: configId, redirect_uri: redirect,
    response_type: 'code', override_default_response_type: 'true', prompt: 'login', state })) url.searchParams.set(key, value);
  return url.href;
}

async function request(path, token, params = {}, options = {}) {
  const operation = ({ 'oauth/access_token': 'CODE_EXCHANGE', debug_token: 'TOKEN_INSPECTION',
    me: 'BUSINESS_DISCOVERY', 'me/assigned_instagram_accounts': 'ASSET_DISCOVERY' })[path] ||
    (numericId(path) ? 'PROFILE_READ' : 'META_REQUEST');
  const url = new URL(`${GRAPH_ORIGIN}/${API_VERSION}/${path}`);
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
  const response = await fetch(url, { ...options, headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...options.headers }, signal: AbortSignal.timeout(15000) });
  let result;
  try { result = await response.json(); } catch { throw fail('Meta returned an invalid response.', `INSTAGRAM_${operation}_INVALID_JSON`); }
  if (!response.ok || result?.error) {
    throw Object.assign(fail('Meta request failed. Reconnect or review the connection permissions.', result?.error?.code || 'META_REQUEST_FAILED'),
      { status: response.status, retryAfterMs: Math.min(3600000, Math.max(0, Number(response.headers?.get?.('retry-after') || 0) * 1000)) });
  }
  if (!result || typeof result !== 'object' || Array.isArray(result)) throw fail('Meta returned an invalid response.', `INSTAGRAM_${operation}_INVALID_BODY`);
  return result;
}

async function exchangeAuthorizationCode(code) {
  const { id, secret, redirect } = config();
  return request('oauth/access_token', null, { client_id: id, client_secret: secret, code, redirect_uri: redirect });
}

async function inspectToken(token) {
  const { id, secret } = config();
  const { data } = await request('debug_token', `${id}|${secret}`, { input_token: token });
  if (!data?.is_valid || String(data.app_id) !== id || !['SYSTEM_USER', 'BUSINESS_INTEGRATION_SYSTEM_USER'].includes(data.type)) {
    throw fail('Meta did not confirm a valid system-user token for this app.', 'INSTAGRAM_TOKEN_INVALID');
  }
  if (!Number.isSafeInteger(data.expires_at) || data.expires_at < 0) throw fail('Meta did not confirm token expiration.', 'INSTAGRAM_TOKEN_EXPIRY_UNVERIFIED');
  const expirations = [data.expires_at, data.data_access_expires_at].filter(value => Number.isSafeInteger(value) && value > 0);
  const expiresAt = expirations.length ? new Date(Math.min(...expirations) * 1000) : null;
  if (expiresAt && expiresAt <= new Date()) throw fail('Meta token expired. Reconnect.', 'INSTAGRAM_TOKEN_EXPIRED');
  return { ...data, expiresAt, scopes: Array.isArray(data.scopes) ? data.scopes.filter(x => typeof x === 'string') : [] };
}

async function discoverAccounts(token) {
  const identity = await request('me', token, { fields: 'id,client_business_id' });
  if (!numericId(identity.id)) throw fail('Meta did not return the system-user identity.', 'INSTAGRAM_SYSTEM_USER_ID_INVALID');
  if (identity.client_business_id == null || identity.client_business_id === '')
    throw fail('Meta did not return the selected business portfolio.', 'INSTAGRAM_CLIENT_BUSINESS_ID_MISSING');
  if (!numericId(identity.client_business_id)) throw fail('Meta returned an invalid business identity.', 'INSTAGRAM_CLIENT_BUSINESS_ID_INVALID');
  const accounts = [], seen = new Set();
  let after;
  for (let page = 0; page < 20; page++) {
    const result = await request('me/assigned_instagram_accounts', token, { fields: 'id,username', limit: '50', ...(after ? { after } : {}) });
    if (!Array.isArray(result.data)) throw fail('Meta returned an invalid Instagram asset list.', 'INSTAGRAM_ASSET_LIST_INVALID');
    for (const asset of result.data) {
      if (!numericId(asset.id) || typeof asset.username !== 'string' || !asset.username.trim()) throw fail('Meta returned an invalid Instagram asset.', 'INSTAGRAM_ASSET_IDENTITY_INVALID');
      if (!seen.has(asset.id)) { seen.add(asset.id); accounts.push(asset); }
    }
    if (!result.paging?.next) return { identity, accounts };
    const cursor = result.paging?.cursors?.after;
    if (typeof cursor !== 'string' || cursor.length > 2048 || cursor === after) throw fail('Meta returned an invalid asset cursor.', 'INSTAGRAM_ASSET_CURSOR_INVALID');
    after = cursor; // Rebuild the trusted endpoint; never follow a provider-supplied URL.
  }
  throw fail('Too many Instagram assets. Ask support to review this connection.', 'INSTAGRAM_ASSET_LIMIT_EXCEEDED');
}

async function getAccountProfile(token, accountId) {
  if (!numericId(accountId)) throw fail('An explicit Instagram professional account ID is required.', 'INSTAGRAM_ASSET_IDENTITY_REQUIRED');
  return request(accountId, token, { fields: 'id,username,profile_picture_url' });
}

const unsupportedRefresh = () => { throw fail('System-user tokens require reconnection or the Business Integration token management API, not Instagram token refresh.', 'INSTAGRAM_TOKEN_OPERATION_UNSUPPORTED'); };
module.exports = { ...graph, exchangeLongLivedToken: unsupportedRefresh, refreshLongLivedToken: unsupportedRefresh, config, authorizationUrl, exchangeAuthorizationCode, inspectToken, discoverAccounts, getAccountProfile, request };
