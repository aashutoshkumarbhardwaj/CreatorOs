const legacy = require('./instagramLegacyProvider');
const API_VERSION = legacy.API_VERSION;
const GRAPH_ORIGIN = 'https://graph.facebook.com';
const graph = legacy.createProvider(GRAPH_ORIGIN, ['message_reactions', 'messaging_seen']);
const numericId = value => /^\d{1,40}$/.test(String(value ?? '').trim());
const fail = (message, code = 'INSTAGRAM_PROVIDER_INVALID_RESPONSE') => Object.assign(new Error(message), { code });
const redactProviderMessage = message => typeof message === 'string'
  ? message.replace(/(EAA[A-Za-z0-9_-]{10,}|IG[A-Za-z0-9_-]{10,}|access_token=[^&\s]+|client_secret=[^&\s]+)/gi, '[REDACTED]').slice(0, 240)
  : undefined;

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
      {
        operation,
        status: response.status,
        errorSubcode: result?.error?.error_subcode,
        errorType: result?.error?.type,
        fbtraceId: result?.error?.fbtrace_id,
        providerMessage: redactProviderMessage(result?.error?.message),
        retryAfterMs: Math.min(3600000, Math.max(0, Number(response.headers?.get?.('retry-after') || 0) * 1000)),
      });
  }
  if (!result || typeof result !== 'object' || Array.isArray(result)) throw fail('Meta returned an invalid response.', `INSTAGRAM_${operation}_INVALID_BODY`);
  return result;
}

async function exchangeAuthorizationCode(code) {
  const { id, secret, redirect } = config();
  const cleanCode = String(code || '').trim().replace(/#_$/, '');
  return request('oauth/access_token', null, { client_id: id, client_secret: secret, code: cleanCode, redirect_uri: redirect });
}

async function inspectToken(token) {
  const { id, secret } = config();
  const { data } = await request('debug_token', `${id}|${secret}`, { input_token: token });
  const appIdMatch = String(data?.app_id ?? '').trim() === id;
  if (!data?.is_valid || !appIdMatch || !['SYSTEM_USER', 'BUSINESS_INTEGRATION_SYSTEM_USER'].includes(data.type)) {
    throw Object.assign(
      fail('Meta did not confirm a valid system-user token for this app.', 'INSTAGRAM_TOKEN_INVALID'),
      {
        operation: 'TOKEN_INSPECTION',
        details: {
          isValid: Boolean(data?.is_valid),
          appIdMatch,
          tokenType: typeof data?.type === 'string' ? data.type : undefined,
          hasDebugUserId: Boolean(data?.user_id !== undefined && data?.user_id !== null && String(data.user_id).trim() !== ''),
        },
      },
    );
  }
  if (!Number.isSafeInteger(data.expires_at) || data.expires_at < 0) throw fail('Meta did not confirm token expiration.', 'INSTAGRAM_TOKEN_EXPIRY_UNVERIFIED');
  const expirations = [data.expires_at, data.data_access_expires_at].filter(value => Number.isSafeInteger(value) && value > 0);
  const expiresAt = expirations.length ? new Date(Math.min(...expirations) * 1000) : null;
  if (expiresAt && expiresAt <= new Date()) throw fail('Meta token expired. Reconnect.', 'INSTAGRAM_TOKEN_EXPIRED');
  return { ...data, expiresAt, scopes: Array.isArray(data.scopes) ? data.scopes.filter(x => typeof x === 'string') : [] };
}

function identityDiagnostics(identity, inspection) {
  const rawId = identity?.id;
  const hasDebugUserId = Boolean(inspection?.user_id !== undefined && inspection?.user_id !== null && String(inspection.user_id).trim() !== '');
  return {
    operation: 'BUSINESS_DISCOVERY',
    returnedKeys: identity && typeof identity === 'object' ? Object.keys(identity).slice(0, 12) : [],
    hasId: rawId !== undefined && rawId !== null && String(rawId).trim() !== '',
    hasClientBusinessId: identity?.client_business_id !== undefined && identity?.client_business_id !== null && String(identity.client_business_id).trim() !== '',
    idType: typeof rawId,
    idLength: rawId == null ? 0 : String(rawId).length,
    hasDebugUserId,
    tokenType: typeof inspection?.type === 'string' ? inspection.type : undefined,
  };
}

function resolveIdentity(identity, inspection = null) {
  const rawId = identity?.id == null ? '' : String(identity.id).trim();
  const debugUserId = inspection?.user_id == null ? '' : String(inspection.user_id).trim();
  let resolvedId = '';
  let idSource = 'me';

  if (numericId(rawId)) {
    resolvedId = rawId;
  } else if (!rawId && numericId(debugUserId)) {
    // Meta's Unified Login /me?fields=client_business_id can omit `id` on BISU tokens;
    // fall back to the verified app-authenticated debug_token user_id when available.
    resolvedId = debugUserId;
    idSource = 'debug_token';
  } else {
    throw Object.assign(
      fail('Meta did not return the system-user identity.', 'INSTAGRAM_SYSTEM_USER_ID_INVALID'),
      { operation: 'BUSINESS_DISCOVERY', details: identityDiagnostics(identity, inspection) },
    );
  }

  const rawBusinessId = identity?.client_business_id == null ? '' : String(identity.client_business_id).trim();
  if (!rawBusinessId) {
    throw Object.assign(
      fail('Meta did not return the selected business portfolio.', 'INSTAGRAM_CLIENT_BUSINESS_ID_MISSING'),
      { operation: 'BUSINESS_DISCOVERY', details: identityDiagnostics(identity, inspection) },
    );
  }
  if (!numericId(rawBusinessId)) {
    throw Object.assign(
      fail('Meta returned an invalid business identity.', 'INSTAGRAM_CLIENT_BUSINESS_ID_INVALID'),
      { operation: 'BUSINESS_DISCOVERY', details: identityDiagnostics(identity, inspection) },
    );
  }

  return { ...identity, id: resolvedId, client_business_id: rawBusinessId, idSource };
}

async function discoverAccounts(token, options = {}) {
  const rawIdentity = await request('me', token, { fields: 'id,client_business_id' });
  const identity = options?.deferUserId
    ? {
        ...rawIdentity,
        id: rawIdentity?.id == null ? '' : String(rawIdentity.id).trim(),
        client_business_id: rawIdentity?.client_business_id == null ? '' : String(rawIdentity.client_business_id).trim(),
      }
    : resolveIdentity(rawIdentity, options?.fallbackUserId ? { user_id: options.fallbackUserId } : null);
  const accounts = [], seen = new Set();
  let after;
  for (let page = 0; page < 20; page++) {
    const result = await request('me/assigned_instagram_accounts', token, { fields: 'id,username', limit: '50', ...(after ? { after } : {}) });
    if (!Array.isArray(result.data)) throw fail('Meta returned an invalid Instagram asset list.', 'INSTAGRAM_ASSET_LIST_INVALID');
    for (const asset of result.data) {
      const assetId = asset?.id == null ? '' : String(asset.id).trim();
      const username = typeof asset?.username === 'string' ? asset.username.trim() : '';
      if (!numericId(assetId) || !username) {
        throw Object.assign(
          fail('Meta returned an invalid Instagram asset.', 'INSTAGRAM_ASSET_IDENTITY_INVALID'),
          {
            operation: 'ASSET_DISCOVERY',
            details: {
              returnedKeys: asset && typeof asset === 'object' ? Object.keys(asset).slice(0, 12) : [],
              hasId: Boolean(assetId),
            },
          },
        );
      }
      if (!seen.has(assetId)) { seen.add(assetId); accounts.push({ ...asset, id: assetId, username }); }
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
module.exports = { ...graph, exchangeLongLivedToken: unsupportedRefresh, refreshLongLivedToken: unsupportedRefresh, config, authorizationUrl, exchangeAuthorizationCode, inspectToken, resolveIdentity, discoverAccounts, getAccountProfile, request };
