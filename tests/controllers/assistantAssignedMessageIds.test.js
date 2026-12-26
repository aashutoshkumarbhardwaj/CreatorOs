// The provider and persistence are replaced with deterministic local fixtures;
// the real authenticated chat route, request validation and controller execute.
jest.mock("../../middleware/auth", () => ({
  protect: (req, res, next) => {
    req.user = { id: "64b7f1f1f1f1f1f1f1f1f1f1" };
    next();
  },
  preventContributorWrites: (req, res, next) => next(),
}));
jest.mock("../../middleware/rateLimiters", () => ({
  aiGenerationLimiter: (req, res, next) => next(),
}));
jest.mock("../../model/assistantChat", () => jest.fn());
jest.mock("../../services/assistantToolRegistry", () => ({}));
jest.mock("../../services/aiGateway", () => ({}));
jest.mock("../../services/agentHarness", () => ({}));
jest.mock("../../services/assistantTaskQueue", () => ({}));
jest.mock("../../services/assistantMemoryService", () => ({}));
jest.mock("../../services/aiAssistantService", () => ({
  generateConversationalResponse: jest.fn().mockResolvedValue({ content: "Synthetic response" }),
}));

const express = require("express");
const request = require("supertest");
const AssistantChat = require("../../model/assistantChat");
const router = require("../../routes/aiAssistantRoutes");

const app = express();
app.use(express.json());
app.use("/services/ai-assistant", router);
app.use((err, req, res, next) => res.status(err.status || 500).json({ message: err.message }));

test("creates unique UUID-backed user and assistant IDs for concurrent messages, preserving the prefix", async () => {
  const docs = [];
  AssistantChat.mockImplementation(data => {
    const doc = { ...data, _id: String(docs.length + 1), save: jest.fn().mockResolvedValue(undefined) };
    docs.push(doc);
    return doc;
  });
  const results = await Promise.all(Array.from({ length: 8 }, (_, i) =>
    request(app).post("/services/ai-assistant/api/chat").send({ prompt: "Synthetic prompt " + i })));
  expect(results.every(result => result.status === 200)).toBe(true);
  const ids = docs.flatMap(doc => doc.messages.map(message => message.messageId));
  expect(ids).toHaveLength(16);
  expect(new Set(ids).size).toBe(ids.length);
  expect(ids.every(id => /^msg_[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/.test(id))).toBe(true);
  for (const doc of docs) {
    expect(doc.messages.map(message => message.role)).toEqual(["user", "assistant"]);
    expect(doc.save).toHaveBeenCalledTimes(1);
  }
  expect(new Set(results.map(result => result.body.data.message.messageId))).toEqual(
    new Set(docs.map(doc => doc.messages[1].messageId)),
  );
});
