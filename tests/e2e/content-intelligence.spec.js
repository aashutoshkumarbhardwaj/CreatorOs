const { test, expect } = require('@playwright/test');

test('brand voice persists across Content OS and caption studio at desktop and mobile widths', async ({ page }, info) => {
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  await page.goto('/login');
  await page.locator('input[name="email"]').fill('creator@bio.test');
  await page.locator('input[name="password"]').fill('BioBrowserTest123!');
  await Promise.all([page.waitForURL(/dashboard/), page.locator('form[action="/login"] button[type="submit"]').click()]);

  await page.goto('/services/content-os');
  await page.locator('.os-tab-btn[data-tab="ai"]').click();
  await page.locator('#brand-profile-manager summary').click();
  await page.locator('#content-brand-profile-form [name="name"]').fill('Study Creator Voice');
  await page.locator('#content-brand-profile-form [name="niche"]').fill('Study skills');
  await page.locator('#content-brand-profile-form [name="targetAudience"]').fill('Indian college students');
  await page.locator('#content-brand-profile-form [name="tone"]').fill('Warm, practical and concise');
  await page.locator('#content-brand-profile-form [name="sampleCaption"]').fill('One small study habit at a time.');
  await page.locator('#content-brand-profile-form button[type="submit"]').click();
  await expect(page.locator('#content-profile-status')).toContainText('saved and selected');
  const profileLabel = await page.locator('#content-brand-profile-select option:checked').textContent();
  expect(profileLabel).toContain('Study Creator Voice');
  await page.screenshot({ path: info.outputPath('content-intelligence-brand-profile.png'), fullPage: true });

  await page.reload();
  await page.locator('.os-tab-btn[data-tab="ai"]').click();
  await expect(page.locator('#content-brand-profile-select')).toContainText('Study Creator Voice');
  await page.goto('/suggestions');
  await page.locator('#studioAdvanced summary').click();
  await expect(page.locator('#brandProfileSelect')).toContainText('Study Creator Voice');
  const profileOption = page.locator('#brandProfileSelect option').filter({ hasText: 'Study Creator Voice' });
  await page.locator('#brandProfileSelect').selectOption(await profileOption.getAttribute('value'));
  await page.locator('#topicInput').fill('A simple weekly revision plan for exams');
  const generationResponse = page.waitForResponse(response => response.url().endsWith('/suggestions') && response.request().method() === 'POST');
  await page.locator('#generateBtn').click();
  const generation = await generationResponse;
  expect(generation.status()).toBe(503);
  await expect(page.locator('#emptyState .empty-sub')).toContainText('no provider is configured');
  await expect(page.locator('#statusBannerTitle')).toHaveText('Suggestions unavailable');
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(300);
  await page.screenshot({ path: info.outputPath('content-intelligence-studio-desktop.png'), fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  const mobileLayout = await page.evaluate(() => ({
    width: document.documentElement.scrollWidth,
    overflowing: [...document.querySelectorAll('body *')].map(element => ({ tag: element.tagName, id: element.id, className: String(element.className || ''), right: Math.ceil(element.getBoundingClientRect().right) })).filter(element => element.right > window.innerWidth + 1).slice(0, 10),
  }));
  expect(mobileLayout.width, JSON.stringify(mobileLayout.overflowing)).toBeLessThanOrEqual(390);
  await page.screenshot({ path: info.outputPath('content-intelligence-mobile.png'), fullPage: true });
  expect(pageErrors).toEqual([]);
});
