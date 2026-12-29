// Presentation only. Canonical scope checks and grant creation stay in the OAuth routes.
const groups = [
  { id:'publishing', title:'Links & Publishing', description:'Short links, analytics, Smart Bio, pages and files.', scopes:[
    'links:read','links:write','analytics:read','bio:read','bio:draft','bio:publish_request',
    'pages:read','pages:draft','pages:publish_request','files:read'
  ] },
  { id:'content', title:'Content & AI', description:'Your content workspace and configured AI generation.', scopes:[
    'content:read','content:write','ai:generate'
  ] },
  { id:'business', title:'Business & Finance', description:'Contacts, partnerships and financial records.', scopes:[
    'crm:read','crm:write','finance:read'
  ] },
  { id:'messages', title:'Messages & Automations', description:'DM rules, saved messages and notifications.', scopes:[
    'dm:read','dm:write','inbox:read','inbox:write','notifications:read','notifications:write'
  ] },
  { id:'planning', title:'Planning & Connection', description:'Tasks, bookings and optional ongoing access.', scopes:[
    'tasks:read','tasks:write','meetings:read','meetings:write','offline_access'
  ] }
];

function consentGroups(requestedScopes) {
  const requested = new Set(requestedScopes);
  return groups.map(group=>({...group,scopes:group.scopes.filter(scope=>requested.has(scope))}));
}

module.exports = { consentGroups, groups };
