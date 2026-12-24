process.env.USE_MOCK_DB = 'false';
process.env.JWT_SECRET = 'content-profile-isolated-test-secret';
delete process.env.OPENAI_API_KEY;

const request = require('supertest');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const User = require('../../model/user');
const ContentBrandProfile = require('../../model/contentBrandProfile');
const app = require('../../index');

describe('creator-owned Content Studio brand profiles', () => {
  let ownerId;
  let ownerCookie;
  let otherCookie;
  const csrf = { 'x-csrf-token': 'content-profile-test', Accept: 'application/json' };
  const call = (method, path, cookie) => request(app)[method](path).set('Cookie', cookie).set(csrf);

  beforeAll(async () => {
    await ContentBrandProfile.init();
    const [owner, other] = await User.create([
      { name: 'Content Owner', email: 'content-profile-owner@test.example', password: 'test-password', isVerified: true },
      { name: 'Other Creator', email: 'content-profile-other@test.example', password: 'test-password', isVerified: true },
    ]);
    ownerId = String(owner._id);
    const cookies = user => [`token=${jwt.sign({ id: String(user._id), email: user.email, name: user.name }, process.env.JWT_SECRET)}`, '_csrf=content-profile-test'];
    ownerCookie = cookies(owner);
    otherCookie = cookies(other);
  });

  afterEach(async () => { await ContentBrandProfile.deleteMany({ userId: ownerId }); });
  afterAll(async () => {
    await ContentBrandProfile.deleteMany({ userId: ownerId });
    await User.deleteMany({ email: { $in: ['content-profile-owner@test.example', 'content-profile-other@test.example'] } });
  });

  it('persists and lists a brand voice only for its owner', async () => {
    const created = await call('post', '/services/content-os/api/brand-profiles', ownerCookie).send({
      name: 'Hindi Study Creator', niche: 'study skills', targetAudience: 'Indian college students',
      preferredLanguages: ['Hindi', 'Hinglish'], categories: ['study tips'], businessObjective: 'education',
      voice: { tone: 'warm, clear', description: 'Short practical explanations', sampleCaptions: ['A sample phrase'], emojiUse: 'light' },
      brandedHashtags: ['#StudyWithMe'],
    });
    expect(created.status).toBe(201);
    expect(created.body.profile.voice.tone).toBe('warm, clear');
    expect(created.body.profile.userId).toBe(ownerId);
    const visibleToOwner = await call('get', '/services/content-os/api/brand-profiles', ownerCookie);
    expect(visibleToOwner.body.profiles).toHaveLength(1);
    const visibleToOther = await call('get', '/services/content-os/api/brand-profiles', otherCookie);
    expect(visibleToOther.body.profiles).toHaveLength(0);
    const stolen = await call('put', `/services/content-os/api/brand-profiles/${created.body.profile._id}`, otherCookie).send({ name: 'Stolen profile edit' });
    expect(stolen.status).toBe(404);
  });

  it('rejects duplicate profile names and invalid branded hashtags', async () => {
    const input = { name: 'Main Voice', niche: 'creator education' };
    expect((await call('post', '/services/content-os/api/brand-profiles', ownerCookie).send(input)).status).toBe(201);
    expect((await call('post', '/services/content-os/api/brand-profiles', ownerCookie).send(input)).status).toBe(409);
    const invalid = await call('post', '/services/content-os/api/brand-profiles', ownerCookie).send({ name: 'Bad Tags', brandedHashtags: ['#two words'] });
    expect(invalid.status).toBe(400);
  });

  it('does not reveal whether another creator owns a profile passed to generation', async () => {
    const profile = await ContentBrandProfile.create({ userId: ownerId, name: 'Owner voice' });
    const otherUser = await User.findOne({ email: 'content-profile-other@test.example' });
    const cookie = [`token=${jwt.sign({ id: String(otherUser._id), email: otherUser.email, name: otherUser.name }, process.env.JWT_SECRET)}`, '_csrf=content-profile-test'];
    const response = await call('post', '/suggestions', cookie).send({ topic: 'study planning', profileId: String(profile._id) });
    expect(response.status).toBe(404);
    expect(response.body.code).toBe('PROFILE_NOT_FOUND');
  });
});
