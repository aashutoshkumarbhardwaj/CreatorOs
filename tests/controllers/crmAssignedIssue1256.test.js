// Local regression coverage for previously assigned CRM issues. The route suite
// uses only synthetic identities and mocked database operations.
jest.mock("../../middleware/auth", () => ({
  protect: (req, res, next) => {
    req.user = { id: "64b7f1f1f1f1f1f1f1f1f1f1" };
    next();
  },
}));
jest.mock("../../model/crmBrand", () => ({ find: jest.fn(), findOneAndUpdate: jest.fn() }));
jest.mock("../../model/crmDeal", () => ({ find: jest.fn(), findOne: jest.fn(), findOneAndUpdate: jest.fn(), create: jest.fn() }));
jest.mock("../../model/crmInvoice", () => ({ find: jest.fn(), findOne: jest.fn(), findOneAndUpdate: jest.fn(), create: jest.fn(), countDocuments: jest.fn() }));
jest.mock("../../model/crmMediaKit", () => ({ findOne: jest.fn() }));

const express = require("express");
const request = require("supertest");
const CrmBrand = require("../../model/crmBrand");
const CrmDeal = require("../../model/crmDeal");
const CrmInvoice = require("../../model/crmInvoice");
const CrmMediaKit = require("../../model/crmMediaKit");
const { createDeal, createInvoice } = require("../../controller/creatorCrmController");
const router = require("../../routes/creatorCrmRoutes");

const owner = "64b7f1f1f1f1f1f1f1f1f1f1";
const recordId = "64b7f2f2f2f2f2f2f2f2f2f2";
const app = express();
app.use(express.json());
app.use("/api/crm", router);
app.use((err, req, res, next) => res.status(err.status || 500).json({ success: false, message: err.message }));

const dealPayload = { companyName: "Synthetic Studio", dealName: "Demo" };
const invoicePayload = { companyName: "Synthetic Studio", invoiceName: "Demo", amount: 150 };
const duplicateError = () => Object.assign(new Error("Duplicate invoice"), {
  code: 11000,
  keyPattern: { creatorId: 1, invoiceNumber: 1 },
});

function directResponse() {
  return { status: jest.fn().mockReturnThis(), json: jest.fn() };
}
function leanResult(value) {
  const query = { lean: jest.fn().mockResolvedValue(value) };
  query.select = jest.fn(() => query);
  query.sort = jest.fn(() => query);
  return query;
}

beforeEach(() => {
  jest.resetAllMocks();
  CrmDeal.create.mockImplementation(async data => data);
  CrmInvoice.create.mockImplementation(async data => data);
});

describe("CRM per-creator invoice numbers", () => {
  test("concurrent invoice creation generates distinct per-owner numbers without using collection count", async () => {
    const results = await Promise.all(Array.from({ length: 6 }, () =>
      request(app).post("/api/crm/invoices").send(invoicePayload)));
    expect(results.every(result => result.status === 201)).toBe(true);
    const numbers = results.map(result => result.body.data.invoiceNumber);
    expect(numbers.every(number => /^INV-\d{4}-[\da-f-]{36}$/.test(number))).toBe(true);
    expect(new Set(numbers).size).toBe(numbers.length);
    expect(CrmInvoice.countDocuments).not.toHaveBeenCalled();
    expect(CrmInvoice.create.mock.calls.every(([data]) => data.creatorId === owner)).toBe(true);
  });
  test("retries an invoice-number uniqueness collision and generates a different candidate", async () => {
    CrmInvoice.create.mockRejectedValueOnce(duplicateError());
    const result = await request(app).post("/api/crm/invoices").send(invoicePayload);
    expect(result.status).toBe(201);
    expect(CrmInvoice.create).toHaveBeenCalledTimes(2);
    expect(CrmInvoice.create.mock.calls[0][0].invoiceNumber).not.toBe(CrmInvoice.create.mock.calls[1][0].invoiceNumber);
  });
  test("bounds collision retries and returns a conflict when uniqueness cannot be secured", async () => {
    CrmInvoice.create.mockRejectedValue(duplicateError());
    const result = await request(app).post("/api/crm/invoices").send(invoicePayload);
    expect(result.status).toBe(409);
    expect(CrmInvoice.create).toHaveBeenCalledTimes(3);
  });
  test("does not misclassify unrelated persistence errors as invoice-number collisions", async () => {
    CrmInvoice.create.mockRejectedValue(Object.assign(new Error("Unexpected error"), { code: 11000, keyPattern: { _id: 1 } }));
    const result = await request(app).post("/api/crm/invoices").send(invoicePayload);
    expect(result.status).toBe(500);
    expect(CrmInvoice.create).toHaveBeenCalledTimes(1);
  });
  test("existing owner allowlists remain effective, and duplicate invoice-number edits return 409", async () => {
    CrmBrand.findOneAndUpdate.mockResolvedValue({ companyName: "New name" });
    CrmDeal.findOne.mockReturnValue(leanResult({ stage: "lead" }));
    CrmDeal.findOneAndUpdate.mockResolvedValue({ stage: "qualified" });
    CrmInvoice.findOne.mockReturnValue(leanResult({ amount: 150, status: "pending" }));
    CrmInvoice.findOneAndUpdate.mockResolvedValue({ invoiceName: "Updated" });
    const injection = { creatorId: recordId, _id: owner };
    const brand = await request(app).put("/api/crm/brands/" + recordId).send({ companyName: "New name", ...injection });
    const deal = await request(app).put("/api/crm/deals/" + recordId).send({ stage: "qualified", ...injection });
    const invoice = await request(app).put("/api/crm/invoices/" + recordId).send({ invoiceName: "Updated", ...injection });
    expect([brand.status, deal.status, invoice.status]).toEqual([200, 200, 200]);
    for (const model of [CrmBrand, CrmDeal, CrmInvoice]) {
      const [query, update] = model.findOneAndUpdate.mock.calls[0];
      expect(query).toMatchObject({ _id: recordId, creatorId: owner });
      expect(update.$set).not.toHaveProperty("creatorId");
      expect(update.$set).not.toHaveProperty("_id");
    }
    CrmInvoice.findOneAndUpdate.mockRejectedValue(duplicateError());
    const conflict = await request(app).put("/api/crm/invoices/" + recordId).send({ invoiceNumber: "INV-DUPLICATE" });
    expect(conflict.status).toBe(409);
  });
});
