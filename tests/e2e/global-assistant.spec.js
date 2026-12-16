const { test, expect } = require('@playwright/test');

test('global assistant preserves the current page and reports missing provider honestly', async ({ page }, info) => {
  const errors = [];
  const assistantAssets = [];
  const statusRequests = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('request', request => {
    if (request.url().includes('/js/global-assistant.js')) assistantAssets.push(request.url());
    if (request.url().includes('/api/agent/status')) statusRequests.push(request.url());
  });
  await page.goto('/login');
  await page.locator('input[name="email"]').fill('creator@bio.test');
  await page.locator('input[name="password"]').fill('BioBrowserTest123!');
  await Promise.all([page.waitForURL(/dashboard/), page.locator('form[action="/login"] button[type="submit"]').click()]);
  await page.goto('/my-links');
  expect(assistantAssets).toEqual([]);
  expect(statusRequests).toEqual([]);
  await page.evaluate(() => { window.__creatorosUnsavedDraft = 'keep this draft in the current page'; });
  await page.getByRole('button', { name: /Ask CreatorOS/ }).click();
  await expect(page.getByRole('dialog', { name: 'Assistant' })).toBeVisible();
  await expect.poll(() => assistantAssets.length).toBe(1);
  await expect.poll(() => statusRequests.length).toBe(1);
  await expect(page.locator('#globalAssistantStatus')).toContainText('not configured');
  await expect.poll(() => page.evaluate(() => window.__creatorosUnsavedDraft)).toBe('keep this draft in the current page');
  await page.locator('#globalAssistantPrompt').fill('Shorten https://example.com/roadmap');
  await page.locator('#globalAssistantSend').click();
  await expect(page.locator('#globalAssistantMessages')).toContainText('No AI provider is configured');
  await expect.poll(() => page.evaluate(() => window.__creatorosUnsavedDraft)).toBe('keep this draft in the current page');
  await page.screenshot({ path: info.outputPath('global-assistant-desktop.png'), fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  const dimensions = await page.evaluate(() => ({ scrollWidth: document.documentElement.scrollWidth, viewport: innerWidth }));
  expect(dimensions.scrollWidth).toBeLessThanOrEqual(dimensions.viewport);
  await page.screenshot({ path: info.outputPath('global-assistant-mobile.png'), fullPage: true });
  await page.keyboard.press('Escape');
  await expect(page.locator('#globalAssistantPanel')).toBeHidden();
  expect(errors).toEqual([]);
});
