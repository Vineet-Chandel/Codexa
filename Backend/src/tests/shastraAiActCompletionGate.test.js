const {
    REQUIRED_AI_ACT_SECTIONS,
    buildSectionCoverageChecklist,
    validateEuAiActTimeline,
    validateArticle99Penalties,
    computePipelineStatus,
} = require("../services/shastra/sourceIntelligence");
const { orchestrateShastraResponse } = require("../services/shastra/responseOrchestrator");
const { RESEARCH_DOMAINS } = require("../services/shastra/researchContext");

async function* mockIntroThenBrokenJson(intro, brokenJson) {
    yield { choices: [{ delta: { content: intro } }] };
    yield { choices: [{ delta: { content: "\n<<<SHASTRA_JSON>>>\n" } }] };
    yield { choices: [{ delta: { content: brokenJson } }] };
}

describe("ShastraAI Deep Research Completion Gate & EU AI Act Legal Validation", () => {
    test("1. Separates retrieval, evidence, synthesis, and rendering — retrieval alone never marks COMPLETED", () => {
        expect(
            computePipelineStatus({
                retrievalStatus: "SOURCES_RETRIEVED",
                evidenceStatus: "EVIDENCE_COMPLETE",
                synthesisStatus: "NOT_STARTED",
                renderingStatus: "NOT_STARTED",
            }).overallStatus,
        ).toBe("PARTIALLY_COMPLETED");

        expect(
            computePipelineStatus({
                retrievalStatus: "SOURCES_RETRIEVED",
                evidenceStatus: "EVIDENCE_COMPLETE",
                synthesisStatus: "PARTIAL",
                renderingStatus: "FINALIZED",
            }).overallStatus,
        ).toBe("PARTIALLY_COMPLETED");

        expect(
            computePipelineStatus({
                retrievalStatus: "SOURCES_RETRIEVED",
                evidenceStatus: "EVIDENCE_COMPLETE",
                synthesisStatus: "COMPLETED",
                renderingStatus: "FINALIZED",
            }).overallStatus,
        ).toBe("COMPLETED");

        expect(
            computePipelineStatus({
                retrievalStatus: "RETRIEVAL_FAILED",
                evidenceStatus: "NOT_STARTED",
                synthesisStatus: "FAILED",
                renderingStatus: "FAILED",
            }).overallStatus,
        ).toBe("FAILED");
    });

    test("2. Evaluates all 11 mandatory EU AI Act deliverable sections honestly", () => {
        expect(REQUIRED_AI_ACT_SECTIONS).toHaveLength(11);
        const partialReport = {
            executiveSummary: "Overview of Regulation (EU) 2024/1689 as amended.",
            sections: [
                {
                    heading: "Regulatory timeline",
                    content: "Covers the amended post-Omnibus dates including 2 Feb 2025, 2 Aug 2025, 2 Aug 2026, 2 Dec 2026, 2 Aug 2027, 2 Dec 2027, and 2 Aug 2028.",
                    citationIds: ["source-001"],
                },
                {
                    heading: "Penalties and enforcement",
                    content: "Article 99 sets maximum fines without inline citations attached in this mock entry to verify partial detection.",
                    citationIds: [],
                },
            ],
            sources: [{ id: "source-001", url: "https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:02024R1689-20260727" }],
        };
        const checklist = buildSectionCoverageChecklist(partialReport, RESEARCH_DOMAINS.AI_LEGISLATION);
        expect(checklist).toHaveLength(11);
        expect(checklist.find((s) => s.key === "executive_summary").status).toBe("completed");
        expect(checklist.find((s) => s.key === "regulatory_timeline").status).toBe("completed");
        expect(checklist.find((s) => s.key === "penalties_enforcement").status).toBe("partial");
        expect(checklist.find((s) => s.key === "indian_saas_case_study").status).toBe("unavailable");
        expect(checklist.find((s) => s.key === "source_directory").status).toBe("completed");
    });

    test("3. Timeline validator verifies all 8 amended dates and flags 2030 misrepresentation", () => {
        const goodText =
            "Timeline: 2 February 2025 prohibited practices; 2 August 2025 GPAI; 2 August 2026 general application; 2 December 2026 new Article 5 prohibitions; 2 August 2027 pre-August 2025 GPAI transition; 2 December 2027 Annex III high-risk; 2 August 2028 Annex I high-risk; 2030 specific large-scale IT/public-authority transitional provisions.";
        expect(validateEuAiActTimeline(goodText)).toMatchObject({ valid: true, matchedCount: 8, totalExpected: 8, warnings: [] });

        const badText = "Under the law, 2030 applies to all general high-risk systems.";
        const res = validateEuAiActTimeline(badText);
        expect(res.valid).toBe(false);
        expect(res.missingDates.length).toBeGreaterThan(0);
        expect(res.warnings.length).toBeGreaterThan(0);
    });

    test("4. Article 99 penalty validator checks all 3 maximum fine tiers + SME/startup lower-of cap", () => {
        const complete =
            "Prohibited practices: €35 million or 7% worldwide annual turnover. Other obligations: €15 million or 3%. Incorrect or misleading info: €7.5 million or 1%. Under Article 99(6), for SMEs including startups, the fine is capped at the lower of the two amounts.";
        expect(validateArticle99Penalties(complete)).toMatchObject({
            valid: true,
            has35m: true,
            has15m: true,
            has75m: true,
            hasSmeCap: true,
        });

        const incomplete = "Fines can reach €35 million or 7%.";
        expect(validateArticle99Penalties(incomplete).valid).toBe(false);
        expect(validateArticle99Penalties(incomplete).missing).toHaveLength(3);
    });

    test("5. Regression: streaming intro + broken/truncated JSON emits replaceContent with FULL fallback report", async () => {
        const events = [];
        const fullFallbackReport = "# EU AI Act Report\n\n" + "Full compliance analysis covering all obligations and penalties. ".repeat(12);

        const res = await orchestrateShastraResponse({
            message: "Comprehensive research report on the EU AI Act Regulation (EU) 2024/1689 for Indian SaaS companies.",
            researchMode: "deep",
            streamStructuredIntro: true,
            emit: (e) => {
                events.push(e);
                return true;
            },
            researchFn: async () => ({
                status: "partial",
                researchStatus: "PARTIALLY_COMPLETED",
                researchDomain: RESEARCH_DOMAINS.AI_LEGISLATION,
                schemaSelected: "regulatory_legal",
                pipelineStatus: computePipelineStatus({
                    retrievalStatus: "SOURCES_RETRIEVED",
                    evidenceStatus: "EVIDENCE_PARTIAL",
                }),
                sources: [
                    {
                        id: "source-001",
                        title: "Consolidated Regulation (EU) 2024/1689",
                        url: "https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:02024R1689-20260727",
                        domain: "eur-lex.europa.eu",
                        country: "EU",
                        sourceType: "current_consolidated_regulation",
                        legalStatus: "effective",
                        authorityLevel: "tier_1",
                    },
                ],
                filteredOutSources: [],
                queriesRun: ["EU AI Act 2024/1689"],
                providersAttempted: [],
                retrievalDiagnostics: [],
                executionTrace: [],
            }),
            streamFn: async () => ({
                provider: "gemini",
                model: "gemini-3.5-flash-lite",
                stream: mockIntroThenBrokenJson(
                    "Short executive intro paragraph streamed first.",
                    '{"schemaVersion":"1.0","type":"research_report","title":"Truncated',
                ),
            }),
            generateFn: async ({ responseFormat }) => {
                if (responseFormat?.type === "json_object") {
                    // Simulate repair also failing to return valid JSON
                    return { content: '{"still_broken":' };
                }
                // Plain Markdown fallback succeeds with full 700+ char report!
                return { content: fullFallbackReport };
            },
        });

        expect(res.validation.fellBack).toBe(true);
        expect(res.content).toBe(fullFallbackReport);
        expect(res.pipelineStatus.synthesis).toBe("PARTIAL");
        expect(res.pipelineStatus.overallStatus).toBe("PARTIALLY_COMPLETED");
        expect(res.researchRecordPayload).not.toBeNull();

        // CRITICAL ASSERTION: Live client MUST receive replaceContent (never stuck on 1-paragraph intro!)
        const replaceEvent = events.find((e) => e.replaceContent);
        expect(replaceEvent).toBeDefined();
        expect(replaceEvent.replaceContent).toBe(fullFallbackReport);
    });
});
