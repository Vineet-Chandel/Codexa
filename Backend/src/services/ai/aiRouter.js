const crypto = require("crypto");
const {
  PROVIDERS,
  getConfig,
  validateAIConfig,
  buildTaskRoutes,
  getTaskDefaultDeadlineMs,
  getModelCapabilities,
} = require("./aiConfig");
const { classifyAIError, sanitizeErrorMessage } = require("./aiErrorClassifier");
const { keyPool } = require("./aiKeyPool");
const { admission, createCancelError } = require("./aiAdmission");
const {
  logSuccess,
  logStreamComplete,
  logAttemptFailure,
  logCancelled,
  logOverloaded,
  logExhausted,
  getAuditStats,
  getPrometheusMetrics: formatPrometheus,
  resetAuditStats,
} = require("./aiLogger");

const activeControllers = new Set();
let draining = false;

function createDrainingError() {
  const err = new Error("AI router is shutting down. Please retry shortly.");
  err.status = 503;
  err.code = "AI_DRAINING";
  return err;
}

function createAttemptSignal(timeoutMs, externalSignal, trackGlobal = true) {
  const controller = new AbortController();
  let timedOut = false;

  const onExternalAbort = () => {
    controller.abort(externalSignal?.reason || createCancelError());
  };

  if (externalSignal) {
    if (externalSignal.aborted) {
      onExternalAbort();
    } else {
      externalSignal.addEventListener("abort", onExternalAbort, { once: true });
    }
  }

  let timer = null;
  if (timeoutMs > 0) {
    timer = setTimeout(() => {
      timedOut = true;
      const err = new Error(`AI request timed out after ${timeoutMs}ms`);
      err.name = "AbortError";
      controller.abort(err);
    }, timeoutMs);
    if (typeof timer.unref === "function") timer.unref();
  }

  if (trackGlobal) activeControllers.add(controller);

  const resetTimer = (nextTimeoutMs) => {
    if (timer) clearTimeout(timer);
    if (nextTimeoutMs > 0) {
      timer = setTimeout(() => {
        timedOut = true;
        const err = new Error(`AI stream timed out after ${nextTimeoutMs}ms`);
        err.name = "AbortError";
        controller.abort(err);
      }, nextTimeoutMs);
      if (typeof timer.unref === "function") timer.unref();
    }
  };

  return {
    controller,
    signal: controller.signal,
    wasTimedOut: () => timedOut,
    resetTimer,
    cleanup: () => {
      if (timer) clearTimeout(timer);
      timer = null;
      if (externalSignal) externalSignal.removeEventListener("abort", onExternalAbort);
      if (trackGlobal) activeControllers.delete(controller);
    },
  };
}

function normalizeAction(classification) {
  if (classification.failFast) return "fail_fast";
  if (classification.skipModel) return "skip_model";
  return "next_key";
}

function filterRoutesByCapabilities(routes, requirements = {}) {
  const {
    requiresJsonObject = false,
    requiresResponseSchema = false,
    requiresTools = false,
    requiresStreaming = false,
    minContextWindow = 0,
  } = requirements;

  if (!requiresJsonObject && !requiresResponseSchema && !requiresTools && !requiresStreaming && !minContextWindow) {
    return routes;
  }

  const compatible = routes.filter((route) => {
    const caps = route.capabilities || getModelCapabilities(route.provider, route.model);
    if (!caps) return true; // allow unknown custom models configured via env
    if (requiresJsonObject && caps.jsonObject === false) return false;
    if (requiresResponseSchema && caps.responseSchema === false) return false;
    if (requiresTools && caps.tools === false) return false;
    if (requiresStreaming && caps.streaming === false) return false;
    if (minContextWindow > 0 && caps.contextWindow && caps.contextWindow < minContextWindow) return false;
    return true;
  });

  // Never silently drop everything if operator configured a custom override
  return compatible.length > 0 ? compatible : routes;
}

function isCallerAbort(externalSignal) {
  return Boolean(externalSignal?.aborted);
}

function generateRequestId(explicit) {
  if (explicit) return explicit;
  return getConfig().debugLogs ? crypto.randomBytes(6).toString("hex") : null;
}

function computeBudgetedTimeout(perAttemptMs, deadlineAt, minBudgetMs) {
  const remaining = deadlineAt - Date.now();
  if (remaining < minBudgetMs) return 0;
  return Math.max(minBudgetMs, Math.min(perAttemptMs, remaining));
}

function makeFailoverTracker() {
  let lastProvider = null;
  let lastModel = null;
  let keyFailovers = 0;
  let modelFailovers = 0;
  let providerFailovers = 0;

  return {
    recordAttempt: (provider, model) => {
      if (lastProvider === null) {
        lastProvider = provider;
        lastModel = model;
        return;
      }
      if (provider !== lastProvider) {
        providerFailovers += 1;
      } else if (model !== lastModel) {
        modelFailovers += 1;
      } else {
        keyFailovers += 1;
      }
      lastProvider = provider;
      lastModel = model;
    },
    counts: () => ({ keyFailovers, modelFailovers, providerFailovers }),
    depth: () => modelFailovers + providerFailovers,
  };
}

/**
 * Executes an OpenAI-compatible chat completion across healthy keys & fallback models/providers
 * with admission control, deadline budgets, explicit circuit breakers, and capability awareness.
 */
async function generateChatCompletion({
  task = "default",
  routes,
  routeOverrides,
  messages,
  temperature = 0.2,
  maxTokens,
  responseFormat,
  tools,
  toolChoice,
  timeoutMs,
  deadlineMs,
  maxAttempts,
  maxAttemptsPerModel,
  maxProviderAttempts,
  maxFallbackDepth,
  parseResult,
  signal: externalSignal = null,
  tenantId = null,
  requestId = null,
  minContextWindow = 0,
}) {
  if (draining) throw createDrainingError();
  if (externalSignal?.aborted) throw createCancelError();

  const cfg = getConfig();
  const reqId = generateRequestId(requestId);
  const overallStart = Date.now();
  const effectiveDeadlineMs = deadlineMs ?? getTaskDefaultDeadlineMs(task);
  const deadlineAt = overallStart + effectiveDeadlineMs;
  const perAttemptMs = timeoutMs ?? cfg.timeouts.defaultRequest;
  const effectiveMaxAttempts = maxAttempts ?? cfg.budgets.maxAttempts;
  const effectiveMaxPerModel = maxAttemptsPerModel ?? cfg.budgets.maxAttemptsPerModel;
  const effectiveMaxPerProvider = maxProviderAttempts ?? cfg.budgets.maxProviderAttempts;
  const effectiveMaxDepth = maxFallbackDepth ?? cfg.budgets.maxFallbackDepth;

  let releaseAdmission;
  try {
    releaseAdmission = await admission.acquire({
      task,
      tenantId,
      signal: externalSignal,
      queueTimeoutMs: Math.min(cfg.concurrency.queueTimeoutMs, Math.max(100, deadlineAt - Date.now())),
    });
  } catch (err) {
    if (err.code === "AI_CANCELLED") {
      logCancelled({ task, latencyMs: Date.now() - overallStart, requestId: reqId });
    } else if (err.code === "AI_OVERLOADED") {
      logOverloaded({ task, message: err.message, requestId: reqId });
    }
    throw err;
  }

  const tracker = makeFailoverTracker();
  const providerAttempts = new Map();
  let attempt = 0;
  let routeIndex = 0;
  let lastError = null;
  let lastClassification = null;
  let requiredMinContext = minContextWindow;

  try {
    const baseRoutes = routes || buildTaskRoutes(task, routeOverrides);
    const resolvedRoutes = filterRoutesByCapabilities(baseRoutes, {
      requiresJsonObject: responseFormat?.type === "json_object",
      requiresTools: Array.isArray(tools) && tools.length > 0,
      minContextWindow,
    });

    const singleKeyRetryMode =
      keyPool.getTotalKeyCount(resolvedRoutes) <= 1 && Boolean(maxAttempts);

    while (routeIndex < resolvedRoutes.length && attempt < effectiveMaxAttempts) {
      if (tracker.depth() > effectiveMaxDepth) break;
      const route = resolvedRoutes[routeIndex];
      routeIndex += 1;

      const routeCaps = route.capabilities || getModelCapabilities(route.provider, route.model);
      if (requiredMinContext > 0 && routeCaps?.contextWindow && routeCaps.contextWindow <= requiredMinContext) {
        continue;
      }

      const usedForProvider = providerAttempts.get(route.provider) || 0;
      if (usedForProvider >= effectiveMaxPerProvider) continue;

      const attemptBudgetCheck = computeBudgetedTimeout(perAttemptMs, deadlineAt, cfg.budgets.minAttemptBudgetMs);
      if (attemptBudgetCheck === 0) break;

      const candidates = keyPool.pickCandidates(route.provider, route.model);
      if (candidates.length === 0) continue;

      const perRouteSlots = singleKeyRetryMode
        ? Array.from({ length: Math.min(effectiveMaxAttempts, effectiveMaxPerModel) }, () => candidates[0])
        : candidates.slice(0, effectiveMaxPerModel);

      let modelAttempts = 0;

      for (const slot of perRouteSlots) {
        if (attempt >= effectiveMaxAttempts || modelAttempts >= effectiveMaxPerModel) break;
        if ((providerAttempts.get(route.provider) || 0) >= effectiveMaxPerProvider) break;
        if (isCallerAbort(externalSignal)) {
          logCancelled({ task, totalAttempts: attempt, latencyMs: Date.now() - overallStart, requestId: reqId });
          throw createCancelError();
        }

        const attemptTimeout = computeBudgetedTimeout(perAttemptMs, deadlineAt, cfg.budgets.minAttemptBudgetMs);
        if (attemptTimeout === 0) break;

        const lease = keyPool.acquireAttemptLease(slot, route.model);
        if (!lease) continue;

        attempt += 1;
        modelAttempts += 1;
        providerAttempts.set(route.provider, (providerAttempts.get(route.provider) || 0) + 1);
        tracker.recordAttempt(route.provider, route.model);

        const attemptStart = Date.now();
        const attemptCtrl = createAttemptSignal(attemptTimeout, externalSignal);

        try {
          const client = keyPool.getOpenAIClient(slot);
          const requestBody = {
            model: route.model,
            messages,
            temperature,
          };
          if (maxTokens !== undefined) requestBody.max_tokens = maxTokens;
          if (responseFormat !== undefined) requestBody.response_format = responseFormat;
          if (tools !== undefined) requestBody.tools = tools;
          if (toolChoice !== undefined) requestBody.tool_choice = toolChoice;

          const response = await client.chat.completions.create(requestBody, { signal: attemptCtrl.signal });
          const latencyMs = Date.now() - attemptStart;
          const message = response?.choices?.[0]?.message || null;
          const content = message?.content ?? "";
          const usage = response?.usage || null;

          let parsed = undefined;
          if (typeof parseResult === "function") {
            parsed = parseResult(content, message, response);
          }

          lease.succeed(latencyMs);
          const hopCounts = tracker.counts();
          logSuccess({
            task,
            provider: route.provider,
            keySlot: slot.id,
            model: route.model,
            latencyMs,
            totalLatencyMs: Date.now() - overallStart,
            attempts: attempt,
            fallbackDepth: tracker.depth(),
            failoverUsed: attempt > 1,
            ...hopCounts,
            usage,
            stream: false,
            requestId: reqId,
          });

          return {
            response,
            message,
            content,
            parsed,
            usage,
            provider: route.provider,
            keySlot: slot.id,
            model: route.model,
            latencyMs,
            totalLatencyMs: Date.now() - overallStart,
            attempts: attempt,
            fallbackDepth: tracker.depth(),
            failoverUsed: attempt > 1,
          };
        } catch (error) {
          const latencyMs = Date.now() - attemptStart;
          const callerAborted = isCallerAbort(externalSignal) && !attemptCtrl.wasTimedOut();
          const classification = classifyAIError(error, slot.globalBreaker.consecutiveFailures + 1, {
            callerAborted,
          });
          const action = normalizeAction(classification);
          lastError = error;
          lastClassification = classification;

          lease.fail(classification);

          if (classification.kind === "cancelled") {
            logCancelled({ task, totalAttempts: attempt, latencyMs: Date.now() - overallStart, requestId: reqId });
            throw createCancelError();
          }

          logAttemptFailure({
            task,
            provider: route.provider,
            keySlot: slot.id,
            model: route.model,
            latencyMs,
            attempt,
            errorKind: classification.kind,
            status: classification.status,
            cooldownMs: classification.cooldownMs,
            message: classification.message,
            action,
            requestId: reqId,
          });

          if (classification.kind === "context_length" && routeCaps?.contextWindow) {
            requiredMinContext = Math.max(requiredMinContext, routeCaps.contextWindow);
          }

          if (classification.failFast) {
            throw error;
          }
          if (classification.skipModel) {
            break;
          }
        } finally {
          attemptCtrl.cleanup();
          lease.release();
        }
      }
    }

    const hopCounts = tracker.counts();
    const isDeadlineExceeded = Date.now() >= deadlineAt && attempt > 0;
    logExhausted({
      task,
      totalAttempts: attempt,
      latencyMs: Date.now() - overallStart,
      lastErrorKind: isDeadlineExceeded ? "deadline_exceeded" : lastClassification?.kind || "no_healthy_keys",
      lastMessage: lastError
        ? sanitizeErrorMessage(lastError.message)
        : isDeadlineExceeded
          ? `Request deadline (${effectiveDeadlineMs}ms) exceeded before finding a healthy route.`
          : "No healthy API keys configured for this task.",
      ...hopCounts,
      requestId: reqId,
    });

    if (lastError) throw lastError;

    const err = new Error(
      isDeadlineExceeded
        ? `AI request deadline (${effectiveDeadlineMs}ms) exceeded for task "${task}".`
        : `No healthy AI API keys available for task "${task}". Configure API_KEY_1..5_GEMINI or API_KEY_1..5_GROQ.`,
    );
    err.status = isDeadlineExceeded ? 504 : 503;
    err.code = isDeadlineExceeded ? "AI_DEADLINE_EXCEEDED" : "NO_HEALTHY_AI_KEYS";
    throw err;
  } finally {
    releaseAdmission?.();
  }
}

/**
 * Streaming chat completion with:
 * - pre-first-token transparent failover (aborts hung/failed attempts cleanly)
 * - post-first-token isolation (never restarts or concatenates a second response)
 * - idle-stream timeout, overall stream deadline, and caller disconnect abort
 * - exact-once cleanup of in-flight counters, admission permit, probe lease, and upstream iterator
 */
async function streamChatCompletion({
  task = "chat",
  routes,
  routeOverrides,
  messages,
  temperature,
  maxTokens,
  firstTokenTimeoutMs,
  idleTimeoutMs,
  streamDeadlineMs,
  maxAttempts,
  maxAttemptsPerModel,
  maxProviderAttempts,
  maxFallbackDepth,
  signal: externalSignal = null,
  tenantId = null,
  requestId = null,
  suppressPoolCooldown = false,
}) {
  if (draining) throw createDrainingError();
  if (externalSignal?.aborted) throw createCancelError();

  const cfg = getConfig();
  const reqId = generateRequestId(requestId);
  const overallStart = Date.now();
  const effectiveFirstTokenMs = firstTokenTimeoutMs ?? cfg.timeouts.streamFirstToken;
  const effectiveIdleMs = idleTimeoutMs ?? cfg.timeouts.streamIdle;
  const effectiveStreamDeadlineMs = streamDeadlineMs ?? cfg.timeouts.streamDeadline;
  const preStreamDeadlineAt = overallStart + Math.min(effectiveStreamDeadlineMs, getTaskDefaultDeadlineMs(task));
  const fullStreamDeadlineAt = overallStart + effectiveStreamDeadlineMs;
  const effectiveMaxAttempts = maxAttempts ?? cfg.budgets.maxAttempts;
  const effectiveMaxPerModel = maxAttemptsPerModel ?? cfg.budgets.maxAttemptsPerModel;
  const effectiveMaxPerProvider = maxProviderAttempts ?? cfg.budgets.maxProviderAttempts;
  const effectiveMaxDepth = maxFallbackDepth ?? cfg.budgets.maxFallbackDepth;

  let releaseAdmission;
  try {
    releaseAdmission = await admission.acquire({
      task,
      tenantId,
      signal: externalSignal,
      queueTimeoutMs: Math.min(cfg.concurrency.queueTimeoutMs, Math.max(100, preStreamDeadlineAt - Date.now())),
    });
  } catch (err) {
    if (err.code === "AI_CANCELLED") {
      logCancelled({ task, latencyMs: Date.now() - overallStart, requestId: reqId });
    } else if (err.code === "AI_OVERLOADED") {
      logOverloaded({ task, message: err.message, requestId: reqId });
    }
    throw err;
  }

  let handedOff = false;
  const tracker = makeFailoverTracker();
  const providerAttempts = new Map();
  let attempt = 0;
  let lastError = null;
  let lastClassification = null;

  try {
    const baseRoutes = routes || buildTaskRoutes(task, routeOverrides);
    const resolvedRoutes = filterRoutesByCapabilities(baseRoutes, { requiresStreaming: true });

    for (const route of resolvedRoutes) {
      if (attempt >= effectiveMaxAttempts || tracker.depth() > effectiveMaxDepth) break;
      if ((providerAttempts.get(route.provider) || 0) >= effectiveMaxPerProvider) continue;

      const candidates = keyPool.pickCandidates(route.provider, route.model);
      if (candidates.length === 0) continue;

      let modelAttempts = 0;
      for (const slot of candidates) {
        if (attempt >= effectiveMaxAttempts || modelAttempts >= effectiveMaxPerModel) break;
        if ((providerAttempts.get(route.provider) || 0) >= effectiveMaxPerProvider) break;
        if (isCallerAbort(externalSignal)) {
          logCancelled({ task, totalAttempts: attempt, latencyMs: Date.now() - overallStart, requestId: reqId });
          throw createCancelError();
        }

        const attemptTimeout = computeBudgetedTimeout(
          effectiveFirstTokenMs,
          preStreamDeadlineAt,
          cfg.budgets.minAttemptBudgetMs,
        );
        if (attemptTimeout === 0) break;

        const lease = keyPool.acquireAttemptLease(slot, route.model);
        if (!lease) continue;

        attempt += 1;
        modelAttempts += 1;
        providerAttempts.set(route.provider, (providerAttempts.get(route.provider) || 0) + 1);
        tracker.recordAttempt(route.provider, route.model);

        const attemptStart = Date.now();
        const streamCtrl = createAttemptSignal(attemptTimeout, externalSignal);
        let iterator = null;

        try {
          const client = keyPool.getOpenAIClient(slot);
          const requestBody = {
            model: route.model,
            messages,
            stream: true,
          };
          if (temperature !== undefined) requestBody.temperature = temperature;
          if (maxTokens !== undefined) requestBody.max_tokens = maxTokens;

          const upstreamStream = await client.chat.completions.create(requestBody, {
            signal: streamCtrl.signal,
          });
          iterator = upstreamStream[Symbol.asyncIterator]();
          const firstStep = await iterator.next();

          // First token (or immediate empty completion) arrived — commit to this route
          const ttftMs = Date.now() - attemptStart;
          const hopCounts = tracker.counts();
          logSuccess({
            task,
            provider: route.provider,
            keySlot: slot.id,
            model: route.model,
            latencyMs: ttftMs,
            totalLatencyMs: Date.now() - overallStart,
            ttftMs,
            attempts: attempt,
            fallbackDepth: tracker.depth(),
            failoverUsed: attempt > 1,
            ...hopCounts,
            usage: firstStep?.value?.usage || null,
            stream: true,
            requestId: reqId,
          });

          // Mark handedOff so outer finally does NOT release lease/admission prematurely
          handedOff = true;
          let streamCleaned = false;
          const cleanupStream = () => {
            if (streamCleaned) return;
            streamCleaned = true;
            streamCtrl.cleanup();
            try {
              iterator?.return?.().catch?.(() => {});
            } catch {
              // ignore iterator cleanup errors
            }
            lease.release();
            releaseAdmission?.();
            logStreamComplete({ streamDurationMs: Date.now() - attemptStart });
          };

          const nextIdleMs = () =>
            Math.max(0, Math.min(effectiveIdleMs, fullStreamDeadlineAt - Date.now()));

          if (!firstStep.done) {
            streamCtrl.resetTimer(nextIdleMs());
          }

          async function* combinedStream() {
            try {
              if (!firstStep.done && firstStep.value) {
                yield firstStep.value;
              }
              if (firstStep.done) {
                lease.succeed(ttftMs);
                return;
              }
              while (true) {
                if (isCallerAbort(externalSignal)) {
                  const cancelErr = createCancelError();
                  cancelErr.phase = "mid_stream";
                  throw cancelErr;
                }
                const remainingIdle = nextIdleMs();
                if (remainingIdle <= 0) {
                  const dlErr = new Error(`AI stream deadline (${effectiveStreamDeadlineMs}ms) exceeded.`);
                  dlErr.code = "AI_STREAM_INTERRUPTED";
                  dlErr.phase = "mid_stream";
                  throw dlErr;
                }
                streamCtrl.resetTimer(remainingIdle);
                const next = await iterator.next();
                if (next.done) {
                  lease.succeed(ttftMs);
                  break;
                }
                yield next.value;
              }
            } catch (streamErr) {
              if (isCallerAbort(externalSignal) || streamErr?.code === "AI_CANCELLED") {
                lease.release();
                const cancelErr = createCancelError();
                cancelErr.phase = "mid_stream";
                throw cancelErr;
              }
              const midClass = classifyAIError(streamErr, slot.globalBreaker.consecutiveFailures + 1);
              lease.fail(midClass);
              const wrapped = new Error(sanitizeErrorMessage(streamErr?.message || "Stream interrupted"));
              wrapped.code = "AI_STREAM_INTERRUPTED";
              wrapped.phase = "mid_stream";
              wrapped.errorKind = midClass.kind;
              throw wrapped;
            } finally {
              cleanupStream();
            }
          }

          return {
            stream: combinedStream(),
            provider: route.provider,
            keySlot: slot.id,
            model: route.model,
            latencyMs: ttftMs,
            ttftMs,
            attempts: attempt,
            fallbackDepth: tracker.depth(),
            failoverUsed: attempt > 1,
            abort: () => {
              streamCtrl.controller.abort(createCancelError());
              cleanupStream();
            },
          };
        } catch (error) {
          streamCtrl.cleanup();
          try {
            iterator?.return?.().catch?.(() => {});
          } catch {
            // ignore
          }
          const latencyMs = Date.now() - attemptStart;
          const callerAborted = isCallerAbort(externalSignal) && !streamCtrl.wasTimedOut();
          const classification = classifyAIError(error, slot.globalBreaker.consecutiveFailures + 1, {
            callerAborted,
          });
          const action = normalizeAction(classification);
          lastError = error;
          lastClassification = classification;

          lease.fail(classification);

          if (classification.kind === "cancelled") {
            logCancelled({ task, totalAttempts: attempt, latencyMs: Date.now() - overallStart, requestId: reqId });
            throw createCancelError();
          }

          logAttemptFailure({
            task,
            provider: route.provider,
            keySlot: slot.id,
            model: route.model,
            latencyMs,
            attempt,
            errorKind: classification.kind,
            status: classification.status,
            cooldownMs: classification.cooldownMs,
            message: classification.message,
            action,
            requestId: reqId,
          });

          if (classification.failFast) throw error;
          if (classification.skipModel) break;
        } finally {
          if (!handedOff) lease.release();
        }
      }
    }

    const hopCounts = tracker.counts();
    logExhausted({
      task,
      totalAttempts: attempt,
      latencyMs: Date.now() - overallStart,
      lastErrorKind: lastClassification?.kind || "no_healthy_keys",
      lastMessage: lastError
        ? sanitizeErrorMessage(lastError.message)
        : "No healthy streaming AI API keys available.",
      ...hopCounts,
      requestId: reqId,
    });

    if (lastError) throw lastError;

    const err = new Error(
      `No healthy streaming AI API keys available for task "${task}". Configure API_KEY_1..5_GEMINI or API_KEY_1..5_GROQ.`,
    );
    err.status = 503;
    err.code = "NO_HEALTHY_AI_KEYS";
    throw err;
  } finally {
    if (!handedOff) releaseAdmission?.();
  }
}

/**
 * Executes a native @google/genai request across healthy Gemini keys/models,
 * with abortSignal propagation, deadline budgets, admission control, and Groq fallback.
 */
async function generateNativeGemini({
  task = "contract",
  routes,
  routeOverrides,
  contents,
  config,
  fallbackMessages,
  fallbackMaxTokens,
  fallbackTemperature = 0.1,
  fallbackResponseFormat = { type: "json_object" },
  timeoutMs,
  deadlineMs,
  maxAttempts,
  maxAttemptsPerModel,
  signal: externalSignal = null,
  tenantId = null,
  requestId = null,
  suppressPoolCooldown = false,
}) {
  if (draining) throw createDrainingError();
  if (externalSignal?.aborted) throw createCancelError();

  const cfg = getConfig();
  const reqId = generateRequestId(requestId);
  const overallStart = Date.now();
  const effectiveDeadlineMs = deadlineMs ?? getTaskDefaultDeadlineMs(task);
  const deadlineAt = overallStart + effectiveDeadlineMs;
  const perAttemptMs = timeoutMs ?? cfg.timeouts.longReasoning;
  const effectiveMaxAttempts = maxAttempts ?? cfg.budgets.maxAttempts;
  const effectiveMaxPerModel = maxAttemptsPerModel ?? cfg.budgets.maxAttemptsPerModel;

  const baseRoutes = routes || buildTaskRoutes(task, routeOverrides);
  const geminiRoutes = filterRoutesByCapabilities(
    baseRoutes.filter((r) => r.provider === PROVIDERS.GEMINI),
    { requiresResponseSchema: Boolean(config?.responseSchema) },
  );
  const groqRoutes = baseRoutes.filter((r) => r.provider === PROVIDERS.GROQ);

  let releaseAdmission;
  try {
    releaseAdmission = await admission.acquire({
      task,
      tenantId,
      signal: externalSignal,
      queueTimeoutMs: Math.min(cfg.concurrency.queueTimeoutMs, Math.max(100, deadlineAt - Date.now())),
    });
  } catch (err) {
    if (err.code === "AI_CANCELLED") {
      logCancelled({ task, latencyMs: Date.now() - overallStart, requestId: reqId });
    } else if (err.code === "AI_OVERLOADED") {
      logOverloaded({ task, message: err.message, requestId: reqId });
    }
    throw err;
  }

  const tracker = makeFailoverTracker();
  let attempt = 0;
  let lastError = null;
  let lastClassification = null;
  let releasedBeforeFallback = false;

  try {
    for (const route of geminiRoutes) {
      if (attempt >= effectiveMaxAttempts) break;
      const candidates = keyPool.pickCandidates(PROVIDERS.GEMINI, route.model);
      if (candidates.length === 0) continue;

      let modelAttempts = 0;
      for (const slot of candidates) {
        if (attempt >= effectiveMaxAttempts || modelAttempts >= effectiveMaxPerModel) break;
        if (isCallerAbort(externalSignal)) {
          logCancelled({ task, totalAttempts: attempt, latencyMs: Date.now() - overallStart, requestId: reqId });
          throw createCancelError();
        }

        const attemptTimeout = computeBudgetedTimeout(perAttemptMs, deadlineAt, cfg.budgets.minAttemptBudgetMs);
        if (attemptTimeout === 0) break;

        const lease = keyPool.acquireAttemptLease(slot, route.model);
        if (!lease) continue;

        attempt += 1;
        modelAttempts += 1;
        tracker.recordAttempt(PROVIDERS.GEMINI, route.model);

        const attemptStart = Date.now();
        const attemptCtrl = createAttemptSignal(attemptTimeout, externalSignal);

        try {
          const ai = keyPool.getNativeGeminiClient(slot);
          const mergedConfig = config ? { ...config, abortSignal: attemptCtrl.signal } : { abortSignal: attemptCtrl.signal };

          const response = await Promise.race([
            ai.models.generateContent({
              model: route.model,
              contents,
              config: mergedConfig,
            }),
            new Promise((_, reject) => {
              attemptCtrl.signal.addEventListener(
                "abort",
                () => {
                  reject(attemptCtrl.signal.reason || new Error("Aborted"));
                },
                { once: true },
              );
            }),
          ]);

          const latencyMs = Date.now() - attemptStart;
          const usage = response?.usageMetadata || null;

          lease.succeed(latencyMs);
          const hopCounts = tracker.counts();
          logSuccess({
            task,
            provider: PROVIDERS.GEMINI,
            keySlot: slot.id,
            model: route.model,
            latencyMs,
            totalLatencyMs: Date.now() - overallStart,
            attempts: attempt,
            fallbackDepth: tracker.depth(),
            failoverUsed: attempt > 1,
            ...hopCounts,
            usage,
            stream: false,
            requestId: reqId,
          });

          return {
            response,
            text: response?.text || "",
            usage,
            provider: PROVIDERS.GEMINI,
            keySlot: slot.id,
            model: route.model,
            latencyMs,
            attempts: attempt,
            fallbackDepth: tracker.depth(),
            failoverUsed: attempt > 1,
          };
        } catch (error) {
          const latencyMs = Date.now() - attemptStart;
          const callerAborted = isCallerAbort(externalSignal) && !attemptCtrl.wasTimedOut();
          const classification = classifyAIError(error, slot.globalBreaker.consecutiveFailures + 1, {
            callerAborted,
          });
          const action = suppressPoolCooldown ? "skip_isolated" : normalizeAction(classification);
          lastError = error;
          lastClassification = classification;

          if (!suppressPoolCooldown) {
            lease.fail(classification);
          }

          if (classification.kind === "cancelled") {
            logCancelled({ task, totalAttempts: attempt, latencyMs: Date.now() - overallStart, requestId: reqId });
            throw createCancelError();
          }

          logAttemptFailure({
            task,
            provider: PROVIDERS.GEMINI,
            keySlot: slot.id,
            model: route.model,
            latencyMs,
            attempt,
            errorKind: classification.kind,
            status: classification.status,
            cooldownMs: classification.cooldownMs,
            message: classification.message,
            action,
            requestId: reqId,
          });

          if (classification.failFast) throw error;
          if (classification.skipModel) break;
        } finally {
          attemptCtrl.cleanup();
          lease.release();
        }
      }
    }

    // Release admission slot before delegating to generateChatCompletion (avoids self-deadlock on globalMax=1!)
    releaseAdmission();
    releasedBeforeFallback = true;

    const remainingMs = deadlineAt - Date.now();
    if (fallbackMessages && groqRoutes.length > 0 && remainingMs >= cfg.budgets.minAttemptBudgetMs) {
      const groqRes = await generateChatCompletion({
        task,
        routes: groqRoutes,
        messages: fallbackMessages,
        temperature: fallbackTemperature,
        maxTokens: fallbackMaxTokens,
        responseFormat: fallbackResponseFormat,
        timeoutMs: Math.min(perAttemptMs, remainingMs),
        deadlineMs: remainingMs,
        signal: externalSignal,
        tenantId,
        requestId: reqId,
      });

      return {
        response: groqRes.response,
        text: groqRes.content,
        usage: groqRes.usage,
        provider: groqRes.provider,
        keySlot: groqRes.keySlot,
        model: groqRes.model,
        latencyMs: groqRes.latencyMs,
        attempts: attempt + groqRes.attempts,
        fallbackDepth: tracker.depth() + 1 + groqRes.fallbackDepth,
        failoverUsed: true,
      };
    }

    const hopCounts = tracker.counts();
    logExhausted({
      task,
      totalAttempts: attempt,
      latencyMs: Date.now() - overallStart,
      lastErrorKind: lastClassification?.kind || "no_healthy_keys",
      lastMessage: lastError
        ? sanitizeErrorMessage(lastError.message)
        : "No healthy Gemini or Groq API keys available.",
      ...hopCounts,
      requestId: reqId,
    });

    if (lastError) throw lastError;

    const err = new Error(
      `No healthy AI API keys available for task "${task}". Configure API_KEY_1..5_GEMINI or API_KEY_1..5_GROQ.`,
    );
    err.status = 503;
    err.code = "NO_HEALTHY_AI_KEYS";
    throw err;
  } finally {
    if (!releasedBeforeFallback) releaseAdmission?.();
  }
}

function getAIHealthSnapshot() {
  const pool = keyPool.getSnapshot();
  const admissionSnap = admission.snapshot();
  const audit = getAuditStats();
  return {
    draining,
    activeRequests: activeControllers.size,
    pool,
    admission: admissionSnap,
    audit,
  };
}

function getPrometheusMetrics() {
  return formatPrometheus(keyPool.getSnapshot(), admission.snapshot());
}

function attachRedisSync(redisClient) {
  return keyPool.attachRedisSync(redisClient);
}

async function shutdownAI() {
  draining = true;
  for (const controller of activeControllers) {
    controller.abort(createDrainingError());
  }
  activeControllers.clear();
  await keyPool.detachRedisSync();
}

function resetAIRouterForTests(env = process.env) {
  draining = false;
  activeControllers.clear();
  admission.reset();
  keyPool.reload(env);
  resetAuditStats();
}

module.exports = {
  generateChatCompletion,
  streamChatCompletion,
  generateNativeGemini,
  getAIHealthSnapshot,
  getPrometheusMetrics,
  validateAIConfig,
  attachRedisSync,
  shutdownAI,
  resetAIRouterForTests,
  buildTaskRoutes,
  filterRoutesByCapabilities,
  PROVIDERS,
  keyPool,
  admission,
};
