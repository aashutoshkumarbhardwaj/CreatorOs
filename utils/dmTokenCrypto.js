const crypto = require("crypto");

function getEncryptionKey() {
  const encoded = process.env.DM_TOKEN_ENCRYPTION_KEY;
  if (!encoded) {
    const error = new Error("DM account token encryption is not configured.");
    error.code = "DM_TOKEN_ENCRYPTION_NOT_CONFIGURED";
    throw error;
  }

  const key = Buffer.from(encoded, "base64");
  if (key.length !== 32 || key.toString("base64") !== encoded) {
    const error = new Error("DM_TOKEN_ENCRYPTION_KEY must be a base64 encoded 32-byte key.");
    error.code = "DM_TOKEN_ENCRYPTION_KEY_INVALID";
    throw error;
  }
  return key;
}

function encryptToken(token) {
  if (typeof token !== "string" || token.length < 10) {
    throw new TypeError("A valid provider token is required.");
  }
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", getEncryptionKey(), iv);
  const ciphertext = Buffer.concat([
    cipher.update(token, "utf8"),
    cipher.final(),
  ]);
  return [
    "v1",
    iv.toString("base64url"),
    cipher.getAuthTag().toString("base64url"),
    ciphertext.toString("base64url"),
  ].join(".");
}

function assertEncryptionKey() {
  getEncryptionKey();
  return true;
}

function decryptToken(payload) {
  if (typeof payload !== "string") throw new TypeError("Encrypted token is required.");
  const [version, encodedIv, encodedTag, encodedCiphertext, extra] = payload.split(".");
  if (version !== "v1" || !encodedIv || !encodedTag || !encodedCiphertext || extra) {
    throw new Error("Encrypted token format is invalid.");
  }

  const decipher = crypto.createDecipheriv(
    "aes-256-gcm",
    getEncryptionKey(),
    Buffer.from(encodedIv, "base64url"),
  );
  decipher.setAuthTag(Buffer.from(encodedTag, "base64url"));
  return Buffer.concat([
    decipher.update(Buffer.from(encodedCiphertext, "base64url")),
    decipher.final(),
  ]).toString("utf8");
}

module.exports = { encryptToken, decryptToken, assertEncryptionKey };
