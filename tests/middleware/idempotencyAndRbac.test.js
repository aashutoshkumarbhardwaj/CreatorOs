const express = require("express");
const request = require("supertest");
const IdempotencyKey = require("../../model/idempotencyKey");
const { idempotencyMiddleware } = require("../../middleware/idempotency");
const { requireRole } = require("../../middleware/auth");

describe("middleware/idempotency & RBAC requireRole", () => {
  let store;

  beforeEach(() => {
    store = new Map();
    jest.spyOn(IdempotencyKey, "create").mockImplementation(async (doc) => {
      const id = `${doc.scope}::${doc.key}`;
      if (store.has(id)) {
        const dup = new Error("duplicate key");
        dup.code = 11000;
        throw dup;
      }
      const saved = { _id: id, ...doc };
      store.set(id, saved);
      return saved;
    });
    jest.spyOn(IdempotencyKey, "findOne").mockImplementation(({ scope, key }) => ({
      lean: async () => store.get(`${scope}::${key}`) || null,
    }));
    jest.spyOn(IdempotencyKey, "findOneAndUpdate").mockImplementation(async (filter, update) => {
      const id = filter._id || `${filter.scope}::${filter.key}`;
      const current = store.get(id);
      if (!current || (filter.status && current.status !== filter.status)) {
        return null;
      }
      const next = { ...current, ...(update.$set || {}) };
      store.set(id, next);
      return next;
    });
    jest.spyOn(IdempotencyKey, "updateOne").mockImplementation(async (filter, update) => {
      const id = filter._id || `${filter.scope}::${filter.key}`;
      const current = store.get(id);
      if (current && update.$set) {
        store.set(id, { ...current, ...update.$set });
      }
      return { modifiedCount: current ? 1 : 0 };
    });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("replays identical responses and rejects mismatched payloads for the same Idempotency-Key", async () => {
    const app = express();
    app.use(express.json());
    app.use((req, _res, next) => {
      req.user = { id: "user-1", role: "creator" };
      next();
    });
    let calls = 0;
    app.post("/pay", idempotencyMiddleware({ scopePrefix: "pay" }), (req, res) => {
      calls += 1;
      res.status(201).json({ charged: true, call: calls, amount: req.body.amount });
    });

    const first = await request(app)
      .post("/pay")
      .set("Idempotency-Key", "idem-001")
      .send({ amount: 500 });
    expect(first.status).toBe(201);
    expect(first.body).toEqual({ charged: true, call: 1, amount: 500 });

    const replay = await request(app)
      .post("/pay")
      .set("Idempotency-Key", "idem-001")
      .send({ amount: 500 });
    expect(replay.status).toBe(201);
    expect(replay.headers["idempotent-replayed"]).toBe("true");
    expect(replay.body).toEqual({ charged: true, call: 1, amount: 500 });
    expect(calls).toBe(1);

    const conflict = await request(app)
      .post("/pay")
      .set("Idempotency-Key", "idem-001")
      .send({ amount: 999 });
    expect(conflict.status).toBe(409);

    // Key ordering differences produce the same canonical payload hash
    const reordered = await request(app)
      .post("/pay")
      .set("Idempotency-Key", "idem-002")
      .send({ b: 2, a: 1 });
    expect(reordered.status).toBe(201);
    const reorderedReplay = await request(app)
      .post("/pay")
      .set("Idempotency-Key", "idem-002")
      .send({ a: 1, b: 2 });
    expect(reorderedReplay.status).toBe(201);
    expect(reorderedReplay.headers["idempotent-replayed"]).toBe("true");
  });

  it("atomically reclaims failed idempotency keys for retry", async () => {
    const app = express();
    app.use(express.json());
    app.use((req, _res, next) => {
      req.user = { id: "user-1", role: "creator" };
      next();
    });
    let attempt = 0;
    app.post("/pay", idempotencyMiddleware({ scopePrefix: "pay" }), (_req, res) => {
      attempt += 1;
      if (attempt === 1) return res.status(500).json({ error: "temporary" });
      return res.status(200).json({ recovered: true });
    });

    const first = await request(app).post("/pay").set("Idempotency-Key", "idem-retry").send({ amount: 10 });
    expect(first.status).toBe(500);
    // Allow microtask update from res.json hook to flush
    await new Promise((r) => setImmediate(r));

    const retry = await request(app).post("/pay").set("Idempotency-Key", "idem-retry").send({ amount: 10 });
    expect(retry.status).toBe(200);
    expect(retry.body).toEqual({ recovered: true });
  });

  it("enforces role-based access control via requireRole", async () => {
    const app = express();
    app.get("/unauth", requireRole("admin"), (_req, res) => res.json({ ok: true }));
    app.get(
      "/admin-only",
      (req, _res, next) => {
        req.user = { id: "u1", role: req.headers["x-role"] || "creator" };
        next();
      },
      requireRole("admin"),
      (_req, res) => res.json({ ok: true }),
    );

    expect((await request(app).get("/unauth")).status).toBe(401);
    expect((await request(app).get("/admin-only").set("x-role", "creator")).status).toBe(403);
    expect((await request(app).get("/admin-only").set("x-role", "contributor")).status).toBe(403);
    expect((await request(app).get("/admin-only").set("x-role", "admin")).status).toBe(200);
  });
});
