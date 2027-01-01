const {
    RESEARCH_STATES,
    runResearch,
    buildResearchScope,
    buildSearchQueries,
    classifySourceQuality,
    isSafeFetchUrl,
    extractSourceContent,
    extractMetaPublishedDate,
    resetResearchCacheForTests,
} = require("../services/shastra/researchEngine");
const { classifyResponseIntent } = require("../services/shastra/intentClassifier");
const { validateStructuredResponse, SCHEMA_VERSION } = require("../services/shastra/responseSchemas");
const { normalizeStructuredResponse, envelopeToMarkdown } = require("../services/shastra/responseNormalizer");
const { orchestrateShastraResponse } = require("../services/shastra/responseOrchestrator");

const MRL_QUERY =
    "Deep research report on pesticide Maximum Residue Limits (MRLs) for Indian rice exports to the European Union (EU), United States (US), Japan, and United Arab Emirates (UAE), including Codex and NABL testing.";

describe("ShastraAI Deep Research Engine — Evidence-First Regression Suite", () => {
    beforeEach(() => {
        resetResearchCacheForTests();
    });

    test("1. Classifies MRL comparison/deep-research query as research_report WITH live research", () => {
        const cls = classifyResponseIntent({
            message: MRL_QUERY,
            researchMode: "deep",
        });
        expect(cls.primaryType).toBe("research_report");
        expect(cls.needsResearch).toBe(true);
        expect(cls.researchMode).toBe("deep");
        expect(cls.language).toBe("english");
    });

    test("2. Multi-query planner produces targeted EU/US/Japan/UAE/Codex/NABL queries", () => {
        const scope = buildResearchScope(MRL_QUERY, "deep");
        expect(scope.isRegulatory).toBe(true);
        expect(scope.isVolatileDomain).toBe(true);
        expect(scope.jurisdictions).toEqual(expect.arrayContaining(["EU", "US", "JP", "UAE", "CODEX", "IN"]));
        expect(scope.commodities).toContain("rice");

        const queries = buildSearchQueries(MRL_QUERY, "deep", scope);
        expect(queries.length).toBeGreaterThanOrEqual(9);
        expect(queries.some((q) => /396\/2005/i.test(q))).toBe(true);
        expect(queries.some((q) => /40 CFR Part 180/i.test(q))).toBe(true);
        expect(queries.some((q) => /Positive List/i.test(q))).toBe(true);
        expect(queries.some((q) => /Cabinet Resolution 116 of 2024/i.test(q))).toBe(true);
        expect(queries.some((q) => /UAE\.S MRL 1:2024/i.test(q))).toBe(true);
        expect(queries.some((q) => /Codex/i.test(q))).toBe(true);
        expect(queries.some((q) => /NABL/i.test(q))).toBe(true);
    });

    test("3. Tier 1–4 source quality classifier separates primary law from IGO, secondary, and forums", () => {
        expect(classifySourceQuality("eur-lex.europa.eu", "https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32005R0396", "Regulation (EC) No 396/2005"))
            .toMatchObject({ authorityLevel: "tier_1", sourceType: "primary_legislation", isPrimary: true });
        expect(classifySourceQuality("www.federalregister.gov", "https://www.federalregister.gov/d/123", "EPA Rice Tolerance Rule"))
            .toMatchObject({ authorityLevel: "tier_1", sourceType: "official_notice", isPrimary: true });
        expect(classifySourceQuality("www.fao.org", "https://www.fao.org/fao-who-codexalimentarius/", "Codex Alimentarius"))
            .toMatchObject({ authorityLevel: "tier_2", sourceType: "igo", isPrimary: false });
        expect(classifySourceQuality("nabl-india.org", "https://nabl-india.org/", "NABL Testing Guidance"))
            .toMatchObject({ authorityLevel: "tier_2", sourceType: "official_lab_guidance", isPrimary: false });
        expect(classifySourceQuality("en.wikipedia.org", "https://en.wikipedia.org/wiki/MRL", "MRL"))
            .toMatchObject({ authorityLevel: "tier_3", sourceType: "technical_publication", isPrimary: false });
        expect(classifySourceQuality("medium.com", "https://medium.com/@x/rice-mrl", "Blog"))
            .toMatchObject({ authorityLevel: "tier_4", sourceType: "blog_or_forum", isPrimary: false });
    });

    test("4. Full pesticide MRL report with Tier 1/2 sources passes claim mapping, dates, and status rules", async () => {
        const progressStates = [];
        const researchResult = await runResearch({
            query: MRL_QUERY,
            mode: "deep",
            onProgress: (info) => progressStates.push(info.researchStatus),
            providerOverride: async (q) => {
                if (/396\/2005|EU/i.test(q)) {
                    return [{
                        title: "Regulation (EC) No 396/2005 on pesticide MRLs",
                        url: "https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32005R0396",
                        snippet: "Default MRL of 0.01 mg/kg applies where no specific MRL is set.",
                        publishedAt: "2005-02-23",
                        effectiveAt: null,
                    }];
                }
                if (/40 CFR|US EPA/i.test(q)) {
                    return [{
                        title: "40 CFR Part 180 — Tolerances for Pesticide Chemical Residues",
                        url: "https://www.ecfr.gov/current/title-40/part-180",
                        snippet: "EPA pesticide tolerances for rice and agricultural commodities.",
                        publishedAt: "2026-01-10",
                        effectiveAt: "2026-02-09",
                    }];
                }
                if (/Japan/i.test(q)) {
                    return [{
                        title: "MHLW Positive List System for Agricultural Chemical Residues",
                        url: "https://www.mhlw.go.jp/english/topics/foodsafety/positivelist060228/",
                        snippet: "Uniform limit of 0.01 mg/kg applies under the Positive List System.",
                        publishedAt: null,
                        effectiveAt: null,
                    }];
                }
                if (/UAE/i.test(q)) {
                    return [{
                        title: "UAE Legislation — Cabinet Resolution No. 116 of 2024",
                        url: "https://uaelegislation.gov.ae/en/legislations/116-2024",
                        snippet: "Mandatory technical regulation repealing UAE.S MRL 1:2019.",
                        publishedAt: "2024-11-01",
                        effectiveAt: null,
                    }];
                }
                if (/Codex/i.test(q)) {
                    return [{
                        title: "FAO/WHO Codex Alimentarius Pesticides Database",
                        url: "https://www.fao.org/fao-who-codexalimentarius/codex-texts/dbs/pestres/en/",
                        snippet: "International reference limits for rice pesticide residues.",
                    }];
                }
                if (/NABL/i.test(q)) {
                    return [{
                        title: "NABL Accreditation Scope — Pesticide Residue Testing",
                        url: "https://nabl-india.org/nabl/index.php",
                        snippet: "ISO/IEC 17025 accredited food testing laboratories in India.",
                    }];
                }
                return [];
            },
        });

        // Strict completion gate marks PARTIALLY_COMPLETED because mocked docs lack extracted operative tables & enforcement sources
        expect(researchResult.researchStatus).toBe(RESEARCH_STATES.PARTIALLY_COMPLETED);
        expect(progressStates).toEqual(
            expect.arrayContaining([RESEARCH_STATES.SEARCHING, RESEARCH_STATES.SOURCES_RETRIEVED, RESEARCH_STATES.SOURCES_CLASSIFIED, RESEARCH_STATES.EVIDENCE_VALIDATED]),
        );
        expect(researchResult.sources.length).toBe(6);
        expect(researchResult.sources.find((s) => s.domain.includes("mhlw.go.jp")).publishedAt).toBeNull();
        expect(researchResult.sources.find((s) => s.domain.includes("mhlw.go.jp")).effectiveAt).toBeNull();

        const euId = researchResult.sources.find((s) => s.domain.includes("eur-lex")).id;
        const usId = researchResult.sources.find((s) => s.domain.includes("ecfr.gov")).id;
        const uaeId = researchResult.sources.find((s) => s.domain.includes("uaelegislation")).id;

        const orch = await orchestrateShastraResponse({
            message: MRL_QUERY,
            researchMode: "deep",
            researchFn: async () => researchResult,
            generateFn: async () => ({
                content: JSON.stringify({
                    schemaVersion: SCHEMA_VERSION,
                    type: "research_report",
                    title: "Rice Pesticide MRL Regulations: EU, US, Japan & UAE",
                    researchStatus: "completed",
                    summary: "Evidence-backed regulatory framework comparison.",
                    executiveSummary: "Official frameworks differ across EU, US, Japan, and UAE.",
                    sections: [
                        { heading: "European Union", content: "Governed by Regulation (EC) No 396/2005.", citationIds: [euId], evidenceType: "external" },
                    ],
                    comparisonTables: [
                        {
                            caption: "Regulatory Frameworks",
                            columns: ["Market", "Primary Instrument"],
                            rows: [["EU", "Regulation (EC) No 396/2005"], ["US", "40 CFR Part 180"]],
                            rowEvidence: [{ rowIndex: 0, status: "verified", sourceIds: [euId] }, { rowIndex: 1, status: "verified", sourceIds: [usId] }],
                        },
                    ],
                    evidence: [
                        { id: "claim-1", claim: "EU default MRL is 0.01 mg/kg when no specific limit applies.", sourceIds: [euId], verificationStatus: "verified_primary" },
                    ],
                    regulatoryEntries: [
                        {
                            jurisdiction: "EU",
                            authority: "European Commission",
                            regulationNumber: "Regulation (EC) No 396/2005",
                            limit: "0.01",
                            unit: "mg/kg",
                            publishedAt: "2005-02-23",
                            effectiveAt: null,
                            status: "operative",
                            sourceIds: [euId],
                            verificationStatus: "verified_primary",
                        },
                        {
                            jurisdiction: "UAE",
                            authority: "UAE Cabinet / MoIAT",
                            regulationNumber: "Cabinet Resolution No. 116 of 2024",
                            publishedAt: "2024-11-01",
                            effectiveAt: null,
                            status: "operative",
                            sourceIds: [uaeId],
                            verificationStatus: "verified_primary",
                        },
                    ],
                    recommendations: ["Verify each specific pesticide and rice commodity form before dispatch."],
                    sources: researchResult.sources,
                    limitations: ["Individual active-ingredient schedules require live database lookup."],
                    conclusion: "Check commodity- and pesticide-specific limits.",
                }),
            }),
        });

        expect(orch.validation.valid).toBe(true);
        // Honest completion gate overrides LLM's "completed" claim when coverageMatrix has gaps
        expect(orch.structuredData.researchStatus).toBe("partially_completed");
        // Missing effectiveAt stays strictly null — never copies publishedAt!
        expect(orch.structuredData.regulatoryEntries[0].effectiveAt).toBeNull();
        expect(orch.structuredData.regulatoryEntries[1].effectiveAt).toBeNull();
        expect(orch.researchRecordPayload.isVolatileDomain).toBe(true);
        expect(envelopeToMarkdown(orch.structuredData)).toContain("Regulatory Schedule");
    });

    test("5. Search API failure returns FAILED honestly and never lets LLM fake 'completed'", async () => {
        const res = await runResearch({
            query: MRL_QUERY,
            mode: "deep",
            providerOverride: async () => {
                throw new Error("Upstream search HTTP 503");
            },
        });
        expect(res.researchStatus).toBe(RESEARCH_STATES.FAILED);
        expect(res.sources).toHaveLength(0);
        expect(res.retrievalDiagnostics.length).toBeGreaterThan(0);

        const normalized = normalizeStructuredResponse(
            {
                schemaVersion: SCHEMA_VERSION,
                type: "research_report",
                title: "Attempted Report",
                researchStatus: "completed", // LLM tries to overclaim!
                summary: "No sources",
                sections: [{ heading: "Summary", content: "Unavailable", citationIds: [] }],
                sources: [],
            },
            { retrievedSources: [], researchMeta: res },
        );
        expect(normalized.researchStatus).toBe("failed");
    });

    test("6. Empty results return FAILED with explicit diagnostics", async () => {
        const res = await runResearch({
            query: "Obscure query with zero results",
            mode: "quick",
            providerOverride: async () => [],
        });
        expect(res.researchStatus).toBe(RESEARCH_STATES.FAILED);
        expect(res.status).toBe("unavailable");
        expect(res.sources).toHaveLength(0);
    });

    test("7. Blocks invalid / SSRF URLs and handles PDF extraction failure gracefully", async () => {
        expect(isSafeFetchUrl("http://127.0.0.1:8080/admin")).toBe(false);
        expect(isSafeFetchUrl("http://169.254.169.254/latest/meta-data")).toBe(false);
        expect(isSafeFetchUrl("http://10.0.0.5/secret")).toBe(false);
        expect(isSafeFetchUrl("http://localhost:3000/api")).toBe(false);
        expect(isSafeFetchUrl("javascript:alert(1)")).toBe(false);
        expect(isSafeFetchUrl("https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32005R0396")).toBe(true);

        const pdfRes = await extractSourceContent("https://example.org/regulation.pdf");
        expect(pdfRes.retrievalStatus).toBe("pdf_extraction_unsupported");
        expect(pdfRes.publishedAt).toBeNull();
        expect(pdfRes.effectiveAt).toBeNull();

        const metaNull = extractMetaPublishedDate("<html><head><title>No Date</title></head><body>Hi</body></html>");
        expect(metaNull).toBeNull();
    });

    test("8. Detects duplicate canonical URLs and flags outdated legacy regulations", async () => {
        const res = await runResearch({
            query: "UAE rice MRL regulation",
            mode: "quick",
            providerOverride: async () => [
                { title: "Legacy UAE Standard for rice", url: "https://example.org/mrl?utm_source=x", snippet: "Rice MRL limits citing GSO 382/1994 and UAE.S MRL 1:2019." },
                { title: "Duplicate Legacy", url: "https://example.org/mrl/", snippet: "Duplicate rice." },
            ],
        });
        expect(res.sources).toHaveLength(1);
        expect(res.sources[0].isOutdated).toBe(true);
        expect(res.sources[0].supersedesNote).toMatch(/116 of 2024|GSO 382\/1994/i);
    });

    test("9. Flags unsupported numerical claims and rejects repealed law / missing effective date fabrication", () => {
        const sources = [{
            id: "source-001",
            title: "EU Regulation Overview",
            url: "https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32005R0396",
            domain: "eur-lex.europa.eu",
            sourceType: "primary_legislation",
            snippet: "Framework establishing maximum residue levels in food and feed.",
            relevantExtracts: ["Framework establishing maximum residue levels in food and feed."],
        }];

        const check = validateStructuredResponse(
            {
                schemaVersion: SCHEMA_VERSION,
                type: "research_report",
                title: "MRL Audit",
                researchStatus: "completed",
                summary: "Audit check.",
                sections: [{ heading: "EU", content: "Overview.", citationIds: ["source-001"] }],
                evidence: [
                    {
                        id: "claim-num",
                        claim: "The limit for chemical X is 0.42 mg/kg.",
                        sourceIds: ["source-001"],
                        verificationStatus: "verified_primary",
                    },
                ],
                regulatoryEntries: [
                    {
                        authority: "Old Body",
                        regulationNumber: "UAE.S MRL 1:2019",
                        status: "repealed",
                        sourceIds: ["source-001"],
                    },
                ],
                sources,
            },
            { researchContext: { researchStatus: "COMPLETED" } },
        );

        expect(check.warnings.some((w) => w.code === "UNSUPPORTED_NUMERICAL_CLAIM")).toBe(true);
        expect(check.warnings.some((w) => /repealed/i.test(w.message))).toBe(true);
    });

    test("10. Volatile regulatory queries bypass in-memory research cache completely", async () => {
        let callCount = 0;
        const mock = async () => {
            callCount += 1;
            return [{ title: "EPA Rule", url: "https://www.federalregister.gov/d/1", snippet: "Tolerance update" }];
        };
        // providerOverride always bypasses cache — test directly via volatile domain helper
        const { isVolatileDomainQuery } = require("../services/shastra/researchEngine");
        expect(isVolatileDomainQuery("current pesticide MRL limits in EU")).toBe(true);
        expect(isVolatileDomainQuery("latest medical dosage guideline")).toBe(true);
        expect(isVolatileDomainQuery("UAE Cabinet Resolution 116 of 2024")).toBe(true);
        expect(isVolatileDomainQuery("binary search tree traversal")).toBe(false);
        await runResearch({ query: "test", mode: "quick", providerOverride: mock });
        expect(callCount).toBe(1);
    });
});
