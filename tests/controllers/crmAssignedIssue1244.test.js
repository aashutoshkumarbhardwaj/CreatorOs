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

describe("CRM literal search", () => {
  test("CRM search uses literal regex escaping", async () => {
    CrmBrand.find.mockReturnValue(leanResult([]));
    CrmDeal.find.mockReturnValue(leanResult([]));
    CrmInvoice.find.mockReturnValue(leanResult([]));
    CrmMediaKit.findOne.mockReturnValue(leanResult(null));
    const result = await request(app).get("/api/crm/data").query({ q: "Example (A+B)" });
    expect(result.status).toBe(200);
    const text = CrmBrand.find.mock.calls[0][0].$or[0].companyName;
    expect(text.test("Example (A+B)")).toBe(true);
    expect(text.test("Example AAB")).toBe(false);
  });
});
