const mongoose = require("mongoose");
const BioProfile = require("../../model/bioProfile");

describe("BioProfile ownership", () => {
  it("retains the owner on a hydrated document", () => {
    const owner = new mongoose.Types.ObjectId();
    const profile = new BioProfile({ userId: owner, handle: "fixture", name: "Fixture" });
    expect(profile.validateSync()).toBeUndefined();
    const persisted = BioProfile.hydrate(profile.toObject());
    persisted.userId = new mongoose.Types.ObjectId();
    expect(persisted.userId.equals(owner)).toBe(true);
  });

  it("allows ordinary profile edits without transferring ownership", async () => {
    const owner = new mongoose.Types.ObjectId();
    const profile = await BioProfile.create({ userId: owner, handle: "owner-fixture", name: "Fixture" });
    try {
      await BioProfile.findByIdAndUpdate(profile._id, {
        $set: { userId: new mongoose.Types.ObjectId(), name: "Updated fixture" },
      }, { runValidators: true });
      const stored = await BioProfile.findById(profile._id).lean();
      expect(stored.userId.equals(owner)).toBe(true);
      expect(stored.name).toBe("Updated fixture");
    } finally {
      await BioProfile.deleteOne({ _id: profile._id });
    }
  });
});
