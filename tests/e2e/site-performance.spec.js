const { test, expect } = require('@playwright/test');

test('services landing page keeps static assets cacheable and leaves optional animation off by default', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const page = await context.newPage();
  await page.addInitScript(() => {
    window.__pageVitals = { lcpMs: null, cls: 0, longTaskMs: 0 };
    try {
      new PerformanceObserver(list => {
        const entries = list.getEntries();
        if (entries.length) window.__pageVitals.lcpMs = entries[entries.length - 1].startTime;
      }).observe({ type: 'largest-contentful-paint', buffered: true });
      new PerformanceObserver(list => list.getEntries().forEach(entry => {
        if (!entry.hadRecentInput) window.__pageVitals.cls += entry.value;
      })).observe({ type: 'layout-shift', buffered: true });
      new PerformanceObserver(list => list.getEntries().forEach(entry => {
        window.__pageVitals.longTaskMs += entry.duration;
      })).observe({ type: 'longtask', buffered: true });
    } catch {}
  });
  const thirdPartyHeavyRequests = [];
  page.on('request', request => {
    if (/three\.min\.js|fonts\.(googleapis|gstatic)\.com/i.test(request.url())) {
      thirdPartyHeavyRequests.push(request.url());
    }
  });

  await page.goto('/');
  await expect(page.locator('#nav3dToggle')).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('#particles')).toBeHidden();

  const asset = await page.request.get('/css/style.css');
  expect(asset.ok()).toBe(true);
  expect(asset.headers()['cache-control']).toContain('s-maxage=3600');
  expect(asset.headers()['set-cookie']).toBeUndefined();
  expect(asset.headers()['x-cache']).toBeUndefined();
  expect(thirdPartyHeavyRequests).toEqual([]);
  for (const path of ['/css/dashboard-layout.css', '/js/global-search.js']) {
    const compressed = await page.request.get(path, { headers: { 'accept-encoding': 'gzip' } });
    const original = await page.request.get(path, { headers: { 'accept-encoding': 'identity' } });
    expect(compressed.headers()['content-encoding']).toBe('gzip');
    expect(compressed.headers().vary).toContain('Accept-Encoding');
    expect(original.headers()['content-encoding']).toBeUndefined();
    expect((await compressed.body()).equals(await original.body())).toBe(true);
    const range = await page.request.get(path, { headers: { range: 'bytes=0-1023', 'accept-encoding': 'gzip' } });
    expect(range.status()).toBe(206);
    expect(range.headers()['content-encoding']).toBeUndefined();
  }
  await page.waitForTimeout(600);
  console.log('Services landing mobile vitals', await page.evaluate(() => ({
    ...window.__pageVitals,
    fcpMs: performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? null,
    jsBytes: performance.getEntriesByType('resource').filter(r => /javascript/.test(r.initiatorType) || /\.js(?:\?|$)/.test(r.name)).reduce((sum, r) => sum + (r.transferSize || 0), 0),
  })));
  await context.close();
});
