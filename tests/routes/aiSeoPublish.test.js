process.env.USE_MOCK_DB = 'false';
process.env.JWT_SECRET = 'ai-seo-publish-fixture-secret';
delete process.env.MONGODB_URI;
for (const key of ['REDIS_URI', 'REDIS_URL', 'OPENAI_API_KEY']) delete process.env[key];

const request = require('supertest');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const User = require('../../model/user');
const ResourcePage = require('../../model/resourcePage');
const { generateSmartSeo } = require('../../services/aiSeoService');
const app = require('../../index');

let server;
let cookie;
const csrf = 'ai-seo-publish-csrf';

beforeAll(async () => {
  server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const user = await User.create({
    name: 'Aashutosh Creator',
    email: 'aiseo-publish@fixture.test',
    password: 'local-test-password',
    isVerified: true,
    alias: 'ashu.creates',
  });
  cookie = [
    `token=${jwt.sign({ id: String(user._id), email: user.email, name: user.name }, process.env.JWT_SECRET)}`,
    `_csrf=${csrf}`,
  ];
});

afterAll(async () => {
  if (mongoose.connection.readyState === 1) {
    await ResourcePage.deleteMany({});
  }
  await new Promise((resolve) => server.close(resolve));
});

describe('AI Smart SEO Publish — Service & Routes', () => {
  test('generates bounded, Google-ready SEO metadata for Smart Bio and Creator Pages without OPENAI_API_KEY', async () => {
    const bioSeo = await generateSmartSeo({
      kind: 'smart_bio',
      data: {
        username: 'ashu.creates',
        profile: { name: 'Aashutosh', profession: 'Filmmaker & Developer', location: 'Noida', bio: 'Building creator tools and video guides.' },
        blocks: [{ enabled: true, content: { title: 'Camera Gear List' } }],
      },
    });
    expect(bioSeo.title.length).toBeGreaterThan(10);
    expect(bioSeo.title.length).toBeLessThanOrEqual(70);
    expect(bioSeo.description.length).toBeLessThanOrEqual(160);
    expect(bioSeo.indexable).toBe(true);
    expect(bioSeo.aiGenerated).toBe(true);

    const pageSeo = await generateSmartSeo({
      kind: 'creator_page',
      data: {
        title: 'Ultimate Reels Lighting Setup',
        description: 'Everything I use to light YouTube and Instagram Reels in a small bedroom.',
        creator: { name: 'Aashutosh' },
      },
    });
    expect(pageSeo.title.length).toBeLessThanOrEqual(70);
    expect(pageSeo.description).toContain('Reels');
    expect(pageSeo.keywords.length).toBeGreaterThan(0);
  });

  test('publishes Creator Page with enableAiSeo: true, renders Article JSON-LD, and includes it in /sitemap-pages.xml', async () => {
    const created = await request(server)
      .post('/services/creator-pages/pages')
      .set('Cookie', cookie)
      .set('x-csrf-token', csrf)
      .set('Accept', 'application/json')
      .send({ title: '2026 Creator Gear Guide' });
    expect(created.status).toBe(201);
    const pageId = created.body.page._id;

    const pub = await request(server)
      .post(`/services/creator-pages/pages/${pageId}/publish`)
      .set('Cookie', cookie)
      .set('x-csrf-token', csrf)
      .set('Accept', 'application/json')
      .send({ enableAiSeo: true });
    expect(pub.status).toBe(200);
    expect(pub.body.seoApplied).toBeDefined();
    expect(pub.body.seoApplied.aiGenerated).toBe(true);

    const publicHtml = await request(server).get(pub.body.url);
    expect(publicHtml.status).toBe(200);
    expect(publicHtml.text).toContain('rel="canonical"');
    expect(publicHtml.text).toContain('"@type":"Article"');
    expect(publicHtml.text).toContain('name="robots" content="index, follow');

    const sitemap = await request(server).get('/sitemap-pages.xml');
    expect(sitemap.status).toBe(200);
    expect(sitemap.headers['content-type']).toContain('application/xml');
    expect(sitemap.text).toContain(pub.body.url);
  });
});
