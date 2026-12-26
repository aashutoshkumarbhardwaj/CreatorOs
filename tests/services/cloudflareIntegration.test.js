const crypto = require("crypto");
const r2 = require("../../utils/cloudflareR2");
const aiGateway = require("../../services/aiGateway");
const {
  verifyAccessJwt,
  clearJwksCache,
} = require("../../middleware/cloudflareAccess");

function makeJwt({ header, payload, privateKey }) {
  const h = Buffer.from(JSON.stringify(header)).toString("base64url");
  const p = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig = crypto.sign("RSA-SHA256", Buffer.from(`${h}.${p}`), privateKey).toString("base64url");
  return `${h}.${p}.${sig}`;
}

describe("Cloudflare integrations (R2, Workers AI, AI Gateway, Access)", () => {
  const originalEnv = process.env;

  beforeEach(() => {
    process.env = { ...originalEnv };
    clearJwksCache();
  });

  afterEach(() => {
    process.env = originalEnv;
    jest.restoreAllMocks();
  });

  describe("Cloudflare R2 SigV4 client", () => {
    const config = {
      accountId: "acc123",
      accessKeyId: "AKTEST",
      secretAccessKey: "SKTESTSECRET",
      bucket: "creatoros-media",
      publicBaseUrl: "https://media.creatoros.example",
      host: "acc123.r2.cloudflarestorage.com",
    };

    it("signs PUT requests and returns the public R2 URL", async () => {
      const fetchSpy = jest.spyOn(global, "fetch").mockResolvedValue({
        ok: true,
        status: 200,
        headers: { get: (name) => (name === "etag" ? '"abc123"' : null) },
      });

      const result = await r2.putObject({
        key: "smart-bio/user1/avatar photo.webp",
        body: Buffer.from("webp-bytes"),
        contentType: "image/webp",
        config,
      });

      expect(result.url).toBe(
        "https://media.creatoros.example/smart-bio/user1/avatar%20photo.webp",
      );
      expect(result.size).toBe(10);
      expect(fetchSpy).toHaveBeenCalledTimes(1);
      const [url, init] = fetchSpy.mock.calls[0];
      expect(url).toBe(
        "https://acc123.r2.cloudflarestorage.com/creatoros-media/smart-bio/user1/avatar%20photo.webp",
      );
      expect(init.headers.Authorization).toMatch(/^AWS4-HMAC-SHA256 Credential=AKTEST\/\d{8}\/auto\/s3\/aws4_request/);
      expect(init.headers["x-amz-content-sha256"]).toHaveLength(64);
    });

    it("generates deterministic presigned GET URLs capped to 7 days", () => {
      const now = new Date("2026-12-25T00:00:00.000Z");
      const url = r2.getPresignedUrl({
        key: "uploads/file.pdf",
        expiresInSeconds: 9999999,
        config,
        now,
      });
      const parsed = new URL(url);
      expect(parsed.origin).toBe("https://acc123.r2.cloudflarestorage.com");
      expect(parsed.searchParams.get("X-Amz-Algorithm")).toBe("AWS4-HMAC-SHA256");
      expect(parsed.searchParams.get("X-Amz-Expires")).toBe("604800");
      expect(parsed.searchParams.get("X-Amz-Signature")).toMatch(/^[a-f0-9]{64}$/);
    });

    it("treats 404 on deleteObject as idempotent success", async () => {
      jest.spyOn(global, "fetch").mockResolvedValue({ ok: false, status: 404 });
      const res = await r2.deleteObject({ key: "missing.webp", config });
      expect(res).toEqual({ deleted: true, key: "missing.webp" });
    });
  });

  describe("Workers AI & Cloudflare AI Gateway", () => {
    it("routes supported providers through Cloudflare AI Gateway when configured", () => {
      const env = {
        CLOUDFLARE_ACCOUNT_ID: "acc999",
        CLOUDFLARE_AI_GATEWAY_ID: "creatoros-gw",
        CLOUDFLARE_AI_GATEWAY_TOKEN: "gw-secret",
      };
      expect(aiGateway.resolveProviderBaseUrl("openai", env)).toBe(
        "https://gateway.ai.cloudflare.com/v1/acc999/creatoros-gw/openai",
      );
      expect(aiGateway.resolveProviderBaseUrl("anthropic", env)).toBe(
        "https://gateway.ai.cloudflare.com/v1/acc999/creatoros-gw/anthropic",
      );
      expect(aiGateway.resolveProviderBaseUrl("gemini", env)).toBe(
        "https://gateway.ai.cloudflare.com/v1/acc999/creatoros-gw/google-ai-studio",
      );
      expect(aiGateway.resolveProviderBaseUrl("cloudflare", env)).toBe(
        "https://gateway.ai.cloudflare.com/v1/acc999/creatoros-gw/workers-ai/v1",
      );
      expect(aiGateway.getGatewayHeaders(env)).toEqual({
        "cf-aig-authorization": "Bearer gw-secret",
      });
    });

    it("calls Cloudflare Workers AI chat completions with AI Gateway headers", async () => {
      process.env.CLOUDFLARE_ACCOUNT_ID = "acc999";
      process.env.CLOUDFLARE_API_TOKEN = "cf-token";
      process.env.CLOUDFLARE_AI_GATEWAY_ID = "creatoros-gw";
      process.env.CLOUDFLARE_AI_GATEWAY_TOKEN = "gw-secret";
      process.env.CREATOROS_AI_PROVIDER = "cloudflare";
      process.env.CREATOROS_AI_MODEL = "@cf/meta/llama-3.3-70b-instruct-fp8-fast";

      const fetchSpy = jest.spyOn(global, "fetch").mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({
          choices: [{ message: { content: '{"ok":true}' } }],
          usage: { total_tokens: 12 },
        }),
      });

      const status = aiGateway.getStatus();
      expect(status.configured).toBe(true);
      expect(status.provider).toBe("cloudflare");
      expect(status.cloudflareGatewayEnabled).toBe(true);

      const res = await aiGateway.completeJson({
        messages: [{ role: "user", content: "Return ok" }],
      });
      expect(res.content).toBe('{"ok":true}');
      expect(res.provider).toBe("cloudflare");
      const [url, init] = fetchSpy.mock.calls[0];
      expect(url).toBe(
        "https://gateway.ai.cloudflare.com/v1/acc999/creatoros-gw/workers-ai/v1/chat/completions",
      );
      expect(init.headers.Authorization).toBe("Bearer cf-token");
      expect(init.headers["cf-aig-authorization"]).toBe("Bearer gw-secret");
    });
  });

  describe("Cloudflare Zero Trust Access JWT verification", () => {
    const config = {
      enabled: true,
      teamDomain: "creatoros.cloudflareaccess.com",
      issuer: "https://creatoros.cloudflareaccess.com",
      certsUrl: "https://creatoros.cloudflareaccess.com/cdn-cgi/access/certs",
      audience: "aud-tag-123",
    };

    const { privateKey, publicKey } = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
    const jwk = { ...publicKey.export({ format: "jwk" }), kid: "key-1", alg: "RS256", use: "sig" };

    it("verifies valid RS256 Access JWT and refreshes JWKS on rotated kid", async () => {
      const nowSec = Math.floor(Date.now() / 1000);
      const token = makeJwt({
        header: { alg: "RS256", kid: "key-1" },
        payload: {
          iss: config.issuer,
          aud: [config.audience],
          sub: "user-sub-1",
          email: "founder@creatoros.example",
          iat: nowSec - 10,
          exp: nowSec + 300,
        },
        privateKey,
      });

      const fetchJwks = jest
        .fn()
        .mockResolvedValueOnce([{ kid: "old-key" }])
        .mockResolvedValueOnce([jwk]);

      const claims = await verifyAccessJwt(token, config, { fetchJwks });
      expect(claims.email).toBe("founder@creatoros.example");
      expect(fetchJwks).toHaveBeenCalledTimes(2);
      expect(fetchJwks).toHaveBeenLastCalledWith(config.certsUrl, { forceRefresh: true });
    });

    it("rejects wrong audience, expired tokens, and tampered signatures", async () => {
      const nowSec = Math.floor(Date.now() / 1000);
      const fetchJwks = jest.fn().mockResolvedValue([jwk]);

      const badAud = makeJwt({
        header: { alg: "RS256", kid: "key-1" },
        payload: { iss: config.issuer, aud: ["wrong"], exp: nowSec + 300 },
        privateKey,
      });
      await expect(verifyAccessJwt(badAud, config, { fetchJwks })).rejects.toThrow(/audience/i);

      const expired = makeJwt({
        header: { alg: "RS256", kid: "key-1" },
        payload: { iss: config.issuer, aud: [config.audience], exp: nowSec - 5 },
        privateKey,
      });
      await expect(verifyAccessJwt(expired, config, { fetchJwks })).rejects.toThrow(/expired/i);

      const valid = makeJwt({
        header: { alg: "RS256", kid: "key-1" },
        payload: { iss: config.issuer, aud: [config.audience], exp: nowSec + 300 },
        privateKey,
      });
      const tampered = valid.slice(0, -4) + "AAAA";
      await expect(verifyAccessJwt(tampered, config, { fetchJwks })).rejects.toThrow(/signature/i);
    });
  });
});
