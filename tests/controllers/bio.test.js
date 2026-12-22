const request = require('supertest');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const app = require('../../index');
const User = require('../../model/user');
const BioProfile = require('../../model/bioProfile');
const ContributorSession = require('../../model/contributorSession');
const { validateHandle, RESERVED_HANDLES } = require('../../controller/bioController');

describe('Bio Controller & Dynamic Routing', () => {
    const csrfCookie = '_csrf=testtoken';
    const csrfHeader = { 'x-csrf-token': 'testtoken' };
    let authCookie;
    let contributorCookie;
    let guestContributorCookie;
    let testUser;
    let otherUser;
    let contributorUser;

    beforeAll(async () => {
        await User.deleteMany({});
        await BioProfile.deleteMany({});

        const password = await bcrypt.hash('Password123!', 10);
        testUser = await User.create({
            name: 'Creator Tester',
            email: 'creator@test.com',
            password,
            role: 'creator',
            isVerified: true,
            alias: 'creator-tester'
        });

        otherUser = await User.create({
            name: 'Other Creator',
            email: 'other@test.com',
            password,
            role: 'creator',
            isVerified: true,
            alias: 'other-creator-alias'
        });

        contributorUser = await User.create({
            name: 'Team Contributor',
            email: 'contributor@test.com',
            password,
            role: 'contributor',
            isVerified: true
        });

        const res = await request(app)
            .post('/login')
            .set('Cookie', [csrfCookie])
            .set(csrfHeader)
            .send({ email: 'creator@test.com', password: 'Password123!' });

        const setCookie = res.headers['set-cookie'];
        if (setCookie) {
            authCookie = setCookie.find(c => c.startsWith('token='));
        }

        const contributorRes = await request(app)
            .post('/login')
            .set('Cookie', [csrfCookie])
            .set(csrfHeader)
            .send({ email: 'contributor@test.com', password: 'Password123!' });

        const contributorSetCookie = contributorRes.headers['set-cookie'];
        if (contributorSetCookie) {
            contributorCookie = contributorSetCookie.find(c => c.startsWith('token='));
        }

        const guestId = 'guest-contrib-bio-test';
        await ContributorSession.deleteOne({ contributorId: guestId });
        await ContributorSession.create({
            contributorId: guestId,
            role: 'guest_contributor',
            expiresAt: new Date(Date.now() + 60 * 60 * 1000)
        });
        const guestToken = jwt.sign(
            { id: guestId, name: 'Contributor', role: 'guest_contributor' },
            process.env.JWT_SECRET,
            { expiresIn: '1h' }
        );
        guestContributorCookie = `token=${guestToken}`;
    });

    describe('validateHandle Unit Logic', () => {
        it('should reject empty or missing handles', () => {
            expect(validateHandle('').valid).toBe(false);
            expect(validateHandle(null).valid).toBe(false);
        });

        it('should reject reserved handle keywords', () => {
            expect(validateHandle('admin').valid).toBe(false);
            expect(validateHandle('login').valid).toBe(false);
            expect(validateHandle('dashboard').valid).toBe(false);
            expect(validateHandle('api').valid).toBe(false);
        });

        it('should reject handles with invalid characters or incorrect length', () => {
            expect(validateHandle('ab').valid).toBe(false); // too short
            expect(validateHandle('hello world!').valid).toBe(false); // spaces/punctuation
            expect(validateHandle('a'.repeat(35)).valid).toBe(false); // too long
        });

        it('should validate and sanitize clean handles', () => {
            const res = validateHandle(' @Awesome_Creator-99 ');
            expect(res.valid).toBe(true);
            expect(res.clean).toBe('awesome_creator-99');
        });
    });

    describe('Bio Save & Profile Management', () => {
        it('should save a new bio profile via POST /bio/save', async () => {
            const cookies = authCookie ? [csrfCookie, authCookie] : [csrfCookie];

            const res = await request(app)
                .post('/bio/save')
                .set('Cookie', cookies)
                .set(csrfHeader)
                .send({
                    handle: 'mybiolink',
                    name: 'Awesome Creator',
                    bio: 'Welcome to my official creator bio page!',
                    tags: ['Tech', 'Design'],
                    theme: 'neon',
                    layout: 'grid',
                    links: [
                        { type: 'custom', label: 'My Youtube', url: 'https://youtube.com/mychannel', icon: '🎥', category: 'social' },
                        { type: 'custom', label: 'My Website', url: 'https://creator.com', icon: '🌐', category: 'work' }
                    ]
                });

            expect(res.statusCode).toBe(200);
            expect(res.body.success).toBe(true);
            expect(res.body.data.handle).toBe('mybiolink');
            expect(res.body.data.theme).toBe('neon');
            expect(res.body.data.layout).toBe('grid');
            expect(res.body.data.links.length).toBe(2);

            const savedUser = await User.findById(testUser._id);
            expect(savedUser.alias).toBe('mybiolink');
        });

        it('should normalize @-prefixed and mixed-case handles on POST /bio/save', async () => {
            const cookies = authCookie ? [csrfCookie, authCookie] : [csrfCookie];

            const res = await request(app)
                .post('/bio/save')
                .set('Cookie', cookies)
                .set(csrfHeader)
                .send({
                    handle: ' @Normalized_Handle ',
                    name: 'Awesome Creator',
                    bio: 'Normalized handle test'
                });

            expect(res.statusCode).toBe(200);
            expect(res.body.success).toBe(true);
            expect(res.body.data.handle).toBe('normalized_handle');

            const savedUser = await User.findById(testUser._id);
            expect(savedUser.alias).toBe('normalized_handle');
        });

        it('should reject invalid handles on POST /bio/save without mutating userDoc.alias', async () => {
            const cookies = authCookie ? [csrfCookie, authCookie] : [csrfCookie];
            const beforeUser = await User.findById(testUser._id);
            const previousAlias = beforeUser.alias;

            const res = await request(app)
                .post('/bio/save')
                .set('Cookie', cookies)
                .set(csrfHeader)
                .send({
                    handle: 'ab',
                    name: 'Awesome Creator'
                });

            expect(res.statusCode).toBe(400);
            expect(res.body.success).toBe(false);

            const afterUser = await User.findById(testUser._id);
            expect(afterUser.alias).toBe(previousAlias);
        });

        it('should check handle availability via GET /bio/check-handle/:handle', async () => {
            const cookies = authCookie ? [csrfCookie, authCookie] : [csrfCookie];

            const resAvailable = await request(app)
                .get('/bio/check-handle/brandnewhandle')
                .set('Cookie', cookies);

            expect(resAvailable.statusCode).toBe(200);
            expect(resAvailable.body.available).toBe(true);

            const resReserved = await request(app)
                .get('/bio/check-handle/admin')
                .set('Cookie', cookies);

            expect(resReserved.statusCode).toBe(200);
            expect(resReserved.body.available).toBe(false);
        });

        it('should reject reserved handle without mutating userDoc.alias', async () => {
            const cookies = authCookie ? [csrfCookie, authCookie] : [csrfCookie];
            const beforeUser = await User.findById(testUser._id);
            const previousAlias = beforeUser.alias;

            const res = await request(app)
                .post('/bio/save')
                .set('Cookie', cookies)
                .set(csrfHeader)
                .send({
                    handle: 'admin',
                    name: 'Awesome Creator',
                    bio: 'Attempted reserved handle'
                });

            expect(res.statusCode).toBe(400);
            expect(res.body.success).toBe(false);
            expect(res.body.message).toMatch(/reserved/i);

            const afterUser = await User.findById(testUser._id);
            expect(afterUser.alias).toBe(previousAlias);
        });

        it('should reject handle owned by another BioProfile without mutating userDoc.alias', async () => {
            await BioProfile.findOneAndUpdate(
                { userId: otherUser._id },
                {
                    userId: otherUser._id,
                    handle: 'claimedhandle',
                    name: 'Other Creator',
                    bio: 'Owned by another user'
                },
                { upsert: true, new: true }
            );

            const cookies = authCookie ? [csrfCookie, authCookie] : [csrfCookie];
            const beforeUser = await User.findById(testUser._id);
            const previousAlias = beforeUser.alias;

            const res = await request(app)
                .post('/bio/save')
                .set('Cookie', cookies)
                .set(csrfHeader)
                .send({
                    handle: 'claimedhandle',
                    name: 'Awesome Creator'
                });

            expect([400, 409]).toContain(res.statusCode);
            expect(res.body.success).toBe(false);
            expect(res.body.message).toMatch(/taken/i);

            const afterUser = await User.findById(testUser._id);
            expect(afterUser.alias).toBe(previousAlias);
        });

        it('should reject handle matching another User.alias without mutating userDoc.alias', async () => {
            const cookies = authCookie ? [csrfCookie, authCookie] : [csrfCookie];
            const beforeUser = await User.findById(testUser._id);
            const previousAlias = beforeUser.alias;

            const res = await request(app)
                .post('/bio/save')
                .set('Cookie', cookies)
                .set(csrfHeader)
                .send({
                    handle: 'other-creator-alias',
                    name: 'Awesome Creator'
                });

            expect([400, 409]).toContain(res.statusCode);
            expect(res.body.success).toBe(false);
            expect(res.body.message).toMatch(/taken/i);

            const afterUser = await User.findById(testUser._id);
            expect(afterUser.alias).toBe(previousAlias);
        });
    });

    describe('Contributor Access Restrictions & Creator Ownership', () => {
        it('should reject contributor and guest_contributor writes on POST /bio/save with 403', async () => {
            for (const tokenCookie of [contributorCookie, guestContributorCookie]) {
                const res = await request(app)
                    .post('/bio/save')
                    .set('Cookie', [csrfCookie, tokenCookie])
                    .set(csrfHeader)
                    .send({
                        handle: 'contribattempt',
                        name: 'Contributor Attempt'
                    });

                expect(res.statusCode).toBe(403);
                expect(res.body.success).toBe(false);
                expect(res.body.message).toMatch(/contributor/i);
            }
        });

        it('should reject contributor and guest_contributor writes on POST /bio/preferences with 403', async () => {
            for (const tokenCookie of [contributorCookie, guestContributorCookie]) {
                const res = await request(app)
                    .post('/bio/preferences')
                    .set('Cookie', [csrfCookie, tokenCookie])
                    .set(csrfHeader)
                    .send({ theme: 'dark', layout: 'grid' });

                expect(res.statusCode).toBe(403);
                expect(res.body.success).toBe(false);
                expect(res.body.message).toMatch(/contributor/i);
            }
        });

        it('should block contributor and guest_contributor access on GET /bio/preview with 403', async () => {
            for (const tokenCookie of [contributorCookie, guestContributorCookie]) {
                const res = await request(app)
                    .get('/bio/preview')
                    .set('Cookie', [csrfCookie, tokenCookie]);

                expect(res.statusCode).toBe(403);
                expect(res.body.success).toBe(false);
            }
        });

        it('should resolve GET /bio/preview and POST /bio/preferences by userId even when userDoc.alias is unset or stale', async () => {
            await User.findByIdAndUpdate(testUser._id, { alias: '' }, { new: true });
            await BioProfile.findOneAndUpdate(
                { userId: testUser._id },
                {
                    userId: testUser._id,
                    handle: 'ownerresolvedbio',
                    name: 'Owner Bio Preview',
                    bio: 'Resolved directly by userId',
                    theme: 'light',
                    layout: 'list',
                    links: [
                        { label: 'Owner Link', url: 'https://example.com', icon: '🔗', isEnabled: true }
                    ]
                },
                { upsert: true, new: true }
            );

            const previewRes = await request(app)
                .get('/bio/preview')
                .set('Cookie', [csrfCookie, authCookie]);

            expect(previewRes.statusCode).toBe(200);
            expect(previewRes.text).toContain('Owner Bio Preview');
            expect(previewRes.text).toContain('@ownerresolvedbio');
            expect(previewRes.text).not.toContain("fetch('/bio/preferences'");

            const prefRes = await request(app)
                .post('/bio/preferences')
                .set('Cookie', [csrfCookie, authCookie])
                .set(csrfHeader)
                .send({ theme: 'dark', layout: 'cards' });

            expect(prefRes.statusCode).toBe(200);
            expect(prefRes.body.success).toBe(true);
            expect(prefRes.body.data).toEqual({ theme: 'dark', layout: 'cards' });
        });
    });

    describe('Legacy draft compatibility', () => {
        it('adds, updates, and clears a contact button while preserving omitted links', async () => {
            const cookies = [csrfCookie, authCookie];
            const state = await request(app).get('/bio/api/page').set('Cookie', cookies);
            const originalLinks = state.body.data.draft.blocks.filter(b => b.type === 'link').map(b => b.id);
            const saved = await request(app).post('/bio/save').set('Cookie', cookies).set(csrfHeader).send({ revision: state.body.data.revision, contactButton: { label: 'Say hello', url: 'https://example.org/contact' } });
            expect(saved.status).toBe(200);
            expect(saved.body.data.draft.blocks.find(b => b.id === 'legacy-contact').content.title).toBe('Say hello');
            expect(saved.body.data.draft.blocks.filter(b => b.type === 'link').map(b => b.id)).toEqual(originalLinks);
            const updated = await request(app).post('/bio/save').set('Cookie', cookies).set(csrfHeader).send({ revision: saved.body.data.revision, contactButton: { label: 'Book a call', url: 'https://example.org/book' } });
            expect(updated.status).toBe(200);
            expect(updated.body.data.draft.blocks.find(b => b.id === 'legacy-contact').content.url).toBe('https://example.org/book');
            const cleared = await request(app).post('/bio/save').set('Cookie', cookies).set(csrfHeader).send({ revision: updated.body.data.revision, contactButton: null });
            expect(cleared.status).toBe(200);
            expect(cleared.body.data.draft.blocks.some(b => b.id === 'legacy-contact')).toBe(false);
        });
    });

    describe('Dynamic Routing & Link Tracking', () => {
        beforeAll(async () => {
            // Seed a profile directly in Mongo to ensure deterministic tests
            await BioProfile.deleteMany({ userId: testUser._id });
            await BioProfile.findOneAndUpdate(
                { userId: testUser._id },
                {
                    userId: testUser._id,
                    handle: 'testcreator',
                    name: 'Test Creator',
                    bio: 'Creator Bio Description',
                    tags: ['Developer'],
                    theme: 'gradient',
                    layout: 'cards',
                    links: [
                        { label: 'GitHub Profile', url: 'https://github.com', icon: '💻', clicks: 0, isEnabled: true }
                    ],
                    stats: { views: 10, clicks: 5, links: 1 }
                },
                { upsert: true, new: true }
            );
        });

        it('should render public profile via /@:handle', async () => {
            const res = await request(app).get('/@testcreator');
            expect(res.statusCode).toBe(200);
            expect(res.text).toContain('Test Creator');
            expect(res.text).toContain('GitHub Profile');
        });

        it('should render public profile via /bio/:handle', async () => {
            const res = await request(app).get('/bio/testcreator');
            expect(res.statusCode).toBe(200);
            expect(res.text).toContain('Test Creator');
        });

        it('should render public profile via /u/:handle', async () => {
            const res = await request(app).get('/u/testcreator');
            expect(res.statusCode).toBe(200);
            expect(res.text).toContain('Test Creator');
        });

        it('should render public profile via fallback route /:handle', async () => {
            const res = await request(app).get('/testcreator');
            expect(res.statusCode).toBe(200);
            expect(res.text).toContain('Test Creator');
        });

        it('should return 404 for non-existent handles', async () => {
            const res = await request(app).get('/@nonexistenthandle123456');
            expect(res.statusCode).toBe(404);
        });

        it('retires legacy beacons and tracks published links through validated redirects', async () => {
            const profile = await BioProfile.findOne({ handle: 'testcreator' });
            expect(profile).toBeDefined();
            const linkId = profile.links[0]._id;

            const res = await request(app)
                .post(`/bio/track/${linkId}`)
                .set('Cookie', [csrfCookie])
                .set(csrfHeader);

            expect(res.statusCode).toBe(410);
            const redirected = await request(app).get(`/r/${profile._id}.${linkId}`);
            expect(redirected.statusCode).toBe(302);
            expect(redirected.headers.location).toBe('https://github.com');

            const updatedProfile = await BioProfile.findOne({ handle: 'testcreator' });
            expect(updatedProfile.stats.clicks).toBe(5);
            const Event = require('../../model/bioAnalyticsEvent');
            expect(await Event.countDocuments({ pageId: profile._id, type: 'click' })).toBeGreaterThan(0);
        });
    });
});
