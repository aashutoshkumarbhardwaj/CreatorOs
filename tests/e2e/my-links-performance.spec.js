const { test, expect } = require('@playwright/test');

test('My Links defers link search data and uses the existing QR endpoint on demand', async ({ page }) => {
  const listRequests = [];
  const qrRequests = [];
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  page.on('request', request => {
    const url = new URL(request.url());
    if (request.method() === 'GET' && url.pathname === '/api/urls') listRequests.push(request.url());
    if (url.pathname.startsWith('/api/urls/qr/')) qrRequests.push(request.url());
  });

  await page.goto('/login');
  await page.locator('input[name="email"]').fill('creator@bio.test');
  await page.locator('input[name="password"]').fill('BioBrowserTest123!');
  await Promise.all([
    page.waitForURL(/dashboard/),
    page.locator('form[action="/login"] button[type="submit"]').click(),
  ]);

  // Ignore authenticated dashboard/search requests made during login.
  listRequests.length = 0;
  await page.goto('/my-links');
  await expect(page.getByRole('heading', { name: /Titli URL Shortener/ })).toBeVisible();
  await expect.poll(() => listRequests.length).toBe(1);
  expect(qrRequests).toEqual([]);

  // Global search should fetch links only after the user starts searching.
  await page.locator('#search-links-input').fill('performance');
  await expect.poll(() => listRequests.length).toBe(2);
  await expect(page.locator('#global-search-results')).toBeVisible();

  const created = page.waitForResponse(response => response.url().includes('/api/urls') && response.request().method() === 'POST');
  await page.locator('#redirect-url').fill('https://example.org/performance-check');
  await page.getByRole('button', { name: 'SHORTEN NOW' }).click();
  expect((await created).ok()).toBe(true);
  await expect(page.locator('.link-card')).toHaveCount(1);
  await page.locator('.link-card .qr-btn-link').click();
  await expect(page.locator('#qrModal')).toHaveAttribute('style', /display:\s*flex/);
  await expect(page.locator('#qrPreview svg')).toBeVisible();
  expect(qrRequests).toHaveLength(1);
  expect(listRequests).toHaveLength(2);
  expect(pageErrors).toEqual([]);
});
