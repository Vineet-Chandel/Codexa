const crypto = require("crypto");
const { getConfig } = require("./aiConfig");

const SERVER_ID = crypto.randomBytes(6).toString("hex");

// Atomic Lua compare-and-set: updates only when incoming version is newer,
// or same version with longer openUntil (for OPEN) / newer updatedAt (for CLOSED).
// Sets PX TTL so state never leaks indefinitely in Redis.
const CAS_BREAKER_LUA = `
local key = KEYS[1]
local payload = ARGV[1]
local incomingVersion = tonumber(ARGV[2]) or 0
local incomingOpenUntil = tonumber(ARGV[3]) or 0
local incomingUpdatedAt = tonumber(ARGV[4]) or 0
local incomingState = ARGV[5]
local ttlMs = tonumber(ARGV[6]) or 60000
local channel = ARGV[7]

local existingRaw = redis.call('GET', key)
if existingRaw then
  local ok, existing = pcall(cjson.decode, existingRaw)
  if ok and existing then
    local exVer = tonumber(existing.version) or 0
    local exOpen = tonumber(existing.openUntil) or 0
    local exUpd = tonumber(existing.updatedAt) or 0
    if incomingVersion < exVer then
      return 0
    end
    if incomingVersion == exVer then
      if incomingState == 'OPEN' and incomingOpenUntil <= exOpen then
        return 0
      end
      if incomingState ~= 'OPEN' and incomingUpdatedAt <= exUpd then
        return 0
      end
    end
  end
end

redis.call('SET', key, payload, 'PX', ttlMs)
redis.call('PUBLISH', channel, payload)
return 1
`;

class AIRedisSync {
  constructor() {
    this.serverId = crypto.randomBytes(6).toString("hex");
    this.redisPub = null;
    this.redisSub = null;
    this.attached = false;
    this.onRemoteUpdate = null;
    this.reconcileTimer = null;
    this.lastReconcileAt = 0;
    this.lastSyncError = null;
    this.eventsPublished = 0;
    this.eventsReceived = 0;
    this.eventsApplied = 0;
    this.eventsDroppedStale = 0;
    this.reconcileRuns = 0;
    this.redisHealthy = false;
    this.onReadyHandler = null;
    this.onErrorHandler = null;
  }

  getPrefix() {
    return getConfig().circuitBreaker.redisPrefix;
  }

  getChannel() {
    return `${this.getPrefix()}events`;
  }

  buildRedisKey(record) {
    const prefix = this.getPrefix();
    const { scope, provider, fingerprint = "", model = "" } = record;
    if (scope === "provider") return `${prefix}p:${provider}`;
    if (scope === "model") return `${prefix}m:${provider}:${model}`;
    if (scope === "key_global") return `${prefix}kg:${provider}:${fingerprint}`;
    return `${prefix}km:${provider}:${fingerprint}:${model}`;
  }

  async attach(redisClient, onRemoteUpdate) {
    if (!redisClient || !redisClient.isOpen) return false;
    if (this.attached && this.redisPub === redisClient) return true;

    await this.detach();
    this.redisPub = redisClient;
    this.onRemoteUpdate = onRemoteUpdate;
    this.attached = true;
    this.redisHealthy = true;

    const channel = this.getChannel();
    const sub = redisClient.duplicate();
    this.redisSub = sub;

    this.onErrorHandler = (err) => {
      this.redisHealthy = false;
      this.lastSyncError = err?.message || "Redis subscriber error";
    };
    this.onReadyHandler = () => {
      this.redisHealthy = true;
      this.reconcile().catch(() => {});
    };

    sub.on("error", this.onErrorHandler);
    sub.on("ready", this.onReadyHandler);

    try {
      await sub.connect();
      await sub.subscribe(channel, (raw) => {
        this.eventsReceived += 1;
        try {
          const msg = JSON.parse(raw);
          if (!msg || msg.serverId === this.serverId) return;
          const applied = this.onRemoteUpdate?.(msg);
          if (applied) this.eventsApplied += 1;
          else this.eventsDroppedStale += 1;
        } catch {
          // ignore malformed event payloads
        }
      });

      await this.reconcile();

      const intervalMs = getConfig().circuitBreaker.redisReconcileIntervalMs;
      this.reconcileTimer = setInterval(() => {
        this.reconcile().catch(() => {});
      }, intervalMs);
      if (typeof this.reconcileTimer.unref === "function") this.reconcileTimer.unref();

      return true;
    } catch (err) {
      this.redisHealthy = false;
      this.lastSyncError = err?.message || "Redis sync attach failed";
      await this.detach();
      return false;
    }
  }

  /**
   * Fire-and-forget authoritative state write + Pub/Sub fanout via Lua CAS.
   * Never blocks the caller's hot path.
   */
  publishState(record) {
    if (!this.attached || !this.redisPub?.isOpen) return;

    const now = Date.now();
    const ttlMs =
      record.state === "OPEN"
        ? Math.max(5_000, record.openUntil - now + 10_000)
        : 60_000;

    const safeRecord = {
      scope: record.scope,
      provider: record.provider,
      ...(record.fingerprint ? { fingerprint: record.fingerprint } : {}),
      ...(record.model ? { model: record.model } : {}),
      state: record.state,
      openUntil: record.openUntil || 0,
      errorKind: record.errorKind || null,
      version: record.version || 0,
      updatedAt: record.updatedAt || now,
      serverId: this.serverId,
    };

    const key = this.buildRedisKey(safeRecord);
    const payload = JSON.stringify(safeRecord);
    const channel = this.getChannel();
    this.eventsPublished += 1;

    this.redisPub
      .eval(CAS_BREAKER_LUA, {
        keys: [key],
        arguments: [
          payload,
          String(safeRecord.version),
          String(safeRecord.openUntil),
          String(safeRecord.updatedAt),
          safeRecord.state,
          String(ttlMs),
          channel,
        ],
      })
      .then(() => {
        this.redisHealthy = true;
      })
      .catch((err) => {
        this.redisHealthy = false;
        this.lastSyncError = err?.message || "Redis CAS write failed";
        // Best-effort pub/sub fallback if Lua scripting is restricted by ACL
        this.redisPub?.publish(channel, payload).catch(() => {});
      });
  }

  /**
   * Reconciles local in-memory circuit breakers with authoritative Redis keys
   * using bounded cursor SCAN (never blocks Redis with KEYS *).
   */
  async reconcile() {
    if (!this.attached || !this.redisPub?.isOpen || !this.onRemoteUpdate) return 0;

    const match = `${this.getPrefix()}*`;
    let cursor = "0";
    let appliedCount = 0;
    const maxKeys = 500;
    let scanned = 0;

    try {
      do {
        const res = await this.redisPub.scan(cursor, { MATCH: match, COUNT: 100 });
        cursor = String(res.cursor);
        const keys = res.keys || [];
        if (keys.length === 0) continue;

        const values = await this.redisPub.mGet(keys);
        for (const raw of values) {
          if (!raw) continue;
          try {
            const msg = JSON.parse(raw);
            if (!msg || !msg.scope || !msg.provider) continue;
            if (this.onRemoteUpdate(msg)) appliedCount += 1;
          } catch {
            // ignore malformed records
          }
        }
        scanned += keys.length;
      } while (cursor !== "0" && scanned < maxKeys);

      this.reconcileRuns += 1;
      this.lastReconcileAt = Date.now();
      this.redisHealthy = true;
      return appliedCount;
    } catch (err) {
      this.redisHealthy = false;
      this.lastSyncError = err?.message || "Redis reconcile failed";
      return 0;
    }
  }

  async detach() {
    if (this.reconcileTimer) {
      clearInterval(this.reconcileTimer);
      this.reconcileTimer = null;
    }
    const sub = this.redisSub;
    this.redisSub = null;
    this.attached = false;
    this.redisHealthy = false;
    this.onRemoteUpdate = null;

    if (sub) {
      try {
        if (this.onErrorHandler) sub.off("error", this.onErrorHandler);
        if (this.onReadyHandler) sub.off("ready", this.onReadyHandler);
        if (sub.isOpen) {
          await sub.unsubscribe(this.getChannel()).catch(() => {});
          await sub.quit().catch(() => {});
        }
      } catch {
        // ignore close errors during shutdown
      }
    }
    this.redisPub = null;
    this.onErrorHandler = null;
    this.onReadyHandler = null;
  }

  snapshot() {
    return {
      attached: this.attached,
      healthy: this.redisHealthy,
      prefix: this.getPrefix(),
      lastReconcileAt: this.lastReconcileAt ? new Date(this.lastReconcileAt).toISOString() : null,
      reconcileRuns: this.reconcileRuns,
      eventsPublished: this.eventsPublished,
      eventsReceived: this.eventsReceived,
      eventsApplied: this.eventsApplied,
      eventsDroppedStale: this.eventsDroppedStale,
      lastSyncError: this.lastSyncError,
    };
  }
}

module.exports = {
  AIRedisSync,
  CAS_BREAKER_LUA,
  SERVER_ID,
};
