const OpenAI = require("openai");
const { GoogleGenAI } = require("@google/genai");
const {
  PROVIDERS,
  PROVIDER_BASE_URLS,
  getConfig,
  reloadConfig,
  loadProviderKeys,
} = require("./aiConfig");
const { CircuitBreaker, STATES } = require("./aiCircuitBreaker");
const { AIRedisSync } = require("./aiRedisSync");

class AIKeyPool {
  constructor() {
    this.initialized = false;
    this.pools = {
      [PROVIDERS.GEMINI]: [],
      [PROVIDERS.GROQ]: [],
    };
    this.slotByFingerprint = {
      [PROVIDERS.GEMINI]: new Map(),
      [PROVIDERS.GROQ]: new Map(),
    };
    this.cursors = {
      [PROVIDERS.GEMINI]: 0,
      [PROVIDERS.GROQ]: 0,
    };
    this.modelBreakers = new Map(); // `${provider}:${model}` -> CircuitBreaker
    this.providerBreakers = {
      [PROVIDERS.GEMINI]: new CircuitBreaker("provider:gemini"),
      [PROVIDERS.GROQ]: new CircuitBreaker("provider:groq"),
    };
    this.providerActive = {
      [PROVIDERS.GEMINI]: 0,
      [PROVIDERS.GROQ]: 0,
    };
    this.modelActive = new Map(); // `${provider}:${model}` -> count
    this.providerOutageTimestamps = {
      [PROVIDERS.GEMINI]: [],
      [PROVIDERS.GROQ]: [],
    };
    this.redisSync = new AIRedisSync();
    this.syncAttached = false;
  }

  ensureInitialized(env = process.env) {
    if (this.initialized) return;
    this.reload(env);
  }

  getModelBreaker(provider, model) {
    const key = `${provider}:${model}`;
    let breaker = this.modelBreakers.get(key);
    if (!breaker) {
      breaker = new CircuitBreaker(`model:${key}`, getConfig().circuitBreaker.halfOpenProbeLeaseMs);
      this.modelBreakers.set(key, breaker);
    }
    return breaker;
  }

  getKeyModelBreaker(slot, model) {
    let breaker = slot.keyModelBreakers.get(model);
    if (!breaker) {
      breaker = new CircuitBreaker(
        `km:${slot.id}:${model}`,
        getConfig().circuitBreaker.halfOpenProbeLeaseMs,
      );
      slot.keyModelBreakers.set(model, breaker);
    }
    return breaker;
  }

  /**
   * Atomically builds and swaps key pool configuration, preserving cached SDK clients
   * for unchanged credentials so in-flight requests and keep-alive sockets stay intact.
   */
  reload(env = process.env) {
    const cfg = reloadConfig(env);
    const probeLeaseMs = cfg.circuitBreaker.halfOpenProbeLeaseMs;

    const nextPools = { [PROVIDERS.GEMINI]: [], [PROVIDERS.GROQ]: [] };
    const nextByFp = { [PROVIDERS.GEMINI]: new Map(), [PROVIDERS.GROQ]: new Map() };
    const summaryParts = [];
    const warnings = [];

    for (const provider of [PROVIDERS.GEMINI, PROVIDERS.GROQ]) {
      const prevMap = this.slotByFingerprint[provider];
      const { slots, usedLegacyVars, duplicateVars } = loadProviderKeys(
        provider,
        env,
        cfg.fingerprintSecret,
      );

      for (const slot of slots) {
        const existing = prevMap.get(slot.fingerprint);
        // Preserve SDK client instances if same key value stays configured (during normal hot reload)
        const reusedSlot = existing && existing.apiKey === slot.apiKey && !cfg.isTestEnv
          ? {
              ...existing,
              id: slot.id,
              envVar: slot.envVar,
              isLegacy: slot.isLegacy,
              weight: slot.weight,
            }
          : {
              ...slot,
              openaiClient: null,
              geminiNativeClient: null,
              globalBreaker: new CircuitBreaker(`kg:${slot.id}`, probeLeaseMs),
              keyModelBreakers: new Map(),
              inFlight: 0,
              totalSuccess: 0,
              totalErrors: 0,
              avgLatencyMs: 0,
              lastUsedAt: 0,
              lastErrorKind: null,
            };

        nextPools[provider].push(reusedSlot);
        nextByFp[provider].set(reusedSlot.fingerprint, reusedSlot);
      }

      const primaryCount = slots.filter((s) => !s.isLegacy).length;
      const legacyCount = slots.filter((s) => s.isLegacy).length;
      summaryParts.push(`${provider}: ${slots.length} (${primaryCount} primary, ${legacyCount} legacy)`);

      if (usedLegacyVars.length > 0) {
        warnings.push(`${provider} legacy vars active: ${usedLegacyVars.join(", ")}`);
      }
      if (duplicateVars.length > 0) {
        warnings.push(`${provider} duplicate vars skipped: ${duplicateVars.join(", ")}`);
      }
    }

    // In test resets, clear model & provider breakers cleanly
    if (cfg.isTestEnv) {
      this.modelBreakers.clear();
      this.providerBreakers[PROVIDERS.GEMINI] = new CircuitBreaker("provider:gemini", probeLeaseMs);
      this.providerBreakers[PROVIDERS.GROQ] = new CircuitBreaker("provider:groq", probeLeaseMs);
      this.providerActive[PROVIDERS.GEMINI] = 0;
      this.providerActive[PROVIDERS.GROQ] = 0;
      this.modelActive.clear();
      this.providerOutageTimestamps[PROVIDERS.GEMINI] = [];
      this.providerOutageTimestamps[PROVIDERS.GROQ] = [];
    }

    // Atomic swap
    this.pools = nextPools;
    this.slotByFingerprint = nextByFp;
    this.cursors = { [PROVIDERS.GEMINI]: 0, [PROVIDERS.GROQ]: 0 };
    this.initialized = true;

    if (!cfg.isTestEnv) {
      console.log(`[AIRouter] Pool ready | ${summaryParts.join(" | ")}`);
      for (const w of warnings) console.warn(`[AIRouter] Config notice: ${w}`);
    }
  }

  attachRedisSync(redisClient) {
    return this.redisSync
      .attach(redisClient, (msg) => this.applyRemoteCooldown(msg))
      .then((ok) => {
        this.syncAttached = ok;
        return ok;
      });
  }

  async detachRedisSync() {
    await this.redisSync.detach();
    this.syncAttached = false;
  }

  applyRemoteCooldown(record) {
    if (!record || !record.provider) return false;
    const now = Date.now();
    const state = record.state || (record.openUntil > now || record.cooldownUntil > now ? STATES.OPEN : STATES.CLOSED);
    const openUntil = record.openUntil ?? record.cooldownUntil ?? 0;
    const payload = {
      state,
      openUntil,
      errorKind: record.errorKind || null,
      version: Number(record.version) || 1,
      updatedAt: Number(record.updatedAt) || now,
    };

    if (record.scope === "provider") {
      const pb = this.providerBreakers[record.provider];
      return pb ? pb.applyRemote(payload, now) : false;
    }

    if (record.scope === "model" && record.model) {
      return this.getModelBreaker(record.provider, record.model).applyRemote(payload, now);
    }

    const slot = this.slotByFingerprint[record.provider]?.get(record.fingerprint);
    if (!slot) return false;

    if (record.scope === "key_global") {
      return slot.globalBreaker.applyRemote(payload, now);
    }
    if (record.scope === "key_model" && record.model) {
      return this.getKeyModelBreaker(slot, record.model).applyRemote(payload, now);
    }
    return false;
  }

  hasProviderKeys(provider) {
    this.ensureInitialized();
    return (this.pools[provider] || []).length > 0;
  }

  getTotalKeyCount(routes = []) {
    this.ensureInitialized();
    const providers = new Set(routes.map((r) => r.provider));
    let total = 0;
    for (const p of providers) {
      total += (this.pools[p] || []).length;
    }
    return total;
  }

  isModelCooledDown(provider, model, now = Date.now()) {
    const breaker = this.modelBreakers.get(`${provider}:${model}`);
    return breaker ? breaker.getEffectiveState(now) === STATES.OPEN : false;
  }

  getOpenAIClient(slot) {
    if (!slot.openaiClient) {
      // Disable SDK internal retries so router owns deadlines & failover
      slot.openaiClient = new OpenAI({
        apiKey: slot.apiKey,
        baseURL: PROVIDER_BASE_URLS[slot.provider],
        maxRetries: 0,
      });
    }
    return slot.openaiClient;
  }

  getNativeGeminiClient(slot) {
    if (slot.provider !== PROVIDERS.GEMINI) {
      throw new Error("Native Gemini client requested for non-Gemini slot.");
    }
    if (!slot.geminiNativeClient) {
      slot.geminiNativeClient = new GoogleGenAI({ apiKey: slot.apiKey });
    }
    return slot.geminiNativeClient;
  }

  /**
   * Side-effect-free weighted least-connections candidate selector with zero-sort fast path.
   * Respects provider, model, key-global, and key-model circuit breakers and concurrency caps.
   */
  pickCandidates(provider, model, now = Date.now()) {
    this.ensureInitialized();
    const pool = this.pools[provider] || [];
    const { concurrency } = getConfig();
    if (pool.length === 0) return [];

    // Check provider & model capacity and effective breaker state (read-only)
    if (this.providerActive[provider] >= concurrency.perProviderMax) return [];
    const modelKey = `${provider}:${model}`;
    if ((this.modelActive.get(modelKey) || 0) >= concurrency.perModelMax) return [];

    const provBreaker = this.providerBreakers[provider];
    if (provBreaker && provBreaker.getEffectiveState(now) === STATES.OPEN) return [];

    const modBreaker = this.modelBreakers.get(modelKey);
    if (modBreaker && modBreaker.getEffectiveState(now) === STATES.OPEN) return [];

    const start = this.cursors[provider] % pool.length;
    this.cursors[provider] = (start + 1) % pool.length;

    const healthy = [];
    let needsSort = false;
    let prevScore = -1;

    for (let offset = 0; offset < pool.length; offset += 1) {
      const slot = pool[(start + offset) % pool.length];
      if (slot.inFlight >= concurrency.perKeyMax) continue;
      if (slot.globalBreaker.getEffectiveState(now) === STATES.OPEN) continue;

      const kmBreaker = slot.keyModelBreakers.get(model);
      if (kmBreaker && kmBreaker.getEffectiveState(now) === STATES.OPEN) continue;

      // Weighted load score (lower = preferred; weight > 1 absorbs proportionally more traffic)
      const score = slot.inFlight / (slot.weight || 1);
      if (score < prevScore) needsSort = true;
      prevScore = score;
      healthy.push({ slot, score, order: offset });
    }

    if (needsSort && healthy.length > 1) {
      healthy.sort((a, b) => a.score - b.score || a.order - b.order);
    }

    return healthy.map((entry) => entry.slot);
  }

  /**
   * Atomically acquires in-flight capacity AND any HALF_OPEN probe leases for (provider, model, slot).
   * Returns null if another concurrent request claimed the probe or hit concurrency cap.
   * Returned release() is strictly idempotent (safe to call in try/finally AND on abort).
   */
  acquireAttemptLease(slot, model, now = Date.now()) {
    const { concurrency } = getConfig();
    const provider = slot.provider;
    const modelKey = `${provider}:${model}`;

    if (
      slot.inFlight >= concurrency.perKeyMax ||
      this.providerActive[provider] >= concurrency.perProviderMax ||
      (this.modelActive.get(modelKey) || 0) >= concurrency.perModelMax
    ) {
      return null;
    }

    const provBreaker = this.providerBreakers[provider];
    const modBreaker = this.getModelBreaker(provider, model);
    const kgBreaker = slot.globalBreaker;
    const kmBreaker = this.getKeyModelBreaker(slot, model);

    const pCheck = provBreaker.canAttempt(now);
    if (!pCheck.allowed) return null;

    const mCheck = modBreaker.canAttempt(now);
    if (!mCheck.allowed) {
      if (pCheck.isProbe) provBreaker.releaseProbe();
      return null;
    }

    const kgCheck = kgBreaker.canAttempt(now);
    if (!kgCheck.allowed) {
      if (pCheck.isProbe) provBreaker.releaseProbe();
      if (mCheck.isProbe) modBreaker.releaseProbe();
      return null;
    }

    const kmCheck = kmBreaker.canAttempt(now);
    if (!kmCheck.allowed) {
      if (pCheck.isProbe) provBreaker.releaseProbe();
      if (mCheck.isProbe) modBreaker.releaseProbe();
      if (kgCheck.isProbe) kgBreaker.releaseProbe();
      return null;
    }

    slot.inFlight += 1;
    slot.lastUsedAt = now;
    this.providerActive[provider] += 1;
    this.modelActive.set(modelKey, (this.modelActive.get(modelKey) || 0) + 1);

    let settled = false;
    const decrementCounters = () => {
      slot.inFlight = Math.max(0, slot.inFlight - 1);
      this.providerActive[provider] = Math.max(0, this.providerActive[provider] - 1);
      const nextMod = (this.modelActive.get(modelKey) || 1) - 1;
      if (nextMod <= 0) this.modelActive.delete(modelKey);
      else this.modelActive.set(modelKey, nextMod);
    };

    const releaseProbes = () => {
      if (pCheck.isProbe) provBreaker.releaseProbe();
      if (mCheck.isProbe) modBreaker.releaseProbe();
      if (kgCheck.isProbe) kgBreaker.releaseProbe();
      if (kmCheck.isProbe) kmBreaker.releaseProbe();
    };

    return {
      isProbe: pCheck.isProbe || mCheck.isProbe || kgCheck.isProbe || kmCheck.isProbe,
      succeed: (latencyMs) => {
        if (settled) return;
        settled = true;
        decrementCounters();
        slot.totalSuccess += 1;
        slot.lastErrorKind = null;
        if (latencyMs > 0) {
          slot.avgLatencyMs = slot.avgLatencyMs
            ? Math.round(slot.avgLatencyMs * 0.75 + latencyMs * 0.25)
            : Math.round(latencyMs);
        }

        const ts = Date.now();
        const pRes = provBreaker.recordSuccess(ts);
        const mRes = modBreaker.recordSuccess(ts);
        const kgRes = kgBreaker.recordSuccess(ts);
        const kmRes = kmBreaker.recordSuccess(ts);

        if (pRes.stateChanged) {
          this.redisSync.publishState({ scope: "provider", provider, state: STATES.CLOSED, openUntil: 0, version: pRes.version, updatedAt: pRes.updatedAt });
        }
        if (mRes.stateChanged) {
          this.redisSync.publishState({ scope: "model", provider, model, state: STATES.CLOSED, openUntil: 0, version: mRes.version, updatedAt: mRes.updatedAt });
        }
        if (kgRes.stateChanged) {
          this.redisSync.publishState({ scope: "key_global", provider, fingerprint: slot.fingerprint, state: STATES.CLOSED, openUntil: 0, version: kgRes.version, updatedAt: kgRes.updatedAt });
        }
        if (kmRes.stateChanged) {
          this.redisSync.publishState({ scope: "key_model", provider, fingerprint: slot.fingerprint, model, state: STATES.CLOSED, openUntil: 0, version: kmRes.version, updatedAt: kmRes.updatedAt });
        }
      },
      fail: (classification) => {
        if (settled) return;
        settled = true;
        decrementCounters();

        // Caller cancellation / invalid output must never blame the key or breaker
        if (classification.scope === "none" || classification.kind === "cancelled" || classification.kind === "invalid_output") {
          releaseProbes();
          return;
        }

        slot.totalErrors += 1;
        slot.lastErrorKind = classification.kind;
        const ts = Date.now();

        if (classification.scope === "model") {
          if (pCheck.isProbe) provBreaker.releaseProbe();
          if (kgCheck.isProbe) kgBreaker.releaseProbe();
          if (kmCheck.isProbe) kmBreaker.releaseProbe();
          const res = modBreaker.tripOpen(classification.cooldownMs, classification.kind, ts);
          if (res.changed) {
            this.redisSync.publishState({ scope: "model", provider, model, ...res });
          }
        } else if (classification.scope === "key_global") {
          if (pCheck.isProbe) provBreaker.releaseProbe();
          if (mCheck.isProbe) modBreaker.releaseProbe();
          if (kmCheck.isProbe) kmBreaker.releaseProbe();
          const res = kgBreaker.tripOpen(classification.cooldownMs, classification.kind, ts);
          if (res.changed) {
            this.redisSync.publishState({ scope: "key_global", provider, fingerprint: slot.fingerprint, ...res });
          }
        } else if (classification.scope === "key_model") {
          if (mCheck.isProbe) modBreaker.releaseProbe();
          if (kgCheck.isProbe) kgBreaker.releaseProbe();
          const res = kmBreaker.tripOpen(classification.cooldownMs, classification.kind, ts);
          if (res.changed) {
            this.redisSync.publishState({ scope: "key_model", provider, fingerprint: slot.fingerprint, model, ...res });
          }
          if (classification.countsTowardProviderOutage) {
            this.recordProviderOutageSignal(provider, classification.kind, ts);
          } else if (pCheck.isProbe) {
            provBreaker.releaseProbe();
          }
        } else {
          releaseProbes();
        }
      },
      // Safe fallback cleanup for finally blocks if neither succeed() nor fail() ran
      release: () => {
        if (settled) return;
        settled = true;
        decrementCounters();
        releaseProbes();
      },
    };
  }

  recordProviderOutageSignal(provider, errorKind, now = Date.now()) {
    const { circuitBreaker, cooldowns } = getConfig();
    const list = this.providerOutageTimestamps[provider];
    const cutoff = now - circuitBreaker.providerOutageWindowMs;
    list.push(now);
    while (list.length > 0 && list[0] < cutoff) list.shift();

    // Only trip provider-wide breaker when enough distinct outage signals accumulate
    const poolSize = (this.pools[provider] || []).length;
    const threshold = Math.max(circuitBreaker.providerOutageThreshold, poolSize * 2);
    if (poolSize > 1 && list.length >= threshold) {
      list.length = 0;
      const res = this.providerBreakers[provider].tripOpen(
        cooldowns.providerOutage,
        "provider_outage",
        now,
      );
      if (res.changed) {
        this.redisSync.publishState({ scope: "provider", provider, ...res });
      }
    }
  }

  getSnapshot() {
    this.ensureInitialized();
    const now = Date.now();
    const providers = {};
    const providerBreakers = {};

    for (const provider of [PROVIDERS.GEMINI, PROVIDERS.GROQ]) {
      providerBreakers[provider] = this.providerBreakers[provider].snapshot(now);
      providers[provider] = (this.pools[provider] || []).map((slot) => {
        const modelBreakers = {};
        const modelCooldowns = {};
        for (const [m, br] of slot.keyModelBreakers.entries()) {
          const snap = br.snapshot(now);
          if (snap.state !== STATES.CLOSED) {
            modelBreakers[m] = snap;
            if (snap.openRemainingMs > 0) modelCooldowns[m] = snap.openRemainingMs;
          }
        }
        const kgSnap = slot.globalBreaker.snapshot(now);
        return {
          id: slot.id,
          envVar: slot.envVar,
          isLegacy: slot.isLegacy,
          weight: slot.weight || 1,
          healthy: kgSnap.state === STATES.CLOSED,
          breaker: kgSnap,
          globalCooldownRemainingMs: kgSnap.openRemainingMs,
          modelBreakers,
          modelCooldownsRemainingMs: modelCooldowns,
          inFlight: slot.inFlight,
          avgLatencyMs: slot.avgLatencyMs,
          totalSuccess: slot.totalSuccess,
          totalErrors: slot.totalErrors,
          lastErrorKind: slot.lastErrorKind,
        };
      });
    }

    const activeModelCooldowns = {};
    const activeModelBreakers = {};
    for (const [k, br] of this.modelBreakers.entries()) {
      const snap = br.snapshot(now);
      if (snap.state !== STATES.CLOSED) {
        activeModelBreakers[k] = snap;
        if (snap.openRemainingMs > 0) activeModelCooldowns[k] = snap.openRemainingMs;
      }
    }

    return {
      redisSyncEnabled: this.syncAttached,
      redisSync: this.redisSync.snapshot(),
      providerBreakers,
      providerActive: { ...this.providerActive },
      providers,
      activeModelBreakers,
      activeModelCooldowns,
    };
  }
}

const keyPool = new AIKeyPool();

module.exports = {
  keyPool,
  AIKeyPool,
};
