const { classifyResponseIntent } = require("../services/shastra/intentClassifier");
const { validateStructuredResponse, SCHEMA_VERSION } = require("../services/shastra/responseSchemas");
const { normalizeStructuredResponse, envelopeToMarkdown } = require("../services/shastra/responseNormalizer");
const { buildStructuredPrompt } = require("../services/shastra/promptBuilder");

const ARCH_PROMPT =
    "Research how a scalable AI-powered application handles 10,000 concurrent users. Explain the architecture using Node.js, Express, PostgreSQL, Redis, BullMQ, WebSockets, and multiple AI providers. Cite reliable technical documentation where research is performed.";

function makeScalableArchitecture(overrides = {}) {
    return {
        schemaVersion: SCHEMA_VERSION,
        type: "architecture",
        title: "Scalable AI Architecture for 10,000 Connected Users",
        summary: "Separates API, WebSocket gateway, and BullMQ inference workers with PgBouncer, Redis Pub/Sub + Streams, and Gemini/Groq failover.",
        workloadAssumptions: {
            ambiguityNote: "10,000 connected WebSocket users differs fundamentally from 10,000 simultaneous AI generations.",
            illustrativeScenario: "Illustrative example — validate via load testing.",
            metrics: [
                { label: "Connected WSS users", value: "10,000", isAssumed: true },
                { label: "Active AI generations (1%)", value: "100", isAssumed: true },
            ],
            calculation: {
                formula: "L = λW",
                concurrentRequests: 100,
                avgDurationSec: 20,
                arrivalRateRps: 5,
                explanation: "100 concurrent generations averaging 20s requires ~5 new generations/sec.",
            },
        },
        components: [
            { id: "client", name: "Web / Mobile", role: "Edge", description: "HTTPS + WSS clients", layer: "client" },
            { id: "api", name: "Express API Cluster", role: "Auth & validation", description: "Accepts prompts, writes PG outbox, enqueues BullMQ", layer: "service" },
            { id: "ws", name: "WebSocket Gateway", role: "Stream delivery", description: "Owns persistent WSS sockets and forwards ordered chunks", layer: "gateway" },
            { id: "worker", name: "BullMQ Workers", role: "Inference jobs", description: "Bounded-concurrency jobs calling Gemini/Groq router", layer: "worker" },
            { id: "pg", name: "PostgreSQL + PgBouncer", role: "Durable DB", description: "Transaction-pooled persistence", layer: "database" },
            { id: "redis", name: "Redis (Pub/Sub + Streams)", role: "Events & replay", description: "Live fan-out + replay buffer + rate limits", layer: "cache" },
        ],
        connections: [
            { from: "client", to: "api", label: "HTTPS" },
            { from: "client", to: "ws", label: "WSS" },
            { from: "api", to: "pg", label: "Pooled SQL" },
            { from: "api", to: "worker", label: "BullMQ queue" },
            { from: "worker", to: "redis", label: "Pub/Sub + Streams" },
            { from: "redis", to: "ws", label: "Ordered chunks" },
        ],
        componentResponsibilities: [
            { component: "WebSocket Gateway", responsibility: "Socket ownership & delivery", protocol: "WSS", scalingStrategy: "Horizontal + affinity", failureBehavior: "Reconnect + Streams replay" },
            { component: "PostgreSQL + PgBouncer", responsibility: "Durable storage & pooling", protocol: "SQL", scalingStrategy: "PgBouncer transaction pool + read replicas", failureBehavior: "Fail fast on pool timeout" },
        ],
        flowSteps: [
            { title: "Request acceptance", description: "Authenticate JWT, enforce quotas, assign requestId." },
            { title: "Persist & enqueue", description: "Commit outbox record in PostgreSQL and enqueue BullMQ job." },
            { title: "Execute & stream", description: "Worker streams Gemini/Groq chunks with sequence numbers via Redis." },
        ],
        distributedNotes: {
            Redis: "Pub/Sub is at-most-once; use Redis Streams for replay.",
            PostgreSQL: "Use PgBouncer transaction pooling rather than 1 connection per user.",
            BullMQ: "Define concurrency, backoff, idempotent job IDs, and stalled-job recovery.",
            WebSockets: "Isolate gateways from workers; track requestId + sequenceNumber.",
            NodeJS: "Protect event loop from CPU-heavy synchronous handlers.",
            AIRouting: "Use configured Gemini (primary) and Groq (fallback); fail over only pre-first-token.",
        },
        failureModes: [
            { scenario: "Redis outage", impact: "Live Pub/Sub lost", mitigation: "Outbox in PostgreSQL + reconnect backoff", recovery: "Reconcile from DB/Streams", verification: "Kill Redis in staging" },
            { scenario: "PG connection exhaustion", impact: "API 503s", mitigation: "PgBouncer + bounded pools + query timeouts", recovery: "Shed load & scale replicas", verification: "Pool saturation test" },
            { scenario: "BullMQ backlog growth", impact: "High TTFT", mitigation: "Queue caps, priorities, autoscale workers", recovery: "Drain priority queues first", verification: "Arrival spike test" },
            { scenario: "Worker restart mid-inference", impact: "Stream stalled", mitigation: "Stalled-job recovery & idempotent IDs", recovery: "Mark interrupted safely", verification: "SIGTERM worker during stream" },
            { scenario: "WS gateway restart", impact: "Clients disconnected", mitigation: "Graceful drain + exponential reconnect", recovery: "Replay via Redis Streams", verification: "Rolling restart test" },
            { scenario: "Provider 429 / timeout", impact: "Attempt fails", mitigation: "Circuit breakers, cooldowns, deadlines", recovery: "Pre-token failover Gemini -> Groq", verification: "Fault injection" },
            { scenario: "Stream failure after first token", impact: "Partial output", mitigation: "Never concatenate second model", recovery: "Emit mid_stream error + preserve text", verification: "Drop stream after chunk 1" },
        ],
        securityControls: ["WSS TLS", "JWT handshake auth", "Origin allowlist", "Per-message authz", "Payload limits", "User/IP rate limits"],
        observability: ["OpenTelemetry traces", "TTFT p50/p95/p99", "Active WSS gauge", "BullMQ queue depth", "PG pool utilization"],
        validationNeeded: ["Load test 10,000 idle WSS + 100 active streams", "Chaos test Redis & worker restart"],
        tradeOffs: ["Pub/Sub + Streams adds Redis memory overhead vs pure Pub/Sub."],
        sources: [],
        ...overrides,
    };
}

describe("ShastraAI Scalable System Architecture Intelligence", () => {
    test("1. Classifies 'Research how a scalable AI app...' as architecture WITH live research AND English", () => {
        const cls = classifyResponseIntent({
            message: ARCH_PROMPT,
            preferredLanguage: "hinglish", // simulate stale legacy browser preference!
        });
        expect(cls.primaryType).toBe("architecture");
        expect(cls.structured).toBe(true);
        expect(cls.needsResearch).toBe(true);
        expect(cls.language).toBe("english"); // NO Hinglish leak on clear English prompt!
    });

    test("2. Preserves Hinglish when the user actually writes Hinglish", () => {
        const cls = classifyResponseIntent({
            message: "Redis kya hota hai aur Node.js ke liye kaise use karein?",
            preferredLanguage: "english",
        });
        expect(cls.language).toBe("hinglish");
    });

    test("3. Architecture prompt enforces Gemini/Groq (never inventing OpenAI/Anthropic) and Little's Law", () => {
        const cls = classifyResponseIntent({ message: ARCH_PROMPT });
        const messages = buildStructuredPrompt({
            classification: cls,
            userMessage: ARCH_PROMPT,
        });
        expect(messages[0].content).toContain("Gemini");
        expect(messages[0].content).toContain("Groq");
        expect(messages[0].content).toContain("NEVER invent OpenAI or Anthropic");
        expect(messages[0].content).toContain("L = λW");
        expect(messages[0].content).toContain("PgBouncer");
        expect(messages[0].content).toContain("at-most-once");
    });

    test("4. Validates complete 10K-user architecture with Little's Law math and all 7 failure modes", () => {
        const arch = makeScalableArchitecture();
        const check = validateStructuredResponse(arch);
        expect(check.valid).toBe(true);

        const norm = normalizeStructuredResponse(arch);
        expect(norm.workloadAssumptions.calculation.arrivalRateRps).toBe(5);
        expect(norm.componentResponsibilities).toHaveLength(2);
        expect(norm.failureModes).toHaveLength(7);
        expect(norm.distributedNotes.map((n) => n.topic)).toEqual(
            expect.arrayContaining(["Redis", "PostgreSQL", "BullMQ", "WebSockets", "NodeJS", "AIRouting"]),
        );
        const md = envelopeToMarkdown(norm);
        expect(md).toContain("L = λW");
        expect(md).toContain("Failure Scenarios");
        expect(md).toContain("Redis outage");
    });

    test("5. Rejects mathematically broken Little's Law capacity calculations", () => {
        const bad = makeScalableArchitecture({
            workloadAssumptions: {
                ambiguityNote: "Test",
                calculation: {
                    formula: "L = λW",
                    concurrentRequests: 100,
                    avgDurationSec: 20,
                    arrivalRateRps: 50, // WRONG! 100 / 20 = 5, not 50!
                },
            },
        });
        const check = validateStructuredResponse(bad);
        expect(check.valid).toBe(false);
        expect(check.errors.some((e) => e.code === "CAPACITY_MATH_MISMATCH")).toBe(true);
    });

    test("6. Flags disconnected components cleanly as warnings without silently dropping connections", () => {
        const arch = makeScalableArchitecture({
            components: [
                { id: "a", name: "API", description: "Entry" },
                { id: "b", name: "DB", description: "Storage" },
                { id: "orphan", name: "Unwired Service", description: "Isolated" },
            ],
            connections: [{ from: "a", to: "b", label: "SQL" }],
        });
        const check = validateStructuredResponse(arch);
        expect(check.valid).toBe(true);
        expect(check.warnings.some((w) => w.message.includes("orphan"))).toBe(true);
    });

    test("7. Mermaid regex safely preserves cylinder [(PostgreSQL)], subroutine [[Sub]], quoted, and stadium ([Edge]) labels", () => {
        const regex = /([a-zA-Z0-9_-]+)\[(?!\s*["(\[])([^\]\n]+)\]/g;
        const input = 'A[Load Balancer (TLS)] --> B[(PostgreSQL)] --> C([Edge Client]) --> D[[Worker]] --> E["Quoted (Ok)"]';
        const out = input.replace(regex, '$1["$2"]');
        expect(out).toBe('A["Load Balancer (TLS)"] --> B[(PostgreSQL)] --> C([Edge Client]) --> D[[Worker]] --> E["Quoted (Ok)"]');
    });
});
