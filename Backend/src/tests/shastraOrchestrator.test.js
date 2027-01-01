const { classifyResponseIntent } = require("../services/shastra/intentClassifier");
const { validateStructuredResponse, SCHEMA_VERSION } = require("../services/shastra/responseSchemas");
const {
    normalizeStructuredResponse,
    computeRoadmapDuration,
    deduplicateSources,
    envelopeToMarkdown,
} = require("../services/shastra/responseNormalizer");
const { orchestrateShastraResponse, parseJsonCandidate } = require("../services/shastra/responseOrchestrator");
const { runResearch } = require("../services/shastra/researchEngine");
const { buildConversationMemorySummary } = require("../services/shastra/promptBuilder");

async function* mockTokenStream(text) {
    for (const chunk of text.match(/.{1,16}/gs) || []) {
        yield { choices: [{ delta: { content: chunk } }] };
    }
}

describe("ShastraAI Research Copilot — Canonical Engine & 9 Regression Scenarios", () => {
    // ── Test 1: Software development roadmap ────────────────────────────────
    test("1. Roadmap produces ONE unified object, sequential phases, consistent duration, and derived table", async () => {
        const events = [];
        const roadmapPayload = {
            schemaVersion: SCHEMA_VERSION,
            type: "roadmap",
            title: "Software Developer Roadmap",
            summary: "A sequential 14-week plan to become a full-stack developer.",
            overview: {
                goal: "Become a full-stack software developer",
                level: "beginner",
                prerequisites: ["Basic computer literacy"],
                weeklyCommitmentHours: 15,
                estimatedDuration: { value: 14, unit: "weeks" },
            },
            phases: [
                {
                    id: "phase-1",
                    number: 1,
                    title: "Core Foundations",
                    durationWeeks: 4,
                    objective: "Build programming and Git fundamentals",
                    topics: [
                        { id: "topic-1", title: "Programming Fundamentals", description: "Variables, loops, functions" },
                        { id: "topic-2", title: "Version Control", description: "Git branches and pull requests" },
                    ],
                    milestone: "Build and publish a CLI application",
                },
                {
                    id: "phase-2",
                    number: 2,
                    title: "Frontend Engineering",
                    durationWeeks: 5,
                    objective: "Build responsive interactive UIs",
                    topics: [{ id: "topic-3", title: "React", description: "Components, hooks, and state" }],
                    milestone: "Ship an interactive React app",
                },
                {
                    id: "phase-3",
                    number: 3,
                    title: "Backend Engineering",
                    durationWeeks: 5,
                    objective: "Build APIs and persistent databases",
                    topics: [{ id: "topic-4", title: "Node.js & SQL", description: "REST APIs and relational schemas" }],
                    milestone: "Deploy a full-stack app",
                },
            ],
            sources: [],
        };

        const res = await orchestrateShastraResponse({
            message: "Help me build a roadmap for becoming a software developer.",
            emit: (e) => {
                events.push(e);
                return true;
            },
            generateFn: async () => ({ content: JSON.stringify(roadmapPayload) }),
        });

        expect(res.validation.valid).toBe(true);
        expect(res.structuredData.type).toBe("roadmap");
        expect(res.structuredData.phases).toHaveLength(3);
        expect(res.structuredData.phases.map((p) => p.number)).toEqual([1, 2, 3]);
        expect(res.structuredData.overview.estimatedDuration).toEqual({
            value: 14,
            unit: "weeks",
            mode: "sequential",
        });
        // Derived table matches phases[] exactly — zero contradiction possible
        expect(res.structuredData.derivedMilestoneTable.rows).toHaveLength(3);
        expect(res.structuredData.derivedMilestoneTable.rows[0][0]).toBe("Phase 1");
        expect(res.structuredData.derivedMilestoneTable.rows[2][2]).toBe("5 wks");
        expect(events.filter((e) => e.structured)).toHaveLength(1);
    });

    // ── Test 2: Simple technical definition stays simple prose ──────────────
    test("2. Simple definition ('What is Redis?') streams prose with no forced roadmap/card", async () => {
        const events = [];
        const res = await orchestrateShastraResponse({
            message: "What is Redis?",
            emit: (e) => {
                events.push(e);
                return true;
            },
            streamFn: async () => ({
                stream: mockTokenStream("Redis is an in-memory key-value data store used for caching and pub/sub."),
            }),
        });

        expect(res.classification.primaryType).toBe("simple_answer");
        expect(res.classification.structured).toBe(false);
        expect(res.structuredData).toBeNull();
        expect(res.content).toContain("in-memory key-value");
        expect(events.some((e) => e.structured)).toBe(false);
    });

    // ── Test 3: Technical comparison fills missing fields with 'Not specified'
    test("3. Comparison normalizes aligned attributes and never invents missing values", async () => {
        const comparisonPayload = {
            schemaVersion: SCHEMA_VERSION,
            type: "comparison",
            title: "PostgreSQL vs MongoDB",
            summary: "Relational vs document database comparison.",
            items: [
                { id: "pg", name: "PostgreSQL", summary: "Relational SQL DB", bestFor: "Complex joins and ACID" },
                { id: "mg", name: "MongoDB", summary: "Document DB", bestFor: "Flexible nested schemas" },
            ],
            attributes: [
                { name: "Data Model", values: { pg: "Relational tables", mg: "JSON-like documents" } },
                { name: "Default Benchmark", values: { pg: "Workload-dependent" } }, // mg omitted intentionally
            ],
            tradeOffs: ["Schema flexibility vs join ergonomics"],
            recommendation: "Use PostgreSQL for relational integrity; MongoDB for flexible document trees.",
            sources: [],
        };

        const res = await orchestrateShastraResponse({
            message: "Compare PostgreSQL and MongoDB.",
            generateFn: async () => ({ content: JSON.stringify(comparisonPayload) }),
        });

        expect(res.validation.valid).toBe(true);
        expect(res.structuredData.type).toBe("comparison");
        expect(res.structuredData.attributes[1].values.mg).toBe("Not specified");
    });

    // ── Test 4: Architecture validates connected graph references ───────────
    test("4. Architecture rejects broken connection references and accepts connected graphs", () => {
        const broken = validateStructuredResponse({
            schemaVersion: SCHEMA_VERSION,
            type: "architecture",
            title: "Broken Arch",
            summary: "Missing target component.",
            components: [{ id: "ui", name: "Frontend", description: "UI" }],
            connections: [{ from: "ui", to: "nonexistent", label: "HTTP" }],
            sources: [],
        });
        expect(broken.valid).toBe(false);
        expect(broken.errors.some((e) => e.code === "BROKEN_REF")).toBe(true);

        const valid = validateStructuredResponse({
            schemaVersion: SCHEMA_VERSION,
            type: "architecture",
            title: "Scalable AI App",
            summary: "Connected frontend, API, router, and vector store.",
            components: [
                { id: "ui", name: "Frontend", description: "Chat interface" },
                { id: "api", name: "API Gateway", description: "Auth and SSE streaming" },
                { id: "db", name: "Vector DB", description: "Document retrieval" },
            ],
            connections: [
                { from: "ui", to: "api", label: "HTTPS" },
                { from: "api", to: "db", label: "Embeddings query" },
            ],
            flowSteps: [{ title: "Query", description: "Frontend posts query to API." }],
            sources: [],
        });
        expect(valid.valid).toBe(true);
    });

    // ── Test 5: Deep research enforces real retrieval & citation integrity ───
    test("5. Deep research executes retrieval, validates citations, and strips unverified URLs", async () => {
        const researchResult = await runResearch({
            query: "enterprise adoption of AI agents",
            mode: "deep",
            providerOverride: async (q) => [
                { title: "Official NIST AI Guide", url: "https://www.nist.gov/ai-agents?utm_source=test", snippet: "Framework guidance.", publishedAt: "2026-06-01" },
                { title: "Duplicate NIST", url: "https://www.nist.gov/ai-agents/", snippet: "Dup", publishedAt: "2026-06-01" },
                { title: "Bad JS Link", url: "javascript:alert(1)", snippet: "Unsafe" },
            ],
        });

        expect(researchResult.status).toBe("ok");
        expect(researchResult.sources).toHaveLength(1);
        expect(researchResult.sources[0].url).toBe("https://www.nist.gov/ai-agents");
        expect(researchResult.sources[0].sourceType).toBe("official_standard");

        const res = await orchestrateShastraResponse({
            message: "Research the current adoption of AI agents in enterprise software.",
            researchMode: "deep",
            researchFn: async () => researchResult,
            generateFn: async () => ({
                content: JSON.stringify({
                    schemaVersion: SCHEMA_VERSION,
                    type: "research_report",
                    title: "AI Agent Adoption in Enterprise Software",
                    summary: "Summary backed by verified retrieval.",
                    keyFindings: ["Adoption is guided by governance frameworks."],
                    sections: [
                        {
                            heading: "Governance",
                            content: "NIST provides risk frameworks for agentic systems.",
                            citationIds: [researchResult.sources[0].id],
                            evidenceType: "external",
                        },
                    ],
                    limitations: ["Limited public peer-reviewed deployment metrics."],
                    conclusion: "Governance remains critical before autonomous rollouts.",
                    sources: researchResult.sources,
                }),
            }),
        });

        expect(res.validation.valid).toBe(true);
        expect(res.structuredData.sources).toHaveLength(1);
        expect(res.structuredData.sections[0].citationIds).toEqual([researchResult.sources[0].id]);

        // Reject fabricated source URL not in retrieved set
        const hallucinated = validateStructuredResponse(
            {
                schemaVersion: SCHEMA_VERSION,
                type: "research_report",
                title: "Fake Report",
                summary: "Contains fabricated link.",
                sections: [{ heading: "S1", content: "Claim", citationIds: ["fake-1"] }],
                sources: [{ id: "fake-1", title: "Made up", url: "https://fake-example.invalid/paper" }],
            },
            { allowedSourceIds: new Set(["source-1", "https://www.nist.gov/ai-agents"]) },
        );
        expect(hallucinated.valid).toBe(false);
        expect(hallucinated.errors.some((e) => e.code === "UNVERIFIED_SOURCE")).toBe(true);
    });

    // ── Test 6: Follow-up context retention ─────────────────────────────────
    test("6. Follow-up question classifies concisely and injects prior structured memory", () => {
        const cls = classifyResponseIntent({
            message: "Explain the second point in detail.",
            hasConversationHistory: true,
        });
        expect(cls.isFollowUp).toBe(true);
        expect(cls.structured).toBe(false);

        const mem = buildConversationMemorySummary([
            {
                role: "assistant",
                structuredData: {
                    type: "roadmap",
                    title: "PostgreSQL Indexing",
                    phases: [
                        { number: 1, title: "B-Tree Index" },
                        { number: 2, title: "GIN Index" },
                    ],
                    sources: [{ id: "source-1", domain: "postgresql.org" }],
                },
            },
        ]);
        expect(mem).toContain("GIN Index");
        expect(mem).toContain("postgresql.org");
    });

    // ── Test 7: Invalid JSON triggers controlled repair then safe fallback ──
    test("7. Invalid JSON performs 1 controlled repair attempt and falls back cleanly if still broken", async () => {
        let calls = 0;
        const repaired = await orchestrateShastraResponse({
            message: "Create a checklist for production deployment.",
            generateFn: async () => {
                calls += 1;
                if (calls === 1) return { content: "NOT VALID {{{ JSON AT ALL" };
                return {
                    content: JSON.stringify({
                        schemaVersion: SCHEMA_VERSION,
                        type: "checklist",
                        title: "Production Checklist",
                        summary: "Essential release checks.",
                        groups: [{ id: "g1", title: "Security", items: [{ id: "i1", label: "Rotate secrets" }] }],
                        sources: [],
                    }),
                };
            },
        });
        expect(calls).toBe(2);
        expect(repaired.validation.valid).toBe(true);
        expect(repaired.validation.repaired).toBe(true);
        expect(repaired.structuredData.type).toBe("checklist");

        // Unrecoverable JSON falls back to readable text with zero crash
        let badCalls = 0;
        const fallback = await orchestrateShastraResponse({
            message: "Create a checklist for release.",
            generateFn: async () => {
                badCalls += 1;
                if (badCalls <= 2) return { content: "<<<totally corrupted>>>" };
                return { content: "Fallback readable markdown response." };
            },
        });
        expect(fallback.validation.fellBack).toBe(true);
        expect(fallback.structuredData).toBeNull();
        expect(fallback.content).toBe("Fallback readable markdown response.");
    });

    // ── Test 8: Provider fallback parity (same contract across providers) ───
    test("8. Provider fallback (Gemini -> Groq fenced output) yields identical validated envelope", async () => {
        const fencedGroqOutput = "```json\n" + JSON.stringify({
            schemaVersion: SCHEMA_VERSION,
            type: "data_table",
            title: "HTTP Status Codes",
            summary: "Common API response statuses.",
            table: {
                columns: ["Code", "Meaning"],
                rows: [["200", "OK"], ["429", "Too Many Requests"]],
            },
            sources: [],
        }) + "\n```";

        const parsed = parseJsonCandidate(fencedGroqOutput);
        expect(parsed.ok).toBe(true);
        const res = await orchestrateShastraResponse({
            message: "Give me a table of HTTP status codes.",
            generateFn: async () => ({ provider: "groq", content: fencedGroqOutput }),
        });
        expect(res.validation.valid).toBe(true);
        expect(res.structuredData.schemaVersion).toBe(SCHEMA_VERSION);
        expect(res.structuredData.type).toBe("data_table");
    });

    // ── Test 9: Duplicate phases, nested phases & conflicting durations ─────
    test("9. Validator catches duplicate phases, nested 'Phase X' topics, and conflicting durations", () => {
        const badRoadmap = {
            schemaVersion: SCHEMA_VERSION,
            type: "roadmap",
            title: "Broken Roadmap",
            summary: "Contradictory timeline and nested phases.",
            overview: {
                goal: "Learn coding",
                estimatedDuration: { value: 36, unit: "weeks" }, // wrong vs sum 6
            },
            phases: [
                {
                    id: "phase-1",
                    number: 1,
                    title: "Core",
                    durationWeeks: 3,
                    objective: "Learn basics",
                    topics: [{ id: "t1", title: "Phase 01: Nested mistake", description: "Oops" }],
                },
                {
                    id: "phase-1", // duplicate id
                    number: 1, // duplicate number
                    title: "Core", // duplicate title
                    durationWeeks: 3,
                    objective: "Learn basics",
                    topics: [{ id: "t2", title: "Next", description: "Ok" }],
                },
            ],
            sources: [],
        };

        const check = validateStructuredResponse(badRoadmap);
        expect(check.valid).toBe(false);
        const codes = new Set(check.errors.map((e) => e.code));
        expect(codes.has("DUPLICATE_ID")).toBe(true);
        expect(codes.has("DUPLICATE_NUMBER")).toBe(true);
        expect(codes.has("INVALID_SEQUENCE")).toBe(true);
        expect(codes.has("DUPLICATE_SECTION")).toBe(true);
        expect(codes.has("NESTED_PHASE")).toBe(true);
        expect(codes.has("DURATION_MISMATCH")).toBe(true);

        // Parallel critical path calculation check
        const parallelDur = computeRoadmapDuration([
            { id: "p1", durationWeeks: 2, dependsOn: [] },
            { id: "p2", durationWeeks: 4, dependsOn: ["p1"] },
            { id: "p3", durationWeeks: 3, dependsOn: ["p1"] },
            { id: "p4", durationWeeks: 2, dependsOn: ["p2", "p3"] },
        ]);
        expect(parallelDur).toEqual({ value: 8, unit: "weeks", mode: "dependency_critical_path" });

        // Incomplete duration never invents a total
        expect(computeRoadmapDuration([{ id: "p1", durationWeeks: 2 }, { id: "p2", durationWeeks: null }])).toBeNull();

        // Markdown export works cleanly
        const normalized = normalizeStructuredResponse({
            ...badRoadmap,
            phases: [{ id: "p1", number: 1, title: "Phase 1: Core", durationWeeks: 4, objective: "Obj", topics: [{ id: "t1", title: "Git", description: "VCS" }], milestone: "Repo" }],
            overview: { goal: "Code", estimatedDuration: { value: 4, unit: "weeks" } },
        });
        expect(normalized.phases[0].title).toBe("Core");
        expect(envelopeToMarkdown(normalized)).toContain("| Phase 1 | Core | 4 wks |");
        expect(deduplicateSources([{ url: "https://example.com/a?utm_source=x" }, { url: "https://example.com/a/" }])).toHaveLength(1);
    });

    test("10. Unsafe HTML/script markup is rejected before rendering", () => {
        const unsafe = validateStructuredResponse({
            schemaVersion: SCHEMA_VERSION,
            type: "simple_answer",
            title: "XSS Test",
            summary: "<script>alert(1)</script>",
            body: "Safe body",
            sources: [],
        });
        expect(unsafe.valid).toBe(false);
        expect(unsafe.errors.some((e) => e.code === "UNSAFE_MARKUP")).toBe(true);
    });

    test("11. Intent classifier executes in well under 1ms per call", () => {
        const samples = [
            "Help me build a roadmap for becoming a software developer",
            "What is Redis?",
            "Compare PostgreSQL and MongoDB",
            "Design a scalable AI app architecture",
            "Research enterprise AI agent adoption in 2026",
            "Explain the second point in detail",
        ];
        const t0 = performance.now();
        for (let i = 0; i < 1000; i += 1) {
            classifyResponseIntent({ message: samples[i % samples.length], hasConversationHistory: true });
        }
        const avgMs = (performance.now() - t0) / 1000;
        expect(avgMs).toBeLessThan(0.5);
    });

    // ── Test 12: Exact Full-Stack Developer Roadmap from user's screenshots ─
    test("12. Exact 6-phase / 6-module / 24-topic Full-Stack roadmap computes exact metrics, table & readiness gaps", () => {
        const exactScreenshotRoadmap = {
            schemaVersion: SCHEMA_VERSION,
            type: "roadmap",
            title: "Production-Ready Full-Stack Developer Roadmap",
            summary: "24-week (6-month) structured roadmap covering JavaScript, React, Node.js, PostgreSQL, Redis, Docker, and AWS.",
            overview: {
                goal: "Become a production-ready full-stack developer",
                level: "Intermediate",
                prerequisites: ["Basic understanding of HTML, CSS, and programming fundamentals", "Familiarity with Git and command line interface"],
                weeklyCommitmentHours: 15,
                estimatedDuration: { value: 24, unit: "weeks" },
            },
            phases: [
                {
                    id: "phase-1",
                    number: 1,
                    title: "Advanced JavaScript & Frontend Foundations",
                    durationWeeks: 4,
                    objective: "Master asynchronous JavaScript, ES6+ features, and modern DOM manipulation to build solid frontend foundations.",
                    topics: [{
                        id: "mod-1",
                        title: "Advanced JavaScript Concepts",
                        description: "Deep dive into closures, prototypes, event loops, promises, async/await, and modern ES6+ syntax.",
                        subtopics: [
                            "Event Loop and Call Stack",
                            "Closures and Scope Chain",
                            "Prototypes and Prototypal Inheritance",
                            "Asynchronous Programming with Async/Await",
                        ],
                    }],
                    milestone: "Build an interactive Vanilla JS dashboard consuming a public REST API with custom state management.",
                },
                {
                    id: "phase-2",
                    number: 2,
                    title: "React Ecosystem & State Management",
                    durationWeeks: 4,
                    objective: "Build component-driven user interfaces using React, Hooks, Context API, and modern routing.",
                    topics: [{
                        id: "mod-2",
                        title: "React Core & Custom Hooks",
                        description: "Understand React reconciliation, functional components, built-in hooks, and custom hook creation.",
                        subtopics: [
                            "Virtual DOM and Reconciliation",
                            "Advanced Hooks (useMemo, useCallback, useReducer)",
                            "Custom Hooks for Reusable Logic",
                            "Client-Side Routing with React Router",
                        ],
                    }],
                    milestone: "Develop a feature-rich Single Page Application (SPA) with protected routes, forms, and validation.",
                },
                {
                    id: "phase-3",
                    number: 3,
                    title: "Backend Engineering with Node.js & Express",
                    durationWeeks: 4,
                    objective: "Design modular Express APIs with middleware, validation, authentication, logging, and unit tests.",
                    topics: [{
                        id: "mod-3",
                        title: "Node.js Internals & Express Routing",
                        description: "Master Express middleware, validation, and security headers.",
                        subtopics: [
                            "Node.js Streams and Buffer",
                            "Express Middleware Architecture",
                            "Request Validation with Zod or Joi",
                            "Security Headers and Rate Limiting (Helmet, CORS)",
                        ],
                    }],
                    milestone: "Deploy a modular REST API backend with authentication, logging, and comprehensive unit tests.",
                },
                {
                    id: "phase-4",
                    number: 4,
                    title: "Relational Databases with PostgreSQL & Caching with Redis",
                    durationWeeks: 4,
                    objective: "Implement relational database schemas, complex SQL queries, indexing, and high-performance caching using Redis.",
                    topics: [{
                        id: "mod-4",
                        title: "PostgreSQL Design & Redis Caching",
                        description: "Learn normalization, ACID properties, joins, transactions, indexing strategies, and Redis caching patterns.",
                        subtopics: [
                            "Schema Design and Foreign Key Constraints",
                            "Indexing for Query Optimization",
                            "Connection Pooling and Node-Postgres",
                            "Redis Data Structures and Cache Aside Pattern",
                        ],
                    }],
                    milestone: "Integrate PostgreSQL and Redis into the Express backend with optimized queries and session management.",
                },
                {
                    id: "phase-5",
                    number: 5,
                    title: "Containerization with Docker",
                    durationWeeks: 4,
                    objective: "Containerize full-stack applications using Docker and orchestrate multi-container services with Docker Compose.",
                    topics: [{
                        id: "mod-5",
                        title: "Dockerization & Multi-Container Setup",
                        description: "Understand container virtualization, Dockerfiles, multi-stage builds, volumes, networks, and Docker Compose.",
                        subtopics: [
                            "Writing Optimized Dockerfiles",
                            "Multi-stage Builds for React and Node.js",
                            "Docker Volumes and Persistent Storage",
                            "Orchestration with Docker Compose",
                        ],
                    }],
                    milestone: "Run the entire stack (React, Node, Postgres, Redis) locally using a single docker-compose.yml file.",
                },
                {
                    id: "phase-6",
                    number: 6,
                    title: "Cloud Deployment & Production Operations on AWS",
                    durationWeeks: 4,
                    objective: "Deploy, monitor, and scale production-ready applications on Amazon Web Services (AWS).",
                    topics: [{
                        id: "mod-6",
                        title: "AWS Infrastructure & CI/CD Pipelines",
                        description: "Provision EC2, RDS, S3, IAM, configure load balancers, and automate deployments using GitHub Actions.",
                        subtopics: [
                            "AWS IAM and Security Groups",
                            "Provisioning PostgreSQL on AWS RDS",
                            "Deploying Docker Containers to AWS EC2 or ECS",
                            "CI/CD Automation with GitHub Actions",
                        ],
                    }],
                    milestone: "Deploy a fully operational, secure, containerized full-stack application live on AWS with automated CI/CD.",
                },
            ],
            sources: [],
        };

        const check = validateStructuredResponse(exactScreenshotRoadmap);
        expect(check.valid).toBe(true);

        const normalized = normalizeStructuredResponse(exactScreenshotRoadmap);
        // Exact counters — NOT "6 phases · 6 topics"!
        expect(normalized.metrics).toEqual({
            phaseCount: 6,
            moduleCount: 6,
            topicCount: 24,
            milestoneCount: 6,
            totalDurationWeeks: 24,
            weeklyCommitmentHours: 15,
            totalEstimatedHours: 360,
        });
        // Upgraded hierarchy: modules -> topics
        expect(normalized.phases[0].modules[0].title).toBe("Advanced JavaScript Concepts");
        expect(normalized.phases[0].modules[0].topics).toHaveLength(4);
        // Summary table consistency
        expect(normalized.derivedMilestoneTable.columns).toEqual([
            "Phase",
            "Focus Area",
            "Duration",
            "Modules",
            "Practical Deliverable",
        ]);
        expect(normalized.derivedMilestoneTable.rows).toHaveLength(6);
        expect(normalized.derivedMilestoneTable.rows[5][3]).toBe("AWS Infrastructure & CI/CD Pipelines");
        // Production-readiness audit detects uncovered areas honestly
        expect(normalized.productionReadiness.isProductionClaimed).toBe(true);
        expect(normalized.productionReadiness.missing).toEqual(
            expect.arrayContaining([
                "Integration testing",
                "End-to-end testing",
                "Secure secrets management",
                "API documentation",
                "Error tracking",
                "Database backups & recovery",
                "Performance & load testing",
                "Deployment & rollback",
            ]),
        );
        expect(normalized.finalOutcome.remainingSkills).toEqual(
            expect.arrayContaining(["End-to-end testing", "Database backups & recovery"]),
        );
        expect(normalized.finalOutcome.projectsCompleted).toHaveLength(6);

        // Validator catches mismatched declared counts
        const badCounts = validateStructuredResponse({
            ...exactScreenshotRoadmap,
            metrics: { phaseCount: 6, moduleCount: 6, topicCount: 6, milestoneCount: 6, totalEstimatedHours: 360 },
        });
        expect(badCounts.valid).toBe(false);
        expect(badCounts.errors.some((e) => e.code === "COUNT_MISMATCH")).toBe(true);
    });
});
