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
  CrmInvoice.countDocuments.mockResolvedValue(0);
  CrmInvoice.create.mockImplementation(async data => data);
});

describe("CRM amount validation", () => {
  test.each(["not a number", "", " ", null, undefined, true, [], [3], {}, -1, Infinity, NaN, "0x10", "1e999"])(
    "rejects invalid invoice amount %p before persistence",
    async amount => {
      const res = directResponse();
      const next = jest.fn();
      await createInvoice({ user: { id: owner }, body: { ...invoicePayload, amount } }, res, next);
      expect(res.status).toHaveBeenCalledWith(400);
      expect(CrmInvoice.create).not.toHaveBeenCalled();
      expect(next).not.toHaveBeenCalled();
    }
  );
  test("mounted invoice route rejects malformed amount and preserves zero and decimals", async () => {
    const invalid = await request(app).post("/api/crm/invoices").send({ ...invoicePayload, amount: "abc" });
    expect(invalid.status).toBe(422);
    expect(CrmInvoice.create).not.toHaveBeenCalled();
    const zero = await request(app).post("/api/crm/invoices").send({ ...invoicePayload, amount: 0 });
    expect(zero.status).toBe(201);
    expect(zero.body.data.amount).toBe(0);
    const decimal = await request(app).post("/api/crm/invoices").send({ ...invoicePayload, amount: "150.50" });
    expect(decimal.status).toBe(201);
    expect(decimal.body.data.amount).toBe(150.5);
  });
});
