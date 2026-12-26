const { test, expect } = require('@playwright/test');

async function login(page) {
  await page.goto('/login');
  await page.locator('input[name="email"]').fill('creator@bio.test');
  await page.locator('input[name="password"]').fill('BioBrowserTest123!');
  await Promise.all([page.waitForURL(/dashboard/), page.locator('form[action="/login"] button[type="submit"]').click()]);
  await page.goto('/bio');
}

async function checkCenter(page, dialog) {
  await expect(dialog).toBeVisible();
  const { width, height } = page.viewportSize();
  const box = await dialog.boundingBox();
  expect(Math.abs(box.x + box.width / 2 - width / 2)).toBeLessThan(2);
  expect(Math.abs(box.y + box.height / 2 - height / 2)).toBeLessThan(2);
  expect(box.width).toBeLessThanOrEqual(width);
  expect(box.height).toBeLessThanOrEqual(height);
  expect(await dialog.evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true);
}

test('social and block pickers center at every screen size', async ({ page }, info) => {
  await login(page);
  for (const width of [1440, 390, 360, 768, 1366, 1920, 320]) {
    await page.setViewportSize({ width, height: 820 });
    const trigger = page.locator('#add-social');
    await trigger.click();
    const picker = page.locator('#social-picker');
    const search = page.locator('#social-search');
    await checkCenter(page, picker);
    await expect(search).toBeFocused();
    await page.screenshot({ path: info.outputPath('accounts-' + width + '.png') });
    await search.fill('unknown platform');
    await expect(page.locator('#social-no-results')).toBeVisible();
    await search.fill('instag');
    await search.press('Enter');
    await expect(page.locator('#social-handle')).toBeFocused();
    await checkCenter(page, picker);
    await page.locator('#social-picker-back').click();
    await expect(search).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(trigger).toBeFocused();
  }
  await page.locator('[data-go="blocks"]').first().click();
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 820 });
    await page.locator('#add-block').click();
    await checkCenter(page, page.locator('#block-picker'));
    await expect(page.locator('#block-search')).toBeFocused();
    await page.keyboard.press('Escape');
  }
});

test('draft and template previews can switch devices without changing the draft', async ({ page }, info) => {
  await login(page);
  const dialog = page.locator('#preview-dialog');
  const frame = page.locator('#large-preview');
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.locator('#fullscreen-preview').click();
  await checkCenter(page, dialog);
  await expect(page.locator('#apply-preview-template')).toBeHidden();
  await expect(frame).toHaveCSS('width', '1440px');
  await page.screenshot({ path: info.outputPath('expand.png') });
  await dialog.locator('[data-width=phone]').click();
  await expect(frame).toHaveCSS('width', '390px');
  await page.screenshot({ path: info.outputPath('phone.png') });
  await page.keyboard.press('Escape');
  await page.locator('#bio-nav [data-section=templates]').click();
  await page.locator('.bio-template-card button').filter({ hasText:/^Preview$/ }).first().click();
  await expect(page.locator('#apply-preview-template')).toBeVisible();
  await expect(frame).toHaveCSS('width', '390px');
  for (const width of [768, 390, 320]) {
    await page.setViewportSize({ width, height: 790 });
    await dialog.locator('[data-width=tablet]').click();
    await expect(frame).toHaveCSS('width', '768px');
    await dialog.locator('[data-width=desktop]').click();
    await expect(frame).toHaveCSS('width', '1280px');
    await expect.poll(async () => (await frame.boundingBox()).width).toBeLessThanOrEqual(width + 1);
    await dialog.locator('[data-width=wide]').click();
    await expect(frame).toHaveCSS('width', width + 'px');
    await expect(dialog).toBeVisible();
    expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    await page.screenshot({ path: info.outputPath('template-' + width + '.png') });
  }
  await page.keyboard.press('Escape');
  await page.locator('#mobile-preview').click();
  await expect(page.locator('#apply-preview-template')).toBeHidden();
  await expect(dialog.locator('[data-width=wide]')).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Escape');
});
