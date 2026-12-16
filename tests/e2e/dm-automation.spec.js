const { test, expect } = require('@playwright/test');

test('DM Automation renders honestly and keeps draft testing local', async ({ page }, info) => {
  const pageErrors = [];
  const consoleErrors = [];
  const externalCalls = [];
  page.on('request', request => {
    if (/graph\.facebook\.com|graph\.instagram\.com|api\.x\.com/.test(request.url())) externalCalls.push(request.url());
  });
  await page.addInitScript(() => {
    localStorage.removeItem('creatoros_dm_triggers');
    localStorage.removeItem('creatoros_dm_logs');
  });

  await page.goto('/login');
  await page.locator('input[name="email"]').fill('creator@bio.test');
  await page.locator('input[name="password"]').fill('BioBrowserTest123!');
  await Promise.all([
    page.waitForURL(/dashboard/),
    page.locator('form[action="/login"] button[type="submit"]').click(),
  ]);

  // Login currently has unrelated legacy inline-handler and placeholder-image
  // console errors. Assert the DM route itself independently.
  page.on('pageerror', error => pageErrors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') consoleErrors.push(message.text()); });
  await page.goto('/services/dm-automation');
  await expect(page.getByRole('heading', { name: 'DM Dashboard' })).toBeVisible();
  await page.waitForTimeout(700);
  expect(await page.evaluate(() => typeof updateDashboardUI)).toBe('function');
  expect(pageErrors).toEqual([]);
  expect(consoleErrors).toEqual([]);
  await expect(page.getByText('BROWSER DRAFTS', { exact: true })).toBeVisible();
  await expect(page.getByText('SIMULATION ONLY', { exact: true })).toBeVisible();
  await expect(page.getByText('No Instagram account connected', { exact: false })).toBeVisible();
  await expect(page.locator('#stat-total-replies')).toHaveText('—');
  await expect(page.locator('#stat-leads-captured')).toHaveText('—');
  await expect(page.locator('#lead-metric-emails')).toHaveText('—');
  await expect(page.locator('#logs-tbody tr')).toContainText('No simulation events');
  await expect(page.getByText('312', { exact: true })).toHaveCount(0);
  await expect(page.getByText('24.5%', { exact: true })).toHaveCount(0);
  const desktopWidth = await page.evaluate(() => ({
    width: document.documentElement.scrollWidth,
    viewport: innerWidth,
    mainRight: document.querySelector('#main-content').getBoundingClientRect().right,
  }));
  expect(desktopWidth.mainRight, JSON.stringify(desktopWidth)).toBeLessThanOrEqual(desktopWidth.viewport);
  await page.screenshot({ path: info.outputPath('dm-dashboard-desktop.png'), fullPage: true });

  await page.getByText('+ Add New').click();
  await page.locator('#workflow-name-input').fill('Roadmap reply draft');
  await page.locator('#raw-keywords-input').fill('ROADMAP');
  await page.locator('#raw-keywords-input').press('Enter');
  await page.locator('#reply-message-textarea').fill('Here is the roadmap resource preview.');
  await page.locator('#delay-slider').evaluate(element => {
    element.value = '0';
    element.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await page.getByRole('button', { name: 'Save browser draft' }).click();
  await expect(page.locator('#workflows-grid-container')).toContainText('Roadmap reply draft');
  await expect(page.locator('#workflows-grid-container')).toContainText('DRAFT · NOT CONNECTED');

  await page.locator('#sim-chat-input-field').fill('ROADMAP');
  await page.getByRole('button', { name: 'Send Message' }).click();
  await expect(page.locator('#sim-chat-messages-container')).toContainText('Here is the roadmap resource preview.');
  await expect(page.locator('#logs-tbody')).toContainText('SIMULATED');
  await expect(page.locator('#logs-tbody')).not.toContainText('SENT');
  await page.getByRole('button', { name: 'Post Comments' }).click();
  await expect(page.getByText(/Comment matching here is a local preview/)).toBeVisible();
  await page.locator('#sim-comment-input-field').fill('ROADMAP');
  await page.getByRole('button', { name: 'Test comment trigger' }).click();
  await expect(page.locator('#sim-comment-messages-container')).toContainText('No message was sent.');
  await expect(page.locator('#logs-tbody')).toContainText('SIMULATED');
  await expect(page.locator('#logs-tbody')).not.toContainText('SENT');
  expect(externalCalls).toEqual([]);
  expect(pageErrors).toEqual([]);
  await page.screenshot({ path: info.outputPath('dm-simulated-draft.png'), fullPage: true });

  await page.setViewportSize({ width: 390, height: 844 });
  const overflowingElements = await page.evaluate(() => ({
    width: document.documentElement.scrollWidth,
    offenders: [...document.querySelectorAll('body *')]
      .filter(element => element.getBoundingClientRect().right > innerWidth + 1)
      .map(element => ({ tag: element.tagName, id: element.id, className: String(element.className).slice(0, 80), right: element.getBoundingClientRect().right }))
      .slice(0, 12),
  }));
  expect(overflowingElements.width <= 390, JSON.stringify(overflowingElements)).toBe(true);
  await page.screenshot({ path: info.outputPath('dm-dashboard-mobile.png'), fullPage: true });
});
