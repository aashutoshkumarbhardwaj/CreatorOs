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

test('preview routes keep their authentication guards', async ({ request }) => {
  for (const feature of features.filter(f => f.route)) {
    const response = await request.get(feature.route, { maxRedirects: 0 });
    expect(response.status(), feature.id).toBe(302);
    expect(response.headers().location).toMatch(/^\/login/);
  }
});
