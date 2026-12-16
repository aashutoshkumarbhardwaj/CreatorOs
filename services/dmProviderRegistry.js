const instagram = require('./instagramLoginProvider');

const capabilities = Object.freeze({
  instagram: {
    status: 'partially_implemented',
    accountAuthorization: 'implemented_credentials_required',
    inboundDmWebhook: 'implemented_not_live_verified',
    sendTextReply: 'implemented_not_live_verified',
    commentPrivateReply: 'provider_operation_only_workflow_not_implemented',
    supportedAccountTypes: ['Business', 'Media_Creator'],
    requiredPermissions: instagram.REQUIRED_PERMISSIONS,
    notes: 'Incoming replies are limited to the user-initiated 24-hour window. Comment private reply is a separate one-reply operation and is not wired to comment events yet.',
  },
  facebook_messenger: {
    status: 'not_implemented',
    accountAuthorization: 'not_implemented',
    inboundDmWebhook: 'not_implemented',
    sendTextReply: 'not_implemented',
    commentPrivateReply: 'not_implemented',
    requiredPermissions: ['pages_messaging', 'pages_manage_metadata'],
    notes: 'Requires Facebook Login, Page selection/access tokens, webhook setup, app review and its own Messenger policy handling.',
  },
  x: {
    status: 'blocked_by_developer_access_and_usage_pricing',
    accountAuthorization: 'not_implemented',
    inboundDmWebhook: 'not_implemented',
    sendTextReply: 'not_implemented',
    commentPrivateReply: 'unsupported',
    notes: 'Official DM endpoints require authorized developer project access and usage-priced API credits. No credentials or paid calls are configured.',
  },
  linkedin: {
    status: 'restricted_partner_access',
    accountAuthorization: 'not_implemented',
    inboundDmWebhook: 'unsupported_without_approved_program',
    sendTextReply: 'restricted_partner_access',
    commentPrivateReply: 'unsupported',
    notes: 'Communications access is restricted; provide manual, user-approved drafts and CRM follow-up instead of automated sending.',
  },
});

function getProviderCapabilities(provider) {
  if (provider) return capabilities[provider] || null;
  return capabilities;
}

module.exports = { getProviderCapabilities };
