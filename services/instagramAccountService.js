const crypto = require("crypto");
const DmConnectedAccount = require("../model/dmConnectedAccount");
const DmOAuthState = require("../model/dmOAuthState");
const { encryptToken, decryptToken, assertEncryptionKey } = require("../utils/dmTokenCrypto");
const provider = require("./instagramLoginProvider");

const STATE_TTL_MS = 10 * 60 * 1000;

function hashState(state) {
  return crypto.createHash("sha256").update(state).digest("hex");
}

async function storeAuthorization(ownerId, providerUserId, previous, update) {
  await DmConnectedAccount.init();
  let account;
  try {
    account = previous
      ? await DmConnectedAccount.findOneAndUpdate({ _id: previous._id, ownerId, providerUserId,
        updatedAt: previous.updatedAt, deletionRequestId: { $exists: false },
      }, update, { new: true, runValidators: true })
      : await DmConnectedAccount.create(update.$set);
  } catch (error) {
    if (error.code !== 11000) throw error;
  }
  if (!account) throw Object.assign(new Error('Instagram connection changed. Reconnect after the current operation completes.'), { code: 'INSTAGRAM_CONNECTION_CHANGED' });
  return account;
}

async function createOAuthState(ownerId, metadata = {}) {
  assertEncryptionKey();
  const state = crypto.randomBytes(32).toString("base64url");
  await DmOAuthState.create({
    ...metadata,
    stateHash: hashState(state),
    ownerId,
    expiresAt: new Date(Date.now() + STATE_TTL_MS),
  });
  return state;
}

async function consumeOAuthState(state) {
  if (typeof state !== "string" || state.length < 32 || state.length > 128) return null;
  return DmOAuthState.findOneAndDelete({
    stateHash: hashState(state),
    expiresAt: { $gt: new Date() },
  });
}

function publicAccount(account) {
  return {
    id: account._id,
    provider: account.provider,
    providerUserId: account.providerUserId,
    username: account.username,
    accountType: account.accountType,
    profilePictureUrl: account.profilePictureUrl,
    permissions: account.permissions || [],
    status: account.status,
    tokenExpiresAt: account.tokenExpiresAt,
    webhook: account.webhook,
    healthCheckedAt: account.healthCheckedAt,
    healthErrorCode: account.healthErrorCode,
    loginMode: account.loginMode || "legacy",
    tokenType: account.tokenType || "instagram_user",
    tokenValid: provider.isTokenCurrent(account),
    migrationPending: Boolean(account.pendingAuthorization?.stagedAt),
  };
}

async function completeOAuth(ownerId, code, mode = provider.loginMode()) {
  if (mode === "unified") return completeUnifiedOAuth(ownerId, code);
  const shortLived = await provider.exchangeAuthorizationCode(code);
  if (!shortLived.access_token) throw new Error("Instagram did not return an access token.");
  const longLived = await provider.exchangeLongLivedToken(shortLived.access_token);
  const accessToken = longLived.access_token || shortLived.access_token;
  const profile = await provider.getAccountProfile(accessToken);
  const providerUserId = String(profile.user_id || profile.id || shortLived.user_id || "");
  const accountType = ({ BUSINESS: "Business", MEDIA_CREATOR: "Media_Creator", CREATOR: "Media_Creator" })[String(profile.account_type).toUpperCase()];
  if (!providerUserId || !profile.username) throw new Error("Instagram returned incomplete account identity.");
  if (!["Business", "Media_Creator"].includes(accountType)) {
    const error = new Error("Instagram automation requires an eligible Business or Creator professional account.");
    error.code = "INSTAGRAM_ACCOUNT_NOT_ELIGIBLE";
    throw error;
  }

  const tokenExpiresAt = new Date(Date.now() + Number(longLived.expires_in || 5184000) * 1000);
  const existing = await DmConnectedAccount.findOne({ provider: "instagram", providerUserId }).select('+deletionRequestId');
  if (existing?.deletionRequestId) throw Object.assign(new Error('Instagram data deletion is processing. Reconnect after it completes.'), { code: 'INSTAGRAM_DELETION_IN_PROGRESS' });
  if (existing && String(existing.ownerId) !== String(ownerId)) {
    const error = new Error("This Instagram account is already connected to another CreatorOS user.");
    error.code = "INSTAGRAM_ACCOUNT_ALREADY_CONNECTED";
    throw error;
  }

  let webhook = { subscribed: false, subscribedFields: [], lastAttemptAt: new Date(), errorCode: "" };
  try {
    const subscription = await provider.subscribeWebhooks(providerUserId, accessToken);
    if (subscription.success !== true) throw new Error("Subscription not confirmed");
    webhook = { subscribed: true, subscribedFields: provider.webhookFields(), lastAttemptAt: new Date(), errorCode: "" };
  } catch (error) {
    webhook.errorCode = String(error.code || "WEBHOOK_SUBSCRIPTION_FAILED").slice(0, 100);
  }

  const permissions = Array.isArray(shortLived.permissions)
    ? shortLived.permissions.map(String)
    : typeof shortLived.permissions === "string"
      ? shortLived.permissions.split(",").map((permission) => permission.trim()).filter(Boolean)
      : [];
  const account = await storeAuthorization(ownerId, providerUserId, existing,
    {
      $set: {
        ownerId,
        provider: "instagram",
        providerUserId,
        appScopedUserId: String(profile.id || shortLived.user_id || providerUserId),
        username: profile.username,
        accountType,
        profilePictureUrl: profile.profile_picture_url || "",
        permissions,
        loginMode: "legacy", tokenType: "instagram_user", tokenExpiryKnown: true, clientBusinessId: "", loginConfigId: "",
        accessTokenCiphertext: encryptToken(accessToken),
        tokenIssuedAt: new Date(),
        tokenExpiresAt,
        status: "connected",
        webhook,
        healthCheckedAt: new Date(),
        healthErrorCode: "",
        disconnectedAt: null,
      },
      $unset: { pendingAuthorization: 1 },
    },
  );
  return publicAccount(account);
}

async function getDecryptedAccount(accountId, ownerId) {
  const account = await DmConnectedAccount.findOne({ _id: accountId, ownerId, provider: "instagram", status: "connected", deletionRequestId: { $exists: false } })
    .select("+accessTokenCiphertext");
  if (!account) return null;
  return { account, accessToken: decryptToken(account.accessTokenCiphertext) };
}

async function completeUnifiedOAuth(ownerId, code) {
  const adapter = provider.unified;
  const token = await adapter.exchangeAuthorizationCode(code);
  if (typeof token.access_token !== 'string' || !token.access_token) throw new Error('Meta did not return an access token.');
  const [inspection, discovery] = await Promise.all([
    adapter.inspectToken(token.access_token), adapter.discoverAccounts(token.access_token, { deferUserId: true }),
  ]);
  const identity = adapter.resolveIdentity ? adapter.resolveIdentity(discovery.identity, inspection) : discovery.identity;
  if (!discovery.accounts.length) throw Object.assign(new Error('No professional Instagram assets were shared.'), { code: 'INSTAGRAM_ACCOUNT_NOT_ELIGIBLE' });
  const existing = await DmConnectedAccount.find({ provider: 'instagram', providerUserId: { $in: discovery.accounts.map(a => a.id) } }).select('+deletionRequestId');
  if (existing.some(a => a.deletionRequestId)) throw Object.assign(new Error('Instagram data deletion is processing. Reconnect after it completes.'), { code: 'INSTAGRAM_DELETION_IN_PROGRESS' });
  if (existing.some(a => String(a.ownerId) !== String(ownerId))) {
    throw Object.assign(new Error('An Instagram account is connected to another CreatorOS user.'), { code: 'INSTAGRAM_ACCOUNT_ALREADY_CONNECTED' });
  }
  const assetPermissions = asset => inspection.scopes.filter(scope => {
    const granular = inspection.granular_scopes?.find(item => item.scope === scope);
    return !Array.isArray(granular?.target_ids) || granular.target_ids.map(String).includes(String(asset.id));
  });
  for (const previous of existing.filter(a => a.loginMode !== 'unified')) {
    const asset = discovery.accounts.find(a => a.id === previous.providerUserId);
    const next = assetPermissions(asset);
    if (['basic', 'manage_messages', 'manage_comments'].some(suffix => provider.hasPermission(previous, suffix) && !next.includes('instagram_' + suffix)))
      throw Object.assign(new Error('New authorization is missing previously used permissions; legacy authorization was preserved.'), { code: 'INSTAGRAM_MIGRATION_NOT_READY' });
  }
  const results = [];
  for (const asset of discovery.accounts) {
    const permissions = inspection.scopes.filter(scope => {
      const granular = inspection.granular_scopes?.find(item => item.scope === scope);
      return !Array.isArray(granular?.target_ids) || granular.target_ids.map(String).includes(String(asset.id));
    });
    if (!permissions.includes('instagram_basic')) continue;
    const fields = adapter.webhookFields().filter(field =>
      permissions.includes(['comments', 'live_comments'].includes(field) ? 'instagram_manage_comments' : 'instagram_manage_messages'));
    const webhook = { subscribed: false, subscribedFields: [], lastAttemptAt: new Date(), errorCode: '' };
    const coreFields = fields.filter(field => !['message_reactions', 'messaging_seen'].includes(field));
    try {
      if (!fields.length) throw Object.assign(new Error('No webhook permissions granted.'), { code: 'MISSING_PERMISSIONS' });
      let response;
      let activeFields = fields;
      try {
        response = await adapter.subscribeWebhooks(asset.id, token.access_token, fields);
      } catch (primaryError) {
        if (fields.length > coreFields.length && coreFields.length > 0) {
          console.warn('[Instagram OAuth] Retrying webhook subscription with core fields:', {
            code: primaryError.code || 'WEBHOOK_SUBSCRIPTION_FAILED',
            status: primaryError.status,
            subcode: primaryError.errorSubcode,
            providerMessage: primaryError.providerMessage,
          });
          activeFields = coreFields;
          response = await adapter.subscribeWebhooks(asset.id, token.access_token, coreFields);
        } else {
          throw primaryError;
        }
      }
      if (response.success !== true) throw new Error('Meta did not confirm subscription.');
      webhook.subscribed = true; webhook.subscribedFields = activeFields;
    } catch (error) {
      webhook.errorCode = String(error.code || 'WEBHOOK_SUBSCRIPTION_FAILED').slice(0, 100);
      console.warn('[Instagram OAuth] Webhook subscription failed:', {
        code: webhook.errorCode,
        status: error.status,
        subcode: error.errorSubcode,
        type: error.errorType,
        fbtraceId: error.fbtraceId,
        providerMessage: error.providerMessage,
      });
    }
    const previous = existing.find(a => a.providerUserId === asset.id);
    // Keep the previous working authorization until the replacement is usable.
    if (previous && previous.loginMode !== 'unified' && !webhook.subscribed) {
      throw Object.assign(new Error('New webhook subscription failed; existing authorization was preserved.'), { code: 'INSTAGRAM_MIGRATION_NOT_READY' });
    }
    const profile = await adapter.getAccountProfile(token.access_token, asset.id);
    if (String(profile.id) !== String(asset.id)) throw new Error('Meta returned the wrong account identity.');
    if (previous && previous.loginMode !== 'unified') {
      const staged = await DmConnectedAccount.findOneAndUpdate({ _id: previous._id, ownerId, updatedAt: previous.updatedAt, deletionRequestId: { $exists: false } }, { $set: {
        pendingAuthorization: { nonce: crypto.randomBytes(24).toString('hex'), ciphertext: encryptToken(token.access_token), permissions,
          clientBusinessId: identity.client_business_id, loginConfigId: adapter.config().configId,
          appScopedUserId: identity.id, expiresAt: inspection.expiresAt, stagedAt: new Date(), baseAccountVersion: previous.updatedAt,
          webhookFields: webhook.subscribedFields, username: asset.username, profilePictureUrl: profile.profile_picture_url || '' },
      } }, { new: true, timestamps: false });
      if (!staged) throw Object.assign(new Error('Instagram connection changed. Reconnect after the current operation completes.'), { code: 'INSTAGRAM_CONNECTION_CHANGED' });
      results.push(publicAccount(staged));
      continue;
    }
    const account = await storeAuthorization(ownerId, asset.id, previous, { $set: {
      ownerId, provider: 'instagram', providerUserId: asset.id, appScopedUserId: identity.id,
      username: asset.username, profilePictureUrl: profile.profile_picture_url || '', accountType: previous?.accountType || 'Professional',
      permissions, loginMode: 'unified', tokenType: 'business_integration_system_user', tokenExpiryKnown: true,
      clientBusinessId: identity.client_business_id, loginConfigId: adapter.config().configId,
      accessTokenCiphertext: encryptToken(token.access_token), tokenIssuedAt: new Date(), tokenExpiresAt: inspection.expiresAt,
      status: 'connected', webhook, healthCheckedAt: new Date(), healthErrorCode: '', disconnectedAt: null,
    }, $unset: { pendingAuthorization: 1 } });
    results.push(publicAccount(account));
  }
  if (!results.length) throw Object.assign(new Error('Instagram basic permission was not granted for any shared account.'), { code: 'INSTAGRAM_ACCOUNT_NOT_ELIGIBLE' });
  return results;
}

async function promotePendingAuthorization(account, event) {
  if (event.signatureVerified !== true || !Number.isFinite(event.receivedAt)) return account;
  const current = await DmConnectedAccount.findOne({ _id: account._id, ownerId: account.ownerId }).select('+accessTokenCiphertext +pendingAuthorization.ciphertext');
  const pending = current?.pendingAuthorization;
  if (!pending?.ciphertext || !pending.stagedAt || event.receivedAt < +pending.stagedAt ||
      String(pending.loginConfigId || '').trim() !== String(process.env.INSTAGRAM_LOGIN_CONFIG_ID || '').trim() ||
      (pending.expiresAt && pending.expiresAt <= new Date())) return account;
  return await DmConnectedAccount.findOneAndUpdate({ _id: current._id, ownerId: current.ownerId,
    status: 'connected', loginMode: 'legacy', deletionRequestId: { $exists: false }, updatedAt: pending.baseAccountVersion, 'pendingAuthorization.nonce': pending.nonce, 'pendingAuthorization.stagedAt': pending.stagedAt }, { $set: {
      loginMode: 'unified', tokenType: 'business_integration_system_user', tokenExpiryKnown: true,
      tokenExpiresAt: pending.expiresAt || null, tokenIssuedAt: new Date(), accessTokenCiphertext: pending.ciphertext,
      permissions: pending.permissions, appScopedUserId: pending.appScopedUserId, clientBusinessId: pending.clientBusinessId,
      loginConfigId: pending.loginConfigId, username: pending.username, profilePictureUrl: pending.profilePictureUrl,
      webhook: { subscribed: true, subscribedFields: pending.webhookFields, lastAttemptAt: new Date(), errorCode: '' },
      healthCheckedAt: new Date(), healthErrorCode: '',
    }, $unset: { pendingAuthorization: 1 } }, { new: true }).select('+accessTokenCiphertext') || account;
}

async function checkAccountHealth(current) {
  const { account, accessToken } = current;
  try {
    const [inspection, discovery] = await Promise.all([
      provider.unified.inspectToken(accessToken), provider.unified.discoverAccounts(accessToken, { deferUserId: true }),
    ]);
    const identity = provider.unified.resolveIdentity ? provider.unified.resolveIdentity(discovery.identity, inspection) : discovery.identity;
    if (!discovery.accounts.some(a => a.id === account.providerUserId) || identity.client_business_id !== account.clientBusinessId) {
      throw Object.assign(new Error('Instagram asset access was revoked.'), { code: 'INSTAGRAM_TOKEN_INVALID' });
    }
    account.tokenExpiresAt = inspection.expiresAt;
    account.tokenExpiryKnown = true;
    account.permissions = inspection.scopes.filter(scope => {
      const grant = inspection.granular_scopes?.find(item => item.scope === scope);
      return !Array.isArray(grant?.target_ids) || grant.target_ids.map(String).includes(account.providerUserId);
    });
    account.healthCheckedAt = new Date(); account.healthErrorCode = '';
    const saved = await DmConnectedAccount.findOneAndUpdate({ _id: account._id, ownerId: account.ownerId, status: 'connected', updatedAt: account.updatedAt, deletionRequestId: { $exists: false } }, { $set: { tokenExpiresAt: account.tokenExpiresAt, tokenExpiryKnown: true, permissions: account.permissions, healthCheckedAt: account.healthCheckedAt, healthErrorCode: '' } }, { new: true });
    if (!saved) throw Object.assign(new Error('Instagram connection changed. Check again.'), { code: 'INSTAGRAM_CONNECTION_CHANGED' });
    return publicAccount(saved);
  } catch (error) {
    if (['INSTAGRAM_TOKEN_INVALID', 'INSTAGRAM_TOKEN_EXPIRED', 190, 102].includes(error.code)) {
      await DmConnectedAccount.updateOne({ _id: account._id, ownerId: account.ownerId }, { $set: { status: 'reconnect_required', healthErrorCode: String(error.code) } });
    }
    throw error;
  }
}

async function checkLegacyIdentity(accountId, ownerId) {
  const current = await getDecryptedAccount(accountId, ownerId);
  if (!current) return null;
  if (current.account.loginMode === 'unified') return checkAccountHealth(current);
  const profile = await provider.getAccountProfile(current.accessToken);
  if (String(profile.user_id || profile.id) !== current.account.providerUserId || typeof profile.id !== 'string')
    throw Object.assign(new Error('Instagram account identity did not match the saved connection.'), { code: 'INSTAGRAM_ACCOUNT_NOT_ELIGIBLE' });
  current.account.appScopedUserId = profile.id;
  current.account.healthCheckedAt = new Date(); current.account.healthErrorCode = '';
  const saved = await DmConnectedAccount.findOneAndUpdate({ _id: current.account._id, ownerId, status: 'connected', updatedAt: current.account.updatedAt, deletionRequestId: { $exists: false } }, { $set: { appScopedUserId: profile.id, healthCheckedAt: new Date(), healthErrorCode: '' } }, { new: true });
  if (!saved) throw Object.assign(new Error('Instagram connection changed. Check again.'), { code: 'INSTAGRAM_CONNECTION_CHANGED' });
  return publicAccount(saved);
}

async function refreshAccount(accountId, ownerId) {
  const current = await getDecryptedAccount(accountId, ownerId);
  if (!current) return null;
  if (current.account.loginMode === "unified") return checkAccountHealth(current);
  if (Date.now() - current.account.tokenIssuedAt.getTime() < 24 * 60 * 60 * 1000) {
    const error = new Error("Instagram allows long-lived token refresh only after the token is at least 24 hours old.");
    error.code = "INSTAGRAM_TOKEN_REFRESH_TOO_EARLY";
    throw error;
  }
  if (current.account.tokenExpiresAt <= new Date()) {
    await DmConnectedAccount.updateOne({ _id: accountId, ownerId }, { $set: { status: "reconnect_required", healthErrorCode: "TOKEN_EXPIRED" } });
    const error = new Error("Instagram token expired. Reconnect this account.");
    error.code = "INSTAGRAM_TOKEN_EXPIRED";
    throw error;
  }
  const refreshed = await provider.refreshLongLivedToken(current.accessToken);
  current.account.accessTokenCiphertext = encryptToken(refreshed.access_token);
  current.account.tokenIssuedAt = new Date();
  current.account.tokenExpiresAt = new Date(Date.now() + Number(refreshed.expires_in || 5184000) * 1000);
  current.account.healthCheckedAt = new Date();
  current.account.healthErrorCode = "";
  const saved = await DmConnectedAccount.findOneAndUpdate({ _id: current.account._id, ownerId, status: 'connected', updatedAt: current.account.updatedAt, deletionRequestId: { $exists: false } }, { $set: { accessTokenCiphertext: current.account.accessTokenCiphertext, tokenIssuedAt: current.account.tokenIssuedAt, tokenExpiresAt: current.account.tokenExpiresAt, healthCheckedAt: current.account.healthCheckedAt, healthErrorCode: '' } }, { new: true });
  if (!saved) throw Object.assign(new Error('Instagram connection changed. Reconnect after the current operation completes.'), { code: 'INSTAGRAM_CONNECTION_CHANGED' });
  return publicAccount(saved);
}

module.exports = {
  createOAuthState,
  consumeOAuthState,
  completeOAuth,
  publicAccount,
  getDecryptedAccount,
  refreshAccount,
  async recordProviderFailure(account, error) {
    if ([190, 102, 200].includes(Number(error.code))) await DmConnectedAccount.updateOne({ _id: account._id, ownerId: account.ownerId }, { $set: { status: "reconnect_required", healthErrorCode: String(error.code), healthCheckedAt: new Date() } });
  },
  hashState,
  completeUnifiedOAuth,
  promotePendingAuthorization,
  checkAccountHealth,
  checkLegacyIdentity,
};
