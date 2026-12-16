const { test, expect } = require('@playwright/test');

test('CRM keeps pipeline estimates separate from paid invoice revenue', async ({ page }, info) => {
  const pageErrors = [];
  await page.addInitScript(() => { window.__crmXss = false; });
  await page.goto('/login');
  await page.locator('input[name="email"]').fill('creator@bio.test');
  await page.locator('input[name="password"]').fill('BioBrowserTest123!');
  await Promise.all([
    page.waitForURL(/dashboard/),
    page.locator('form[action="/login"] button[type="submit"]').click(),
  ]);

  page.on('pageerror', error => pageErrors.push(error.message));
  await page.goto('/services/creator-crm');
  await expect(page.getByRole('heading', { name: 'Creator CRM' })).toBeVisible();
  await expect(page.getByText('Paid Invoice Revenue')).toBeVisible();
  await expect(page.getByText('Expected Value')).toBeVisible();
  await expect(page.getByText('185,000', { exact: true })).toHaveCount(0);
  await page.screenshot({ path: info.outputPath('creator-crm-desktop.png'), fullPage: true });

  await page.getByRole('button', { name: 'Add Brand' }).click();
  await page.locator('#form-add-brand [name="companyName"]').fill('Browser CRM Studio');
  await page.locator('#form-add-brand [name="contactName"]').fill('Asha Example');
  await page.locator('#form-add-brand [name="contactEmail"]').fill('asha@example.test');
  const brandCreateResponse = page.waitForResponse(response => response.url().endsWith('/api/crm/brands') && response.request().method() === 'POST');
  const brandReload = page.waitForNavigation();
  await page.locator('#form-add-brand button[type="submit"]').click();
  const brandResponse = await brandCreateResponse;
  expect(brandResponse.ok()).toBe(true);
  await brandReload;
  await page.locator('.crm-tab-btn[data-tab="brands"]').click();
  const brandRow = page.locator('.brand-row').filter({ hasText: 'Browser CRM Studio' });
  await expect(brandRow).toBeVisible();
  await brandRow.locator('.crm-contact-history').click();
  await expect(page.locator('#history-modal-title')).toContainText('Browser CRM Studio');
  await expect(page.locator('#history-modal-list')).toContainText('No contact history recorded');
  await page.locator('#form-add-history [name="note"]').fill('<img src=x onerror="window.__crmXss=true">Negotiation notes');
  const historyReload = page.waitForNavigation();
  await page.locator('#form-add-history button[type="submit"]').click();
  await historyReload;
  await page.locator('.crm-tab-btn[data-tab="brands"]').click();
  await expect(brandRow).toBeVisible();
  await brandRow.locator('.crm-contact-history').click();
  await expect(page.locator('#history-modal-list')).toContainText('Negotiation notes');
  await expect(page.locator('#history-modal-list img')).toHaveCount(0);
  expect(await page.evaluate(() => window.__crmXss)).toBe(false);
  await page.locator('#contact-history-modal').getByRole('button', { name: 'Close' }).click();

  await page.getByRole('button', { name: 'New Deal' }).click();
  await page.locator('#form-add-deal [name="companyName"]').fill('Browser CRM Studio');
  await page.locator('#form-add-deal [name="dealName"]').fill('Creator launch campaign');
  await page.locator('#form-add-deal [name="amount"]').fill('5000');
  await page.locator('#form-add-deal [name="currency"]').selectOption('INR');
  await page.locator('#form-add-deal button[type="submit"]').click();
  await expect(page.locator('.deal-card').filter({ hasText: 'Creator launch campaign' })).toContainText('₹5,000');
  await expect(page.locator('.stats-grid')).toContainText('Expected Value');
  await expect(page.locator('.stats-grid')).toContainText('₹5,000');

  await page.getByRole('button', { name: /Invoices & Payments/ }).click();
  await page.getByRole('button', { name: '+ Create Invoice' }).click();
  await page.locator('#form-add-invoice [name="companyName"]').fill('Browser CRM Studio');
  await page.locator('#form-add-invoice [name="invoiceName"]').fill('Creator launch payment');
  await page.locator('#form-add-invoice [name="amount"]').fill('10000');
  await page.locator('#form-add-invoice [name="currency"]').selectOption('INR');
  const invoiceReload = page.waitForNavigation();
  await page.locator('#form-add-invoice button[type="submit"]').click();
  await invoiceReload;
  await page.locator('.crm-tab-btn[data-tab="invoices"]').click();
  const invoiceRow = page.locator('.invoice-item').filter({ hasText: 'Creator launch payment' });
  await expect(invoiceRow).toContainText('₹10,000');
  const paidReload = page.waitForNavigation();
  await invoiceRow.getByRole('button', { name: 'Mark Paid' }).click();
  await paidReload;
  await expect(page.locator('.stats-grid')).toContainText('Paid Invoice Revenue');
  await expect(page.locator('.stats-grid')).toContainText('₹10,000');
  await page.screenshot({ path: info.outputPath('creator-crm-revenue.png'), fullPage: true });

  await page.setViewportSize({ width: 390, height: 844 });
  const mobileOverflow = await page.evaluate(() => ({
    width: document.documentElement.scrollWidth,
    elements: [...document.querySelectorAll('body *')]
      .map(element => ({ tag: element.tagName, className: String(element.className || ''), right: Math.ceil(element.getBoundingClientRect().right) }))
      .filter(element => element.right > window.innerWidth + 1)
      .slice(0, 12),
  }));
  expect(mobileOverflow.width, JSON.stringify(mobileOverflow.elements)).toBeLessThanOrEqual(390);
  await page.screenshot({ path: info.outputPath('creator-crm-mobile.png'), fullPage: true });
  expect(pageErrors).toEqual([]);
});
