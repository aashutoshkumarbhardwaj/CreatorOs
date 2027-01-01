const legacy = require('./instagramLegacyProvider');
const unified = require('./instagramUnifiedProvider');
const REQUIRED_PERMISSIONS = ['instagram_basic', 'instagram_manage_messages', 'instagram_manage_comments'];
const loginMode = () => process.env.INSTAGRAM_LOGIN_MODE === 'legacy' ? 'legacy' : 'unified';
function forAccount(account) { return account?.loginMode === 'unified' ? unified : module.exports; }
function permissionName(account, suffix) {
  return (account?.loginMode === 'unified' ? 'instagram_' : 'instagram_business_') + suffix;
}
function hasPermission(account, suffix) { return Boolean(account?.permissions?.includes(permissionName(account, suffix))); }
function isTokenCurrent(account, now = new Date()) {
  return Boolean(account && (account.tokenExpiresAt ? new Date(account.tokenExpiresAt) > now :
    account.loginMode === 'unified' && account.tokenExpiryKnown === true));
}
function tokenValidityQuery(now = new Date()) {
  return { $or: [{ tokenExpiresAt: { $gt: now } }, { loginMode: 'unified', tokenExpiryKnown: true, tokenExpiresAt: null }] };
}
module.exports = {
  ...legacy,
  REQUIRED_PERMISSIONS, loginMode, forAccount, hasPermission, permissionName, isTokenCurrent, tokenValidityQuery,
  authorizationUrl: state => (loginMode() === 'unified' ? unified : legacy).authorizationUrl(state),
  unified,
};
