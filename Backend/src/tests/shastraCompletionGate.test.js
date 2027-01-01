const {
    REQUIRED_AI_ACT_SECTIONS,
    buildSectionCoverageChecklist,
    validateEuAiActTimeline,
    validateArticle99Penalties,
    computePipelineStatus,
} = require("../services/shastra/sourceIntelligence");
const { orchestrateShastraResponse } = require("../services/shastra/responseOrchestrator");
const { SCHEMA_VERSION } = require("../services/shastra/responseSchemas");
const { RESEARCH_DOMAINS } = require("../services/shastra/researchContext");

async function* mockIntroThenBrokenJsonStream() {
    yield { choices: [{ delta: { content: "The EU AI Act regulates AI across risk tiers. " } }] };
    yield { choices: [{ delta: { content: "<<<SHASTRA_JSON>>>" } }] };
    yield { choices: [{ delta: { content: '{"schemaVersion":"1.0","type":"research_report","title":"Truncated' } }] };
}

describe("ShastraAI Deep Research Completion Gate & Legal Synthesis Suite", () => {
    test("1. Streaming fallback replaces lone intro paragraph via replaceContent (never silently drops full report)", async () => {
        const events = [];
        const fullFallback = "# EU AI Act Full Report\n\n" + "Detailed compliance section. ".repeat(40);
        let genCalls = 0;

        const res = await orchestrateShastraResponse({
            message: "Deep research on EU Artificial Intelligence Act Regulation (EU) 2024/1689 as of January 1, 2027.",
            researchMode: "deep",
            streamStructuredIntro: true,
            emit: (ev) => {
                events.push(ev);
                return true;
            },
            researchFn: async () => ({
                status: "ok",
                researchStatus: "COMPLETED",
                researchDomain: RESEARCH_DOMAINS.AI_LEGISLATION,
                schemaSelected: "regulatory_legal",
                pipelineStatus: { retrieval: "SOURCES_RETRIEVED", evidence: "EVIDENCE_COMPLETE", synthesis: "NOT_STARTED", rendering: "NOT_STARTED" },
                sources: [{ id: "source-001", title: "EUR-Lex 02024R1689-20260727", url: "https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:02024R1689-20260727", domain: "eur-lex.europa.eu", country: "EU", sourceType: "current_consolidated_regulation", documentType: "current_consolidated_regulation", legalStatus: "effective" }],
            }),
            streamFn: async () => ({ stream: mockIntroThenBrokenJsonStream(), provider: "gemini", model: "gemini-3.5-flash-lite" }),
            generateFn: async () => {
                genCalls += 1;
                if (genCalls === 1) return { content: "<<<still broken JSON" }; // repair fails
                return { content: fullFallback }; // plain fallback returns FULL report
            },
        });

        expect(res.validation.fellBack).toBe(true);
        expect(res.content).toBe(fullFallback);
        // MUST emit replaceContent so the live browser replaces the lone intro paragraph!
        const replaceEvent = events.find((e) => typeof e.replaceContent === "string");
        expect(replaceEvent).toBeDefined();
        expect(replaceEvent.replaceContent).toBe(fullFallback);
        // Synthesis is PARTIAL (not COMPLETED) on fallback
        expect(res.pipelineStatus.synthesis).toBe("PARTIAL");
        expect(res.pipelineStatus.overallStatus).toBe("PARTIALLY_COMPLETED");
        expect(res.researchRecordPayload).not.toBeNull();
    });

    test("2. 4-stage pipelineStatus never marks COMPLETED when retrieval succeeds but synthesis is partial or failed", () => {
        expect(computePipelineStatus({
            retrievalStatus: "SOURCES_RETRIEVED",
            evidenceStatus: "EVIDENCE_COMPLETE",
            synthesisStatus: "PARTIAL",
            renderingStatus: "FINALIZED",
        }).overallStatus).toBe("PARTIALLY_COMPLETED");

        expect(computePipelineStatus({
            retrievalStatus: "SOURCES_RETRIEVED",
            evidenceStatus: "EVIDENCE_COMPLETE",
            synthesisStatus: "COMPLETED",
            renderingStatus: "FINALIZED",
        }).overallStatus).toBe("COMPLETED");

        expect(computePipelineStatus({
            retrievalStatus: "RETRIEVAL_FAILED",
            evidenceStatus: "NOT_STARTED",
            synthesisStatus: "FAILED",
            renderingStatus: "FAILED",
        }).overallStatus).toBe("FAILED");
    });

    test("3. 11-section EU AI Act checklist flags missing and uncited sections honestly", () => {
        expect(REQUIRED_AI_ACT_SECTIONS).toHaveLength(11);
        const partialReport = {
            executiveSummary: "Overview.",
            sections: [
                { heading: "Regulatory timeline", content: "2 February 2025, 2 August 2025, 2 August 2026, 2 December 2026, 2 August 2027, 2 December 2027, 2 August 2028, 2030.", citationIds: ["source-001"] },
                { heading: "Risk classifications", content: "Prohibited, high-risk, limited, and minimal risk tiers under the amended Regulation (EU) 2024/1689 framework.", citationIds: [] }, // uncited!
            ],
            sources: [{ id: "source-001" }],
        };
        const checklist = buildSectionCoverageChecklist(partialReport, RESEARCH_DOMAINS.AI_LEGISLATION);
        expect(checklist).toHaveLength(11);
        expect(checklist.find((s) => s.key === "executive_summary").status).toBe("completed");
        expect(checklist.find((s) => s.key === "regulatory_timeline").status).toBe("completed");
        expect(checklist.find((s) => s.key === "risk_classifications").status).toBe("partial");
        expect(checklist.find((s) => s.key === "penalties_enforcement").status).toBe("unavailable");
        expect(checklist.find((s) => s.key === "source_directory").status).toBe("completed");
    });

    test("4. EU AI Act timeline validator checks all 8 amended dates and flags 2030 misuse", () => {
        const complete = validateEuAiActTimeline(
            "2 February 2025 prohibited practices; 2 August 2025 GPAI; 2 August 2026 general application; 2 December 2026 new prohibited practices; 2 August 2027 pre-August 2025 GPAI transition; 2 December 2027 Annex III high-risk; 2 August 2028 Annex I high-risk; 2030 specific public-authority transitional provisions.",
        );
        expect(complete.valid).toBe(true);
        expect(complete.matchedCount).toBe(8);

        const wrong2030 = validateEuAiActTimeline("2030 is the deadline for all high-risk AI systems.");
        expect(wrong2030.valid).toBe(false);
        expect(wrong2030.warnings.length).toBeGreaterThan(0);
    });

    test("5. Article 99 penalty validator verifies €35M/7%, €15M/3%, €7.5M/1%, and SME/startup cap", () => {
        const full = validateArticle99Penalties(
            "Prohibited practices: €35 million or 7% annual turnover. Other operator obligations: €15 million or 3%. Incorrect or misleading info: €7.5 million or 1%. Under Article 99(6), for SMEs and startups the fine is capped at whichever is lower of the amount or percentage.",
        );
        expect(full.valid).toBe(true);

        const incomplete = validateArticle99Penalties("Up to €35 million or 7% of global turnover.");
        expect(incomplete.valid).toBe(false);
        expect(incomplete.missing.length).toBe(3);
    });
});
