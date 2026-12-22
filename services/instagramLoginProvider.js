const API_VERSION = "v27.0";
const GRAPH_ORIGIN = "https://graph.instagram.com";
const LOGIN_ORIGIN = "https://www.instagram.com";
const TOKEN_ORIGIN = "https://api.instagram.com";

const REQUIRED_PERMISSIONS = [
  "instagram_business_basic",
  "instagram_business_manage_messages",
  "instagram_business_manage_comments",
];

function config() {
  const { INSTAGRAM_APP_ID, INSTAGRAM_APP_SECRET, INSTAGRAM_OAUTH_REDIRECT_URI } = process.env;
  if (!INSTAGRAM_APP_ID || !INSTAGRAM_APP_SECRET || !INSTAGRAM_OAUTH_REDIRECT_URI) {
    const error = new Error("Instagram Login is not configured. Set the app ID, app secret, and callback URL.");
    error.code = "INSTAGRAM_OAUTH_NOT_CONFIGURED";
    throw error;
  }
  return { INSTAGRAM_APP_ID, INSTAGRAM_APP_SECRET, INSTAGRAM_OAUTH_REDIRECT_URI };
}

function authorizationUrl(state) {
  const { INSTAGRAM_APP_ID, INSTAGRAM_OAUTH_REDIRECT_URI } = config();
  const url = new URL(`${LOGIN_ORIGIN}/oauth/authorize`);
  url.searchParams.set("client_id", INSTAGRAM_APP_ID);
  url.searchParams.set("redirect_uri", INSTAGRAM_OAUTH_REDIRECT_URI);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", REQUIRED_PERMISSIONS.join(","));
  url.searchParams.set("state", state);
  return url.toString();
}

async function readJson(response, operation, unwrapSingle = false) {
  let payload;
  try { payload = await response.json(); } catch (_) { payload = {}; }
  if (!response.ok || payload.error) {
    const error = new Error(`Instagram ${operation} failed (${response.status}).`);
    error.status = response.status;
    error.code = payload?.error?.code || payload?.error_type || `INSTAGRAM_${operation.toUpperCase().replace(/[^A-Z]+/g, "_")}_FAILED`;
    error.providerMessage = payload?.error?.message || payload?.error_message;
    throw error;
  }
  // Instagram's code exchange currently returns a one-item `data` array while
  // the long-lived exchange and Graph calls return flat objects.
  if (unwrapSingle && Array.isArray(payload?.data)) {
    if (payload.data.length !== 1) throw new Error(`Instagram ${operation} returned an unexpected result count.`);
    return payload.data[0];
  }
  return payload;
}

async function exchangeAuthorizationCode(code) {
  const { INSTAGRAM_APP_ID, INSTAGRAM_APP_SECRET, INSTAGRAM_OAUTH_REDIRECT_URI } = config();
  const body = new FormData();
  body.set("client_id", INSTAGRAM_APP_ID);
  body.set("client_secret", INSTAGRAM_APP_SECRET);
  body.set("grant_type", "authorization_code");
  body.set("redirect_uri", INSTAGRAM_OAUTH_REDIRECT_URI);
  body.set("code", code.replace(/#_$/, ""));
  const response = await fetch(`${TOKEN_ORIGIN}/oauth/access_token`, {
    method: "POST",
    body,
    signal: AbortSignal.timeout(15000),
  });
  return readJson(response, "authorization code exchange", true);
}

async function exchangeLongLivedToken(shortToken) {
  const { INSTAGRAM_APP_SECRET } = config();
  const url = new URL(`${GRAPH_ORIGIN}/${API_VERSION}/access_token`);
  url.searchParams.set("grant_type", "ig_exchange_token");
  url.searchParams.set("client_secret", INSTAGRAM_APP_SECRET);
  url.searchParams.set("access_token", shortToken);
  const response = await fetch(url, { signal: AbortSignal.timeout(15000) });
  return readJson(response, "long-lived token exchange");
}

async function getAccountProfile(accessToken) {
  const url = new URL(`${GRAPH_ORIGIN}/${API_VERSION}/me`);
  url.searchParams.set("fields", "user_id,username,account_type,profile_picture_url");
  const response = await fetch(url, { headers: { Authorization: `Bearer ${accessToken}` }, signal: AbortSignal.timeout(15000) });
  return readJson(response, "account lookup", true);
}

async function getCommentDetails(commentId, accessToken) {
  const url = new URL(`${GRAPH_ORIGIN}/${API_VERSION}/${encodeURIComponent(commentId)}`);
  url.searchParams.set("fields", "timestamp,text,media,from");
  const response = await fetch(url, { headers: { Authorization: `Bearer ${accessToken}` }, signal: AbortSignal.timeout(15000) });
  return readJson(response, "comment lookup", true);
}

async function getMediaProductType(mediaId, accessToken) {
  const url = new URL(`${GRAPH_ORIGIN}/${API_VERSION}/${encodeURIComponent(mediaId)}`);
  url.searchParams.set("fields", "media_product_type");
  const response = await fetch(url, { headers: { Authorization: `Bearer ${accessToken}` }, signal: AbortSignal.timeout(15000) });
  return readJson(response, "media lookup", true);
}

async function getRecentMedia(accountId, accessToken) {
  const url = new URL(`${GRAPH_ORIGIN}/${API_VERSION}/${encodeURIComponent(accountId)}/media`);
  url.searchParams.set("fields", "id,caption,media_type,media_product_type,timestamp,permalink");
  url.searchParams.set("limit", "50");
  const response = await fetch(url, { headers: { Authorization: `Bearer ${accessToken}` }, signal: AbortSignal.timeout(15000) });
  const payload = await readJson(response, "media listing");
  return Array.isArray(payload.data) ? payload.data : [];
}

async function subscribeWebhooks(accountId, accessToken) {
  const url = new URL(`${GRAPH_ORIGIN}/${API_VERSION}/${encodeURIComponent(accountId)}/subscribed_apps`);
  url.searchParams.set("subscribed_fields", "messages,messaging_postbacks,comments");
  const response = await fetch(url, {
    method: "POST",
    headers: { Authorization: `Bearer ${accessToken}` },
    signal: AbortSignal.timeout(15000),
  });
  return readJson(response, "webhook subscription");
}

async function refreshLongLivedToken(accessToken) {
  const url = new URL(`${GRAPH_ORIGIN}/${API_VERSION}/refresh_access_token`);
  url.searchParams.set("grant_type", "ig_refresh_token");
  url.searchParams.set("access_token", accessToken);
  const response = await fetch(url, { signal: AbortSignal.timeout(15000) });
  return readJson(response, "token refresh");
}

async function sendMessage(accountId, recipientId, text, accessToken, timeoutMs = 15000) {
  if (Buffer.byteLength(String(text || ""), "utf8") > 1000) {
    const error = new Error("Instagram message text exceeds the provider's 1,000-byte limit.");
    error.code = "DM_MESSAGE_TOO_LONG";
    throw error;
  }
  const response = await fetch(`${GRAPH_ORIGIN}/${API_VERSION}/${encodeURIComponent(accountId)}/messages`, {
    method: "POST",
    headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
    body: JSON.stringify({ recipient: { id: recipientId }, message: { text } }),
    signal: AbortSignal.timeout(timeoutMs),
  });
  return readJson(response, "message delivery");
}

async function sendCommentPrivateReply(accountId, commentId, text, accessToken, timeoutMs = 15000) {
  if (Buffer.byteLength(String(text || ""), "utf8") > 1000) {
    const error = new Error("Instagram private reply exceeds the provider's 1,000-byte limit.");
    error.code = "DM_MESSAGE_TOO_LONG";
    throw error;
  }
  const response = await fetch(`${GRAPH_ORIGIN}/${API_VERSION}/${encodeURIComponent(accountId)}/messages`, {
    method: "POST",
    headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
    body: JSON.stringify({ recipient: { comment_id: commentId }, message: { text } }),
    signal: AbortSignal.timeout(timeoutMs),
  });
  return readJson(response, "comment private reply");
}

module.exports = {
  API_VERSION,
  GRAPH_ORIGIN,
  REQUIRED_PERMISSIONS,
  authorizationUrl,
  exchangeAuthorizationCode,
  exchangeLongLivedToken,
  getAccountProfile,
  getCommentDetails,
  getMediaProductType,
  getRecentMedia,
  subscribeWebhooks,
  refreshLongLivedToken,
  sendMessage,
  sendCommentPrivateReply,
};
