const { getConfig } = require("./aiConfig");

const MAX_AUDIT_EVENTS = 200;
const RESERVOIR_SIZE = 256;

// O(1) circular ring buffer for recent audit events (no Array.shift overhead)
const auditRing = new Array(MAX_AUDIT_EVENTS);
let ringHead = 0;
let ringCount = 0;

// Bounded circular latency reservoir for on-demand p50 / p95 / p99 calculation
function createReservoir() {
  return { buf: new Float64Array(RESERVOIR_SIZE), idx: 0, count: 0 };
}

function recordSample(reservoir, value) {
  if (!Number.isFinite(value) || value < 0) return;
  reservoir.buf[reservoir.idx] = value;
  reservoir.idx = (reservoir.idx + 1) % RESERVOIR_SIZE;
  if (reservoir.count < RESERVOIR_SIZE) reservoir.count += 1;
}

function computePercentiles(reservoir) {
  if (reservoir.count === 0) return { p50: 0, p95: 0, p99: 0, count: 0 };
  const sorted = Array.from(reservoir.buf.subarray(0, reservoir.count)).sort((a, b) => a - b);
  const pick = (p) => sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1))];
  return {
    p50: Math.round(pick(50)),
    p95: Math.round(pick(95)),
    p99: Math.round(pick(99)),
    count: reservoir.count,
  };
}

const stats = {
  startedAt: new Date().toISOString(),
  totalRequests: 0,
  totalSuccess: 0,
  totalFailed: 0,
  totalCancelled: 0,
  totalOverloaded: 0,
  totalFailovers: 0,
  failoverSuccesses: 0,
  keyFailovers: 0,
  modelFailovers: 0,
  providerFailovers: 0,
  wastedAttempts: 0,
  failedAttemptLatencyMs: 0,
  totalEstimatedCostUsd: 0,
  byTask: {},
  byProvider: {},
  byModel: {}, // key: `${provider}|${model}` (bounded set)
  byErrorKind: {},
};

const latencies = {
  total: createReservoir(),
  attempt: createReservoir(),
  ttft: createReservoir(),
  streamDuration: createReservoir(),
};

const warnThrottle = new Map(); // bucket -> last emitted epoch ms

function ensureBucket(map, key) {
  if (!map[key]) {
    map[key] = {
      requests: 0,
      success: 0,
      failed: 0,
      cancelled: 0,
      errors: 0,
      failovers: 0,
      totalLatencyMs: 0,
      promptTokens: 0,
      completionTokens: 0,
      totalTokens: 0,
    };
  }
  return map[key];
}

function pushEvent(event) {
  const entry = { ts: new Date().toISOString(), ...event };
  auditRing[ringHead] = entry;
  ringHead = (ringHead + 1) % MAX_AUDIT_EVENTS;
  if (ringCount < MAX_AUDIT_EVENTS) ringCount += 1;
  return entry;
}

function getRecentEvents(limit = 30) {
  const n = Math.min(limit, ringCount);
  const out = new Array(n);
  for (let i = 0; i < n; i += 1) {
    const pos = (ringHead - n + i + MAX_AUDIT_EVENTS) % MAX_AUDIT_EVENTS;
    out[i] = auditRing[pos];
  }
  return out;
}

function estimateCostUsd(provider, model, promptTokens, completionTokens) {
  const pricing = getConfig().pricing[`${provider}:${model}`];
  if (!pricing) return 0;
  const inRate = Number(pricing.inputPer1M) || 0;
  const outRate = Number(pricing.outputPer1M) || 0;
  return (promptTokens / 1_000_000) * inRate + (completionTokens / 1_000_000) * outRate;
}

function emitLine(level, entry, throttleKey = null) {
  const cfg = getConfig();
  if (cfg.isTestEnv) return;

  if (level === "warn" && throttleKey && cfg.logWarnIntervalMs > 0) {
    const now = Date.now();
    const last = warnThrottle.get(throttleKey) || 0;
    if (now - last < cfg.logWarnIntervalMs) return;
    warnThrottle.set(throttleKey, now);
    if (warnThrottle.size > 100) {
      const oldest = warnThrottle.keys().next().value;
      warnThrottle.delete(oldest);
    }
  }

  const payload = JSON.stringify(entry);
  if (level === "error") {
    console.error(`[AI-AUDIT] ${payload}`);
  } else if (level === "warn") {
    console.warn(`[AI-AUDIT] ${payload}`);
  } else if (cfg.debugLogs || entry.failoverUsed) {
    console.log(`[AI-AUDIT] ${payload}`);
  }
}

function logSuccess({
  task,
  provider,
  keySlot,
  model,
  latencyMs,
  totalLatencyMs,
  ttftMs,
  attempts = 1,
  fallbackDepth = 0,
  failoverUsed = false,
  keyFailovers = 0,
  modelFailovers = 0,
  providerFailovers = 0,
  usage,
  stream = false,
  requestId = null,
}) {
  stats.totalRequests += 1;
  stats.totalSuccess += 1;
  if (failoverUsed) {
    stats.totalFailovers += 1;
    stats.failoverSuccesses += 1;
  }
  stats.keyFailovers += keyFailovers;
  stats.modelFailovers += modelFailovers;
  stats.providerFailovers += providerFailovers;

  recordSample(latencies.attempt, latencyMs);
  recordSample(latencies.total, totalLatencyMs ?? latencyMs);
  if (stream && Number.isFinite(ttftMs)) recordSample(latencies.ttft, ttftMs);

  const promptTokens = usage?.prompt_tokens ?? usage?.promptTokenCount ?? 0;
  const completionTokens = usage?.completion_tokens ?? usage?.candidatesTokenCount ?? 0;
  const totalTokens = usage?.total_tokens ?? usage?.totalTokenCount ?? (promptTokens + completionTokens);
  const cost = estimateCostUsd(provider, model, promptTokens, completionTokens);
  stats.totalEstimatedCostUsd += cost;

  const tBucket = ensureBucket(stats.byTask, task || "unknown");
  tBucket.requests += 1;
  tBucket.success += 1;
  if (failoverUsed) tBucket.failovers += 1;
  tBucket.totalLatencyMs += totalLatencyMs ?? latencyMs ?? 0;
  tBucket.promptTokens += promptTokens;
  tBucket.completionTokens += completionTokens;
  tBucket.totalTokens += totalTokens;

  const pBucket = ensureBucket(stats.byProvider, provider || "unknown");
  pBucket.requests += 1;
  pBucket.success += 1;
  if (failoverUsed) pBucket.failovers += 1;
  pBucket.totalLatencyMs += latencyMs ?? 0;
  pBucket.promptTokens += promptTokens;
  pBucket.completionTokens += completionTokens;
  pBucket.totalTokens += totalTokens;

  const mBucket = ensureBucket(stats.byModel, `${provider || "unknown"}|${model || "unknown"}`);
  mBucket.requests += 1;
  mBucket.success += 1;
  mBucket.totalLatencyMs += latencyMs ?? 0;
  mBucket.promptTokens += promptTokens;
  mBucket.completionTokens += completionTokens;
  mBucket.totalTokens += totalTokens;

  const entry = pushEvent({
    event: "ai.request.ok",
    task,
    provider,
    keySlot,
    model,
    latencyMs,
    totalLatencyMs: totalLatencyMs ?? latencyMs,
    attempts,
    fallbackDepth,
    failoverUsed: Boolean(failoverUsed),
    stream,
    ...(requestId ? { requestId } : {}),
    ...(totalTokens > 0 ? { promptTokens, completionTokens, totalTokens } : {}),
  });
  emitLine("info", entry);
}

function logStreamComplete({ streamDurationMs }) {
  recordSample(latencies.streamDuration, streamDurationMs);
}

function logAttemptFailure({
  task,
  provider,
  keySlot,
  model,
  latencyMs = 0,
  attempt,
  errorKind,
  status,
  cooldownMs,
  message,
  action,
  requestId = null,
}) {
  stats.byErrorKind[errorKind] = (stats.byErrorKind[errorKind] || 0) + 1;
  stats.wastedAttempts += 1;
  stats.failedAttemptLatencyMs += latencyMs;

  ensureBucket(stats.byProvider, provider || "unknown").errors += 1;
  ensureBucket(stats.byModel, `${provider || "unknown"}|${model || "unknown"}`).errors += 1;

  const entry = pushEvent({
    event: "ai.attempt.fail",
    task,
    provider,
    keySlot,
    model,
    latencyMs,
    attempt,
    errorKind,
    status,
    cooldownMs,
    action,
    ...(requestId ? { requestId } : {}),
    message,
  });
  emitLine("warn", entry, `${provider}:${model}:${errorKind}`);
}

function logCancelled({ task, totalAttempts = 0, latencyMs = 0, requestId = null }) {
  stats.totalRequests += 1;
  stats.totalCancelled += 1;
  const tBucket = ensureBucket(stats.byTask, task || "unknown");
  tBucket.requests += 1;
  tBucket.cancelled += 1;

  const entry = pushEvent({
    event: "ai.request.cancelled",
    task,
    totalAttempts,
    latencyMs,
    ...(requestId ? { requestId } : {}),
  });
  emitLine("info", entry);
}

function logOverloaded({ task, message, requestId = null }) {
  stats.totalRequests += 1;
  stats.totalOverloaded += 1;
  const tBucket = ensureBucket(stats.byTask, task || "unknown");
  tBucket.requests += 1;
  tBucket.failed += 1;
  stats.byErrorKind.overloaded = (stats.byErrorKind.overloaded || 0) + 1;

  const entry = pushEvent({
    event: "ai.request.overloaded",
    task,
    ...(requestId ? { requestId } : {}),
    message,
  });
  emitLine("warn", entry, `overloaded:${task}`);
}

function logExhausted({
  task,
  totalAttempts,
  latencyMs,
  lastErrorKind,
  lastMessage,
  keyFailovers = 0,
  modelFailovers = 0,
  providerFailovers = 0,
  requestId = null,
}) {
  stats.totalRequests += 1;
  stats.totalFailed += 1;
  stats.keyFailovers += keyFailovers;
  stats.modelFailovers += modelFailovers;
  stats.providerFailovers += providerFailovers;

  const tBucket = ensureBucket(stats.byTask, task || "unknown");
  tBucket.requests += 1;
  tBucket.failed += 1;
  tBucket.errors += 1;

  recordSample(latencies.total, latencyMs);

  const entry = pushEvent({
    event: "ai.request.exhausted",
    task,
    totalAttempts,
    latencyMs,
    lastErrorKind,
    ...(requestId ? { requestId } : {}),
    message: lastMessage,
  });
  emitLine("error", entry);
}

function getAuditStats() {
  return {
    ...stats,
    totalExhausted: stats.totalFailed, // backward-compatible alias
    totalEstimatedCostUsd: +stats.totalEstimatedCostUsd.toFixed(6),
    latency: {
      totalMs: computePercentiles(latencies.total),
      attemptMs: computePercentiles(latencies.attempt),
      ttftMs: computePercentiles(latencies.ttft),
      streamDurationMs: computePercentiles(latencies.streamDuration),
    },
    byTask: { ...stats.byTask },
    byProvider: { ...stats.byProvider },
    byModel: { ...stats.byModel },
    byErrorKind: { ...stats.byErrorKind },
    recentEvents: getRecentEvents(30),
  };
}

/**
 * Exports bounded-label Prometheus exposition text format.
 * Never includes API keys, fingerprints, user IDs, request IDs, or error text as labels.
 */
function getPrometheusMetrics(poolSnapshot = null, admissionSnapshot = null) {
  const lines = [
    "# HELP codexa_ai_requests_total Total AI requests handled by outcome",
    "# TYPE codexa_ai_requests_total counter",
    `codexa_ai_requests_total{outcome="success"} ${stats.totalSuccess}`,
    `codexa_ai_requests_total{outcome="failed"} ${stats.totalFailed}`,
    `codexa_ai_requests_total{outcome="cancelled"} ${stats.totalCancelled}`,
    `codexa_ai_requests_total{outcome="overloaded"} ${stats.totalOverloaded}`,
    "# HELP codexa_ai_failovers_total Total failover hops by scope",
    "# TYPE codexa_ai_failovers_total counter",
    `codexa_ai_failovers_total{scope="key"} ${stats.keyFailovers}`,
    `codexa_ai_failovers_total{scope="model"} ${stats.modelFailovers}`,
    `codexa_ai_failovers_total{scope="provider"} ${stats.providerFailovers}`,
    "# HELP codexa_ai_wasted_attempts_total Failed upstream attempts before success or exhaustion",
    "# TYPE codexa_ai_wasted_attempts_total counter",
    `codexa_ai_wasted_attempts_total ${stats.wastedAttempts}`,
  ];

  lines.push("# HELP codexa_ai_errors_total Upstream errors by classified kind");
  lines.push("# TYPE codexa_ai_errors_total counter");
  for (const [kind, count] of Object.entries(stats.byErrorKind)) {
    lines.push(`codexa_ai_errors_total{error_kind="${kind}"} ${count}`);
  }

  lines.push("# HELP codexa_ai_tokens_total Tokens consumed by provider and type");
  lines.push("# TYPE codexa_ai_tokens_total counter");
  for (const [provider, b] of Object.entries(stats.byProvider)) {
    lines.push(`codexa_ai_tokens_total{provider="${provider}",type="prompt"} ${b.promptTokens}`);
    lines.push(`codexa_ai_tokens_total{provider="${provider}",type="completion"} ${b.completionTokens}`);
  }

  const totalP = computePercentiles(latencies.total);
  const ttftP = computePercentiles(latencies.ttft);
  lines.push("# HELP codexa_ai_latency_ms Request latency percentiles in ms");
  lines.push("# TYPE codexa_ai_latency_ms gauge");
  lines.push(`codexa_ai_latency_ms{quantile="0.5"} ${totalP.p50}`);
  lines.push(`codexa_ai_latency_ms{quantile="0.95"} ${totalP.p95}`);
  lines.push(`codexa_ai_latency_ms{quantile="0.99"} ${totalP.p99}`);
  lines.push("# HELP codexa_ai_ttft_ms Time-to-first-token percentiles in ms");
  lines.push("# TYPE codexa_ai_ttft_ms gauge");
  lines.push(`codexa_ai_ttft_ms{quantile="0.5"} ${ttftP.p50}`);
  lines.push(`codexa_ai_ttft_ms{quantile="0.95"} ${ttftP.p95}`);
  lines.push(`codexa_ai_ttft_ms{quantile="0.99"} ${ttftP.p99}`);

  if (poolSnapshot?.providers) {
    lines.push("# HELP codexa_ai_keys_healthy Healthy API keys currently available per provider");
    lines.push("# TYPE codexa_ai_keys_healthy gauge");
    lines.push("# HELP codexa_ai_keys_open Open circuit breakers per provider");
    lines.push("# TYPE codexa_ai_keys_open gauge");
    for (const [provider, slots] of Object.entries(poolSnapshot.providers)) {
      const healthy = slots.filter((s) => s.breaker?.state === "CLOSED").length;
      const open = slots.filter((s) => s.breaker?.state === "OPEN").length;
      lines.push(`codexa_ai_keys_healthy{provider="${provider}"} ${healthy}`);
      lines.push(`codexa_ai_keys_open{provider="${provider}"} ${open}`);
    }
  }

  if (admissionSnapshot) {
    lines.push("# HELP codexa_ai_inflight_global Current global active AI requests");
    lines.push("# TYPE codexa_ai_inflight_global gauge");
    lines.push(`codexa_ai_inflight_global ${admissionSnapshot.globalActive}`);
    lines.push("# HELP codexa_ai_queue_depth Current admission queue depth");
    lines.push("# TYPE codexa_ai_queue_depth gauge");
    lines.push(`codexa_ai_queue_depth ${admissionSnapshot.queueDepth}`);
  }

  return `${lines.join("\n")}\n`;
}

function resetAuditStats() {
  ringHead = 0;
  ringCount = 0;
  auditRing.fill(undefined);
  warnThrottle.clear();
  stats.startedAt = new Date().toISOString();
  stats.totalRequests = 0;
  stats.totalSuccess = 0;
  stats.totalFailed = 0;
  stats.totalCancelled = 0;
  stats.totalOverloaded = 0;
  stats.totalFailovers = 0;
  stats.failoverSuccesses = 0;
  stats.keyFailovers = 0;
  stats.modelFailovers = 0;
  stats.providerFailovers = 0;
  stats.wastedAttempts = 0;
  stats.failedAttemptLatencyMs = 0;
  stats.totalEstimatedCostUsd = 0;
  stats.byTask = {};
  stats.byProvider = {};
  stats.byModel = {};
  stats.byErrorKind = {};
  for (const r of Object.values(latencies)) {
    r.idx = 0;
    r.count = 0;
  }
}

module.exports = {
  logSuccess,
  logStreamComplete,
  logAttemptFailure,
  logCancelled,
  logOverloaded,
  logExhausted,
  getAuditStats,
  getPrometheusMetrics,
  resetAuditStats,
};
