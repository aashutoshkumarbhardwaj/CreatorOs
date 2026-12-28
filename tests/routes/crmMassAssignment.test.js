const express = require('express');
const request = require('supertest');
const mongoose = require('mongoose');
const CrmBrand = require('../../model/crmBrand');
const CrmDeal = require('../../model/crmDeal');

jest.mock('../../middleware/auth', () => ({
  protect: (req, res, next) => {
    req.user = { id: '64b7f1f1f1f1f1f1f1f1f1f1', name: 'Test Creator' };
    next();
  },
}));

const creatorCrmRoutes = require('../../routes/creatorCrmRoutes');
const app = express();
app.use(express.json());
app.use('/api/crm', creatorCrmRoutes);

describe('CRM Mass Assignment Security Tests', () => {
  let brandId;
  const testUserId = '64b7f1f1f1f1f1f1f1f1f1f1';
  const adminUserId = '64b7f2f2f2f2f2f2f2f2f2f2';

  beforeAll(async () => {
    if (mongoose.connection.readyState === 0) {
      const uri = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/creator-os-test';
      await mongoose.connect(uri);
    }
  });

  afterAll(async () => {
    await CrmBrand.deleteMany({ creatorId: { $in: [testUserId, adminUserId] } });
    await CrmDeal.deleteMany({ creatorId: { $in: [testUserId, adminUserId] } });
    await mongoose.connection.close();
  });

  beforeEach(async () => {
    const brand = await CrmBrand.create({
      creatorId: testUserId,
      companyName: 'Original Brand',
      status: 'lead'
    });
    brandId = brand._id;
  });

  afterEach(async () => {
    await CrmBrand.deleteMany({ creatorId: testUserId });
    await CrmDeal.deleteMany({ creatorId: testUserId });
  });

  it('should prevent mass assignment of creatorId and contactHistory during brand update', async () => {
    const updatePayload = {
      companyName: 'Updated Brand',
      creatorId: adminUserId,
      contactHistory: [{ note: 'Fake injected note' }]
    };

    const res = await request(app)
      .put(`/api/crm/brands/${brandId}`)
      .send(updatePayload);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    
    const dbBrand = await CrmBrand.findById(brandId);
    
    expect(dbBrand.creatorId.toString()).toBe(testUserId);
    expect(dbBrand.companyName).toBe('Updated Brand');
    expect(dbBrand.contactHistory.length).toBe(0);
  });

  it('allows an owner to move a deal with a stage-only update', async () => {
    const deal = await CrmDeal.create({
      creatorId: testUserId,
      companyName: 'Pipeline Studio',
      dealName: 'Content partnership',
      stage: 'lead',
    });

    const response = await request(app)
      .put(`/api/crm/deals/${deal._id}`)
      .send({ stage: 'qualified' });

    expect(response.status).toBe(200);
    expect(response.body.data.stage).toBe('qualified');
    const updated = await CrmDeal.findById(deal._id);
    expect(updated.stage).toBe('qualified');
    expect(updated.stageHistory.map(entry => entry.stage)).toEqual(['lead', 'qualified']);
  });

  test('browser edit accepts unlinked contact and empty optional close date',async()=>{
    const deal=await CrmDeal.create({creatorId:testUserId,companyName:'Browser fields',dealName:'Original',currency:'INR',amount:100});
    const response=await request(app).put('/api/crm/deals/'+deal._id).send({dealName:'Edited',companyName:'Browser fields',contactId:'',expectedCloseDate:'',updatedAt:deal.updatedAt.toISOString()});
    expect(response.status).toBe(200);expect(response.body.data.contactId).toBeNull();expect(response.body.data.expectedCloseDate).toBeNull();
  });
  test('inactive brands retain social links through browser edits',async()=>{
    const brand=await CrmBrand.create({creatorId:testUserId,companyName:'Inactive fixture',status:'inactive',socialLinks:{instagram:'https://instagram.com/fixture'}});
    const response=await request(app).put('/api/crm/brands/'+brand._id).send({companyName:brand.companyName,status:'inactive',contactName:'Updated',updatedAt:brand.updatedAt.toISOString()});
    expect(response.status).toBe(200);expect(response.body.data.socialLinks.instagram).toBe('https://instagram.com/fixture');
  });

  test('edits without an explicit currency preserve legacy unrecorded currency',async()=>{
    const deal=await CrmDeal.create({creatorId:testUserId,companyName:'Legacy',dealName:'Unknown currency',amount:100,currency:null});
    const response=await request(app).put('/api/crm/deals/'+deal._id).send({companyName:'Legacy',dealName:'Edited',updatedAt:deal.updatedAt.toISOString()});
    expect(response.status).toBe(200);expect((await CrmDeal.findById(deal._id).lean()).currency).toBeNull();
  });

  test('agent-created raw text is preserved when edited through browser API validation',async()=>{
    const workspace=require('../../services/crmWorkspaceService');
    const brand=await workspace.create(testUserId,'brand',{companyName:'Studio & Co <Lab>',status:'lead'});
    const response=await request(app).put('/api/crm/brands/'+brand._id).send({companyName:brand.companyName,contactName:'Asha & Team',updatedAt:new Date(brand.updatedAt).toISOString()});
    expect(response.status).toBe(200);expect(response.body.data.companyName).toBe('Studio & Co <Lab>');expect(response.body.data.contactName).toBe('Asha & Team');
  });
});
