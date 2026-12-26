const { test, expect } = require('@playwright/test');
const fs = require('node:fs/promises');

let session;
test.beforeAll(async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL });
  const page = await context.newPage();
  await page.goto('/login');
  await page.locator('input[name=email]').fill('creator@bio.test');
  await page.locator('input[name=password]').fill('BioBrowserTest123!');
  await Promise.all([page.waitForURL(/dashboard/), page.locator('form[action="/login"] button[type=submit]').click()]);
  session = await context.cookies();
  await context.close();
});

test('Titli creates, tracks and exports one saved link in both modes', async ({ page, context, baseURL }, info) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await context.addCookies(session);
  await page.goto('/services/url-shortener');
  const input = page.getByLabel('Destination URL', { exact: true });
  const create = page.getByRole('button', { name: 'Create short link' });
  const result = page.locator('#titli-link');
  const destination = 'https://example.org/titli?ref=feed&utm_source=old#read';
  await input.fill('http://localhost/private');
  await create.click();
  await expect(page.locator('#titli-error')).toContainText('private');
  await expect(input).toHaveValue('http://localhost/private');
  await page.screenshot({ path: info.outputPath('error.png'), fullPage: true });
  await input.fill(destination);
  await page.locator('summary').filter({ hasText: 'Add tracking' }).press('Enter');
  await page.getByLabel('Source', { exact: true }).fill('instagram');
  await page.getByLabel('Medium', { exact: true }).fill('story');
  await page.getByLabel('Campaign', { exact: true }).fill('spring sale');
  const target = 'https://example.org/titli?ref=feed&utm_source=instagram&utm_medium=story&utm_campaign=spring+sale#read';
  await expect(page.locator('#titli-preview-text')).toHaveText(target);
  await page.getByRole('radio', { name: 'Short link' }).press('ArrowRight');
  await expect(page.getByRole('radio', { name: 'QR code' })).toBeChecked();
  await expect(input).toHaveValue(destination);
  await page.locator('#titli-alias summary').click();
  await page.getByLabel('Custom alias').fill('Titli-Launch');
  await page.screenshot({ path: info.outputPath('tracking.png'), fullPage: true });

  let count = 0;
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  await page.route('**/api/urls', async route => {
    if (route.request().method() === 'POST') {
      count++;
      await gate;
    }
    await route.continue();
  });
  await page.getByRole('button', { name: 'Create QR code' }).click();
  await expect(page.locator('#titli-submit')).toBeDisabled();
  await page.locator('#titli-form').dispatchEvent('submit');
  release();
  const shortUrl = baseURL + '/u/titli-launch';
  await expect(result).toHaveText(shortUrl);
  expect(count).toBe(1);
  await expect(page.locator('#qr-img')).toBeVisible();
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.getByRole('button', { name: 'Copy link' }).click();
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(shortUrl);
  await page.getByText('Customize colors').click();
  await page.locator('#fg-color-picker').fill('#ffffff');
  await page.getByRole('button', { name: 'Save colors' }).click();
  await expect(page.locator('#titli-qr-status')).toContainText('darker');
  await page.getByRole('button', { name: 'Blue on white' }).click();
  await expect(page.locator('#fg-color-picker')).toHaveValue('#194b99');
  await page.locator('#fg-color-picker').fill('#123456');
  await page.getByRole('button', { name: 'Save colors' }).click();
  await expect(page.locator('#titli-qr-status')).toBeEmpty();
  for (const type of ['png', 'svg']) {
    const download = page.waitForEvent('download');
    await page.locator('#download-' + type).click();
    const file = await download;
    expect(file.suggestedFilename()).toMatch(new RegExp(type + '$'));
    await file.saveAs(info.outputPath('titli.' + type));
    const bytes = await fs.readFile(await file.path());
    if (type === 'png') expect(bytes.subarray(1, 4).toString()).toBe('PNG');
    else expect(bytes.toString()).toContain('#123456');
  }
  await page.screenshot({ path: info.outputPath('qr.png'), fullPage: true });
  const redirect = await page.request.get('/u/titli-launch', { maxRedirects: 0 });
  expect(redirect.headers().location).toBe(target);
  const metrics = await page.request.get('/api/urls/analytics/titli-launch');
  expect((await metrics.json()).totalClicks).toBe(1);

  for (const width of [320, 390, 768, 1024]) {
    await page.setViewportSize({ width, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByText('Create another', { exact: true }).filter({ visible: true }).click();
  await input.fill(target);
  await create.click();
  await page.getByRole('button', { name: 'Use existing' }).click();
  await expect(result).toHaveText(shortUrl);
  await expect(page.locator('#qr-img')).toBeHidden();
  await page.route('**/api/urls/qr/titli-launch?*', route => route.abort(), { times: 1 });
  await page.getByRole('button', { name: 'Show QR code' }).click();
  await page.getByRole('button', { name: 'Retry preview' }).click();
  await expect(page.locator('#qr-img')).toBeVisible();
  await page.screenshot({ path: info.outputPath('mobile-qr.png'), fullPage: true });
  await page.locator('#titli-new').click();
  await input.fill(target);
  await create.click();
  await page.locator('#titli-force').click();
  await expect(result).toBeVisible();
  await expect(result).not.toHaveText(shortUrl);
  await page.reload();
  await page.getByRole('button', { name: 'Toggle Theme' }).click();
  await input.fill('https://example.org/titli-mobile');
  await page.locator('#titli-tracking summary').click();
  await page.getByLabel('Campaign', { exact: true }).fill('clear this');
  await page.getByRole('button', { name: 'Clear tracking' }).click();
  await expect(page.getByLabel('Campaign', { exact: true })).toHaveValue('');
  await page.locator('#titli-tracking summary').click();
  await page.locator('#titli-alias summary').click();
  await page.locator('#titli-settings summary').click();
  await page.getByLabel('Custom alias').fill('titli-mobile');
  await page.getByLabel('Password', { exact: true }).fill('test-pass');
  await page.getByLabel('Expires at').fill('2099-01-01T12:00');
  await page.screenshot({ path: info.outputPath('mobile-dark.png'), fullPage: true });
  await create.click();
  await expect(result).toHaveText(baseURL + '/u/titli-mobile');
  await expect(page.locator('#titli-saved')).toContainText('Password required');
  await expect(page.locator('#titli-saved')).toContainText('Expires');
  await expect(page.locator('#titli-target')).toHaveText('https://example.org/titli-mobile');
  const listed = await page.request.get('/api/urls?search=titli-launch');
  expect((await listed.json()).links[0]).toMatchObject({ redirectUrl: target, qrFgColor: '#123456' });
  expect(errors).toEqual([]);
});

test('beta aliases keep selected keywords, numbers and emoji across sharing and QR export', async ({ page, context, baseURL }, info) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await context.addCookies(session);
  await page.goto('/services/url-shortener');
  await page.getByLabel('Destination URL', { exact: true }).fill('https://example.org/travel-beta?ref=ig#top');
  await page.locator('.titli-modes label').last().click();
  await page.locator('#titli-alias summary').press('Enter');
  const alias = page.getByLabel('Custom alias', { exact: true });
  await page.getByRole('button', { name: '007', exact: true }).click();
  await expect(alias).toHaveValue('007');
  await page.getByRole('button', { name: 'More ideas' }).click();
  await page.getByRole('button', { name: '777', exact: true }).click();
  await expect(alias).toHaveValue('777');
  await alias.fill('bad/alias');
  await expect(alias).toHaveAttribute('aria-invalid', 'true');
  const requests = [];
  page.on('request', request => {
    if (request.method() === 'POST') requests.push(request);
  });
  const picker = page.locator('#photo-file');
  await picker.setInputFiles({ name: 'bad.png', mimeType: 'image/png', buffer: Buffer.from('not an image') });
  await expect(page.locator('#photo-status')).toContainText('Could not read');
  const file = await require('sharp')(Buffer.from(`
    <svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800">
      <defs><linearGradient id="sky" x2="0" y2="1"><stop stop-color="#533ea5"/><stop offset=".64" stop-color="#fe7d4d"/><stop offset="1" stop-color="#ffda72"/></linearGradient></defs>
      <rect width="1200" height="800" fill="url(#sky)"/>
      <circle cx="590" cy="330" r="170" fill="#fff5af"/>
      <path fill="#bb4564" d="M0 430L390 310 710 530 920 290 1200 490V800H0Z"/>
      <path fill="#463272" d="M0 240L300 400 520 580 800 380 1200 530V800H0Z"/>
      <path fill="#162148" d="M0 590L430 690 820 460 1200 360V800H0Z"/>
    </svg>`)).png().toBuffer();
  await picker.setInputFiles({ name: 'Private.png', mimeType: 'image/png', buffer: file });
  await expect(page.locator('#photo-crop')).toBeVisible();
  await expect(alias).toHaveValue('bad/alias');
  await alias.fill('Travel 007');
  await page.getByLabel('Find an emoji').fill('travel');
  await page.getByRole('button', { name: /Add plane/ }).click();
  await expect(page.locator('#alias-feedback')).toContainText('/u/travel-007✈️');
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await page.screenshot({ path: info.outputPath('alias-desktop.png'), fullPage: true, animations: 'disabled' });
  await page.setViewportSize({ width: 360, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await expect(page.locator('.sidebar')).toHaveCSS('visibility', 'hidden');
  await page.screenshot({ path: info.outputPath('alias-mobile.png'), fullPage: true, animations: 'disabled' });
  expect(requests).toHaveLength(0);
  await page.getByRole('button', { name: 'Create QR code' }).click();
  const readable = baseURL + '/u/travel-007✈️';
  const encoded = new URL(readable).href;
  await expect(page.locator('#titli-link')).toHaveText(readable);
  await expect(page.locator('#photo-code')).toBeVisible();
  await expect(page.locator('#qr-img')).toBeHidden();
  expect(requests).toHaveLength(1);
  expect(requests[0].postData()).not.toMatch(/private|\.png|image\/png/i);
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  for (const [name, expected] of [['Copy link', readable], ['Copy encoded link', encoded]]) {
    await page.getByRole('button', { name, exact: true }).click();
    await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(expected);
    const visit = await page.request.get(expected, { maxRedirects: 0 });
    expect(visit.headers().location).toBe('https://example.org/travel-beta?ref=ig#top');
  }
  const download = page.waitForEvent('download');
  await page.getByRole('link', { name: 'Download photo QR' }).click();
  const photoPath = info.outputPath('alias-qr.png');
  await (await download).saveAs(photoPath);
  const { data, info: dimensions } = await require('sharp')(photoPath).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  expect(require('jsqr')(new Uint8ClampedArray(data), dimensions.width, dimensions.height)?.data).toBe(encoded);
  // Exercise a shorter public example without publishing a link or contacting its destination.
  const demo = await page.evaluate(async () => {
    const { photoQr } = await import('/js/titli-photo-qr.js');
    return photoQr(document.querySelector('#photo-crop'), 'https://example.org/', false);
  });
  expect(demo).toBeTruthy();
  await fs.writeFile(info.outputPath('photo-qr-demo.png'), Buffer.from(demo.split(',')[1], 'base64'));
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await page.screenshot({ path: info.outputPath('photo-result.png'), fullPage: true, animations: 'disabled' });
  await page.setViewportSize({ width: 360, height: 844 });
  await page.getByLabel('Stronger contrast').check();
  await expect(page.locator('#photo-code')).toBeVisible();
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await page.screenshot({ path: info.outputPath('alias-result.png'), fullPage: true, animations: 'disabled' });
  await page.getByRole('button', { name: 'Remove photo' }).click();
  await expect(page.locator('#qr-img')).toBeVisible();
  await page.locator('#titli-new').click();
  await expect(alias).toHaveValue('');
  await expect(page.locator('#photo-controls')).toBeHidden();
  await page.goto('/my-links');
  await expect(page.locator('.link-short').filter({ hasText: readable })).toBeVisible();
  expect(errors).toEqual([]);
});
