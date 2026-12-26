const mongoose = require("mongoose");
const CrmBrand = require("../../model/crmBrand");
const CrmDeal = require("../../model/crmDeal");
const Sponsor = require("../../model/sponsor");
const id = () => new mongoose.Types.ObjectId();
describe("CRM optional contact email schema", () => {
  const crmCases = [
    ["brand", CrmBrand, { companyName: "Fixture" }],
    ["deal", CrmDeal, { companyName: "Fixture", dealName: "Fixture deal" }],
    ["sponsor", Sponsor, { companyName: "Fixture" }],
  ];
  it.each(crmCases)("validates optional %s contact email", (_name, Model, fields) => {
    const data = { creatorId: id(), ...fields };
    for (const bad of ["not-an-email", "user@", "user @example.test", "user@example"]) {
      expect(new Model({ ...data, contactEmail: bad }).validateSync().errors.contactEmail).toBeDefined();
    }
    for (const email of [undefined, null, "", " Jane+test@example.test "]) {
      expect(new Model({ ...data, contactEmail: email }).validateSync()).toBeUndefined();
    }
  });

});
