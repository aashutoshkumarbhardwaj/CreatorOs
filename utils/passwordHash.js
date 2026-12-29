const crypto = require("crypto");
const bcrypt = require("bcryptjs");

// OWASP-recommended baseline for Argon2id (m=19 MiB, t=2, p=1)
const ARGON2_MEMORY_KIB = 19456;
const ARGON2_PASSES = 2;
const ARGON2_PARALLELISM = 1;
const ARGON2_TAG_LENGTH = 32;
const ARGON2_SALT_LENGTH = 16;
const BCRYPT_ROUNDS = 12;

// Keep a valid bcrypt dummy hash as fallback for timing parity when Argon2 is unavailable.
const BCRYPT_DUMMY_HASH = "$2a$10$abcdefghijklmnopqrstuuABCDEFGHIJKLMNOPQRSTUU";
const ARGON2_DUMMY_HASH =
  "$argon2id$v=19$m=19456,t=2,p=1$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";

function isArgon2Supported() {
  return typeof crypto.argon2 === "function";
}

function getDummyHash() {
  return isArgon2Supported() ? ARGON2_DUMMY_HASH : BCRYPT_DUMMY_HASH;
}

function toBase64NoPad(buf) {
  return Buffer.from(buf).toString("base64").replace(/=+$/, "");
}

function fromBase64NoPad(str) {
  const padded = str + "=".repeat((4 - (str.length % 4)) % 4);
  return Buffer.from(padded, "base64");
}

function argon2idDerive(password, nonce, { memory = ARGON2_MEMORY_KIB, passes = ARGON2_PASSES, parallelism = ARGON2_PARALLELISM, tagLength = ARGON2_TAG_LENGTH } = {}) {
  return new Promise((resolve, reject) => {
    crypto.argon2(
      "argon2id",
      {
        message: Buffer.from(String(password), "utf8"),
        nonce,
        parallelism,
        tagLength,
        memory,
        passes,
      },
      (err, derivedKey) => {
        if (err) return reject(err);
        resolve(derivedKey);
      },
    );
  });
}

function parseArgon2idHash(storedHash) {
  if (typeof storedHash !== "string" || !storedHash.startsWith("$argon2id$")) {
    return null;
  }
  const parts = storedHash.split("$");
  // ["", "argon2id", "v=19", "m=...,t=...,p=...", "<salt>", "<hash>"]
  if (parts.length !== 6) return null;
  const versionMatch = /^v=(\d+)$/.exec(parts[2]);
  if (!versionMatch) return null;
  const params = {};
  for (const pair of parts[3].split(",")) {
    const [k, v] = pair.split("=");
    if (!k || !v) return null;
    params[k] = Number.parseInt(v, 10);
  }
  if (!Number.isFinite(params.m) || !Number.isFinite(params.t) || !Number.isFinite(params.p)) {
    return null;
  }
  const salt = fromBase64NoPad(parts[4]);
  const expected = fromBase64NoPad(parts[5]);
  if (!salt.length || !expected.length) return null;
  return {
    version: Number.parseInt(versionMatch[1], 10),
    memory: params.m,
    passes: params.t,
    parallelism: params.p,
    salt,
    expected,
  };
}

/**
 * Hash a password with Argon2id (Node built-in crypto.argon2), falling back
 * to bcryptjs only on older runtimes without crypto.argon2.
 */
async function hashPassword(password) {
  const raw = String(password);
  if (!isArgon2Supported()) {
    return bcrypt.hash(raw, BCRYPT_ROUNDS);
  }
  const salt = crypto.randomBytes(ARGON2_SALT_LENGTH);
  const derived = await argon2idDerive(raw, salt);
  return `$argon2id$v=19$m=${ARGON2_MEMORY_KIB},t=${ARGON2_PASSES},p=${ARGON2_PARALLELISM}$${toBase64NoPad(salt)}$${toBase64NoPad(derived)}`;
}

/**
 * Verify a password against an Argon2id PHC hash or legacy bcrypt hash.
 */
async function verifyPassword(password, storedHash) {
  if (typeof password !== "string" && typeof password !== "number") return false;
  if (typeof storedHash !== "string" || storedHash.length === 0) return false;

  const raw = String(password);
  if (storedHash.startsWith("$argon2id$")) {
    if (!isArgon2Supported()) return false;
    const parsed = parseArgon2idHash(storedHash);
    if (!parsed) return false;
    const derived = await argon2idDerive(raw, parsed.salt, {
      memory: parsed.memory,
      passes: parsed.passes,
      parallelism: parsed.parallelism,
      tagLength: parsed.expected.length,
    });
    if (derived.length !== parsed.expected.length) return false;
    return crypto.timingSafeEqual(derived, parsed.expected);
  }

  return bcrypt.compare(raw, storedHash);
}

/**
 * Returns true if the stored hash should be transparently upgraded to Argon2id
 * with the current parameters after a successful login.
 */
function needsRehash(storedHash) {
  if (!isArgon2Supported() || typeof storedHash !== "string" || !storedHash) {
    return false;
  }
  const parsed = parseArgon2idHash(storedHash);
  if (!parsed) return true;
  return (
    parsed.memory < ARGON2_MEMORY_KIB ||
    parsed.passes < ARGON2_PASSES ||
    parsed.parallelism !== ARGON2_PARALLELISM
  );
}

module.exports = {
  hashPassword,
  verifyPassword,
  needsRehash,
  isArgon2Supported,
  getDummyHash,
  ARGON2_MEMORY_KIB,
  ARGON2_PASSES,
  ARGON2_PARALLELISM,
  BCRYPT_DUMMY_HASH,
};
