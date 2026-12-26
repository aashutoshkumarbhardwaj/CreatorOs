const { test, expect } = require('@playwright/test');

test('analytics dashboard runs under CSP and distinguishes recorded link and Smart Bio events', async ({ page }, info) => {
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
  await expect(page.getByRole('heading', { name: 'Link & bio activity' })).toBeVisible();

  await expect(page.getByRole('status').filter({ hasText: 'No activity recorded yet' })).toBeVisible();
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
  expect(summary.data.charts.bioViews).toHaveLength(7);
  expect(summary.data.charts.bioClicks).toHaveLength(7);
  expect(summary.data.sources.smartBioEvents.status).toBe('not_configured');
  expect(summary.data.charts).not.toHaveProperty('views');
  expect(summary.data.charts).not.toHaveProperty('revenue');
  expect(summary.data.charts).not.toHaveProperty('downloads');
  expect(chartLibraryRequests).toEqual([]);

  expect(await page.evaluate(() => window.__cspViolations)).toEqual([]);
  expect(blockedScripts).toEqual([]);
  expect(pageErrors).toEqual([]);

  await page.locator('#contentAnalyzerUrl').fill('https://www.instagram.com/reel/ABC123/');
  const analyzerResponse = page.waitForResponse(response =>
    response.url().includes('/api/analytics/analyze-url') && response.request().method() === 'POST');
  await page.getByRole('button', { name: /Analyze link/ }).click();
  const analyzed = await analyzerResponse;
  expect(analyzed.ok()).toBe(true);
  const analysis = await analyzed.json();
  expect(analysis.data.content).toMatchObject({ platform: 'Instagram', resourceType: 'reel', resourceId: 'ABC123' });
  expect(analysis.data.metrics).toEqual([]);
  expect(analysis.data.capabilities.privateAnalytics).toBe('needs_owner_authorization');
  await expect(page.locator('#contentAnalyzerResult')).toContainText('does not yet have a verified live data adapter');
  await page.screenshot({ path: info.outputPath('analytics-link-analysis.png'), fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await expect(page.locator('#analytics-toast')).toBeHidden();
  await page.screenshot({ path: info.outputPath('analytics-mobile.png'), fullPage: true });
  expect(pageErrors).toEqual([]);
});
