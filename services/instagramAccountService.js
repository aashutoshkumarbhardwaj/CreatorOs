const crypto = require("crypto");
const DmConnectedAccount = require("../model/dmConnectedAccount");
const DmOAuthState = require("../model/dmOAuthState");
const { encryptToken, decryptToken, assertEncryptionKey } = require("../utils/dmTokenCrypto");
const provider = require("./instagramLoginProvider");

const STATE_TTL_MS = 10 * 60 * 1000;

function hashState(state) {
  return crypto.createHash("sha256").update(state).digest("hex");
}

async function createOAuthState(ownerId) {
  assertEncryptionKey();
  const state = crypto.randomBytes(32).toString("base64url");
  await DmOAuthState.create({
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
  };
}

async function completeOAuth(ownerId, code) {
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
  const existing = await DmConnectedAccount.findOne({ provider: "instagram", providerUserId });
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
  const account = await DmConnectedAccount.findOneAndUpdate(
    { ownerId, provider: "instagram", providerUserId },
    {
      $set: {
        ownerId,
        provider: "instagram",
        providerUserId,
        appScopedUserId: String(shortLived.user_id || profile.id || providerUserId),
        username: profile.username,
        accountType,
        profilePictureUrl: profile.profile_picture_url || "",
        permissions,
        accessTokenCiphertext: encryptToken(accessToken),
        tokenIssuedAt: new Date(),
        tokenExpiresAt,
        status: "connected",
        webhook,
        healthCheckedAt: new Date(),
        healthErrorCode: "",
        disconnectedAt: null,
      },
    },
    { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true },
  );
  return publicAccount(account);
}

async function getDecryptedAccount(accountId, ownerId) {
  const account = await DmConnectedAccount.findOne({ _id: accountId, ownerId, provider: "instagram", status: "connected" })
    .select("+accessTokenCiphertext");
  if (!account) return null;
  return { account, accessToken: decryptToken(account.accessTokenCiphertext) };
}

async function refreshAccount(accountId, ownerId) {
  const current = await getDecryptedAccount(accountId, ownerId);
  if (!current) return null;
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
  await current.account.save();
  return publicAccount(current.account);
}

module.exports = {
  createOAuthState,
  consumeOAuthState,
  completeOAuth,
  publicAccount,
  getDecryptedAccount,
  refreshAccount,
  hashState,
};
