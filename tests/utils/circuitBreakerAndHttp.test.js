const {
  CircuitBreaker,
  CircuitOpenError,
  resetAllCircuitBreakers,
} = require("../../utils/circuitBreaker");
const { fetchWithTimeout } = require("../../utils/httpClient");

describe("utils/circuitBreaker & utils/httpClient", () => {
  afterEach(() => {
    resetAllCircuitBreakers();
    jest.restoreAllMocks();
  });

  it("transitions CLOSED -> OPEN -> HALF_OPEN -> CLOSED", async () => {
    let fakeNow = 1000;
    const states = [];
    const breaker = new CircuitBreaker("payments", {
      failureThreshold: 2,
      successThreshold: 2,
      resetTimeoutMs: 5000,
      now: () => fakeNow,
      onStateChange: (ev) => states.push(ev),
    });

    await expect(breaker.execute(async () => { throw new Error("boom"); })).rejects.toThrow("boom");
    expect(breaker.snapshot().state).toBe("CLOSED");

    await expect(breaker.execute(async () => { throw new Error("boom"); })).rejects.toThrow("boom");
    expect(breaker.snapshot().state).toBe("OPEN");

    await expect(breaker.execute(async () => "ok")).rejects.toBeInstanceOf(CircuitOpenError);

    fakeNow += 6000;
    expect(await breaker.execute(async () => "probe-1")).toBe("probe-1");
    expect(breaker.snapshot().state).toBe("HALF_OPEN");

    expect(await breaker.execute(async () => "probe-2")).toBe("probe-2");
    expect(breaker.snapshot().state).toBe("CLOSED");

    expect(states).toEqual([
      { name: "payments", from: "CLOSED", to: "OPEN" },
      { name: "payments", from: "OPEN", to: "HALF_OPEN" },
      { name: "payments", from: "HALF_OPEN", to: "CLOSED" },
    ]);
  });

  it("passes an AbortSignal timeout and opens circuit on repeated 5xx responses", async () => {
    const fetchSpy = jest.spyOn(global, "fetch").mockResolvedValue({ status: 502 });

    await expect(
      fetchWithTimeout("https://upstream.example/data", {
        timeoutMs: 2500,
        breakerName: "upstream-5xx",
        breakerOptions: { failureThreshold: 2, resetTimeoutMs: 10000 },
      }),
    ).rejects.toThrow("Upstream HTTP 502");

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(fetchSpy.mock.calls[0][1].signal).toBeDefined();

    await expect(
      fetchWithTimeout("https://upstream.example/data", {
        timeoutMs: 2500,
        breakerName: "upstream-5xx",
        breakerOptions: { failureThreshold: 2, resetTimeoutMs: 10000 },
      }),
    ).rejects.toThrow("Upstream HTTP 502");

    await expect(
      fetchWithTimeout("https://upstream.example/data", {
        timeoutMs: 2500,
        breakerName: "upstream-5xx",
      }),
    ).rejects.toBeInstanceOf(CircuitOpenError);
  });
});
