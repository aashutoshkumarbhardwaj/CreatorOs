const mongoose = require("mongoose");
const CrmInvoice = require("../../model/crmInvoice");
const id = () => new mongoose.Types.ObjectId();

describe("CRM invoice number schema", () => {
  it("declares a partial per-creator invoice-number uniqueness index", () => {
    expect(CrmInvoice.schema.indexes()).toEqual(expect.arrayContaining([
      [{ creatorId: 1, invoiceNumber: 1 }, expect.objectContaining({
        unique: true, partialFilterExpression: { invoiceNumber: { $type: "string", $gt: "" } },
      })],
    ]));
  });
});

const describePersistence = process.env.USE_MOCK_DB === "true" ? describe.skip : describe;
describePersistence("CRM invoice number persistence", () => {
  it("rejects duplicate numbered invoices per creator and allows unnumbered invoices", async () => {
    await CrmInvoice.init();
    const creatorId = id();
    const data = { creatorId, invoiceName: "Fixture", companyName: "Fixture", amount: 100 };
    await CrmInvoice.create({ ...data, invoiceNumber: "INV-FIXTURE-001" });
    await expect(CrmInvoice.create({ ...data, invoiceNumber: "INV-FIXTURE-001" })).rejects.toMatchObject({ code: 11000 });
    await expect(CrmInvoice.create({ ...data, creatorId: id(), invoiceNumber: "INV-FIXTURE-001" })).resolves.toBeDefined();
    for (const number of [undefined, null, "", undefined, null, " "]) {
      await expect(CrmInvoice.create({ ...data, invoiceNumber: number })).resolves.toBeDefined();
    }
  });
});
