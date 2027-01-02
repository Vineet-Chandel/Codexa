const crypto = require("crypto");

const PROVIDERS = Object.freeze({
  GEMINI: "gemini",
  GROQ: "groq",
});

const PROVIDER_BASE_URLS = Object.freeze({
  [PROVIDERS.GEMINI]: "https://generativelanguage.googleapis.com/v1beta/openai/",
  [PROVIDERS.GROQ]: "https://api.groq.com/openai/v1",
});

const PRIMARY_ENV_VARS = Object.freeze({
  [PROVIDERS.GEMINI]: [
    "API_KEY_1_GEMINI",
    "API_KEY_2_GEMINI",
    "API_KEY_3_GEMINI",
    "API_KEY_4_GEMINI",
    "API_KEY_5_GEMINI",
  ],
  [PROVIDERS.GROQ]: [
    "API_KEY_1_GROQ",
    "API_KEY_2_GROQ",
    "API_KEY_3_GROQ",
    "API_KEY_4_GROQ",
    "API_KEY_5_GROQ",
  ],
});

const LEGACY_ENV_VARS = Object.freeze({
  [PROVIDERS.GEMINI]: [
    "GEMINI_CHAT_API_KEY",
    "GEMINI_VERIFICATION_CONTRACT_API_KEY",
    "GEMINI_VERIFICATION_ENGINE_API_KEY",
    "GEMINI_API_KEY",
    "GEMINI_RESUME_API_KEY2",
  ],
  [PROVIDERS.GROQ]: [
    "GROQ_API_KEY",
    "GROQ_DESCRIPTION_API_KEY",
    "GROQ_CONTRACT_API_KEY",
    "GROQ_CHAT_API_KEY",
  ],
});

// Verified against Google AI (ai.google.dev) and Groq Console (console.groq.com) docs.
// Overridable via AI_MODEL_CAPABILITIES_JSON env var.
const DEFAULT_MODEL_CAPABILITIES = Object.freeze({
  "gemini:gemini-3.5-flash-lite": Object.freeze({
    contextWindow: 1_048_576,
    maxOutputTokens: 65_536,
    streaming: true,
    jsonObject: true,
    responseSchema: true,
    tools: true,
    systemInstruction: true,
  }),
  "gemini:gemini-flash-lite-latest": Object.freeze({
    contextWindow: 1_048_576,
    maxOutputTokens: 65_536,
    streaming: true,
    jsonObject: true,
    responseSchema: true,
    tools: true,
    systemInstruction: true,
  }),
  "gemini:gemini-3.5-flash": Object.freeze({
    contextWindow: 1_048_576,
    maxOutputTokens: 65_536,
    streaming: true,
    jsonObject: true,
    responseSchema: true,
    tools: true,
    systemInstruction: true,
  }),
  "gemini:gemini-3.1-pro-preview": Object.freeze({
    contextWindow: 1_048_576,
    maxOutputTokens: 65_536,
    streaming: true,
    jsonObject: true,
    responseSchema: true,
    tools: true,
    systemInstruction: true,
  }),
  "gemini:gemini-2.5-flash": Object.freeze({
    contextWindow: 1_048_576,
    maxOutputTokens: 65_536,
    streaming: true,
    jsonObject: true,
    responseSchema: true,
    tools: true,
    systemInstruction: true,
  }),
  "gemini:gemini-2.5-flash-lite": Object.freeze({
    contextWindow: 1_048_576,
    maxOutputTokens: 65_536,
    streaming: true,
    jsonObject: true,
    responseSchema: true,
    tools: true,
    systemInstruction: true,
  }),
  "gemini:gemini-2.0-flash": Object.freeze({
    contextWindow: 1_048_576,
    maxOutputTokens: 8_192,
    streaming: true,
    jsonObject: true,
    responseSchema: true,
    tools: true,
    systemInstruction: true,
  }),
  "groq:qwen/qwen3.8-27b": Object.freeze({
    contextWindow: 131_072,
    maxOutputTokens: 32_768,
    streaming: true,
    jsonObject: true,
    responseSchema: false,
    tools: true,
    systemInstruction: true,
  }),
  "groq:openai/gpt-oss-120b": Object.freeze({
    contextWindow: 131_072,
    maxOutputTokens: 65_536,
    streaming: true,
    jsonObject: true,
    responseSchema: false,
    tools: true,
    systemInstruction: true,
  }),
  "groq:llama-3.3-70b-versatile": Object.freeze({
    contextWindow: 131_072,
    maxOutputTokens: 32_768,
    streaming: true,
    jsonObject: true,
    responseSchema: false,
    tools: true,
    systemInstruction: true,
  }),
  "groq:llama-3.1-8b-instant": Object.freeze({
    contextWindow: 131_072,
    maxOutputTokens: 131_072,
    streaming: true,
    jsonObject: true,
    responseSchema: false,
    tools: true,
    systemInstruction: true,
  }),
  "groq:openai/gpt-oss-20b": Object.freeze({
    contextWindow: 131_072,
    maxOutputTokens: 65_536,
    streaming: true,
    jsonObject: true,
    responseSchema: false,
    tools: true,
    systemInstruction: true,
  }),
});

const INTERACTIVE_TASKS = Object.freeze(new Set(["chat", "chat_fast", "description", "notes"]));
const BACKGROUND_TASKS = Object.freeze(
  new Set(["contract", "verification", "claimant", "skeptic", "judge", "diagnostician", "triage"]),
);

const ALL_TASKS = Object.freeze([
  "chat",
  "chat_fast",
  "description",
  "notes",
  "contract",
  "verification",
  "claimant",
  "skeptic",
  "judge",
  "diagnostician",
  "triage",
  "default",
]);

function parsePositiveInt(raw, fallback, min = 1, max = Number.MAX_SAFE_INTEGER) {
  const n = Number(raw);
  if (!Number.isFinite(n) || n < min) return fallback;
  return Math.min(max, Math.floor(n));
}

function parseOptionalJson(raw, fallback) {
  if (!raw || typeof raw !== "string") return fallback;
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : fallback;
  } catch {
    return fallback;
  }
}

function buildSettings(env = process.env) {
  const cooldowns = Object.freeze({
    rateLimitBase: parsePositiveInt(env.AI_COOLDOWN_RATE_LIMIT_BASE_MS, 30_000, 1_000, 600_000),
    rateLimitMax: parsePositiveInt(env.AI_COOLDOWN_RATE_LIMIT_MAX_MS, 5 * 60_000, 5_000, 3_600_000),
    quotaExhausted: parsePositiveInt(env.AI_COOLDOWN_QUOTA_MS, 15 * 60_000, 10_000, 86_400_000),
    authError: parsePositiveInt(env.AI_COOLDOWN_AUTH_MS, 30 * 60_000, 30_000, 86_400_000),
    permissionDenied: parsePositiveInt(env.AI_COOLDOWN_PERMISSION_MS, 5 * 60_000, 10_000, 3_600_000),
    transientBase: parsePositiveInt(env.AI_COOLDOWN_TRANSIENT_BASE_MS, 10_000, 500, 120_000),
    transientMax: parsePositiveInt(env.AI_COOLDOWN_TRANSIENT_MAX_MS, 45_000, 5_000, 300_000),
    timeoutBase: parsePositiveInt(env.AI_COOLDOWN_TIMEOUT_BASE_MS, 15_000, 1_000, 120_000),
    timeoutMax: parsePositiveInt(env.AI_COOLDOWN_TIMEOUT_MAX_MS, 60_000, 5_000, 300_000),
    modelNotFound: parsePositiveInt(env.AI_COOLDOWN_MODEL_NOT_FOUND_MS, 60 * 60_000, 60_000, 86_400_000),
    providerOutage: parsePositiveInt(env.AI_COOLDOWN_PROVIDER_OUTAGE_MS, 60_000, 5_000, 600_000),
    jitterRatio: Math.min(0.5, Math.max(0, Number(env.AI_COOLDOWN_JITTER_RATIO ?? 0.2))),
  });

  const timeouts = Object.freeze({
    defaultRequest: parsePositiveInt(env.AI_REQUEST_TIMEOUT_MS, 45_000, 1_000, 300_000),
    fastRequest: parsePositiveInt(env.AI_FAST_TIMEOUT_MS, 12_000, 500, 60_000),
    streamFirstToken: parsePositiveInt(env.AI_STREAM_FIRST_TOKEN_TIMEOUT_MS, 15_000, 1_000, 60_000),
    streamIdle: parsePositiveInt(env.AI_STREAM_IDLE_TIMEOUT_MS, 30_000, 1_000, 180_000),
    streamDeadline: parsePositiveInt(env.AI_STREAM_DEADLINE_MS, 180_000, 5_000, 600_000),
    longReasoning: parsePositiveInt(env.AI_LONG_TIMEOUT_MS, 60_000, 2_000, 300_000),
  });

  const budgets = Object.freeze({
    defaultDeadlineMs: parsePositiveInt(env.AI_TOTAL_DEADLINE_MS, 75_000, 1_000, 600_000),
    chatDeadlineMs: parsePositiveInt(env.AI_CHAT_DEADLINE_MS, 45_000, 1_000, 180_000),
    fastDeadlineMs: parsePositiveInt(env.AI_FAST_DEADLINE_MS, 15_000, 500, 60_000),
    contractDeadlineMs: parsePositiveInt(env.AI_CONTRACT_DEADLINE_MS, 120_000, 5_000, 600_000),
    minAttemptBudgetMs: parsePositiveInt(env.AI_MIN_ATTEMPT_BUDGET_MS, 250, 50, 10_000),
    maxAttempts: parsePositiveInt(env.AI_MAX_ATTEMPTS, 8, 1, 30),
    maxAttemptsPerModel: parsePositiveInt(env.AI_MAX_ATTEMPTS_PER_MODEL, 4, 1, 10),
    maxProviderAttempts: parsePositiveInt(env.AI_MAX_PROVIDER_ATTEMPTS, 6, 1, 20),
    maxFallbackDepth: parsePositiveInt(env.AI_MAX_FALLBACK_DEPTH, 5, 1, 10),
  });

  const concurrency = Object.freeze({
    globalMax: parsePositiveInt(env.AI_MAX_CONCURRENT_GLOBAL, 64, 1, 1_000),
    backgroundGlobalReserve: parsePositiveInt(env.AI_INTERACTIVE_HEADROOM, 12, 0, 500),
    perProviderMax: parsePositiveInt(env.AI_MAX_CONCURRENT_PER_PROVIDER, 48, 1, 1_000),
    perModelMax: parsePositiveInt(env.AI_MAX_CONCURRENT_PER_MODEL, 32, 1, 1_000),
    perKeyMax: parsePositiveInt(env.AI_MAX_CONCURRENT_PER_KEY, 16, 1, 500),
    perTaskMax: parsePositiveInt(env.AI_MAX_CONCURRENT_PER_TASK, 32, 1, 1_000),
    perTenantMax: parsePositiveInt(env.AI_MAX_CONCURRENT_PER_TENANT, 6, 1, 100),
    maxQueueSize: parsePositiveInt(env.AI_ADMISSION_QUEUE_MAX, 64, 0, 1_000),
    queueTimeoutMs: parsePositiveInt(env.AI_ADMISSION_QUEUE_TIMEOUT_MS, 5_000, 100, 60_000),
  });

  const circuitBreaker = Object.freeze({
    halfOpenProbeLeaseMs: parsePositiveInt(env.AI_CB_PROBE_LEASE_MS, 30_000, 2_000, 120_000),
    providerOutageThreshold: parsePositiveInt(env.AI_CB_PROVIDER_OUTAGE_THRESHOLD, 4, 2, 50),
    providerOutageWindowMs: parsePositiveInt(env.AI_CB_PROVIDER_OUTAGE_WINDOW_MS, 60_000, 5_000, 600_000),
    redisPrefix: String(env.AI_REDIS_PREFIX || "codexa:ai:cb:").trim() || "codexa:ai:cb:",
    redisReconcileIntervalMs: parsePositiveInt(env.AI_REDIS_RECONCILE_INTERVAL_MS, 60_000, 5_000, 600_000),
  });

  const capOverrides = parseOptionalJson(env.AI_MODEL_CAPABILITIES_JSON, {});
  const capabilities = {};
  for (const [k, v] of Object.entries(DEFAULT_MODEL_CAPABILITIES)) {
    capabilities[k] = v;
  }
  for (const [k, v] of Object.entries(capOverrides)) {
    if (v && typeof v === "object") {
      capabilities[k] = Object.freeze({ ...(capabilities[k] || {}), ...v });
    }
  }

  const pricing = Object.freeze(parseOptionalJson(env.AI_MODEL_PRICING_JSON, {}));

  const fingerprintSecret =
    typeof env.AI_FINGERPRINT_SECRET === "string" && env.AI_FINGERPRINT_SECRET.trim()
      ? env.AI_FINGERPRINT_SECRET.trim()
      : "codesarthi-ai-router-fp-v1";

  const hasCustomFingerprintSecret = Boolean(
    typeof env.AI_FINGERPRINT_SECRET === "string" && env.AI_FINGERPRINT_SECRET.trim(),
  );

  return Object.freeze({
    cooldowns,
    timeouts,
    budgets,
    concurrency,
    circuitBreaker,
    capabilities: Object.freeze(capabilities),
    pricing,
    fingerprintSecret,
    hasCustomFingerprintSecret,
    logWarnIntervalMs: parsePositiveInt(env.AI_LOG_WARN_INTERVAL_MS, 1_000, 0, 60_000),
    debugLogs: env.AI_DEBUG_LOGS === "true",
    isTestEnv: Boolean(env.JEST_WORKER_ID || process.env.JEST_WORKER_ID),
  });
}

let activeSettings = buildSettings(process.env);
let compiledRoutesCache = new Map();

// Backward-compatible named snapshots updated on reload
const COOLDOWN_MS = activeSettings.cooldowns;
const TIMEOUTS_MS = activeSettings.timeouts;

function fingerprintKey(apiKey, secret = activeSettings.fingerprintSecret) {
  return crypto.createHmac("sha256", secret).update(String(apiKey)).digest("hex").slice(0, 12);
}

function getModelCapabilities(provider, model) {
  return activeSettings.capabilities[`${provider}:${model}`] || null;
}

function uniqueRoutes(routes) {
  const seen = new Set();
  const result = [];
  for (const route of routes) {
    if (!route?.provider || !route?.model) continue;
    const key = `${route.provider}:${route.model}:${route.configVariant || ""}`;
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(
      Object.freeze({
        ...route,
        capabilities: route.capabilities || getModelCapabilities(route.provider, route.model),
      }),
    );
  }
  return Object.freeze(result);
}

function compileTaskRoutes(task, env = process.env, overrides = {}) {
  const geminiPrimary = overrides.geminiModel || env.GEMINI_MODEL || "gemini-3.5-flash-lite";
  const groqPrimary = overrides.groqModel || env.GROQ_MODEL || "qwen/qwen3.8-27b";

  switch (task) {
    case "chat":
      return uniqueRoutes([
        { provider: PROVIDERS.GEMINI, model: env.AI_CHAT_MODEL || "gemini-3.5-flash-lite" },
        { provider: PROVIDERS.GEMINI, model: "gemini-flash-lite-latest" },
        { provider: PROVIDERS.GEMINI, model: "gemini-3.5-flash" },
        { provider: PROVIDERS.GROQ, model: groqPrimary },
        { provider: PROVIDERS.GROQ, model: "openai/gpt-oss-120b" },
        { provider: PROVIDERS.GROQ, model: "openai/gpt-oss-20b" },
      ]);

    case "chat_fast":
      return uniqueRoutes([
        { provider: PROVIDERS.GEMINI, model: "gemini-3.5-flash-lite" },
        { provider: PROVIDERS.GEMINI, model: "gemini-flash-lite-latest" },
        { provider: PROVIDERS.GROQ, model: groqPrimary },
        { provider: PROVIDERS.GROQ, model: "openai/gpt-oss-20b" },
      ]);

    case "description":
      return uniqueRoutes([
        { provider: PROVIDERS.GEMINI, model: "gemini-3.5-flash-lite" },
        { provider: PROVIDERS.GEMINI, model: geminiPrimary },
        { provider: PROVIDERS.GEMINI, model: "gemini-flash-lite-latest" },
        { provider: PROVIDERS.GROQ, model: env.AI_DESCRIPTION_MODEL || groqPrimary },
        { provider: PROVIDERS.GROQ, model: "openai/gpt-oss-20b" },
      ]);

    case "notes":
      return uniqueRoutes([
        { provider: PROVIDERS.GEMINI, model: "gemini-3.5-flash-lite" },
        { provider: PROVIDERS.GEMINI, model: geminiPrimary },
        { provider: PROVIDERS.GEMINI, model: "gemini-flash-lite-latest" },
        { provider: PROVIDERS.GROQ, model: env.AI_NOTES_MODEL || groqPrimary },
        { provider: PROVIDERS.GROQ, model: "openai/gpt-oss-120b" },
      ]);

    case "contract":
      return uniqueRoutes([
        { provider: PROVIDERS.GEMINI, model: geminiPrimary },
        { provider: PROVIDERS.GEMINI, model: "gemini-3.5-flash-lite" },
        { provider: PROVIDERS.GEMINI, model: "gemini-3.5-flash" },
        { provider: PROVIDERS.GROQ, model: groqPrimary },
        { provider: PROVIDERS.GROQ, model: "openai/gpt-oss-120b" },
      ]);

    case "verification":
    case "claimant":
    case "skeptic":
    case "judge": {
      const modelEnvMap = {
        claimant: env.CLAIMANT_MODEL,
        skeptic: env.SKEPTIC_MODEL,
        judge: env.JUDGE_MODEL,
      };
      const primaryModel =
        overrides.model || modelEnvMap[task] || env.AI_VERIFICATION_MODEL || "gemini-3.5-flash-lite";
      return uniqueRoutes([
        { provider: PROVIDERS.GEMINI, model: primaryModel },
        { provider: PROVIDERS.GEMINI, model: "gemini-3.5-flash-lite" },
        { provider: PROVIDERS.GEMINI, model: "gemini-flash-lite-latest" },
        { provider: PROVIDERS.GROQ, model: groqPrimary },
        { provider: PROVIDERS.GROQ, model: "openai/gpt-oss-120b" },
      ]);
    }

    case "diagnostician":
      return uniqueRoutes([
        {
          provider: PROVIDERS.GEMINI,
          model: overrides.model || env.DIAGNOSTICIAN_MODEL || "gemini-3.5-flash-lite",
        },
        { provider: PROVIDERS.GEMINI, model: "gemini-flash-lite-latest" },
        { provider: PROVIDERS.GROQ, model: groqPrimary },
        { provider: PROVIDERS.GROQ, model: "openai/gpt-oss-120b" },
      ]);

    case "triage":
      return uniqueRoutes([
        { provider: PROVIDERS.GEMINI, model: env.AI_TRIAGE_MODEL || "gemini-3.5-flash-lite" },
        { provider: PROVIDERS.GEMINI, model: "gemini-flash-lite-latest" },
        { provider: PROVIDERS.GROQ, model: groqPrimary },
        { provider: PROVIDERS.GROQ, model: "openai/gpt-oss-20b" },
      ]);

    default:
      return uniqueRoutes([
        { provider: PROVIDERS.GEMINI, model: "gemini-3.5-flash-lite" },
        { provider: PROVIDERS.GEMINI, model: geminiPrimary },
        { provider: PROVIDERS.GROQ, model: groqPrimary },
        { provider: PROVIDERS.GROQ, model: "openai/gpt-oss-120b" },
      ]);
  }
}

function rebuildRouteCache(env = process.env) {
  const next = new Map();
  for (const task of ALL_TASKS) {
    next.set(task, compileTaskRoutes(task, env));
  }
  compiledRoutesCache = next;
}

rebuildRouteCache(process.env);

/**
 * Returns immutable cached task routes when no overrides are given (zero allocation hot path).
 */
function buildTaskRoutes(task, overrides = null) {
  const normalizedTask = task || "default";
  if (!overrides || Object.keys(overrides).length === 0) {
    return compiledRoutesCache.get(normalizedTask) || compiledRoutesCache.get("default");
  }
  return compileTaskRoutes(normalizedTask, process.env, overrides);
}

/**
 * Loads ordered, deduplicated API key slots for a provider.
 * Prefers API_KEY_1..5_{PROVIDER}, falling back to legacy vars during migration.
 */
function loadProviderKeys(provider, env = process.env, secret = activeSettings.fingerprintSecret) {
  const primaryVars = PRIMARY_ENV_VARS[provider] || [];
  const legacyVars = LEGACY_ENV_VARS[provider] || [];
  const seenValues = new Set();
  const slots = [];
  const usedLegacyVars = [];
  const duplicateVars = [];

  for (let i = 0; i < primaryVars.length; i += 1) {
    const envVar = primaryVars[i];
    const value = typeof env[envVar] === "string" ? env[envVar].trim() : "";
    if (!value) continue;
    if (seenValues.has(value)) {
      duplicateVars.push(envVar);
      continue;
    }
    seenValues.add(value);
    slots.push({
      id: `${provider.toUpperCase()}#${i + 1}`,
      provider,
      envVar,
      fingerprint: fingerprintKey(value, secret),
      apiKey: value,
      isLegacy: false,
      weight: parsePositiveInt(env[`${envVar}_WEIGHT`], 1, 1, 10),
    });
  }

  for (const envVar of legacyVars) {
    const value = typeof env[envVar] === "string" ? env[envVar].trim() : "";
    if (!value) continue;
    if (seenValues.has(value)) {
      duplicateVars.push(envVar);
      continue;
    }
    seenValues.add(value);
    usedLegacyVars.push(envVar);
    slots.push({
      id: `${provider.toUpperCase()}#L${usedLegacyVars.length}`,
      provider,
      envVar,
      fingerprint: fingerprintKey(value, secret),
      apiKey: value,
      isLegacy: true,
      weight: 1,
    });
  }

  // Keep Jest unit tests working with mocked OpenAI clients when no real keys exist
  if (slots.length === 0 && provider === PROVIDERS.GEMINI && env.JEST_WORKER_ID) {
    const testKey = "dummy_key_for_testing";
    slots.push({
      id: "GEMINI#TEST",
      provider,
      envVar: "TEST_MOCK",
      fingerprint: fingerprintKey(testKey, secret),
      apiKey: testKey,
      isLegacy: false,
      weight: 1,
    });
  }

  return { slots, usedLegacyVars, duplicateVars };
}

function reloadConfig(env = process.env) {
  activeSettings = buildSettings(env);
  rebuildRouteCache(env);
  return activeSettings;
}

function getConfig() {
  return activeSettings;
}

/**
 * Validates AI configuration at startup without ever logging secret values.
 */
function validateAIConfig(env = process.env) {
  const settings = buildSettings(env);
  const warnings = [];
  const errors = [];
  const gemini = loadProviderKeys(PROVIDERS.GEMINI, env, settings.fingerprintSecret);
  const groq = loadProviderKeys(PROVIDERS.GROQ, env, settings.fingerprintSecret);

  if (gemini.slots.length === 0 && groq.slots.length === 0) {
    errors.push("No Gemini or Groq API keys configured. Set API_KEY_1..5_GEMINI and/or API_KEY_1..5_GROQ.");
  } else if (gemini.slots.length === 0) {
    warnings.push("No Gemini API keys configured; all requests will fall back to Groq.");
  } else if (groq.slots.length === 0) {
    warnings.push("No Groq API keys configured; no cross-provider fallback available if Gemini fails.");
  }

  if (gemini.duplicateVars.length > 0) {
    warnings.push(`Duplicate Gemini credential detected in: ${gemini.duplicateVars.join(", ")} (deduplicated).`);
  }
  if (groq.duplicateVars.length > 0) {
    warnings.push(`Duplicate Groq credential detected in: ${groq.duplicateVars.join(", ")} (deduplicated).`);
  }
  if (gemini.usedLegacyVars.length > 0) {
    warnings.push(`Legacy Gemini env vars active: ${gemini.usedLegacyVars.join(", ")} — migrate to API_KEY_1..5_GEMINI.`);
  }
  if (groq.usedLegacyVars.length > 0) {
    warnings.push(`Legacy Groq env vars active: ${groq.usedLegacyVars.join(", ")} — migrate to API_KEY_1..5_GROQ.`);
  }
  if (env.NODE_ENV === "production" && !settings.hasCustomFingerprintSecret) {
    warnings.push("AI_FINGERPRINT_SECRET is not set; using default HMAC secret for Redis key fingerprints.");
  }

  return {
    ok: errors.length === 0,
    errors,
    warnings,
    geminiCount: gemini.slots.length,
    groqCount: groq.slots.length,
  };
}

function getTaskDefaultDeadlineMs(task) {
  if (task === "chat_fast") return activeSettings.budgets.fastDeadlineMs;
  if (task === "chat") return activeSettings.budgets.chatDeadlineMs;
  if (task === "contract" || task === "diagnostician" || task === "claimant" || task === "skeptic" || task === "judge") {
    return activeSettings.budgets.contractDeadlineMs;
  }
  return activeSettings.budgets.defaultDeadlineMs;
}

function getTaskPriority(task) {
  if (INTERACTIVE_TASKS.has(task)) return "interactive";
  if (BACKGROUND_TASKS.has(task)) return "background";
  return "interactive";
}

function getDefaultGeminiModels() {
  return uniqueRoutes([
    { provider: PROVIDERS.GEMINI, model: "gemini-3.5-flash-lite" },
    { provider: PROVIDERS.GEMINI, model: "gemini-flash-lite-latest" },
    { provider: PROVIDERS.GEMINI, model: "gemini-3.5-flash" },
    { provider: PROVIDERS.GEMINI, model: process.env.GEMINI_MODEL || "gemini-3.5-flash-lite" },
  ]).map((r) => r.model);
}

function getDefaultGroqModels() {
  return uniqueRoutes([
    { provider: PROVIDERS.GROQ, model: process.env.GROQ_MODEL || "qwen/qwen3.8-27b" },
    { provider: PROVIDERS.GROQ, model: "qwen/qwen3.8-27b" },
    { provider: PROVIDERS.GROQ, model: "openai/gpt-oss-120b" },
    { provider: PROVIDERS.GROQ, model: "openai/gpt-oss-20b" },
  ]).map((r) => r.model);
}

module.exports = {
  PROVIDERS,
  PROVIDER_BASE_URLS,
  PRIMARY_ENV_VARS,
  LEGACY_ENV_VARS,
  DEFAULT_MODEL_CAPABILITIES,
  INTERACTIVE_TASKS,
  BACKGROUND_TASKS,
  ALL_TASKS,
  COOLDOWN_MS,
  TIMEOUTS_MS,
  getConfig,
  reloadConfig,
  validateAIConfig,
  fingerprintKey,
  getModelCapabilities,
  loadProviderKeys,
  buildTaskRoutes,
  getTaskDefaultDeadlineMs,
  getTaskPriority,
  getDefaultGeminiModels,
  getDefaultGroqModels,
};
