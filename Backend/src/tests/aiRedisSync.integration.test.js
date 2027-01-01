const crypto = require("crypto");
const { createClient } = require("redis");
const { AIKeyPool } = require("../services/ai/aiKeyPool");
const { STATES } = require("../services/ai/aiCircuitBreaker");

const TEST_PREFIX = `codexa:ai:test:${crypto.randomBytes(4).toString("hex")}:`;
const REDIS_HOST = process.env.REDIS_HOST || "127.0.0.1";
const REDIS_PORT = Number(process.env.REDIS_PORT) || 6379;

async function connectTestRedis() {
  const client = createClient({
    socket: { host: REDIS_HOST, port: REDIS_PORT, reconnectStrategy: false },
  });
  client.on("error", () => {});
  await client.connect();
  return client;
}

describe("AI Redis Distributed Sync Integration", () => {
  let redisA = null;
  let redisB = null;
  let poolA = null;
  let poolB = null;
  let redisAvailable = false;

  beforeAll(async () => {
    try {
      redisA = await connectTestRedis();
      redisB = await connectTestRedis();
      redisAvailable = true;
    } catch {
      redisAvailable = false;
    }
  });

  afterAll(async () => {
    if (poolA) await poolA.detachRedisSync();
    if (poolB) await poolB.detachRedisSync();
    if (redisA?.isOpen) {
      const keys = await redisA.keys(`${TEST_PREFIX}*`);
      if (keys.length > 0) await redisA.del(keys);
      await redisA.quit();
    }
    if (redisB?.isOpen) {
      await redisB.quit();
    }
  });

  it("propagates cooldowns via Lua CAS + Pub/Sub, rejects stale versions, and reconciles missed events", async () => {
    if (!redisAvailable) return;

    const env = {
      JEST_WORKER_ID: "redis-test",
      AI_REDIS_PREFIX: TEST_PREFIX,
      AI_FINGERPRINT_SECRET: "shared-test-secret",
      API_KEY_1_GEMINI: "test-gem-key-1",
      API_KEY_2_GEMINI: "test-gem-key-2",
    };

    poolA = new AIKeyPool();
    poolA.reload(env);
    expect(await poolA.attachRedisSync(redisA)).toBe(true);

    poolB = new AIKeyPool();
    poolB.reload(env);
    expect(await poolB.attachRedisSync(redisB)).toBe(true);

    // Server A trips GEMINI#1 OPEN on gemini-2.5-flash
    const slotA1 = poolA.pools.gemini[0];
    const lease = poolA.acquireAttemptLease(slotA1, "gemini-2.5-flash");
    lease.fail({
      kind: "rate_limit",
      scope: "key_model",
      cooldownMs: 30_000,
    });

    // Wait briefly for Pub/Sub delivery to Server B
    await new Promise((r) => setTimeout(r, 150));

    const candidatesB = poolB.pickCandidates("gemini", "gemini-2.5-flash");
    expect(candidatesB.map((s) => s.id)).toEqual(["GEMINI#2"]);

    // Verify authoritative Redis key has bounded TTL (never leaked forever)
    const keys = await redisA.keys(`${TEST_PREFIX}*`);
    expect(keys.length).toBeGreaterThanOrEqual(1);
    const pttl = await redisA.pTTL(keys[0]);
    expect(pttl).toBeGreaterThan(0);

    // Verify stale version update is rejected on Server B
    const rejected = poolB.applyRemoteCooldown({
      scope: "key_model",
      provider: "gemini",
      fingerprint: slotA1.fingerprint,
      model: "gemini-2.5-flash",
      state: STATES.CLOSED,
      version: 0,
      updatedAt: 1,
    });
    expect(rejected).toBe(false);
    expect(poolB.pickCandidates("gemini", "gemini-2.5-flash").map((s) => s.id)).toEqual(["GEMINI#2"]);

    // Simulate Server C starting AFTER the Pub/Sub event (missed message -> reconcile via SCAN/MGET)
    const redisC = await connectTestRedis();
    const poolC = new AIKeyPool();
    poolC.reload(env);
    await poolC.attachRedisSync(redisC);
    try {
      expect(poolC.pickCandidates("gemini", "gemini-2.5-flash").map((s) => s.id)).toEqual(["GEMINI#2"]);
    } finally {
      await poolC.detachRedisSync();
      await redisC.quit();
    }
  });
});
