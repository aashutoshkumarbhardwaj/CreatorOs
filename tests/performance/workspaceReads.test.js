process.env.USE_MOCK_DB = 'false';
process.env.JWT_SECRET = 'workspace-performance-fixture-only';
delete process.env.MONGODB_URI;
const request = require('supertest');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const User = require('../../model/user');
const Brand = require('../../model/crmBrand');
const Contact = require('../../model/crmContact');
const app = require('../../index');

describe('workspace reads retain fresh auth and avoid duplicate account/populate reads', () => {
  let user, other, cookie, reads, spy;
  beforeAll(async () => {
    user = await User.create({ name: 'Fast Workspace', email: 'fast-workspace@test.example', password: 'fixture-only', isVerified: true, socialProfilesConfigured: true });
    other = await User.create({ name: 'Other Workspace', email: 'other-fast@test.example', password: 'fixture-only', isVerified: true });
    const foreign = await Brand.create({ creatorId: other.id, companyName: 'Foreign Secret Company' });
    const owned = await Brand.create({ creatorId: user.id, companyName: 'Owned Brand' });
    await Contact.create({ creatorId: user.id, name: 'Owned Contact', companyId: owned.id });
    await Contact.create({ creatorId: user.id, name: 'Legacy Contact', companyId: foreign.id });
    cookie = 'token=' + jwt.sign({ id: user.id, name: user.name, email: user.email }, process.env.JWT_SECRET);
  });
  beforeEach(() => {
    reads = [];
    const original = mongoose.Query.prototype.exec;
    spy = jest.spyOn(mongoose.Query.prototype, 'exec').mockImplementation(function (...args) {
      reads.push({ model: this.model.modelName, operation: this.op, query: this.getQuery() });
      return original.apply(this, args);
    });
  });
  afterEach(() => spy.mockRestore());
  afterAll(async () => {
    await Promise.all([User.deleteMany({ _id: { $in: [user.id, other.id] } }), Brand.deleteMany({ creatorId: { $in: [user.id, other.id] } }), Contact.deleteMany({ creatorId: user.id })]);
  });

  test.each(['/services/creator-crm', '/services/content-os'])('%s reads the live account exactly once', async path => {
    const response = await request(app).get(path).set('Cookie', cookie).expect(200);
    expect(reads.filter(r => r.model === User.modelName)).toHaveLength(1);
    expect(response.headers['server-timing']).toMatch(/auth;dur=.*workspace_data;dur=/);
    expect(response.headers['cache-control']).toBe('private, no-store');
    expect(response.text).toContain('Fast Workspace');
  });
  test('CRM resolves companies from the already loaded owner-scoped brand list', async () => {
    const response = await request(app).get('/services/creator-crm').set('Cookie', cookie).expect(200);
    expect(reads.filter(r => r.model === Brand.modelName)).toHaveLength(1);
    expect(response.text).toContain('Owned Brand');
    expect(response.text).toContain('Legacy Contact');
    expect(response.text).not.toContain('Foreign Secret Company');
  });
  test('Smart Bio reuses the request account while separately reading saved profile settings', async () => {
    await request(app).get('/bio').set('Cookie', cookie).expect(200);
    expect(reads.filter(r => r.model === User.modelName)).toHaveLength(2);
  });
  test('a changed password is rechecked on the next page request', async () => {
    await request(app).get('/services/content-os').set('Cookie', cookie).expect(200);
    await User.updateOne({ _id: user.id }, { $set: { passwordChangedAt: new Date(Date.now() + 3000) } });
    const denied = await request(app).get('/services/content-os').set('Cookie', cookie).expect(302);
    expect(denied.headers.location).toBe('/login');
  });
});
