const express = require("express");
const request = require("supertest");
const mongoose = require("mongoose");
const InboxMessage = require("../../model/inboxMessage");
const User = require("../../model/user");

describe("Inbox ownership and persistence", () => {
  let app;
  let owner;
  let other;
  let ownMessage;
  let foreignMessage;

  beforeEach(async () => {
    owner = await User.create({ name: "Inbox owner", email: "inbox-owner@example.test", password: "test-password" });
    other = await User.create({ name: "Other creator", email: "inbox-other@example.test", password: "test-password" });
    ownMessage = await InboxMessage.create({ userId: owner._id, channel: "Email", sender: "A client", subject: "Project brief", body: "Review the attached brief." });
    foreignMessage = await InboxMessage.create({ userId: other._id, channel: "Instagram", sender: "Another client", subject: "Private message", body: "Only for another creator." });

    app = express();
    app.use(express.json());
    app.use(express.urlencoded({ extended: true }));
    app.use(require("cookie-parser")());
    const csrfToken = "inbox-test-csrf-token";
    app.use((req, res, next) => {
      req.cookies._csrf = req.headers.cookie?.match(/(?:^|; )_csrf=([^;]+)/)?.[1];
      req.headers["x-csrf-token"] = csrfToken;
      next();
    });
    app.use(require("../../middleware/csrf").verifyCsrf);
    app.use((req, res, next) => { req.user = { id: owner._id.toString() }; next(); });
    app.patch("/inbox/:id", require("../../controller/inboxController").updateMessage);
  });

  afterEach(async () => {
    await InboxMessage.deleteMany({ userId: { $in: [owner._id, other._id] } });
    await User.deleteMany({ _id: { $in: [owner._id, other._id] } });
  });

  test("requires ownership when saving message status and persists changes", async () => {
    const csrf = "inbox-test-csrf-token";
    const response = await request(app).patch(`/inbox/${ownMessage._id}`).set("Cookie", `_csrf=${csrf}`).set("X-CSRF-Token", csrf).send({ read: true, archived: true, userId: other._id });
    expect(response.status).toBe(200);
    expect(response.body.message.read).toBe(true);
    expect(response.body.message.archived).toBe(true);
    expect(String(response.body.message.userId)).toBe(String(owner._id));
    const saved = await InboxMessage.findById(ownMessage._id).lean();
    expect(saved.read).toBe(true);
    expect(saved.archived).toBe(true);
  });

  test("does not expose or update a message owned by another creator", async () => {
    const csrf = "inbox-test-csrf-token";
    const response = await request(app).patch(`/inbox/${foreignMessage._id}`).set("Cookie", `_csrf=${csrf}`).set("X-CSRF-Token", csrf).send({ important: true });
    expect(response.status).toBe(404);
    expect((await InboxMessage.findById(foreignMessage._id)).important).toBe(false);
  });

  test("rejects empty and unknown status updates", async () => {
    const csrf = "inbox-test-csrf-token";
    const patch = (id, body) => request(app).patch(`/inbox/${id}`).set("Cookie", `_csrf=${csrf}`).set("X-CSRF-Token", csrf).send(body);
    expect((await patch(ownMessage._id, {})).status).toBe(400);
    expect((await patch(ownMessage._id, { userId: other._id })).status).toBe(400);
    expect((await patch(new mongoose.Types.ObjectId(), { read: true })).status).toBe(404);
  });

  test("requires the session CSRF token for status updates", async () => {
    const response = await request(app).patch(`/inbox/${ownMessage._id}`).send({ read: true });
    expect(response.status).toBe(403);
    expect((await InboxMessage.findById(ownMessage._id)).read).toBe(false);
  });
});
