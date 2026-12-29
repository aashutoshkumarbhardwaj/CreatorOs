process.env.USE_MOCK_DB = 'false';
process.env.JWT_SECRET = 'billing-page-fixture-secret';
delete process.env.MONGODB_URI;
for (const key of ['REDIS_URI', 'REDIS_URL', 'OPENAI_API_KEY']) delete process.env[key];

const request = require('supertest');
const jwt = require('jsonwebtoken');
const User = require('../../model/user');
const { RAZORPAY_LINK, PLANS } = require('../../controller/billingPageController');
const app = require('../../index');

let server;
let cookie;
const csrf = 'billing-page-csrf';

const call = (method, url) =>
  request(server)[method](url)
    .set('Cookie', cookie)
    .set('X-CSRF-Token', csrf)
    .set('Accept', 'application/json');

beforeAll(async () => {
  server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const user = await User.create({
    name: 'Billing Fixture',
    email: 'billing-fixture@test.invalid',
    password: 'local-test-password',
    isVerified: true,
  });
  cookie = [
    `token=${jwt.sign({ id: String(user._id), email: user.email, name: user.name }, process.env.JWT_SECRET)}`,
    `_csrf=${csrf}`,
  ];
});

afterAll(async () => {
  await new Promise((resolve) => server.close(resolve));
});

describe('Plan & Billing — Razorpay ₹199 Starter Paid Tier & PDF Invoices', () => {
  test('protects /billing and renders Razorpay link, ₹199 Creator Pro plan, and CSP-safe UI', async () => {
    expect((await request(server).get('/billing').set('Accept', 'application/json')).status).toBe(401);

    const res = await request(server).get('/billing').set('Cookie', cookie);
    expect(res.status).toBe(200);
    expect(res.text).toContain('Plan &amp; Billing');
    expect(res.text).toContain(RAZORPAY_LINK);
    expect(res.text).toContain('₹199');
    expect(res.text).toContain('Creator Pro');
    expect(res.text).toContain('Agency Scale');
    expect(res.text).not.toMatch(/\sonclick=/i);
    expect(PLANS.creator_pro.monthlyInr).toBe(199);
  });

  test('validates and saves GSTIN and billing email via PATCH /api/billing/tax-info', async () => {
    const bad = await call('patch', '/api/billing/tax-info').send({ gstin: 'INVALID-GST' });
    expect(bad.status).toBe(400);

    const ok = await call('patch', '/api/billing/tax-info').send({
      billingName: 'Aashutosh Studio',
      billingEmail: 'billing@creatoros.in',
      gstin: '27AABCU9603R1ZM',
    });
    expect(ok.status).toBe(200);
    expect(ok.body.data.gstin).toBe('27AABCU9603R1ZM');
  });

  test('records Razorpay payment for ₹199 Creator Pro, streams real PDF invoice, and supports downgrade', async () => {
    const missingRef = await call('post', '/api/billing/plan').send({ planId: 'creator_pro', billingCycle: 'monthly' });
    expect(missingRef.status).toBe(400);

    const paid = await call('post', '/api/billing/plan').send({
      planId: 'creator_pro',
      billingCycle: 'monthly',
      paymentRef: 'pay_RazorpayTest1234',
    });
    expect(paid.status).toBe(200);
    expect(paid.body.invoice.amountInr).toBe(199);
    expect(paid.body.data.currentPlan.id).toBe('creator_pro');

    const pdf = await request(server)
      .get(`/api/billing/invoices/${encodeURIComponent(paid.body.invoice.id)}/pdf`)
      .set('Cookie', cookie);
    expect(pdf.status).toBe(200);
    expect(pdf.headers['content-type']).toContain('application/pdf');
    expect(pdf.body.subarray(0, 5).toString()).toBe('%PDF-');

    const downgrade = await call('post', '/api/billing/plan').send({ planId: 'starter' });
    expect(downgrade.status).toBe(200);
    expect(downgrade.body.data.currentPlan.id).toBe('starter');
  });
});
