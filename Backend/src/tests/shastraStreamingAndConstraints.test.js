const {
    SCHEMA_VERSION,
    extractRoadmapConstraints,
    validateStructuredResponse,
} = require("../services/shastra/responseSchemas");
const {
    normalizeStructuredResponse,
    auditProductionReadiness,
} = require("../services/shastra/responseNormalizer");
const {
    orchestrateShastraResponse,
    streamIntroAndStructuredJson,
} = require("../services/shastra/responseOrchestrator");
const {
    handleAIRequest,
    handleAICancel,
    handleAIResume,
    getAIStreamMetrics,
    activeStreams,
} = require("../Socket/Handlers/aiStreamHandler");

const EXACT_PROMPT =
    "Create a comprehensive 6-month roadmap for becoming a production-ready full-stack developer using JavaScript, React, Node.js, Express, PostgreSQL, Redis, Docker, and AWS. Divide it into logically ordered phases. For each phase, include learning objectives, topics, practical assignments, one milestone project, and estimated duration. Ensure the total timeline is exactly 6 months. Do not create nested phases or repeat topics.";

function makeSixPhaseFullStackRoadmap(overrides = {}) {
    return {
        schemaVersion: SCHEMA_VERSION,
        type: "roadmap",
        title: "Production-Ready Full-Stack Developer Roadmap",
        summary: "A 6-month (24-week) structured path across JavaScript, React, Node.js, Express, PostgreSQL, Redis, Docker, and AWS.",
        overview: {
            goal: "Become a production-ready full-stack developer",
            level: "intermediate",
            prerequisites: ["Basic HTML/CSS", "Git basics"],
            weeklyCommitmentHours: 18,
            estimatedDuration: { value: 24, unit: "weeks" },
        },
        phases: [
            {
                id: "phase-1",
                number: 1,
                title: "Advanced JavaScript and TypeScript",
                durationWeeks: 4,
                objective: "Master modern JS runtime mechanics and static typing.",
                learningOutcomes: {
                    understand: ["Event loop, closures, async/await, TypeScript types"],
                    canBuild: ["Typed async CLI & data utility libraries"],
                    practicalWork: ["Build typed async task runner with unit tests"],
                    evaluation: "Pass strict TS typecheck and unit test suite",
                },
                modules: [{
                    id: "mod-1",
                    title: "JavaScript Runtime & TypeScript",
                    description: "Deep dive into async patterns and static typing.",
                    topics: [
                        { id: "t-1-1", title: "Event loop and async/await", description: "Promises and microtasks" },
                        { id: "t-1-2", title: "TypeScript generics and narrowing", description: "Type-safe APIs" },
                        { id: "t-1-3", title: "Unit testing with Jest", description: "Assertions, mocks, and edge cases" },
                    ],
                    practicalExercises: ["Write unit tests for an async retry queue using Jest"],
                }],
                milestone: "Build a typed CLI task manager with Jest unit testing.",
                completionCriteria: "All unit tests pass with strict TypeScript compilation.",
            },
            {
                id: "phase-2",
                number: 2,
                title: "React and Frontend Engineering",
                durationWeeks: 4,
                objective: "Build accessible, state-driven React applications.",
                learningOutcomes: {
                    understand: ["Hooks, routing, form validation, accessibility"],
                    canBuild: ["Responsive SPA dashboards"],
                    practicalWork: ["Create SPA with Playwright E2E flows"],
                    evaluation: "Green Playwright end-to-end test run",
                },
                modules: [{
                    id: "mod-2",
                    title: "React Architecture & UI Engineering",
                    description: "Component patterns, hooks, and routing.",
                    topics: [
                        { id: "t-2-1", title: "React hooks and state architecture", description: "Reusable hooks" },
                        { id: "t-2-2", title: "Client routing and accessible forms", description: "Protected routes" },
                    ],
                    practicalExercises: ["Build protected routes and accessible forms"],
                }],
                milestone: "Ship a React SPA with protected routing and form validation.",
                completionCriteria: "Lighthouse checks and client form tests pass.",
            },
            {
                id: "phase-3",
                number: 3,
                title: "Node.js and Express",
                durationWeeks: 4,
                objective: "Build secure REST APIs with authentication, docs, and logging.",
                learningOutcomes: {
                    understand: ["Middleware, JWT/RBAC auth, OpenAPI, structured logging"],
                    canBuild: ["Modular REST API services"],
                    practicalWork: ["Implement auth middleware, Swagger docs, and structured error tracking"],
                    evaluation: "Integration tests and OpenAPI schema validation pass",
                },
                modules: [{
                    id: "mod-3",
                    title: "Express APIs, Auth & Observability",
                    description: "API design, authentication, documentation, and error handling.",
                    topics: [
                        { id: "t-3-1", title: "Authentication and authorization with JWT and RBAC", description: "HTTP-only cookies" },
                        { id: "t-3-2", title: "API documentation with OpenAPI and Swagger", description: "Contract specs" },
                        { id: "t-3-3", title: "Structured logging and error tracking with Sentry", description: "Correlation IDs" },
                    ],
                    practicalExercises: ["Add JWT authentication, Swagger OpenAPI docs, and Sentry error tracking"],
                }],
                milestone: "Build a documented Express API with JWT auth, structured logging, and Sentry error tracking.",
                completionCriteria: "Auth, RBAC, and OpenAPI endpoint checks pass.",
            },
            {
                id: "phase-4",
                number: 4,
                title: "PostgreSQL and Redis",
                durationWeeks: 4,
                objective: "Design relational schemas, caching layers, and backup recovery.",
                learningOutcomes: {
                    understand: ["Normalization, indexing, Redis cache-aside, DB backups"],
                    canBuild: ["High-throughput persistent data layers"],
                    practicalWork: ["Benchmark queries and test PostgreSQL backup restore"],
                    evaluation: "Verified backup restore and cache hit ratio",
                },
                modules: [{
                    id: "mod-4",
                    title: "Relational Persistence & Caching",
                    description: "PostgreSQL modeling, Redis caching, and recovery.",
                    topics: [
                        { id: "t-4-1", title: "PostgreSQL schema design and indexing", description: "EXPLAIN ANALYZE" },
                        { id: "t-4-2", title: "Redis caching and rate limiting", description: "TTL strategies" },
                        { id: "t-4-3", title: "Database backup and point-in-time recovery", description: "pg_dump & restore" },
                    ],
                    practicalExercises: ["Run automated database backup and restore drill"],
                }],
                milestone: "Integrate PostgreSQL and Redis with verified database backup and restore drill.",
                completionCriteria: "Restore drill succeeds cleanly and Redis cache cuts read latency.",
            },
            {
                id: "phase-5",
                number: 5,
                title: "Testing and Docker",
                durationWeeks: 4,
                objective: "Guarantee quality via testing pyramid and containerization.",
                learningOutcomes: {
                    understand: ["Integration testing, E2E testing, load testing, Docker"],
                    canBuild: ["Reproducible multi-container test environments"],
                    practicalWork: ["Run k6 load tests, Playwright E2E, and Docker Compose"],
                    evaluation: "Zero failing integration/E2E tests in Docker Compose",
                },
                modules: [{
                    id: "mod-5",
                    title: "Automated Testing & Containerization",
                    description: "Integration, E2E, load testing, and multi-stage Docker builds.",
                    topics: [
                        { id: "t-5-1", title: "Integration testing with Supertest", description: "API + DB tests" },
                        { id: "t-5-2", title: "End-to-end testing with Playwright", description: "Critical flows" },
                        { id: "t-5-3", title: "Performance and load testing with k6", description: "p95 latency" },
                        { id: "t-5-4", title: "Docker multi-stage builds and Compose", description: "Isolated stack" },
                    ],
                    practicalExercises: ["Run integration testing, Playwright E2E testing, and k6 load test inside Docker Compose"],
                }],
                milestone: "Run full stack in Docker Compose passing integration, E2E, and k6 load tests.",
                completionCriteria: "All tests pass and k6 meets target error rate threshold.",
            },
            {
                id: "phase-6",
                number: 6,
                title: "AWS, CI/CD and Production Deployment",
                durationWeeks: 4,
                objective: "Ship securely to AWS with CI/CD, secrets management, monitoring, and rollback.",
                learningOutcomes: {
                    understand: ["AWS ECS/RDS, IAM, secrets management, CI/CD, rollback"],
                    canBuild: ["Automated production deployment pipelines"],
                    practicalWork: ["Configure GitHub Actions CI/CD, AWS Secrets Manager, CloudWatch monitoring, and rollback"],
                    evaluation: "Verified production deploy and tested rollback procedure",
                },
                modules: [{
                    id: "mod-6",
                    title: "AWS Operations & CI/CD Pipelines",
                    description: "Cloud provisioning, secrets, monitoring, and zero-downtime rollbacks.",
                    topics: [
                        { id: "t-6-1", title: "AWS ECS, RDS, and IAM least privilege", description: "Cloud infrastructure" },
                        { id: "t-6-2", title: "Secure secrets management with AWS Secrets Manager", description: "No committed secrets" },
                        { id: "t-6-3", title: "CI/CD automation with GitHub Actions", description: "Test & build gates" },
                        { id: "t-6-4", title: "Blue-green deployment and rollback with CloudWatch monitoring", description: "Safe releases" },
                    ],
                    practicalExercises: ["Deploy via GitHub Actions CI/CD using AWS Secrets Manager, CloudWatch monitoring, and execute a rollback drill"],
                }],
                milestone: "Deploy full-stack app to AWS with CI/CD, secrets management, monitoring, and verified rollback.",
                completionCriteria: "Rollback restores previous release without downtime.",
            },
        ],
        sources: [],
        ...overrides,
    };
}

function makeMockSocket(userId = "user-1") {
    const sent = [];
    return {
        userId,
        readyState: 1,
        sent,
        send(raw) {
            sent.push(JSON.parse(raw));
        },
    };
}

function makeMockModels(allowedConvoIds = new Set(["convo-1"])) {
    const saved = [];
    return {
        saved,
        ConversationModel: {
            async findOne({ _id, userId }) {
                return allowedConvoIds.has(`${userId}:${_id}`) || allowedConvoIds.has(String(_id))
                    ? { _id, userId, title: "Existing Chat", topic: "Roadmap" }
                    : null;
            },
            async findByIdAndUpdate() {
                return null;
            },
        },
        MessageModel: {
            async create(doc) {
                const record = { _id: `db_${saved.length + 1}`, ...doc };
                saved.push(record);
                return record;
            },
            find() {
                return {
                    sort() { return this; },
                    limit() { return this; },
                    select() { return this; },
                    async lean() { return []; },
                };
            },
        },
    };
}

describe("ShastraAI Roadmap Constraint Validation & Genuine WebSocket Streaming (Tests 1–10)", () => {
    afterEach(() => {
        activeStreams.clear();
    });

    // ── Test 1: Exact 6-month roadmap ────────────────────────────────────────
    test("1. Exact 6-month full-stack roadmap validates 24 weeks, AWS, all techs, assumptions & 12/12 readiness", () => {
        const constraints = extractRoadmapConstraints(EXACT_PROMPT);
        expect(constraints.requestedMonths).toBe(6);
        expect(constraints.requestedWeeks).toBe(24);
        expect(constraints.requiredTechnologies).toEqual(
            expect.arrayContaining(["JavaScript", "React", "Node.js", "Express", "PostgreSQL", "Redis", "Docker", "AWS"]),
        );
        expect(constraints.userProvidedWeeklyHours).toBeNull();
        expect(constraints.userProvidedLevel).toBeNull();

        const roadmap = makeSixPhaseFullStackRoadmap();
        const check = validateStructuredResponse(roadmap, { userConstraints: constraints });
        expect(check.valid).toBe(true);

        const norm = normalizeStructuredResponse(roadmap, { userConstraints: constraints });
        expect(norm.metrics).toEqual({
            phaseCount: 6,
            moduleCount: 6,
            topicCount: 19,
            milestoneCount: 6,
            totalDurationWeeks: 24,
            weeklyCommitmentHours: 18,
            totalEstimatedHours: 432,
        });
        expect(norm.productionReadiness.coveredCount).toBe(12);
        expect(norm.productionReadiness.partialCount).toBe(0);
        expect(norm.productionReadiness.notCoveredCount).toBe(0);
        // Unstated constraints explicitly tagged as assumptions!
        expect(norm.overview.weeklyHoursIsAssumed).toBe(true);
        expect(norm.overview.levelIsAssumed).toBe(true);
        expect(norm.overview.prerequisitesAreAssumed).toBe(true);
        expect(norm.overview.assumptions.length).toBeGreaterThanOrEqual(3);
    });

    // ── Test 2: Timeline inconsistency (21 weeks vs 24 weeks) ────────────────
    test("2. Rejects 21-week roadmap when 6 months (24 weeks) requested and repairs it", async () => {
        const constraints = extractRoadmapConstraints(EXACT_PROMPT);
        const bad21 = makeSixPhaseFullStackRoadmap();
        bad21.phases = bad21.phases.slice(0, 5).map((p, i) => ({ ...p, durationWeeks: i === 4 ? 5 : 4 }));
        bad21.overview.estimatedDuration = { value: 21, unit: "weeks" };

        const check = validateStructuredResponse(bad21, { userConstraints: constraints });
        expect(check.valid).toBe(false);
        expect(check.errors.some((e) => e.code === "TIMELINE_CONSTRAINT_MISMATCH")).toBe(true);

        let attempts = 0;
        const res = await orchestrateShastraResponse({
            message: EXACT_PROMPT,
            generateFn: async () => {
                attempts += 1;
                if (attempts === 1) return { content: JSON.stringify(bad21) };
                return { content: JSON.stringify(makeSixPhaseFullStackRoadmap()) };
            },
        });
        expect(attempts).toBe(2);
        expect(res.validation.valid).toBe(true);
        expect(res.validation.repaired).toBe(true);
        expect(res.structuredData.metrics.totalDurationWeeks).toBe(24);
    });

    // ── Test 3: Missing AWS detected & repaired ──────────────────────────────
    test("3. Detects missing AWS phase from curriculum and repairs into complete 6-phase roadmap", async () => {
        const constraints = extractRoadmapConstraints(EXACT_PROMPT);
        const noAws = makeSixPhaseFullStackRoadmap();
        // Remove AWS from actual phase 6 curriculum (even if AWS still appears in summary!)
        noAws.phases = noAws.phases.slice(0, 5);
        noAws.phases[4].durationWeeks = 8;

        const check = validateStructuredResponse(noAws, { userConstraints: constraints });
        expect(check.valid).toBe(false);
        expect(check.errors.some((e) => e.code === "MISSING_REQUIRED_TECH" && e.message.includes("AWS"))).toBe(true);

        let calls = 0;
        const res = await orchestrateShastraResponse({
            message: EXACT_PROMPT,
            generateFn: async () => {
                calls += 1;
                return { content: JSON.stringify(calls === 1 ? noAws : makeSixPhaseFullStackRoadmap()) };
            },
        });
        expect(calls).toBe(2);
        expect(res.validation.valid).toBe(true);
        expect(res.structuredData.phases).toHaveLength(6);
    });

    // ── Test 4: False coverage score rejected ────────────────────────────────
    test("4. Coverage registry ignores summary/checklist mentions and distinguishes partial vs covered", () => {
        const fakeClaimPhases = [
            {
                id: "phase-1",
                number: 1,
                title: "Basics",
                objective: "Learn JS",
                modules: [{
                    id: "m1",
                    title: "JS Core",
                    description: "Language basics",
                    topics: [
                        { id: "t1", title: "Unit testing concepts", description: "Theory only" }, // taught, NO practice!
                    ],
                    practicalExercises: [],
                }],
                milestone: "Build a calculator app",
                completionCriteria: "App runs in browser",
                learningOutcomes: { understand: [], canBuild: [], practicalWork: [], evaluation: "" },
            },
        ];

        // E2E testing, database backup, and load testing appear ONLY in summary — must NOT count as covered!
        const audit = auditProductionReadiness(
            "Production-Ready Full-Stack Roadmap",
            "Covers end-to-end testing, database backup and recovery, performance load testing, and AWS.",
            fakeClaimPhases,
        );

        const byKey = new Map(audit.registry.map((r) => [r.key, r]));
        expect(byKey.get("e2e_testing").status).toBe("not_covered");
        expect(byKey.get("db_backups").status).toBe("not_covered");
        expect(byKey.get("performance_testing").status).toBe("not_covered");
        expect(byKey.get("unit_testing").status).toBe("partially_covered");
        expect(audit.coveredCount).toBe(0);
        expect(audit.partialCount).toBe(1);
    });

    // ── Test 5: True progressive text streaming over WebSocket ───────────────
    test("5. First text delta reaches WebSocket client BEFORE upstream generation completes", async () => {
        const socket = makeMockSocket("u1");
        const models = makeMockModels(new Set(["u1:c1"]));
        let firstDeltaSeenWhileGenerating = false;
        let finishResolver;

        const origSend = socket.send.bind(socket);
        socket.send = (raw) => {
            origSend(raw);
            const ev = JSON.parse(raw);
            if (ev.type === "ai:stream:delta" && finishResolver) {
                firstDeltaSeenWhileGenerating = true;
                finishResolver();
                finishResolver = null;
            }
        };

        await handleAIRequest(
            socket,
            { requestId: "req-stream-1", conversationId: "c1", prompt: "What is Redis?" },
            {
                ...models,
                skipTeamLookup: true,
                skipAutoTitle: true,
                orchestrateFn: async ({ emit }) => {
                    emit({ token: "Redis is " });
                    await new Promise((r) => {
                        finishResolver = r;
                        setTimeout(r, 30);
                    });
                    emit({ token: "an in-memory store." });
                    return {
                        content: "Redis is an in-memory store.",
                        structuredData: null,
                        sources: [],
                        validation: { valid: true },
                        metrics: { ttftMs: 5, avgChunkDelayMs: 10 },
                        durationMs: 25,
                    };
                },
            },
        );

        expect(firstDeltaSeenWhileGenerating).toBe(true);
        const deltas = socket.sent.filter((e) => e.type === "ai:stream:delta");
        expect(deltas.map((d) => d.contentDelta).join("")).toBe("Redis is an in-memory store.");
        const seqs = socket.sent.map((e) => e.sequenceNumber);
        for (let i = 1; i < seqs.length; i += 1) expect(seqs[i]).toBeGreaterThan(seqs[i - 1]);
        expect(socket.sent[socket.sent.length - 1].type).toBe("ai:stream:completed");
    });

    // ── Test 6: Structured intro streams progressively without leaking JSON ──
    test("6. Structured delimiter split across chunks streams intro and never leaks raw JSON", async () => {
        const deltas = [];
        let jsonStarted = false;
        const chunks = [
            "Here is your ",
            "6-month plan.\n<<<SHA",
            "STRA_JSON>>>\n{\"schemaVersion\":\"1.0\",",
            "\"type\":\"roadmap\",\"title\":\"Test\"}",
        ];
        async function* gen() {
            for (const c of chunks) yield { choices: [{ delta: { content: c } }] };
        }

        const out = await streamIntroAndStructuredJson({
            stream: gen(),
            onIntroDelta: (d) => deltas.push(d),
            onJsonStart: () => { jsonStarted = true; },
        });

        expect(jsonStarted).toBe(true);
        const visible = deltas.join("");
        expect(visible).toBe("Here is your 6-month plan.");
        expect(visible).not.toContain("<<<");
        expect(visible).not.toContain("schemaVersion");
        expect(JSON.parse(out.jsonText).title).toBe("Test");
    });

    // ── Test 7: Stop generation cancels upstream and preserves partial text ──
    test("7. ai:cancel aborts upstream signal, preserves partial text, emits ai:stream:cancelled", async () => {
        const socket = makeMockSocket("u1");
        const models = makeMockModels(new Set(["u1:c1"]));
        let aborted = false;

        const reqPromise = handleAIRequest(
            socket,
            { requestId: "req-cancel", conversationId: "c1", prompt: "Write a long guide" },
            {
                ...models,
                skipTeamLookup: true,
                skipAutoTitle: true,
                orchestrateFn: async ({ emit, signal }) => {
                    emit({ token: "Partial answer..." });
                    await new Promise((_, reject) => {
                        signal.addEventListener("abort", () => {
                            aborted = true;
                            reject(Object.assign(new Error("aborted"), { code: "AI_CANCELLED" }));
                        }, { once: true });
                    });
                },
            },
        );

        await new Promise((r) => setTimeout(r, 15));
        expect(handleAICancel(socket, { requestId: "req-cancel" })).toBe(true);
        await reqPromise;

        expect(aborted).toBe(true);
        const cancelled = socket.sent.find((e) => e.type === "ai:stream:cancelled");
        expect(cancelled).toBeTruthy();
        expect(cancelled.partialPreserved).toBe(true);
        expect(models.saved.some((m) => m.role === "assistant" && m.content === "Partial answer...")).toBe(true);
    });

    // ── Test 8: Post-token failure preserves partial content without restart ─
    test("8. Post-token stream failure emits mid_stream error and preserves partial text", async () => {
        const socket = makeMockSocket("u1");
        const models = makeMockModels(new Set(["u1:c1"]));

        await handleAIRequest(
            socket,
            { requestId: "req-mid-err", conversationId: "c1", prompt: "Explain Docker" },
            {
                ...models,
                skipTeamLookup: true,
                skipAutoTitle: true,
                orchestrateFn: async ({ emit }) => {
                    emit({ token: "Docker packages apps " });
                    const err = new Error("Upstream dropped");
                    err.phase = "mid_stream";
                    throw err;
                },
            },
        );

        const errEv = socket.sent.find((e) => e.type === "ai:stream:error");
        expect(errEv).toBeTruthy();
        expect(errEv.phase).toBe("mid_stream");
        expect(errEv.partialPreserved).toBe(true);
        expect(socket.sent.filter((e) => e.type === "ai:stream:delta")).toHaveLength(1);
    });

    // ── Test 9: Concurrent user isolation & auth check ───────────────────────
    test("9. Concurrent streams isolate events per user and block cross-user cancel/resume", async () => {
        const s1 = makeMockSocket("u1");
        const s2 = makeMockSocket("u2");
        const models = makeMockModels(new Set(["u1:c1", "u2:c2"]));

        const runUser = (sock, reqId, convoId, text) =>
            handleAIRequest(
                sock,
                { requestId: reqId, conversationId: convoId, prompt: "Hi" },
                {
                    ...models,
                    skipTeamLookup: true,
                    skipAutoTitle: true,
                    orchestrateFn: async ({ emit }) => {
                        emit({ token: text });
                        return { content: text, sources: [], validation: { valid: true }, metrics: { ttftMs: 2 }, durationMs: 4 };
                    },
                },
            );

        await Promise.all([runUser(s1, "r1", "c1", "ALPHA"), runUser(s2, "r2", "c2", "BETA")]);
        expect(s1.sent.some((e) => e.contentDelta === "BETA")).toBe(false);
        expect(s2.sent.some((e) => e.contentDelta === "ALPHA")).toBe(false);
        // Cross-user resume denied
        expect(handleAIResume(s2, { requestId: "r1", lastSeq: 0 })).toBe(false);
    });

    // ── Test 10: Reconnection replay delivers only unseen sequence numbers ───
    test("10. ai:resume replays strictly unseen events without duplicating deltas", async () => {
        const s1 = makeMockSocket("u1");
        const models = makeMockModels(new Set(["u1:c1"]));

        await handleAIRequest(
            s1,
            { requestId: "r-replay", conversationId: "c1", prompt: "Explain caching" },
            {
                ...models,
                skipTeamLookup: true,
                skipAutoTitle: true,
                orchestrateFn: async ({ emit }) => {
                    emit({ token: "One " });
                    emit({ token: "Two " });
                    emit({ token: "Three" });
                    return { content: "One Two Three", sources: [], validation: { valid: true }, metrics: { ttftMs: 1 }, durationMs: 5 };
                },
            },
        );

        const reconnected = makeMockSocket("u1");
        const lastSeenSeq = 2; // already saw started (1) and delta "One " (2)
        expect(handleAIResume(reconnected, { requestId: "r-replay", lastSeq: lastSeenSeq })).toBe(true);
        const replayedDeltas = reconnected.sent.filter((e) => e.type === "ai:stream:delta");
        expect(replayedDeltas.map((d) => d.contentDelta)).toEqual(["Two ", "Three"]);
        expect(getAIStreamMetrics().streamsCompleted).toBeGreaterThanOrEqual(1);
    });
});
