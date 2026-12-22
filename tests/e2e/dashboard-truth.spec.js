const { test, expect } = require('@playwright/test');

test('new creator dashboard uses truthful empty states on desktop and mobile', async ({ page }, info) => {
  await page.goto('/login');
  await page.locator('input[name="email"]').fill('creator@bio.test');
  await page.locator('input[name="password"]').fill('BioBrowserTest123!');
  await Promise.all([
    page.waitForURL(/dashboard/),
    page.locator('form[action="/login"] button[type="submit"]').click(),
  ]);

  await expect(page.locator('#main-content')).toHaveCSS('opacity', '1');
  await expect(page.getByText('Active links in your account')).toBeVisible();
  await expect(page.getByText('All-time recorded link clicks')).toBeVisible();
  await expect(page.getByText('No click events recorded in the last 30 days yet.')).toBeVisible();
  await expect(page.getByText('Source breakdown appears after recorded visits.')).toBeVisible();
  await expect(page.getByText('No links yet.', { exact: true })).toBeVisible();
  await expect(page.getByText('+12%', { exact: true })).toHaveCount(0);
  await expect(page.getByText('abc123', { exact: false })).toHaveCount(0);

  await page.screenshot({ path: info.outputPath('dashboard-empty-desktop.png'), fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByText('No links yet.', { exact: true })).toBeVisible();
  await page.locator('#sidebarToggle').click();
  await expect(page.locator('#sidebarToggle')).toHaveAttribute('aria-expanded', 'true');
  await expect(page.locator('#sidebar')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('#sidebarToggle')).toHaveAttribute('aria-expanded', 'false');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.screenshot({ path: info.outputPath('dashboard-empty-mobile.png'), fullPage: true });
});
