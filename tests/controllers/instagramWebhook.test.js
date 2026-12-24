function createResponse() {
  return {
    status: jest.fn().mockReturnThis(),
    send: jest.fn(),
    sendStatus: jest.fn(),
  };
}

function messagingPayload({ text = "hello", mid = "mid-1", senderId = "sender-1", timestamp = 1700000000 } = {}) {
  return {
    object: "instagram",
    entry: [
      {
        messaging: [
          {
            sender: { id: senderId },
            timestamp,
            message: { text, mid },
          },
        ],
      },
    ],
  };
}

describe("instagram webhook dedup enqueue (#984)", () => {
  const originalEnv = { ...process.env };

  afterEach(() => {
    process.env = { ...originalEnv };
    jest.resetModules();
    jest.clearAllMocks();
  });

  function loadController(dmQueueMock) {
    jest.resetModules();
    jest.doMock("../../services/dmQueueService", () => ({
      dmQueue: dmQueueMock,
    }));
    return require("../../controller/instagramWebhookController");
  }

  it("acknowledges only after durable enqueue and uses the stable event ID as job ID", async () => {
    const add = jest.fn().mockResolvedValue({ id: "job-1" });
    const { handleWebhook } = loadController({ add });

    const res = createResponse();
    await handleWebhook(
      { body: messagingPayload(), headers: { "x-event-id": "evt-success" } },
      res,
      jest.fn()
    );

    expect(add).toHaveBeenCalledTimes(1);
    expect(add.mock.calls[0][2].jobId).toMatch(/^[a-f0-9]{64}$/);
    expect(add.mock.calls[0][2].jobId).toBe(add.mock.calls[0][1].eventId);
    expect(add.mock.calls[0][1].timestamp).toBe(1700000000);
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.send).toHaveBeenCalledWith("EVENT_RECEIVED");
  });

  it("returns 503 when enqueue fails so Meta can retry", async () => {
    const add = jest.fn().mockRejectedValue(new Error("redis down"));
    const { handleWebhook } = loadController({ add });

    const res = createResponse();
    await handleWebhook(
      { body: messagingPayload(), headers: { "x-event-id": "evt-fail" } },
      res,
      jest.fn()
    );

    expect(add).toHaveBeenCalledTimes(1);
    expect(res.status).toHaveBeenCalledWith(503);
    expect(res.send).toHaveBeenCalledWith("SERVICE_UNAVAILABLE");
  });

  it("returns 503 when dmQueue is undefined", async () => {
    const { handleWebhook } = loadController(undefined);

    const res = createResponse();
    await handleWebhook(
      { body: messagingPayload(), headers: { "x-event-id": "evt-missing-queue" } },
      res,
      jest.fn()
    );

    expect(res.status).toHaveBeenCalledWith(503);
    expect(res.send).toHaveBeenCalledWith("SERVICE_UNAVAILABLE");
  });

  it("re-enqueues a replay with the same stable ID instead of trusting process-local memory", async () => {
    const add = jest.fn().mockResolvedValue({ id: "job-1" });
    const { handleWebhook } = loadController({ add });

    for (let attempt = 0; attempt < 2; attempt += 1) {
      const res = createResponse();
      await handleWebhook({ body: messagingPayload() }, res, jest.fn());
      expect(res.status).toHaveBeenCalledWith(200);
    }

    expect(add).toHaveBeenCalledTimes(2);
    expect(add.mock.calls[0][2].jobId).toBe(add.mock.calls[1][2].jobId);
  });
});
