const { test, expect } = require('@playwright/test');

test('DM Automation renders honestly and keeps draft testing local', async ({ page }, info) => {
  const pageErrors = [];
  const consoleErrors = [];
  const externalCalls = [];
  page.on('request', (request) => {
    if (/graph\.facebook\.com|graph\.instagram\.com|api\.x\.com/.test(request.url()))
      externalCalls.push(request.url());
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
  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });
  await page.goto('/services/dm-automation');
  await page.locator('#ad-create').click();
  await page.getByRole('button', { name: 'Direct message' }).click();
  await page.locator('#ad-demo').click();
  await page.locator('[data-field=words]').fill('guide');
  await page.locator('#ad-next').click();
  await page.locator('[data-field=name]').fill('Offline preview');
  await page.locator('[data-field=responseText]').fill('Your guide');
  await page.locator('#ad-next').click();
  await expect(page.locator('#ad-next')).toHaveText('Finish preview');
  await page.locator('#ad-next').click();
  await page.getByRole('link', { name: 'Simulator', exact: true }).click();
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
  await page.locator('#delay-slider').evaluate((element) => {
    element.value = '0';
    element.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await page.getByRole('button', { name: 'Save browser draft' }).click();
  await expect(page.locator('#workflows-grid-container')).toContainText('Roadmap reply draft');
  await expect(page.locator('#workflows-grid-container')).toContainText('DRAFT · NOT CONNECTED');

  await page.locator('#sim-chat-input-field').fill('ROADMAP');
  await page.getByRole('button', { name: 'Send Message' }).click();
  await expect(page.locator('#sim-chat-messages-container')).toContainText(
    'Here is the roadmap resource preview.',
  );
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
      .filter((element) => element.getBoundingClientRect().right > innerWidth + 1)
      .map((element) => ({
        tag: element.tagName,
        id: element.id,
        className: String(element.className).slice(0, 80),
        right: element.getBoundingClientRect().right,
      }))
      .slice(0, 12),
  }));
  expect(overflowingElements.width <= 390, JSON.stringify(overflowingElements)).toBe(true);
  await page.screenshot({ path: info.outputPath('dm-dashboard-mobile.png'), fullPage: true });
});

test('AutoDM guides a connected creator through media, preview and saved review', async ({ page }, info) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('**/api/instagram/studio/media*', (route) =>
    route.fulfill({
      json: {
        items: [
          { type: 'FEED', id: '123', caption: 'Spring checklist' },
          { type: 'REELS', id: '456', caption: 'Reel' },
        ],
        after: null,
      },
    }),
  );
  await page.route('**/api/instagram/studio/rewrite', (route) =>
    route.fulfill({ json: { suggestion: 'Thanks for asking!' } }),
  );
  await page.goto('/login');
  await page.locator('input[name="email"]').fill('dashboard@bio.test');
  await page.locator('input[name="password"]').fill('BioBrowserTest123!');
  await Promise.all([
    page.waitForURL(/dashboard/),
    page.locator('form[action="/login"] button[type="submit"]').click(),
  ]);
  await page.goto('/services/dm-automation');
  const id = (name) => page.locator('#ad-' + name);
  const field = (name) => page.locator('[data-field="' + name + '"]');
  const click = (name) => page.getByRole('dialog').getByRole('button', { name }).first().click();
  await expect(id('sent')).toHaveText('18');
  await id('settings').click();
  await expect(id('connections')).toContainText('@ashastudio');
  await id('connections').locator('summary').click();
  await page.locator('[data-provider="Kit"]').fill('https://example.org/consent');
  await page.locator('[data-action="forms"]').click();
  await expect(page.locator('[data-provider="Kit"]')).toHaveValue('https://example.org/consent');
  await id('home').click();
  const capture = async (name, width) => {
    await page.setViewportSize({ width, height: 910 });
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth))
      .toBeLessThanOrEqual(1);
    await page.screenshot({ path: info.outputPath(name + '-' + width + '.png'), animations: 'disabled' });
  };
  for (const width of [360, 390, 768, 1366, 1920, 1440]) await capture('studio', width);
  await id('audience').click();
  await expect(id('extra')).toContainText('No email replies yet');
  await id('agents').click();
  await page.route('**/api/instagram/studio/assist', (route) =>
    route.fulfill({ json: { suggestion: 'Here is your offer', keywords: ['guide'] } }),
  );
  await id('leads-on').check();
  await id('comments-on').check();
  await id('terms').fill('spam, promote');
  page.once('dialog', (d) => d.accept());
  await page.locator('[data-tool="triage"]').click();
  await expect(id('feedback')).toContainText('Settings updated');
  await page.locator('[data-tool="read"]').click();
  await expect(id('reviews')).toContainText('No matching items');
  await capture('agents', 360);
  await capture('agents', 1440);
  await id('brief').fill('Offer my free resource');
  await id('generate').click();
  await expect(field('words')).toHaveValue('guide');
  await id('close').click();
  await id('basics').click();
  await id('extra')
    .getByText(/Persistent DM menu/)
    .click();
  await expect(page.locator('[data-tool="menu"]')).toBeDisabled();
  await capture('basics', 390);
  await capture('basics', 1440);
  await id('extra').getByText('Grow an email list').click();
  await id('next').click();
  await expect(field('gate')).toHaveValue('email');
  await field('useButton').check();
  await field('button').fill('Get guide');
  await field('track').check();
  await field('link').fill('https://example.org/guide');
  await field('later').check();
  await field('followUp').fill('Was it useful?');
  await expect(id('preview')).toContainText('EMAIL sam@example.org');
  await expect(id('preview')).toContainText('Get guide');
  await expect(id('preview')).toContainText('Was it useful?');
  await id('next').click();
  await click('Retry');
  await expect(id('retry')).toContainText('valid address');
  await click('Delivery');
  await expect(page.locator('.ad-cta')).toBeInViewport({ ratio: 0.9 });
  await capture('conversation', 1440);
  await id('next').click();
  const emailRow = page.locator('.ad-row').filter({ hasText: 'Grow an email list' });
  await emailRow.getByText('Review').click();
  await expect(id('preview')).toContainText('Was it useful?');
  await id('close').click();
  page.once('dialog', (d) => d.accept());
  await emailRow.getByText('Delete').click();
  await expect(emailRow).toHaveCount(0);
  await id('create').click();
  await click('Post comment');
  await click('Specific post');
  await click('Spring checklist');
  await field('words').fill('guide, checklist');
  await id('next').click();
  await field('name').fill('Spring guide');
  await field('responseText').fill('Thanks');
  await click('Rewrite with AI');
  await click('Use suggestion');
  await field('link').fill('https://example.org/guide');
  await field('publish').check();
  await field('publicReply').fill('Check your inbox');
  await page.route('**/api/instagram/studio/rewrite', (route) =>
    route.fulfill({ json: { variants: ['Sent privately', 'Look in your inbox'] } }),
  );
  await page.locator('summary').filter({ hasText: 'Alternate public replies' }).click();
  await click('Suggest two alternatives');
  await click('Use both alternatives');
  await expect(field('alt1')).toHaveValue('Sent privately');
  await field('follow').check();
  await field('ask').check();
  await click('Use Kit form');
  await expect(field('form')).toHaveValue('https://example.org/consent');
  await field('delay').fill('30');
  await expect(id('preview')).toContainText('Thanks for asking!');
  await expect(id('preview')).toContainText('Check your inbox');
  await expect(id('preview')).toContainText('Reply STOP');
  for (const width of [1440, 768, 390, 360]) await capture('editor', width);
  await id('next').click();
  await id('next').click();
  await expect(id('list')).toContainText('Spring guide');
  await page.reload();
  await id('search').fill('Spring');
  const row = page.locator('.ad-row').filter({ hasText: 'Spring guide' });
  await expect(row).toContainText('draft');
  await row.getByText('Review').click();
  await expect(id('next')).toBeDisabled();
  await expect(id('preview')).toContainText('/consent');
  await id('close').click();
  await row.getByText('Edit').click();
  await click('Next post');
  await click('Any comment');
  await id('next').click();
  await field('name').fill('Next spring');
  await id('next').click();
  await id('next').click();
  await expect(id('list')).toContainText('Next spring');
  await id('status').selectOption('draft');
  const download = page.waitForEvent('download');
  await id('export').click();
  expect((await download).suggestedFilename()).toBe('automations.csv');
  page.once('dialog', (d) => d.accept());
  await id('list').getByText('Delete').click();
  await expect(id('list')).toContainText('No matching');
  await id('create').click();
  await click('Post or reel sent by DM');
  await click('Spring checklist');
  await field('exclusions').fill('pass, later');
  await id('next').click();
  await field('name').fill('Shared post');
  await field('format').selectOption('card');
  await field('asset').fill('https://example.org/photo.jpg');
  await field('cardTitle').fill('Summer guide');
  await field('responseText').fill('Choose a guide');
  await field('useButton').check();
  await field('button').fill('First');
  await field('link').fill('https://example.org/one');
  await click('Add another button');
  await field('title2').fill('Second');
  await field('url2').fill('https://example.org/two');
  await click('Add another button');
  await field('title3').fill('Pricing');
  await field('action3').selectOption('dm');
  await field('answer3').fill('Choose a package');
  await field('gate').selectOption('both');
  await field('emailOpening').fill('Optional email signup');
  await field('track').check();
  await field('later').check();
  await field('followUp').fill('Any questions?');
  await field('ifUnclicked').check();
  await click('Add follow-up');
  await field('note0').fill('Last reminder');
  await expect(id('preview')).toContainText('Last reminder');
  await id('next').click();
  await expect(id('preview')).toContainText('If unclicked');
  await expect(id('body')).toContainText('pass, later');
  await capture('card', 390);
  await capture('card', 1440);
  await id('next').click();
  const shared = page.locator('.ad-row').filter({ hasText: 'Shared post' });
  await shared.locator('summary').click();
  page.once('dialog', (d) => d.accept('Spring launch'));
  await shared.getByText('Rename').click();
  await expect(id('list')).toContainText('Spring launch');
  await id('filter').selectOption({ label: '@ashastudio' });
  await id('sort').selectOption('old');
  const launch = page.locator('.ad-row').filter({ hasText: 'Spring launch' });
  await launch.getByText('Review').click();
  await expect(id('preview')).toContainText('Second');
  await expect(id('preview')).toContainText('Choose a package');
  await expect(id('preview')).toContainText('Optional email signup');
  await expect(id('preview')).toContainText('Last reminder');
  await id('close').click();
  page.once('dialog', (d) => d.accept());
  await launch.getByText('Delete').click();
  await expect(launch).toHaveCount(0);
  expect(errors).toEqual([]);
});
