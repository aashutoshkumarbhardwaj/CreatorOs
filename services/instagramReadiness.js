const { assertEncryptionKey } = require('../utils/dmTokenCrypto');

const requirements = {
  INSTAGRAM_APP_ID: 'Numeric Meta App ID.',
  INSTAGRAM_APP_SECRET: 'The Meta app secret, stored as a server-side secret.',
  INSTAGRAM_LOGIN_CONFIG_ID: 'Numeric Facebook Login for Business Configuration ID.',
  INSTAGRAM_OAUTH_REDIRECT_URI: 'Exact HTTPS callback on the configured public SITE_URL (creatorstool.in by default), ending in /api/instagram/oauth/callback, without query or fragment.',
  DM_TOKEN_ENCRYPTION_KEY: 'Canonical base64 encoding of 32 random bytes. Preserve the existing key if tokens have already been stored.',
};

function inspectUnifiedConfig() {
  const value = name => String(process.env[name] || '').trim();
  const id = value('INSTAGRAM_APP_ID'), secret = value('INSTAGRAM_APP_SECRET');
  const configId = value('INSTAGRAM_LOGIN_CONFIG_ID'), redirect = value('INSTAGRAM_OAUTH_REDIRECT_URI');
  let url;
  try { url = new URL(redirect); } catch { /* Report a safe field status below. */ }
  let canonicalOrigin;
  try { canonicalOrigin = new URL(process.env.SITE_URL || require('../utils/brand').BRAND.siteUrl).origin; } catch { /* An invalid explicit origin must not pass production readiness. */ }
  const local = process.env.NODE_ENV !== 'production' && url && ['127.0.0.1', 'localhost'].includes(url.hostname);
  const valid = {
    INSTAGRAM_APP_ID: /^\d{1,40}$/.test(id),
    INSTAGRAM_APP_SECRET: Boolean(secret),
    INSTAGRAM_LOGIN_CONFIG_ID: /^\d{1,40}$/.test(configId),
    INSTAGRAM_OAUTH_REDIRECT_URI: Boolean(url && (url.protocol === 'https:' || local && url.protocol === 'http:') &&
      !url.username && !url.password && !url.hash && !url.search && url.pathname === '/api/instagram/oauth/callback' &&
      (process.env.NODE_ENV !== 'production' || url.origin === canonicalOrigin)),
  };
  const checks = Object.entries(valid).map(([name, ok]) => ({ name, status: ok ? 'ready' : value(name) ? 'invalid' : 'missing', requirement: requirements[name] }));
  return { checks, config: { id, secret, configId, redirect } };
}

function unifiedConfig() {
  const result = inspectUnifiedConfig();
  if (result.checks.some(check => check.status !== 'ready')) {
    throw Object.assign(new Error('Configure the required Meta Unified Login settings.'), { code: 'INSTAGRAM_OAUTH_NOT_CONFIGURED' });
  }
  return result.config;
}

function legacyConfig() {
  const result = inspectUnifiedConfig();
  if (result.checks.some(check => check.name !== 'INSTAGRAM_LOGIN_CONFIG_ID' && check.status !== 'ready')) {
    throw Object.assign(new Error('Instagram Login is not configured. Check the required app settings.'), { code: 'INSTAGRAM_OAUTH_NOT_CONFIGURED' });
  }
  const { id, secret, redirect } = result.config;
  return { INSTAGRAM_APP_ID: id, INSTAGRAM_APP_SECRET: secret, INSTAGRAM_OAUTH_REDIRECT_URI: redirect };
}

// This public-to-the-authenticated-owner result never includes environment values.
// Both the page and Connect use the same provider validator and encryption check.
function getReadiness() {
  const mode = require('./instagramLoginProvider').loginMode();
  const checks = inspectUnifiedConfig().checks.filter(check => mode === 'unified' || check.name !== 'INSTAGRAM_LOGIN_CONFIG_ID');
  let encryption = 'ready';
  try { assertEncryptionKey(); } catch (error) {
    if (!['DM_TOKEN_ENCRYPTION_NOT_CONFIGURED', 'DM_TOKEN_ENCRYPTION_KEY_INVALID'].includes(error.code)) throw error;
    encryption = error.code === 'DM_TOKEN_ENCRYPTION_NOT_CONFIGURED' ? 'missing' : 'invalid';
  }
  checks.push({ name: 'DM_TOKEN_ENCRYPTION_KEY', status: encryption, requirement: requirements.DM_TOKEN_ENCRYPTION_KEY });
  const aliases = { INSTAGRAM_APP_ID: ['META_APP_ID', 'FACEBOOK_APP_ID', 'INSTAGRAM_CLIENT_ID'],
    INSTAGRAM_APP_SECRET: ['META_APP_SECRET', 'FACEBOOK_APP_SECRET', 'INSTAGRAM_CLIENT_SECRET'],
    INSTAGRAM_LOGIN_CONFIG_ID: ['INSTAGRAM_CONFIG_ID', 'META_LOGIN_CONFIG_ID', 'FACEBOOK_LOGIN_CONFIG_ID'],
    INSTAGRAM_OAUTH_REDIRECT_URI: ['INSTAGRAM_REDIRECT_URI', 'INSTAGRAM_CALLBACK_URL'] };
  return { ready: checks.every(check => check.status === 'ready'), mode, checks,
    alternateNames: checks.filter(check => check.status === 'missing').flatMap(check =>
      (aliases[check.name] || []).filter(name => Boolean(process.env[name])).map(name => ({ expected: check.name, found: name }))),
    deployment: { environment: process.env.VERCEL_ENV || process.env.NODE_ENV || 'development',
      commit: /^[a-f0-9]{40}$/i.test(process.env.VERCEL_GIT_COMMIT_SHA || '') ? process.env.VERCEL_GIT_COMMIT_SHA : null },
    providerVerified: false };
}

module.exports = { unifiedConfig, legacyConfig, getReadiness };
