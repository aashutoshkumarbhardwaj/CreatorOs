const parseAlias = require('../../public/js/titli-alias');
const { urlShortenSchema } = require('../../middleware/validators');

describe('Titli beta alias rules', () => {
  it.each([
    ['  My KEYword 007 ', 'my-keyword-007'],
    ['01234', '01234'],
    ['sale-🔥', 'sale-🔥'],
    ['❤️', '❤️'],
    ['🇮🇳', '🇮🇳'],
    ['👩🏽‍💻', '👩🏽‍💻'],
    ['my_link', 'my_link'],
    ['', ''],
  ])('normalizes %s for preview and creation', (input, expected) => {
    expect(parseAlias(input)).toEqual({ alias: expected });
    expect(urlShortenSchema.parse({ redirectUrl: 'https://example.org/', customSlug: input }).customSlug).toBe(expected);
  });

  it.each([
    'ab', 'a'.repeat(33), '🦋'.repeat(5), 'abc/def', 'x?query', 'x#fragment',
    'abc%2F123', 'bad\\alias', 'bad\u202Etext', 'foo\u200Dbar', 'foo\u200Bbar',
    '🏽', '#️⃣', 'a..b', '<img>', 'foo\nbar', '🎁\u200D',
  ])('rejects unsupported input %j', customSlug => {
    expect(urlShortenSchema.safeParse({ redirectUrl: 'https://example.org/', customSlug }).success).toBe(false);
  });
});
