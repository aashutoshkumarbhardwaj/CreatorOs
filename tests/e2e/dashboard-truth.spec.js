const { test, expect } = require('@playwright/test');

test('new creator dashboard uses truthful empty states on desktop and mobile', async ({ page }, info) => {
  await page.goto('/login');
  await page.locator('input[name="email"]').fill('creator@bio.test');
  await page.locator('input[name="password"]').fill('BioBrowserTest123!');
  await Promise.all([
    page.waitForURL(/dashboard/),
    page.locator('form[action="/login"] button[type="submit"]').click(),
  ]);

  // Main content should paint without an entrance animation even with motion enabled.
  await expect(page.locator('#main-content')).toHaveCSS('animation-name', 'none');
  await expect(page.locator('#main-content')).toHaveCSS('opacity', '1');
  await expect(page.getByText('Active links in your account')).toBeVisible();
  await expect(page.getByText('All-time recorded link clicks')).toBeVisible();
  await expect(page.getByText('No click events recorded in the last 30 days yet.')).toBeVisible();
  await expect(page.getByText('Source breakdown appears after recorded visits.')).toBeVisible();
  await expect(page.getByText('No links yet.', { exact: true })).toBeVisible();
  await expect(page.getByText('+12%', { exact: true })).toHaveCount(0);
  await expect(page.getByText('abc123', { exact: false })).toHaveCount(0);

  await page.screenshot({
    path: info.outputPath('dashboard-empty-desktop.png'),
    animations: 'disabled',
    fullPage: true,
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByText('No links yet.', { exact: true })).toBeVisible();
  await page.locator('#sidebarToggle').click();
  await expect(page.locator('#sidebarToggle')).toHaveAttribute('aria-expanded', 'true');
  await expect(page.locator('#sidebar')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('#sidebarToggle')).toHaveAttribute('aria-expanded', 'false');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.screenshot({
    path: info.outputPath('dashboard-empty-mobile.png'),
    animations: 'disabled',
    fullPage: true,
  });
});

test('populated overview compares periods, supports keyboard inspection and opens each service', async ({
  page,
}, info) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/login');
  await page.locator('#login-email').fill('dashboard@bio.test');
  await page.locator('#login-password').fill('BioBrowserTest123!');
  await page.locator('#email-login-form button[type=submit]').click();
  await page.waitForURL('**/dashboard');
  const dashboard = page.locator('.overview');
  await expect(dashboard.locator('.ov-metric')).toHaveCount(4);
  await expect(page.locator('#main-content')).toHaveCSS('opacity', '1');
  for (const width of [360, 390, 768, 1366, 1440, 1920]) {
    await page.setViewportSize({ width, height: 960 });
    await page.screenshot({
      path: info.outputPath('final-' + width + '.png'),
      animations: 'disabled',
      fullPage: true,
    });
  }
  await expect(dashboard.locator('.ov-links.ov-metric')).toContainText('319');
  await expect(dashboard.locator('.ov-pages.ov-metric')).toContainText('679');
  await expect(
    dashboard.locator('.ov-items a').filter({ hasText: 'Open tasks' }).locator('strong'),
  ).toHaveText('1');
  await expect(
    dashboard.locator('.ov-items a').filter({ hasText: 'Content ideas' }).locator('strong'),
  ).toHaveText('1');
  await expect(dashboard.locator('.ov-audience')).toContainText('+650');
  await expect(dashboard.locator('.ov-dm')).toContainText('Comment · studio');
  await expect(dashboard.locator('.ov-dm')).toContainText('18');
  await expect(dashboard.locator('.ov-dm')).toContainText('Sending queue unavailable');
  await dashboard.getByRole('link', { name: '7 days' }).click();
  await expect(page).toHaveURL(/dashboard\?days=7/);
  const picker = dashboard.getByLabel('Chart metric');
  for (const key of ['links', 'pages', 'views', 'clicks']) {
    await picker.selectOption(key);
    const plot = dashboard.locator('[data-plot="' + key + '"]');
    await expect(plot).toBeVisible();
    const bars = plot.getByRole('button');
    await expect(bars).toHaveCount(7);
    await bars.first().focus();
    await page.keyboard.press('ArrowRight');
    await expect(bars.nth(1)).toBeFocused();
    await expect(plot.locator('.ov-readout')).toHaveText(await bars.nth(1).getAttribute('aria-label'));
  }
  for (const width of [360, 390, 768, 1366, 1440, 1920]) {
    await page.setViewportSize({ width, height: 960 });
    const visible = await dashboard.evaluate((el) => {
      const rect = el.getBoundingClientRect();
      return (
        rect.width >= innerWidth * 0.6 &&
        document.documentElement.scrollWidth <= innerWidth &&
        Array.from(el.querySelectorAll('a,select,button')).every(
          (e) => e.getBoundingClientRect().right <= innerWidth + 1,
        )
      );
    });
    expect(visible).toBe(true);
  }
  await page.locator('#theme-toggle').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.screenshot({
    path: info.outputPath('overview-dark.png'),
    animations: 'disabled',
    fullPage: true,
  });
  await expect(dashboard.locator('.ov-items a')).toHaveCount(16);
  await expect(dashboard.locator('.ov-items')).not.toContainText('—');
  const destinations = await dashboard
    .locator('a:has(.ov-arrow)')
    .evaluateAll((links) => Array.from(new Set(links.map((a) => a.getAttribute('href')))));
  for (const path of destinations) {
    const response = await page.request.get(path);
    expect(response.status(), path).toBe(200);
    expect(response.url(), path).not.toMatch(/\/login|\/dashboard(?:\?|$)/);
  }
  await dashboard.locator('.ov-clicks.ov-metric .ov-arrow').click();
  await expect(page).toHaveURL(/\/bio\/analytics\?range=7$/);
  await page.goBack();
  await dashboard.getByRole('link',{name:'Analytics',exact:true}).click();
  await expect(page.getByLabel('Reporting period',{exact:true})).toHaveValue('7');
  await page.goBack();
  await dashboard.locator('.ov-pages.ov-metric .ov-arrow').click();
  await expect(page).toHaveURL(/\/file-upload$/);
  expect(errors).toEqual([]);
});
