const { test, expect } = require('@playwright/test');

test('profile core authenticated routes on a throttled mobile connection', async ({ browser }) => {
  const authContext = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  const loginPage = await authContext.newPage();
  await loginPage.goto('/login', { waitUntil: 'domcontentloaded' });
  await loginPage.locator('input[name="email"]').fill('creator@bio.test');
  await loginPage.locator('input[name="password"]').fill('BioBrowserTest123!');
  await Promise.all([
    loginPage.waitForURL(/dashboard/),
    loginPage.locator('form[action="/login"] button[type="submit"]').click(),
  ]);
  const storageState = await authContext.storageState();
  await authContext.close();

  const results = [];
  for (const route of ['/dashboard', '/my-links', '/services/creator-crm', '/services/ai-assistant']) {
    const context = await browser.newContext({
      storageState,
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
    });
    const page = await context.newPage();
    await page.addInitScript(() => {
      window.__profile = { cls: 0, lcpMs: null, maxClickEventMs: 0 };
      try {
        new PerformanceObserver((list) => list.getEntries().forEach((entry) => {
          if (!entry.hadRecentInput) window.__profile.cls += entry.value;
        })).observe({ type: 'layout-shift', buffered: true });
        new PerformanceObserver((list) => {
          const entries = list.getEntries();
          if (entries.length) window.__profile.lcpMs = entries[entries.length - 1].startTime;
        }).observe({ type: 'largest-contentful-paint', buffered: true });
        new PerformanceObserver((list) => list.getEntries().forEach((entry) => {
          window.__profile.maxClickEventMs = Math.max(window.__profile.maxClickEventMs, entry.duration);
        })).observe({ type: 'event', buffered: true, durationThreshold: 16 });
      } catch {}
    });
    const cdp = await context.newCDPSession(page);
    const networkBytes = new Map();
    const requestUrls = new Map();
    await cdp.send('Network.enable');
    cdp.on('Network.requestWillBeSent', (event) => requestUrls.set(event.requestId, event.request.url));
    cdp.on('Network.loadingFinished', (event) => networkBytes.set(event.requestId, event.encodedDataLength));
    await cdp.send('Network.emulateNetworkConditions', {
      offline: false,
      latency: 150,
      downloadThroughput: (1.6 * 1024 * 1024) / 8,
      uploadThroughput: (750 * 1024) / 8,
      connectionType: 'cellular4g',
    });
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    const response = await page.goto(route, { waitUntil: 'domcontentloaded' });
    await expect(page.locator('body')).toBeVisible();
    await page.waitForTimeout(1000);
    const metrics = await page.evaluate(({ path, status }) => {
      const nav = performance.getEntriesByType('navigation')[0];
      const resources = performance.getEntriesByType('resource');
      const assets = resources.filter((entry) => /\.(?:js|css)(?:\?|$)/i.test(entry.name));
      return {
        path,
        status,
        ttfbMs: Math.round(nav.responseStart - nav.requestStart),
        domContentLoadedMs: Math.round(nav.domContentLoadedEventEnd),
        loadMs: Math.round(nav.loadEventEnd),
        fcpMs: Math.round(performance.getEntriesByName('first-contentful-paint')[0]?.startTime || 0),
        lcpMs: Math.round(window.__profile.lcpMs || 0),
        jsCssTransferBytes: assets.reduce((sum, entry) => sum + (entry.transferSize || 0), 0),
        jsCssDecodedBytes: assets.reduce((sum, entry) => sum + (entry.decodedBodySize || 0), 0),
        jsCount: assets.filter((entry) => /\.js(?:\?|$)/i.test(entry.name)).length,
        cssCount: assets.filter((entry) => /\.css(?:\?|$)/i.test(entry.name)).length,
        javascriptPaths: assets.filter((entry) => /\.js(?:\?|$)/i.test(entry.name)).map((entry) => new URL(entry.name).pathname),
        domJavascriptPaths: [...document.scripts].map((entry) => new URL(entry.src || location.href).pathname).filter(Boolean),
        resourceCount: resources.length,
        longTaskMs: performance.getEntriesByType('longtask').reduce((sum, entry) => sum + entry.duration, 0),
        totalBlockingTimeMs: performance.getEntriesByType('longtask').reduce((sum, entry) => sum + Math.max(0, entry.duration - 50), 0),
        cls: window.__profile.cls,
        horizontalOverflow: document.documentElement.scrollWidth > innerWidth,
      };
    }, { path: route, status: response?.status() || 0 });
    metrics.serverTiming = response?.headers()['server-timing'] || '';
    metrics.networkTransferBytes = [...networkBytes.values()].reduce((sum, bytes) => sum + bytes, 0);
    metrics.externalRequests = [...requestUrls.values()].filter((url) => new URL(url).origin !== 'http://127.0.0.1:3087').map((url) => new URL(url).host);
    metrics.localJavascriptRequestPaths = [...requestUrls.values()].map((url) => new URL(url)).filter(url => url.origin === 'http://127.0.0.1:3087' && url.pathname.endsWith('.js')).map(url => url.pathname);
    const toggle = page.locator('#sidebarToggle');
    if (await toggle.count()) {
      await toggle.click();
      await page.waitForTimeout(120);
      metrics.syntheticClickEventMs = await page.evaluate(() => window.__profile.maxClickEventMs);
    }
    const warmResponse = await page.reload({ waitUntil: 'domcontentloaded' });
    metrics.warmTtfbMs = await page.evaluate(() => {
      const navigation = performance.getEntriesByType('navigation')[0];
      return Math.round(navigation.responseStart - navigation.requestStart);
    });
    metrics.warmServerTiming = warmResponse?.headers()['server-timing'] || '';
    results.push(metrics);
    await context.close();
  }

  console.log('CreatorOS cold throttled route profile', JSON.stringify(results));
  expect(results.every((result) => result.status === 200)).toBe(true);
  expect(results.every((result) => result.serverTiming.includes('mongodb_connect') && result.serverTiming.includes('app;dur='))).toBe(true);
  expect(results.every((result) => !result.horizontalOverflow)).toBe(true);
  const dashboard = results.find((result) => result.path === '/dashboard');
  expect(dashboard.externalRequests).not.toContain('cdn.jsdelivr.net');
  expect(dashboard.javascriptPaths).not.toContain('/js/global-assistant.js');
});
