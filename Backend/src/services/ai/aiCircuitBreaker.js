const STATES = Object.freeze({
  CLOSED: "CLOSED",
  OPEN: "OPEN",
  HALF_OPEN: "HALF_OPEN",
});

/**
 * Explicit circuit breaker supporting CLOSED -> OPEN -> HALF_OPEN -> CLOSED (RECOVERED),
 * single-flight HALF_OPEN probe leasing, bounded lease timeout, and versioned distributed merges.
 */
class CircuitBreaker {
  constructor(scopeId, probeLeaseMs = 30_000) {
    this.scopeId = scopeId;
    this.probeLeaseMs = probeLeaseMs;
    this.state = STATES.CLOSED;
    this.openUntil = 0;
    this.probeLeaseUntil = 0;
    this.probeInFlight = false;
    this.consecutiveFailures = 0;
    this.consecutiveSuccesses = 0;
    this.version = 0;
    this.updatedAt = 0;
    this.lastStateChangeAt = 0;
    this.openCount = 0;
    this.lastErrorKind = null;
  }

  /**
   * Returns { allowed, isProbe } without blocking.
   * When OPEN expires, atomically grants a single HALF_OPEN probe lease so
   * concurrent requests do not stampede the recovering route.
   */
  canAttempt(now = Date.now()) {
    if (this.state === STATES.CLOSED) {
      return { allowed: true, isProbe: false };
    }

    if (this.state === STATES.OPEN) {
      if (now < this.openUntil) {
        return { allowed: false, isProbe: false };
      }
      // Transition OPEN -> HALF_OPEN for exactly one probe request
      this.state = STATES.HALF_OPEN;
      this.lastStateChangeAt = now;
      this.probeInFlight = true;
      this.probeLeaseUntil = now + this.probeLeaseMs;
      return { allowed: true, isProbe: true };
    }

    // HALF_OPEN: allow only one concurrent probe, with lease expiration safety
    if (this.probeInFlight && now < this.probeLeaseUntil) {
      return { allowed: false, isProbe: false };
    }
    this.probeInFlight = true;
    this.probeLeaseUntil = now + this.probeLeaseMs;
    return { allowed: true, isProbe: true };
  }

  /**
   * Read-only health check (never claims a probe lease).
   */
  getEffectiveState(now = Date.now()) {
    if (this.state === STATES.OPEN && now >= this.openUntil) {
      return STATES.HALF_OPEN;
    }
    return this.state;
  }

  getRemainingMs(now = Date.now()) {
    if (this.state === STATES.OPEN) return Math.max(0, this.openUntil - now);
    return 0;
  }

  releaseProbe() {
    this.probeInFlight = false;
    this.probeLeaseUntil = 0;
  }

  /**
   * Records a meaningful success. Returns { recovered, version, updatedAt }.
   */
  recordSuccess(now = Date.now()) {
    const wasUnhealthy = this.state !== STATES.CLOSED;
    this.releaseProbe();
    this.consecutiveFailures = 0;
    this.consecutiveSuccesses += 1;
    this.lastErrorKind = null;

    if (wasUnhealthy) {
      this.state = STATES.CLOSED;
      this.openUntil = 0;
      this.lastStateChangeAt = now;
      this.version += 1;
      this.updatedAt = now;
      return { recovered: true, stateChanged: true, version: this.version, updatedAt: now };
    }
    return { recovered: false, stateChanged: false, version: this.version, updatedAt: this.updatedAt };
  }

  /**
   * Trips breaker OPEN for cooldownMs. Returns state snapshot suitable for Redis replication.
   */
  tripOpen(cooldownMs, errorKind, now = Date.now()) {
    this.releaseProbe();
    this.consecutiveFailures += 1;
    this.consecutiveSuccesses = 0;
    this.lastErrorKind = errorKind;

    if (cooldownMs <= 0) {
      return { changed: false, version: this.version };
    }

    const nextOpenUntil = Math.max(this.openUntil, now + cooldownMs);
    const wasClosed = this.state === STATES.CLOSED;
    this.state = STATES.OPEN;
    this.openUntil = nextOpenUntil;
    this.openCount += wasClosed ? 1 : 0;
    this.lastStateChangeAt = now;
    this.version += 1;
    this.updatedAt = now;

    return {
      changed: true,
      state: this.state,
      openUntil: this.openUntil,
      errorKind: this.lastErrorKind,
      version: this.version,
      updatedAt: this.updatedAt,
    };
  }

  /**
   * Applies a versioned remote state update from Redis.
   * Rejects stale/duplicate/out-of-order updates cleanly.
   */
  applyRemote({ state, openUntil, errorKind, version = 0, updatedAt = 0 }, now = Date.now()) {
    // Reject strictly older versions
    if (version < this.version) return false;
    // On version tie, accept only strictly newer timestamp or longer OPEN window
    if (version === this.version) {
      if (state === STATES.OPEN && openUntil <= this.openUntil) return false;
      if (state !== STATES.OPEN && updatedAt <= this.updatedAt) return false;
    }

    if (state === STATES.OPEN && openUntil > now) {
      this.state = STATES.OPEN;
      this.openUntil = openUntil;
      this.lastErrorKind = errorKind || this.lastErrorKind;
      this.releaseProbe();
      this.lastStateChangeAt = now;
      this.version = version;
      this.updatedAt = updatedAt || now;
      return true;
    }

    if (state === STATES.CLOSED) {
      this.state = STATES.CLOSED;
      this.openUntil = 0;
      this.consecutiveFailures = 0;
      this.lastErrorKind = null;
      this.releaseProbe();
      this.lastStateChangeAt = now;
      this.version = version;
      this.updatedAt = updatedAt || now;
      return true;
    }

    return false;
  }

  snapshot(now = Date.now()) {
    const effective = this.getEffectiveState(now);
    return {
      state: effective,
      openRemainingMs: this.getRemainingMs(now),
      probeInFlight: this.probeInFlight && now < this.probeLeaseUntil,
      consecutiveFailures: this.consecutiveFailures,
      openCount: this.openCount,
      version: this.version,
      lastErrorKind: this.lastErrorKind,
    };
  }
}

module.exports = {
  CircuitBreaker,
  STATES,
};
