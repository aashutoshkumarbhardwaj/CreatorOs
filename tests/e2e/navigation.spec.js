const { test, expect } = require('@playwright/test');
const { features } = require('../../navigation.config')();

test('the shared sidebar opens an accessible feature dialog at every breakpoint', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto('/login');
  await page.locator('[name=email]').fill('creator@bio.test');
  await page.locator('[name=password]').fill('BioBrowserTest123!');
  await page.locator('form[action="/login"] button[type=submit]').click();
  await page.waitForURL('**/dashboard');
  const sidebar = page.locator('#sidebar');
  const toggle = page.locator('#sidebarToggle');
  const trigger = sidebar.getByRole('button', { name: 'Coming Soon', exact: true });
  const modal = page.getByRole('dialog', { name: "What's coming next" });
  await expect(sidebar.locator('[data-feature]')).toHaveCount(0);
  await expect(sidebar.locator('.sidebar-label')).toHaveText(['Workspace', 'Services']);
  await expect(sidebar.locator('[title*="Integrations"]')).toHaveCount(1);
  await expect(page.locator('#globalAssistantLauncher')).toBeVisible();
  for (const width of [360,390,768,1366,1440,1920]) {
    await page.setViewportSize({ width, height: 800 });
    if (width <= 768) await toggle.click();
    await expect(trigger).toHaveCount(1);
    await trigger.press('Enter');
    await expect(modal).toBeVisible();
    await expect(modal.locator('li')).toHaveCount(23);
    await expect(modal.locator('li span')).toHaveText(features.map(f => f.name));
    await expect(modal.locator('li[data-status=planned] a')).toHaveCount(0);
    await expect(modal.getByRole('button', { name: 'Close coming soon' })).toBeFocused();
    await page.keyboard.press('Tab');
    const list = modal.getByRole('region', { name: 'Upcoming features' });
    await expect(list).toBeFocused();
    await page.keyboard.press('End');
    await expect.poll(() => list.evaluate(el => el.scrollTop)).toBeGreaterThan(0);
    await list.press('Home');
    await expect.poll(() => list.evaluate(el => el.scrollTop)).toBe(0);
    await page.keyboard.press('Tab');
    await expect(modal.locator('a').first()).toBeFocused();
    expect(await list.evaluate(el => el.scrollWidth <= el.clientWidth && document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.keyboard.press('Escape');
    await expect(modal).toBeHidden();
    await expect(trigger).toBeFocused();
    await trigger.click();
    await modal.getByRole('button').click();
    await expect(trigger).toBeFocused();
    if (width <= 768) await page.keyboard.press('Escape');
  }
  await toggle.click();
  await expect(page.locator('.dashboard-layout')).toHaveClass(/sidebar-collapsed/);
  await trigger.click();
  await modal.locator('[data-feature=inbox] a').click();
  await expect(page).toHaveURL(/\/inbox$/);
  await expect(page.getByRole('heading', { name: 'Inbox', exact: true })).toBeVisible();
  expect(errors).toEqual([]);
});

test('Integrations opens agent setup from the sidebar and Content OS', async ({ page }, info) => {
  await page.goto('/login');
  await page.locator('#login-email').fill('creator@bio.test');
  await page.locator('#login-password').fill('BioBrowserTest123!');
  await page.locator('#email-login-form button[type=submit]').click();
  await page.waitForURL('**/dashboard');
  const link = page.locator('#sidebar').getByRole('link', { name: 'Integrations', exact: true });
  const setup = page.getByRole('heading', { name: 'Connect an agent' });
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/dashboard');
    if (width === 390) await page.locator('#sidebarToggle').click();
    await link.click();
    await expect(page).toHaveURL(/\/integrations$/);
    // The mobile drawer closes on navigation and leaves the accessibility tree.
    await expect(page.locator('#sidebar a[href="/integrations"]')).toHaveAttribute('aria-current', 'page');
    await expect(setup).toBeVisible();
    if (process.env.TEST_CREATOROS_MCP === '1') {
      await expect(page.locator('#agent-command')).toContainText('codex mcp add creatoros');
      await page.locator('#agent-client').selectOption({ label: 'Other MCP client' });
      await expect(page.locator('#agent-command')).toHaveText(new URL('/mcp', page.url()).href);
    } else {
      await expect(page.getByText('Agent connections are disabled', { exact: false })).toBeVisible();
      await expect(page.locator('#agent-command')).toHaveCount(0);
    }
    await page.screenshot({ path: info.outputPath('agent-setup-' + width + '.png'), animations: 'disabled' });
  }
  await page.goto('/services/content-os');
  await page.locator('[data-tab="integrations"]').click();
  await page.getByRole('link', { name: /Set up an AI agent/ }).click();
  await expect(setup).toBeVisible();
});

test('preview routes keep their authentication guards', async ({ request }) => {
  const integrations = await request.get('/integrations', { maxRedirects: 0 });
  expect(integrations.status()).toBe(302);
  expect(integrations.headers().location).toMatch(/^\/login/);
  for (const feature of features.filter(f => f.route)) {
    const response = await request.get(feature.route, { maxRedirects: 0 });
    expect(response.status(), feature.id).toBe(302);
    expect(response.headers().location).toMatch(/^\/login/);
  }
});

test('sidebar labels, icons and billing work in expanded, collapsed and mobile navigation', async ({ page }, info) => {
  await page.setViewportSize({ width: 1440, height: 980 });
  await page.goto('/login');
  await page.locator('#login-email').fill('creator@bio.test');
  await page.locator('#login-password').fill('BioBrowserTest123!');
  await page.locator('#email-login-form button[type=submit]').click();
  await page.waitForURL('**/dashboard');
  const sidebar = page.locator('#sidebar');
  const toggle = page.locator('#sidebarToggle');
  const labels = [
    'Dashboard', 'Link Library', 'Analytics', 'Settings',
    'Titli Link Shortener', 'Pages & Files', 'Smart Bio', 'DM Automation', 'Creator CRM',
    'Content OS', 'Captions & Hashtags', 'Sponsorship Rates', 'Integrations', 'Coming Soon',
    'Plan & Billing', 'Sign Out',
  ];
  const capture = name => sidebar.screenshot({ path: info.outputPath(name + '.png'), animations: 'disabled' });
  const checkItems = async () => {
    const items = sidebar.locator('nav :is(a, button)');
    await expect(items).toHaveCount(labels.length);
    expect(await items.evaluateAll(nodes => nodes.filter(el => {
      const icon = el.querySelector('svg.nav-icon');
      const rect = el.getBoundingClientRect();
      return !icon || icon.getBoundingClientRect().width < 18 || rect.height < 44 ||
        rect.width < 44 || el.scrollWidth > el.clientWidth + 1;
    }).map(el => el.ariaLabel))).toEqual([]);
  };
  await expect(sidebar.locator('nav :is(.nav-text, .service-name)')).toHaveText(labels);
  await expect(sidebar.locator('[aria-current=page]')).toHaveAccessibleName('Dashboard');
  await capture('sidebar-light');
  await checkItems();
  await page.locator('#theme-toggle').click();
  await capture('sidebar-dark');
  await toggle.click();
  await expect(sidebar.locator('.nav-text').first()).toBeHidden();
  await capture('sidebar-collapsed');
  await checkItems();
  for (const label of labels) {
    await expect(sidebar.getByRole(label === 'Coming Soon' ? 'button' : 'link', { name: label, exact: true })).toBeVisible();
  }
  await toggle.click();
  await page.setViewportSize({ width: 360, height: 800 });
  await toggle.click();
  await expect(sidebar).toBeInViewport();
  await capture('sidebar-mobile');
  await checkItems();
  const checkBilling = async () => {
    await sidebar.getByRole('link', { name: 'Plan & Billing' }).click();
    await expect(page).toHaveURL(/\/settings#billing$/);
    await expect(page.locator('#plan-name')).toBeInViewport({ ratio: 1 });
    await expect.poll(() => page.evaluate(() =>
      document.querySelector('#plan-name').getBoundingClientRect().top >=
      document.querySelector('.topbar').getBoundingClientRect().bottom
    )).toBe(true);
    await page.screenshot({ path: info.outputPath('billing-' + page.viewportSize().width + '.png'), animations: 'disabled' });
  };
  await checkBilling();
  await page.setViewportSize({ width: 1440, height: 980 });
  await page.goto('/services/analytics-dashboard');
  await expect(sidebar.locator('[aria-current=page]')).toHaveAccessibleName('Analytics');
  await checkBilling();
});
