const bcrypt = require("bcryptjs");
const {
  hashPassword,
  verifyPassword,
  needsRehash,
  isArgon2Supported,
  getDummyHash,
} = require("../../utils/passwordHash");

describe("utils/passwordHash (Argon2id + bcrypt compatibility)", () => {
  it("hashes and verifies passwords using Argon2id when supported", async () => {
    const hash = await hashPassword("Sup3rS3cret!");
    if (isArgon2Supported()) {
      expect(hash.startsWith("$argon2id$v=19$")).toBe(true);
      expect(needsRehash(hash)).toBe(false);
    }
    expect(await verifyPassword("Sup3rS3cret!", hash)).toBe(true);
    expect(await verifyPassword("wrong-password", hash)).toBe(false);
  });

  it("produces unique salts for identical passwords", async () => {
    const a = await hashPassword("SamePassword123!");
    const b = await hashPassword("SamePassword123!");
    expect(a).not.toBe(b);
  });

  it("verifies legacy bcrypt hashes and flags them for rehash", async () => {
    const legacyHash = await bcrypt.hash("LegacyPass123!", 4);
    expect(await verifyPassword("LegacyPass123!", legacyHash)).toBe(true);
    expect(await verifyPassword("WrongPass", legacyHash)).toBe(false);
    if (isArgon2Supported()) {
      expect(needsRehash(legacyHash)).toBe(true);
    }
  });

  it("handles empty or invalid inputs safely", async () => {
    expect(await verifyPassword("pw", "")).toBe(false);
    expect(await verifyPassword("pw", "$argon2id$bad")).toBe(false);
    expect(await verifyPassword("pw", getDummyHash())).toBe(false);
  });
});
