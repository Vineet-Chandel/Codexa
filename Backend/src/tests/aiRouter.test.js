const mockOpenAICreate = jest.fn();

jest.mock("openai", () => {
  return jest.fn().mockImplementation(({ apiKey, baseURL, maxRetries }) => ({
    apiKey,
    baseURL,
    maxRetries,
    chat: {
      completions: {
        create: (body, opts) => mockOpenAICreate(apiKey, baseURL, body, opts),
      },
    },
  }));
});

const {
  loadProviderKeys,
  buildTaskRoutes,
  validateAIConfig,
  fingerprintKey,
  PROVIDERS,
} = require("../services/ai/aiConfig");
const { classifyAIError, sanitizeErrorMessage, extractRetryAfterMs } = require("../services/ai/aiErrorClassifier");
const { CircuitBreaker, STATES } = require("../services/ai/aiCircuitBreaker");
const {
  generateChatCompletion,
  streamChatCompletion,
  resetAIRouterForTests,
  getAIHealthSnapshot,
  getPrometheusMetrics,
  shutdownAI,
  keyPool,
  admission,
} = require("../services/ai/aiRouter");

describe("Centralized AI Router — Production Hardening Suite", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("1. Configuration, validation & HMAC fingerprinting", () => {
    it("loads API_KEY_1..5_GEMINI and API_KEY_1..5_GROQ with dedup and legacy fallback", () => {
      const env = {
        API_KEY_1_GEMINI: "gem-1",
        API_KEY_2_GEMINI: "gem-2",
        API_KEY_3_GEMINI: "gem-1", // duplicate ignored
        API_KEY_5_GEMINI: "gem-5",
        GEMINI_CHAT_API_KEY: "gem-2", // duplicate ignored
        GEMINI_VERIFICATION_ENGINE_API_KEY: "gem-legacy",
        API_KEY_1_GROQ: "groq-1",
        API_KEY_2_GROQ: "groq-2",
        GROQ_DESCRIPTION_API_KEY: "groq-legacy",
      };

      const gem = loadProviderKeys(PROVIDERS.GEMINI, env);
      expect(gem.slots.map((s) => s.id)).toEqual(["GEMINI#1", "GEMINI#2", "GEMINI#5", "GEMINI#L1"]);
      expect(gem.usedLegacyVars).toEqual(["GEMINI_VERIFICATION_ENGINE_API_KEY"]);
      expect(gem.duplicateVars).toEqual(["API_KEY_3_GEMINI", "GEMINI_CHAT_API_KEY"]);

      const groq = loadProviderKeys(PROVIDERS.GROQ, env);
      expect(groq.slots.map((s) => s.id)).toEqual(["GROQ#1", "GROQ#2", "GROQ#L1"]);
      expect(groq.usedLegacyVars).toEqual(["GROQ_DESCRIPTION_API_KEY"]);
    });

    it("orders all Gemini routes before Groq fallback routes for every task", () => {
      const tasks = [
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
      ];

      for (const task of tasks) {
        const routes = buildTaskRoutes(task);
        expect(routes[0].provider).toBe(PROVIDERS.GEMINI);
        let seenGroq = false;
        for (const route of routes) {
          if (route.provider === PROVIDERS.GROQ) seenGroq = true;
          else expect(seenGroq).toBe(false);
        }
        expect(seenGroq).toBe(true);
      }
    });

    it("produces distinct HMAC fingerprints for different secrets and warns in production", () => {
      const fpA = fingerprintKey("secret-key", "secret-A");
      const fpB = fingerprintKey("secret-key", "secret-B");
      expect(fpA).not.toBe(fpB);

      const check = validateAIConfig({
        NODE_ENV: "production",
        API_KEY_1_GEMINI: "gem-1",
      });
      expect(check.ok).toBe(true);
      expect(check.warnings.some((w) => w.includes("AI_FINGERPRINT_SECRET"))).toBe(true);
      expect(check.warnings.some((w) => w.includes("No Groq API keys"))).toBe(true);
    });
  });

  describe("2. Error classification & secret sanitization", () => {
    it("redacts Gemini, Groq, OpenAI, Bearer, header, and query-param secrets", () => {
      const leaked =
        "Err AIzaSyDUMMY1234567890 gsk_abcd1234567890 sk-xyz1234567890 Bearer tok_123456 https://x.test?key=mysecret&a=1 api_key=abc999";
      const safe = sanitizeErrorMessage(leaked);
      for (const raw of ["AIzaSyDUMMY1234567890", "gsk_abcd1234567890", "sk-xyz1234567890", "tok_123456", "mysecret", "abc999"]) {
        expect(safe).not.toContain(raw);
      }
      expect(safe).toContain("REDACTED");
    });

    it("distinguishes ambiguous 403/404, gRPC statuses, Retry-After, cancellation, and invalid output", () => {
      expect(classifyAIError({ status: 429, message: "Too many requests" }).kind).toBe("rate_limit");
      expect(classifyAIError({ status: 429, message: "exceeded your current quota" }).kind).toBe("quota_exhausted");
      expect(classifyAIError({ status: 401, message: "API_KEY_INVALID" }).scope).toBe("key_global");
      expect(classifyAIError({ status: 403, message: "API key suspended" }).kind).toBe("auth");
      expect(classifyAIError({ status: 403, message: "Region not enabled for model" }).kind).toBe("permission_denied");
      expect(classifyAIError({ status: 403, message: "Content filter safety block" }).failFast).toBe(true);
      expect(classifyAIError({ status: 404, message: "Model gemini-old not found" }).kind).toBe("model_not_found");
      expect(classifyAIError({ status: 404, message: "Route /v9/nope missing" }).scope).toBe("none");
      expect(classifyAIError({ status: 413, message: "context length exceeded" }).skipModel).toBe(true);
      expect(classifyAIError({ status: 529, message: "Overloaded" }).kind).toBe("provider_outage");
      expect(classifyAIError({ error: { status: "RESOURCE_EXHAUSTED", message: "rate limit" } }).kind).toBe("rate_limit");
      expect(classifyAIError({ name: "AbortError", message: "timed out" }).kind).toBe("timeout");
      expect(classifyAIError({ status: 400, message: "invalid temperature" }).failFast).toBe(true);
      expect(classifyAIError({ name: "AIParseError", message: "bad json" }).scope).toBe("none");
      expect(classifyAIError(new Error("aborted"), 1, { callerAborted: true }).kind).toBe("cancelled");

      expect(extractRetryAfterMs({ headers: { "retry-after": "12" } })).toBe(12_000);
      expect(extractRetryAfterMs({ error: { details: [{ retryDelay: "7.5s" }] } })).toBe(7_500);
    });
  });

  describe("3. Circuit breaker state machine (CLOSED / OPEN / HALF_OPEN)", () => {
    it("allows exactly one HALF_OPEN probe and rejects stale remote versions", () => {
      const cb = new CircuitBreaker("test", 5_000);
      expect(cb.canAttempt(1000)).toEqual({ allowed: true, isProbe: false });

      const tripped = cb.tripOpen(10_000, "rate_limit", 1000);
      expect(tripped.state).toBe(STATES.OPEN);
      expect(cb.canAttempt(5_000)).toEqual({ allowed: false, isProbe: false });

      // After cooldown expires: single probe granted, second concurrent caller blocked
      expect(cb.canAttempt(12_000)).toEqual({ allowed: true, isProbe: true });
      expect(cb.canAttempt(12_001)).toEqual({ allowed: false, isProbe: false });

      // Lease expiration safety allows another probe if previous hung/crashed
      expect(cb.canAttempt(18_000)).toEqual({ allowed: true, isProbe: true });

      // Recovery restores CLOSED
      expect(cb.recordSuccess(18_100).recovered).toBe(true);
      expect(cb.getEffectiveState(18_200)).toBe(STATES.CLOSED);

      // Stale remote event rejected
      expect(cb.applyRemote({ state: STATES.OPEN, openUntil: 99_999, version: tripped.version, updatedAt: 1000 }, 18_200)).toBe(false);
    });
  });

  describe("4. Weighted least-connections, failover & retry budgets", () => {
    it("rotates on 429 immediately, quarantines cooled key, and falls back Gemini -> Groq", async () => {
      resetAIRouterForTests({
        API_KEY_1_GEMINI: "gem-1",
        API_KEY_2_GEMINI: "gem-2",
        API_KEY_1_GROQ: "groq-1",
      });

      mockOpenAICreate.mockImplementation(async (apiKey) => {
        if (apiKey.startsWith("gem-")) {
          const err = new Error("RESOURCE_EXHAUSTED");
          err.status = 429;
          throw err;
        }
        return { choices: [{ message: { content: "served-by-groq" } }], usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 } };
      });

      const res = await generateChatCompletion({
        task: "contract",
        routes: [
          { provider: "gemini", model: "gemini-2.5-flash" },
          { provider: "groq", model: "llama-3.3-70b-versatile" },
        ],
        messages: [{ role: "user", content: "contract" }],
      });

      expect(res.provider).toBe("groq");
      expect(res.keySlot).toBe("GROQ#1");
      expect(res.attempts).toBe(3);

      const snap = getAIHealthSnapshot();
      expect(snap.pool.providers.gemini[0].breaker.state).toBe(STATES.CLOSED);
      expect(snap.pool.providers.gemini[0].modelBreakers["gemini-2.5-flash"].state).toBe(STATES.OPEN);
      expect(snap.audit.providerFailovers).toBe(1);
    });

    it("skips remaining keys for a missing model (404) immediately and fails fast on 400", async () => {
      resetAIRouterForTests({
        API_KEY_1_GEMINI: "gem-1",
        API_KEY_2_GEMINI: "gem-2",
        API_KEY_3_GEMINI: "gem-3",
      });

      mockOpenAICreate.mockImplementation(async (_k, _u, body) => {
        if (body.model === "dead-model") {
          const err = new Error("Model dead-model not found");
          err.status = 404;
          throw err;
        }
        return { choices: [{ message: { content: "ok" } }] };
      });

      const res = await generateChatCompletion({
        task: "chat",
        routes: [
          { provider: "gemini", model: "dead-model" },
          { provider: "gemini", model: "gemini-2.5-flash" },
        ],
        messages: [{ role: "user", content: "hi" }],
      });
      expect(res.model).toBe("gemini-2.5-flash");
      expect(mockOpenAICreate).toHaveBeenCalledTimes(2);

      mockOpenAICreate.mockClear();
      const badErr = new Error("invalid request parameter");
      badErr.status = 400;
      mockOpenAICreate.mockRejectedValue(badErr);

      await expect(
        generateChatCompletion({
          task: "chat",
          routes: [{ provider: "gemini", model: "gemini-2.5-flash" }],
          messages: [{ role: "user", content: "hi" }],
        }),
      ).rejects.toThrow("invalid request parameter");
      expect(mockOpenAICreate).toHaveBeenCalledTimes(1);
    });

    it("enforces maxAttempts and deadline budgets", async () => {
      resetAIRouterForTests({
        API_KEY_1_GEMINI: "gem-1",
        API_KEY_2_GEMINI: "gem-2",
        API_KEY_3_GEMINI: "gem-3",
        API_KEY_1_GROQ: "groq-1",
      });

      mockOpenAICreate.mockImplementation(async () => {
        const e = new Error("Rate limit");
        e.status = 429;
        throw e;
      });

      await expect(
        generateChatCompletion({
          task: "chat",
          maxAttempts: 2,
          messages: [{ role: "user", content: "hi" }],
        }),
      ).rejects.toThrow();
      expect(mockOpenAICreate).toHaveBeenCalledTimes(2);

      // Expired deadline aborts failover immediately
      resetAIRouterForTests({ API_KEY_1_GEMINI: "gem-1", API_KEY_2_GEMINI: "gem-2" });
      mockOpenAICreate.mockClear();
      mockOpenAICreate.mockImplementation(async () => {
        await new Promise((r) => setTimeout(r, 80));
        const e = new Error("slow 503");
        e.status = 503;
        throw e;
      });

      await expect(
        generateChatCompletion({
          task: "chat",
          deadlineMs: 300,
          timeoutMs: 200,
          messages: [{ role: "user", content: "hi" }],
        }),
      ).rejects.toThrow();
      expect(mockOpenAICreate.mock.calls.length).toBeLessThanOrEqual(2);
    });

    it("does not blame the API key on invalid_output parse failures", async () => {
      resetAIRouterForTests({
        API_KEY_1_GEMINI: "gem-1",
        API_KEY_2_GEMINI: "gem-2",
      });

      mockOpenAICreate.mockImplementation(async (apiKey) => ({
        choices: [{ message: { content: apiKey === "gem-1" ? "not-json" : '{"ok":true}' } }],
      }));

      const res = await generateChatCompletion({
        task: "chat",
        routes: [{ provider: "gemini", model: "gemini-2.5-flash" }],
        messages: [{ role: "user", content: "hi" }],
        parseResult: (text) => {
          try {
            return JSON.parse(text);
          } catch {
            const err = new Error("Invalid JSON");
            err.name = "AIParseError";
            throw err;
          }
        },
      });

      expect(res.parsed).toEqual({ ok: true });
      const gem1 = keyPool.pools.gemini.find((s) => s.id === "GEMINI#1");
      expect(gem1.globalBreaker.state).toBe(STATES.CLOSED);
      expect(gem1.totalErrors).toBe(0);
    });
  });

  describe("5. Admission control & high-concurrency stress", () => {
    it("prioritizes interactive tasks over background and rejects overflow cleanly", async () => {
      resetAIRouterForTests({
        API_KEY_1_GEMINI: "gem-1",
        AI_MAX_CONCURRENT_GLOBAL: "2",
        AI_INTERACTIVE_HEADROOM: "1",
        AI_ADMISSION_QUEUE_MAX: "0",
      });

      const release1 = await admission.acquire({ task: "contract" }); // background uses 1/1
      await expect(admission.acquire({ task: "contract" })).rejects.toMatchObject({ code: "AI_OVERLOADED" });
      const releaseChat = await admission.acquire({ task: "chat" }); // interactive uses reserved headroom!
      releaseChat();
      release1();
      expect(admission.snapshot().globalActive).toBe(0);
    });

    it("handles 200 concurrent requests with random 429s and leaks zero slots", async () => {
      resetAIRouterForTests({
        API_KEY_1_GEMINI: "gem-1",
        API_KEY_2_GEMINI: "gem-2",
        API_KEY_3_GEMINI: "gem-3",
        API_KEY_4_GEMINI: "gem-4",
        API_KEY_5_GEMINI: "gem-5",
        API_KEY_1_GROQ: "groq-1",
        AI_MAX_CONCURRENT_GLOBAL: "200",
        AI_MAX_CONCURRENT_PER_TASK: "200",
        AI_MAX_CONCURRENT_PER_PROVIDER: "200",
        AI_MAX_CONCURRENT_PER_MODEL: "200",
        AI_MAX_CONCURRENT_PER_KEY: "100",
      });

      let calls = 0;
      mockOpenAICreate.mockImplementation(async () => {
        calls += 1;
        await new Promise((r) => setTimeout(r, 2));
        if (calls % 7 === 0) {
          const e = new Error("rate limit");
          e.status = 429;
          throw e;
        }
        return { choices: [{ message: { content: "ok" } }], usage: { total_tokens: 5 } };
      });

      const results = await Promise.all(
        Array.from({ length: 200 }, () =>
          generateChatCompletion({ task: "chat", messages: [{ role: "user", content: "stress" }] }),
        ),
      );
      expect(results).toHaveLength(200);

      const snap = getAIHealthSnapshot();
      expect(snap.admission.globalActive).toBe(0);
      for (const s of [...keyPool.pools.gemini, ...keyPool.pools.groq]) {
        expect(s.inFlight).toBe(0);
      }
    });
  });

  describe("6. Production-safe streaming & shutdown", () => {
    it("fails over cleanly before first chunk", async () => {
      resetAIRouterForTests({ API_KEY_1_GEMINI: "gem-1", API_KEY_1_GROQ: "groq-1" });
      mockOpenAICreate.mockImplementation(async (apiKey) => {
        if (apiKey === "gem-1") {
          const err = new Error("Rate limit");
          err.status = 429;
          throw err;
        }
        return (async function* () {
          yield { choices: [{ delta: { content: "Hello " } }] };
          yield { choices: [{ delta: { content: "Codexa!" } }] };
        })();
      });

      const res = await streamChatCompletion({
        task: "chat",
        routes: [
          { provider: "gemini", model: "gemini-2.5-flash" },
          { provider: "groq", model: "llama-3.3-70b-versatile" },
        ],
        messages: [{ role: "user", content: "hi" }],
      });

      let full = "";
      for await (const chunk of res.stream) {
        full += chunk.choices?.[0]?.delta?.content || "";
      }
      expect(res.provider).toBe("groq");
      expect(full).toBe("Hello Codexa!");
      expect(admission.snapshot().globalActive).toBe(0);
      expect(keyPool.pools.groq[0].inFlight).toBe(0);
    });

    it("does not restart on mid-stream failure and cleans up in-flight slots", async () => {
      resetAIRouterForTests({ API_KEY_1_GEMINI: "gem-1", API_KEY_1_GROQ: "groq-1" });
      mockOpenAICreate.mockImplementation(async () =>
        (async function* () {
          yield { choices: [{ delta: { content: "Partial " } }] };
          throw new Error("upstream socket reset");
        })(),
      );

      const res = await streamChatCompletion({
        task: "chat",
        routes: [
          { provider: "gemini", model: "gemini-2.5-flash" },
          { provider: "groq", model: "llama-3.3-70b-versatile" },
        ],
        messages: [{ role: "user", content: "hi" }],
      });

      const iter = res.stream[Symbol.asyncIterator]();
      expect((await iter.next()).value.choices[0].delta.content).toBe("Partial ");
      await expect(iter.next()).rejects.toMatchObject({
        code: "AI_STREAM_INTERRUPTED",
        phase: "mid_stream",
      });
      // Only called once — never restarted onto Groq!
      expect(mockOpenAICreate).toHaveBeenCalledTimes(1);
      expect(admission.snapshot().globalActive).toBe(0);
      expect(keyPool.pools.gemini[0].inFlight).toBe(0);
    });

    it("exports bounded-label Prometheus metrics with zero secret leakage", () => {
      resetAIRouterForTests({ API_KEY_1_GEMINI: "AIzaSUPERSECRETKEY12345" });
      const prom = getPrometheusMetrics();
      expect(prom).toContain("codexa_ai_requests_total");
      expect(prom).toContain("codexa_ai_keys_healthy");
      expect(prom).not.toContain("AIzaSUPERSECRETKEY12345");
      expect(prom).not.toContain("fingerprint");
      expect(prom).not.toContain("user_id");
    });

    it("rejects new requests cleanly after graceful shutdownAI()", async () => {
      resetAIRouterForTests({ API_KEY_1_GEMINI: "gem-1" });
      await shutdownAI();
      await expect(
        generateChatCompletion({ task: "chat", messages: [{ role: "user", content: "hi" }] }),
      ).rejects.toMatchObject({ code: "AI_DRAINING", status: 503 });
    });
  });
});
