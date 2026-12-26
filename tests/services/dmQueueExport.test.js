describe("dmQueueService exports (#981)", () => {
  it("exports dmQueue with an add method", () => {
    const exported = require("../../services/dmQueueService");
    expect(Object.keys(exported)).toEqual(
      expect.arrayContaining(["dmQueue", "dmWorker"])
    );
    expect(exported.dmQueue).toBeDefined();
    expect(typeof exported.dmQueue.add).toBe("function");
    expect(exported).toHaveProperty("dmWorker");
  });

  it("fails closed instead of acknowledging jobs when Redis is unavailable", async () => {
    const originalRedisUri = process.env.REDIS_URI;
    const originalRedisUrl = process.env.REDIS_URL;
    delete process.env.REDIS_URI;
    delete process.env.REDIS_URL;
    jest.resetModules();

    try {
      const { dmQueue, queueConfigured } = require("../../services/dmQueueService");
      expect(queueConfigured).toBe(false);
      await expect(dmQueue.add("process-dm", { senderId: "sender" }))
        .rejects.toMatchObject({ code: "DM_QUEUE_UNAVAILABLE" });
    } finally {
      if (originalRedisUri === undefined) delete process.env.REDIS_URI;
      else process.env.REDIS_URI = originalRedisUri;
      if (originalRedisUrl === undefined) delete process.env.REDIS_URL;
      else process.env.REDIS_URL = originalRedisUrl;
      jest.resetModules();
    }
  });
});
