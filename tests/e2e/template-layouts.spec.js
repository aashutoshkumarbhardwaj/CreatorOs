const { test, expect } = require('@playwright/test');
const ejs = require('ejs');
const path = require('path');
const { templates } = require('../../public/js/bio-registry');
const { render } = require('../../public/js/bio-renderer');
const {buildPageSeo,serializeJsonLd}=require('../../utils/seoCore');

const name = 'Mira Patel';
const username = 'mirapateldesignstudio';
const bio = 'I collect stories about design, travel and independent publishing.';
const urls = ['https://instagram.com/example', 'https://youtube.com/example', 'https://open.spotify.com/example'];
const titles = ['Field notes', 'Download the illustrated guide to independent publishing', 'New work', 'ExploreTheEntireCollectionOfIndependentPublications'];
const url = 'https://example.org/work';

async function fixture(service, theme) {
  const templateId = theme.id;
  if (service === 'bio') {
    const profile = { name, bio, socials: urls.map((url, i) => ({ id: 'social-' + i, url })) };
    const blocks = titles.map((title, i) => ({ id: 'link-' + i, type: 'link', enabled: true, content: { title, url } }));
    const content = { templateId, profile, blocks, seo: {} };
    return ejs.renderFile(path.resolve('view/bio-public.ejs'), {
      content, robots: 'noindex', canonical: '', preview: false, nonce: 'layout',
      markup: render(content, { username, pageId: 'layout' }),
    });
  }
  const page = {
    templateId, title: 'Notes from the studio', description: 'My latest writing and projects.',
    creator: { name, username, description: bio, socials: [...urls,'https://x.com/layoutstudio','https://github.com/layoutstudio'], website: url },
    content: { type: 'doc', content: [
      { type: 'paragraph', content: [{ type: 'text', text: 'These are a few things I’ve made this year.' }] },
      ...titles.map(text => ({ type: 'paragraph', content: [{ type: 'text', text, marks: [{ type: 'link', attrs: { href: url } }] }] })),
    ] },
  };
  return ejs.renderFile(path.resolve('view/creator-resource-public.ejs'), { page, templates: [theme], nonce: 'layout', readerMarkup: require('../../public/js/pages/creator-resource-public'),pageSeo:options=>buildPageSeo(options,{origin:'http://127.0.0.1:3087'}),serializeJsonLd });
}

for (const service of ['bio', 'pages']) {
  test(service + ' public templates load their art and keep real actions usable across widths', async ({ page }, info) => {
    test.setTimeout(180000);
    const errors = [];
    const artwork = new Set();
    page.on('pageerror', e => errors.push(e.message));
    // Render public views locally without creating or publishing user data.
    await page.route('https://**', route => route.abort());
    await page.route('**/test-layout/*', async route => {
      const theme = templates.find(t => route.request().url().endsWith('/' + t.id));
      await route.fulfill({ contentType: 'text/html', body: await fixture(service, theme) });
    });
    for (const t of templates) {
      await page.goto('/test-layout/' + t.id);
      const surface = page.locator('[data-look]');
      await expect(surface).toHaveAttribute('data-look', t.id);
      await expect(surface.locator('.demo-portrait')).toHaveCount(0);
      await expect(surface.locator('.bio-social,.resource-profile-links a')).toHaveCount(service==='pages'?6:urls.length);
      const actions = surface.locator('.bio-block-link .bio-link,.page-button');
      await expect(actions).toHaveCount(titles.length);
      await expect(actions.first()).toHaveAttribute('href', service === 'bio' ? '/r/layout.link-0' : url);
      if (t.category !== 'Signature') {
        const src = await surface.evaluate(async el => {
          const art = [getComputedStyle(el), getComputedStyle(el, '::before')].map(style => style.backgroundImage).join(',');
          const file = art.match(/url\("([^"]+)"\)/)?.[1];
          if (!file) return '';
          const img = new Image();
          img.src = file;
          await img.decode();
          return file;
        });
        expect(src, t.id).toContain('/assets/editions/' + t.id + '.');
        artwork.add(src);
      }
      for (const width of [320, 390, 768, 1366, 1920]) {
        await page.setViewportSize({ width, height: width < 700 ? 844 : 960 });
        const issues = await actions.evaluateAll(links => {
          const out = [];
          const reader = document.querySelector('.reader');
          if (reader) {
            const profile = reader.querySelector('.author');
            const article = reader.querySelector('article');
            if (profile.scrollWidth > profile.clientWidth + 1) out.push('profile overflow');
            if (article.scrollWidth > article.clientWidth + 1) out.push('article overflow');
            for (const target of profile.querySelectorAll('a[href]')) {
              const rect = target.getBoundingClientRect();
              if (rect.width < 44 || rect.height < 44 || rect.left < 0 || rect.right > innerWidth + 1) {
                out.push('profile action ' + target.textContent);
              }
            }
          }
          if (document.documentElement.scrollWidth > innerWidth + 1) out.push('horizontal scroll');
          for (const link of links) {
            const rect = link.getBoundingClientRect();
            if (rect.left < 0 || rect.right > innerWidth + 1 || rect.height < 44 ||
              link.scrollWidth > link.clientWidth + 1 || link.closest('article')?.scrollWidth > link.closest('article')?.clientWidth + 1) out.push(link.textContent);
          }
          return out;
        });
        if (issues.length) errors.push({ template: t.id, width, issues });
        if ([390, 1366].includes(width) && ['aurora', 'digital', 'developer', 'botanical', 'sunset', 'luxury-noir'].includes(t.id)) {
          await page.screenshot({ path: info.outputPath(t.id + '-' + width + '.png'), fullPage: true });
        }
      }
    }
    expect(artwork.size).toBe(39);
    expect(errors).toEqual([]);
  });
}
