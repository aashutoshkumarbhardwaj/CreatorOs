/**
 * Lightweight state-machine Circuit Breaker (CLOSED -> OPEN -> HALF_OPEN -> CLOSED)
 * so one failing external dependency cannot cascade into request pileups.
 */
class CircuitOpenError extends Error {
  constructor(name, nextAttemptAt) {
    super(`Circuit breaker "${name}" is open`);
    this.name = "CircuitOpenError";
    this.code = "CIRCUIT_OPEN";
    this.status = 503;
    this.breakerName = name;
    this.nextAttemptAt = nextAttemptAt;
  }
}

class CircuitBreaker {
  constructor(name, options = {}) {
    this.name = name || "default";
    this.failureThreshold = options.failureThreshold ?? 5;
    this.successThreshold = options.successThreshold ?? 2;
    this.resetTimeoutMs = options.resetTimeoutMs ?? 30_000;
    this.now = options.now ?? (() => Date.now());
    this.onStateChange = typeof options.onStateChange === "function" ? options.onStateChange : null;

    this.state = "CLOSED";
    this.failures = 0;
    this.successes = 0;
    this.nextAttemptAt = 0;
    this.halfOpenInFlight = false;
  }

  _transition(nextState) {
    if (this.state === nextState) return;
    const previousState = this.state;
    this.state = nextState;
    if (this.onStateChange) {
      this.onStateChange({ name: this.name, from: previousState, to: nextState });
    }
  }

  canExecute() {
    if (this.state === "CLOSED") return true;
    if (this.state === "OPEN") {
      if (this.now() >= this.nextAttemptAt) {
        this._transition("HALF_OPEN");
        this.successes = 0;
        this.halfOpenInFlight = false;
        return true;
      }
      return false;
    }
    // HALF_OPEN: allow one probe at a time
    return !this.halfOpenInFlight;
  }

  recordSuccess() {
    if (this.state === "HALF_OPEN") {
      this.halfOpenInFlight = false;
      this.successes += 1;
      if (this.successes >= this.successThreshold) {
        this.failures = 0;
        this.successes = 0;
        this._transition("CLOSED");
      }
      return;
    }
    this.failures = 0;
  }

  recordFailure() {
    if (this.state === "HALF_OPEN") {
      this.halfOpenInFlight = false;
      this.nextAttemptAt = this.now() + this.resetTimeoutMs;
      this.successes = 0;
      this._transition("OPEN");
      return;
    }
    this.failures += 1;
    if (this.failures >= this.failureThreshold) {
      this.nextAttemptAt = this.now() + this.resetTimeoutMs;
      this._transition("OPEN");
    }
  }

  async execute(fn) {
    if (!this.canExecute()) {
      throw new CircuitOpenError(this.name, this.nextAttemptAt);
    }
    const isProbe = this.state === "HALF_OPEN";
    if (isProbe) {
      this.halfOpenInFlight = true;
    }
    try {
      const result = await fn();
      this.recordSuccess();
      return result;
    } catch (err) {
      this.recordFailure();
      throw err;
    }
  }

  snapshot() {
    return {
      name: this.name,
      state: this.state,
      failures: this.failures,
      successes: this.successes,
      nextAttemptAt: this.state === "OPEN" ? this.nextAttemptAt : null,
    };
  }

  reset() {
    this.state = "CLOSED";
    this.failures = 0;
    this.successes = 0;
    this.nextAttemptAt = 0;
    this.halfOpenInFlight = false;
  }
}

const registry = new Map();

function getCircuitBreaker(name, options) {
  if (!registry.has(name)) {
    registry.set(name, new CircuitBreaker(name, options));
  }
  return registry.get(name);
}

function getAllCircuitBreakerSnapshots() {
  return Array.from(registry.values(), (breaker) => breaker.snapshot());
}

function resetAllCircuitBreakers() {
  for (const breaker of registry.values()) {
    breaker.reset();
  }
  registry.clear();
}

module.exports = {
  CircuitBreaker,
  CircuitOpenError,
  getCircuitBreaker,
  getAllCircuitBreakerSnapshots,
  resetAllCircuitBreakers,
};
