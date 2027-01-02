const { test, expect } = require('@playwright/test');

test('sourced Instagram rate comparison, CRM handoff and unsupported-platform scenario behave honestly', async ({ page }, info) => {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('dialog', async (dialog) => dialog.type() === 'prompt' ? dialog.accept('Browser Test Brand') : dialog.accept());

  await page.goto('/login');
  await page.locator('input[name="email"]').fill('creator@bio.test');
  await page.locator('input[name="password"]').fill('BioBrowserTest123!');
  await Promise.all([
    page.waitForURL(/dashboard/),
    page.locator('form[action="/login"] button[type="submit"]').click(),
  ]);
  await page.goto('/services/sponsorship-calculator');
  await expect(page.getByRole('heading', { name: /Sponsorship Rate Calculator/ })).toBeVisible();
  await page.locator('[name="followers"]').fill('25000');
  await page.locator('[name="market"]').selectOption('IN');
  await page.locator('[name="currency"]').selectOption('INR');
  await page.locator('[name="platform"]').selectOption('instagram');
  await page.locator('[name="contentType"]').selectOption('reel');
  await page.locator('#deal-details summary').click();
  await page.locator('[name="deliverables"]').fill('1');
  await page.locator('[name="productionCost"]').fill('4000');
  await page.locator('[name="campaignDuration"]').fill('30');
  await page.locator('[name="minimumAcceptableRate"]').fill('30000');
  const calculation = page.waitForResponse((response) => response.url().endsWith('/api/sponsorship/calculate') && response.request().method() === 'POST');
  await page.locator('#sponsorship-calculator-form button[type="submit"]').click();
  const response = await calculation;
  expect(response.ok(), await response.text()).toBeTruthy();
  await expect(page.getByText('PUBLISHED ASKING-RATE COMPARISON')).toBeVisible();
  await expect(page.getByText('Digital Berries, Influencer Pricing Report India 2026')).toBeVisible();
  await expect(page.locator('.result-panel')).toContainText('25,000');
  await expect(page.locator('.result-panel')).toContainText('30,000');
  await page.screenshot({ path: info.outputPath('sponsorship-desktop.png'), fullPage: true });

  const savedEstimateResponse = page.waitForResponse((r) => r.url().endsWith('/api/sponsorship/estimates') && r.request().method() === 'POST');
  await page.getByRole('button', { name: 'Save this estimate' }).click();
  const savedEstimate = await savedEstimateResponse;
  expect(savedEstimate.status()).toBe(201);
  expect((await savedEstimate.json()).data.inputs.campaignDuration).toBe(30);
  await expect(page.locator('#saved-estimates-list')).toContainText('evidence_benchmark');

  const crmCreate = page.waitForResponse((r) => r.url().endsWith('/api/crm/deals') && r.request().method() === 'POST');
  await page.getByRole('button', { name: 'Create sponsorship deal' }).click();
  const crmResponse = await crmCreate;
  expect(crmResponse.status()).toBe(201);
  expect((await crmResponse.json()).data).toMatchObject({ companyName: 'Browser Test Brand', pipelineType: 'sponsorship', currency: 'INR', amount: 40000 });
  const persistedDeals = await page.request.get('/api/crm/deals');
  expect((await persistedDeals.json()).data.some((deal) => deal.companyName === 'Browser Test Brand')).toBeTruthy();

  await page.locator('[name="platform"]').selectOption('youtube');
  await expect(page.locator('[name="contentType"]')).toHaveValue('youtube_video');
  await page.locator('[name=estimateMode]').selectOption('evidence');
  const unsupportedCall = page.waitForResponse((r) => r.url().endsWith('/api/sponsorship/calculate') && r.request().method() === 'POST');
  await page.locator('#sponsorship-calculator-form button[type="submit"]').click();
  expect((await unsupportedCall).ok()).toBeTruthy();
  await expect(page.getByText('NO MATCHING BENCHMARK')).toBeVisible();
  await expect(page.getByText(/not be described as a market rate/)).toBeVisible();
  await page.locator('[name="manualRate"]').fill('12500');
  const scenarioCall = page.waitForResponse((r) => r.url().endsWith('/api/sponsorship/calculate') && r.request().method() === 'POST');
  await page.locator('#sponsorship-calculator-form button[type="submit"]').click();
  expect((await scenarioCall).ok()).toBeTruthy();
  await expect(page.getByText('YOUR PRICING SCENARIO')).toBeVisible();
  await expect(page.locator('.scenario-amount')).toContainText('₹12,500');

  await page.setViewportSize({ width: 390, height: 844 });
  const overflow = await page.evaluate(() => ({ width: document.documentElement.scrollWidth, items: [...document.querySelectorAll('body *')].map((node) => ({ tag: node.tagName, className: String(node.className || ''), right: Math.ceil(node.getBoundingClientRect().right) })).filter((item) => item.right > innerWidth + 1).slice(0, 10) }));
  expect(overflow.width, JSON.stringify(overflow.items)).toBeLessThanOrEqual(390);
  await page.screenshot({ path: info.outputPath('sponsorship-mobile.png'), fullPage: true });
  expect(errors).toEqual([]);
});
