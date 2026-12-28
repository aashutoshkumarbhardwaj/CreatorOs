const { test, expect } = require('@playwright/test');

async function login(page) {
  await page.goto('/login');
  await page.locator('#login-email').fill('dashboard@bio.test');
  await page.locator('#login-password').fill('BioBrowserTest123!');
  await Promise.all([page.waitForURL('**/dashboard'), page.locator('#email-login-form button[type=submit]').click()]);
  await page.goto('/services/dm-automation');
}

test('AutoDM reference filters, reviewed switches, tools and responsive themes work', async ({ page }, info) => {
  const errors = [];
  const external = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('request', req => { if (/graph\.(facebook|instagram)\.com/.test(req.url())) external.push(req.url()); });
  await login(page);
  await expect(page.locator('#ad-sent')).toHaveText('18');
  const token = await page.locator('#auto').getAttribute('data-token');
  const studio = await (await page.request.get('/api/instagram/studio')).json();
  const prefix = 'Reference ';
  for (const [name, kind, words, publicReply, gate] of [
    ['Notion Creator OS Template', 'post', ['notion', 'os'], 'Check your inbox', 'follow'],
    ['Sponsorship Rate Card & Media Kit', 'dm', ['rate', 'media'], '', ''],
    ['Story AutoDM Checklist', 'story', ['yes', 'send'], '', ''],
    ['Desk Setup Guide', 'reel', ['gear', 'desk', 'mic'], 'Details in your inbox', 'follow'],
    ['Color Grading Resource', 'post', ['lut', 'color'], '', ''],
  ]) {
    const response = await page.request.post('/api/instagram/studio/rules', {
      headers: { 'X-CSRF-Token': token },
      data: { name: prefix + name, kind, scope: 'any', accountId: studio.accounts[0].id, keywords: words,
        matchType: 'exact', responseText: 'Here is the resource you requested.', delay: 0, publicReply, gate },
    });
    expect(response.status(), await response.text()).toBe(201);
  }
  await page.reload();
  await page.locator('#ad-search').fill(prefix);
  await expect(page.locator('.ad-row')).toHaveCount(5);
  await expect(page.getByRole('table')).toBeVisible();
  await expect(page.locator('#ad-health')).toContainText('Worker offline');
  await expect(page.locator('#ad-account-state')).toContainText('@ashastudio');
  await expect(page.locator('.ad-row').first()).toContainText('0');
  await expect(page.locator('.ad-row').first()).not.toContainText('CTR');
  const capture = async (width, name = 'overview') => {
    await page.setViewportSize({ width, height: 950 });
    await page.evaluate(() => document.fonts.ready);
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
    await expect(page.getByRole('columnheader', { name: 'Trigger & keywords', exact: true })).toHaveCount(1);
    if (width <= 768) {
      const bounds = await page.getByRole('switch').first().boundingBox();
      expect(bounds.width).toBeGreaterThanOrEqual(44);
      expect(bounds.height).toBeGreaterThanOrEqual(44);
      const overlaps = await page.locator('.ad-sections').evaluate(nav => {
        const boxes = [...nav.children].map(el => el.getBoundingClientRect());
        return boxes.slice(1).some((box, i) => box.left < boxes[i].right - 1);
      });
      expect(overlaps).toBe(false);
    }
    await page.screenshot({ path: info.outputPath(`${name}-${width}.png`), fullPage: true, animations: 'disabled' });
  };
  for (const width of [320, 360, 390, 768, 1366, 1440, 1920]) await capture(width);
  await page.setViewportSize({ width: 1440, height: 950 });
  await page.locator('#ad-comments').click();
  await expect(page.locator('.ad-row')).toHaveCount(2);
  const download = page.waitForEvent('download');
  await page.locator('#ad-export').click();
  const file = await download;
  expect(file.suggestedFilename()).toBe('automations.csv');
  const stream = await file.createReadStream();
  const parts = []; for await (const part of stream) parts.push(part);
  const csv = Buffer.concat(parts).toString();
  expect(csv).toContain('Notion Creator OS Template');
  expect(csv).not.toContain('Story AutoDM Checklist');
  await page.locator('#ad-home').click();
  await expect(page.locator('.ad-row')).toHaveCount(5);
  await page.locator('#ad-sort').selectOption('name');
  await expect(page.locator('.ad-row').first()).toContainText('Color Grading');
  await page.locator('#ad-status').selectOption('paused');
  await expect(page.locator('#ad-list')).toContainText('No matching automations');
  await page.getByRole('button', { name: 'Clear filters', exact: true }).click();
  const rule = page.locator('.ad-row').filter({ hasText: prefix + 'Notion Creator OS Template' });
  const review = rule.getByRole('switch');
  await expect(review).toHaveAttribute('aria-checked', 'false');
  await review.click();
  await expect(page.locator('#ad-title')).toHaveText('Review activation');
  await expect(page.locator('#ad-next')).toBeDisabled();
  await expect(page.locator('#ad-body')).toContainText(/Sending is off|worker offline/i);
  await page.keyboard.press('Escape');
  await expect(rule).toContainText('draft');
  const active = page.locator('.ad-row').filter({ has: page.getByRole('heading', { name: 'Studio', exact: true }) });
  await active.getByRole('switch').click();
  await expect(active).toContainText('paused');
  await expect(active.getByRole('button', { name: 'Copy Studio', exact: true })).toBeFocused();
  await page.reload();
  await expect(active).toContainText('paused');
  await page.locator('#ad-settings').click();
  await expect(page.locator('#ad-connections')).toContainText('Safety & delivery limits');
  await expect(page.locator('#ad-connections')).toContainText('@ashastudio');
  await page.locator('#ad-home').click();
  await page.locator('#ad-ask').fill('Reply GUIDE with my studio checklist');
  await page.locator('#ad-ask').press('Enter');
  await expect(page.locator('#ad-brief')).toHaveValue('Reply GUIDE with my studio checklist');
  await expect(page.locator('#ad-brief')).toBeFocused();
  await page.locator('#ad-basics').click();
  await expect(page.locator('#ad-extra')).toContainText('Start from a template');
  await page.locator('#ad-audience').click();
  await expect(page.locator('#ad-extra')).toContainText('No email replies yet');
  await page.locator('#ad-home').click();
  await page.locator('#theme-toggle').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  const ratios = await page.evaluate(() => {
    const lum = color => color.match(/[0-9.]+/g).slice(0, 3).map(Number).map(x => {
      x /= 255; return x <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4;
    }).reduce((n, x, i) => n + x * [.2126, .7152, .0722][i], 0);
    return [['.ad-row h3', '.ad-row'], ['#ad-sent', '.ad-stat'], ['#ad-home', '.main'], ['#ad-create', '#ad-create']].map(([a, b]) => {
      const text = document.querySelector(a), surface = document.querySelector(b);
      const x = lum(getComputedStyle(text).color), y = lum(getComputedStyle(surface).backgroundColor);
      return { a, ratio: (Math.max(x, y) + .05) / (Math.min(x, y) + .05) };
    });
  });
  for (const result of ratios) expect(result.ratio, result.a).toBeGreaterThanOrEqual(4.5);
  await capture(1440, 'dark');
  await capture(390, 'dark');
  await page.locator('#sidebarToggle').click();
  await expect(page.locator('#sidebar')).toBeVisible();
  await page.screenshot({ path: info.outputPath('mobile-navigation.png'), animations: 'disabled' });
  await page.keyboard.press('Escape');
  await expect(page.locator('#sidebarToggle')).toHaveAttribute('aria-expanded', 'false');
  expect(errors).toEqual([]);
  expect(external).toEqual([]);
});

test('AutoDM loading, retry and disconnected empty state remain usable', async ({ page }, info) => {
  await page.goto('/login');
  await page.locator('#login-email').fill('creator@bio.test');
  await page.locator('#login-password').fill('BioBrowserTest123!');
  await Promise.all([page.waitForURL('**/dashboard'), page.locator('#email-login-form button[type=submit]').click()]);
  let release;
  const pending = new Promise(resolve => { release = resolve; });
  await page.route('**/api/instagram/studio', async route => { await pending; await route.fulfill({ status: 503, json: { message: 'Synthetic service outage. Try again.' } }); });
  await page.goto('/services/dm-automation');
  await expect(page.locator('#ad-list')).toHaveAttribute('aria-busy', 'true');
  await expect(page.getByText('Loading your automations…')).toBeVisible();
  await page.screenshot({ path: info.outputPath('loading.png'), animations: 'disabled' });
  release();
  await expect(page.locator('#ad-error')).toContainText('Synthetic service outage');
  await expect(page.locator('#ad-list')).toHaveAttribute('aria-busy', 'false');
  await expect(page.locator('#ad-reload')).toBeVisible();
  await page.screenshot({ path: info.outputPath('error.png'), animations: 'disabled' });
  await page.unroute('**/api/instagram/studio');
  await page.locator('#ad-reload').click();
  await expect(page.getByRole('heading', { name: 'Create your first reply' })).toBeVisible();
  await expect(page.locator('#ad-account-state')).toHaveText('No account connected');
  await expect(page.getByRole('link', { name: 'Connect Instagram', exact: false }).first()).toBeVisible();
  await page.screenshot({ path: info.outputPath('empty.png'), animations: 'disabled' });
});
