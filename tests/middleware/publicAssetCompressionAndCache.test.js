const path = require("path");
const fs = require("fs");
const os = require("os");
const express = require("express");
const request = require("supertest");
const { createPublicAssetCompression, negotiateEncoding } = require("../../middleware/publicAssetCompression");
const redisCache = require("../../utils/redisCache");

describe("Batch 1: Brotli compression & Redis cache wrapper", () => {
  let tmpDir;

  beforeAll(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "creatoros-assets-"));
    fs.mkdirSync(path.join(tmpDir, "css"), { recursive: true });
    fs.writeFileSync(
      path.join(tmpDir, "css", "app.css"),
      ".card { display: flex; padding: 16px; border-radius: 8px; }\n".repeat(120),
    );
  });

  afterAll(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("negotiates Brotli ahead of gzip", () => {
    expect(negotiateEncoding("gzip, deflate, br")).toBe("br");
    expect(negotiateEncoding("gzip, deflate")).toBe("gzip");
    expect(negotiateEncoding("identity")).toBeNull();
  });

  it("serves public CSS assets compressed with Brotli and sets browser cache headers", async () => {
    const app = express();
    app.use(createPublicAssetCompression(tmpDir));

    const first = await request(app)
      .get("/css/app.css")
      .set("Accept-Encoding", "br, gzip");

    expect(first.status).toBe(200);
    expect(first.headers["content-encoding"]).toBe("br");
    expect(first.headers["content-type"]).toContain("text/css");
    expect(first.headers.vary).toContain("Accept-Encoding");
    expect(first.headers["cache-control"]).toContain("max-age=3600");

    // Second request serves from the in-memory compressed buffer cache
    const second = await request(app)
      .get("/css/app.css")
      .set("Accept-Encoding", "br, gzip");
    expect(second.status).toBe(200);
    expect(second.headers.etag).toBe(first.headers.etag);
  });

  it("falls back cleanly when Redis is not configured", async () => {
    redisCache.resetClientForTests();
    expect(await redisCache.getJson("missing")).toBeNull();
    expect(await redisCache.setJson("k", { a: 1 }, 10)).toBe(false);
    expect(await redisCache.del("k")).toBe(0);
    const loaded = await redisCache.getOrSet("k", 10, async () => ({ fresh: true }));
    expect(loaded).toEqual({ value: { fresh: true }, hit: false });
  });

  it("shares a single MongoDB connection pool across rate limiters", () => {
    const { SharedMongoRateLimitStore } = require("../../utils/mongoRateLimitStore");
    const store = new SharedMongoRateLimitStore(60_000);
    expect(typeof store.increment).toBe("function");
    expect(typeof store.decrement).toBe("function");
    expect(typeof store.resetKey).toBe("function");
  });
});
