const { test, expect } = require('@playwright/test');
const fs = require('node:fs/promises');

test('measure cold and warm workspace navigation with a controlled database RTT', async ({ browser }, info) => {
  test.setTimeout(180000);
  const loginContext = await browser.newContext();
  const login = await loginContext.newPage();
  await login.goto('/login');
  await login.locator('#login-email').fill('dashboard@bio.test');
  await login.locator('#login-password').fill('BioBrowserTest123!');
  await Promise.all([login.waitForURL('**/dashboard'), login.locator('#email-login-form button[type=submit]').click()]);
  const storageState = await loginContext.storageState();
  await loginContext.close();
  const results = [];
  for (const route of ['/services/url-shortener', '/file-upload', '/bio', '/services/dm-automation', '/services/creator-crm', '/services/content-os', '/my-links', '/dashboard']) {
    const context = await browser.newContext({ storageState, viewport: { width: 1440, height: 950 } });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    for (let sample = 0; sample < 3; sample++) {
      const response = await page.goto(route, { waitUntil: 'domcontentloaded' });
      expect(response.status(), route).toBe(200);
      await expect(page.locator('#main-content')).toBeVisible();
      const metrics = await page.evaluate(() => {
        const nav = performance.getEntriesByType('navigation')[0];
        return { ttfbMs: nav.responseStart - nav.requestStart, dclMs: nav.domContentLoadedEventEnd, documentBytes: nav.decodedBodySize,
          jsCssBytes: performance.getEntriesByType('resource').filter(r => /\.(css|js)(\?|$)/.test(r.name)).reduce((n, r) => n + r.transferSize, 0) };
      });
      results.push({ route, sample: sample + 1, cache: sample ? 'warm' : 'cold', dbRttMs: Number(process.env.TEST_DB_QUERY_DELAY_MS || 0), ...metrics, serverTiming: response.headers()['server-timing'] });
    }
    expect(errors, route).toEqual([]);
    await context.close();
  }
  await fs.writeFile(info.outputPath('navigation-profile.json'), JSON.stringify(results, null, 2));
  console.log('WORKSPACE_PROFILE=' + JSON.stringify(results));
  if (Number(process.env.TEST_DB_QUERY_DELAY_MS) === 120) {
    // Opt-in synthetic critical-path budgets, not hosted p95/SLO claims.
    for (const [route, budget] of Object.entries({ '/bio': 500, '/services/creator-crm': 330, '/services/content-os': 330 })) {
      const values = results.filter(row => row.route === route).map(row => row.ttfbMs).sort((a, b) => a - b);
      expect(values[1], route).toBeLessThan(budget);
    }
  }
});
