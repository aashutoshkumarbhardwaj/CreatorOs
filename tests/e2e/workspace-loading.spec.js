const { test, expect } = require('@playwright/test');
const fs = require('node:fs/promises');

async function login(page) {
  await page.route('https://fonts.googleapis.com/**', route => route.fulfill({ contentType: 'text/css', body: '' }));
  await page.goto('/login');
  await page.locator('#login-email').fill('creator@bio.test');
  await page.locator('#login-password').fill('BioBrowserTest123!');
  await Promise.all([page.waitForURL('**/dashboard'), page.locator('#email-login-form button[type=submit]').click()]);
  await page.waitForLoadState('load');
}

async function feedbackCapture(page, info, name) {
  const shown = [], frames = [];
  page.on('console', message => {
    if (message.text().startsWith('WORKSPACE_SHOWN=')) shown.push(JSON.parse(message.text().slice(16)));
  });
  await page.evaluate(() => {
    let clickedAt;
    window.addEventListener('click', () => { clickedAt = performance.now(); }, true);
    const loading = document.getElementById('workspace-navigation-loading');
    new MutationObserver(() => {
      if (!loading.hidden) console.log('WORKSPACE_SHOWN=' + JSON.stringify({ title: loading.querySelector('h2').textContent, delayMs: performance.now() - clickedAt, clickEpochMs: performance.timeOrigin + clickedAt, busy: document.getElementById('main-content').getAttribute('aria-busy') }));
    }).observe(loading, { attributes: true, attributeFilter: ['hidden'] });
  });
  const cdp = await page.context().newCDPSession(page);
  cdp.on('Page.screencastFrame', event => {
    if (shown.length && frames.length < 12) frames.push({ data: event.data, timestamp: event.metadata.timestamp });
    cdp.send('Page.screencastFrameAck', { sessionId: event.sessionId }).catch(() => {});
  });
  await cdp.send('Page.startScreencast', { format: 'png', everyNthFrame: 1 });
  return async () => {
    await cdp.send('Page.stopScreencast');
    await cdp.detach();
    for (let i = 0; i < frames.length; i++) await fs.writeFile(info.outputPath(name + '-' + i + '.png'), Buffer.from(frames[i].data, 'base64'));
    await fs.writeFile(info.outputPath(name + '-timing.json'), JSON.stringify({ shown, frames: frames.map(frame => ({ afterClickMs: frame.timestamp * 1000 - shown[0].clickEpochMs })) }, null, 2));
    expect(shown[0]?.delayMs).toBeLessThan(100);
    expect(shown[0]?.busy).toBe('true');
    expect(frames.length).toBeGreaterThan(0);
    return shown[0];
  };
}

test('workspace navigation paints feedback and restores forms, history and unsaved edits', async ({ page }, info) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await login(page);
  const finish = await feedbackCapture(page, info, 'navigation-desktop');
  await page.route('**/services/url-shortener', async route => { await new Promise(resolve => setTimeout(resolve, 1200)); await route.continue(); });
  await page.locator('#sidebar a[href="/services/url-shortener"]').click();
  await page.waitForURL('**/services/url-shortener');
  expect((await finish()).title).toBe('Titli Link Shortener');
  await expect(page.locator('#workspace-navigation-loading')).toBeHidden();
  await page.locator('#url-shortener-input').fill('https://example.org/fast-workspace');
  await expect(page.locator('#url-shortener-input')).toHaveValue('https://example.org/fast-workspace');
  await page.goBack();
  await expect(page.locator('#workspace-navigation-loading')).toBeHidden();
  await expect(page.locator('#main-content')).not.toHaveAttribute('aria-busy', 'true');
  await page.goto('/bio?new=1');
  await page.locator('#bio-nav [data-section=blocks]').click();
  await expect(page.locator('#workspace-navigation-loading')).toBeHidden();
  await page.locator('#bio-nav [data-section=editor]').click();
  await page.getByLabel('Display name', { exact: true }).fill('Unsaved performance fixture');
  const pendingPrompt = page.waitForEvent('dialog');
  const leaving = page.locator('#sidebar a[href="/integrations"]').click({ noWaitAfter: true });
  const prompt = await pendingPrompt;
  expect(prompt.type()).toBe('beforeunload');
  await prompt.dismiss();
  await leaving;
  await expect(page).toHaveURL(/\/bio/);
  await expect(page.locator('#workspace-navigation-loading')).toBeHidden();
  await expect(page.getByLabel('Display name', { exact: true })).toBeEditable();
  await expect(page.getByLabel('Display name', { exact: true })).toHaveValue('Unsaved performance fixture');
  expect(errors).toEqual([]);
});

test('navigation paints a mobile dark skeleton and clears on arrival', async ({ page }, info) => {
  await login(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator('#theme-toggle').click();
  await page.locator('#sidebarToggle').click();
  const finish = await feedbackCapture(page, info, 'navigation-mobile-dark');
  await page.route('**/services/dm-automation', async route => { await new Promise(resolve => setTimeout(resolve, 1200)); await route.continue(); });
  await page.locator('#sidebar a[href="/services/dm-automation"]').click();
  await page.waitForURL('**/services/dm-automation');
  expect((await finish()).title).toBe('DM Automation');
  await expect(page.locator('#workspace-navigation-loading')).toBeHidden();
  await expect(page.getByRole('heading', { name: 'AutoDM', exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('Pages & Files shows a data skeleton, handles failure and retries', async ({ page }, info) => {
  await login(page);
  let release;
  const pending = new Promise(resolve => { release = resolve; });
  await page.route('**/services/creator-pages/pages', async route => { await pending; await route.fulfill({ status: 503, json: { error: { message: 'Fixture library unavailable' } } }); });
  await page.goto('/file-upload');
  await expect(page.locator('#library-list .workspace-skeleton')).toBeVisible();
  await expect(page.locator('#library-list')).toHaveAttribute('aria-busy', 'true');
  await expect(page.locator('#library-retry')).toBeHidden();
  await page.screenshot({ path: info.outputPath('library-loading.png'), animations: 'disabled' });
  release();
  await expect(page.locator('#library-status')).toHaveText('Fixture library unavailable');
  await expect(page.locator('#library-list')).toHaveAttribute('aria-busy', 'false');
  await expect(page.locator('#library-list .workspace-skeleton')).toHaveCount(0);
  await expect(page.locator('#library-retry')).toBeVisible();
  await page.unroute('**/services/creator-pages/pages');
  await page.locator('#library-retry').click();
  await expect(page.locator('#storage-summary')).toContainText('Your library');
  await expect(page.locator('#library-list')).toHaveAttribute('aria-busy', 'false');
  await expect(page.locator('#library-retry')).toBeHidden();
});

test('Content OS uses its escaped snapshot without repeating initial board reads', async ({ page }) => {
  await login(page);
  const token = await page.locator('#globalAssistantLauncher').getAttribute('data-csrf');
  const title = 'Bootstrap </script><img src=x onerror="window.bootstrapInjected=true">';
  const created = await page.request.post('/services/content-os/api/items', {
    headers: { 'X-CSRF-Token': token }, data: { title, description: 'Private render fixture', type: 'idea', status: 'idea', platform: 'youtube' },
  });
  expect(created.status()).toBe(201);
  const reads = [];
  page.on('request', request => {
    if (request.method() === 'GET' && /\/services\/content-os\/api\/(items|folders)$/.test(new URL(request.url()).pathname)) reads.push(request.url());
  });
  const response = await page.goto('/services/content-os');
  expect(response.headers()['cache-control']).toBe('private, no-store');
  await expect(page.locator('.kanban-card').filter({ hasText: title })).toBeVisible();
  expect(await page.evaluate(() => window.bootstrapInjected)).toBeUndefined();
  expect(reads).toEqual([]);
});
