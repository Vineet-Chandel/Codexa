const { getConfig } = require("./aiConfig");

/**
 * Recursively masks API keys, bearer tokens, and query-param secrets in strings.
 */
function sanitizeErrorMessage(raw) {
  let text;
  if (typeof raw === "string") {
    text = raw;
  } else if (raw instanceof Error) {
    text = raw.message || raw.name || "Unknown AI error";
  } else if (raw && typeof raw === "object") {
    try {
      text = JSON.stringify(sanitizeObject(raw));
    } catch {
      text = String(raw);
    }
  } else {
    text = String(raw || "Unknown AI error");
  }

  return text
    .replace(/AIza[0-9A-Za-z_-]{10,}/g, "AIza***REDACTED***")
    .replace(/gsk_[0-9A-Za-z_-]{10,}/g, "gsk_***REDACTED***")
    .replace(/sk-[0-9A-Za-z_-]{10,}/g, "sk-***REDACTED***")
    .replace(/Bearer\s+[0-9A-Za-z._-]+/gi, "Bearer ***REDACTED***")
    .replace(/(x-goog-api-key|api[-_]?key|authorization)(["']?\s*[:=]\s*["']?)([^"'\s,&}]+)/gi, "$1$2***REDACTED***")
    .replace(/([?&]key=)([^&\s]+)/gi, "$1***REDACTED***")
    .slice(0, 320);
}

function sanitizeObject(value, depth = 0) {
  if (depth > 3 || value == null) return value;
  if (typeof value === "string") return sanitizeErrorMessage(value);
  if (typeof value !== "object") return value;
  if (Array.isArray(value)) return value.slice(0, 10).map((item) => sanitizeObject(item, depth + 1));

  const out = {};
  for (const [k, v] of Object.entries(value)) {
    if (/^(api[-_]?key|authorization|x-goog-api-key|secret|password|token)$/i.test(k)) {
      out[k] = "***REDACTED***";
    } else {
      out[k] = sanitizeObject(v, depth + 1);
    }
  }
  return out;
}

function extractRetryAfterMs(error) {
  const { cooldowns } = getConfig();
  const headers = error?.headers || error?.response?.headers;
  let retryHeader = null;
  if (headers) {
    if (typeof headers.get === "function") {
      retryHeader = headers.get("retry-after");
    } else if (typeof headers === "object") {
      retryHeader = headers["retry-after"] || headers["Retry-After"] || null;
    }
  }
  if (retryHeader != null) {
    const secs = Number(retryHeader);
    if (!Number.isNaN(secs) && secs >= 0) {
      return Math.min(cooldowns.authError, Math.max(1_000, Math.ceil(secs * 1000)));
    }
    const asDate = Date.parse(String(retryHeader));
    if (!Number.isNaN(asDate)) {
      return Math.min(cooldowns.authError, Math.max(1_000, asDate - Date.now()));
    }
  }

  // Google GenAI structured RetryInfo detail: { "@type": "...RetryInfo", retryDelay: "14s" }
  const details = error?.error?.details || error?.details || error?.errorDetails;
  if (Array.isArray(details)) {
    for (const detail of details) {
      const delayStr = detail?.retryDelay;
      if (typeof delayStr === "string") {
        const m = delayStr.match(/^(\d+(?:\.\d+)?)s$/i);
        if (m) {
          return Math.min(cooldowns.rateLimitMax, Math.max(1_000, Math.ceil(parseFloat(m[1]) * 1000)));
        }
      }
    }
  }

  const msg = String(error?.message || error?.error?.message || "");
  const match = msg.match(/retry (?:in|after)\s+(\d+(?:\.\d+)?)\s*s/i);
  if (match) {
    return Math.min(cooldowns.rateLimitMax, Math.max(1_000, Math.ceil(parseFloat(match[1]) * 1000)));
  }

  return null;
}

function extractStatus(error) {
  const candidates = [
    error?.status,
    error?.statusCode,
    error?.response?.status,
    error?.error?.code,
  ];
  for (const raw of candidates) {
    const num = Number(raw);
    if (Number.isFinite(num) && num >= 100 && num <= 599) return num;
  }
  return null;
}

function extractProviderCode(error) {
  const raw =
    error?.error?.status ||
    error?.error?.code ||
    error?.code ||
    error?.type ||
    "";
  return typeof raw === "string" ? raw.toLowerCase() : "";
}

function applyJitter(baseMs, maxMs, jitterRatio = getConfig().cooldowns.jitterRatio) {
  const capped = Math.min(maxMs, baseMs);
  if (jitterRatio <= 0) return capped;
  const spread = capped * jitterRatio;
  const jittered = capped + (Math.random() * 2 - 1) * spread;
  return Math.max(250, Math.min(maxMs, Math.round(jittered)));
}

function makeClassification({
  kind,
  status = null,
  providerCode = "",
  retryNextKey = false,
  skipModel = false,
  failFast = false,
  scope = "none",
  cooldownMs = 0,
  message,
  retryAfterMs = null,
  countsTowardProviderOutage = false,
}) {
  return {
    kind,
    status,
    providerCode,
    retryNextKey,
    skipModel,
    failFast,
    scope,
    cooldownMs,
    retryAfterMs,
    message,
    countsTowardProviderOutage,
  };
}

/**
 * Deterministic, structured error classifier for Gemini (@google/genai + OpenAI-compat),
 * Groq (OpenAI-compat + groq-sdk), and Node fetch/Abort errors.
 */
function classifyAIError(error, consecutiveFailures = 1, options = {}) {
  const { cooldowns } = getConfig();
  const status = extractStatus(error);
  const providerCode = extractProviderCode(error);
  const rawMessage =
    error?.error?.message ||
    error?.response?.data?.error?.message ||
    error?.message ||
    "";
  const lowerMessage = String(rawMessage).toLowerCase();
  const sanitizedMessage = sanitizeErrorMessage(rawMessage || error);
  const retryAfterMs = extractRetryAfterMs(error);

  // 1. Caller cancellation (never penalize key/model/provider)
  if (options.callerAborted || error?.code === "AI_CANCELLED" || error?.name === "AICancelledError") {
    return makeClassification({
      kind: "cancelled",
      status: 499,
      providerCode,
      failFast: true,
      scope: "none",
      cooldownMs: 0,
      message: sanitizedMessage,
    });
  }

  // 2. Internal parser/schema validation failure (never blame key)
  if (error?.name === "AIParseError" || error?.code === "INVALID_OUTPUT") {
    return makeClassification({
      kind: "invalid_output",
      status,
      providerCode,
      retryNextKey: true,
      scope: "none",
      cooldownMs: 0,
      message: sanitizedMessage,
    });
  }

  // 3. Local overload / admission rejection
  if (error?.code === "AI_OVERLOADED") {
    return makeClassification({
      kind: "overloaded",
      status: 429,
      providerCode: "ai_overloaded",
      failFast: true,
      scope: "none",
      cooldownMs: 0,
      retryAfterMs: error.retryAfterMs || null,
      message: sanitizedMessage,
    });
  }

  // 4. Per-attempt timeout / AbortError
  if (
    error?.name === "AbortError" ||
    providerCode === "etimedout" ||
    providerCode === "deadline_exceeded" ||
    providerCode === "aborted" ||
    /request timed out|deadline exceeded|etimedout/i.test(lowerMessage)
  ) {
    const exp = Math.min(4, Math.max(1, consecutiveFailures));
    return makeClassification({
      kind: "timeout",
      status: status || 504,
      providerCode,
      retryNextKey: true,
      scope: "key_model",
      cooldownMs: applyJitter(cooldowns.timeoutBase * exp, cooldowns.timeoutMax),
      message: sanitizedMessage,
      countsTowardProviderOutage: true,
    });
  }

  // 5. Quota exhaustion (daily / billing / account TPD)
  if (
    providerCode === "insufficient_quota" ||
    /insufficient[_ ]quota|exceeded your current quota|tokens per day|\btpd\b|daily (?:quota|limit)|billing (?:not active|hard limit|disabled)|quota exceeded for metric.*perday/i.test(
      lowerMessage,
    )
  ) {
    return makeClassification({
      kind: "quota_exhausted",
      status: status || 429,
      providerCode,
      retryNextKey: true,
      scope: "key_global",
      cooldownMs: retryAfterMs || applyJitter(cooldowns.quotaExhausted, cooldowns.quotaExhausted, 0.1),
      retryAfterMs,
      message: sanitizedMessage,
    });
  }

  // 6. Rate limiting (RPM / TPM / RESOURCE_EXHAUSTED)
  if (
    status === 429 ||
    providerCode === "resource_exhausted" ||
    providerCode === "rate_limit_exceeded" ||
    /rate[_ ]limit|too many requests|tokens per minute|requests per minute/i.test(lowerMessage)
  ) {
    const exp = Math.pow(2, Math.max(0, consecutiveFailures - 1));
    return makeClassification({
      kind: "rate_limit",
      status: status || 429,
      providerCode,
      retryNextKey: true,
      scope: "key_model",
      cooldownMs: retryAfterMs || applyJitter(cooldowns.rateLimitBase * exp, cooldowns.rateLimitMax),
      retryAfterMs,
      message: sanitizedMessage,
    });
  }

  // 7. HTTP 401 / confirmed invalid credentials
  if (
    status === 401 ||
    providerCode === "unauthenticated" ||
    providerCode === "invalid_api_key" ||
    /api[_ ]key[_ ]invalid|invalid api key|api key not valid|api key expired|revoked/i.test(lowerMessage)
  ) {
    return makeClassification({
      kind: "auth",
      status: status || 401,
      providerCode,
      retryNextKey: true,
      scope: "key_global",
      cooldownMs: cooldowns.authError,
      message: sanitizedMessage,
    });
  }

  // 8. HTTP 403 — distinguish revoked credential vs project/policy/region restriction
  if (status === 403 || providerCode === "permission_denied") {
    const isCredentialRevoked = /api key|credential|deleted|suspended|invalid/i.test(lowerMessage);
    if (isCredentialRevoked) {
      return makeClassification({
        kind: "auth",
        status: 403,
        providerCode,
        retryNextKey: true,
        scope: "key_global",
        cooldownMs: cooldowns.authError,
        message: sanitizedMessage,
      });
    }
    // Safety/moderation block on prompt content should fail fast
    if (/safety|policy|blocked|content filter|prohibited/i.test(lowerMessage)) {
      return makeClassification({
        kind: "bad_request",
        status: 403,
        providerCode,
        failFast: true,
        scope: "none",
        cooldownMs: 0,
        message: sanitizedMessage,
      });
    }
    // Project/region/model permission restriction — quarantine key+model shorter instead of disabling key globally
    return makeClassification({
      kind: "permission_denied",
      status: 403,
      providerCode,
      retryNextKey: true,
      scope: "key_model",
      cooldownMs: cooldowns.permissionDenied,
      message: sanitizedMessage,
    });
  }

  // 9. HTTP 404 — only treat as model_not_found when response actually references a model
  if (
    providerCode === "model_not_found" ||
    providerCode === "model_decommissioned" ||
    /model[_ ]not[_ ]found|decommissioned|no longer available/i.test(lowerMessage) ||
    ((status === 404 || providerCode === "not_found") &&
      /\bmodel\b|models\/|does not exist|not found for api version/i.test(lowerMessage))
  ) {
    return makeClassification({
      kind: "model_not_found",
      status: status || 404,
      providerCode,
      skipModel: true,
      scope: "model",
      cooldownMs: cooldowns.modelNotFound,
      message: sanitizedMessage,
    });
  }

  // Empty-body HTTP 404 from OpenAI-compatible endpoints (e.g. Gemini returns "404 status code (no body)"
  // for removed models) — skip & apply bounded model cooldown so dead routes aren't re-hit on every call.
  if (status === 404 && (!lowerMessage || /^\d{3}\s+status\s+code\s*\(no body\)$/i.test(lowerMessage.trim()))) {
    return makeClassification({
      kind: "model_not_found",
      status: 404,
      providerCode,
      skipModel: true,
      scope: "model",
      cooldownMs: Math.min(cooldowns.modelNotFound, 10 * 60_000),
      message: sanitizedMessage,
    });
  }

  // Non-model 404 (e.g., bad baseURL or route typo) — skip route instead of blaming keys
  if (status === 404) {
    return makeClassification({
      kind: "bad_request",
      status: 404,
      providerCode,
      skipModel: true,
      scope: "none",
      cooldownMs: 0,
      message: sanitizedMessage,
    });
  }

  // 10. Context length / payload too large — move to a model with larger context window
  if (
    status === 413 ||
    providerCode === "context_length_exceeded" ||
    /context[_ ]length|maximum context|too many tokens|request too large|input token count.*exceeds/i.test(
      lowerMessage,
    )
  ) {
    return makeClassification({
      kind: "context_length",
      status: status || 413,
      providerCode,
      skipModel: true,
      scope: "none",
      cooldownMs: 0,
      message: sanitizedMessage,
    });
  }

  // 11. Explicit provider-wide overload/outage (529 / UNAVAILABLE / overloaded)
  if (
    status === 529 ||
    status === 503 ||
    providerCode === "unavailable" ||
    /overloaded|service unavailable|server is busy|temporarily unavailable/i.test(lowerMessage)
  ) {
    const exp = Math.pow(2, Math.max(0, consecutiveFailures - 1));
    return makeClassification({
      kind: "provider_outage",
      status: status || 503,
      providerCode,
      retryNextKey: true,
      scope: "key_model",
      cooldownMs: applyJitter(cooldowns.transientBase * exp, cooldowns.transientMax),
      message: sanitizedMessage,
      countsTowardProviderOutage: true,
    });
  }

  // 12. Transient upstream/network errors
  if (
    status === 500 ||
    status === 502 ||
    status === 504 ||
    providerCode === "internal" ||
    providerCode === "econnreset" ||
    providerCode === "econnrefused" ||
    providerCode === "enotfound" ||
    providerCode === "eai_again" ||
    providerCode === "epipe" ||
    /bad gateway|internal server error|fetch failed|socket hang up|econnreset|enotfound/i.test(lowerMessage)
  ) {
    const exp = Math.pow(2, Math.max(0, consecutiveFailures - 1));
    return makeClassification({
      kind: "transient",
      status,
      providerCode,
      retryNextKey: true,
      scope: "key_model",
      cooldownMs: applyJitter(cooldowns.transientBase * exp, cooldowns.transientMax),
      message: sanitizedMessage,
      countsTowardProviderOutage: true,
    });
  }

  // 13. Client 400 / 422 — fail fast unless an explicit unsupported feature/schema mismatch
  if (status === 400 || status === 422 || providerCode === "invalid_argument") {
    const featureMismatch =
      /response_format|json_object|responseschema|tool[_ ]?calling|function calling|tools are not supported|unsupported parameter/i.test(
        lowerMessage,
      );
    return makeClassification({
      kind: "bad_request",
      status: status || 400,
      providerCode,
      skipModel: featureMismatch,
      failFast: !featureMismatch,
      scope: "none",
      cooldownMs: 0,
      message: sanitizedMessage,
    });
  }

  return makeClassification({
    kind: "unknown",
    status,
    providerCode,
    retryNextKey: true,
    scope: "key_model",
    cooldownMs: applyJitter(cooldowns.transientBase, cooldowns.transientMax),
    message: sanitizedMessage,
  });
}

module.exports = {
  classifyAIError,
  sanitizeErrorMessage,
  sanitizeObject,
  extractRetryAfterMs,
  extractStatus,
  applyJitter,
};
