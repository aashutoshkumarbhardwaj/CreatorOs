'use strict';

const renderer = require('../../public/js/bio-renderer');
const { snapshot } = require('../../utils/smartBioValidation');
const {
  SMART_BIO_SUBPAGES,
  buildSmartBioJsonLd,
  buildPublishedProfileJsonLd,
  buildSmartBioSitemapXml,
  buildLlmsTxt,
  buildLlmsFullTxt,
  getSmartBioSeo,
} = require('../../utils/smartBioSeo');

describe('Smart Bio — Horizontal Icons & Vertical Stack Socials', () => {
  const baseDraft = {
    templateId: 'sky-ticket',
    profile: {
      name: 'Aashutosh Kumar Bhardwaj',
      bio: 'Welcome to my corner of the internet',
      location: 'Noida',
      socialsLayout: 'icons',
      socials: [
        { id: 'soc-11111111', url: 'https://portfolioo-phi-neon.vercel.app' },
        { id: 'soc-22222222', url: 'https://www.linkedin.com/in/aashutoshkumar' },
        { id: 'soc-33333333', url: 'https://github.com/aashutoshkumarbhardwaj' },
      ],
    },
    blocks: [],
    appearance: {},
    seo: {},
  };

  test('renders visible horizontal social icons in default icons mode', () => {
    const html = renderer.render(baseDraft, { preview: true, username: 'aashutoshkumar' });
    expect(html).toContain('data-socials-layout="icons"');
    expect(html).toContain('<nav class="bio-socials"');
    expect(html).toContain('portfolioo-phi-neon.vercel.app');
    expect(html).toContain('bio-social-linkedin');
    expect(html).toContain('bio-social-github');
    expect(html).not.toContain('bio-social-stack-block');
  });

  test('renders the exact same social links as stacked vertical link cards in stack mode', () => {
    const stackDraft = {
      ...baseDraft,
      profile: { ...baseDraft.profile, socialsLayout: 'stack' },
    };
    const html = renderer.render(stackDraft, { preview: true, username: 'aashutoshkumar' });
    expect(html).toContain('data-socials-layout="stack"');
    expect(html).not.toContain('<nav class="bio-socials"');
    expect(html).toContain('bio-social-stack-block');
    expect(html).toContain('social-stack-soc-11111111');
    expect(html).toContain('social-stack-soc-22222222');
    expect(html).toContain('social-stack-soc-33333333');
  });

  test('renders both horizontal icons and stacked vertical cards in both mode', () => {
    const bothDraft = {
      ...baseDraft,
      profile: { ...baseDraft.profile, socialsLayout: 'both' },
    };
    const html = renderer.render(bothDraft, { preview: true, username: 'aashutoshkumar' });
    expect(html).toContain('data-socials-layout="both"');
    expect(html).toContain('<nav class="bio-socials"');
    expect(html).toContain('bio-social-stack-block');
  });

  test('validates socialsLayout in Smart Bio snapshot schema', () => {
    for (const mode of ['icons', 'stack', 'both']) {
      const parsed = snapshot.safeParse({
        ...baseDraft,
        profile: { ...baseDraft.profile, socialsLayout: mode },
      });
      expect(parsed.success).toBe(true);
      expect(parsed.data.profile.socialsLayout).toBe(mode);
    }
    const invalid = snapshot.safeParse({
      ...baseDraft,
      profile: { ...baseDraft.profile, socialsLayout: 'diagonal' },
    });
    expect(invalid.success).toBe(false);
  });
});

describe('Smart Bio — SEO, Sitemap & AI Discovery (llms.txt / JSON-LD)', () => {
  test('generates 4 valid JSON-LD schemas for Smart Bio hub and all subpages', () => {
    const pages = [getSmartBioSeo(''), ...SMART_BIO_SUBPAGES];
    for (const meta of pages) {
      const schemas = buildSmartBioJsonLd(meta, 'https://creatoros.com');
      expect(schemas.map((s) => s['@type'])).toEqual(['WebApplication', 'HowTo', 'BreadcrumbList', 'FAQPage']);
    }
    expect(getSmartBioSeo('unknown-subpage')).toBeNull();
  });

  test('generates ProfilePage + Person JSON-LD with sameAs socials for published creator bios', () => {
    const ld = buildPublishedProfileJsonLd(
      {
        profile: {
          name: 'Aashutosh',
          bio: 'Creator tools builder',
          socials: [{ url: 'https://github.com/aashutosh' }, { url: 'javascript:alert(1)' }],
        },
        seo: { title: 'Aashutosh · CreatorOS', indexable: true },
      },
      'https://creatoros.com/b/aashutosh',
      'aashutosh'
    );
    expect(ld['@type']).toBe('ProfilePage');
    expect(ld.mainEntity['@type']).toBe('Person');
    expect(ld.mainEntity.sameAs).toEqual(['https://github.com/aashutosh']);
  });

  test('builds scalable Smart Bio XML sitemap including published creator handles and valid llms.txt', () => {
    const xml = buildSmartBioSitemapXml('https://creatoros.com', [
      { handle: 'aashutosh', updatedAt: '2026-12-29T00:00:00.000Z' },
      { handle: '../bad-handle', updatedAt: '2026-12-29T00:00:00.000Z' },
    ]);
    expect(xml).toContain('https://creatoros.com/smart-bio</loc>');
    expect(xml).toContain('https://creatoros.com/smart-bio/vs-linktree</loc>');
    expect(xml).toContain('https://creatoros.com/b/aashutosh</loc>');
    expect(xml).not.toContain('../bad-handle');

    const llms = buildLlmsTxt('https://creatoros.com');
    const llmsFull = buildLlmsFullTxt('https://creatoros.com');
    expect(llms).toContain('https://creatoros.com/smart-bio');
    expect(llms).toContain('https://creatoros.com/sitemap-smart-bio.xml');
    expect(llmsFull).toContain('Linktree alternative');
    expect(llmsFull).toContain('ProfilePage');
  });
});
