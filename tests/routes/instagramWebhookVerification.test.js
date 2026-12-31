const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const express = require("express");
const request = require("supertest");

jest.mock("../../services/dmQueueService", () => ({
  dmQueue: {
    add: jest.fn().mockResolvedValue({ id: "job-1" }),
  },
}));

const {
  verifyWebhook,
  verifyWebhookSignature,
  handleWebhook,
} = require("../../controller/instagramWebhookController");

function buildWebhookApp() {
  const app = express();
  app.use(
    express.json({
      limit: "256kb",
      verify: (req, res, buf) => {
        req.rawBody = buf;
      },
    }),
  );
  const paths = ["/api/instagram/webhook", "/api/webhooks/instagram"];
  app.get(paths, verifyWebhook);
  app.post(paths, verifyWebhookSignature, handleWebhook);
  return app;
}

describe("Meta / Instagram Webhook Verification & Signature Handling", () => {
  const originalToken = process.env.INSTAGRAM_WEBHOOK_VERIFY_TOKEN;
  const originalSecret = process.env.INSTAGRAM_APP_SECRET;

  beforeEach(() => {
    process.env.INSTAGRAM_WEBHOOK_VERIFY_TOKEN = "test_verify_token_123";
    process.env.INSTAGRAM_APP_SECRET = "test_app_secret_456";
  });

  afterAll(() => {
    if (originalToken === undefined) delete process.env.INSTAGRAM_WEBHOOK_VERIFY_TOKEN;
    else process.env.INSTAGRAM_WEBHOOK_VERIFY_TOKEN = originalToken;
    if (originalSecret === undefined) delete process.env.INSTAGRAM_APP_SECRET;
    else process.env.INSTAGRAM_APP_SECRET = originalSecret;
  });

  test.each(["/api/instagram/webhook", "/api/webhooks/instagram"])(
    "GET %s returns exact hub.challenge as text/plain with HTTP 200",
    async (endpoint) => {
      const app = buildWebhookApp();
      const res = await request(app)
        .get(endpoint)
        .query({
          "hub.mode": "subscribe",
          "hub.verify_token": "test_verify_token_123",
          "hub.challenge": "9876543210",
        });

      expect(res.status).toBe(200);
      expect(res.headers["content-type"]).toMatch(/^text\/plain/);
      expect(res.text).toBe("9876543210");
    },
  );

  test("GET trims accidental whitespace in INSTAGRAM_WEBHOOK_VERIFY_TOKEN", async () => {
    process.env.INSTAGRAM_WEBHOOK_VERIFY_TOKEN = "  test_verify_token_123 \n";
    const app = buildWebhookApp();
    const res = await request(app)
      .get("/api/instagram/webhook")
      .query({
        "hub.mode": "subscribe",
        "hub.verify_token": "test_verify_token_123",
        "hub.challenge": "challenge-ok",
      });

    expect(res.status).toBe(200);
    expect(res.text).toBe("challenge-ok");
  });

  test("GET returns 403 for invalid verify token", async () => {
    const app = buildWebhookApp();
    const res = await request(app)
      .get("/api/instagram/webhook")
      .query({
        "hub.mode": "subscribe",
        "hub.verify_token": "wrong_token",
        "hub.challenge": "12345",
      });

    expect(res.status).toBe(403);
  });

  test("GET returns 400 when hub parameters are missing", async () => {
    const app = buildWebhookApp();
    const res = await request(app).get("/api/instagram/webhook");
    expect(res.status).toBe(400);
  });

  test("GET returns 500 when INSTAGRAM_WEBHOOK_VERIFY_TOKEN is not configured", async () => {
    delete process.env.INSTAGRAM_WEBHOOK_VERIFY_TOKEN;
    const app = buildWebhookApp();
    const res = await request(app)
      .get("/api/instagram/webhook")
      .query({
        "hub.mode": "subscribe",
        "hub.verify_token": "anything",
        "hub.challenge": "12345",
      });

    expect(res.status).toBe(500);
  });

  test("POST rejects missing or invalid X-Hub-Signature-256 with 403", async () => {
    const app = buildWebhookApp();
    const res = await request(app)
      .post("/api/instagram/webhook")
      .send({ object: "instagram", entry: [] });

    expect(res.status).toBe(403);
  });

  test.each(["/api/instagram/webhook", "/api/webhooks/instagram"])(
    "POST %s accepts valid HMAC-SHA256 signature and returns 200 EVENT_RECEIVED",
    async (endpoint) => {
      const app = buildWebhookApp();
      const payload = JSON.stringify({ object: "instagram", entry: [] });
      const sig =
        "sha256=" +
        crypto
          .createHmac("sha256", "test_app_secret_456")
          .update(payload)
          .digest("hex");

      const res = await request(app)
        .post(endpoint)
        .set("Content-Type", "application/json")
        .set("X-Hub-Signature-256", sig)
        .send(payload);

      expect(res.status).toBe(200);
      expect(res.text).toBe("EVENT_RECEIVED");
    },
  );

  test("index.js mounts webhook routes before mongoSanitize and bypasses connectDB on GET", () => {
    const indexSrc = fs.readFileSync(path.join(__dirname, "../../index.js"), "utf8");
    const webhookMountPos = indexSrc.indexOf('app.get(["/api/instagram/webhook", "/api/webhooks/instagram"], verifyWebhook)');
    const sanitizePos = indexSrc.indexOf("mongoSanitize.sanitize(");

    expect(webhookMountPos).toBeGreaterThan(-1);
    expect(sanitizePos).toBeGreaterThan(-1);
    expect(webhookMountPos).toBeLessThan(sanitizePos);
    expect(indexSrc).toContain('req.path === "/api/instagram/webhook"');
    expect(indexSrc).toContain('req.path === "/api/webhooks/instagram"');
  });
});
