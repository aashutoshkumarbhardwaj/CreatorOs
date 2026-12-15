const { test, expect } = require('@playwright/test');

test('analytics dashboard runs under CSP and presents only recorded click history as a trend', async ({ page }, info) => {
  const pageErrors = [];
  const blockedScripts = [];
  const chartLibraryRequests = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  page.on('request', request => {
    if (/cdn\.jsdelivr\.net\/npm\/chart\.js/i.test(request.url())) chartLibraryRequests.push(request.url());
  });
  await page.addInitScript(() => {
    window.__cspViolations = [];
    document.addEventListener('securitypolicyviolation', event => {
      if (event.violatedDirective.startsWith('script-src')) {
        window.__cspViolations.push({
          directive: event.violatedDirective,
          sourceFile: event.sourceFile,
          lineNumber: event.lineNumber,
          sample: event.sample,
        });
      }
    });
  });
  page.on('console', message => {
    if (message.type() === 'error' && /Refused to execute inline script|Content Security Policy/i.test(message.text())) {
      blockedScripts.push(message.text());
    }
  });

  await page.goto('/login');
  await page.locator('input[name="email"]').fill('creator@bio.test');
  await page.locator('input[name="password"]').fill('BioBrowserTest123!');
  await Promise.all([
    page.waitForURL(/dashboard/),
    page.locator('form[action="/login"] button[type="submit"]').click(),
  ]);
  // CSP handlers elsewhere in the authentication flow are outside this page.
  blockedScripts.length = 0;
  pageErrors.length = 0;
  chartLibraryRequests.length = 0;
  await page.goto('/services/analytics-dashboard');
  await expect(page.getByRole('heading', { name: /Unified CreatorOS Analytics/ })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Short-link clicks' })).toBeVisible();

  await expect(page.getByRole('status').filter({ hasText: 'No recorded redirect clicks' })).toBeVisible();
  expect(await page.locator('#trafficChartHost svg').count()).toBe(0);
  await page.waitForTimeout(900);
  await page.screenshot({ path: info.outputPath('analytics-overview.png'), fullPage: true });

  const summaryResponse = page.waitForResponse(response =>
    response.url().includes('/api/analytics/summary?range=7') && response.request().method() === 'GET');
  await page.locator('#globalDateRangeSelect').selectOption('7');
  const response = await summaryResponse;
  expect(response.ok()).toBe(true);
  const summary = await response.json();
  expect(summary.data.rangeDays).toBe(7);
  expect(summary.data.charts.labels).toHaveLength(7);
  expect(summary.data.charts.clicks).toHaveLength(7);
  expect(summary.data.charts).not.toHaveProperty('views');
  expect(summary.data.charts).not.toHaveProperty('revenue');
  expect(summary.data.charts).not.toHaveProperty('downloads');
  expect(chartLibraryRequests).toEqual([]);

  expect(await page.evaluate(() => window.__cspViolations)).toEqual([]);
  expect(blockedScripts).toEqual([]);
  expect(pageErrors).toEqual([]);
});
