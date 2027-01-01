const {
    DOCUMENT_TYPES,
    LEGAL_STATUSES,
    classifyLegalDocument,
    parseEcfrToleranceTable,
    parseFederalRegisterBody,
    evaluateCommodityRelevance,
    scoreSourceDimensions,
    groupAndReconcileDockets,
    buildCoverageMatrix,
    validateClaimEvidence,
    buildSourceAuditSummary,
} = require("../services/shastra/sourceIntelligence");
const { buildResearchScope } = require("../services/shastra/researchEngine");

const MRL_SCOPE = buildResearchScope(
    "Deep research report on pesticide Maximum Residue Limits (MRLs) for Indian rice exports to EU, US, Japan, and UAE",
    "deep",
);

describe("ShastraAI Source Intelligence — Multi-Domain & Regulatory Audit Suite", () => {
    // ── Exact audit cases from latest pesticide MRL result ──────────────────
    test("1. Rice-specific eCFR tolerance table extracts general limit AND separate expiring emergency exemption", () => {
        const html = `
            <h3>§ 180.586 Clothianidin; tolerances for residues.</h3>
            <p>(a) General. Compliance with the tolerance levels is measured by residues of clothianidin including its metabolites.</p>
            <table>
                <tr><td>Grain, cereal, group 15, except rice</td><td>0.05</td><td></td></tr>
                <tr><td>Rice, grain</td><td>0.01</td><td></td></tr>
                <tr><td>Rice, seed</td><td>0.01</td><td></td></tr>
            </table>
            <p>(b) Section-specific emergency exemptions.</p>
            <table>
                <tr><td>Rice, grain</td><td>0.5</td><td>12/31/27</td></tr>
            </table>
        `;
        const parsed = parseEcfrToleranceTable(html, { section: "40 CFR §180.586", targetCommodity: "rice", cutOffDate: "2027-01-01" });
        expect(parsed.activeIngredient).toBe("Clothianidin");
        expect(parsed.entries).toHaveLength(3); // Does NOT match "except rice"!
        expect(parsed.entries.find((e) => e.entryKind === "general_tolerance" && e.commodity === "Rice, grain")).toMatchObject({
            value: 0.01,
            unit: "ppm",
            legalStatus: LEGAL_STATUSES.EFFECTIVE,
            expirationDate: null,
        });
        expect(parsed.entries.find((e) => e.entryKind === "emergency_exemption")).toMatchObject({
            value: 0.5,
            unit: "ppm",
            legalStatus: LEGAL_STATUSES.EFFECTIVE,
            expirationDate: "2027-12-31",
        });
    });

    test("2. Detects Final Rule amending legumes where rice is mentioned ONLY in risk assessment (Carboxin)", () => {
        const carboxinHtml = `
            <p>Dietary risk assessment modeled residues across staple crops including rice and wheat.</p>
            <p>List of Subjects in 40 CFR Part 180</p>
            <p>§ 180.301 Carboxin; amend table: Pea and bean, dried shelled, subgroup 6C — 0.5 ppm; Lentil — 0.2 ppm.</p>
        `;
        const frAnalysis = parseFederalRegisterBody(carboxinHtml, {
            targetCommodity: "rice",
            registerType: "Rule",
            docketIds: ["EPA-HQ-OPP-2022-0455"],
            publishedAt: "2026-08-21",
        });
        expect(frAnalysis.amendedTargetCommodity).toBe(false);
        expect(frAnalysis.incidentalMentionOnly).toBe(true);

        const rel = evaluateCommodityRelevance({ frAnalysis, documentType: DOCUMENT_TYPES.FINAL_REGULATORY_RULE }, MRL_SCOPE);
        expect(rel.isRelevant).toBe(false);
        expect(rel.commodityMatch).toBe("incidental_mention_only");

        const scores = scoreSourceDimensions(
            { authorityLevel: "tier_1", legalStatus: "effective", retrievalStatus: "success", publishedAt: "2026-08-21", effectiveAt: "2026-08-21", commodityRelevance: rel },
            MRL_SCOPE,
        );
        expect(scores.relevanceLabel).toBe("irrelevant");
    });

    test("3. Recognizes Final Rule actually amending rice vs unrelated commodity rule", () => {
        const riceRuleHtml = `
            <p>EPA establishes tolerances for rice.</p>
            <p>List of Subjects in 40 CFR Part 180</p>
            <p>§ 180.695 Florpyrauxifen-benzyl; Rice, grain 0.30 ppm.</p>
        `;
        const fr = parseFederalRegisterBody(riceRuleHtml, { targetCommodity: "rice", registerType: "Rule" });
        expect(fr.amendedTargetCommodity).toBe(true);
        expect(fr.incidentalMentionOnly).toBe(false);
        const rel = evaluateCommodityRelevance({ frAnalysis: fr }, MRL_SCOPE);
        expect(rel.isRelevant).toBe(true);
        expect(rel.commodityMatch).toBe("exact_amended_or_table");
    });

    test("4. Classifies proposed EPA petitions & reconciles conflicting values under docket EPA-HQ-OPP-2026-1784", () => {
        const julHtml = `
            <p>Receipt of Pesticide Petitions Filed for Residues of Pesticide Chemicals in or on Various Commodities-April 2026</p>
            <p>PP 5E9215. (EPA-HQ-OPP-2026-1784). Requests to establish a tolerance for residues of the herbicide, iptriazopyrid, as measured by parent and metabolite, in or on rice, grain at 0.60 parts per million (ppm).</p>
        `;
        const augHtml = `
            <p>Receipt of Pesticide Petitions Filed for Residues of Pesticide Chemicals in or on Various Commodities-June 2026</p>
            <p>PP 5E9215. (EPA-HQ-OPP-2026-1784). Requests to establish a tolerance for residues of the herbicide, iptriazopyrid, as measured by parent and metabolite, in or on rice, grain at 0.90 parts per million (ppm).</p>
        `;

        const julAnalysis = parseFederalRegisterBody(julHtml, { targetCommodity: "rice", registerType: "Proposed Rule", publishedAt: "2026-07-06" });
        const augAnalysis = parseFederalRegisterBody(augHtml, { targetCommodity: "rice", registerType: "Proposed Rule", publishedAt: "2026-08-20" });

        expect(julAnalysis.proposedEntries[0]).toMatchObject({ docketId: "EPA-HQ-OPP-2026-1784", pesticide: "iptriazopyrid", value: 0.6, unit: "ppm", legalStatus: "proposed" });
        expect(augAnalysis.proposedEntries[0]).toMatchObject({ docketId: "EPA-HQ-OPP-2026-1784", pesticide: "iptriazopyrid", value: 0.9, unit: "ppm", legalStatus: "proposed" });

        const sJul = {
            id: "source-001",
            url: "https://www.federalregister.gov/d/2026-13557",
            publishedAt: "2026-07-06",
            ...classifyLegalDocument({ domain: "www.federalregister.gov", title: "Receipt of Pesticide Petitions Filed", registerType: "Proposed Rule", actionText: "Notice of filing of petitions." }),
            frAnalysis: julAnalysis,
        };
        const sAug = {
            id: "source-002",
            url: "https://www.federalregister.gov/d/2026-16976",
            publishedAt: "2026-08-20",
            ...classifyLegalDocument({ domain: "www.federalregister.gov", title: "Receipt of Pesticide Petitions Filed", registerType: "Proposed Rule", actionText: "Notice of filing of petitions." }),
            frAnalysis: augAnalysis,
        };

        expect(sJul.documentType).toBe(DOCUMENT_TYPES.PETITION_NOTICE);
        expect(sJul.legalStatus).toBe(LEGAL_STATUSES.PROPOSED);
        expect(sJul.isOperative).toBe(false);

        const groups = groupAndReconcileDockets([sJul, sAug]);
        expect(groups).toHaveLength(1);
        expect(groups[0]).toMatchObject({
            docketId: "EPA-HQ-OPP-2026-1784",
            pesticide: "iptriazopyrid",
            hasFinalRule: false,
            hasConflictingValues: true,
            statusSummary: "multiple_proposed_values_no_final_rule",
        });
        expect(groups[0].versions).toHaveLength(2);
    });

    test("5. Rejects historical superseded regulation, inaccessible annex, missing effective date, pesticide/commodity mismatch & unsupported number", () => {
        const oldLaw = classifyLegalDocument({
            domain: "example.org",
            title: "UAE.S MRL 1:2019 Pesticide Residues",
            snippet: "Technical regulation UAE.S MRL 1:2019.",
        });
        expect(oldLaw.documentType).toBe(DOCUMENT_TYPES.HISTORICAL_REGULATION);
        expect(oldLaw.legalStatus).toBe(LEGAL_STATUSES.REPEALED);

        const sourceMap = new Map([
            ["src-prop", { id: "src-prop", documentType: DOCUMENT_TYPES.PETITION_NOTICE, documentTypeLabel: "Petition Notice", legalStatus: "proposed", relevanceLabel: "proposed_context", frAnalysis: { proposedEntries: [{ value: 0.9, unit: "ppm", pesticide: "iptriazopyrid", commodity: "rice, grain" }] } }],
            ["src-old", { id: "src-old", isOutdated: true, legalStatus: "repealed", relevanceLabel: "low" }],
            ["src-irrel", { id: "src-irrel", legalStatus: "effective", relevanceLabel: "irrelevant", commodityRelevance: { isRelevant: false, reason: "Legumes only" } }],
            ["src-ecfr", { id: "src-ecfr", legalStatus: "effective", relevanceLabel: "high", effectiveAt: null, extractedEntries: [{ pesticide: "Florpyrauxifen-benzyl", commodity: "Rice, grain", value: 0.3, unit: "ppm", legalStatus: "effective" }] }],
        ]);

        // Proposed petition cannot validate operative tolerance
        expect(validateClaimEvidence({ sourceId: "src-prop", legalStatus: "effective", value: 0.9, unit: "ppm" }, sourceMap).verificationStatus).toBe("proposed_not_operative");
        // Repealed law rejected
        expect(validateClaimEvidence({ sourceId: "src-old", legalStatus: "effective" }, sourceMap).verificationStatus).toBe("rejected_outdated_source");
        // Irrelevant Carboxin rule rejected
        expect(validateClaimEvidence({ sourceId: "src-irrel", legalStatus: "effective" }, sourceMap).verificationStatus).toBe("rejected_irrelevant_source");
        // Unsupported numerical value rejected
        expect(validateClaimEvidence({ sourceId: "src-ecfr", legalStatus: "effective", value: 9.99, unit: "ppm" }, sourceMap).verificationStatus).toBe("unsupported_number");
        // Incorrect pesticide matching caught
        expect(validateClaimEvidence({ sourceId: "src-ecfr", legalStatus: "effective", pesticide: "Tricyclazole", commodity: "Rice, grain", value: 0.3, unit: "ppm" }, sourceMap).verificationStatus).toBe("partially_verified");
        // Incorrect commodity matching caught
        expect(validateClaimEvidence({ sourceId: "src-ecfr", legalStatus: "effective", pesticide: "Florpyrauxifen-benzyl", commodity: "Wheat, grain", value: 0.3, unit: "ppm" }, sourceMap).verificationStatus).toBe("partially_verified");
        // Missing effective date flagged honestly
        const missingEff = validateClaimEvidence({ sourceId: "src-ecfr", legalStatus: "effective", pesticide: "Florpyrauxifen-benzyl", commodity: "Rice, grain", value: 0.3, unit: "ppm", effectiveDate: null }, sourceMap);
        expect(missingEff.issues.some((i) => /effective date/i.test(i))).toBe(true);
    });

    test("6. Coverage matrix marks missing/blocked jurisdictions & computes honest audit summary", () => {
        const sources = [
            { id: "s1", country: "EU", authorityLevel: "tier_1", documentType: DOCUMENT_TYPES.PRIMARY_LEGISLATION, isPrimary: true, isFrameworkOnly: true, legalStatus: "effective", retrievalStatus: "partial_extract", relevanceLabel: "framework_only" },
            { id: "s2", country: "US", authorityLevel: "tier_1", documentType: DOCUMENT_TYPES.CURRENT_CONSOLIDATED_REGULATION, isPrimary: true, legalStatus: "effective", retrievalStatus: "success", relevanceLabel: "high", extractedEntries: [{ legalStatus: "effective" }] },
            { id: "s3", country: "US", authorityLevel: "tier_1", documentType: DOCUMENT_TYPES.FINAL_REGULATORY_RULE, isPrimary: true, legalStatus: "effective", retrievalStatus: "success", relevanceLabel: "irrelevant" },
        ];
        const matrix = buildCoverageMatrix(MRL_SCOPE, sources, [{ provider: "direct:uae", status: "blocked_403" }]);
        expect(matrix.headers).toContain("Individual Rice MRLs");
        expect(matrix.items.find((m) => m.country === "EU")).toMatchObject({ framework: "verified", individualRiceMRLs: "missing", officialSource: "verified" });
        expect(matrix.items.find((m) => m.country === "US")).toMatchObject({ framework: "verified", individualRiceMRLs: "verified", officialSource: "verified" });
        expect(matrix.items.find((m) => m.country === "JP")).toMatchObject({ framework: "missing", officialSource: "missing" });
        expect(matrix.items.find((m) => m.country === "UAE")).toMatchObject({ officialSource: "blocked" });

        const summary = buildSourceAuditSummary(sources, [{ passed: true }, { passed: false }], matrix);
        expect(summary).toMatchObject({
            retrievedCount: 3,
            relevantCount: 2,
            irrelevantCount: 1,
            primaryLegalCount: 3,
            frameworkOnlyCount: 1,
            claimsPassedCount: 1,
            claimsTotalCount: 2,
        });
    });

    test("7. Reusability across domains: tax legislation, import regs, software docs, academic literature & environmental standards", () => {
        expect(classifyLegalDocument({ domain: "www.irs.gov", title: "IRS Tax Guidance" }).documentType).toBe(DOCUMENT_TYPES.OFFICIAL_GOVERNMENT_GUIDANCE);
        expect(classifyLegalDocument({ domain: "www.govinfo.gov", title: "Import Tariff Statute" }).documentType).toBe(DOCUMENT_TYPES.PRIMARY_LEGISLATION);
        expect(classifyLegalDocument({ domain: "postgresql.org", url: "https://www.postgresql.org/docs/current/", title: "PostgreSQL Docs" }).authorityLevel).toBe("tier_2");
        expect(classifyLegalDocument({ domain: "pubmed.ncbi.nlm.nih.gov", title: "Tricyclazole study" }).documentType).toBe(DOCUMENT_TYPES.SCIENTIFIC_PUBLICATION);
        expect(classifyLegalDocument({ domain: "www.iso.org", title: "ISO 14001 Environmental Management" }).documentType).toBe(DOCUMENT_TYPES.TECHNICAL_STANDARD);
        expect(classifyLegalDocument({ domain: "example-blog.com", title: "Draft consultation draft regulation" }).documentType).toBe(DOCUMENT_TYPES.DRAFT_REGULATION);
    });
});
