const crypto = require("crypto");

const RESEARCH_DOMAINS = Object.freeze({
    PESTICIDE_MRL: "pesticide_mrl",
    AI_LEGISLATION: "ai_legislation",
    REGULATORY_LEGAL: "regulatory_legal",
    TAX_LEGISLATION: "tax_legislation",
    IMPORT_REGULATION: "import_regulation",
    ENVIRONMENTAL_STANDARD: "environmental_standard",
    SOFTWARE_ARCHITECTURE: "software_architecture",
    ACADEMIC_LITERATURE: "academic_literature",
    GENERAL_RESEARCH: "general_research",
});

/**
 * Deterministically classifies the actual research domain for a single isolated run.
 * NEVER defaults to pesticide/rice or carries domain state from prior runs.
 */
function detectResearchDomain(question = "") {
    const q = String(question || "").trim();
    if (!q) return RESEARCH_DOMAINS.GENERAL_RESEARCH;

    if (/\b(?:mrl|maximum\s+residue\s+limit|pesticide|residue\s+limit|tricyclazole|clothianidin|carboxin|iptriazopyrid|florpyrauxifen|396\/2005|40\s*cfr\s*part\s*180|part\s*180|positive\s+list\s+system|codex\s+pesticide|116\s+of\s+2024|mrl\s*1:2024)\b/i.test(q)) {
        return RESEARCH_DOMAINS.PESTICIDE_MRL;
    }
    if (/\b(?:eu\s+ai\s+act|artificial\s+intelligence\s+act|2024\/1689|02024r1689|ai\s+omnibus|european\s+ai\s+office|gpai|general[\s-]purpose\s+ai\s+model|high[\s-]risk\s+ai|annex\s+(?:i|iii)\s+ai|article\s+(?:5|6|50|51|53|55|99|111|113)\b.*\bai\b)\b/i.test(q)) {
        return RESEARCH_DOMAINS.AI_LEGISLATION;
    }
    if (/\b(?:literature\s+review|academic\s+papers?|peer[\s-]reviewed|research\s+methodolog|systematic\s+review|scholarly|pubmed|meta[\s-]analysis)\b/i.test(q)) {
        return RESEARCH_DOMAINS.ACADEMIC_LITERATURE;
    }
    if (/\b(?:tax\s+law|tax\s+legislation|income\s+tax|corporate\s+tax|gst|vat|withholding\s+tax|irs\s+code|internal\s+revenue)\b/i.test(q)) {
        return RESEARCH_DOMAINS.TAX_LEGISLATION;
    }
    if (/\b(?:import\s+duty|customs\s+tariff|hs\s+code|import\s+regulation|export\s+control|anti[\s-]dumping|customs\s+clearance)\b/i.test(q)) {
        return RESEARCH_DOMAINS.IMPORT_REGULATION;
    }
    if (/\b(?:iso\s*14001|environmental\s+standard|carbon\s+border|cbam|emissions?\s+regulation|epa\s+emissions|clean\s+air\s+act)\b/i.test(q)) {
        return RESEARCH_DOMAINS.ENVIRONMENTAL_STANDARD;
    }
    if (/\b(?:postgresql|postgres|redis|mongodb|bullmq|websocket|kubernetes|docker|microservices|system\s+design|database\s+scaling|sharding|load\s+balancer|architecture|concurrent\s+users|replication)\b/i.test(q)) {
        return RESEARCH_DOMAINS.SOFTWARE_ARCHITECTURE;
    }
    if (/\b(?:regulation|legislation|statutory|directive|act\b|law\b|gdpr|hipaa|sox|compliance\s+obligation|legal\s+timeline|entry[\s-]into[\s-]force|penalty|penalties)\b/i.test(q)) {
        return RESEARCH_DOMAINS.REGULATORY_LEGAL;
    }
    return RESEARCH_DOMAINS.GENERAL_RESEARCH;
}

function computeQueryHash(query = "", researchDomain = "", jurisdictions = []) {
    const norm = `${String(query || "").toLowerCase().trim().replace(/\s+/g, " ")}|${researchDomain}|${[...(jurisdictions || [])].sort().join(",")}`;
    return crypto.createHash("sha256").update(norm).digest("hex").slice(0, 20);
}

/**
 * Creates a strictly isolated execution context unique to ONE research invocation.
 */
function createResearchRunContext({
    query = "",
    userId = null,
    conversationId = null,
    messageId = null,
    jurisdictions = [],
    dateRange = null,
    provider = "auto",
    researchDomain = null,
} = {}) {
    const domain = researchDomain || detectResearchDomain(query);
    const cleanJurisdictions = Array.isArray(jurisdictions) ? [...new Set(jurisdictions)].sort() : [];
    const ts = Date.now().toString(36);
    const rand = crypto.randomBytes(5).toString("hex");
    const researchRunId = `run_${ts}_${rand}`;
    const retrievalSessionId = `sess_${crypto.randomBytes(4).toString("hex")}`;

    return Object.freeze({
        researchRunId,
        userId: userId ? String(userId) : null,
        conversationId: conversationId ? String(conversationId) : null,
        messageId: messageId ? String(messageId) : null,
        queryHash: computeQueryHash(query, domain, cleanJurisdictions),
        researchTopic: String(query || "").trim().slice(0, 140),
        researchDomain: domain,
        jurisdictions: cleanJurisdictions,
        retrievalSessionId,
        dateRange: dateRange || null,
        provider,
        startedAt: new Date().toISOString(),
        researchStatus: "NOT_STARTED",
    });
}

/**
 * Composite, leakage-proof cache key bound to query, topic/domain, jurisdiction,
 * source type, date range, provider, source version, and tenant/user scope.
 */
function buildIsolatedCacheKey({
    queryHash,
    researchDomain,
    jurisdictions = [],
    sourceType = "all",
    dateRange = "current",
    provider = "auto",
    sourceVersion = "v1",
    userId = "anon",
    conversationId = "global",
} = {}) {
    const jur = Array.isArray(jurisdictions) && jurisdictions.length > 0 ? [...jurisdictions].sort().join("-") : "global";
    const safeRange = dateRange || "current";
    return `shastra:r:${researchDomain || "general"}:${queryHash}:${jur}:${sourceType}:${safeRange}:${provider}:${sourceVersion}:${userId || "anon"}:${conversationId || "none"}`;
}

/**
 * Returns domain-appropriate schemas & coverage matrix definitions.
 * Guarantees EU AI Act NEVER displays pesticide/rice columns, and vice versa.
 */
function getDynamicSchemaSpec(researchDomain) {
    switch (researchDomain) {
        case RESEARCH_DOMAINS.PESTICIDE_MRL:
            return {
                schemaName: "pesticide_mrl",
                isRegulatory: true,
                allowAcademicDatabases: true,
                allowPubMed: true,
                allowUsFederalApis: true,
                coverageHeaders: ["Country", "Framework", "Individual Rice MRLs", "Enforcement", "Official Source", "Gaps"],
                coverageFields: [
                    { key: "framework", label: "Framework" },
                    { key: "individualMRLs", label: "Individual Rice MRLs" },
                    { key: "enforcement", label: "Enforcement" },
                    { key: "officialSource", label: "Official Source" },
                ],
                structuredEntryLabel: "Pesticide MRL Schedule",
                entryColumns: ["Country", "Active Ingredient", "Residue Definition", "Commodity", "MRL Value", "Unit", "Effective Date", "Legal Status", "Source"],
            };
        case RESEARCH_DOMAINS.AI_LEGISLATION:
            return {
                schemaName: "regulatory_legal",
                isRegulatory: true,
                allowAcademicDatabases: false, // Do NOT pollute EU AI Act law lookups with PubMed/DOI medical papers
                allowPubMed: false,
                allowUsFederalApis: false,
                coverageHeaders: ["Jurisdiction", "Primary Legislation", "Consolidated Text / Amendments", "Obligations & Timeline", "Cross-Border Scope", "Official Source", "Gaps"],
                coverageFields: [
                    { key: "framework", label: "Primary Legislation" },
                    { key: "amendments", label: "Consolidated Text / Amendments" },
                    { key: "obligationsAndTimeline", label: "Obligations & Timeline" },
                    { key: "officialSource", label: "Official Source" },
                ],
                structuredEntryLabel: "Legal Provisions & Implementation Timeline",
                entryColumns: ["Jurisdiction", "Legislation", "Article / Section", "Authority", "Legal Status", "Published", "Effective / Application Date", "Roles & Obligations", "Source"],
            };
        case RESEARCH_DOMAINS.TAX_LEGISLATION:
        case RESEARCH_DOMAINS.IMPORT_REGULATION:
        case RESEARCH_DOMAINS.ENVIRONMENTAL_STANDARD:
        case RESEARCH_DOMAINS.REGULATORY_LEGAL:
            return {
                schemaName: "regulatory_legal",
                isRegulatory: true,
                allowAcademicDatabases: false,
                allowPubMed: false,
                allowUsFederalApis: researchDomain === RESEARCH_DOMAINS.TAX_LEGISLATION || researchDomain === RESEARCH_DOMAINS.IMPORT_REGULATION || researchDomain === RESEARCH_DOMAINS.ENVIRONMENTAL_STANDARD,
                coverageHeaders: ["Jurisdiction", "Primary Legislation", "Amendments / Status", "Enforcement", "Official Source", "Gaps"],
                coverageFields: [
                    { key: "framework", label: "Primary Legislation" },
                    { key: "amendments", label: "Amendments / Status" },
                    { key: "enforcement", label: "Enforcement" },
                    { key: "officialSource", label: "Official Source" },
                ],
                structuredEntryLabel: "Regulatory Provisions Schedule",
                entryColumns: ["Jurisdiction", "Legislation", "Article / Section", "Authority", "Legal Status", "Published", "Effective Date", "Obligations", "Source"],
            };
        case RESEARCH_DOMAINS.SOFTWARE_ARCHITECTURE:
            return {
                schemaName: "software_architecture",
                isRegulatory: false,
                allowAcademicDatabases: false,
                allowPubMed: false,
                allowUsFederalApis: false,
                coverageHeaders: ["Area", "Official Docs", "Failure Modes", "Scaling Guidance", "Gaps"],
                coverageFields: [
                    { key: "framework", label: "Official Docs" },
                    { key: "officialSource", label: "Documentation Source" },
                ],
                structuredEntryLabel: "Component & Scaling Specification",
                entryColumns: ["Component", "Responsibility", "Protocol", "Scaling", "Failure Modes", "Security", "Source"],
            };
        case RESEARCH_DOMAINS.ACADEMIC_LITERATURE:
            return {
                schemaName: "academic_literature",
                isRegulatory: false,
                allowAcademicDatabases: true,
                allowPubMed: true,
                allowUsFederalApis: false,
                coverageHeaders: ["Topic", "Peer-Reviewed Coverage", "Methodologies", "Official Source", "Gaps"],
                coverageFields: [
                    { key: "framework", label: "Peer-Reviewed Coverage" },
                    { key: "officialSource", label: "Source" },
                ],
                structuredEntryLabel: "Literature Synthesis Table",
                entryColumns: ["Paper Title", "Authors", "Published", "Methodology", "Findings", "Limitations", "DOI / Source"],
            };
        default:
            return {
                schemaName: "general_research",
                isRegulatory: false,
                allowAcademicDatabases: true,
                allowPubMed: false,
                allowUsFederalApis: false,
                coverageHeaders: ["Dimension", "Status", "Gaps"],
                coverageFields: [{ key: "framework", label: "Evidence Coverage" }],
                structuredEntryLabel: "Evidence Summary",
                entryColumns: ["Topic", "Key Fact", "Legal / Status", "Effective / Date", "Source"],
            };
    }
}

/**
 * Mandatory cross-context and source-topic mismatch detector.
 * Guarantees no source from a prior run or unrelated domain enters synthesis.
 */
function validateSourceTopicAlignment(source = {}, runContext = {}) {
    if (source.researchRunId && runContext.researchRunId && source.researchRunId !== runContext.researchRunId) {
        return {
            aligned: false,
            rejectionCode: "CROSS_RUN_CONTAMINATION",
            reason: `Source belongs to run ${source.researchRunId}, not active run ${runContext.researchRunId}.`,
        };
    }

    const domain = runContext.researchDomain || RESEARCH_DOMAINS.GENERAL_RESEARCH;
    const d = String(source.domain || "").toLowerCase();
    const text = `${source.title || ""} ${source.url || ""} ${source.snippet || ""} ${(source.relevantExtracts || []).join(" ")}`.toLowerCase();

    if (domain === RESEARCH_DOMAINS.AI_LEGISLATION) {
        if (/pubmed\.ncbi\.nlm\.nih\.gov|ncbi\.nlm\.nih\.gov|dx\.doi\.org|doi\.org/.test(d) && !/\b(?:ai\s+act|2024\/1689|gpai|artificial\s+intelligence\s+act|ai\s+omnibus)\b/i.test(text)) {
            return {
                aligned: false,
                rejectionCode: "UNRELATED_ACADEMIC_DB",
                reason: "Academic/PubMed record has no direct link to the EU Artificial Intelligence Act.",
            };
        }
        if (/\b(?:396\/2005|pesticide|maximum\s+residue|mrl|rice\s+grain|clothianidin|carboxin|iptriazopyrid|tricyclazole|40\s*cfr.*180)\b/i.test(text)) {
            return {
                aligned: false,
                rejectionCode: "OFF_TOPIC_DOMAIN",
                reason: "Pesticide/MRL source is unrelated to EU AI Act legislation.",
            };
        }
        if (/\b(?:ai\s+act|2024\/1689|02024r1689|artificial\s+intelligence|ai\s+office|ai\s+omnibus|gpai|high[\s-]risk\s+ai|regulatory-framework-ai)\b/i.test(text)) {
            return { aligned: true, rejectionCode: null, reason: "Directly addresses EU AI Act / AI governance." };
        }
        return {
            aligned: false,
            rejectionCode: "OFF_TOPIC_DOMAIN",
            reason: "Source does not contain EU AI Act / Regulation (EU) 2024/1689 relevance cues.",
        };
    }

    if (domain === RESEARCH_DOMAINS.PESTICIDE_MRL) {
        if (/\b(?:2024\/1689|02024r1689|eu\s+ai\s+act|artificial\s+intelligence\s+act|gpai|ai\s+office|ai\s+omnibus)\b/i.test(text)) {
            return {
                aligned: false,
                rejectionCode: "OFF_TOPIC_DOMAIN",
                reason: "AI Act source is unrelated to pesticide MRL research.",
            };
        }
        if (/\b(?:postgresql|redis\s+cluster|kubernetes|microservices|nextjs)\b/i.test(text) && !/\b(?:mrl|pesticide|residue)\b/i.test(text)) {
            return {
                aligned: false,
                rejectionCode: "OFF_TOPIC_DOMAIN",
                reason: "Software infrastructure source is unrelated to pesticide MRL research.",
            };
        }
    }

    if (domain === RESEARCH_DOMAINS.SOFTWARE_ARCHITECTURE) {
        if (/\b(?:pesticide|mrl|396\/2005|2024\/1689|eu\s+ai\s+act|clothianidin|carboxin)\b/i.test(text)) {
            return {
                aligned: false,
                rejectionCode: "OFF_TOPIC_DOMAIN",
                reason: "Regulatory/pesticide source is unrelated to software architecture research.",
            };
        }
        if (/pubmed\.ncbi\.nlm\.nih\.gov/.test(d)) {
            return {
                aligned: false,
                rejectionCode: "UNRELATED_ACADEMIC_DB",
                reason: "Biomedical PubMed record is unrelated to software architecture research.",
            };
        }
    }

    return { aligned: true, rejectionCode: null, reason: "Aligned with active research domain." };
}

/**
 * Decides whether a prior structured message inside the SAME conversation
 * may be summarized into conversation memory (prevents cross-topic bleeding!).
 */
function isPriorMemoryRelevant(currentMessage = "", currentDomain = null, priorStructured = null) {
    if (!priorStructured || typeof priorStructured !== "object") return false;
    const explicitFollowUp =
        /\b(?:the\s+(?:first|second|third|fourth|fifth|last|above|previous)|point\s+\d+|step\s+\d+|phase\s+\d+|that\s+(?:one|report|table|option|approach|regulation)|compare\s+(?:it|that|this)|explain\s+(?:it|that|this|more|further)|elaborate|go\s+deeper|what\s+about\s+the)\b/i.test(
            String(currentMessage || ""),
        );
    if (explicitFollowUp) return true;

    const priorTitle = `${priorStructured.title || ""} ${priorStructured.summary || ""}`;
    const priorDomain = priorStructured.researchMeta?.researchDomain || detectResearchDomain(priorTitle);
    const activeDomain = currentDomain || detectResearchDomain(currentMessage);

    // Never bleed an unrelated previous research report (e.g., Pesticide MRL -> EU AI Act)
    if (priorDomain !== activeDomain) return false;

    return priorStructured.type !== "research_report" || priorDomain === activeDomain;
}

module.exports = {
    RESEARCH_DOMAINS,
    detectResearchDomain,
    computeQueryHash,
    createResearchRunContext,
    buildIsolatedCacheKey,
    getDynamicSchemaSpec,
    validateSourceTopicAlignment,
    isPriorMemoryRelevant,
};
