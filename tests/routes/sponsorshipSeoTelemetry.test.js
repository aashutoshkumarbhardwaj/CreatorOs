process.env.USE_MOCK_DB = 'false';
process.env.JWT_SECRET = 'seo-telemetry-fixture-secret';
delete process.env.MONGODB_URI;
for (const key of ['REDIS_URI', 'REDIS_URL', 'OPENAI_API_KEY']) delete process.env[key];

const request = require('supertest');
const jwt = require('jsonwebtoken');
const User = require('../../model/user');
const { SPONSORSHIP_PLATFORMS } = require('../../utils/sponsorshipSeo');
const { resetTelemetryForTests } = require('../../services/telemetryService');
const app = require('../../index');

let server;
let authCookie;

beforeAll(async () => {
  server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const user = await User.create({
    name: 'SEO Telemetry Operator Fixture',
    role: 'admin',
    email: 'seo-telemetry@fixture.test',
    password: 'local-test-password',
    isVerified: true,
  });
  authCookie = [
    `token=${jwt.sign({ id: String(user._id), email: user.email, name: user.name, role: user.role }, process.env.JWT_SECRET)}`,
    '_csrf=seo-telemetry-csrf',
  ];
});

afterAll(async () => {
  await new Promise((resolve) => server.close(resolve));
});

beforeEach(() => {
  resetTelemetryForTests();
});

describe('Sponsorship Rate Calculator — Public SEO Pages', () => {
  test('renders hub and all 6 platform pages publicly with canonical, indexable robots, and valid JSON-LD', async () => {
    const paths = ['/sponsorship-calculator', ...SPONSORSHIP_PLATFORMS.map((p) => `/sponsorship-calculator/${p.slug}`)];
    for (const routePath of paths) {
      const res = await request(server).get(routePath);
      expect(res.status).toBe(200);
      expect(res.headers['cache-control']).toContain('public');
      expect(res.headers['x-request-id']).toBeTruthy();
      expect(res.headers['traceparent']).toBeTruthy();
      expect(res.text).toContain('name="robots" content="index, follow');
      expect(res.text).not.toContain('noindex');
      expect(res.text).toContain(`rel="canonical" href="`);
      expect(res.text).toContain('name="creatoros-trace-id"');

      const ldMatches = [...res.text.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)];
      expect(ldMatches.length).toBe(3);
      const types = ldMatches.map((m) => JSON.parse(m[1])['@type']);
      expect(types).toEqual(['WebApplication', 'BreadcrumbList', 'FAQPage']);
    }
  });

  test('returns 404 for unknown platform slug to prevent soft-404 SEO issues', async () => {
    const res = await request(server).get('/sponsorship-calculator/not-a-real-platform');
    expect(res.status).toBe(404);
  });
});

describe('Sitemaps & robots.txt', () => {
  test('GET /sitemap.xml and /sitemap-sponsorship.xml return valid XML with only public indexable URLs', async () => {
    const main = await request(server).get('/sitemap.xml');
    expect(main.status).toBe(200);
    expect(main.headers['content-type']).toContain('application/xml');
    expect(main.text).toContain('<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">');
    expect(main.text).toContain('/sitemap-sponsorship.xml</loc>');
    expect(main.text).toContain('/sitemap-pages.xml</loc>');
    // Must never list private auth-gated pages
    expect(main.text).not.toContain('/dashboard</loc>');
    expect(main.text).not.toContain('/settings</loc>');
    expect(main.text).not.toContain('/services/sponsorship-calculator</loc>');

    const sp = await request(server).get('/sitemap-sponsorship.xml');
    expect(sp.status).toBe(200);
    expect(sp.headers['content-type']).toContain('application/xml');
    for (const p of SPONSORSHIP_PLATFORMS) {
      expect(sp.text).toContain(`/sponsorship-calculator/${p.slug}</loc>`);
    }
  });

  test('GET /robots.txt allows public pages, blocks private areas, and references both sitemaps', async () => {
    const res = await request(server).get('/robots.txt');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('text/plain');
    expect(res.text).toContain('Allow: /sponsorship-calculator');
    expect(res.text).toContain('Disallow: /api/');
    expect(res.text).toContain('Disallow: /services/');
    expect(res.text).toContain('/sitemap.xml');
    expect(res.text.match(/Sitemap:/g)).toHaveLength(1);
  });
});

describe('Public Sponsorship Calculator API', () => {
  test('calculates rates publicly without auth and rejects invalid input cleanly', async () => {
    const ok = await request(server)
      .post('/api/public/sponsorship/calculate')
      .send({
        estimateMode: 'platform_heuristic',
        platform: 'instagram',
        contentType: 'reel',
        market: 'IN',
        currency: 'INR',
        followers: 35000,
        avgViews: 22000,
        engagementRate: 4.8,
        deliverables: 1,
      });
    expect(ok.status).toBe(200);
    expect(ok.body.success).toBe(true);
    expect(ok.body.data.suggestedQuote).toBeGreaterThan(0);

    const bad = await request(server)
      .post('/api/public/sponsorship/calculate')
      .send({ platform: 'instagram', contentType: 'reel', followers: -5 });
    expect(bad.status).toBe(400);
  });
});

describe('Free 10k+ User Traceability & RUM Telemetry', () => {
  test('accepts Web Vitals, errors, and events via sendBeacon (text/plain) and exposes authenticated summary', async () => {
    const payload = JSON.stringify({
      events: [
        { type: 'vital', name: 'LCP', value: 1120, path: '/sponsorship-calculator' },
        { type: 'vital', name: 'CLS', value: 0.02, path: '/sponsorship-calculator' },
        { type: 'error', name: 'TypeError', message: 'Sample runtime error', path: '/sponsorship-calculator' },
        { type: 'event', name: 'sponsorship_public_calculate', value: 42 },
      ],
    });

    const beacon = await request(server)
      .post('/api/telemetry/beacon')
      .set('Content-Type', 'text/plain')
      .send(payload);
    expect(beacon.status).toBe(202);
    expect(beacon.body.accepted).toBe(4);
    expect(beacon.body.traceId).toBeTruthy();

    // Process-wide operator telemetry requires authenticated admin access
    expect((await request(server).get('/api/telemetry/summary').set('Accept', 'application/json')).status).toBe(401);

    const summary = await request(server)
      .get('/api/telemetry/summary')
      .set('Cookie', authCookie)
      .set('Accept', 'application/json');
    expect(summary.status).toBe(200);
    expect(summary.body.data.totals.events).toBe(4);
    expect(summary.body.data.totals.clientErrors).toBe(1);
    expect(summary.body.data.webVitals.LCP.p50).toBe(1120);
    expect(summary.body.data.recentErrors[0].message).toBe('Sample runtime error');
  });

  test('rejects malformed telemetry beacons cleanly with 400', async () => {
    const bad = await request(server)
      .post('/api/telemetry/beacon')
      .set('Content-Type', 'text/plain')
      .send('not-valid-json');
    expect(bad.status).toBe(400);
  });
});

describe('Sponsorship Auto-Estimate by @Username & Future Value Forecast', () => {
  test('auto-estimates current rate + 3M/6M/12M future projections from @username or profile URL', async () => {
    const res = await request(server)
      .post('/api/public/sponsorship/auto-estimate')
      .send({
        platform: 'instagram',
        username: 'https://instagram.com/ashu.creates',
        niche: 'tech',
        currency: 'INR',
      });
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    const data = res.body.data;
    expect(data.handle).toBe('ashu.creates');
    expect(data.estimatedMetrics.followers).toBeGreaterThan(0);
    expect(data.calculation.suggestedQuote).toBeGreaterThan(0);
    expect(data.futureForecast).toHaveLength(3);
    expect(data.futureForecast[0].months).toBe(3);
    expect(data.futureForecast[1].months).toBe(6);
    expect(data.futureForecast[2].months).toBe(12);
    expect(data.futureForecast[0].projectedQuote).toBeLessThan(data.futureForecast[1].projectedQuote);
    expect(data.futureForecast[1].projectedQuote).toBeLessThan(data.futureForecast[2].projectedQuote);
  });

  test('rejects invalid usernames and protects /api/sponsorship/auto-estimate', async () => {
    const bad = await request(server)
      .post('/api/public/sponsorship/auto-estimate')
      .send({ platform: 'instagram', username: '   ' });
    expect(bad.status).toBe(400);

    const unauth = await request(server)
      .post('/api/sponsorship/auto-estimate')
      .set('Accept', 'application/json')
      .set('Cookie', '_csrf=seo-telemetry-csrf')
      .set('X-CSRF-Token', 'seo-telemetry-csrf')
      .send({ platform: 'instagram', username: '@ashu.creates' });
    expect(unauth.status).toBe(401);

    const authed = await request(server)
      .post('/api/sponsorship/auto-estimate')
      .set('Cookie', authCookie)
      .set('X-CSRF-Token', 'seo-telemetry-csrf')
      .send({ platform: 'youtube', username: '@ashu.creates', niche: 'finance', currency: 'INR' });
    expect(authed.status).toBe(200);
    expect(authed.body.data.futureForecast).toHaveLength(3);
  });
});
