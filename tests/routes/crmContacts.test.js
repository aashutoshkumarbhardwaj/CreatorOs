const express = require('express');
const request = require('supertest');
const mongoose = require('mongoose');
const CrmContact = require('../../model/crmContact');
const CrmBrand = require('../../model/crmBrand');

jest.mock('../../middleware/auth', () => ({
  protect: (req, res, next) => {
    req.user = { id: '64b7f1f1f1f1f1f1f1f1f1f1', name: 'Test Creator' };
    next();
  },
}));

const creatorCrmRoutes = require('../../routes/creatorCrmRoutes');
const app = express();
app.use(express.json({ limit: '2mb' }));
app.use('/api/crm', creatorCrmRoutes);

describe('CRM contacts', () => {
  const ownerId = '64b7f1f1f1f1f1f1f1f1f1f1';
  const otherOwnerId = '64b7f2f2f2f2f2f2f2f2f2f2';
  let company;

  beforeAll(async () => {
    expect(mongoose.connection.readyState).toBe(1);
  });

  beforeEach(async () => {
    await CrmContact.deleteMany({ creatorId: { $in: [ownerId, otherOwnerId] } });
    await CrmBrand.deleteMany({ creatorId: { $in: [ownerId, otherOwnerId] } });
    company = await CrmBrand.create({ creatorId: ownerId, companyName: 'Studio North' });
  });

  afterAll(async () => {
    await CrmContact.deleteMany({ creatorId: { $in: [ownerId, otherOwnerId] } });
    await CrmBrand.deleteMany({ creatorId: { $in: [ownerId, otherOwnerId] } });
  });

  it('persists a contact, company relationship, consent and custom fields', async () => {
    const response = await request(app).post('/api/crm/contacts').send({
      name: 'Asha Rao', email: 'ASHA@example.test', companyId: String(company._id),
      tags: ['sponsorship', 'creator'], leadSource: 'Instagram enquiry',
      consent: { status: 'consented', source: 'Instagram DM' },
      customFields: [{ key: 'Preferred language', value: 'Hindi' }],
    });

    expect(response.status).toBe(201);
    expect(response.body.data.email).toBe('asha@example.test');
    expect(response.body.data.companyId).toBe(String(company._id));
    const saved = await CrmContact.findById(response.body.data._id).lean();
    expect(saved.creatorId.toString()).toBe(ownerId);
    expect(saved.consent.status).toBe('consented');
    expect(saved.customFields[0].value).toBe('Hindi');
  });

  it('rejects a duplicate email with a pointer to the existing record', async () => {
    const first = await CrmContact.create({ creatorId: ownerId, name: 'Asha Rao', email: 'asha@example.test' });
    const response = await request(app).post('/api/crm/contacts').send({ name: 'A. Rao', email: 'ASHA@example.test' });

    expect(response.status).toBe(409);
    expect(response.body.duplicateId).toBe(String(first._id));
    expect(await CrmContact.countDocuments({ creatorId: ownerId })).toBe(1);
  });

  it('paginates and searches only the signed-in owner contact records', async () => {
    await CrmContact.create([
      { creatorId: ownerId, name: 'Asha Rao', email: 'asha@example.test', companyId: company._id },
      { creatorId: ownerId, name: 'Ravi Shah', email: 'ravi@example.test' },
      { creatorId: otherOwnerId, name: 'Private Other', email: 'private@example.test' },
    ]);

    const response = await request(app).get('/api/crm/contacts?q=asha&page=1&limit=1');
    expect(response.status).toBe(200);
    expect(response.body.pagination).toMatchObject({ page: 1, limit: 1, total: 1, pages: 1 });
    expect(response.body.data.map(contact => contact.name)).toEqual(['Asha Rao']);
    expect(JSON.stringify(response.body)).not.toContain('Private Other');
  });

  it('rejects a company relationship owned by another creator', async () => {
    const otherCompany = await CrmBrand.create({ creatorId: otherOwnerId, companyName: 'Private Company' });
    const response = await request(app).post('/api/crm/contacts').send({
      name: 'Asha Rao', companyId: String(otherCompany._id),
    });
    expect(response.status).toBe(404);
    expect(await CrmContact.countDocuments({ creatorId: ownerId })).toBe(0);
  });

  it('exports a bounded RFC-style CSV with formula-safe cells', async () => {
    await CrmContact.create({ creatorId: ownerId, name: '=SUM(1,1)', email: 'asha@example.test' });
    const response = await request(app).get('/api/crm/contacts/export.csv');
    expect(response.status).toBe(200);
    expect(response.headers['content-type']).toMatch(/text\/csv/);
    expect(response.text).toContain("'=SUM(1,1)");
    expect(response.text).toContain('asha@example.test');
  });

  it('imports validated contacts and reports duplicates without replacing existing data', async () => {
    await CrmContact.create({ creatorId: ownerId, name: 'Existing Contact', email: 'existing@example.test' });
    const response = await request(app).post('/api/crm/contacts/import').send({ csv: [
      'name,email,phone,jobTitle,leadSource,tags',
      'New Contact,new@example.test,+919999999999,Founder,Referral,"lead,agency"',
      'Duplicate,EXISTING@example.test,,,,',
    ].join('\n') });

    expect(response.status).toBe(200);
    expect(response.body.importedCount).toBe(1);
    expect(response.body.duplicates).toHaveLength(1);
    expect(await CrmContact.countDocuments({ creatorId: ownerId })).toBe(2);
  });

  test('unrelated contact edits preserve the original consent timestamp',async()=>{
    const capturedAt=new Date('2026-01-01T10:00:00Z');
    const contact=await CrmContact.create({creatorId:ownerId,name:'Consent fixture',email:'consent@fixture.test',consent:{status:'consented',source:'Direct request',capturedAt}});
    const response=await request(app).put('/api/crm/contacts/'+contact._id).send({name:'Updated fixture',consent:{status:'consented',source:'Direct request'},updatedAt:contact.updatedAt.toISOString()});
    expect(response.status).toBe(200);expect(new Date(response.body.data.consent.capturedAt)).toEqual(capturedAt);
  });

  test('clearing email removes the saved field rather than retaining its old value',async()=>{
    const contact=await CrmContact.create({creatorId:ownerId,name:'Clear email',email:'clear@fixture.test'});
    const response=await request(app).put('/api/crm/contacts/'+contact._id).send({name:'Clear email',email:'',updatedAt:contact.updatedAt.toISOString()});
    expect(response.status).toBe(200);expect((await CrmContact.findById(contact._id).lean()).email).toBeUndefined();
  });
});
