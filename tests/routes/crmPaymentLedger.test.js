const express = require('express');
const request = require('supertest');
const mongoose = require('mongoose');
const CrmInvoice = require('../../model/crmInvoice');
const { buildCrmSummary } = require('../../controller/creatorCrmController');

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

describe('CRM invoice payment ledger', () => {
  const ownerId = '64b7f1f1f1f1f1f1f1f1f1f1';
  const otherOwnerId = '64b7f2f2f2f2f2f2f2f2f2f2';

  beforeAll(() => expect(mongoose.connection.readyState).toBe(1));
  beforeEach(async () => { await CrmInvoice.deleteMany({ creatorId: { $in: [ownerId, otherOwnerId] } }); });
  afterAll(async () => { await CrmInvoice.deleteMany({ creatorId: { $in: [ownerId, otherOwnerId] } }); });

  it('records staged payments and reduces outstanding balances without currency conversion', async () => {
    const invoice = await CrmInvoice.create({ creatorId: ownerId, companyName: 'North Studio', invoiceName: 'Campaign deposit', amount: 1000, currency: 'INR', status: 'pending' });
    const first = await request(app).post(`/api/crm/invoices/${invoice._id}/payments`).send({ amount: 300, method: 'upi', note: 'Advance' });
    expect(first.status).toBe(201);
    expect(first.body.data.status).toBe('partial');
    expect(first.body.data.amountPaid).toBe(300);
    const firstSummary = buildCrmSummary([], [], [first.body.data]);
    expect(firstSummary.actualRevenueByCurrency).toEqual({ INR: 300 });
    expect(firstSummary.outstandingByCurrency).toEqual({ INR: 700 });

    const second = await request(app).post(`/api/crm/invoices/${invoice._id}/payments`).send({ amount: 700, method: 'bank_transfer' });
    expect(second.status).toBe(201);
    expect(second.body.data.status).toBe('paid');
    expect(second.body.data.payments).toHaveLength(2);
    const finalSummary = buildCrmSummary([], [], [second.body.data]);
    expect(finalSummary.actualRevenueByCurrency).toEqual({ INR: 1000 });
    expect(finalSummary.outstandingByCurrency).toEqual({});
  });

  it('rejects overpayment and keeps the original ledger unchanged', async () => {
    const invoice = await CrmInvoice.create({ creatorId: ownerId, companyName: 'North Studio', invoiceName: 'Editing', amount: 250, status: 'pending' });
    const response = await request(app).post(`/api/crm/invoices/${invoice._id}/payments`).send({ amount: 251 });
    expect(response.status).toBe(409);
    const saved = await CrmInvoice.findById(invoice._id);
    expect(saved.amountPaid).toBe(0);
    expect(saved.payments).toHaveLength(0);
  });

  it('does not expose another owner invoice through payment recording', async () => {
    const invoice = await CrmInvoice.create({ creatorId: otherOwnerId, companyName: 'Private Client', invoiceName: 'Confidential', amount: 50, status: 'pending' });
    const response = await request(app).post(`/api/crm/invoices/${invoice._id}/payments`).send({ amount: 10 });
    expect(response.status).toBe(404);
    expect((await CrmInvoice.findById(invoice._id)).amountPaid).toBe(0);
  });

  it('preserves actual paid totals for legacy invoices with no payment records', () => {
    const summary = buildCrmSummary([], [], [{ amount: 700, status: 'paid', currency: 'USD' }]);
    expect(summary.actualRevenueByCurrency).toEqual({ USD: 700 });
  });
});
