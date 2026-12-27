// Real Express middleware and isolated MongoDB; only outbound network is stubbed.
process.env.USE_MOCK_DB = 'false';
process.env.JWT_SECRET = 'isolated-url-journey-secret';
delete process.env.MONGODB_URI;
for (const key of ['REDIS_URI', 'REDIS_URL', 'UPSTASH_REDIS_REST_URL', 'UPSTASH_REDIS_REST_TOKEN', 'OPENAI_API_KEY']) delete process.env[key];

const request = require('supertest');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const dns = require('dns');
const mongoose = require('mongoose');
const User = require('../../model/user');
const Url = require('../../model/url');
const app = require('../../index');

describe('Short-link creation and public redirect journey', () => {
  let cookie, otherCookie, ownerId, fetchSpy;
  const csrf = { 'x-csrf-token': 'url-journey', Accept: 'application/json' };
  const call = (method, path, cookies = cookie) => request(app)[method](path).set('Cookie', cookies).set(csrf);
  const destination = 'https://example.org/coding-roadmap?utm_source=instagram&utm_medium=bio&utm_campaign=launch#downloads';

  beforeAll(async () => {
    expect(mongoose.connection.readyState).toBe(1);
    await mongoose.model('Url').init();
    const owner = await User.create({ name: 'Link Creator', email: 'links@journey.test', password: 'not-a-login-password', isVerified: true });
    const other = await User.create({ name: 'Other Creator', email: 'other@journey.test', password: 'not-a-login-password', isVerified: true });
    ownerId = String(owner._id);
    const cookiesFor = user => [`token=${jwt.sign({ id: String(user._id), email: user.email, name: user.name }, process.env.JWT_SECRET)}`, '_csrf=url-journey'];
    cookie = cookiesFor(owner);
    otherCookie = cookiesFor(other);
    const lookup = dns.lookup.bind(dns);
    jest.spyOn(dns, 'lookup').mockImplementation((hostname, options, callback) => {
      if (hostname === 'example.org') return callback(null, [{ address: '93.184.215.14', family: 4 }]);
      return lookup(hostname, options, callback);
    });
    fetchSpy = jest.spyOn(global, 'fetch').mockRejectedValue(new Error('External HTTP is disabled for this test'));
  });

  beforeEach(async () => {
    await Url.deleteMany({});
    fetchSpy.mockClear();
  });

  afterAll(async () => {
    jest.restoreAllMocks();
    await Url.deleteMany({});
    await User.deleteMany({ email: { $in: ['links@journey.test', 'other@journey.test'] } });
  });

  it('persists security settings, normalized tags and ownership through the API validator', async () => {
    const expiresAt = new Date(Date.now() + 86400000).toISOString();
    const result = await call('post', '/api/urls').send({ redirectUrl: destination, customSlug: 'coding-guide', password: 'guide-pass', expiresAt, tags: ['Coding', 'free', 'coding'], userId: new mongoose.Types.ObjectId().toString() });
    expect(result.status).toBe(201);
    expect(result.body.link).toMatchObject({ shortId: 'coding-guide', hasPassword: true, expiresAt, tags: ['coding', 'free'] });
    const saved = await Url.findOne({ shortId: 'coding-guide' });
    expect(String(saved.userId)).toBe(ownerId);
    expect(saved.expiresAt.toISOString()).toBe(expiresAt);
    expect(saved.password).not.toBe('guide-pass');
    expect(await bcrypt.compare('guide-pass', saved.password)).toBe(true);
    expect(JSON.stringify(result.body)).not.toContain(saved.password);
  });

  it('creates without fetching destination HTML and keeps UTM parameters and fragments intact', async () => {
    const created = await call('post', '/api/urls/shorten').send({ url: destination });
    expect(created.status).toBe(201);
    expect(created.body.link.title).toBe('Coding Roadmap');
    expect(fetchSpy).not.toHaveBeenCalled();
    const redirect = await request(app).get(`/u/${created.body.link.shortId}`);
    expect(redirect.status).toBe(302);
    expect(redirect.headers.location).toBe(destination);
    const saved = await Url.findOne({ shortId: created.body.link.shortId });
    expect(saved.totalClicks).toBe(1);
    expect(saved.visitHistory).toHaveLength(1);
    const analytics = await call('get', `/api/urls/analytics/${saved.shortId}`);
    expect(analytics.status).toBe(200);
    expect(analytics.body.totalClicks).toBe(1);
    const summary = await call('get', '/api/analytics/summary?range=7');
    expect(summary.status).toBe(200);
    expect(summary.body.data.moduleMetrics.urlShortener.totalClicks).toBe(1);
    expect(summary.body.data.charts.clicks.reduce((sum, count) => sum + count, 0)).toBe(1);
  });

  it('adds optional UTM values without replacing existing query parameters or fragments', async () => {
    const result = await call('post', '/api/urls').send({
      redirectUrl: destination,
      utmSource: 'instagram', utmMedium: 'story', utmCampaign: 'launch 2026',
    });
    expect(result.status).toBe(201);
    const target = new URL(result.body.link.redirectUrl);
    expect(target.searchParams.get('utm_source')).toBe('instagram');
    expect(target.searchParams.get('utm_medium')).toBe('story');
    expect(target.searchParams.get('utm_campaign')).toBe('launch 2026');
    expect(target.searchParams.get('utm_content')).toBeNull();
    expect(target.hash).toBe('#downloads');
  });

  it('uses the same saved destination, ownership and duplicate checks for the Titli HTML form', async () => {
    const submit = data => call('post', '/services/url-shortener/shorten')
      .set('Accept', 'text/html').type('form').send(data);
    const fields = {
      redirectUrl: 'https://example.org/guide?ref=story#read', customSlug: 'My-Guide',
      utmSource: 'instagram', utmMedium: 'social', utmCampaign: 'new guide',
      qrFgColor: '#123456', qrBgColor: '#ffffff', campaignName: 'Launch', superLink: 'on',
    };
    const baseUrl = process.env.BASE_URL;
    try {
      process.env.BASE_URL = 'https://short.example.org/';
      const created = await submit(fields);
      expect(created.status).toBe(200);
      expect(created.text).toContain('https://short.example.org/u/my-guide');
    } finally {
      if (baseUrl === undefined) delete process.env.BASE_URL;
      else process.env.BASE_URL = baseUrl;
    }
    const saved = await Url.findOne({ shortId: 'my-guide' });
    expect(String(saved.userId)).toBe(ownerId);
    expect(saved).toMatchObject({ qrFgColor: '#123456', campaignName: 'Launch', securitySettingsVersion: 1, superLink: true });
    const redirect = await request(app).get('/u/my-guide');
    expect(redirect.headers.location).toBe('https://example.org/guide?ref=story&utm_source=instagram&utm_medium=social&utm_campaign=new+guide#read');
    expect((await submit(fields)).text).toContain('Existing link');
    expect((await submit({ ...fields, customSlug: 'bad/alias' })).status).toBe(400);
    expect((await submit({ redirectUrl: 'http://localhost/guide' })).status).toBe(400);
    expect(await Url.countDocuments({ userId: ownerId })).toBe(1);
  });

  it('lets an owner reapply known legacy security settings without inferring lost values', async () => {
    const legacy = await Url.create({ shortId: 'legacy-review', redirectUrl: destination, userId: ownerId });
    const listed = await call('get', '/api/urls');
    expect(listed.body.links.find(link => link.shortId === legacy.shortId).securitySettingsReviewRequired).toBe(true);
    const expiry = new Date(Date.now() + 86400000).toISOString();
    const updated = await call('patch', `/api/urls/${legacy.shortId}`).send({ expiresAt: expiry, password: 'known-pass' });
    expect(updated.status).toBe(200);
    expect(updated.body.link.securitySettingsReviewRequired).toBe(false);
    expect(updated.body.link.hasPassword).toBe(true);
    const saved = await Url.findOne({ shortId: legacy.shortId });
    expect(saved.expiresAt.toISOString()).toBe(expiry);
    expect(await bcrypt.compare('known-pass', saved.password)).toBe(true);
  });

  it('does not allow another authenticated account to manage ownerless legacy records', async () => {
    const legacy = await Url.create({ shortId: 'ownerless-legacy', redirectUrl: destination, userId: null });
    expect((await call('patch', `/api/urls/${legacy.shortId}`, otherCookie).send({ title: 'Takeover' })).status).toBe(403);
    expect((await call('get', `/api/urls/analytics/${legacy.shortId}`, otherCookie)).status).toBe(403);
    expect((await call('delete', `/api/urls/${legacy.shortId}`, otherCookie)).status).toBe(403);
    expect(await Url.findOne({ shortId: legacy.shortId })).not.toBeNull();
  });

  it('supports owner-scoped server search, tag filtering and pagination', async () => {
    await Url.create({ shortId: 'search-one', redirectUrl: destination, title: 'Roadmap Guide', tags: ['coding'], userId: ownerId });
    await Url.create({ shortId: 'search-two', redirectUrl: 'https://example.org/other', title: 'Other', tags: ['fitness'], userId: ownerId });
    const search = await call('get', '/api/urls?search=roadmap&tag=coding&limit=1');
    expect(search.status).toBe(200);
    expect(search.body.links.map(link => link.shortId)).toEqual(['search-one']);
    expect(search.body.pagination.hasMore).toBe(false);
    const firstPage = await call('get', '/api/urls?limit=1');
    expect(firstPage.body.links).toHaveLength(1);
    expect(firstPage.body.pagination.hasMore).toBe(true);
    const nextPage = await call('get', `/api/urls?limit=1&cursor=${firstPage.body.pagination.nextCursor}`);
    expect(nextPage.status).toBe(200);
    expect(nextPage.body.links).toHaveLength(1);
    expect(nextPage.body.links[0].shortId).not.toBe(firstPage.body.links[0].shortId);
  });

  it('offers an existing link and honors an explicit create-anyway request', async () => {
    const first = await call('post', '/api/urls').send({ redirectUrl: destination, title: 'My guide' });
    expect(first.status).toBe(201);
    const duplicate = await call('post', '/api/urls').send({ redirectUrl: destination });
    expect(duplicate.status).toBe(200);
    expect(duplicate.body.duplicate).toBe(true);
    expect(duplicate.body.link.shortId).toBe(first.body.link.shortId);
    const forced = await call('post', '/api/urls').send({ redirectUrl: destination, force: true });
    expect(forced.status).toBe(201);
    expect(forced.body.link.shortId).not.toBe(first.body.link.shortId);
    expect(await Url.countDocuments({ userId: ownerId })).toBe(2);
  });

  it('enforces passwords on anonymous visits and counts only a successful unlock', async () => {
    const created = await call('post', '/api/urls').send({ redirectUrl: destination, password: 'guide-pass' });
    expect(created.status).toBe(201);
    const path = `/u/${created.body.link.shortId}`;
    const gate = await request(app).get(path);
    expect(gate.status).toBe(200);
    expect(gate.headers.location).toBeUndefined();
    expect(gate.text).toContain('password');
    const wrong = await request(app).post(path).set('Cookie', '_csrf=url-journey').set(csrf).send({ password: 'wrong' });
    expect(wrong.status).toBe(401);
    expect((await Url.findOne({ shortId: created.body.link.shortId })).totalClicks).toBe(0);
    const unlocked = await request(app).post(path).set('Cookie', '_csrf=url-journey').set(csrf).send({ password: 'guide-pass' });
    expect(unlocked.status).toBe(302);
    expect(unlocked.headers.location).toBe(destination);
    expect((await Url.findOne({ shortId: created.body.link.shortId })).totalClicks).toBe(1);
  });

  it('returns 410 for an expired link without recording a click', async () => {
    const created = await call('post', '/api/urls').send({ redirectUrl: destination, expiresAt: new Date(Date.now() + 86400000).toISOString() });
    expect(created.status).toBe(201);
    await Url.findOneAndUpdate({ shortId: created.body.link.shortId }, { $set: { expiresAt: new Date(Date.now() - 1000) } });
    expect((await request(app).get(`/u/${created.body.link.shortId}`)).status).toBe(410);
    expect((await Url.findOne({ shortId: created.body.link.shortId })).totalClicks).toBe(0);
  });

  it('round-trips a keyword, leading zeroes and compound emoji through redirects and both QR exports', async () => {
    const shortId = 'guide-007-👩🏽‍💻';
    const encoded = encodeURIComponent(shortId);
    const saved = await call('post', '/api/urls').send({ redirectUrl: destination, customSlug: 'Guide 007 👩🏽‍💻' });
    expect(saved.status).toBe(201);
    expect(saved.body.link.shortId).toBe(shortId);
    expect(saved.body.link.shortUrl.endsWith('/u/' + shortId)).toBe(true);
    const visit = await request(app).get('/u/' + encoded);
    expect(visit.headers.location).toBe(destination);
    expect((await call('get', '/api/urls/analytics/' + encoded)).body.totalClicks).toBe(1);
    const other = await call('post', '/api/urls', otherCookie).send({ redirectUrl: destination, customSlug: shortId });
    expect(other.status).toBe(409);
    expect((await call('get', '/api/urls/qr/' + encoded, otherCookie)).status).toBe(403);
    const svg = await call('get', '/api/urls/qr/' + encoded);
    expect(svg.headers['content-type']).toContain('image/svg+xml');
    const png = await call('get', '/api/urls/qr/' + encoded + '/download');
    expect(png.status).toBe(200);
    expect(png.headers['content-disposition']).toContain('attachment');
  });

  it('normalizes custom aliases and returns an actionable conflict', async () => {
    const created = await call('post', '/api/urls').send({ redirectUrl: destination, customSlug: '  My-Guide  ' });
    expect(created.status).toBe(201);
    expect(created.body.link.shortId).toBe('my-guide');
    const conflict = await call('post', '/api/urls').send({ redirectUrl: 'https://example.org/another', customSlug: 'my-guide' });
    expect(conflict.status).toBe(409);
  });

  it.each([
    { password: '123' },
    { password: 'x'.repeat(73) },
    { password: '🔒'.repeat(19) },
    { expiresAt: 'invalid' },
    { expiresAt: '2000-01-01T00:00:00.000Z' },
    { force: 'false' },
    { tags: 'coding' },
    { customSlug: 'invalid/path' },
    { redirectUrl: 'javascript:alert(1)' },
    { redirectUrl: 'http://127.0.0.1/admin' },
  ])('rejects invalid creation options before saving: %j', async options => {
    const result = await call('post', '/api/urls').send({ redirectUrl: destination, ...options });
    expect(result.status).toBe(400);
    expect(await Url.countDocuments({ userId: ownerId })).toBe(0);
  });

  it('keeps link management and QR downloads private to the owner', async () => {
    const created = await call('post', '/api/urls').send({ redirectUrl: destination });
    expect(created.status).toBe(201);
    const shortId = created.body.link.shortId;
    const list = await call('get', '/api/urls', otherCookie);
    expect(list.status).toBe(200);
    expect(list.body.links).toEqual([]);
    expect((await call('patch', `/api/urls/${shortId}`, otherCookie).send({ title: 'Takeover' })).status).toBe(403);
    expect((await call('get', `/api/urls/qr/${shortId}`, otherCookie)).status).toBe(403);
    const qr = await call('get', `/api/urls/qr/${shortId}/download`);
    expect(qr.status).toBe(200);
    expect(qr.headers['content-type']).toContain('image/png');
    expect(qr.headers['content-disposition']).toContain('attachment');
  });

  it('requires authentication and CSRF protection for creation', async () => {
    const anonymous = await request(app).post('/api/urls').set('Cookie', '_csrf=url-journey').set(csrf).send({ redirectUrl: destination });
    expect(anonymous.status).toBe(401);
    const noCsrf = await request(app).post('/api/urls').set('Cookie', cookie).set('Accept', 'application/json').send({ redirectUrl: destination });
    expect(noCsrf.status).toBe(403);
    expect(await Url.countDocuments({ userId: ownerId })).toBe(0);
  });
  it('persists Super Link through create/edit, enforces gates and counts one handoff visit', async () => {
    const created = await call('post', '/api/urls').send({ redirectUrl: destination, superLink: true, customSlug: 'super-journey' });
    expect(created.status).toBe(201);
    expect(created.body.link.superLink).toBe(true);
    const path = '/u/super-journey';
    const mobile = await request(app).get(path).set('User-Agent', 'iPhone');
    expect(mobile.status).toBe(200);
    expect(mobile.text).toContain('id="open-app"');
    expect(mobile.text).toContain('id="continue-web"');
    expect(mobile.headers['cache-control']).toContain('no-store');
    expect(mobile.headers.vary).toContain('User-Agent');
    expect((await Url.findOne({ shortId: 'super-journey' })).totalClicks).toBe(1);
    const desktop = await request(app).get(path);
    expect(desktop.status).toBe(302);
    expect(desktop.headers.location).toBe(destination);
    expect((await call('patch', '/api/urls/super-journey', otherCookie).send({ superLink: false })).status).toBe(403);
    expect((await call('patch', '/api/urls/super-journey').send({ superLink: 'yes' })).status).toBe(400);
    const disabled = await call('patch', '/api/urls/super-journey').send({ superLink: false });
    expect(disabled.body.link.superLink).toBe(false);
    expect((await request(app).get(path).set('User-Agent', 'Android')).headers.location).toBe(destination);
    await call('patch', '/api/urls/super-journey').send({ superLink: true, password: 'safe-pass' });
    const locked = await request(app).get(path).set('User-Agent', 'Android');
    expect(locked.text).not.toContain('id="open-app"');
    expect(locked.text).toContain('password');
    const unlocked = await call('post', path).set('User-Agent', 'Android').send({ password: 'safe-pass' });
    expect(unlocked.status).toBe(200);
    expect(unlocked.text).toContain('id="open-app"');
    await Url.updateOne({ shortId: 'super-journey' }, { $set: { expiresAt: new Date(Date.now() - 1000) } });
    expect((await request(app).get(path).set('User-Agent', 'Android')).status).toBe(410);
    await Url.updateOne({ shortId: 'super-journey' }, { $set: { archived: true } });
    expect((await request(app).get(path).set('User-Agent', 'Android')).status).toBe(404);
  });

});

test('parallel public redirects count every click and keep only the latest 1000 events', async () => {
  const userId = new mongoose.Types.ObjectId();
  const shortId = 'parallel-' + userId;
  const redirectUrl = 'https://example.org/parallel';
  try {
    await Url.create({ userId, shortId, redirectUrl, totalClicks: 995,
      visitHistory: Array.from({ length: 995 }, (_, n) => ({ source: 'qr', timestamp: new Date(1000 + n) })) });
    const responses = await Promise.all(Array.from({ length: 12 }, () => request(app).get('/u/' + shortId)));
    for (const res of responses) {
      expect(res.status).toBe(302);
      expect(res.headers.location).toBe(redirectUrl);
    }
    const link = await Url.findOne({ shortId });
    expect(link.totalClicks).toBe(1007);
    expect(link.visitHistory).toHaveLength(1000);
    expect(link.visitHistory.filter(v => v.source === 'direct')).toHaveLength(12);
    expect(link.visitHistory.at(-1).timestamp.getTime()).toBe(1007);
  } finally {
    await Url.deleteMany({ userId });
  }
});
