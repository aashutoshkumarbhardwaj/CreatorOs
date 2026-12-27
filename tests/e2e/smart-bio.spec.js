const { test, expect } = require('@playwright/test');
const sharp = require('sharp');
test('a real creator builds, publishes, shares, measures, updates, and unpublishes a page', async ({ page, browser }, info) => {
  test.setTimeout(180_000);
  page.setDefaultTimeout(10000);
  const errors = [], bioAssetFailures = [];
  page.on('pageerror', e => errors.push(e.message));
  // Template gallery previews use disposable srcdoc iframes. Chromium reports
  // their in-flight stylesheet fetches as ERR_ABORTED when a lazy frame is
  // unloaded/replaced. That is not a failed stylesheet; the gallery assertions
  // below verify the stylesheet sheet is present in every preview we inspect.
  page.on('requestfailed', request => {
    if (!/\/css\/smart-bio-public\.css/.test(request.url())) return;
    const error = request.failure()?.errorText || 'unknown request failure';
    if (error !== 'net::ERR_ABORTED') bioAssetFailures.push(`${request.url()}: ${error}`);
  });
  await page.goto('/login');
  await page.locator('input[name="email"]').fill('creator@bio.test');
  await page.locator('input[name="password"]').fill('BioBrowserTest123!');
  await Promise.all([page.waitForURL(/dashboard/), page.locator('form[action="/login"] button[type="submit"]').click()]);
  await page.goto('/bio');
  await expect(page.getByRole('heading', { name: 'Your Smart Bio', exact: true })).toBeVisible();
  const previewResizer = page.getByRole('separator', { name: 'Resize live preview panel' });
  expect(await previewResizer.evaluate(element => getComputedStyle(element).cursor)).toBe('col-resize');
  const previewWidthBefore = await page.locator('.bio-editor-grid').evaluate(element => parseFloat(getComputedStyle(element).gridTemplateColumns.split(' ').at(-1)));
  const previewHandle = await previewResizer.boundingBox();
  await page.mouse.move(previewHandle.x + 6, previewHandle.y + 240); await page.mouse.down(); await page.mouse.move(previewHandle.x - 36, previewHandle.y + 240); await page.mouse.up();
  const previewWidthAfter = await page.locator('.bio-editor-grid').evaluate(element => parseFloat(getComputedStyle(element).gridTemplateColumns.split(' ').at(-1)));
  expect(previewWidthAfter).toBeGreaterThanOrEqual(previewWidthBefore + 32);
  await page.locator('#claim-username').fill('taylor-studio');
  await page.getByRole('button', { name: 'Create my page' }).click();
  await expect(page.locator('#claim-panel')).toBeHidden();
  await page.getByLabel('Display name', { exact: true }).fill('Taylor Reed');
  const bioField = page.getByLabel('Bio', { exact: true });
  await bioField.fill(Array.from({ length: 101 }, (_, index) => `word${index}`).join(' '));
  const first100Words = Array.from({ length: 100 }, (_, index) => `word${index}`).join(' ');
  await expect(bioField).toHaveValue(first100Words);
  await expect(page.locator('#bio-word-counter')).toHaveText('100 / 100 words');
  await bioField.fill('Designer and educator sharing practical ideas for creative work');
  await expect(page.locator('#save-status')).toHaveText('Saved');
  await page.locator('#publish').click();
  await expect(page.locator('#publishing-status')).toHaveText('Published');
  await page.reload();
  await expect(page.getByLabel('Display name', { exact: true })).toHaveValue('Taylor Reed');
  const email = page.locator('[data-path="profile.contactEmail"]');
  await email.fill('not-an-email');
  await expect(email).toHaveAttribute('aria-invalid', 'true');
  await expect(email.locator('xpath=../..').locator('.bio-inline-error')).toContainText('valid email');
  await expect(page.locator('#bio-alert')).toBeHidden();
  await email.fill('');
  await expect(page.locator('#save-status')).toHaveText('Saved');
  while (await page.locator('#social-accounts .bio-social-act.is-remove').count()) {
    await page.locator('#social-accounts .bio-social-act.is-remove').first().click();
  }
  await page.locator('#add-social').click();
  await page.locator('#social-platforms').getByRole('button', { name: 'Email', exact: true }).click();
  await page.getByLabel('Email address').fill('hello@taylor.example');
  await page.getByRole('button', { name: 'Add account' }).click();
  await expect(email).toHaveValue('hello@taylor.example');
  for (const [platform, inputName, value] of [['Instagram', 'Instagram username', 'taylor.creates'], ['YouTube', 'YouTube username', '@taylorcreates'], ['X', 'X username', 'taylorcreates'], ['Facebook', 'Facebook username', 'taylor.creates'], ['GitHub', 'GitHub username', 'taylorcreates']]) {
    await page.locator('#add-social').click();
    await page.locator('#social-platforms').getByRole('button', { name: platform, exact: true }).click();
    await page.getByLabel(inputName).fill(value);
    await page.getByRole('button', { name: 'Add account' }).click();
  }
  await page.getByRole('button', { name: 'Move Instagram down' }).click();
  await expect(page.frameLocator('#live-preview').locator('link[href*="fonts.googleapis.com"]')).toHaveCount(1);
  const image = await sharp({ create: { width: 64, height: 64, channels: 3, background: '#e9bd66' } }).png().toBuffer();
  const chooser = page.waitForEvent('filechooser'); await page.getByRole('button', { name: 'Upload profile photo' }).click();
  await (await chooser).setFiles({ name: 'profile.png', mimeType: 'image/png', buffer: image });
  await expect(page.locator('[data-path="profile.avatarUrl"]')).toHaveValue(/bio-media/);
  const onlySocials = page.frameLocator('#live-preview').locator('.bio-profile .bio-socials');
  await expect(onlySocials.locator('a')).toHaveCount(6);
  await expect(onlySocials.locator('a[href="mailto:hello@taylor.example"]')).toHaveCount(1);
  await expect(onlySocials.locator('svg text')).toHaveCount(0);
  await expect(page.frameLocator('#live-preview').locator('.bio-empty')).toHaveCount(0);
  const accounts = await onlySocials.locator('a').evaluateAll(nodes => nodes.map(node => node.getBoundingClientRect().toJSON()));
  expect(new Set(accounts.map(rect => Math.round(rect.top))).size).toBeLessThanOrEqual(2);
  await page.locator('#live-preview').screenshot({ path: info.outputPath('account-list.png') });
  await page.locator('#bio-nav [data-section=blocks]').click();
  await page.locator('#add-block').click();
  await page.getByRole('button', { name: 'Website link', exact: true }).click();
  const first = page.locator('.bio-block-editor').first();
  await first.getByLabel('Title', { exact: true }).fill('My portfolio');
  await first.getByLabel('Destination URL', { exact: true }).fill('https://example.org/portfolio');
  await page.locator('#add-block').click();
  await page.getByRole('button', { name: 'Featured link', exact: true }).click();
  const second = page.locator('.bio-block-editor').nth(1);
  await second.getByLabel('Title', { exact: true }).fill('Read my notes');
  await second.getByLabel('Destination URL', { exact: true }).fill('https://example.org/notes');
  await second.locator('.bio-drag-handle').dragTo(first.locator('.bio-block-top'));
  await expect(page.locator('.bio-block-editor').first().getByLabel('Title', { exact: true })).toHaveValue('Read my notes');
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await second.getByRole('button', { name: 'Move Featured link up' }).click();
  await expect(page.locator('.bio-block-editor').first().getByLabel('Title', { exact: true })).toHaveValue('Read my notes');
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(page.locator('.bio-block-editor').first().getByLabel('Title', { exact: true })).toHaveValue('My portfolio');
  await page.getByRole('button', { name: 'Redo', exact: true }).click();
  await page.locator('#bio-nav [data-section=templates]').click();
  const catalog = require('../../public/js/bio-registry').templates;
  await expect(page.locator('.bio-template-card')).toHaveCount(catalog.length);
  await page.locator('#bio-toast').evaluate(node => { node.hidden = true; });
  const templateNames = [];
  const templateCaptures = [];
  const phones = [];
  for (let i = 0; i < await page.locator('.bio-template-card').count(); i += 1) {
    const card = page.locator('.bio-template-card').nth(i);
    await card.scrollIntoViewIfNeeded();
    const name = await card.locator('h2').textContent();
    templateNames.push(name.trim());
    const frame = card.locator('iframe');
    await frame.contentFrame().locator('.bio-page').waitFor();
    const styleState = await frame.evaluate(element => {
      const doc = element.contentDocument;
      const link = [...doc.querySelectorAll('link[rel="stylesheet"]')].find(item => item.href.endsWith('/css/smart-bio-public.css'));
      const page = doc.querySelector('.bio-page'), cardSurface = doc.querySelector('.bio-block');
      return { stylesheetLoaded: Boolean(link?.sheet), maxWidth: getComputedStyle(page).maxWidth, background: getComputedStyle(doc.querySelector('.bio-surface')).backgroundColor, radius: getComputedStyle(cardSurface).borderRadius, frameWidth: element.getBoundingClientRect().width, sampleWidth: element.parentElement.clientWidth };
    });
    expect(styleState.stylesheetLoaded, `${name} public stylesheet`).toBe(true);
    const sample = frame.contentFrame().locator('.sample-phone');
    await expect(sample.locator('.demo-portrait')).toBeVisible();
    await expect(sample.locator('.bio-social')).toHaveCount(5);
    expect(await sample.evaluate(el => {
      const last = el.querySelector('.bio-block:last-child');
      return last.getBoundingClientRect().bottom <= el.ownerDocument.defaultView.innerHeight;
    }), name + ' shows every button').toBe(true);
    await frame.evaluate(element => element.contentDocument.fonts.ready);
    const phone = await card.locator('.bio-template-sample').screenshot();
    phones.push({ name, image: phone.toString('base64') });
    expect(styleState.maxWidth).not.toBe('none');
    expect(Math.abs(styleState.frameWidth - styleState.sampleWidth), `${name} preview fills its gallery card`).toBeLessThan(2);
    const image = await card.screenshot({ path: info.outputPath(`template-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.png`) });
    templateCaptures.push({ name, image: image.toString('base64') });
  }
  expect(templateNames.sort()).toEqual(catalog.map(t => t.name).sort());
  expect(templateNames).toEqual(expect.arrayContaining(['Pure White', 'Obsidian', 'Soft Paper', 'Emerald Minimal', 'Social Spectrum', 'Creator Spotlight', 'Influencer Glow', 'Digital Creator', 'Ocean Glass', 'Aurora', 'Midnight Sky', 'Frosted Studio', 'Creator Bento', 'Developer Bento', 'Visual Portfolio', 'Product Showcase', 'Modern Magazine', 'Luxury Noir', 'Fashion Editorial', 'Studio Serif', 'Bubblegum', 'Retro Wave', 'Pixel Club', 'Pop Art', 'Musician Studio', 'Podcast Studio', 'Video Creator', 'Artist Canvas', 'Botanical', 'Sunset', 'Festive Studio', 'Soft Bloom', 'Influencer Studio', 'Personal Brand', 'Agency Studio', 'Digital Storefront', 'Midnight', 'Neo Brutalism']));
  expect(new Set(await Promise.all(Array.from({ length: catalog.length }, (_, i) => page.locator('.bio-template-card iframe').nth(i).evaluate(element => getComputedStyle(element.contentDocument.querySelector('.bio-surface')).backgroundColor)))).size).toBeGreaterThan(20);
  await page.screenshot({ path: info.outputPath('templates-gallery.png'), fullPage: true });
  const contactSheet = await page.context().newPage();
  await contactSheet.setViewportSize({ width: 1600, height: 1200 });
  const contactCards = templateCaptures.map(({ name, image }) => `<article><img src="data:image/png;base64,${image}" alt=""><h2>${name.replace(/[&<>\"]/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[character])}</h2></article>`).join('');
  await contactSheet.setContent(`<!doctype html><html lang="en"><meta charset="utf-8"><title>CreatorOS Smart Bio templates</title><style>*{box-sizing:border-box}body{margin:0;padding:28px;background:#f3f5f3;color:#202824;font:14px system-ui,sans-serif}h1{font-size:26px;margin:0 0 20px}main{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:14px}article{background:#fff;border:1px solid #dfe5e1;border-radius:10px;padding:10px}img{width:100%;height:320px;object-fit:contain;object-position:top;background:#f7f8f6}h2{font-size:14px;margin:8px 0 2px}</style><h1>CreatorOS Smart Bio · ${catalog.length} templates</h1><main>${contactCards}</main></html>`);
  await contactSheet.screenshot({ path: info.outputPath('templates-contact-sheet.png'), fullPage: true });
  await contactSheet.setViewportSize({ width: 980, height: 1000 });
  await contactSheet.setContent(`<!doctype html><style>
    body{background:#f3f6f6;font:600 20px Arial;color:#161820;margin:40px}
    main{display:grid;grid-template-columns:repeat(3,1fr);gap:40px 28px;text-align:center}
    img{display:block;margin:auto;width:246px;border-radius:15% / 7.25%;box-shadow:0 0 0 2px #666,0 0 0 3px #141414,0 15px 30px #16242818}
    figure{margin:0}figcaption{margin-top:20px}</style><main></main>`);
  const showPhones = photos => contactSheet.evaluate(async photos => {
    document.querySelector('main').replaceChildren();
    for (const { name, image } of photos) {
      const frame = document.createElement('figure');
      const label = document.createElement('figcaption');
      label.textContent = name;
      const pic = new Image();
      pic.src = 'data:image/png;base64,' + image;
      frame.append(pic, label);
      document.querySelector('main').append(frame);
    }
    return Promise.all(Array.from(document.images, pic => pic.decode()));
  }, photos);
  await showPhones(phones.slice(0, 9));
  await contactSheet.screenshot({ path: info.outputPath('signature-collection.png'), fullPage: true });
  await contactSheet.setViewportSize({ width: 1440, height: 900 });
  await contactSheet.addStyleTag({content:'main{grid-template-columns:repeat(6,1fr)}img{width:194px}figcaption{font-size:17px}'});
  await showPhones(phones.slice(9));
  await contactSheet.screenshot({ path: info.outputPath('editions.png'), fullPage: true });
  await contactSheet.close();
  const signature = page.locator('.bio-template-card[data-template-id="winter-radio"]');
  await signature.getByRole('button', { name: 'My content' }).click();
  await expect(page.frameLocator('#large-preview').locator('[data-look="winter-radio"]')).toBeVisible();
  await expect(page.frameLocator('#large-preview').locator('.demo-portrait')).toHaveCount(0);
  await page.locator('#apply-preview-template').click();
  await page.locator('#save').click();
  await expect(page.locator('#save-status')).toHaveText('Saved');
  await expect(page.frameLocator('#live-preview').locator('[data-look="winter-radio"]')).toBeAttached();
  const template = page.locator('.bio-template-card').filter({ has: page.getByRole('heading', { name: 'Midnight', exact: true }) });
  await template.getByRole('button', { name: 'My content' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.locator('#apply-preview-template').click();
  await page.locator('#bio-nav [data-section=editor]').click();
  await page.locator('#save').click();
  await expect(page.locator('#save-status')).toHaveText('Saved');
  await page.reload();
  await expect(page.frameLocator('#live-preview').locator('.bio-profile')).toHaveCSS('text-align', 'center');
  await page.locator('#publish').click();
  await expect(page.locator('#publishing-status')).toHaveText('Published');
  await expect(page.locator('#public-url')).toHaveText('http://127.0.0.1:3087/b/taylor-studio');
  await page.locator('#bio-nav [data-section=editor]').click();
  await page.screenshot({ path: info.outputPath('editor-desktop.png'), fullPage: true });
  const anonymous = await browser.newContext({ viewport: { width: 390, height: 844 }, userAgent: 'Mozilla/5.0 iPhone Mobile Safari/605.1.15' });
  const visitor = await anonymous.newPage();
  await visitor.addInitScript(() => {
    window.bioMetrics = { lcpMs: 0, cls: 0 };
    new PerformanceObserver(list => { for (const entry of list.getEntries()) window.bioMetrics.lcpMs = entry.startTime; }).observe({ type: 'largest-contentful-paint', buffered: true });
    new PerformanceObserver(list => { for (const entry of list.getEntries()) if (!entry.hadRecentInput) window.bioMetrics.cls += entry.value; }).observe({ type: 'layout-shift', buffered: true });
  });
  await visitor.goto('/b/taylor-studio');
  await expect(visitor.getByRole('heading', { name: 'Taylor Reed', exact: true })).toBeVisible();
  await expect(visitor.getByRole('navigation', { name: 'Social accounts' }).getByRole('link')).toHaveCount(6);
  await expect(visitor.locator('.bio-profile a[href="mailto:hello@taylor.example"]')).toBeVisible();
  const instagramLink = visitor.getByRole('navigation', { name: 'Social accounts' }).getByRole('link', { name: 'Instagram' });
  await expect(instagramLink).toHaveAttribute('href', /\/r\//);
  const instagramRedirect = await anonymous.request.get(await instagramLink.getAttribute('href'), { maxRedirects: 0 });
  expect(instagramRedirect.headers().location).toBe('https://www.instagram.com/taylor.creates');
  await expect(visitor.getByRole('link', { name: /My portfolio/ })).toHaveAttribute('href', /\/r\//);
  await visitor.screenshot({ path: info.outputPath('public-mobile.png'), fullPage: true });
  const metrics = await visitor.evaluate(() => { const n = performance.getEntriesByType('navigation')[0]; return { ...window.bioMetrics, ttfbMs: n.responseStart - n.requestStart, domContentLoadedMs: n.domContentLoadedEventEnd, htmlBytes: n.encodedBodySize, resources: performance.getEntriesByType('resource').map(r => ({ url: new URL(r.name).pathname, bytes: r.encodedBodySize })), conditions: 'Local loopback, cached Chromium, 390×844 viewport, no CPU/network throttling, two-link page with an 8-bit fixture avatar. Not a Lighthouse run.' }; });
  require('fs').writeFileSync(info.outputPath('performance.json'), JSON.stringify(metrics, null, 2));
  const href = await visitor.getByRole('link', { name: /My portfolio/ }).getAttribute('href');
  const redirect = await anonymous.request.get(href, { maxRedirects: 0 });
  expect(redirect.status()).toBe(302); expect(redirect.headers().location).toBe('https://example.org/portfolio');
  await page.getByLabel('Bio', { exact: true }).fill('A new draft that is not live yet');
  await page.locator('#save').click();
  await expect(page.locator('#save-status')).toHaveText('Saved');
  await visitor.reload(); await expect(visitor.getByText('A new draft that is not live yet')).toHaveCount(0);
  await page.locator('#publish').click();
  await expect(page.locator('#save-status')).toHaveText('Saved');
  await visitor.reload(); await expect(visitor.getByText('A new draft that is not live yet')).toBeVisible();
  expect(bioAssetFailures).toEqual([]);
  expect(errors).toEqual([]);
  const stats = await page.request.get('/bio/api/analytics');
  expect(stats.ok()).toBeTruthy();
  expect((await stats.json()).data.clicks).toBe(2);
  for (const width of [320, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await visitor.setViewportSize({ width, height: 900 });
    expect(await visitor.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator('#mobile-preview').click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.getByRole('button', { name: 'Close', exact: true }).click();
  await page.screenshot({ path: info.outputPath('editor-mobile.png'), fullPage: true });
  await page.reload();
  const { page: current, csrfToken } = await page.locator('#bio-bootstrap').evaluate(node => JSON.parse(node.textContent));
  const offline = await page.request.post('/bio/api/unpublish', {
    headers: { 'x-csrf-token': csrfToken }, data: { pageId: current.id, revision: current.revision },
  });
  expect(offline.ok()).toBeTruthy();
  await page.reload();
  await expect(page.locator('#publishing-status')).toHaveText('Unpublished');
  const removed = await visitor.goto('/b/taylor-studio'); expect(removed.status()).toBe(404);
  expect(errors).toEqual([]);
  await anonymous.close();
});

test('network recovery retains edits and conflicting tabs cannot silently overwrite each other', async ({ page, context }) => {
  await page.goto('/login');
  await page.locator('input[name="email"]').fill('creator@bio.test'); await page.locator('input[name="password"]').fill('BioBrowserTest123!');
  await Promise.all([page.waitForURL(/dashboard/), page.locator('form[action="/login"] button[type="submit"]').click()]);
  await page.goto('/bio');
  await page.route('**/bio/api/draft', route => route.abort());
  await page.getByLabel('Bio', { exact: true }).fill('My edits survive a network interruption');
  await page.locator('#save').click();
  await expect(page.locator('#bio-alert')).toContainText('Network interrupted');
  await expect(page.getByLabel('Bio', { exact: true })).toHaveValue('My edits survive a network interruption');
  await page.unroute('**/bio/api/draft');
  await page.locator('#save').click(); await expect(page.locator('#save-status')).toHaveText('Saved');
  const other = await context.newPage(); await other.goto('/bio');
  await page.getByLabel('Display name', { exact: true }).fill('First tab wins safely');
  await page.locator('#save').click(); await expect(page.locator('#save-status')).toHaveText('Saved');
  await other.getByLabel('Display name', { exact: true }).fill('Second tab keeps a recoverable draft');
  await other.locator('#save').click();
  await expect(other.getByRole('alert')).toContainText('another tab');
  await expect(other.getByLabel('Display name', { exact: true })).toHaveValue('Second tab keeps a recoverable draft');
  await expect(other.locator('#save-status')).toContainText('conflict');
  await page.reload(); await expect(page.getByLabel('Display name', { exact: true })).toHaveValue('First tab wins safely');
});
