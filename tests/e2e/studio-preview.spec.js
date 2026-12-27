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
    await expect(picker).toBeHidden();
    await expect(trigger).toBeFocused();
  }
  await page.locator('#bio-nav [data-section=blocks]').click();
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
  await page.locator('#bio-nav [data-section=templates]').click();
  await page.locator('.bio-template-card[data-template-id="social-spectrum"] button').filter({ hasText:/^Preview$/ }).click();
  await checkCenter(page, dialog);
  await expect(frame).toHaveCSS('width', '390px');
  await expect(page.locator('#expand-preview')).toBeVisible();
  const renderedLayout = await page.frameLocator('#large-preview').locator('.bio-profile .bio-socials').evaluate(element => ({
    direction: getComputedStyle(element).flexDirection,
    links: getComputedStyle(element.closest('.bio-page').querySelector('.bio-blocks')).gridTemplateColumns,
    linkSpan: getComputedStyle(element.closest('.bio-page').querySelector('.bio-block-link')).gridColumnEnd,
  }));
  expect(renderedLayout.direction).toBe('row');
  expect(renderedLayout.linkSpan).toBe('-1');
  const compactBox = await dialog.boundingBox();
  expect(compactBox.width).toBeLessThanOrEqual(760);
  await page.screenshot({ path: info.outputPath('template-compact.png') });
  await page.locator('#expand-preview').click();
  await expect(page.locator('#expand-preview')).toBeHidden();
  expect((await dialog.boundingBox()).width).toBeGreaterThan(compactBox.width);
  await page.keyboard.press('Escape');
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
  await page.locator('.bio-template-card button').filter({ hasText:/^My content$/ }).first().click();
  await expect(page.locator('#apply-preview-template')).toBeVisible();
  await expect(frame).toHaveCSS('width', '390px');
  await expect(page.locator('#expand-preview')).toBeVisible();
  for (const width of [768, 390, 320]) {
    await page.setViewportSize({ width, height: 790 });
    await dialog.locator('[data-width=tablet]').click();
    await expect(frame).toHaveCSS('width', '768px', { timeout: 2500 });
    await dialog.locator('[data-width=desktop]').click();
    await expect(frame).toHaveCSS('width', '1280px');
    await expect.poll(async () => (await frame.boundingBox()).width).toBeLessThanOrEqual(width + 1);
    await dialog.locator('[data-width=wide]').click();
    await expect.poll(async () => (await frame.contentFrame().locator('html').evaluate(el => el.clientWidth))).toBe(await dialog.locator('.preview-canvas').evaluate(el => el.clientWidth));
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


test('Smart Bio keeps horizontal account icons across all themes at phone, tablet and desktop widths', async ({ page }, info) => {
  const registry = require('../../public/js/bio-registry');
  const renderer = require('../../public/js/bio-renderer');
  const { snapshot } = require('../../utils/smartBioValidation');
  const profile = {
    name: 'Taylor Reed',
    bio: 'Designer, speaker and educator. Find my latest projects and essays below.',
    socials: ['instagram.com', 'x.com', 'medium.com', 'snapchat.com', 'threads.net', 'example.org']
      .map((host, index) => ({ id: 'test-social-' + index, url: 'https://' + host + '/creator' })),
  };
  await page.route('https://fonts.googleapis.com/**', route => route.fulfill({ contentType: 'text/css', body: '' }));
  await page.route('**/creator-preview-fixture', route => route.fulfill({ body: '<body></body>', contentType: 'text/html' }));
  await page.goto('/creator-preview-fixture');
  const invalid = [];
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    for (const theme of registry.templates) {
      const content = snapshot.parse({ profile, templateId: theme.id });
      const html = renderer.previewDocument(content, { username: 'taylor' });
      await page.setContent(html, { waitUntil: 'load' });
      const issues = await page.evaluate(() => {
        const rows = [...document.querySelectorAll('.bio-profile .bio-socials a')];
        const problems = [];
        if (document.documentElement.scrollWidth > window.innerWidth + 1) problems.push('overflow');
        if (rows.length !== 6 || rows.some(row => !row.getAttribute('title') || !row.querySelector('svg') || row.querySelector('svg text') || row.getBoundingClientRect().width < 32 || getComputedStyle(row).visibility !== 'visible')) problems.push('missing account');
        if (new Set(rows.map(row => Math.round(row.getBoundingClientRect().top))).size > 2) problems.push('excess icon rows');
        const name = document.querySelector('.bio-profile h1').getBoundingClientRect();
        const avatar = document.querySelector('.bio-avatar').getBoundingClientRect();
        if (Math.abs(name.left + name.width / 2 - avatar.left - avatar.width / 2) > 1) problems.push('alignment');
        const footer = document.querySelector('.bio-footer').getBoundingClientRect();
        if (footer.bottom > innerHeight + 1 || footer.bottom < innerHeight - 80) problems.push('footer');
        return problems;
      });
      if (issues.length) invalid.push({ width, theme: theme.id, issues });
      if (theme === registry.templates[0] && [390,1440].includes(width)) await page.screenshot({ path: info.outputPath('profile-' + width + '.png'), fullPage:true });
    }
  }
  expect(invalid).toEqual([]);
});
