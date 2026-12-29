'use strict';

const renderer = require('../../public/js/bio-renderer');
const { snapshot } = require('../../utils/smartBioValidation');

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
