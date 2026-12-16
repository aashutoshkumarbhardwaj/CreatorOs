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
  const dealCard = page.locator('.deal-card').filter({ hasText: 'Creator launch campaign' });
  await expect(dealCard).toContainText('₹5,000');
  const stageSelect = dealCard.locator('[data-update-deal-stage]');
  await stageSelect.selectOption('qualified');
  await expect.poll(async () => stageSelect.inputValue()).toBe('qualified');
  await expect(dealCard).toContainText('Qualified');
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
  await invoiceRow.getByRole('button', { name: 'Record payment' }).click();
  await page.locator('#form-record-invoice-payment [name="amount"]').fill('2000');
  await page.locator('#form-record-invoice-payment [name="method"]').selectOption('upi');
  const partialPaymentReload = page.waitForNavigation();
  await page.locator('#form-record-invoice-payment button[type="submit"]').click();
  await partialPaymentReload;
  await page.locator('.crm-tab-btn[data-tab="invoices"]').click();
  await expect(invoiceRow).toContainText('PARTIAL');
  await expect(invoiceRow).toContainText('1 payment');
  await expect(page.locator('.stats-grid')).toContainText('₹2,000');
  await expect(page.locator('#tab-invoices')).toContainText('₹8,000');
  const paidReload = page.waitForNavigation();
  await invoiceRow.getByRole('button', { name: 'Mark Paid' }).click();
  await paidReload;
  await page.locator('.crm-tab-btn[data-tab="invoices"]').click();
  await expect(page.locator('.stats-grid')).toContainText('Paid Invoice Revenue');
  await expect(page.locator('.stats-grid')).toContainText('₹10,000');
  await expect(page.locator('#tab-invoices')).toContainText('₹0');
  await page.screenshot({ path: info.outputPath('creator-crm-revenue.png'), fullPage: true });

  await page.locator('.crm-tab-btn[data-tab="contacts"]').click();
  await page.getByRole('button', { name: '+ Add person' }).click();
  await page.locator('#form-add-contact [name="name"]').fill('Asha Rao');
  await page.locator('#form-add-contact [name="email"]').fill('asha.rao@example.test');
  await page.locator('#form-add-contact [name="companyId"]').selectOption({ label: 'Browser CRM Studio' });
  await page.locator('#form-add-contact [name="jobTitle"]').fill('Marketing lead');
  await page.locator('#form-add-contact [name="leadSource"]').fill('Instagram enquiry');
  await page.locator('#form-add-contact [name="tags"]').fill('warm, sponsorship');
  await page.locator('#form-add-contact [name="consentStatus"]').selectOption('consented');
  await page.locator('#form-add-contact [name="consentSource"]').fill('Instagram DM');
  await page.locator('#form-add-contact [name="customFields"]').fill('Language=Hindi');
  await page.locator('#form-add-contact [name="notes"]').fill('Interested in a creator campaign.');
  await page.locator('#form-add-contact button[type="submit"]').click();
  const contactRow = page.locator('.crm-contact-row').filter({ hasText: 'asha.rao@example.test' });
  await expect(contactRow).toContainText('Browser CRM Studio');
  await expect(contactRow).toContainText('consented');
  await contactRow.getByRole('button', { name: 'Log activity' }).click();
  await page.locator('#form-crm-contact-activity [name="summary"]').fill('Discussed budget and delivery dates.');
  await page.locator('#form-crm-contact-activity button[type="submit"]').click();
  await expect(page.locator('#crm-contact-activity-modal')).not.toHaveClass(/active/);
  await contactRow.getByRole('button', { name: 'Follow-up' }).click();
  await page.locator('#form-crm-followup [name="title"]').fill('Follow up: Asha sponsorship brief');
  const followupReload = page.waitForNavigation();
  await page.locator('#form-crm-followup button[type="submit"]').click();
  await followupReload;
  await expect(page.locator('.crm-today-panel')).toContainText('Follow up: Asha sponsorship brief');

  await page.locator('.crm-tab-btn[data-tab="contacts"]').click();
  await page.getByRole('button', { name: 'Import CSV' }).click();
  await page.locator('#crm-contact-csv').setInputFiles({
    name: 'contacts.csv', mimeType: 'text/csv',
    buffer: Buffer.from('name,email,phone,jobTitle,leadSource,tags\nImported Creator,imported@example.test,+919999999999,Creator,Referral,"creator,partner"'),
  });
  await page.getByRole('button', { name: 'Import contacts' }).click();
  await expect(page.locator('#crm-import-result')).toContainText('Imported 1 contacts');
  await expect(page.locator('#crm-contacts-body')).toContainText('Imported Creator');
  await page.locator('#import-contacts-modal').getByRole('button', { name: 'Cancel' }).click();
  const contactCsvDownload = page.waitForEvent('download');
  await page.getByRole('link', { name: 'Export CSV' }).click();
  expect((await contactCsvDownload).suggestedFilename()).toBe('creatoros-contacts.csv');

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
