const crypto = require('crypto');
const { encryptToken, decryptToken } = require('../../utils/dmTokenCrypto');

describe('DM provider token encryption', () => {
  const original = process.env.DM_TOKEN_ENCRYPTION_KEY;
  afterEach(() => {
    if (original === undefined) delete process.env.DM_TOKEN_ENCRYPTION_KEY;
    else process.env.DM_TOKEN_ENCRYPTION_KEY = original;
  });

  it('uses authenticated encryption and rejects tampering', () => {
    process.env.DM_TOKEN_ENCRYPTION_KEY = crypto.randomBytes(32).toString('base64');
    const encrypted = encryptToken('provider-access-token-123');
    expect(encrypted).not.toContain('provider-access-token-123');
    expect(decryptToken(encrypted)).toBe('provider-access-token-123');
    const chunks = encrypted.split('.');
    chunks[3] = Buffer.from('changed').toString('base64url');
    expect(() => decryptToken(chunks.join('.'))).toThrow();
  });

  it('fails closed when a valid encryption key is unavailable', () => {
    delete process.env.DM_TOKEN_ENCRYPTION_KEY;
    expect(() => encryptToken('provider-access-token-123')).toThrow(/not configured/i);
  });
});
