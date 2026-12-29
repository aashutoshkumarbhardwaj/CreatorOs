const { mcpAuthRouter } = require('@modelcontextprotocol/sdk/server/auth/router.js');
const { InvalidGrantError, InvalidScopeError, InvalidClientMetadataError, InvalidRequestError } = require('@modelcontextprotocol/sdk/server/auth/errors.js');
const { Grant, Client, Request } = require('../../model/mcp');
const { origin, live, loopback, owner, record, revoke, hash, random, after } = require('./access');
const { permissions } = require('./catalog');
const invalid = () => new InvalidGrantError('Grant expired or invalid. Reconnect in CreatorOS.');
const validRedirect = raw => {
  if (typeof raw !== 'string' || !URL.canParse(raw)) return false;
  const u = new URL(raw);
  return u.protocol === 'http:' && loopback(u.hostname) && u.port && !u.username && !u.password && !u.hash && !u.search && raw.length < 512;
};
const clientsStore = {
  async registerClient(info) {
    if (info.token_endpoint_auth_method !== 'none' || !info.redirect_uris.length ||
        info.redirect_uris.length > 5 || !info.redirect_uris.every(validRedirect)) {
      throw new InvalidClientMetadataError('Use a public client with a loopback redirect.');
    }
    const name = (info.client_name || 'Local MCP client').replace(/[^a-z0-9 _.()-]/gi,'').slice(0,70);
    await Client.create({ clientId:info.client_id, name, redirects:info.redirect_uris, expiresAt:after(180*86400) });
    return { ...info, client_name:name };
  },
  async getClient(clientId) {
    const c = await Client.findOne({ clientId, expiresAt:{ $gt:new Date() } });
    return c && { client_id:c.clientId, redirect_uris:c.redirects, client_name:c.name, token_endpoint_auth_method:'none' };
  }
};

function codeFilter(client, code) {
  return { ...live(), code:hash(code), clientId:client.client_id, codeUntil:{ $gt:new Date() } };
}
async function rotate(filter, oldRefresh) {
  const before = await Grant.findOne(filter);
  if (!before || !await owner(before.owner, before.createdAt)) throw invalid();
  const access = random();
  const refresh = before.scopes.includes('offline_access') ? random() : undefined;
  // An operator can shorten token lifetime. Never outlive the underlying grant.
  const requested = Number(process.env.MCP_ACCESS_TTL_SECONDS);
  const ttl = Number.isInteger(requested) && requested>=30 && requested<=900 ? requested : 900;
  const seconds = Math.min(ttl, Math.floor((before.expiresAt.getTime()-Date.now())/1000));
  if (seconds<1) throw invalid();
  const updates = { $set:{ access:hash(access), accessUntil:after(seconds) }, $unset:{ code:1, challenge:1, codeUntil:1 } };
  if (refresh) updates.$set.refresh = hash(refresh);
  if (oldRefresh) updates.$push = { used:oldRefresh };
  const g = await Grant.findOneAndUpdate(filter, updates, { new:true });
  if (!g) throw invalid();
  await record(g, 'connection', oldRefresh ? 'refreshed' : 'connected');
  return { access_token:access, token_type:'Bearer', expires_in:seconds, refresh_token:refresh, scope:g.scopes.join(' ') };
}

const provider = {
  clientsStore,
  async authorize(client, params, res) {
    const endpoint = origin() + '/mcp';
    if ((params.resource && params.resource.href !== endpoint) || !/^[\w-]{43}$/.test(params.codeChallenge) ||
        !params.state || params.state.length > 1024) throw new InvalidRequestError('Invalid resource, state or PKCE challenge.');
    const scopes = params.scopes?.length ? [...new Set(params.scopes)] : ['links:read'];
    if (scopes.some(k => !Object.hasOwn(permissions,k))) throw new InvalidScopeError('Unknown CreatorOS permission.');
    const browser = random();
    await Request.create({ browser:hash(browser), clientId:client.client_id, name:client.client_name,
      redirect:params.redirectUri, challenge:params.codeChallenge, state:params.state, scopes,
      resource:endpoint, expiresAt:after(600) });
    res.cookie('mcpFlow', browser, { httpOnly:true, secure:origin().startsWith('https:'), sameSite:'lax', maxAge:600000, path:'/' });
    res.redirect(303, '/integrations/consent');
  },
  async challengeForAuthorizationCode(client, code) {
    const g = await Grant.findOne(codeFilter(client,code));
    if (!g) throw invalid();
    return g.challenge;
  },
  async exchangeAuthorizationCode(client, code, verifier, redirect, resource) {
    if (!redirect || (resource && resource.href !== live().resource)) throw invalid();
    return rotate({ ...codeFilter(client,code), redirect });
  },
  async exchangeRefreshToken(client, token, scopes, resource) {
    if (resource && resource.href !== live().resource) throw invalid();
    const digest = hash(token);
    const filter = { ...live(), clientId:client.client_id, refresh:digest };
    const grant = await Grant.findOne(filter);
    if (!grant) {
      const replay = await Grant.findOne({ ...live(), clientId:client.client_id, used:digest });
      if (replay) await revoke(replay);
      throw invalid();
    }
    if (scopes && (scopes.length !== grant.scopes.length || grant.scopes.some(k => !scopes.includes(k)))) throw new InvalidScopeError('Reconnect to change permissions.');
    return rotate(filter, digest);
  },
  async revokeToken(client, { token }) {
    const key = hash(token);
    const grant = await Grant.findOne({ ...live(), clientId:client.client_id, $or:[{ access:key },{ refresh:key }] });
    if (grant) await revoke(grant);
  }
};

module.exports = () => mcpAuthRouter({
  provider, issuerUrl:new URL(origin()), resourceServerUrl:new URL('/mcp',origin()),
  resourceName:'CreatorOS', scopesSupported:Object.keys(permissions)
});
