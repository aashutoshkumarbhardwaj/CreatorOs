const { test, expect } = require('@playwright/test');
const profiles = ['https://instagram.com/profile.fixture', 'https://youtube.com/@profilefixture', 'https://x.com/profilefixture', 'https://github.com/profilefixture', 'https://portfolio.example.org/'];

async function setup(page, context) {
  await context.route('https://fonts.googleapis.com/**', route => route.fulfill({ contentType: 'text/css', body: '' }));
  await page.goto('/login');
  await page.locator('[name=email]').fill('creator@bio.test');
  await page.locator('[name=password]').fill('BioBrowserTest123!');
  await Promise.all([page.waitForURL('**/dashboard'), page.locator('form[action="/login"] button[type=submit]').click()]);
  const csrf = (await context.cookies()).find(cookie => cookie.name === '_csrf').value;
  const headers = { 'x-csrf-token': csrf };
  const current = await (await page.request.get('/api/settings/social-profiles')).json();
  expect((await page.request.put('/api/settings/social-profiles', { headers, data: { revision: current.revision, profiles } })).ok()).toBe(true);
  return headers;
}

test('new bios persist a designed default and shared icons before the editor opens', async ({ page, context }, info) => {
  const headers = await setup(page, context);
  const response = await page.request.post('/bio/api/page', { headers, data: { username: 'profile-consistency' } });
  expect(response.status()).toBe(201);
  const state = (await response.json()).data;
  expect(state.draft.templateId).toBe('sky-ticket');
  expect(state.draft.profile.socials.map(account => account.url)).toEqual(profiles);
  state.draft.profile.bio = 'Design, practical ideas and a little everyday creativity.';
  state.draft.blocks = ['Portfolio', 'Studio notes', 'Work with me', 'Latest video', 'Book a call'].map((title, index) => ({ id: 'profile-link-' + index, type: 'link', enabled: true, content: { title, url: 'https://portfolio.example.org/' + index } }));
  const saved = await page.request.put('/bio/api/draft', { headers, data: { pageId: state.id, revision: state.revision, content: state.draft } });
  expect(saved.ok()).toBe(true);
  const draft = (await saved.json()).data;
  expect((await page.request.post('/bio/api/publish', { headers, data: { pageId: state.id, revision: draft.revision } })).ok()).toBe(true);
  await page.goto('/bio?page=' + state.id);
  await expect(page.frameLocator('#live-preview').locator('.bio-profile')).toBeVisible();
  await page.screenshot({ path: info.outputPath('editor.png'), fullPage: true });
  await page.locator('#live-preview').screenshot({ path: info.outputPath('sidebar.png') });
  const geometry = await page.locator('#live-preview').evaluate(frame => ({ frame: frame.getBoundingClientRect().toJSON(), viewport: frame.parentElement.getBoundingClientRect().toJSON(), transform: frame.style.transform, content: frame.contentDocument.documentElement.scrollWidth }));
  console.log('BIO_PREVIEW_GEOMETRY=' + JSON.stringify(geometry));
  const frame = page.frameLocator('#live-preview');
  await expect(frame.locator('.bio-profile .bio-socials a')).toHaveCount(5);
  expect(await frame.locator('.bio-socials a').evaluateAll(nodes => new Set(nodes.map(node => Math.round(node.getBoundingClientRect().y))).size)).toBe(1);
  for (const url of profiles) await expect(frame.locator('.bio-profile .bio-socials a[href="' + url + '"]')).toHaveCount(1);
  for (const device of ['390', '768', '1280']) {
    await page.locator('[data-device="' + device + '"]').click();
    const fitted = await page.locator('#live-preview').evaluate(frame => {
      const box = frame.getBoundingClientRect(), outer = frame.parentElement.getBoundingClientRect();
      return { fits: box.right <= outer.right + 1 && box.bottom <= outer.bottom + 1, height: box.height };
    });
    expect(fitted.fits).toBe(true);expect(fitted.height).toBeGreaterThan(300);
  }
  await page.locator('[data-device="390"]').click();
  await page.getByRole('separator', { name: 'Resize live preview panel' }).press('Home');
  await page.screenshot({ path: info.outputPath('narrow-editor.png'), fullPage: true });
  await page.locator('#fullscreen-preview').click();
  await expect(page.locator('#preview-dialog')).toBeVisible();
  expect((await page.locator('#large-preview').boundingBox()).width).toBeLessThanOrEqual(390);
  await page.locator('#preview-dialog [data-close]').click();
  await page.goto('/bio/preview?page=' + state.id);
  await expect(page.frameLocator('iframe').locator('.bio-profile .bio-socials a')).toHaveCount(5);
  await page.screenshot({ path: info.outputPath('saved-preview.png'), fullPage: true });
  const visitor = await context.browser().newContext();
  await visitor.route('https://fonts.googleapis.com/**', route => route.fulfill({ contentType: 'text/css', body: '' }));
  const publicPage = await visitor.newPage();
  await publicPage.goto(new URL('/b/profile-consistency', page.url()).href);
  for (const width of [320, 360, 390, 768, 1366, 1920]) {
    await publicPage.setViewportSize({ width, height: 900 });
    const layout = await publicPage.evaluate(() => {
      const profile = document.querySelector('.bio-profile'), avatar = profile.querySelector('.bio-avatar').getBoundingClientRect(), name = profile.querySelector('h1').getBoundingClientRect();
      const links = [...document.querySelectorAll('.bio-block > .bio-link')].map(node => node.getBoundingClientRect());
      return { overflow: document.documentElement.scrollWidth > innerWidth, centered: Math.abs(avatar.x + avatar.width / 2 - name.x - name.width / 2) < 1, widths: links.map(rect => Math.round(rect.width)), heights: links.map(rect => Math.round(rect.height)) };
    });
    expect(layout.overflow).toBe(false);expect(layout.centered).toBe(true);
    expect(new Set(layout.widths).size).toBe(1);expect(new Set(layout.heights).size).toBe(1);
    if ([390, 1366].includes(width)) await publicPage.screenshot({ path: info.outputPath('public-' + width + '.png'), fullPage: true });
  }
  await visitor.route(profiles[0], route => route.fulfill({ contentType: 'text/html', body: '<h1>Exact fixture destination</h1>' }));
  await publicPage.locator('.bio-profile .bio-social-instagram').click();
  await publicPage.waitForURL(profiles[0]);
  await expect(publicPage.getByRole('heading', { name: 'Exact fixture destination' })).toBeVisible();
  await visitor.close();
});

test('every template keeps the real profile centered and compact without clipping', async ({ page, context }, info) => {
  await setup(page, context);await page.goto('/bio');
  const templateIds = await page.evaluate(() => window.BioRegistry.templates.map(template => template.id));
  for (const templateId of templateIds) {
    await page.evaluate(templateId => {
      const draft = JSON.parse(document.getElementById('bio-bootstrap').textContent).draft;
      draft.templateId = templateId;draft.appearance = {};
      draft.profile.name = 'A long creator name that must wrap safely';
      draft.profile.socials = Array.from({ length: 15 }, (_, i) => ({ id: 'many-social-' + i, url: 'https://instagram.com/fixture' + i }));
      draft.blocks = ['A short link', 'A longer link to useful creator resources'].map((title, i) => ({ id: 'layout-link-' + i, type: 'link', enabled: true, content: { title, url: 'https://example.org/' + i } }));
      document.getElementById('live-preview').srcdoc = window.BioRenderer.previewDocument(draft);
    }, templateId);
    const frame = page.frameLocator('#live-preview');
    await expect(frame.locator('.bio-surface')).toHaveAttribute('data-look', templateId);
    await expect.poll(() => frame.locator('link[rel=stylesheet]').evaluateAll(links => links.every(link => !!link.sheet))).toBe(true);
    const geometry = await frame.locator('.bio-profile').evaluate(profile => ({ center: getComputedStyle(profile).textAlign, count: profile.querySelectorAll('.bio-social').length, visible: [...profile.querySelectorAll('.bio-social svg')].every(icon => icon.getBoundingClientRect().width >= 20), overflow: document.documentElement.scrollWidth > innerWidth }));
    expect(geometry, templateId).toEqual({ center: 'center', count: 15, visible: true, overflow: false });
    if (['sky-ticket', 'ink-press', 'winter-radio'].includes(templateId)) await page.locator('#live-preview').screenshot({ path: info.outputPath(templateId + '.png') });
  }
});

test('unconfigured legacy drafts inherit in saved previews, intentional empty selections stay empty', async ({ page, context }) => {
  const headers = await setup(page, context);
  const state = (await (await page.request.post('/bio/api/page', { headers, data: { username: 'legacy-icons', content: { templateId: 'ink-press', profile: { name: 'Legacy Fixture', socialsConfigured: true } } } })).json()).data;
  state.draft.profile.socialsConfigured = false;
  expect((await page.request.put('/bio/api/draft', { headers, data: { pageId: state.id, revision: state.revision, content: state.draft } })).ok()).toBe(true);
  const inherited = (await (await page.request.get('/bio/api/page?pageId=' + state.id)).json()).data;
  expect(inherited.draft.profile.socials).toHaveLength(5);
  expect((await page.request.post('/bio/api/publish', { headers, data: { pageId: state.id, revision: inherited.revision } })).status()).toBe(409);
  await page.goto('/bio/preview?page=' + state.id);
  await expect(page.frameLocator('iframe').locator('.bio-profile .bio-socials a')).toHaveCount(5);
  inherited.draft.profile.socialsConfigured = true;inherited.draft.profile.socials = [];
  expect((await page.request.put('/bio/api/draft', { headers, data: { pageId: state.id, revision: inherited.revision, content: inherited.draft } })).ok()).toBe(true);
  await page.reload();await expect(page.frameLocator('iframe').locator('.bio-profile .bio-socials a')).toHaveCount(0);
});
