process.env.USE_MOCK_DB = 'false';
process.env.JWT_SECRET = 'smart-bio-isolated-test-secret';
process.env.BIO_PUBLIC_ORIGIN = 'https://creator.example';
process.env.BIO_MEDIA_DRIVER = 'local';
delete process.env.MONGODB_URI;
delete process.env.HF_TOKEN; delete process.env.HF_DATASET_REPO;
for (const key of ['REDIS_URI', 'REDIS_URL', 'UPSTASH_REDIS_REST_URL', 'UPSTASH_REDIS_REST_TOKEN', 'OPENAI_API_KEY']) delete process.env[key];
const request = require('supertest');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const User = require('../../model/user');
const BioProfile = require('../../model/bioProfile');
const app = require('../../index');

describe('Smart Bio persistent publishing journey', () => {
  let cookie, page;
  const csrf = { 'x-csrf-token': 'bio-test-token', Accept: 'application/json' };
  const call = (method, path) => request(app)[method](path).set('Cookie', cookie).set(csrf);
  beforeAll(async () => {
    expect(mongoose.connection.readyState).toBe(1);
    await BioProfile.init();
    const user = await User.create({ name: 'Real Creator', email: 'bio2@example.test', password: 'not-a-real-password', isVerified: true });
    cookie = [`token=${jwt.sign({ id: String(user._id), email: user.email, name: user.name }, process.env.JWT_SECRET)}`, '_csrf=bio-test-token'];
  });
  afterAll(async () => { await BioProfile.deleteMany({ handle: 'real-creator' }); await User.deleteMany({ email: 'bio2@example.test' }); });

  it('claims a username, persists a draft, and publishes a separate public snapshot', async () => {
    const created = await call('post', '/bio/api/page').send({ username: 'Real-Creator' });
    expect(created.status).toBe(201);
    page = created.body.data;
    expect(page.username).toBe('real-creator');
    expect((await request(app).get('/u/real-creator')).status).toBe(404);
    const draft = page.draft;
    draft.profile.name = 'Published identity';
    draft.blocks.push({ id: 'first-block-123', type: 'link', enabled: true, appearance: {}, content: { title: 'My portfolio', url: 'https://example.org/portfolio' } });
    draft.blocks.push({ id: 'updates-block-123', type: 'updates', enabled: true, appearance: {}, content: { title: 'From the studio', items: [{ id: 'release-item-123', title: 'New work is live', text: 'A short note about the latest release.', url: 'https://example.org/release' }] } });
    const saved = await call('put', '/bio/api/draft').send({ revision: page.revision, content: draft });
    expect(saved.status).toBe(200);
    page = saved.body.data;
    expect((await call('get', '/bio/api/page')).body.data.draft.profile.name).toBe('Published identity');
    const published = await call('post', '/bio/api/publish').send({ revision: page.revision });
    expect(published.status).toBe(200);
    page = published.body.data;
    const publicPage = await request(app).get('/u/real-creator');
    expect(publicPage.status).toBe(200);
    expect(publicPage.text).toContain('Published identity');
    expect(publicPage.text).toContain('My portfolio');
    expect(publicPage.text).toContain('New work is live');
    page.draft.profile.name = 'Private next draft';
    const updated = await call('put', '/bio/api/draft').send({ revision: page.revision, content: page.draft });
    expect(updated.status).toBe(200);
    page = updated.body.data;
    const stillPublished = await request(app).get('/u/real-creator');
    expect(stillPublished.text).toContain('Published identity');
    expect(stillPublished.text).not.toContain('Private next draft');
  });

  it('normalizes empty optional values and website-style URLs at the draft API boundary', async () => {
    const previousDraft = structuredClone(page.draft);
    const draft = structuredClone(page.draft);
    draft.profile.avatarUrl = null;
    draft.profile.coverImageUrl = '  ';
    draft.profile.contactEmail = null;
    draft.profile.location = null;
    draft.appearance.backgroundImage = null;
    draft.seo.imageUrl = ' ';
    draft.blocks = [{ id: 'optional-link-123', type: 'link', enabled: true, appearance: {}, content: { title: 'My work', url: 'example.org/work' } }];

    const result = await call('put', '/bio/api/draft').send({ revision: page.revision, content: draft });

    expect(result.status).toBe(200);
    expect(result.body.data.draft.profile.avatarUrl).toBe('');
    expect(result.body.data.draft.profile.coverImageUrl).toBe('');
    expect(result.body.data.draft.profile.contactEmail).toBe('');
    expect(result.body.data.draft.appearance.backgroundImage).toBe('');
    expect(result.body.data.draft.blocks[0].content.url).toBe('https://example.org/work');
    page = result.body.data;

    const restored = await call('put', '/bio/api/draft').send({ revision: page.revision, content: previousDraft });
    expect(restored.status).toBe(200); page = restored.body.data;
  });

  it('renders every editor URL without conflicting with a public username', async () => {
    for (const path of ['/bio', '/bio/editor', '/bio/appearance', '/bio/templates', '/bio/analytics', '/bio/settings']) {
      const result = await call('get', path);
      expect(result.status).toBe(200);
      expect(result.text).toContain('bio-bootstrap');
      // The dashboard header includes a canonical URL. The claim form must use the configured origin.
      expect(result.text).not.toContain('creatoros.com/b/');
      expect(result.headers['cache-control']).toContain('no-store');
    }
  });

  it('rejects anonymous writes, missing CSRF tokens, reserved and duplicate usernames', async () => {
    expect((await request(app).post('/bio/api/publish').set('Cookie', '_csrf=bio-test-token').set(csrf).send({ revision: 0 })).status).toBe(401);
    expect((await request(app).post('/bio/api/publish').set('Cookie', cookie).send({ revision: page.revision })).status).toBe(403);
    expect((await call('get', '/bio/api/username/REAL-CREATOR')).body.available).toBe(false);
    for (const username of ['admin', 'editor', 'bio', 'API', 'a', 'bad name', 'x'.repeat(31)]) expect((await call('get', `/bio/api/username/${encodeURIComponent(username)}`)).body.available).toBe(false);
    expect((await call('post', '/bio/api/page').send({ username: 'real-creator' })).status).toBe(409);
  });

  it('rejects unsafe URLs, NoSQL payloads, base64 images, and mass assignment', async () => {
    for (const url of ['javascript:alert(1)', 'data:text/html,hello', 'file:///etc/passwd', 'http://127.0.0.1/admin', 'https://user:password@example.com', '//example.com', 'http://169.254.169.254/', 'http://localhost./private']) {
      const content = structuredClone(page.draft); content.blocks[0].content.url = url;
      expect((await call('put', '/bio/api/draft').send({ revision: page.revision, content })).status).toBe(400);
    }
    const content = structuredClone(page.draft); content.profile.avatarUrl = 'data:image/png;base64,abc';
    expect((await call('put', '/bio/api/draft').send({ revision: page.revision, content })).status).toBe(400);
    expect((await call('post', '/bio/api/page').send({ username: { $ne: null } })).status).toBe(400);
    expect((await call('put', '/bio/api/draft').send({ revision: page.revision, content: page.draft, ownerId: 'someone-else' })).status).toBe(400);
  });

  it('uses compare-and-swap revisions so a simultaneous save cannot overwrite another tab', async () => {
    const first = structuredClone(page.draft), second = structuredClone(page.draft);
    first.profile.bio = 'Tab one'; second.profile.bio = 'Tab two';
    const results = await Promise.all([call('put', '/bio/api/draft').send({ revision: page.revision, content: first }), call('put', '/bio/api/draft').send({ revision: page.revision, content: second })]);
    expect(results.map(r => r.status).sort()).toEqual([200, 409]);
    page = results.find(r => r.status === 200).body.data;
    expect((await request(app).get('/u/real-creator')).text).toContain('Published identity');
  });

  it('redirects only to published stored destinations and tracks real events', async () => {
    const before = (await call('get', '/bio/api/analytics?range=7')).body.data;
    const agent = request.agent(app);
    const visit = await agent.get('/u/real-creator').set('User-Agent', 'Mozilla/5.0 iPhone Mobile Safari/605.1').set('Referer', 'https://www.instagram.com/profile?private=never-store-this');
    expect(visit.status).toBe(200);
    expect(visit.text).toContain('https://creator.example/b/real-creator');
    expect(visit.text).not.toContain('bio2@example.test');
    const click = await agent.get(`/r/${page.id}.first-block-123?url=https://evil.example`).set('User-Agent', 'Mozilla/5.0 iPhone Mobile Safari/605.1');
    expect(click.status).toBe(302); expect(click.headers.location).toBe('https://example.org/portfolio');
    const after = (await call('get', '/bio/api/analytics?range=7')).body.data;
    expect(after.views).toBe(before.views + 1); expect(after.clicks).toBe(before.clicks + 1);
    expect(after.sources).toContainEqual({ _id: 'www.instagram.com', count: 1 });
    const baseline = after.views;
    await request(app).get('/u/real-creator').set('User-Agent', 'Googlebot');
    await request(app).head('/u/real-creator');
    await call('get', '/bio/preview');
    expect((await call('get', '/bio/api/analytics?range=7')).body.data.views).toBe(baseline);
    expect((await call('get', '/bio/api/analytics?range=custom&start=not-a-date&end=2026-01-01')).status).toBe(400);
    const csv = await call('get', '/bio/api/analytics.csv?range=7');
    expect(csv.status).toBe(200); expect(csv.headers['content-type']).toContain('text/csv'); expect(csv.text).toContain('page_views');
    expect((await request(app).get(`/r/${page.id}.missing-link-id`)).status).toBe(404);
  });

  it('processes real images, rejects disguised files, and keeps production storage explicit', async () => {
    const sharp = require('sharp');
    const image = await sharp({ create: { width: 8, height: 8, channels: 3, background: '#4338ca' } }).png().toBuffer();
    const result = await call('post', '/bio/api/media').attach('file', image, { filename: 'avatar.png', contentType: 'image/png' });
    expect(result.status).toBe(201); expect(result.body.data.url).toMatch(/^\/bio-media\/[a-f0-9-]+\.webp$/);
    expect((await request(app).get(result.body.data.url)).headers['content-type']).toContain('image/webp');
    expect((await call('post', '/bio/api/media').attach('file', Buffer.from('<svg onload="alert(1)"></svg>'), { filename: 'fake.png', contentType: 'image/png' })).status).toBe(400);
    const oldDriver = process.env.BIO_MEDIA_DRIVER; delete process.env.BIO_MEDIA_DRIVER;
    try { expect((await call('post', '/bio/api/media').attach('file', image, { filename: 'avatar.png', contentType: 'image/png' })).status).toBe(503); }
    finally { process.env.BIO_MEDIA_DRIVER = oldDriver; }
    page.draft.profile.avatarUrl = result.body.data.url;
  });

  it('renders all block types safely, persists leads with consent, and scopes private APIs to the owner', async () => {
    const { blocks } = require('../../public/js/bio-registry');
    const content = structuredClone(page.draft);
    content.profile.name = 'Creator <script>alert(1)</script>';
    content.blocks = Object.keys(blocks).map((type, index) => ({ id: `block-type-${index}`, type, enabled: true, appearance: {}, content: { title: `${type} title`, text: '**Safe bold** <img src=x onerror=alert(1)>', url: type === 'youtube' ? 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' : type === 'spotify' ? 'https://open.spotify.com/track/123456789abc' : 'https://example.org/resource', imageUrl: 'https://example.org/image.webp', alt: 'A sample work', email: 'creator@example.org', phone: '+919876543210', endsAt: '2027-12-01T00:00:00Z', size: 32, consentText: 'I agree to receive a reply and understand how my data is used.', items: [{ id: 'item-unique-123', title: 'A useful answer', text: 'A clear explanation.', url: 'https://example.org/item', imageUrl: 'https://example.org/item.webp', alt: 'Item image', price: '' }] } }));
    const saved = await call('put', '/bio/api/draft').send({ revision: page.revision, content }); expect(saved.status).toBe(200); page = saved.body.data;
    const published = await call('post', '/bio/api/publish').send({ revision: page.revision }); expect(published.status).toBe(200); page = published.body.data;
    const rendered = await request(app).get('/u/real-creator');
    expect(rendered.status).toBe(200); expect(rendered.text).toContain('&lt;script&gt;'); expect(rendered.text).not.toContain('<script>alert(1)</script>'); expect(rendered.text).not.toContain('<img src=x'); expect(rendered.text).toContain('<strong>Safe bold</strong>'); expect(rendered.text).toContain('www.youtube-nocookie.com/embed/'); expect(rendered.text).toContain('open.spotify.com/embed/');
    const blockId = content.blocks.find(b => b.type === 'lead').id;
    const form = `/bio/public/${page.id}/leads/${blockId}`;
    expect((await call('post', form).send({ email: 'visitor@example.org', consent: false })).status).toBe(400);
    expect((await call('post', form).send({ name: 'Visitor', email: 'visitor@example.org', message: 'Hello creator', consent: true })).status).toBe(201);
    const leads = (await call('get', '/bio/api/leads')).body.data;
    expect(leads.items[0].message).toBe('Hello creator'); expect(leads.items[0].consent).toBe(true);
    const other = await User.create({ name: 'Other Owner', email: 'other-bio@example.test', password: 'not-real', isVerified: true });
    const otherCookie = [`token=${jwt.sign({ id: String(other._id), email: other.email }, process.env.JWT_SECRET)}`, '_csrf=bio-test-token'];
    expect((await request(app).get('/bio/api/page').set('Cookie', otherCookie).set(csrf)).body.data).toBe(null);
    expect((await request(app).delete(`/bio/api/leads/${leads.items[0]._id}`).set('Cookie', otherCookie).set(csrf)).status).toBe(404);
    expect((await request(app).post('/bio/api/page').set('Cookie', otherCookie).set(csrf).send({ username: 'REAL-CREATOR' })).status).toBe(409);
    expect((await call('delete', `/bio/api/leads/${leads.items[0]._id}`)).status).toBe(200);
    expect((await call('get', '/bio/api/qr?format=svg')).status).toBe(200);
    expect((await call('get', '/bio/api/qr?format=png')).headers['content-type']).toContain('image/png');
    await User.deleteOne({ _id: other._id });
  });

  it('keeps every historical public URL and immediately removes publication when unpublished', async () => {
    for (const path of ['/@real-creator', '/bio/real-creator', '/b/real-creator', '/real-creator']) expect((await request(app).get(path)).status).toBe(200);
    const result = await call('post', '/bio/api/unpublish').send({ revision: page.revision }); expect(result.status).toBe(200); page = result.body.data;
    expect((await request(app).get('/u/real-creator')).status).toBe(404);
    expect((await request(app).get(`/r/${page.id}.${page.draft.blocks[0].id}`)).status).toBe(404);
    expect((await call('get', '/bio/api/qr')).status).toBe(409);
    expect((await call('get', '/bio/api/page')).body.data.draft.blocks.length).toBe(Object.keys(require('../../public/js/bio-registry').blocks).length);
  });

  it('enforces case-insensitive uniqueness in MongoDB itself', async () => {
    await expect(BioProfile.collection.insertOne({ userId: new mongoose.Types.ObjectId(), handle: 'REAL-CREATOR', name: 'Duplicate' })).rejects.toMatchObject({ code: 11000 });
  });

  it('preserves shortener routes and migrates legacy bios without deleting legacy data', async () => {
    const Url = require('../../model/url');
    const id = new mongoose.Types.ObjectId();
    const png = await require('sharp')({ create: { width: 4, height: 4, channels: 3, background: '#4338ca' } }).png().toBuffer();
    const legacy = await BioProfile.create({ userId: id, handle: 'shared-route', name: 'Existing creator', avatarUrl: `data:image/png;base64,${png.toString('base64')}`, links: [{ label: 'Preserved work', url: 'https://example.org/work' }], stats: { clicks: 17, views: 42 } });
    await Url.create({ shortId: 'shared-route', redirectUrl: 'https://example.org/short-link', userId: id });
    const short = await request(app).get('/u/shared-route');
    expect(short.status).toBe(302); expect(short.headers.location).toBe('https://example.org/short-link');
    const bio = await request(app).get('/b/shared-route'); expect(bio.status).toBe(200); expect(bio.text).toContain('Preserved work');
    const migrated = await BioProfile.findById(legacy._id).lean();
    expect(migrated.schemaVersion).toBe(2); expect(migrated.publishingStatus).toBe('published');
    expect(migrated.links[0].label).toBe('Preserved work'); expect(migrated.stats.clicks).toBe(17);
    expect(migrated.avatarUrl).toContain('data:image/png;base64,');
    expect(migrated.publishedContent.profile.avatarUrl).toBe(`/bio/legacy-avatar/${legacy._id}`);
    expect((await request(app).get(`/bio/legacy-avatar/${legacy._id}`)).headers['content-type']).toContain('image/webp');
    const Event = require('../../model/bioAnalyticsEvent');
    const failTracking = jest.spyOn(Event, 'create').mockRejectedValueOnce(new Error('analytics unavailable'));
    try { expect((await request(app).get(`/r/${legacy._id}.${legacy.links[0]._id}`)).status).toBe(302); }
    finally { failTracking.mockRestore(); }
    await BioProfile.deleteOne({ _id: legacy._id }); await Url.deleteOne({ shortId: 'shared-route' });
  });

  it('fails clearly when production domain or persistence is unavailable', async () => {
    const originalEnv = process.env.NODE_ENV, origin = process.env.BIO_PUBLIC_ORIGIN, appUrl = process.env.APP_URL, baseUrl = process.env.BASE_URL;
    process.env.NODE_ENV = 'production'; delete process.env.BIO_PUBLIC_ORIGIN; delete process.env.APP_URL; delete process.env.BASE_URL;
    try {
      const result = await call('post', '/bio/api/publish').send({ revision: page.revision });
      expect(result.status).toBe(503); expect(result.body.error.code).toBe('PUBLIC_ORIGIN_REQUIRED');
    } finally { process.env.NODE_ENV = originalEnv; process.env.BIO_PUBLIC_ORIGIN = origin; if (appUrl !== undefined) process.env.APP_URL = appUrl; if (baseUrl !== undefined) process.env.BASE_URL = baseUrl; }
    process.env.USE_MOCK_DB = 'true';
    try { expect((await request(app).get('/b/real-creator')).status).toBe(503); }
    finally { process.env.USE_MOCK_DB = 'false'; }
  });

  it('supports a read-only migration preflight and an idempotent additive migration', async () => {
    const { promisify } = require('util');
    const execute = promisify(require('child_process').execFile);
    const legacy = await BioProfile.create({ userId: new mongoose.Types.ObjectId(), handle: 'migration-check', name: 'Legacy migration', links: [{ label: 'Existing link', url: 'https://example.org/legacy' }] });
    const command = ['scripts/migrateSmartBio.js'];
    const dry = await execute(process.execPath, command, { timeout: 15000, env: process.env });
    expect(dry.stdout).toContain('Dry run only'); expect((await BioProfile.findById(legacy._id)).schemaVersion).toBe(1);
    const applied = await execute(process.execPath, [...command, '--apply'], { timeout: 15000, env: process.env });
    expect(applied.stdout).toContain('Migrated 1 profiles');
    const result = await BioProfile.findById(legacy._id).lean();
    expect(result.publishedContent.blocks[0].content.title).toBe('Existing link'); expect(result.links[0].label).toBe('Existing link');
    const again = await execute(process.execPath, [...command, '--apply'], { timeout: 15000, env: process.env });
    expect(again.stdout).toContain('Migrated 0 profiles');
    await BioProfile.deleteOne({ _id: legacy._id });
  });

  it('refuses a production startup in demo database mode', () => {
    const result = require('child_process').spawnSync(process.execPath, ['-e', 'require("./index")'], { encoding: 'utf8', timeout: 5000, env: { ...process.env, NODE_ENV: 'production', USE_MOCK_DB: 'true' } });
    expect(result.status).not.toBe(0); expect(result.stderr).toContain('Production cannot run with USE_MOCK_DB=true');
  });

  it('serves pre-existing usernames that are now reserved without allowing new claims', async () => {
    const legacy = await BioProfile.create({ userId: new mongoose.Types.ObjectId(), handle: 'editor', name: 'Legacy editor creator', links: [] });
    try {
      expect((await request(app).get('/b/editor')).status).toBe(200);
      expect((await request(app).get('/@editor')).status).toBe(200);
      expect((await call('get', '/bio/api/username/editor')).body.available).toBe(false);
    } finally { await BioProfile.deleteOne({ _id: legacy._id }); }
  });

  it('lets an existing account with a long name reach onboarding and claim a page', async () => {
    const user = await User.create({ name: 'L'.repeat(200), email: 'long-bio@example.test', password: 'not-real', isVerified: true });
    const cookies = [`token=${jwt.sign({ id: String(user._id), email: user.email }, process.env.JWT_SECRET)}`, '_csrf=bio-test-token'];
    try {
      expect((await request(app).get('/bio').set('Cookie', cookies)).status).toBe(200);
      const created = await request(app).post('/bio/api/page').set('Cookie', cookies).set(csrf).send({ username: 'long-name-case' });
      expect(created.status).toBe(201); expect(created.body.data.draft.profile.name).toHaveLength(100);
    } finally { await BioProfile.deleteMany({ userId: user._id }); await User.deleteOne({ _id: user._id }); }
  });
  it('applies Super Link only to the published snapshot and retains exact icon destinations', async () => {
    const current = (await call('get', '/bio/api/page')).body.data;
    const content = structuredClone(current.draft);
    content.superLink = true;
    content.profile.socials = [{ id: 'super-social', url: 'https://instagram.com/creator/?ref=bio#one' }];
    content.blocks = [{ id: 'super-block', type: 'link', content: { title: 'Watch the video', url: 'https://youtube.com/watch?v=123&t=20#chapter' } }];
    const saved = await call('put', '/bio/api/draft').send({ revision: current.revision, content });
    expect(saved.status).toBe(200);
    let state = saved.body.data;
    expect(state.draft.superLink).toBe(true);
    const published = await call('post', '/bio/api/publish').send({ revision: state.revision });
    expect(published.status).toBe(200);
    state = published.body.data;
    const path = '/r/' + state.id + '.super-social';
    const android = await request(app).get(path).set('User-Agent', 'Android');
    expect(android.status).toBe(200);
    expect(android.text).toContain('package=com.instagram.android');
    expect(android.text).toContain('id="continue-web"');
    expect((await request(app).get(path)).headers.location).toBe(content.profile.socials[0].url);
    content.superLink = false;
    content.profile.socials[0].url = 'https://example.org/private-draft';
    const draft = await call('put', '/bio/api/draft').send({ revision: state.revision, content });
    expect(draft.status).toBe(200);
    expect((await request(app).get(path).set('User-Agent', 'Android')).text).toContain('package=com.instagram.android');
    const updated = await call('post', '/bio/api/publish').send({ revision: draft.body.data.revision });
    expect(updated.status).toBe(200);
    expect((await request(app).get(path).set('User-Agent', 'Android')).headers.location).toBe('https://example.org/private-draft');
  });

});
