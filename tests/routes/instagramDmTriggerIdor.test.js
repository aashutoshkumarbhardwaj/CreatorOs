const mongoose = require('mongoose');
const express = require('express');
const request = require('supertest');
const DmTrigger = require('../../model/dmTrigger');
const DmConnectedAccount = require('../../model/dmConnectedAccount');

const USER_A = new mongoose.Types.ObjectId().toString();
const USER_B = new mongoose.Types.ObjectId().toString();

const mockProtect = jest.fn((req, res, next) => {
    req.user = { id: USER_A };
    next();
});

jest.mock('../../middleware/auth', () => ({
    protect: mockProtect,
    preventContributorWrites: (req,res,next) => next(),
}));

jest.mock('../../middleware/rateLimiters', () => ({
    instagramProfileLimiter: (req, res, next) => next(),
  instagramWorkspaceLimiter: (req, res, next) => next(),
  instagramLimiter: (req, res, next) => next(),
}));

jest.mock('../../controller/instagramController', () => ({
    getInstagramProfile: jest.fn(),
}));

jest.mock('../../controller/instagramWebhookController', () => ({
    verifyWebhook: jest.fn(),
    verifyWebhookSignature: jest.fn(),
    handleWebhook: jest.fn(),
}));

const instagramRoutes = require('../../routes/instagram');

const app = express();
app.use(express.json());
app.use('/api/instagram', instagramRoutes);

describe('Instagram DM trigger routes', () => {
    beforeEach(async () => {
        await DmTrigger.deleteMany({});
    await DmConnectedAccount.deleteMany({});
    });

    it('lists only the authenticated user\'s triggers', async () => {
        await DmTrigger.create([
            { creatorId: USER_A, keyword: 'alpha', responseUrl: 'https://a.example' },
            { creatorId: USER_B, keyword: 'beta', responseUrl: 'https://b.example' },
        ]);

        const res = await request(app).get('/api/instagram/triggers');

        expect(res.status).toBe(200);
        expect(res.body.data).toHaveLength(1);
        expect(res.body.data[0].creatorId.toString()).toBe(USER_A);
    });

    it('cannot delete another user\'s trigger', async () => {
        const other = await DmTrigger.create({ creatorId: USER_B, keyword: 'beta', responseUrl: 'https://b.example' });

        const res = await request(app).delete(`/api/instagram/triggers/${other._id}`);

        expect(res.status).toBe(404);
        expect(await DmTrigger.findById(other._id)).not.toBeNull();
    });

    it('deletes the authenticated user\'s own trigger', async () => {
        const own = await DmTrigger.create({ creatorId: USER_A, keyword: 'alpha', responseUrl: 'https://a.example' });

        const res = await request(app).delete(`/api/instagram/triggers/${own._id}`);

        expect(res.status).toBe(200);
        expect(await DmTrigger.findById(own._id)).toBeNull();
    });

    it('creates an account-scoped paused workflow and rejects another owner account', async () => {
        const ownAccount = await DmConnectedAccount.create({
            ownerId: USER_A, provider: 'instagram', providerUserId: 'ig-owner-a', appScopedUserId: 'app-a',
            username: 'owner_a', accountType: 'Business', accessTokenCiphertext: 'v1.a.b.c',
            tokenIssuedAt: new Date(), tokenExpiresAt: new Date(Date.now() + 86400000),
        });
        const otherAccount = await DmConnectedAccount.create({
            ownerId: USER_B, provider: 'instagram', providerUserId: 'ig-owner-b', appScopedUserId: 'app-b',
            username: 'owner_b', accountType: 'Business', accessTokenCiphertext: 'v1.a.b.c',
            tokenIssuedAt: new Date(), tokenExpiresAt: new Date(Date.now() + 86400000),
        });

        const created = await request(app).post('/api/instagram/triggers').send({
            accountId: String(ownAccount._id), keyword: 'ROADMAP', keywords: ['ROADMAP', 'GUIDE'],
            responseText: 'Here is your guide', responseType: 'text', isActive: true,
        });
        expect(created.status).toBe(201);
        expect(created.body.data.isActive).toBe(false);
        expect(String(created.body.data.accountId)).toBe(String(ownAccount._id));
        expect(created.body.data.keywords).toEqual(['roadmap', 'guide']);

        const crossAccount = await request(app).post('/api/instagram/triggers').send({
            accountId: String(otherAccount._id), keyword: 'ROADMAP', responseText: 'Here is your guide', responseType: 'text',
        });
        expect(crossAccount.status).toBe(404);
    });

    it('requires exact messaging permission and a subscribed webhook before activation', async () => {
        const account = await DmConnectedAccount.create({
            ownerId: USER_A, provider: 'instagram', providerUserId: 'ig-owner-a', appScopedUserId: 'app-a',
            username: 'owner_a', accountType: 'Business', accessTokenCiphertext: 'v1.a.b.c',
            tokenIssuedAt: new Date(), tokenExpiresAt: new Date(Date.now() + 86400000),
            permissions: ['instagram_business_basic'], webhook: { subscribed: true },
        });
        const trigger = await DmTrigger.create({
            creatorId: USER_A, accountId: account._id, keyword: 'roadmap', keywords: ['roadmap'],
            responseUrl: 'Here is your guide', responseText: 'Here is your guide', isActive: false,
        });
        const response = await request(app).post(`/api/instagram/triggers/${trigger._id}/activate`);
        expect(response.status).toBe(409);
        expect(response.body.message).toContain('messaging permission');
        expect((await DmTrigger.findById(trigger._id)).isActive).toBe(false);
    });
});
