process.env.USE_MOCK_DB = 'false';
process.env.JWT_SECRET = 'fake-tools-fixture-secret-only';
delete process.env.MONGODB_URI;
for (const key of ['REDIS_URI', 'REDIS_URL', 'OPENAI_API_KEY']) delete process.env[key];

const request = require('supertest');
const jwt = require('jsonwebtoken');
const sharp = require('sharp');
const User = require('../../model/user');
const services = require('../../services.config');
const navigation = require('../../navigation.config');
const { optimizeStickerPng, isValidPngBuffer, MAX_INPUT_BYTES } = require('../../services/stickerOptimizer');
const { sanitizeDownloadName } = require('../../controller/fakeToolsController');
const clientHelpers = require('../../public/js/pages/fake-tools');
const app = require('../../index');

let server;
let owner;
let cookie;
let sampleStickerPng;

const call = (method, url, cookies = cookie) =>
  request(server)[method](url)
    .set('Cookie', cookies)
    .set('Accept', 'application/json')
    .set('X-CSRF-Token', 'fake-tools-csrf');

beforeAll(async () => {
  server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));

  owner = await User.create({
    name: 'Sticker Studio Fixture',
    email: 'stickers@fixture.test',
    password: 'local-test-password',
    isVerified: true,
    alias: 'ashu.creates',
  });

  cookie = [
    `token=${jwt.sign({ id: String(owner._id), email: owner.email, name: owner.name }, process.env.JWT_SECRET)}`,
    '_csrf=fake-tools-csrf',
  ];

  // Create a realistic 1440x540 transparent PNG with anti-aliased SVG sticker artwork
  const svg = Buffer.from(`
    <svg width="1440" height="540" xmlns="http://www.w3.org/2000/svg">
      <rect x="60" y="60" width="1320" height="420" rx="72" fill="#ffffff"/>
      <circle cx="180" cy="190" r="68" fill="#d4a373"/>
      <rect x="290" y="130" width="420" height="42" rx="14" fill="#161616"/>
      <rect x="290" y="200" width="880" height="36" rx="12" fill="#333333"/>
      <rect x="290" y="260" width="640" height="36" rx="12" fill="#333333"/>
      <rect x="290" y="330" width="380" height="26" rx="10" fill="#71717a"/>
    </svg>
  `);
  sampleStickerPng = await sharp(svg).png({ compressionLevel: 1 }).toBuffer();
});

afterAll(async () => {
  await new Promise((resolve) => server.close(resolve));
});

describe('InstaTools — Service Registration & Page Rendering', () => {
  test('registers InstaTools in services.config and sidebar navigation', () => {
    const svc = services.find((item) => item.key === 'instatools');
    expect(svc).toBeDefined();
    expect(svc.name).toBe('InstaTools');
    expect(svc.route).toBe('/services/instatools');
    expect(svc.status).toBe('available');

    const nav = navigation();
    expect(nav.serviceLinks.some((item) => item.key === 'instatools')).toBe(true);
  });

  test('protects /services/instatools, redirects legacy /services/fake-tools, and renders CSP-safe markup', async () => {
    const legacy = await request(server).get('/services/fake-tools');
    expect(legacy.status).toBe(301);
    expect(legacy.headers.location).toBe('/services/instatools');

    const unauth = await request(server).get('/services/instatools').set('Accept', 'application/json');
    expect(unauth.status).toBe(401);

    const res = await call('get', '/services/instatools');
    expect(res.status).toBe(200);
    for (const text of [
      'InstaTools',
      'Story &amp; Hook Sticker Studio',
      'Comment Generator',
      'Question Box',
      'Poll Generator',
      'Light Sticker',
      'Dark Sticker',
      'Full HD',
      '2x HD',
      'Transparent Cutout',
      'Story Frame',
      'Copy Sticker',
      'Generate Preview',
      'name="csrf-token" content="fake-tools-csrf"',
    ]) {
      expect(res.text).toContain(text);
    }
    // Strict CSP check: no inline onclick handlers in rendered template
    expect(res.text).not.toMatch(/\sonclick=/i);
  });

  test('serves public SEO pages for InstaTools hub and all 3 tools with valid JSON-LD and sitemap', async () => {
    for (const routePath of [
      '/instatools',
      '/instatools/comment-generator',
      '/instatools/question-box',
      '/instatools/poll-generator',
    ]) {
      const res = await request(server).get(routePath);
      expect(res.status).toBe(200);
      expect(res.text).toContain('name="robots" content="index, follow');
      expect(res.text).toContain('rel="canonical"');
      expect(res.text).toContain('name="creatoros-trace-id"');
      const ldMatches = [...res.text.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
      expect(ldMatches.length).toBe(4);
      expect(ldMatches.map((m) => JSON.parse(m[1])['@type'])).toEqual([
        'WebApplication',
        'HowTo',
        'BreadcrumbList',
        'FAQPage',
      ]);
    }

    const sitemap = await request(server).get('/sitemap-instatools.xml');
    expect(sitemap.status).toBe(200);
    expect(sitemap.headers['content-type']).toContain('application/xml');
    expect(sitemap.text).toContain('/instatools/comment-generator</loc>');
    expect(sitemap.text).toContain('/instatools/question-box</loc>');
    expect(sitemap.text).toContain('/instatools/poll-generator</loc>');

    const pubOpt = await request(server)
      .post('/api/public/instatools/optimize')
      .field('quality', 'low')
      .attach('sticker', sampleStickerPng, { filename: 'sticker.png', contentType: 'image/png' });
    expect(pubOpt.status).toBe(200);
    expect(pubOpt.headers['content-type']).toContain('image/png');
  });
});

describe('Fake Tools — Sticker Optimizer Service & Edge Cases', () => {
  test('optimizes transparent PNG across low, sd, hd, and full_hd tiers with alpha preserved', async () => {
    const results = {};
    for (const tier of ['low', 'sd', 'hd', 'full_hd']) {
      const out = await optimizeStickerPng(sampleStickerPng, tier);
      expect(isValidPngBuffer(out.buffer)).toBe(true);
      expect(out.optimizedBytes).toBeLessThan(out.originalBytes);
      const meta = await sharp(out.buffer).metadata();
      expect(meta.format).toBe('png');
      expect(meta.hasAlpha).toBe(true);
      results[tier] = out;
    }

    expect(results.low.width).toBeLessThanOrEqual(results.sd.width);
    expect(results.sd.width).toBeLessThanOrEqual(results.hd.width);
    expect(results.hd.width).toBeLessThanOrEqual(results.full_hd.width);
  });

  test('rejects invalid buffers, invalid quality tiers, and oversized payloads', async () => {
    await expect(optimizeStickerPng(Buffer.from('not-a-png'), 'hd')).rejects.toMatchObject({ statusCode: 400 });
    await expect(optimizeStickerPng(sampleStickerPng, 'ultra_99x')).rejects.toMatchObject({ statusCode: 400 });
    const huge = Buffer.alloc(MAX_INPUT_BYTES + 16);
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(huge);
    await expect(optimizeStickerPng(huge, 'hd')).rejects.toMatchObject({ statusCode: 413 });
  });

  test('sanitizes download filenames safely', () => {
    expect(sanitizeDownloadName('../../etc/passwd')).toBe('etc-passwd.png');
    expect(sanitizeDownloadName('   ')).toBe('creatoros-sticker.png');
    expect(sanitizeDownloadName('CreatorOS Comment Full_HD')).toBe('creatoros-comment-full_hd.png');
  });
});

describe('Fake Tools — Optimization API Routes', () => {
  test('GET /api/fake-tools/tiers returns all 4 quality tiers for authenticated users', async () => {
    expect((await request(server).get('/api/fake-tools/tiers').set('Accept', 'application/json')).status).toBe(401);
    const res = await call('get', '/api/fake-tools/tiers');
    expect(res.status).toBe(200);
    expect(res.body.data.map((t) => t.id)).toEqual(['low', 'sd', 'hd', 'full_hd']);
  });

  test('POST /api/fake-tools/optimize enforces auth, CSRF, PNG validation, and returns compressed PNG', async () => {
    // Missing CSRF -> 403
    const noCsrf = await request(server)
      .post('/api/fake-tools/optimize')
      .set('Cookie', cookie)
      .set('Accept', 'application/json')
      .attach('sticker', sampleStickerPng, { filename: 'sticker.png', contentType: 'image/png' });
    expect(noCsrf.status).toBe(403);

    // Missing file -> 400
    const noFile = await call('post', '/api/fake-tools/optimize').field('quality', 'hd');
    expect(noFile.status).toBe(400);

    // Spoofed non-PNG file -> 400
    const spoofed = await call('post', '/api/fake-tools/optimize')
      .field('quality', 'sd')
      .attach('sticker', Buffer.from('<script>alert(1)</script>'), { filename: 'fake.png', contentType: 'image/png' });
    expect(spoofed.status).toBe(400);

    // Invalid quality tier -> 400
    const badTier = await call('post', '/api/fake-tools/optimize')
      .field('quality', 'invalid_tier')
      .attach('sticker', sampleStickerPng, { filename: 'sticker.png', contentType: 'image/png' });
    expect(badTier.status).toBe(400);

    // Valid optimization -> 200 binary PNG with size headers
    const ok = await call('post', '/api/fake-tools/optimize')
      .field('quality', 'low')
      .field('filename', 'creatoros-comment-low')
      .attach('sticker', sampleStickerPng, { filename: 'sticker.png', contentType: 'image/png' });
    expect(ok.status).toBe(200);
    expect(ok.headers['content-type']).toContain('image/png');
    expect(ok.headers['x-quality-tier']).toBe('low');
    expect(Number(ok.headers['x-optimized-bytes'])).toBeLessThan(Number(ok.headers['x-original-bytes']));
    expect(isValidPngBuffer(ok.body)).toBe(true);
  });
});

describe('Fake Tools — Client Helper Edge Cases', () => {
  test('normalizeVotes always sums to 100 across 2, 3, and 4 options including all-zero weights', () => {
    expect(clientHelpers.normalizeVotes([{ votes: 0 }, { votes: 0 }, { votes: 0 }]).reduce((a, b) => a + b, 0)).toBe(100);
    expect(clientHelpers.normalizeVotes([{ votes: 1 }, { votes: 1 }, { votes: 1 }])).toEqual([34, 33, 33]);
    expect(clientHelpers.normalizeVotes([{ votes: 70 }, { votes: 30 }])).toEqual([70, 30]);
    expect(clientHelpers.normalizeVotes([])).toEqual([]);
  });

  test('getInitials and formatBytes handle edge inputs safely', () => {
    expect(clientHelpers.getInitials('@rohan.builds')).toBe('RB');
    expect(clientHelpers.getInitials('')).toBe('CR');
    expect(clientHelpers.getInitials('solo')).toBe('SO');
    expect(clientHelpers.formatBytes(0)).toBe('—');
    expect(clientHelpers.formatBytes(512)).toBe('512 B');
    expect(clientHelpers.formatBytes(15360)).toBe('15.0 KB');
  });
});
