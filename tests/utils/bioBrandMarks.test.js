process.env.USE_MOCK_DB = 'true';
const sharp = require('sharp');
const registry = require('../../public/js/bio-registry');

test('YouTube monochrome mark retains a transparent play triangle', async () => {
  const svg = registry.socialGlyph('YouTube').replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" style="color:#000" ');
  const { data, info } = await sharp(Buffer.from(svg)).resize(256, 256).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const alpha = (x, y) => data[(y * info.width + x) * info.channels + info.channels - 1];
  expect(alpha(128, 128)).toBe(0);
  expect(alpha(64, 128)).toBe(255);
});

test('repeated brand icons have independent cut-out masks and no remote SVG references', () => {
  const one = registry.socialGlyph('YouTube'), two = registry.socialGlyph('YouTube');
  expect(/<mask id="([^"]+)"/.exec(one)[1]).not.toBe(/<mask id="([^"]+)"/.exec(two)[1]);
  for (const name of ['Instagram', 'YouTube', 'X', 'Facebook', 'LinkedIn', 'TikTok', 'GitHub', 'Spotify']) {
    const svg = registry.socialGlyph(name);
    expect(svg).toContain('data-brand-mark="official"');
    expect(svg).not.toMatch(/<script|<image|\bon\w+=|\bhref=/i);
  }
});
