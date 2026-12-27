const { handoff } = require('../../services/superLink');
const { destination, previewDocument } = require('../../public/js/bio-renderer');
const { snapshot } = require('../../utils/smartBioValidation');

describe('Super Link destinations', () => {
  test.each([
    ['https://www.youtube.com/watch?v=abc123&t=10#chapter', 'com.google.android.youtube'],
    ['https://instagram.com/reel/abc/?ref=bio', 'com.instagram.android'],
    ['https://open.spotify.com/track/abc', 'com.spotify.music'],
    ['https://www.amazon.in/dp/B0123?tag=creator-21', 'in.amazon.mShop.android.shopping'],
    ['https://www.flipkart.com/item/p/123', 'com.flipkart.android'],
  ])('retains the entire destination for %s', (url, pkg) => {
    const target = handoff(url, 'Android');
    expect(target.destination).toBe(url);
    expect(target.appUrl).toBe(`intent:${url.slice(6)}#Intent;scheme=https;package=${pkg};S.browser_fallback_url=${encodeURIComponent(url)};end`);
    expect(handoff(url, 'iPhone').appUrl).toBe(url);
    expect(handoff(url, 'Macintosh')).toBeNull();
  });
  test.each(['https://youtube.com.attacker.org/watch?v=x', 'https://shop.example.org/item', 'https://evil.youtube.com/path'])('uses HTTPS for unmapped hosts %s', url => {
    expect(handoff(url, 'Android').appUrl).toBe(url);
  });
  test.each(['javascript:alert(1)', 'intent://evil', 'https://name:pass@youtube.com/', 'http://youtube.com/', 'https://127.0.0.1/', 'https://localhost/', 'https://youtube.com/\n#Intent;package=evil;end'])('rejects unsafe handoffs %s', url => {
    expect(handoff(url, 'Android')).toBeNull();
  });
  test('preview and visitor resolution share exact account, item and contact destinations', () => {
    const content = snapshot.parse({ profile: { name: 'Link test', socials: [{ id: 'social-one', url: 'https://instagram.com/artist/?ref=bio#work' }] }, blocks: [
      { id: 'link-one', type: 'link', content: { url: 'https://example.org/work?ref=bio#one' } },
      { id: 'list-one', type: 'social', content: { items: [{ id: 'item-one', url: 'https://youtube.com/@artist' }] } },
      { id: 'email-one', type: 'email', content: { email: 'hello+work@example.org' } },
      { id: 'phone-one', type: 'phone', content: { phone: '+91 98765 43210' } },
      { id: 'hidden-one', type: 'link', enabled: false, content: { url: 'https://example.org/hidden' } },
    ] });
    expect(destination(content, 'social-one')).toBe(content.profile.socials[0].url);
    expect(destination(content, 'link-one')).toBe(content.blocks[0].content.url);
    expect(destination(content, 'list-one', 'item-one')).toBe('https://youtube.com/@artist');
    expect(destination(content, 'email-one')).toBe('mailto:hello%2Bwork@example.org');
    expect(destination(content, 'phone-one')).toBe('tel:+919876543210');
    expect(destination(content, 'hidden-one')).toBeNull();
    const preview = previewDocument(content);
    expect(preview).toContain('href="https://example.org/work?ref=bio#one" target="_blank"');
    expect(preview).not.toContain('href="/r/');
    expect(previewDocument(content, { sample: true })).toContain('href="#" tabindex="-1" aria-disabled="true"');
  });
});
