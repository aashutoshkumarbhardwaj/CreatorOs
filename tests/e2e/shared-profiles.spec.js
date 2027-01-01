const { test, expect } = require('@playwright/test');
const { previewDocument } = require('../../public/js/bio-renderer');
const { snapshot } = require('../../utils/smartBioValidation');

async function login(page) {
  await page.goto('/login');
  await page.locator('[name=email]').fill('creator@bio.test');
  await page.locator('[name=password]').fill('BioBrowserTest123!');
  await Promise.all([page.waitForURL('**/dashboard'), page.locator('form[action="/login"] button[type=submit]').click()]);
  return (await page.context().cookies()).find(cookie => cookie.name === '_csrf').value;
}

test('saved social and portfolio profiles work across both editors and public snapshots', async ({ page, browser }, info) => {
  await page.route('https://fonts.googleapis.com/**', route => route.fulfill({ contentType: 'text/css', body: '' }));
  const csrf = await login(page);
  const headers = { 'x-csrf-token': csrf };
  const shared = await (await page.request.get('/api/settings/social-profiles')).json();
  expect((await page.request.put('/api/settings/social-profiles', { headers, data: { revision: shared.revision, profiles: [] } })).ok()).toBe(true);
  const username = 'shared-' + Date.now().toString(36);
  const content = snapshot.parse({ profile: { name: 'Profile Studio', bio: 'Design and thoughtful work', socials: [
    { id: 'shared-ig', url: 'https://instagram.com/profile.studio' },
    { id: 'shared-work', url: 'https://portfolio.example.org/' },
  ] } });
  const created = await page.request.post('/bio/api/page', { headers, data: { username, content } });
  expect(created.status()).toBe(201);
  const bio = (await created.json()).data;
  await page.goto('/file-upload');
  await page.locator('#create-page').click();
  await expect(page).toHaveURL(/\/pages\/.+\/edit$/);
  for (const url of content.profile.socials.map(social => social.url)) {
    expect(await page.locator('#social-list input:checked').evaluateAll(nodes => nodes.map(node => node.value))).toContain(url);
  }
  const endpoint = new URL(page.url()).pathname.replace(/\/edit$/, '');
  await page.locator('#page-title').fill('Shared profiles');
  await expect(page.getByRole('status').filter({ hasText: 'Saved as draft' })).toBeVisible();
  await page.reload();
  const preview = page.locator('#preview-body');
  await expect(preview.getByRole('link', { name: 'Instagram', exact: true })).toHaveAttribute('href', content.profile.socials[0].url);
  await expect(preview.getByRole('link', { name: 'Website', exact: true })).toHaveAttribute('href', content.profile.socials[1].url);
  await page.screenshot({ path: info.outputPath('inherited-page-profile.png'), fullPage: true });
  await page.getByRole('button', { name: 'Publish', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('Published');
  const publicUrl = await page.locator('#published-link a').getAttribute('href');
  const visitor = await browser.newContext({ baseURL: new URL(page.url()).origin });
  await visitor.route('https://fonts.googleapis.com/**', route => route.fulfill({ contentType: 'text/css', body: '' }));
  const publicPage = await visitor.newPage();
  await publicPage.goto(publicUrl);
  await expect(publicPage.locator('.resource-profile-links a')).toHaveCount(2);
  await expect(publicPage.locator('.resource-profile-links svg').first()).toBeVisible();
  expect(await publicPage.locator('.resource-profile-links svg').evaluateAll(icons =>
    icons.every(icon => [...icon.querySelectorAll('path,circle,rect,ellipse')].every(shape =>
      getComputedStyle(shape).display !== 'none' && getComputedStyle(shape).visibility !== 'hidden')))).toBe(true);
  await page.locator('.accounts > summary').click();
  await page.locator('#social-list input:checked').first().uncheck({ timeout: 5000 });
  await expect(page.getByRole('status').filter({ hasText: 'Saved as draft' })).toBeVisible();
  await publicPage.reload();
  await expect(publicPage.locator('.resource-profile-links a')).toHaveCount(2);
  const pageProfile = await page.request.patch(endpoint, { headers, data: { creator: { socials: ['https://github.com/frompages'], website: 'https://newportfolio.example.org/' } } });
  expect(pageProfile.ok()).toBe(true);
  await page.goto('/bio?new=1');
  const options = await page.locator('#bio-bootstrap').textContent();
  const newDraft = JSON.parse(options).draft;
  expect(newDraft.profile.socials.map(s => s.url)).toEqual(expect.arrayContaining(['https://github.com/frompages', 'https://newportfolio.example.org/']));
  const publishedBio = await page.request.post('/bio/api/publish', { headers, data: { pageId: bio.id, revision: bio.revision } });
  expect(publishedBio.ok()).toBe(true);
  await publicPage.goto('/b/' + username);
  const icons = publicPage.locator('.bio-profile .bio-socials a');
  await expect(icons).toHaveCount(2);
  await expect(icons.first()).toHaveAttribute('href', new RegExp('/r/' + bio.id));
  const redirect = await publicPage.request.get(await icons.first().getAttribute('href'), { maxRedirects: 0 });
  expect(redirect.status()).toBe(302);
  expect(redirect.headers().location).toBe(content.profile.socials[0].url);
  await visitor.close();
});

test('page and file descriptions accept 500 words and preserve content after a rejected update', async ({ page }) => {
  const csrf = await login(page);
  const headers = { 'x-csrf-token': csrf };
  await page.goto('/file-upload');
  await page.locator('#create-page').click();
  const description = 'useful '.repeat(500).trim();
  await page.locator('#page-description').fill(description);
  await expect(page.locator('#page-description-count')).toHaveText('500 / 500 words');
  await expect(page.getByRole('status').filter({ hasText: 'Saved as draft' })).toBeVisible();
  const endpoint = new URL(page.url()).pathname.replace(/\/edit$/, '');
  const rejected = await page.request.patch(endpoint, { headers, data: { description: description + ' extra' } });
  expect(rejected.status()).toBe(400);
  await page.reload();
  await expect(page.locator('#page-description')).toHaveValue(description);
  const uploaded = await page.request.post('/services/creator-pages/files/upload', { headers, multipart: { file: { name: 'described-guide.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\nsynthetic guide\n%%EOF') } } });
  expect(uploaded.status()).toBe(201);
  const { file } = await uploaded.json();
  await page.goto('/file-upload');
  const row = page.locator('.cp-item').filter({ hasText: 'described-guide.pdf' });
  page.once('dialog', dialog => dialog.accept(description));
  await row.getByRole('button', { name: 'Description', exact: true }).click();
  await expect(row.locator('.cp-description')).toHaveText(description);
  expect((await page.request.patch('/services/creator-pages/files/' + file._id, { headers, data: { description: description + ' extra' } })).status()).toBe(400);
  await page.reload();
  await expect(row.locator('.cp-description')).toHaveText(description);
});

test('compact Smart Bio designs keep a focused profile and usable links at every preview size', async ({ page }, info) => {
  await page.route('https://fonts.googleapis.com/**', route => route.fulfill({ contentType: 'text/css', body: '' }));
  await page.route('**/visual-profile-fixture', route => route.fulfill({ contentType: 'text/html', body: '<body></body>' }));
  await page.goto('/visual-profile-fixture');
  for (const templateId of ['artist-canvas', 'sky-ticket', 'ink-press', 'winter-radio', 'cloud-soft', 'pink-pop']) {
    const content = snapshot.parse({ templateId, profile: { name: 'Alex Morgan', bio: 'Design, ideas and independent projects', socials: [
      { id: 'social-ig', url: 'https://instagram.com/alex' }, { id: 'social-gh', url: 'https://github.com/alex' }, { id: 'social-web', url: 'https://alex.example.org/' },
    ] }, blocks: [
      ...['Explore my work', 'Join my newsletter', 'Read the latest story', 'Book a conversation'].map((title, i) => ({ id: 'visual-link-' + i, type: 'link', content: { title, url: 'https://example.org/' + i } })),
      { id: 'unfinished', type: 'youtube', content: {} },
    ] });
    for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await page.setContent(previewDocument(content, { username: 'alexmorgan' }), { waitUntil: 'load' });
      await expect(page.locator('.bio-block-link .bio-link')).toHaveCount(4);
      await expect(page.getByText('Add a video or player URL.')).toHaveCount(0);
      const column = await page.locator('.bio-page').boundingBox();
      expect(column.width).toBeLessThanOrEqual(512);
      const link = await page.locator('.bio-block-link .bio-link').first().boundingBox();
      expect(link.height).toBeGreaterThanOrEqual(44);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      await page.screenshot({ path: info.outputPath(templateId + '-' + width + '.png'), fullPage: true });
    }
  }
  const custom = snapshot.parse({
    profile: { name: 'Custom layout' },
    appearance: { width: 800, fontSize: 20, gap: 24, padding: 28 },
    blocks: [{ id: 'custom-link', type: 'link', content: { title: 'Open my work', url: 'https://example.org/' } }],
  });
  await page.setContent(previewDocument(custom), { waitUntil: 'load' });
  expect((await page.locator('.bio-page').boundingBox()).width).toBeGreaterThan(512);
  await expect(page.locator('.bio-blocks')).toHaveCSS('gap', '24px');
  await expect(page.locator('.bio-link')).toHaveCSS('font-size', '20px');
  await expect(page.locator('.bio-link')).toHaveCSS('padding-top', '28px');
});
