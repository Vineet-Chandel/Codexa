const {
    RESEARCH_DOMAINS,
    detectResearchDomain,
    createResearchRunContext,
    buildIsolatedCacheKey,
    getDynamicSchemaSpec,
    validateSourceTopicAlignment,
    isPriorMemoryRelevant,
} = require("../services/shastra/researchContext");
const {
    runResearch,
    buildResearchScope,
    buildSearchQueries,
    resetResearchCacheForTests,
} = require("../services/shastra/researchEngine");
const { buildStructuredPrompt, buildConversationMemorySummary } = require("../services/shastra/promptBuilder");
const { extractAiActTimelineFacts } = require("../services/shastra/sourceIntelligence");

const MRL_QUERY = "Deep research on pesticide Maximum Residue Limits (MRLs) for Indian rice exports to EU, US, Japan, and UAE.";
const AI_ACT_QUERY = "Deep research on EU Artificial Intelligence Act Regulation (EU) 2024/1689 compliance as of January 1, 2027 for Indian SaaS companies.";

describe("ShastraAI Critical Research Context Isolation — Tests A through G", () => {
    beforeEach(() => {
        resetResearchCacheForTests();
    });

    // ── Test A: Pesticide MRL research ──────────────────────────────────────
    test("Test A: Pesticide MRL research selects pesticide_mrl schema with zero AI Act fields", async () => {
        const res = await runResearch({
            query: MRL_QUERY,
            mode: "deep",
            userId: "user-1",
            conversationId: "conv-shared",
            providerOverride: async () => [
                { title: "Regulation (EC) No 396/2005 pesticide MRL rice", url: "https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32005R0396", snippet: "EU pesticide MRL framework for rice." },
            ],
        });

        expect(res.researchDomain).toBe(RESEARCH_DOMAINS.PESTICIDE_MRL);
        expect(res.schemaSelected).toBe("pesticide_mrl");
        expect(res.coverageMatrix.headers).toContain("Individual Rice MRLs");
        expect(JSON.stringify(res.coverageMatrix)).not.toMatch(/AI Act|2024\/1689|GPAI/i);
        expect(res.researchRunId).toMatch(/^run_/);
    });

    // ── Test B: EU AI Act immediately after Test A ──────────────────────────
    test("Test B: EU AI Act immediately after MRL has ZERO rice/MRL fields, ZERO PubMed contamination, and isolated memory", async () => {
        const mrlRes = await runResearch({
            query: MRL_QUERY,
            mode: "deep",
            userId: "user-1",
            conversationId: "conv-shared",
            providerOverride: async () => [
                { title: "40 CFR 180.586 Clothianidin", url: "https://www.ecfr.gov/current/title-40/part-180/section-180.586", snippet: "Rice, grain 0.01 ppm." },
            ],
        });

        const aiActRes = await runResearch({
            query: AI_ACT_QUERY,
            mode: "deep",
            userId: "user-1",
            conversationId: "conv-shared",
            providerOverride: async () => [
                { title: "EUR-Lex - 02024R1689-20260727", url: "https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:02024R1689-20260727", snippet: "Consolidated Regulation (EU) 2024/1689 dated 27 July 2026. Article 53 GPAI obligations, Article 55 systemic risk, Article 99 penalties, Article 2 third-country provider." },
                { title: "AI Act | Shaping Europe’s digital future", url: "https://digital-strategy.ec.europa.eu/en/policies/regulatory-framework-ai", snippet: "AI Omnibus entered into force on 27 July 2026. 2 February 2025, 2 August 2025, 2 August 2026, 2 December 2026, 2 December 2027 Annex III, 2 August 2028 Annex I." },
                // Deliberately inject unrelated PubMed & pesticide results to prove rejection!
                { title: "Pesticide residues in rice", url: "https://pubmed.ncbi.nlm.nih.gov/36698498/", snippet: "Rice grain MRL import tolerance." },
                { title: "Regulation (EC) No 396/2005", url: "https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32005R0396", snippet: "Pesticide MRL." },
            ],
        });

        expect(aiActRes.researchRunId).not.toBe(mrlRes.researchRunId);
        expect(aiActRes.researchDomain).toBe(RESEARCH_DOMAINS.AI_LEGISLATION);
        expect(aiActRes.schemaSelected).toBe("regulatory_legal");
        expect(aiActRes.sources).toHaveLength(2);
        expect(aiActRes.filteredOutSources).toHaveLength(2);
        expect(aiActRes.crossContextRejectionCount).toBe(2);
        expect(aiActRes.sources.every((s) => !/pubmed|396\/2005|rice|mrl/i.test(`${s.url} ${s.title}`))).toBe(true);
        expect(JSON.stringify(aiActRes.coverageMatrix)).not.toMatch(/rice|mrl|pesticide/i);
        expect(aiActRes.coverageMatrix.headers).toContain("Consolidated Text / Amendments");

        // Verify prior MRL structured turn in same conversation does NOT bleed into EU AI Act prompt!
        const mem = buildConversationMemorySummary(
            [{ role: "assistant", structuredData: { type: "research_report", title: "Rice Pesticide MRL Report", summary: "MRL limits", sources: [{ id: "source-001", domain: "ecfr.gov" }] } }],
            AI_ACT_QUERY,
            RESEARCH_DOMAINS.AI_LEGISLATION,
        );
        expect(mem).toBe("");

        const promptMsgs = buildStructuredPrompt({
            classification: { primaryType: "research_report", language: "english" },
            userMessage: AI_ACT_QUERY,
            retrievedSources: aiActRes.sources,
            researchDomain: RESEARCH_DOMAINS.AI_LEGISLATION,
        });
        expect(promptMsgs[0].content).not.toContain("396/2005");
        expect(promptMsgs[0].content).not.toContain("Rice (specify exact form");
        expect(promptMsgs[0].content).toContain("Regulation (EU) 2024/1689");
        expect(promptMsgs[0].content).toContain("27 July 2026");

        // Timeline extractor pulls all amended AI Omnibus milestones verbatim
        const timeline = extractAiActTimelineFacts("2 February 2025 prohibited; 2 August 2025 GPAI; 27 July 2026 AI Omnibus; 2 August 2026 general; 02 December 2026 new Art 5; 2 December 2027 Annex III; 2 August 2028 Annex I; Article 53 Article 55 Article 99");
        expect(timeline.extracts).toHaveLength(7);
        expect(timeline.articlesFound).toEqual(expect.arrayContaining(["Article 53", "Article 55", "Article 99"]));
    });

    // ── Test C: Switch back to pesticide MRL after AI Act ───────────────────
    test("Test C: Switching back to pesticide MRL restores pesticide_mrl with zero AI Act fields", async () => {
        const res = await runResearch({
            query: MRL_QUERY,
            mode: "deep",
            providerOverride: async () => [
                { title: "Japan Positive List System MRL rice", url: "https://www.mhlw.go.jp/english/topics/foodsafety/positivelist060228/", snippet: "Rice MRL standard." },
                { title: "EU AI Act 2024/1689", url: "https://eur-lex.europa.eu/eli/reg/2024/1689/oj/eng", snippet: "GPAI obligations." },
            ],
        });
        expect(res.researchDomain).toBe(RESEARCH_DOMAINS.PESTICIDE_MRL);
        expect(res.coverageMatrix.headers).toContain("Individual Rice MRLs");
        expect(res.sources).toHaveLength(1);
        expect(res.filteredOutSources).toHaveLength(1);
        expect(res.crossContextRejectionCount).toBe(1);
        expect(JSON.stringify(res.coverageMatrix)).not.toMatch(/2024\/1689|AI Act|Omnibus/i);
    });

    // ── Test D: Consecutive unrelated research domains ──────────────────────
    test("Test D: Four consecutive unrelated topics get independent domains, schemas, and query plans", () => {
        const topics = [
            { q: "Research PostgreSQL database scaling and replication", domain: RESEARCH_DOMAINS.SOFTWARE_ARCHITECTURE, schema: "software_architecture", forbid: /rice|mrl|ai act/i },
            { q: "EU AI Act Regulation (EU) 2024/1689 compliance", domain: RESEARCH_DOMAINS.AI_LEGISLATION, schema: "regulatory_legal", forbid: /rice|mrl|pubmed/i },
            { q: "Japanese pesticide MRLs for brown rice", domain: RESEARCH_DOMAINS.PESTICIDE_MRL, schema: "pesticide_mrl", forbid: /ai act|2024\/1689/i },
            { q: "Systematic literature review on academic research methodologies", domain: RESEARCH_DOMAINS.ACADEMIC_LITERATURE, schema: "academic_literature", forbid: /rice|mrl|2024\/1689/i },
        ];

        for (const t of topics) {
            const scope = buildResearchScope(t.q, "deep");
            const queries = buildSearchQueries(t.q, "deep", scope);
            const spec = getDynamicSchemaSpec(scope.researchDomain);
            expect(scope.researchDomain).toBe(t.domain);
            expect(spec.schemaName).toBe(t.schema);
            expect(queries.join(" ")).not.toMatch(t.forbid);
            expect(spec.coverageHeaders.join(" ")).not.toMatch(t.forbid);
        }
    });

    // ── Test E: Concurrent research sessions ────────────────────────────────
    test("Test E: Simultaneous MRL & EU AI Act research runs never cross-contaminate", async () => {
        const [rMrl, rAi] = await Promise.all([
            runResearch({
                query: MRL_QUERY,
                mode: "deep",
                userId: "user-A",
                conversationId: "conv-A",
                providerOverride: async () => [
                    { title: "40 CFR 180.586 Clothianidin rice", url: "https://www.ecfr.gov/current/title-40/part-180/section-180.586", snippet: "Rice, grain 0.01 ppm." },
                ],
            }),
            runResearch({
                query: AI_ACT_QUERY,
                mode: "deep",
                userId: "user-B",
                conversationId: "conv-B",
                providerOverride: async () => [
                    { title: "EUR-Lex 02024R1689-20260727", url: "https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:02024R1689-20260727", snippet: "EU AI Act consolidated 27 July 2026." },
                ],
            }),
        ]);

        expect(rMrl.researchRunId).not.toBe(rAi.researchRunId);
        expect(rMrl.queryHash).not.toBe(rAi.queryHash);
        expect(rMrl.sources[0].researchRunId).toBe(rMrl.researchRunId);
        expect(rAi.sources[0].researchRunId).toBe(rAi.researchRunId);
        expect(rMrl.sources[0].domain).toContain("ecfr.gov");
        expect(rAi.sources[0].domain).toContain("eur-lex.europa.eu");
        expect(rMrl.researchDomain).toBe(RESEARCH_DOMAINS.PESTICIDE_MRL);
        expect(rAi.researchDomain).toBe(RESEARCH_DOMAINS.AI_LEGISLATION);
    });

    // ── Test F: Isolated cache keys & volatile regulatory revalidation ──────
    test("Test F: Cache keys isolate user, conversation, domain, jurisdiction, version & date range", () => {
        const k1 = buildIsolatedCacheKey({ queryHash: "abc", researchDomain: "ai_legislation", jurisdictions: ["EU"], sourceType: "primary", dateRange: "2027-01-01", provider: "tavily", sourceVersion: "2026-07-27", userId: "u1", conversationId: "c1" });
        const k2 = buildIsolatedCacheKey({ queryHash: "abc", researchDomain: "ai_legislation", jurisdictions: ["EU"], sourceType: "primary", dateRange: "2027-01-01", provider: "tavily", sourceVersion: "2026-08-01", userId: "u1", conversationId: "c1" });
        const k3 = buildIsolatedCacheKey({ queryHash: "abc", researchDomain: "pesticide_mrl", jurisdictions: ["EU"], sourceType: "primary", dateRange: "2027-01-01", provider: "tavily", sourceVersion: "2026-07-27", userId: "u1", conversationId: "c1" });
        const k4 = buildIsolatedCacheKey({ queryHash: "abc", researchDomain: "ai_legislation", jurisdictions: ["EU"], sourceType: "primary", dateRange: "2027-01-01", provider: "tavily", sourceVersion: "2026-07-27", userId: "u2", conversationId: "c1" });

        expect(new Set([k1, k2, k3, k4]).size).toBe(4);
        expect(k1).not.toBe("research:sources");
        // Amended legal query scope marks volatile -> bypasses stale cache
        const scope = buildResearchScope(AI_ACT_QUERY, "deep");
        expect(scope.isVolatileDomain).toBe(true);
    });

    // ── Test G: Rejects valid-URL unrelated source & cross-run sourceId ─────
    test("Test G: Source mismatch detector rejects cross-run IDs and unrelated valid URLs", () => {
        const ctx = createResearchRunContext({ query: AI_ACT_QUERY, researchDomain: RESEARCH_DOMAINS.AI_LEGISLATION, userId: "u1", conversationId: "c1" });
        expect(validateSourceTopicAlignment({ researchRunId: "run_other_999", title: "EU AI Act", url: "https://eur-lex.europa.eu/" }, ctx)).toMatchObject({
            aligned: false,
            rejectionCode: "CROSS_RUN_CONTAMINATION",
        });
        expect(validateSourceTopicAlignment({ researchRunId: ctx.researchRunId, domain: "pubmed.ncbi.nlm.nih.gov", title: "Oncology trial", url: "https://pubmed.ncbi.nlm.nih.gov/123/" }, ctx)).toMatchObject({
            aligned: false,
            rejectionCode: "UNRELATED_ACADEMIC_DB",
        });
        expect(validateSourceTopicAlignment({ researchRunId: ctx.researchRunId, domain: "eur-lex.europa.eu", title: "Regulation (EU) 2024/1689", url: "https://eur-lex.europa.eu/eli/reg/2024/1689/oj/eng" }, ctx)).toMatchObject({
            aligned: true,
        });
        // Explicit follow-up still works safely
        expect(isPriorMemoryRelevant("Explain the second point in detail.", RESEARCH_DOMAINS.AI_LEGISLATION, { type: "research_report", title: "Rice MRL" })).toBe(true);
        // Unrelated new topic does NOT bleed
        expect(isPriorMemoryRelevant(AI_ACT_QUERY, RESEARCH_DOMAINS.AI_LEGISLATION, { type: "research_report", title: "Rice MRL" })).toBe(false);
    });
});
