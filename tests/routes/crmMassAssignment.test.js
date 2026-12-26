const express = require('express');
const request = require('supertest');
const mongoose = require('mongoose');
const CrmBrand = require('../../model/crmBrand');
const CrmDeal = require('../../model/crmDeal');
const CrmInvoice = require('../../model/crmInvoice');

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
    await CrmInvoice.deleteMany({ creatorId: { $in: [testUserId, adminUserId] } });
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
    await CrmInvoice.deleteMany({ creatorId: testUserId });
  });

  it('should prevent mass assignment of creatorId and contactHistory during brand update', async () => {
    const updatePayload = {
      companyName: 'Updated Brand',
      creatorId: adminUserId,
      _id: adminUserId,
      contactHistory: [{ note: 'Fake injected note' }]
    };

    const res = await request(app)
      .put(`/api/crm/brands/${brandId}`)
      .send(updatePayload);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    
    const dbBrand = await CrmBrand.findById(brandId);
    
    expect(dbBrand.creatorId.toString()).toBe(testUserId);
    expect(dbBrand._id.toString()).toBe(brandId.toString());
    expect(dbBrand.companyName).toBe('Updated Brand');
    expect(dbBrand.contactHistory.length).toBe(0);
  });

  it('preserves deal identity and owner while applying a permitted update', async () => {
    const deal = await CrmDeal.create({
      creatorId: testUserId,
      companyName: 'Original Company',
      dealName: 'Original Deal',
      stage: 'lead',
    });

    const response = await request(app)
      .put(`/api/crm/deals/${deal._id}`)
      .send({ creatorId: adminUserId, _id: adminUserId, dealName: 'Updated Deal' });

    expect(response.status).toBe(200);
    const updated = await CrmDeal.findById(deal._id);
    expect(updated._id.toString()).toBe(deal._id.toString());
    expect(updated.creatorId.toString()).toBe(testUserId);
    expect(updated.dealName).toBe('Updated Deal');
  });

  it('preserves invoice identity, owner and payment record while applying a permitted update', async () => {
    const invoice = await CrmInvoice.create({
      creatorId: testUserId,
      companyName: 'Original Company',
      invoiceName: 'Original Invoice',
      amount: 500,
      status: 'sent',
    });

    const response = await request(app)
      .put(`/api/crm/invoices/${invoice._id}`)
      .send({
        creatorId: adminUserId,
        _id: adminUserId,
        amountPaid: 500,
        payments: [{ amount: 500, method: 'manual' }],
        notes: 'Updated notes',
      });

    expect(response.status).toBe(200);
    const updated = await CrmInvoice.findById(invoice._id);
    expect(updated._id.toString()).toBe(invoice._id.toString());
    expect(updated.creatorId.toString()).toBe(testUserId);
    expect(updated.amountPaid).toBe(0);
    expect(updated.payments).toHaveLength(0);
    expect(updated.notes).toBe('Updated notes');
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
});
