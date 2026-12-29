'use strict';

const services = require('./services.config');
const routes = new Map(services.map(service => [service.key, service.route]));
const crm = routes.get('creator-crm');
const content = routes.get('content-os');

// Change a feature's visibility to 'primary' to put it back in the sidebar.
// Visibility never determines whether a service is mounted or authorized.
const groups = [
  ['Growth & Monetization', [
    ['digital-store', 'Digital Store', 'M3 9l2-6h14l2 6a3 3 0 01-6 0 3 3 0 01-6 0 3 3 0 01-6 0M5 13v8h14v-8M10 21v-6h4v6'],
    ['creator-finance', 'Creator Finance', 'M20 8H5a2 2 0 010-4h13v4M3 6v12a2 2 0 002 2h15V8m0 4h-5v4h5'],
    ['audience-manager', 'Audience Manager', 'M3 20v-2a5 5 0 015-5h2a5 5 0 015 5v2M9 10a3.5 3.5 0 100-7 3.5 3.5 0 000 7M16 4q6 3 0 6m1 4q4 1 4 6'],
    ['email-marketing', 'Email Marketing', 'M3 5h18v14H3zM3 6l9 7 9-7'],
    ['campaign-manager', 'Campaign Manager', 'M3 9h5l12-5v16L8 15H3zM8 9v6l2 6H6l-2-6'],
    ['creator-intelligence', 'Creator Intelligence', 'M3 20V4m0 16h18M7 15l4-5 4 2 6-7m-5 0h5v5'],
    ['lead-magnets', 'Lead Magnets', 'M4 4h5v10a3 3 0 006 0V4h5v10a8 8 0 01-16 0zM4 8h5m6 0h5'],
  ]],
  ['Business', [
    ['creator-crm', 'Creator CRM', 'M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75', crm, 'Brand deals & contacts'],
    ['contract-manager', 'Contract Manager', 'M10 21H5V3h10l4 4v3M9 8h3m-3 4h2m1 9 1-4 6-6 3 3-6 6z', crm + '?tab=tasks', 'CRM contracts'],
    ['invoice-generator', 'Invoice Generator', 'M5 3l3 2 4-2 4 2 3-2v18l-3-2-4 2-4-2-3 2zM9 9h6m-6 4h6', crm + '?tab=invoices', 'CRM invoices'],
    ['brand-marketplace', 'Brand Marketplace', 'M3 8h18v12H3zM8 8V4h8v4M3 12q9 5 18 0M12 13v3'],
    ['media-kit-generator', 'Media Kit Generator', 'M3 4h18v16H3zM7 8h4v5H7zm8 0h2m-2 4h2M7 16h10', crm + '?tab=mediakit', 'CRM media kit'],
  ]],
  ['Content & AI', [
    ['content-os', 'Content OS', 'M12 2 2 7l10 5 10-5-10-5ZM2 17l10 5 10-5M2 12l10 5 10-5', content, 'Ideas & script workspace'],
    ['suggestion-tool', 'Captions & Hashtags', 'M10 3 6 21M18 3l-4 18M4 9h17M3 15h17', routes.get('suggestion-tool'), 'Captions, hooks & tags'],
    ['content-calendar', 'Content Calendar', 'M3 5h18v16H3zM3 10h18M8 3v4m8-4v4M8 15h2m4 0h2', routes.get('content-calendar')],
    ['script-studio', 'Script Studio', 'M3 7l17-4 1 4-18 4v10h18V11H3m4-5 3 3m3-4 3 3m-7 7h6m-6 3h3', content + '?tab=script', 'Content OS'],
    ['thumbnail-studio', 'Thumbnail Studio', 'M3 4h18v16H3zM3 17l5-5 4 4 4-6 5 5M9 8h.1'],
    ['content-library', 'Content Library', 'M3 5h7l2 3h9v12H3zM3 11h18', content + '?tab=folders', 'Folders & assets'],
    ['repurpose-content', 'Repurpose Content', 'M4 11a8 8 0 0114-4l2 2m0-5v5h-5m5 4a8 8 0 01-14 4l-2-2m0 5v-5h5'],
    ['ai-assistant', 'AI Creator Assistant', 'M10 3q1 8 8 9-7 1-8 9-1-8-8-9 7-1 8-9zm9-1v6m-3-3h6', routes.get('ai-assistant')],
  ]],
  ['Productivity', [
    ['inbox', 'Unified Inbox', 'M3 14l3-10h12l3 10v6H3zM3 14h5l2 3h4l2-3h5', '/inbox', 'Saved messages'],
    ['task-manager', 'Task Manager', 'M20 12v8H4V4h11M9 10l3 3 9-9', routes.get('task-manager')],
    ['team-workspace', 'Team Workspace', 'M3 4h18v13H3zM8 21h8m-4-4v4M8 4v13M8 10h13'],
    ['meetings', 'Meeting & Call Booking', 'M3 6h12v12H3zm12 4 6-4v12l-6-4', '/services/meetings'],
    ['qr-code-generator', 'QR Code Generator', 'M3 3h6v6H3zm12 0h6v6h-6zM3 15h6v6H3zm12 0h2v2h4m-6 4h2m4 0h.1M12 3v1M3 12h1', routes.get('qr-code-generator')],
    ['smart-notifications', 'Smart Notifications', 'M5 11a7 7 0 0114 0v4l2 3H3l2-3zm5 10h4M12 2v2', '/services/smart-notifications'],
  ]],
];

const visibility = { 'task-manager': 'grouped' };

function navigation(overrides = visibility) {
  const features = groups.flatMap(([category, entries], groupIndex) =>
    entries.map(([id, name, icon, route = null, context], index) => ({
      id, name, category, icon, route, context,
      status: route ? 'preview' : 'planned',
      visibility: overrides[id] || 'grouped',
      order: groupIndex * 100 + index,
    })));
  // Analytics already has a workspace shortcut. Grouped tools are rendered
  // through feature-links or the Coming Soon dialog, never in both places.
  const serviceLinks = services
    .filter(service => service.key !== 'analytics-dashboard' &&
      !features.some(item => item.id === service.key || item.route === service.route))
    .map(service => ({
      ...service,
      route: service.key === 'smart-bio' ? '/bio' : service.route,
      aliases: { 'file-upload': ['vault'], 'creator-crm': ['crm'] }[service.key] || [],
    }));
  return {
    serviceLinks,
    features,
    primary: features.filter(item => item.visibility === 'primary'),
    categories: groups.map(([name]) => ({
      name, items: features.filter(item => item.category === name && item.visibility === 'grouped'),
    })).filter(group => group.items.length),
  };
}

module.exports = navigation;
