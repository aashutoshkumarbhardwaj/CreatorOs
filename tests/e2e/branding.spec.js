const { test, expect } = require('@playwright/test');
const { BRAND } = require('../../utils/brand');

async function checkLogo(page, selector) {
  const image = page.locator(selector);
  await expect(image).toBeVisible();
  await image.evaluate(img => img.decode());
  await expect(image).toHaveAttribute('src', BRAND.logo);
  const box = await image.boundingBox();
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(page.viewportSize().width);
  expect(box.width / box.height).toBeCloseTo(746 / 153, 1);
}

test('public branding, browser icons and install assets load locally', async ({ page, request }, info) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto('/');
  await page.screenshot({ path: info.outputPath('landing-mobile.png') });
  await checkLogo(page, '.nav-brand-logo');
  await checkLogo(page, '.footer-logo');
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute('content', BRAND.ogImage);
  const links = await page.locator('link[rel=icon], link[rel=apple-touch-icon]').evaluateAll(
    nodes => nodes.map(node => node.getAttribute('href'))
  );
  expect(links).toEqual(expect.arrayContaining([BRAND.icon, BRAND.iconDark, BRAND.faviconIco, BRAND.appleTouchIcon]));
  const manifest = await (await request.get(BRAND.manifest)).json();
  expect(manifest.icons.map(icon => icon.src)).toEqual([BRAND.android192, BRAND.android512]);
  for (const url of [...links, ...manifest.icons.map(icon => icon.src), new URL(BRAND.ogImage).pathname]) {
    const response = await request.get(url);
    expect(response.ok(), url).toBe(true);
    expect(response.headers()['content-type'], url).toMatch(/^image\//);
  }
  for (const path of ['/signup', '/forgot-password', '/login']) {
    await page.goto(path);
    await checkLogo(page, '.brand-badge-logo');
  }
});

test('the sidebar follows the app theme and switches to the compact icon', async ({ page }, info) => {
  await page.addInitScript(() => localStorage.setItem('creatorosMotion', 'false'));
  await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' });
  await page.goto('/login');
  await page.locator('[name=email]').fill('creator@bio.test');
  await page.locator('[name=password]').fill('BioBrowserTest123!');
  await page.locator('form[action="/login"] button[type=submit]').click();
  await page.waitForURL('**/dashboard');
  const logo = page.locator('.sidebar .brand-logo');
  const icon = page.locator('.sidebar .brand-mark img');
  const toggle = page.locator('#sidebarToggle');
  await checkLogo(page, '.sidebar .brand-logo');
  await expect(icon).toBeHidden();
  await expect(logo).toHaveCSS('content', 'normal');
  await page.screenshot({ path: info.outputPath('dashboard-light.png') });
  await page.locator('#theme-toggle').click();
  await expect(logo).toHaveCSS('content', /wordmark-dark\.svg/);
  await page.screenshot({ path: info.outputPath('dashboard-dark.png') });
  await toggle.click();
  await expect(logo).toBeHidden();
  await expect(icon).toBeVisible();
  await expect(icon).toHaveCSS('content', /icon-dark\.svg/);
  await page.screenshot({ path: info.outputPath('collapsed-dark.png'), animations: 'disabled' });
  await toggle.click();
  await page.locator('#theme-toggle').click();
  await toggle.click();
  await expect(icon).toHaveCSS('content', 'normal');
  await expect(icon).toHaveAttribute('src', BRAND.icon);
  await toggle.click();
  await page.setViewportSize({ width: 390, height: 844 });
  await toggle.click();
  await expect(logo).toBeInViewport();
  await checkLogo(page, '.sidebar .brand-logo');
  await page.screenshot({ path: info.outputPath('dashboard-mobile.png') });
  await page.goto('/profile');
  await checkLogo(page, '.brand-logo');
  await page.goto('/bio');
  await checkLogo(page, '.bio-wordmark img');
});
