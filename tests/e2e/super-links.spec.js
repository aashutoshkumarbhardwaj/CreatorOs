const { test, expect } = require('@playwright/test');

let session;
test.beforeAll(async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL });
  const page = await context.newPage();
  await page.goto('/login');
  await page.locator('[name=email]').fill('creator@bio.test');
  await page.locator('[name=password]').fill('BioBrowserTest123!');
  await Promise.all([page.waitForURL('**/dashboard'), page.locator('form[action="/login"] button[type=submit]').click()]);
  session = await context.cookies();
  await context.close();
});

test('shortener saves Super Link and My Links can disable it after reload', async ({ page, context, browser, baseURL }, info) => {
  await context.addCookies(session);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/services/url-shortener');
  const url = 'https://www.youtube.com/watch?v=abcdefghijk&t=15#chapter';
  await page.getByLabel('Destination URL', { exact: true }).fill(url);
  await page.locator('#titli-super-link').check();
  await page.getByRole('button', { name: 'Create short link', exact: true }).click();
  const result = page.locator('#titli-link');
  await expect(result).toBeVisible();
  const short = new URL(await result.getAttribute('href')).pathname;
  await page.screenshot({ path: info.outputPath('shortener-super-link-1440.png'), fullPage: true });
  const android = await browser.newContext({ baseURL, userAgent: 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36', viewport: { width: 390, height: 844 } });
  const visitor = await android.newPage();
  await visitor.goto(short);
  await expect(visitor.locator('#open-app')).toHaveAttribute('href', new RegExp('^intent:.*package=com.google.android.youtube;'));
  await expect(visitor.locator('#continue-web')).toHaveAttribute('href', url);
  expect(await visitor.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await visitor.screenshot({ path: info.outputPath('app-handoff-390.png'), fullPage: true });
  await android.route('https://**youtube.com/**', route => route.fulfill({ contentType: 'text/html', body: '<h1>Exact video destination</h1>' }));
  await visitor.locator('#continue-web').click();
  await expect(visitor).toHaveURL(url);
  await expect(visitor.getByRole('heading')).toHaveText('Exact video destination');
  await android.close();
  await page.goto('/my-links');
  const id = decodeURIComponent(short.split('/').at(-1));
  await page.locator('.edit-btn[data-id="' + id + '"]').click();
  await expect(page.locator('#edit-super-link')).toBeChecked();
  await page.locator('#edit-super-link').uncheck();
  const saved = page.waitForResponse(response => response.request().method() === 'PATCH' && response.url().endsWith('/api/urls/' + encodeURIComponent(id)));
  await page.locator('#edit-form button[type=submit]').click();
  expect((await saved).ok()).toBe(true);
  await page.reload();
  await page.locator('.edit-btn[data-id="' + id + '"]').click();
  await expect(page.locator('#edit-super-link')).not.toBeChecked();
  await page.locator('#edit-modal-close').click();
  expect(errors).toEqual([]);
});

test('draft icons open exact destinations and expanded previews retain phone width', async ({ page, context, browser, baseURL }, info) => {
  await context.addCookies(session);
  await page.route('https://fonts.googleapis.com/**', route => route.fulfill({ contentType: 'text/css', body: '' }));
  const csrf = session.find(cookie => cookie.name === '_csrf').value;
  const created = await page.request.post('/bio/api/page', { headers: { 'x-csrf-token': csrf }, data: {
    username: 'super-preview', content: { profile: { name: 'Preview Studio', socialsConfigured: true, socials: [{ id: 'social-test', url: 'https://instagram.com/preview.studio/?ref=bio#work' }] }, blocks: [
      { id: 'video-test', type: 'link', content: { title: 'Watch my video', url: 'https://youtube.com/watch?v=abcdefghijk&t=20#chapter' } },
    ] },
  } });
  expect(created.status()).toBe(201);
  const bio = (await created.json()).data;
  await page.goto('/bio?page=' + bio.id);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.locator('#bio-super-link').check();
  await expect(page.locator('#save-status')).toHaveText('Saved');
  await page.reload();
  await expect(page.locator('#bio-super-link')).toBeChecked();
  const url = bio.draft.profile.socials[0].url;
  await context.route('https://instagram.com/**', route => route.fulfill({ contentType: 'text/html', body: '<h1>Exact profile destination</h1>' }));
  const popupPromise = context.waitForEvent('page');
  await page.frameLocator('#live-preview').locator('.bio-social').first().click();
  const popup = await popupPromise;
  await expect(popup).toHaveURL(url);
  await expect(popup.getByRole('heading')).toHaveText('Exact profile destination');
  await popup.close();
  await expect(page).toHaveURL(new RegExp('/bio\\?page=' + bio.id));
  await page.locator('#fullscreen-preview').click();
  const dialog = page.locator('#preview-dialog');
  for (const width of [1440, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    await dialog.locator('[data-width=wide]').click();
    await expect(page.locator('#large-preview')).toHaveCSS('width', '390px');
    expect((await page.locator('#large-preview').boundingBox()).width).toBeLessThanOrEqual(width);
    await page.screenshot({ path: info.outputPath('phone-fullscreen-' + width + '.png') });
  }
  await page.keyboard.press('Escape');
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.locator('#publish').click();
  await expect(page.locator('#publishing-status')).toHaveText('Published');
  const visitorContext = await browser.newContext({ baseURL, userAgent: 'iPhone', viewport: { width: 390, height: 844 } });
  const visitor = await visitorContext.newPage();
  await visitor.goto('/b/super-preview');
  await visitor.locator('.bio-social').first().click();
  await expect(visitor.locator('#open-app')).toHaveAttribute('href', url);
  await expect(visitor.locator('#continue-web')).toHaveAttribute('href', url);
  await visitorContext.close();
  await page.goto('/bio/preview?page=' + bio.id);
  await expect(page.locator('.preview-canvas iframe')).toHaveCSS('width', '390px');
  await expect(page.frameLocator('iframe').locator('.bio-social').first()).toHaveAttribute('href', url);
  expect(errors).toEqual([]);
});
