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

describe("CRM invoice date validation", () => {
  test.each(["not-a-date", "2027-02-29", "2026-02-30", "2027-13-01", {}, 123, true, "0"])(
    "rejects explicitly invalid invoice due date %p before persistence",
    async dueDate => {
      const res = directResponse();
      const next = jest.fn();
      await createInvoice({ user: { id: owner }, body: { ...invoicePayload, dueDate } }, res, next);
      expect(res.status).toHaveBeenCalledWith(400);
      expect(CrmInvoice.create).not.toHaveBeenCalled();
      expect(next).not.toHaveBeenCalled();
    }
  );
  test("mounted invoice route preserves a valid date and defaults an omitted date to 14 days", async () => {
    const invalid = await request(app).post("/api/crm/invoices").send({ ...invoicePayload, dueDate: "not-a-date" });
    expect(invalid.status).toBe(422);
    expect(CrmInvoice.create).not.toHaveBeenCalled();
    const fixed = await request(app).post("/api/crm/invoices").send({ ...invoicePayload, amount: "0", dueDate: "2028-02-29" });
    expect(fixed.status).toBe(201);
    expect(fixed.body.data.amount).toBe(0);
    expect(fixed.body.data.dueDate).toBe("2028-02-29T00:00:00.000Z");
    const before = Date.now() + 14 * 86400000;
    const defaulted = await request(app).post("/api/crm/invoices").send(invoicePayload);
    const after = Date.now() + 14 * 86400000;
    expect(defaulted.status).toBe(201);
    const timestamp = Date.parse(defaulted.body.data.dueDate);
    expect(timestamp).toBeGreaterThanOrEqual(before);
    expect(timestamp).toBeLessThanOrEqual(after);
  });
});
