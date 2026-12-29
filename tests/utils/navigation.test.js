const path = require('node:path');
const ejs = require('ejs');
const navigation = require('../../navigation.config');
const services = require('../../services.config');

const expected = {
  'Growth & Monetization': ['Digital Store', 'Creator Finance', 'Audience Manager', 'Email Marketing', 'Campaign Manager', 'Creator Intelligence', 'Lead Magnets'],
  Business: ['Contract Manager', 'Invoice Generator', 'Brand Marketplace', 'Media Kit Generator'],
  'Content & AI': ['Content Calendar', 'Script Studio', 'Thumbnail Studio', 'Content Library', 'Repurpose Content', 'AI Creator Assistant'],
  Productivity: ['Unified Inbox', 'Task Manager', 'Team Workspace', 'Meeting & Call Booking', 'QR Code Generator', 'Smart Notifications'],
};

test('all requested names occur once with separate visibility and availability', () => {
  const { features, categories, primary } = navigation();
  expect(Object.fromEntries(categories.map(g => [g.name, g.items.map(i => i.name)]))).toEqual(expected);
  expect(primary).toEqual([]);
  expect(new Set(features.map(f => f.id)).size).toBe(23);
  expect(new Set(features.map(f => f.order)).size).toBe(23);
  for (const f of features) {
    expect(f.icon).toBeTruthy();
    expect(f.visibility).toBe('grouped');
    if (f.status === 'planned') expect(f.route).toBeNull();
    else expect(f.route).toMatch(/^\/[a-z]/);
  }
  expect(features.filter(item => item.route).map(item => item.route)).toEqual([
    '/services/creator-crm?tab=tasks', '/services/creator-crm?tab=invoices', '/services/creator-crm?tab=mediakit',
    '/services/content-os?tab=calendar', '/services/content-os?tab=script', '/services/content-os?tab=folders',
    '/services/ai-assistant', '/inbox', '/services/task-manager', '/services/meetings',
    '/services/qr-code-generator', '/services/smart-notifications',
  ]);
});

test.each(['layout/sidebar', 'workspace-sidebar', 'dashboard/_sidebar'])('%s shares the same reversible menu', async partial => {
  const render = featureNavigation => ejs.renderFile(path.resolve('view/partials/' + partial + '.ejs'), {
    featureNavigation, services, BRAND: { icon: '/icon', logo: '/logo' }, activeNav: 'dashboard',
  });
  const original = navigation();
  for (const feature of [null, ...original.features]) {
    const config = feature ? navigation({ [feature.id]: 'primary' }) : original;
    const html = await render(config);
    expect(html.match(/id="open-upcoming"/g)).toHaveLength(1);
    expect(html.split('href="/integrations"')).toHaveLength(2);
    const [sidebar, dialog] = html.split('</aside>');
    expect(dialog.match(/<li data-feature=/g)).toHaveLength(feature ? 22 : 23);
    expect(dialog).not.toContain('href="#"');
    for (const item of original.features) {
      const label = 'data-feature="' + item.id + '"';
      expect(sidebar.includes(label)).toBe(item.id === feature?.id);
      expect(dialog.includes(label)).toBe(item.id !== feature?.id);
      if (item.route) expect(html.split('href="' + item.route + '"')).toHaveLength(2);
    }
  }
  expect(navigation()).toEqual(original);
});

test.each(['layout/sidebar', 'workspace-sidebar', 'dashboard/_sidebar'])('%s has one labeled link per destination', async partial => {
  const html = await ejs.renderFile(path.resolve('view/partials/' + partial + '.ejs'), {
    featureNavigation: navigation(), services, BRAND: { icon: '/icon', logo: '/logo' }, activeNav: 'analytics',
  });
  const [sidebar] = html.split('</aside>');
  expect(sidebar).not.toMatch(/\p{Extended_Pictographic}/u);
  // The brand also links home. Only menu entries should be unique.
  const menu = sidebar.slice(sidebar.indexOf('<nav '));
  const links = [...menu.matchAll(/<a\b[^>]*href="([^"]+)"/g)].map(match => match[1]);
  expect(new Set(links).size).toBe(links.length);
  expect(links).toEqual(expect.arrayContaining(['/services/analytics-dashboard', '/settings#billing', '/logout']));
  expect(sidebar).toMatch(/href="\/services\/analytics-dashboard"[^>]*aria-current="page"/);
});
