const { test, expect } = require('@playwright/test');

let sessionCookies;
test.beforeAll(async ({ browser, baseURL }) => {
  const context = await browser.newContext();
  try {
    const page = await context.newPage();
    await page.goto(`${baseURL}/login`);
    await page.locator('input[name="email"]').fill('creator@bio.test');
    await page.locator('input[name="password"]').fill('BioBrowserTest123!');
    await Promise.all([page.waitForURL(/dashboard/), page.locator('form[action="/login"] button[type="submit"]').click()]);
    sessionCookies = await context.cookies();
  } finally {
    await context.close();
  }
});

for (const width of [320, 768, 1024, 1440]) {
  test(`creator can safely shorten and protect a link at ${width}px`, async ({ page, context }, info) => {
    await context.addCookies(sessionCookies);
    await page.setViewportSize({ width, height: 1000 });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto('/my-links');
    await expect(page.locator('#main-content')).toHaveCSS('opacity', '1');
    await expect(page.locator('#links-skeleton')).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: info.outputPath('shortener-initial.png'), fullPage: true });

    const destination = `https://example.org/creator-guide-${width}?utm_source=instagram#guide`;
    const input = page.locator('#shorten-form').getByLabel('Destination URL', { exact: true });
    const options = page.getByRole('button', { name: 'Link options', exact: true });
    await expect(options).toHaveAttribute('aria-expanded', 'false');
    await options.focus();
    await page.keyboard.press('Enter');
    await expect(options).toHaveAttribute('aria-expanded', 'true');
    await expect(page.getByLabel('Password (optional)', { exact: true })).toBeVisible();
    await input.fill(destination);
    await page.getByLabel('Custom slug (optional)').fill(`Guide-${width}`);
    await page.getByLabel('Password (optional)', { exact: true }).fill('browser-guide-pass');
    await page.getByLabel('Tags (comma-separated, optional)').fill('guide, Free');
    await page.getByLabel('Expires (optional)', { exact: true }).fill('2099-12-31T12:00');

    // Hold only the first local POST to inspect the real pending state.
    let release;
    let creationRequests = 0;
    page.on('request', request => {
      if (request.method() === 'POST' && new URL(request.url()).pathname === '/api/urls') creationRequests++;
    });
    const pending = new Promise(resolve => { release = resolve; });
    await page.route('**/api/urls', async route => {
      if (route.request().method() === 'POST') await pending;
      await route.continue();
    });
    const createdResponse = page.waitForResponse(response => response.request().method() === 'POST' && new URL(response.url()).pathname === '/api/urls');
    await page.getByRole('button', { name: 'SHORTEN NOW', exact: true }).click();
    await expect(page.locator('#shorten-btn')).toBeDisabled();
    await expect(page.locator('#shorten-form')).toHaveAttribute('aria-busy', 'true');
    await page.locator('#shorten-form').dispatchEvent('submit');
    release();
    const created = await createdResponse;
    expect(created.status()).toBe(201);
    const { link } = await created.json();
    expect(creationRequests).toBe(1);
    expect(link).toMatchObject({ shortId: `guide-${width}`, hasPassword: true, tags: ['guide', 'free'] });
    expect(link.expiresAt).toBeTruthy();
    await expect(page.locator('#result-banner')).toBeVisible();
    await expect(page.locator('#result-text')).toHaveText(link.shortUrl);
    await expect(page.locator('#shorten-btn')).toBeEnabled();
    await expect(page.locator('#shorten-form')).toHaveAttribute('aria-busy', 'false');
    await expect(page.getByLabel('Password (optional)', { exact: true })).toHaveValue('');
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.locator('#copy-result-btn').click();
    await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(link.shortUrl);
    await expect(page.locator('#toast')).toBeVisible();
    await expect(page.locator('#toast')).toHaveText('Short link copied!');

    // A public visitor sees the password gate without an account.
    const visitor = await context.browser().newContext();
    const publicPage = await visitor.newPage();
    await publicPage.goto(link.shortUrl);
    await expect(publicPage.locator('input[type="password"]')).toBeVisible();
    await visitor.close();

    await input.fill(destination);
    await page.locator('#shorten-btn').click();
    await expect(page.locator('#duplicate-banner')).toBeVisible();
    const forcedResponse = page.waitForResponse(response => response.request().method() === 'POST' && new URL(response.url()).pathname === '/api/urls');
    await page.getByRole('button', { name: 'Create anyway', exact: true }).click();
    const forced = await forcedResponse;
    expect(forced.status()).toBe(201);
    expect((await forced.json()).link.shortId).not.toBe(link.shortId);

    // A server error stays inline and keeps the destination available to edit.
    await input.fill(`https://example.org/conflict-${width}`);
    await page.getByLabel('Custom slug (optional)').fill(`guide-${width}`);
    await page.locator('#shorten-btn').click();
    await expect(page.locator('#shorten-error')).toBeVisible();
    await expect(page.locator('#shorten-error')).toContainText('already taken');
    await expect(page.locator('#toast')).not.toHaveClass(/visible/);
    await expect(input).toHaveValue(`https://example.org/conflict-${width}`);
    await expect(page.locator('#shorten-btn')).toBeEnabled();
    await page.locator('#shorten-section').scrollIntoViewIfNeeded();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: info.outputPath('shortener-verified.png'), fullPage: true });
    expect(errors).toEqual([]);
  });
}
