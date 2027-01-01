const axios = require("axios");
const dns = require("dns").promises;
const net = require("net");
const crypto = require("crypto");
const { generateNativeGemini } = require("../ai/aiRouter");
const { sanitizeErrorMessage } = require("../ai/aiErrorClassifier");
const { canonicalizeUrl, extractDomain } = require("./responseNormalizer");
const {
    DOCUMENT_TYPES,
    LEGAL_STATUSES,
    classifyLegalDocument,
    parseEcfrToleranceTable,
    parseFederalRegisterBody,
    extractAiActTimelineFacts,
    evaluateCommodityRelevance,
    scoreSourceDimensions,
    groupAndReconcileDockets,
    buildCoverageMatrix,
    buildSourceAuditSummary,
    computePipelineStatus,
} = require("./sourceIntelligence");
const {
    RESEARCH_DOMAINS,
    detectResearchDomain,
    createResearchRunContext,
    buildIsolatedCacheKey,
    getDynamicSchemaSpec,
    validateSourceTopicAlignment,
} = require("./researchContext");

/**
 * Explicit research completion-gate states (only emitted when each operation runs).
 */
const RESEARCH_STATES = Object.freeze({
    NOT_STARTED: "NOT_STARTED",
    SEARCHING: "SEARCHING",
    SOURCES_RETRIEVED: "SOURCES_RETRIEVED",
    SOURCES_CLASSIFIED: "SOURCES_CLASSIFIED",
    EVIDENCE_EXTRACTED: "EVIDENCE_EXTRACTED",
    EVIDENCE_VALIDATED: "EVIDENCE_VALIDATED",
    SYNTHESIZING: "SYNTHESIZING",
    CITATION_VALIDATION: "CITATION_VALIDATION",
    COMPLETED: "COMPLETED",
    PARTIALLY_COMPLETED: "PARTIALLY_COMPLETED",
    FAILED: "FAILED",
});

// Separate cooldown solely for Gemini googleSearch grounding so grounding 429s never poison text-gen keys.
let groundingCooldownUntil = 0;
let lastGroundingError = null;
const GROUNDING_COOLDOWN_MS = 5 * 60 * 1000;

const MAX_SUBQUERY_CONCURRENCY = 4;
const EXTRACT_MAX_BYTES = 600 * 1024;
const EXTRACT_TIMEOUT_MS = 6500;
const USER_AGENT = "ShastraAI-ResearchEngine/1.0 (official-api-and-evidence-client)";

const JURISDICTION_MATCHERS = [
    { code: "EU", label: "European Union", pattern: /\b(?:eu|european\s+union|efsa|396\/2005|dg\s+sante)\b/i },
    { code: "US", label: "United States", pattern: /\b(?:us|u\.s\.|usa|united\s+states|epa|fda|40\s*cfr|part\s*180)\b/i },
    { code: "JP", label: "Japan", pattern: /\b(?:japan|mhlw|caa|positive\s+list\s+system|japanese)\b/i },
    { code: "UAE", label: "United Arab Emirates", pattern: /\b(?:uae|united\s+arab\s+emirates|moiat|moccae|gso|cabinet\s+resolution\s+116|mrl\s*1:2024)\b/i },
    { code: "IN", label: "India", pattern: /\b(?:india|indian|nabl|fssai|apeda)\b/i },
    { code: "CODEX", label: "Codex Alimentarius", pattern: /\b(?:codex|fao|who)\b/i },
];

const COMMODITY_MATCHERS = ["basmati rice", "brown rice", "milled rice", "paddy rice", "rice", "wheat", "maize", "spices", "tea", "grains"];

/**
 * Backward-compatible wrapper around classifyLegalDocument for authority/sourceType callers.
 */
function classifySourceQuality(domain = "", url = "", title = "") {
    const info = classifyLegalDocument({ domain, url, title });
    // Keep historical external callers compatible (e.g., nist.gov -> official_standard, fao.org -> igo)
    let legacyType = info.documentType;
    if (info.documentType === DOCUMENT_TYPES.TECHNICAL_STANDARD) legacyType = "official_standard";
    else if (/fao\.org|codexalimentarius\.org/i.test(domain)) legacyType = "igo";
    else if (info.documentType === DOCUMENT_TYPES.SCIENTIFIC_PUBLICATION) legacyType = "peer_reviewed";
    else if (info.documentType === DOCUMENT_TYPES.OFFICIAL_GOVERNMENT_GUIDANCE && /nabl-india\.org/i.test(domain)) legacyType = "official_lab_guidance";
    else if (info.documentType === DOCUMENT_TYPES.FINAL_REGULATORY_RULE || info.documentType === DOCUMENT_TYPES.PETITION_NOTICE) legacyType = "official_notice";
    else if (info.documentType === DOCUMENT_TYPES.CURRENT_CONSOLIDATED_REGULATION) legacyType = "primary_legislation";
    else if (info.documentType === DOCUMENT_TYPES.INDUSTRY_PUBLICATION && info.authorityLevel === "tier_3") legacyType = "technical_publication";
    else if (info.documentType === DOCUMENT_TYPES.INDUSTRY_PUBLICATION && info.authorityLevel === "tier_4") legacyType = "blog_or_forum";
    return {
        ...info,
        sourceType: legacyType,
    };
}

function classifySourceType(domain = "", url = "") {
    return classifySourceQuality(domain, url).sourceType;
}

function scoreSourceAuthority(_sourceType, domain) {
    return classifySourceQuality(domain, "", "").authority;
}

function isVolatileDomainQuery(query = "") {
    return /\b(?:today|latest|current|recent|now|202[5-9]|breaking|price|stock|release|mrl|pesticide|regulat|legislation|cabinet\s+resolution|directive|cfr|law|statutory|compliance|medical|clinical|drug|dosage|financial|tax|visa|tariff|sanction|recall|effective\s+date)\b/i.test(
        String(query || ""),
    );
}

function isRegulatoryQuery(query = "") {
    return /\b(?:mrl|maximum\s+residue\s+limit|pesticide|regulation|legislation|statutory|compliance|cfr|directive|cabinet\s+resolution|positive\s+list|tolerance|codex|efsa|epa|fda|mhlw|caa|moiat|moccae|gso|nabl|gdpr|hipaa|iso\s*\d+|tax|import\s+duty|tariff)\b/i.test(
        String(query || ""),
    );
}

function buildResearchScope(question = "", mode = "quick") {
    const clean = String(question || "").trim();
    const researchDomain = detectResearchDomain(clean);
    const schemaSpec = getDynamicSchemaSpec(researchDomain);
    const isReg = schemaSpec.isRegulatory;
    const isVolatile = isVolatileDomainQuery(clean) || isReg;

    const jurisdictions = JURISDICTION_MATCHERS.filter((j) => j.pattern.test(clean)).map((j) => j.code);
    if (researchDomain === RESEARCH_DOMAINS.PESTICIDE_MRL && jurisdictions.length >= 2 && !jurisdictions.includes("CODEX")) {
        jurisdictions.push("CODEX");
    }
    if (researchDomain === RESEARCH_DOMAINS.AI_LEGISLATION && !jurisdictions.includes("EU")) {
        jurisdictions.unshift("EU");
    }

    // Commodities apply ONLY to pesticide_mrl — never leak into AI Act or software research!
    const commodities = researchDomain === RESEARCH_DOMAINS.PESTICIDE_MRL
        ? COMMODITY_MATCHERS.filter((c) => new RegExp(`\\b${c.replace(/\s+/g, "\\s+")}\\b`, "i").test(clean))
        : [];

    const regulationRefs = [];
    if (researchDomain === RESEARCH_DOMAINS.PESTICIDE_MRL) {
        if (/396\/2005/i.test(clean) || jurisdictions.includes("EU")) regulationRefs.push("Regulation (EC) No 396/2005");
        if (/40\s*cfr|part\s*180/i.test(clean) || jurisdictions.includes("US")) regulationRefs.push("40 CFR Part 180");
        if (/positive\s+list/i.test(clean) || jurisdictions.includes("JP")) regulationRefs.push("Japan Food Sanitation Act / Positive List System");
        if (/116\s+of\s+2024|mrl\s*1:2024/i.test(clean) || jurisdictions.includes("UAE")) regulationRefs.push("UAE Cabinet Resolution No. 116 of 2024");
    } else if (researchDomain === RESEARCH_DOMAINS.AI_LEGISLATION) {
        regulationRefs.push("Regulation (EU) 2024/1689 (EU AI Act)");
        regulationRefs.push("Consolidated text CELEX:02024R1689-20260727 (AI Omnibus)");
    }

    return {
        question: clean.slice(0, 320),
        mode,
        researchDomain,
        schemaName: schemaSpec.schemaName,
        cutOffDate: new Date().toISOString().slice(0, 10),
        isRegulatory: isReg,
        isVolatileDomain: isVolatile,
        jurisdictions,
        commodities,
        regulationRefs,
        methodology: `Isolated ${researchDomain} retrieval using ${schemaSpec.schemaName} schema, legal-status classification, source-topic mismatch rejection, and claim-to-evidence validation.`,
    };
}

function buildSearchQueries(question, mode = "quick", scope = null) {
    const clean = String(question || "").trim().replace(/\s+/g, " ");
    if (!clean) return [];
    const activeScope = scope || buildResearchScope(clean, mode);

    if (mode !== "deep" && !activeScope.isRegulatory) {
        return [clean.slice(0, 180)];
    }

    // Topic-aware EU AI Act plan (14 focused provisions — zero PubMed/pesticide terms!)
    if (activeScope.researchDomain === RESEARCH_DOMAINS.AI_LEGISLATION) {
        const queries = [
            "Regulation (EU) 2024/1689 EU AI Act EUR-Lex",
            "CELEX 02024R1689-20260727 consolidated EU AI Act",
            "EU AI Omnibus Regulation 27 July 2026 amendments",
            "EU AI Act Article 5 prohibited practices December 2026",
            "EU AI Act Article 6 Annex III high-risk systems December 2027",
            "EU AI Act Articles 9-15 high-risk AI requirements",
            "EU AI Act Articles 16-27 provider deployer obligations",
            "EU AI Act Article 50 transparency obligations",
            "EU AI Act Articles 51-55 GPAI model obligations systemic risk",
            "EU AI Act Article 99 penalties administrative fines",
            "EU AI Act Article 111 transitional provisions",
            "EU AI Act Article 113 implementation timeline Annex I August 2028",
            "European Commission AI Office official guidance AI Act",
        ];
        if (activeScope.jurisdictions.includes("IN") || /\bindia|indian|saas|third[\s-]country|outside\s+the\s+eu/i.test(clean)) {
            queries.push("EU AI Act Article 2 third-country SaaS provider applicability India");
        }
        return queries;
    }

    if (activeScope.researchDomain === RESEARCH_DOMAINS.PESTICIDE_MRL) {
        const queries = [];
        const commodity = activeScope.commodities.find((c) => c === "rice" || c.includes("rice")) ? "rice" : (activeScope.commodities[0] || "food");
        if (activeScope.jurisdictions.includes("EU")) {
            queries.push(`EU pesticide ${commodity} MRL regulations`);
            queries.push("EU Regulation 396/2005 pesticide residues");
        }
        if (activeScope.jurisdictions.includes("US")) {
            queries.push(`US EPA ${commodity} pesticide tolerances`);
            queries.push("US 40 CFR Part 180 pesticide tolerance");
        }
        if (activeScope.jurisdictions.includes("JP")) {
            queries.push("Japan Positive List System pesticide MRL");
            queries.push(`Japan pesticide standards brown ${commodity} MHLW CAA`);
        }
        if (activeScope.jurisdictions.includes("UAE")) {
            queries.push("UAE Cabinet Resolution 116 of 2024 pesticide MRL");
            queries.push("UAE.S MRL 1:2024");
            queries.push(`UAE ${commodity} specific MRL calculation`);
        }
        if (activeScope.jurisdictions.includes("CODEX") || activeScope.jurisdictions.length >= 2) {
            queries.push(`Codex pesticide residue limits ${commodity} MRL`);
        }
        if (activeScope.jurisdictions.includes("IN") || /\bnabl|lab|testing|export/i.test(clean)) {
            queries.push("NABL pesticide residue testing laboratory scope ISO 17025");
        }
        if (queries.length > 0) return queries;
    }

    const base = clean.slice(0, 140);
    const out = [base];
    if (activeScope.researchDomain === RESEARCH_DOMAINS.SOFTWARE_ARCHITECTURE) {
        out.push(`${base} official documentation scaling limits`);
        out.push(`${base} failure modes bottlenecks architecture`);
    } else if (activeScope.researchDomain === RESEARCH_DOMAINS.ACADEMIC_LITERATURE) {
        out.push(`${base} peer reviewed systematic review methodology`);
        out.push(`${base} limitations reproducibility benchmark`);
    } else if (activeScope.isRegulatory) {
        out.push(`${base} official regulation legislation effective date`);
        out.push(`${base} amendments exemptions transition period`);
    } else {
        out.push(`${base} official documentation primary source`);
        out.push(`${base} limitations trade-offs`);
    }
    return out;
}

/**
 * Returns domain-specific per-jurisdiction branches (NEVER defaults to rice/pesticides outside pesticide_mrl!).
 */
function buildJurisdictionBranches(scope = {}) {
    if (scope.researchDomain === RESEARCH_DOMAINS.PESTICIDE_MRL) {
        const commodity = scope.commodities?.find((c) => c === "rice" || c.includes("rice")) ? "rice" : (scope.commodities?.[0] || "food");
        return (scope.jurisdictions || []).map((code) => {
            if (code === "EU") return { country: "EU", queries: [`EU Regulation 396/2005 ${commodity} MRL`] };
            if (code === "US") return { country: "US", queries: [`US EPA 40 CFR Part 180 ${commodity} tolerance`] };
            if (code === "JP") return { country: "JP", queries: [`Japan MHLW CAA Positive List System ${commodity} MRL`] };
            if (code === "UAE") return { country: "UAE", queries: [`UAE Cabinet Resolution 116 2024 MRL ${commodity}`] };
            if (code === "IN") return { country: "IN", queries: [`NABL ISO 17025 pesticide residue testing ${commodity} India`] };
            return { country: code, queries: [`Codex Alimentarius pesticide residue ${commodity} MRL`] };
        });
    }
    if (scope.researchDomain === RESEARCH_DOMAINS.AI_LEGISLATION) {
        return [
            { country: "EU", queries: ["EUR-Lex Regulation (EU) 2024/1689 consolidated 27 July 2026 AI Omnibus", "European Commission AI Office timeline Article 5 6 50 53 55 99 113"] },
            ...(scope.jurisdictions?.includes("IN") ? [{ country: "IN", queries: ["EU AI Act Article 2 third-country provider India SaaS"] }] : []),
        ];
    }
    return [];
}

function isPrivateIpAddress(ip) {
    if (!ip || typeof ip !== "string") return true;
    const version = net.isIP(ip);
    if (version === 4) {
        const parts = ip.split(".").map(Number);
        if (parts[0] === 0 || parts[0] === 10 || parts[0] === 127) return true;
        if (parts[0] === 169 && parts[1] === 254) return true;
        if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
        if (parts[0] === 192 && parts[1] === 168) return true;
        if (parts[0] === 100 && parts[1] >= 64 && parts[1] <= 127) return true;
        return false;
    }
    if (version === 6) {
        const norm = ip.toLowerCase();
        if (norm === "::1" || norm === "::" || norm.startsWith("fc") || norm.startsWith("fd") || norm.startsWith("fe80")) return true;
        if (norm.startsWith("::ffff:")) return isPrivateIpAddress(norm.slice(7));
        return false;
    }
    return true;
}

function isSafeFetchUrl(rawUrl) {
    const canon = canonicalizeUrl(rawUrl);
    if (!canon) return false;
    try {
        const parsed = new URL(canon);
        if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return false;
        const host = parsed.hostname.toLowerCase();
        if (!host || host === "localhost" || host.endsWith(".local") || host.endsWith(".internal") || host.endsWith(".localhost")) {
            return false;
        }
        if (net.isIP(host) && isPrivateIpAddress(host)) return false;
        return true;
    } catch {
        return false;
    }
}

async function assertPublicHost(rawUrl) {
    if (!isSafeFetchUrl(rawUrl)) throw new Error("UNSAFE_URL");
    const { hostname } = new URL(rawUrl);
    if (net.isIP(hostname)) {
        if (isPrivateIpAddress(hostname)) throw new Error("PRIVATE_IP_BLOCKED");
        return;
    }
    try {
        const records = await dns.lookup(hostname, { all: true });
        if (!records.length || records.some((r) => isPrivateIpAddress(r.address))) {
            throw new Error("PRIVATE_DNS_BLOCKED");
        }
    } catch (err) {
        if (err.message === "PRIVATE_DNS_BLOCKED") throw err;
    }
}

function stripHtmlToText(html = "") {
    return String(html)
        .replace(/<!--[\s\S]*?-->/g, " ")
        .replace(/<\s*(script|style|noscript|svg|iframe|object|embed)[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, " ")
        .replace(/<[^>]+>/g, " ")
        .replace(/&nbsp;/gi, " ")
        .replace(/&amp;/gi, "&")
        .replace(/&lt;/gi, "<")
        .replace(/&gt;/gi, ">")
        .replace(/&quot;/gi, '"')
        .replace(/&#39;/gi, "'")
        .replace(/\s+/g, " ")
        .trim();
}

function extractMetaPublishedDate(html = "") {
    const patterns = [
        /<meta[^>]+(?:property|name)=["'](?:article:published_time|datePublished|DC\.date\.issued|citation_publication_date|publish-date)["'][^>]+content=["']([^"']{4,32})["']/i,
        /<meta[^>]+content=["']([^"']{4,32})["'][^>]+(?:property|name)=["'](?:article:published_time|datePublished|DC\.date\.issued|citation_publication_date|publish-date)["']/i,
    ];
    for (const re of patterns) {
        const m = String(html).match(re);
        if (m && !Number.isNaN(Date.parse(m[1]))) {
            return m[1].slice(0, 10);
        }
    }
    return null;
}

function extractRelevantSnippets(plainText, queryTerms = [], maxExtracts = 3) {
    if (!plainText) return [];
    const sentences = plainText.split(/(?<=[.!?])\s+/).filter((s) => s.length >= 35 && s.length <= 420);
    if (sentences.length === 0) return [plainText.slice(0, 320)];
    const terms = queryTerms.filter((t) => t.length >= 3).map((t) => t.toLowerCase());
    if (terms.length === 0) return sentences.slice(0, maxExtracts);

    const scored = sentences.map((s) => {
        const low = s.toLowerCase();
        const hits = terms.reduce((acc, term) => acc + (low.includes(term) ? 1 : 0), 0);
        const hasNumber = /\b\d+(?:\.\d+)?\s*(?:mg\/kg|ppm|ppb|%|cfr|\/20\d{2})\b/i.test(s) ? 0.5 : 0;
        return { s, score: hits + hasNumber };
    });
    return scored
        .filter((x) => x.score > 0)
        .sort((a, b) => b.score - a.score)
        .slice(0, maxExtracts)
        .map((x) => x.s);
}

async function extractSourceContent(rawUrl, { queryTerms = [], timeoutMs = EXTRACT_TIMEOUT_MS, signal = null, axiosImpl = axios } = {}) {
    if (!isSafeFetchUrl(rawUrl)) {
        return { retrievalStatus: "invalid_url", relevantExtracts: [], publishedAt: null, effectiveAt: null, title: null };
    }
    if (/\.pdf(?:[?#]|$)/i.test(rawUrl)) {
        return { retrievalStatus: "pdf_extraction_unsupported", relevantExtracts: [], publishedAt: null, effectiveAt: null, title: null };
    }

    try {
        await assertPublicHost(rawUrl);
        // Official EUR-Lex consolidated legislation (e.g., 02024R1689-20260727) is ~1.1 MB — allow larger cap safely.
        const isEurLexPrimary = /eur-lex\.europa\.eu/i.test(rawUrl);
        const capBytes = isEurLexPrimary ? 2_400_000 : EXTRACT_MAX_BYTES;
        const res = await axiosImpl.get(rawUrl, {
            timeout: isEurLexPrimary ? Math.max(timeoutMs, 12000) : timeoutMs,
            signal,
            headers: { "User-Agent": USER_AGENT, Accept: "text/html,application/xhtml+xml,text/plain;q=0.9" },
            maxRedirects: 3,
            maxContentLength: capBytes * 3,
            maxBodyLength: capBytes * 3,
            validateStatus: () => true,
            beforeRedirect: (options) => {
                const target = `${options.protocol}//${options.hostname}${options.path || ""}`;
                if (!isSafeFetchUrl(target)) throw new Error("UNSAFE_REDIRECT_BLOCKED");
            },
            transformResponse: [(data) => (typeof data === "string" ? data.slice(0, capBytes) : data)],
        });

        const ct = String(res.headers?.["content-type"] || "").toLowerCase();
        if (res.status === 403 || res.status === 401) {
            return { retrievalStatus: `blocked_${res.status}`, relevantExtracts: [], publishedAt: null, effectiveAt: null, title: null, httpStatus: res.status };
        }
        if (res.status >= 400) {
            return { retrievalStatus: `http_${res.status}`, relevantExtracts: [], publishedAt: null, effectiveAt: null, title: null, httpStatus: res.status };
        }
        if (ct.includes("application/pdf")) {
            return { retrievalStatus: "pdf_extraction_unsupported", relevantExtracts: [], publishedAt: null, effectiveAt: null, title: null, httpStatus: res.status };
        }

        const bodyStr = typeof res.data === "string" ? res.data : JSON.stringify(res.data || "");
        const titleMatch = bodyStr.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
        const extractedTitle = titleMatch ? stripHtmlToText(titleMatch[1]).slice(0, 180) : null;
        // Detect HTTP-200 soft-404 pages (e.g., "Page not found | ...")
        if (extractedTitle && /\b(?:page\s+not\s+found|404\s+not\s+found|error\s+404)\b/i.test(extractedTitle)) {
            return { retrievalStatus: "http_404", relevantExtracts: [], publishedAt: null, effectiveAt: null, title: extractedTitle, httpStatus: 404 };
        }
        const publishedAt = ct.includes("html") ? extractMetaPublishedDate(bodyStr) : null;
        const plain = ct.includes("html") ? stripHtmlToText(bodyStr) : bodyStr.slice(0, 20000);
        const aiActData = /eur-lex\.europa\.eu.*2024r?1689|digital-strategy\.ec\.europa\.eu/i.test(rawUrl)
            ? extractAiActTimelineFacts(plain)
            : null;
        const relevantExtracts = aiActData?.extracts?.length > 0
            ? aiActData.extracts
            : extractRelevantSnippets(plain, queryTerms, 3);

        return {
            retrievalStatus: relevantExtracts.length > 0 ? "success" : "partial_extract",
            relevantExtracts,
            articlesFound: aiActData?.articlesFound || [],
            publishedAt,
            effectiveAt: null,
            title: extractedTitle,
            httpStatus: res.status,
        };
    } catch (err) {
        if (err?.code === "ERR_CANCELED" || signal?.aborted) {
            return { retrievalStatus: "cancelled", relevantExtracts: [], publishedAt: null, effectiveAt: null, title: null };
        }
        const msg = String(err?.message || "");
        if (/maxContentLength/i.test(msg)) {
            return { retrievalStatus: "content_too_large", relevantExtracts: [], publishedAt: null, effectiveAt: null, title: null };
        }
        return {
            retrievalStatus: "extraction_failed",
            relevantExtracts: [],
            publishedAt: null,
            effectiveAt: null,
            title: null,
            error: sanitizeErrorMessage(msg),
        };
    }
}

async function mapWithConcurrency(items, limit, fn) {
    const results = new Array(items.length);
    let nextIdx = 0;
    const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
        while (nextIdx < items.length) {
            const i = nextIdx;
            nextIdx += 1;
            try {
                results[i] = { status: "fulfilled", value: await fn(items[i], i) };
            } catch (reason) {
                results[i] = { status: "rejected", reason };
            }
        }
    });
    await Promise.all(workers);
    return results;
}

// ── Providers 1–3: Dedicated Web Search APIs (when configured) ───────────────
async function searchTavily(query, { maxResults = 5, timeoutMs = 8000, signal } = {}) {
    const apiKey = process.env.TAVILY_API_KEY;
    if (!apiKey) return null;
    const res = await axios.post(
        "https://api.tavily.com/search",
        { api_key: apiKey, query, search_depth: "advanced", max_results: maxResults, include_answer: false },
        { timeout: timeoutMs, signal },
    );
    return (Array.isArray(res.data?.results) ? res.data.results : []).map((r) => ({
        title: r.title || "",
        url: r.url || "",
        snippet: (r.content || "").slice(0, 600),
        relevantExtracts: r.content ? [String(r.content).slice(0, 420)] : [],
        publishedAt: r.published_date ? String(r.published_date).slice(0, 10) : null,
        effectiveAt: null,
        retrievalStatus: "success",
    }));
}

async function searchBrave(query, { maxResults = 5, timeoutMs = 8000, signal } = {}) {
    const apiKey = process.env.BRAVE_SEARCH_API_KEY;
    if (!apiKey) return null;
    const res = await axios.get("https://api.search.brave.com/res/v1/web/search", {
        params: { q: query, count: maxResults },
        headers: { "X-Subscription-Token": apiKey, Accept: "application/json" },
        timeout: timeoutMs,
        signal,
    });
    return (Array.isArray(res.data?.web?.results) ? res.data.web.results : []).map((r) => ({
        title: r.title || "",
        url: r.url || "",
        snippet: (r.description || "").slice(0, 600),
        relevantExtracts: r.description ? [String(r.description).slice(0, 420)] : [],
        publishedAt: null,
        effectiveAt: null,
        retrievalStatus: "success",
    }));
}

async function searchSerper(query, { maxResults = 5, timeoutMs = 8000, signal } = {}) {
    const apiKey = process.env.SERPER_API_KEY;
    if (!apiKey) return null;
    const res = await axios.post(
        "https://google.serper.dev/search",
        { q: query, num: maxResults },
        { headers: { "X-API-KEY": apiKey, "Content-Type": "application/json" }, timeout: timeoutMs, signal },
    );
    return (Array.isArray(res.data?.organic) ? res.data.organic : []).map((r) => ({
        title: r.title || "",
        url: r.link || "",
        snippet: (r.snippet || "").slice(0, 600),
        relevantExtracts: r.snippet ? [String(r.snippet).slice(0, 420)] : [],
        publishedAt: r.date && !Number.isNaN(Date.parse(r.date)) ? new Date(r.date).toISOString().slice(0, 10) : null,
        effectiveAt: null,
        retrievalStatus: "success",
    }));
}

// ── Provider 4: Gemini Native googleSearch Grounding (isolated cooldown!) ────
async function searchGeminiGrounding(query, { timeoutMs = 12000, signal, tenantId, requestId } = {}) {
    if (Date.now() < groundingCooldownUntil) {
        const err = new Error(lastGroundingError || "Gemini googleSearch grounding quota cooldown active.");
        err.code = "GROUNDING_COOLDOWN";
        throw err;
    }

    try {
        const result = await generateNativeGemini({
            task: "chat",
            contents: `Search the web for factual, authoritative primary sources about: "${query}". Summarize only verified facts supported by web search results.`,
            config: {
                tools: [{ googleSearch: {} }],
                temperature: 0.1,
                maxOutputTokens: 600,
            },
            fallbackMessages: null,
            timeoutMs,
            deadlineMs: timeoutMs,
            maxAttempts: 2,
            maxAttemptsPerModel: 1,
            signal,
            tenantId,
            requestId,
            suppressPoolCooldown: true,
        });

        const candidates = result?.response?.candidates || [];
        const groundingMetadata = candidates[0]?.groundingMetadata || null;
        const chunks = Array.isArray(groundingMetadata?.groundingChunks) ? groundingMetadata.groundingChunks : [];
        const summaryText = typeof result?.text === "string" ? result.text.trim() : "";

        lastGroundingError = null;
        return chunks
            .map((chunk) => {
                const web = chunk?.web;
                if (!web?.uri) return null;
                return {
                    title: web.title || extractDomain(web.uri),
                    url: web.uri,
                    snippet: summaryText.slice(0, 420),
                    relevantExtracts: summaryText ? [summaryText.slice(0, 380)] : [],
                    publishedAt: null,
                    effectiveAt: null,
                    retrievalStatus: "success",
                };
            })
            .filter(Boolean);
    } catch (err) {
        const status = err?.status || err?.response?.status || null;
        const msg = sanitizeErrorMessage(err?.message || "Gemini googleSearch grounding failed.");
        if (status === 429 || /RESOURCE_EXHAUSTED|quota/i.test(msg)) {
            groundingCooldownUntil = Date.now() + GROUNDING_COOLDOWN_MS;
            lastGroundingError = "Gemini googleSearch grounding returned HTTP 429 (quota exhausted or unavailable on current tier).";
        } else {
            lastGroundingError = msg;
        }
        throw err;
    }
}

// ── Providers 5–8: Keyless Official & Scholarly REST APIs w/ Deep Parsing ───
async function searchFederalRegister(query, { maxResults = 4, timeoutMs = 7500, signal, scope } = {}) {
    const cleanQ = scope?.isRegulatory && /\bmrl|pesticide/i.test(query)
        ? "pesticide tolerance rice"
        : query.slice(0, 100);
    const params = {
        "conditions[term]": cleanQ,
        per_page: Math.min(maxResults, 4),
        order: "newest",
    };
    if (/\bepa|pesticide|tolerance|40\s*cfr/i.test(query)) {
        params["conditions[agencies][]"] = "environmental-protection-agency";
    }
    const res = await axios.get("https://www.federalregister.gov/api/v1/documents.json", {
        params,
        headers: { "User-Agent": USER_AGENT },
        timeout: timeoutMs,
        signal,
    });
    const docs = Array.isArray(res.data?.results) ? res.data.results : [];
    const targetCommodity = scope?.commodities?.find((c) => c === "rice" || c.includes("rice")) ? "rice" : (scope?.commodities?.[0] || "rice");

    // Enrich top documents with detail JSON (action, effective_on, docket_ids, body_html_url) + operative body check!
    const enriched = await mapWithConcurrency(docs, 3, async (d) => {
        let detail = d;
        let frAnalysis = null;
        try {
            if (d.document_number) {
                const detRes = await axios.get(`https://www.federalregister.gov/api/v1/documents/${d.document_number}.json`, {
                    headers: { "User-Agent": USER_AGENT },
                    timeout: Math.min(5000, timeoutMs),
                    signal,
                });
                if (detRes.data) detail = detRes.data;
            }
            if (detail.body_html_url && scope?.isRegulatory) {
                const bodyRes = await axios.get(detail.body_html_url, {
                    headers: { "User-Agent": USER_AGENT },
                    timeout: Math.min(5500, timeoutMs),
                    signal,
                    maxContentLength: EXTRACT_MAX_BYTES * 2,
                    transformResponse: [(data) => (typeof data === "string" ? data.slice(0, EXTRACT_MAX_BYTES) : data)],
                });
                frAnalysis = parseFederalRegisterBody(bodyRes.data, {
                    targetCommodity,
                    registerType: detail.type || d.type || "",
                    docketIds: detail.docket_ids || [],
                    publishedAt: detail.publication_date || d.publication_date || null,
                });
            }
        } catch {
            // Keep metadata honestly without crashing
        }

        return {
            title: detail.title || d.title || "Federal Register Notice",
            url: detail.html_url || d.html_url || "",
            snippet: (detail.abstract || d.abstract || "").slice(0, 520),
            relevantExtracts: detail.abstract ? [detail.abstract.slice(0, 420)] : [],
            publishedAt: detail.publication_date || d.publication_date || null,
            effectiveAt: detail.effective_on || null,
            retrievalStatus: frAnalysis ? "success" : "partial_extract",
            registerType: detail.type || d.type || "",
            actionText: detail.action || "",
            docketIds: detail.docket_ids || frAnalysis?.docketIds || [],
            regulationNumber: detail.citation || d.document_number || null,
            frAnalysis,
        };
    });

    const out = enriched.filter((r) => r.status === "fulfilled").map((r) => r.value);

    // Docket follow-up check: if any petition proposed target commodity, verify whether a subsequent Final Rule exists!
    const activeDockets = new Set();
    out.forEach((doc) => {
        (doc.frAnalysis?.proposedEntries || []).forEach((pe) => {
            if (pe.docketId) activeDockets.add(pe.docketId);
        });
    });

    if (activeDockets.size > 0 && !signal?.aborted) {
        const docketChecks = await mapWithConcurrency(Array.from(activeDockets).slice(0, 2), 2, async (docketId) => {
            const dkRes = await axios.get("https://www.federalregister.gov/api/v1/documents.json", {
                params: { "conditions[term]": docketId, per_page: 5 },
                headers: { "User-Agent": USER_AGENT },
                timeout: 5000,
                signal,
            });
            const matches = Array.isArray(dkRes.data?.results) ? dkRes.data.results : [];
            const finalMatch = matches.find((m) => String(m.type).toLowerCase() === "rule");
            return { docketId, totalMatches: matches.length, hasFinalRule: Boolean(finalMatch), finalRuleDoc: finalMatch?.document_number || null };
        });

        for (const chk of docketChecks) {
            if (chk.status !== "fulfilled") continue;
            const { docketId, hasFinalRule, totalMatches, finalRuleDoc } = chk.value;
            out.forEach((doc) => {
                if (doc.frAnalysis?.proposedEntries?.some((pe) => pe.docketId === docketId)) {
                    doc.docketCheck = { docketId, totalMatches, hasFinalRule, finalRuleDoc };
                }
            });
        }
    }

    return out;
}

async function searchECFR(query, { maxResults = 3, timeoutMs = 7500, signal, scope } = {}) {
    const isPesticide = /\bmrl|pesticide|tolerance|180/i.test(query);
    const targetCommodity = scope?.commodities?.find((c) => c === "rice" || c.includes("rice")) ? "rice" : (scope?.commodities?.[0] || "rice");
    const cleanQ = isPesticide ? `${targetCommodity} grain tolerance` : query.slice(0, 100);
    const res = await axios.get("https://www.ecfr.gov/api/search/v1/results", {
        params: {
            query: cleanQ,
            ...(isPesticide ? { "hierarchy[title]": "40", "hierarchy[part]": "180" } : {}),
            per_page: Math.min(maxResults, 4),
        },
        headers: { "User-Agent": USER_AGENT },
        timeout: timeoutMs,
        signal,
    });
    const rows = Array.isArray(res.data?.results) ? res.data.results : [];

    const enriched = await mapWithConcurrency(rows, 3, async (r) => {
        const titleNum = r.hierarchy?.title || "40";
        const partNum = r.hierarchy?.part || "180";
        const secNum = r.hierarchy?.section;
        const url = secNum
            ? `https://www.ecfr.gov/current/title-${titleNum}/part-${partNum}/section-${secNum}`
            : `https://www.ecfr.gov/current/title-${titleNum}/part-${partNum}`;
        const snippet = stripHtmlToText(r.full_text_excerpt || "").slice(0, 500);

        let extractedEntries = [];
        let activeIngredient = null;
        let residueDefinition = null;
        let retrievalStatus = "partial_extract";
        if (secNum && isPesticide) {
            try {
                const ren = await axios.get(
                    `https://www.ecfr.gov/api/renderer/v1/content/enhanced/current/title-${titleNum}?part=${partNum}&section=${secNum}`,
                    { headers: { "User-Agent": USER_AGENT }, timeout: 5500, signal, validateStatus: () => true },
                );
                if (ren.status === 200 && typeof ren.data === "string") {
                    const parsed = parseEcfrToleranceTable(ren.data, {
                        section: `${titleNum} CFR §${secNum}`,
                        targetCommodity,
                        cutOffDate: scope?.cutOffDate,
                    });
                    extractedEntries = parsed.entries;
                    activeIngredient = parsed.activeIngredient;
                    residueDefinition = parsed.residueDefinition;
                    retrievalStatus = "success";
                }
            } catch {
                // Keep search excerpt honestly
            }
        }

        const entrySummary = extractedEntries.length > 0
            ? extractedEntries
                  .slice(0, 4)
                  .map(
                      (e) =>
                          `${e.pesticide || activeIngredient || "Pesticide"} — ${e.commodity}: ${e.value} ${e.unit} (${e.entryKind.replace(/_/g, " ")}${e.expirationDate ? `, expires ${e.expirationDate}` : ""})`,
                  )
                  .join("; ")
            : snippet;

        return {
            title: `${titleNum} CFR ${secNum || partNum}${activeIngredient ? ` — ${activeIngredient}` : ""}`.trim(),
            url,
            snippet: entrySummary.slice(0, 560),
            relevantExtracts: [
                ...(extractedEntries.slice(0, 3).map((e) => `${e.pesticide || "Chemical"} | ${e.commodity}: ${e.value} ${e.unit} (${e.entryKind.replace(/_/g, " ")}, ${e.legalStatus}${e.expirationDate ? `, expires ${e.expirationDate}` : ""})`)),
                ...(residueDefinition ? [`Residue definition: ${residueDefinition}`] : []),
            ].filter(Boolean),
            publishedAt: r.starts_on || null,
            effectiveAt: r.starts_on || null,
            retrievalStatus,
            regulationNumber: `${titleNum} CFR Part ${partNum}${secNum ? ` §${secNum}` : ""}`,
            extractedEntries,
            activeIngredient,
            residueDefinition,
        };
    });

    return enriched.filter((x) => x.status === "fulfilled").map((x) => x.value);
}

function buildConciseAcademicQuery(query = "", scope = null) {
    const cleaned = String(query || "")
        .replace(/^(?:deep\s+research\s+report\s+on|research\s+report\s+on|research\s+how|research\s+on|investigate|please\s+find|compare)\s+/i, "")
        .trim();
    if (scope?.isRegulatory && /\bmrl|maximum\s+residue|pesticide/i.test(cleaned)) {
        const commodity = scope.commodities?.[0] || "rice";
        return `pesticide maximum residue limits ${commodity} MRL`;
    }
    return cleaned.split(/\s+/).slice(0, 8).join(" ").slice(0, 90);
}

function reconstructOpenAlexAbstract(inverted) {
    if (!inverted || typeof inverted !== "object") return "";
    const words = [];
    for (const [word, positions] of Object.entries(inverted)) {
        if (!Array.isArray(positions)) continue;
        for (const pos of positions) {
            if (typeof pos === "number" && pos < 160) words[pos] = word;
        }
    }
    return words.filter(Boolean).join(" ").trim().slice(0, 520);
}

async function searchOpenAlex(query, { maxResults = 3, timeoutMs = 7000, signal } = {}) {
    const res = await axios.get("https://api.openalex.org/works", {
        params: { search: query.slice(0, 140), "per-page": Math.min(maxResults, 4) },
        headers: { "User-Agent": USER_AGENT },
        timeout: timeoutMs,
        signal,
    });
    return (Array.isArray(res.data?.results) ? res.data.results : []).map((w) => {
        const url = w.primary_location?.landing_page_url || w.doi || w.id || "";
        const abstract = reconstructOpenAlexAbstract(w.abstract_inverted_index);
        return {
            title: w.display_name || w.title || "Scholarly Publication",
            url,
            snippet: abstract || (w.publication_year ? `Peer-reviewed record (${w.publication_year}).` : ""),
            relevantExtracts: abstract ? [abstract.slice(0, 420)] : [],
            publishedAt: w.publication_date || null,
            effectiveAt: null,
            retrievalStatus: abstract ? "success" : "partial_extract",
        };
    });
}

async function searchPubMed(query, { maxResults = 3, timeoutMs = 7000, signal } = {}) {
    const searchRes = await axios.get("https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi", {
        params: { db: "pubmed", term: query.slice(0, 120), retmode: "json", retmax: Math.min(maxResults, 4), sort: "relevance" },
        headers: { "User-Agent": USER_AGENT },
        timeout: timeoutMs,
        signal,
    });
    const ids = Array.isArray(searchRes.data?.esearchresult?.idlist) ? searchRes.data.esearchresult.idlist : [];
    if (ids.length === 0) return [];
    const sumRes = await axios.get("https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esummary.fcgi", {
        params: { db: "pubmed", id: ids.join(","), retmode: "json" },
        headers: { "User-Agent": USER_AGENT },
        timeout: timeoutMs,
        signal,
    });
    const resultObj = sumRes.data?.result || {};
    return ids
        .map((pmid) => {
            const item = resultObj[pmid];
            if (!item) return null;
            const parsedDate = item.pubdate && !Number.isNaN(Date.parse(item.pubdate))
                ? new Date(item.pubdate).toISOString().slice(0, 10)
                : null;
            const journal = item.fulljournalname || item.source || "";
            return {
                title: stripHtmlToText(item.title || `PubMed ${pmid}`),
                url: `https://pubmed.ncbi.nlm.nih.gov/${pmid}/`,
                snippet: journal ? `Indexed in PubMed (${journal}${item.pubdate ? `, ${item.pubdate}` : ""}).` : "Indexed in PubMed.",
                relevantExtracts: [],
                publishedAt: parsedDate,
                effectiveAt: null,
                retrievalStatus: "partial_extract",
            };
        })
        .filter(Boolean);
}

function getDirectOfficialTargets(scope) {
    const targets = [];
    if (scope.researchDomain === RESEARCH_DOMAINS.PESTICIDE_MRL) {
        if (scope.jurisdictions.includes("EU")) {
            targets.push({
                jurisdiction: "EU",
                regulationNumber: "Regulation (EC) No 396/2005",
                title: "Regulation (EC) No 396/2005 on maximum residue levels of pesticides in or on food and feed",
                url: "https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32005R0396",
            });
        }
        if (scope.jurisdictions.includes("UAE")) {
            targets.push({
                jurisdiction: "UAE",
                regulationNumber: "Cabinet Resolution No. 116 of 2024",
                title: "UAE Legislation Portal — Cabinet Resolutions on Pesticide MRLs",
                url: "https://uaelegislation.gov.ae/en/legislations",
            });
        }
        if (scope.jurisdictions.includes("CODEX")) {
            targets.push({
                jurisdiction: "CODEX",
                regulationNumber: "Codex Alimentarius Pesticide Residues Database",
                title: "FAO/WHO Codex Alimentarius — Pesticides Database",
                url: "https://www.fao.org/fao-who-codexalimentarius/codex-texts/dbs/pestres/en/",
            });
        }
    } else if (scope.researchDomain === RESEARCH_DOMAINS.AI_LEGISLATION) {
        targets.push(
            {
                jurisdiction: "EU",
                regulationNumber: "CELEX:02024R1689-20260727 (Consolidated EU AI Act)",
                title: "EUR-Lex — Consolidated Regulation (EU) 2024/1689 (27 July 2026)",
                url: "https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:02024R1689-20260727",
                publishedAt: "2026-07-27",
                effectiveAt: "2026-07-27",
            },
            {
                jurisdiction: "EU",
                regulationNumber: "Regulation (EU) 2026/1744 (Digital Omnibus on AI)",
                title: "EUR-Lex — Regulation (EU) 2026/1744 (Digital Omnibus on AI)",
                url: "https://eur-lex.europa.eu/eli/reg/2026/1744/oj/eng",
                publishedAt: "2026-07-27",
                effectiveAt: "2026-07-27",
            },
            {
                jurisdiction: "EU",
                regulationNumber: "Regulation (EU) 2024/1689 (Official Journal)",
                title: "EUR-Lex — Regulation (EU) 2024/1689 (Original Text)",
                url: "https://eur-lex.europa.eu/eli/reg/2024/1689/oj/eng",
                publishedAt: "2024-07-12",
                effectiveAt: "2024-08-01",
            },
            {
                jurisdiction: "EU",
                regulationNumber: "European Commission AI Act Framework & Omnibus Timeline",
                title: "European Commission — AI Act Regulatory Framework",
                url: "https://digital-strategy.ec.europa.eu/en/policies/regulatory-framework-ai",
            },
            {
                jurisdiction: "EU",
                regulationNumber: "European AI Office",
                title: "European Commission — European AI Office",
                url: "https://digital-strategy.ec.europa.eu/en/policies/ai-office",
            },
            {
                jurisdiction: "EU",
                regulationNumber: "European Commission GPAI Guidelines",
                title: "Guidelines for providers of general-purpose AI models",
                url: "https://digital-strategy.ec.europa.eu/en/policies/guidelines-gpai-providers",
            },
        );
    }
    return targets;
}

const memoryCache = new Map();
const CACHE_MAX_ENTRIES = 64;
const CACHE_TTL_MS = 10 * 60 * 1000;

function readCache(key) {
    const entry = memoryCache.get(key);
    if (!entry) return null;
    if (Date.now() > entry.expiresAt) {
        memoryCache.delete(key);
        return null;
    }
    return entry.value;
}

function writeCache(key, value) {
    if (memoryCache.size >= CACHE_MAX_ENTRIES) {
        const oldest = memoryCache.keys().next().value;
        if (oldest) memoryCache.delete(oldest);
    }
    memoryCache.set(key, { value, expiresAt: Date.now() + CACHE_TTL_MS });
}

function detectConfiguredSearchProviders(env = process.env) {
    const list = [];
    if (env.TAVILY_API_KEY) list.push("tavily");
    if (env.BRAVE_SEARCH_API_KEY) list.push("brave");
    if (env.SERPER_API_KEY) list.push("serper");
    const hasGeminiKey = [
        "API_KEY_1_GEMINI", "API_KEY_2_GEMINI", "API_KEY_3_GEMINI", "API_KEY_4_GEMINI", "API_KEY_5_GEMINI",
        "GEMINI_CHAT_API_KEY", "GEMINI_API_KEY",
    ].some((k) => Boolean(env[k]));
    if (hasGeminiKey) list.push("gemini_grounding");
    return list;
}

function hashSourceSet(sources = []) {
    const digest = sources.map((s) => `${s.url}:${s.publishedAt || ""}:${s.legalStatus}:${s.retrievalStatus}`).sort().join("|");
    return crypto.createHash("sha256").update(digest).digest("hex").slice(0, 16);
}

/**
 * Evidence-first, source-intelligent deep research pipeline.
 * Separates relevant vs irrelevant sources, classifies legal status, reconciles dockets,
 * enforces multi-country coverage gates, and never lets irrelevant URLs pollute synthesis.
 */
async function runResearch({
    query,
    mode = "quick",
    maxSources = mode === "deep" ? 14 : 6,
    timeoutMs = mode === "deep" ? 28_000 : 12_000,
    signal = null,
    tenantId = null,
    userId = null,
    conversationId = null,
    messageId = null,
    requestId = null,
    dateRange = null,
    onProgress = null,
    providerOverride = null,
    extractContent = false,
}) {
    const startedAt = Date.now();
    const executionTrace = [];
    const recordState = (state, detail = "", extra = {}) => {
        executionTrace.push({ state, timestamp: new Date().toISOString(), detail, ...extra });
        onProgress?.({ stage: state.toLowerCase(), researchStatus: state, detail, ...extra });
    };

    const cleanQuery = String(query || "").trim();
    if (!cleanQuery) {
        return {
            status: "skipped",
            researchStatus: RESEARCH_STATES.NOT_STARTED,
            researchRunId: null,
            queryHash: null,
            researchDomain: RESEARCH_DOMAINS.GENERAL_RESEARCH,
            schemaSelected: "general_research",
            provider: null,
            providersAttempted: [],
            retrievalDiagnostics: [],
            jurisdictionCoverage: [],
            coverageMatrix: { schemaName: "general_research", headers: [], rows: [], items: [] },
            docketGroups: [],
            auditSummary: buildSourceAuditSummary([], [], []),
            crossContextRejectionCount: 0,
            scope: null,
            sources: [],
            filteredOutSources: [],
            queriesRun: [],
            executionTrace,
            durationMs: 0,
            note: "Empty query.",
        };
    }

    const scope = buildResearchScope(cleanQuery, mode);
    const schemaSpec = getDynamicSchemaSpec(scope.researchDomain);
    const runContext = createResearchRunContext({
        query: cleanQuery,
        userId: userId || tenantId,
        conversationId,
        messageId,
        jurisdictions: scope.jurisdictions,
        dateRange,
        researchDomain: scope.researchDomain,
    });
    const canCache = !scope.isVolatileDomain && !providerOverride;
    const cacheKey = buildIsolatedCacheKey({
        queryHash: runContext.queryHash,
        researchDomain: runContext.researchDomain,
        jurisdictions: runContext.jurisdictions,
        sourceType: "all",
        dateRange: dateRange || scope.cutOffDate,
        provider: "auto",
        sourceVersion: "v2",
        userId: runContext.userId || "anon",
        conversationId: runContext.conversationId || "global",
    });
    if (canCache) {
        const cached = readCache(cacheKey);
        if (cached) {
            return {
                ...cached,
                cached: true,
                researchRunId: runContext.researchRunId,
                durationMs: Date.now() - startedAt,
            };
        }
    }

    const queries = buildSearchQueries(cleanQuery, mode, scope);
    const jurisdictionBranches = buildJurisdictionBranches(scope);
    const queryTerms = cleanQuery
        .toLowerCase()
        .replace(/[^a-z0-9\s/-]/g, " ")
        .split(/\s+/)
        .filter((w) => w.length >= 3 && !["the", "and", "for", "with", "from", "that", "this", "what", "how", "are", "all", "into"].includes(w));

    const providersAttempted = [];
    const retrievalDiagnostics = [];
    const rawHits = [];
    let primaryProviderUsed = null;

    recordState(RESEARCH_STATES.SEARCHING, `Running ${queries.length} targeted ${queries.length === 1 ? "query" : "queries"} across ${jurisdictionBranches.length || 1} branch(es)…`, {
        queryCount: queries.length,
    });

    if (providerOverride) {
        providersAttempted.push({ provider: "custom", status: "attempted" });
        const settled = await mapWithConcurrency(queries, MAX_SUBQUERY_CONCURRENCY, (q) =>
            providerOverride(q, { maxResults: maxSources, signal, scope }),
        );
        let hits = 0;
        settled.forEach((s, idx) => {
            if (s.status === "fulfilled" && Array.isArray(s.value)) {
                rawHits.push(...s.value);
                hits += s.value.length;
            } else if (s.status === "rejected") {
                retrievalDiagnostics.push({
                    provider: "custom",
                    query: queries[idx],
                    status: "error",
                    error: sanitizeErrorMessage(s.reason?.message || "Custom provider error"),
                });
            }
        });
        if (hits > 0) primaryProviderUsed = "custom";
        providersAttempted[0].status = hits > 0 ? "ok" : "empty_or_error";
        providersAttempted[0].hitCount = hits;
    } else {
        const configured = detectConfiguredSearchProviders();

        // Phase A: Dedicated Web Search APIs — execute PER-JURISDICTION branches for balanced diversity!
        const dedicated = [
            { name: "tavily", fn: searchTavily },
            { name: "brave", fn: searchBrave },
            { name: "serper", fn: searchSerper },
        ].filter((s) => configured.includes(s.name));

        for (const strategy of dedicated) {
            if (signal?.aborted) break;
            const remaining = Math.max(2000, timeoutMs - (Date.now() - startedAt));
            if (remaining <= 0) break;

            const runList = jurisdictionBranches.length > 0
                ? jurisdictionBranches.flatMap((b) => b.queries)
                : queries;
            const settled = await mapWithConcurrency(runList, MAX_SUBQUERY_CONCURRENCY, (q) =>
                strategy.fn(q, { maxResults: 4, timeoutMs: remaining, signal }),
            );
            let collected = [];
            let errCount = 0;
            settled.forEach((s, idx) => {
                if (s.status === "fulfilled" && Array.isArray(s.value)) {
                    collected.push(...s.value);
                } else if (s.status === "rejected") {
                    errCount += 1;
                    retrievalDiagnostics.push({
                        provider: strategy.name,
                        query: runList[idx],
                        status: "error",
                        error: sanitizeErrorMessage(s.reason?.message || "Search API error"),
                    });
                }
            });

            if (collected.length === 0 && !signal?.aborted && remaining > 3500) {
                try {
                    const retryHits = await strategy.fn(cleanQuery.slice(0, 120), { maxResults: maxSources, timeoutMs: Math.min(6000, remaining), signal });
                    if (Array.isArray(retryHits)) collected.push(...retryHits);
                } catch (err) {
                    retrievalDiagnostics.push({ provider: strategy.name, query: cleanQuery.slice(0, 120), status: "retry_error", error: sanitizeErrorMessage(err?.message || "Retry failed") });
                }
            }

            providersAttempted.push({ provider: strategy.name, status: collected.length > 0 ? "ok" : errCount > 0 ? "error" : "empty", hitCount: collected.length });
            if (collected.length > 0) {
                primaryProviderUsed = strategy.name;
                rawHits.push(...collected);
                break;
            }
        }

        // Phase B: Gemini native googleSearch grounding (isolated cooldown)
        if (rawHits.length === 0 && configured.includes("gemini_grounding") && !signal?.aborted) {
            const remaining = Math.max(2000, timeoutMs - (Date.now() - startedAt));
            if (remaining > 2000) {
                try {
                    const hits = await searchGeminiGrounding(queries[0], { timeoutMs: Math.min(10000, remaining), signal, tenantId, requestId });
                    providersAttempted.push({ provider: "gemini_grounding", status: hits.length > 0 ? "ok" : "empty", hitCount: hits.length });
                    if (hits.length > 0) {
                        primaryProviderUsed = "gemini_grounding";
                        rawHits.push(...hits);
                    }
                } catch (err) {
                    const statusCode = err?.status || err?.response?.status || null;
                    providersAttempted.push({ provider: "gemini_grounding", status: "error", httpStatus: statusCode, hitCount: 0, error: sanitizeErrorMessage(lastGroundingError || err?.message || "Grounding failed") });
                    retrievalDiagnostics.push({ provider: "gemini_grounding", query: queries[0], status: statusCode === 429 ? "quota_exhausted" : "error", httpStatus: statusCode, error: sanitizeErrorMessage(lastGroundingError || err?.message || "Grounding failed") });
                }
            }
        }

        // Phase C: Domain-Gated Official & Scholarly Open REST APIs
        // CRITICAL ISOLATION: PubMed & OpenAlex NEVER run on EU AI Act or software architecture!
        const remainingOpen = Math.max(2500, timeoutMs - (Date.now() - startedAt));
        if ((rawHits.length === 0 || scope.isRegulatory) && !signal?.aborted && remainingOpen > 2500) {
            const openTasks = [];
            const conciseAcademicQ = buildConciseAcademicQuery(cleanQuery, scope);
            if (schemaSpec.allowUsFederalApis && (scope.jurisdictions.includes("US") || scope.jurisdictions.length === 0)) {
                openTasks.push({ name: "federal_register", fn: () => searchFederalRegister(cleanQuery, { timeoutMs: Math.min(8500, remainingOpen), signal, scope }) });
                openTasks.push({ name: "ecfr", fn: () => searchECFR(cleanQuery, { timeoutMs: Math.min(8500, remainingOpen), signal, scope }) });
            }
            if (schemaSpec.allowAcademicDatabases) {
                openTasks.push({ name: "openalex", fn: () => searchOpenAlex(conciseAcademicQ, { maxResults: scope.isRegulatory ? 3 : 5, timeoutMs: Math.min(6500, remainingOpen), signal }) });
            }
            if (schemaSpec.allowPubMed) {
                openTasks.push({ name: "pubmed", fn: () => searchPubMed(conciseAcademicQ, { maxResults: 3, timeoutMs: Math.min(6500, remainingOpen), signal }) });
            }

            if (openTasks.length > 0) {
                const settledOpen = await mapWithConcurrency(openTasks, MAX_SUBQUERY_CONCURRENCY, (t) => t.fn());
                let openHits = 0;
                settledOpen.forEach((s, idx) => {
                    const name = openTasks[idx].name;
                    if (s.status === "fulfilled" && Array.isArray(s.value)) {
                        providersAttempted.push({ provider: name, status: s.value.length > 0 ? "ok" : "empty", hitCount: s.value.length });
                        if (s.value.length > 0) {
                            openHits += s.value.length;
                            rawHits.push(...s.value);
                        }
                    } else if (s.status === "rejected") {
                        providersAttempted.push({ provider: name, status: "error", hitCount: 0 });
                        retrievalDiagnostics.push({ provider: name, query: cleanQuery.slice(0, 120), status: "error", error: sanitizeErrorMessage(s.reason?.message || `${name} API failed`) });
                    }
                });
                if (openHits > 0 && !primaryProviderUsed) primaryProviderUsed = "official_open_apis";
            }

            const directTargets = getDirectOfficialTargets(scope);
            if (directTargets.length > 0 && !signal?.aborted) {
                const directResults = await mapWithConcurrency(directTargets, 3, async (target) => {
                    const extracted = await extractSourceContent(target.url, { queryTerms, timeoutMs: 8500, signal });
                    return { target, extracted };
                });
                for (const dr of directResults) {
                    if (dr.status !== "fulfilled") continue;
                    const { target, extracted } = dr.value;
                    if (extracted.retrievalStatus === "success" || extracted.retrievalStatus === "partial_extract") {
                        rawHits.push({
                            title: extracted.title || target.title,
                            url: target.url,
                            snippet: (extracted.relevantExtracts || []).join(" ").slice(0, 560),
                            relevantExtracts: extracted.relevantExtracts || [],
                            articlesFound: extracted.articlesFound || [],
                            publishedAt: extracted.publishedAt || target.publishedAt || null,
                            effectiveAt: extracted.effectiveAt || target.effectiveAt || null,
                            retrievalStatus: extracted.retrievalStatus,
                            regulationNumber: target.regulationNumber,
                            researchRunId: runContext.researchRunId,
                        });
                        providersAttempted.push({ provider: `direct:${target.jurisdiction.toLowerCase()}`, status: "ok", hitCount: 1 });
                        if (!primaryProviderUsed) primaryProviderUsed = "official_open_apis";
                    } else {
                        retrievalDiagnostics.push({
                            provider: `direct:${target.jurisdiction.toLowerCase()}`,
                            url: target.url,
                            status: extracted.retrievalStatus,
                            httpStatus: extracted.httpStatus || null,
                            error: `Official portal ${target.url} returned ${extracted.retrievalStatus}.`,
                        });
                        providersAttempted.push({ provider: `direct:${target.jurisdiction.toLowerCase()}`, status: extracted.retrievalStatus, hitCount: 0 });
                    }
                }
            }
        }
    }

    if (rawHits.length === 0) {
        const failedReason = retrievalDiagnostics.length > 0
            ? retrievalDiagnostics.map((d) => `${d.provider}: ${d.error || d.status}`).slice(0, 3).join(" | ")
            : "No configured search provider returned verifiable sources.";
        recordState(RESEARCH_STATES.FAILED, "Live retrieval returned no verifiable sources.");
        return {
            status: "unavailable",
            researchStatus: RESEARCH_STATES.FAILED,
            provider: null,
            providersAttempted,
            retrievalDiagnostics,
            jurisdictionCoverage: [],
            coverageMatrix: buildCoverageMatrix(scope, [], retrievalDiagnostics),
            docketGroups: [],
            auditSummary: buildSourceAuditSummary([], [], []),
            scope,
            sources: [],
            filteredOutSources: [],
            queriesRun: queries,
            executionTrace,
            durationMs: Date.now() - startedAt,
            retrievedAt: new Date().toISOString(),
            note: `Live retrieval could not verify external sources (${failedReason}). Configure TAVILY_API_KEY, BRAVE_SEARCH_API_KEY, or SERPER_API_KEY for full multi-country web search.`,
        };
    }

    recordState(RESEARCH_STATES.SOURCES_RETRIEVED, `Retrieved ${rawHits.length} candidate document(s).`, { candidateCount: rawHits.length });

    if (extractContent && !signal?.aborted) {
        const needExtract = rawHits
            .filter((h) => h && isSafeFetchUrl(h.url) && (!h.relevantExtracts || h.relevantExtracts.length === 0) && !h.frAnalysis && !h.extractedEntries?.length)
            .slice(0, 4);
        if (needExtract.length > 0) {
            recordState(RESEARCH_STATES.EVIDENCE_EXTRACTED, `Extracting content from ${needExtract.length} source(s)…`);
            await mapWithConcurrency(needExtract, 3, async (hit) => {
                const ext = await extractSourceContent(hit.url, { queryTerms, timeoutMs: 5500, signal });
                hit.retrievalStatus = ext.retrievalStatus;
                if (ext.relevantExtracts?.length) {
                    hit.relevantExtracts = ext.relevantExtracts;
                    if (!hit.snippet) hit.snippet = ext.relevantExtracts.join(" ").slice(0, 520);
                }
                if (!hit.publishedAt && ext.publishedAt) hit.publishedAt = ext.publishedAt;
            });
        }
    }

    recordState(RESEARCH_STATES.SOURCES_CLASSIFIED, "Classifying legal document types, statuses, and commodity relevance…");

    // Deduplicate canonical URLs, classify legal status, evaluate commodity match, score 8 dimensions
    const seenUrls = new Set();
    const allEvaluated = [];
    for (const hit of rawHits) {
        if (!hit || typeof hit !== "object") continue;
        const url = canonicalizeUrl(hit.url);
        if (!url || !isSafeFetchUrl(url)) {
            if (hit.url) {
                retrievalDiagnostics.push({ provider: primaryProviderUsed, url: String(hit.url).slice(0, 120), status: "invalid_url", error: "Blocked unsafe or malformed URL." });
            }
            continue;
        }
        if (seenUrls.has(url)) continue;
        seenUrls.add(url);

        const domain = extractDomain(url);
        const pubDate = hit.publishedAt && !Number.isNaN(Date.parse(hit.publishedAt)) ? String(hit.publishedAt).slice(0, 10) : null;
        const effDate = hit.effectiveAt && !Number.isNaN(Date.parse(hit.effectiveAt)) ? String(hit.effectiveAt).slice(0, 10) : null;
        const expDate = (hit.extractedEntries || []).every((e) => e.expirationDate) && hit.extractedEntries?.length
            ? hit.extractedEntries[0].expirationDate
            : null;

        const legal = classifyLegalDocument({
            domain,
            url,
            title: hit.title || "",
            snippet: hit.snippet || "",
            registerType: hit.registerType || "",
            actionText: hit.actionText || "",
            publishedAt: pubDate,
            effectiveAt: effDate,
            expirationDate: expDate,
            cutOffDate: scope.cutOffDate,
        });

        const legacyCompat = classifySourceQuality(domain, url, hit.title || "");
        const maxExtracts = scope.researchDomain === RESEARCH_DOMAINS.AI_LEGISLATION ? 12 : 4;
        const extracts = Array.isArray(hit.relevantExtracts)
            ? hit.relevantExtracts.filter(Boolean).slice(0, maxExtracts)
            : (hit.snippet ? [String(hit.snippet).slice(0, 420)] : []);

        const candidate = {
            title: String(hit.title || domain).replace(/\s+/g, " ").trim(),
            url,
            domain,
            publisher: legal.publisher,
            country: legal.country,
            sourceType: legacyCompat.sourceType,
            documentType: legal.documentType,
            documentTypeLabel: legal.documentTypeLabel,
            legalStatus: legal.legalStatus,
            authorityLevel: legal.authorityLevel,
            authorityLabel: legal.authorityLabel,
            authority: legal.authority,
            isPrimary: legal.isPrimary,
            isOperative: legal.isOperative,
            isFrameworkOnly: legal.isFrameworkOnly,
            publishedAt: pubDate,
            effectiveAt: effDate,
            retrievedAt: new Date().toISOString(),
            accessedAt: new Date().toISOString().slice(0, 10),
            retrievalStatus: hit.retrievalStatus || "success",
            relevantExtracts: extracts,
            snippet: String(hit.snippet || extracts[0] || "").trim().slice(0, 560),
            claimsSupported: Array.isArray(hit.claimsSupported) ? hit.claimsSupported : [],
            regulationNumber: hit.regulationNumber || null,
            docketIds: hit.docketIds || [],
            docketCheck: hit.docketCheck || null,
            extractedEntries: hit.extractedEntries || [],
            articlesFound: hit.articlesFound || [],
            frAnalysis: hit.frAnalysis || null,
            isOutdated: legal.isOutdated,
            supersedesNote: legal.supersedesNote,
            researchRunId: hit.researchRunId || runContext.researchRunId,
            retrievalSessionId: runContext.retrievalSessionId,
        };

        // Mandatory cross-context / cross-topic isolation guard!
        const alignment = validateSourceTopicAlignment(candidate, runContext);
        if (!alignment.aligned) {
            candidate.commodityRelevance = { commodityMatch: "off_topic", isRelevant: false, reason: alignment.reason };
            candidate.rejectionCode = alignment.rejectionCode;
            candidate.relevanceScores = { authority: 0, directRelevance: 0, compositeScore: 0, relevanceLabel: "irrelevant" };
            candidate.relevanceLabel = "irrelevant";
            allEvaluated.push(candidate);
            continue;
        }

        candidate.commodityRelevance = evaluateCommodityRelevance(candidate, scope);
        const scores = scoreSourceDimensions(candidate, scope, scope.cutOffDate);
        candidate.relevanceScores = scores;
        candidate.relevanceLabel = scores.relevanceLabel;
        allEvaluated.push(candidate);
    }

    // Separate RELEVANT evidence sources from IRRELEVANT / CROSS-CONTEXT rejected items
    const relevantPool = allEvaluated
        .filter((s) => s.relevanceLabel !== "irrelevant")
        .sort((a, b) => {
            if (a.isPrimary !== b.isPrimary) return a.isPrimary ? -1 : 1;
            return b.relevanceScores.compositeScore - a.relevanceScores.compositeScore;
        });
    const irrelevantPool = allEvaluated.filter((s) => s.relevanceLabel === "irrelevant");
    const crossContextRejectionCount = irrelevantPool.filter((s) => Boolean(s.rejectionCode)).length;

    const normalized = relevantPool.slice(0, maxSources).map((src, idx) => ({
        ...src,
        id: `source-${String(idx + 1).padStart(3, "0")}`,
    }));
    const filteredOutSources = irrelevantPool.map((src, idx) => ({
        ...src,
        id: `filtered-${String(idx + 1).padStart(3, "0")}`,
    }));

    recordState(RESEARCH_STATES.EVIDENCE_VALIDATED, `Classified ${allEvaluated.length} doc(s): ${normalized.length} relevant, ${filteredOutSources.length} filtered irrelevant (${crossContextRejectionCount} cross-context).`);

    const docketGroups = scope.researchDomain === RESEARCH_DOMAINS.PESTICIDE_MRL ? groupAndReconcileDockets(normalized) : [];
    const coverageMatrix = buildCoverageMatrix(scope, normalized, retrievalDiagnostics);
    const matrixItems = Array.isArray(coverageMatrix?.items) ? coverageMatrix.items : [];
    const auditSummary = buildSourceAuditSummary(
        [...normalized, ...filteredOutSources],
        [],
        coverageMatrix,
    );

    const jurisdictionCoverage = matrixItems.map((c) => {
        const matcher = JURISDICTION_MATCHERS.find((j) => j.code === c.country);
        return {
            code: c.country,
            label: matcher?.label || c.country,
            status:
                (c.officialSource === "verified" || c.officialSource === "verified_via_eu_law") && c.framework === "verified"
                    ? "verified_primary"
                    : c.sourceIds?.length > 0
                      ? "verified_secondary"
                      : c.officialSource === "blocked"
                        ? "blocked"
                        : "missing",
            sourceIds: c.sourceIds || [],
            gaps: c.gaps || [],
        };
    });

    // Strict Completion Gate: never mark COMPLETED just because URLs were retrieved!
    const incompleteCountries = matrixItems.filter((c) => (c.gaps || []).length > 0);
    const hasBlocked = retrievalDiagnostics.some((d) => String(d.status).startsWith("blocked") || d.status === "quota_exhausted");
    let researchStatus = RESEARCH_STATES.COMPLETED;
    let status = "ok";
    const notes = [];

    if (normalized.length === 0) {
        researchStatus = RESEARCH_STATES.FAILED;
        status = "no_results";
        notes.push(
            filteredOutSources.length > 0
                ? `Retrieved ${filteredOutSources.length} document(s), but none matched the active "${scope.researchDomain}" topic.`
                : "No verifiable relevant sources were retrieved.",
        );
    } else if (incompleteCountries.length > 0 || hasBlocked) {
        researchStatus = RESEARCH_STATES.PARTIALLY_COMPLETED;
        status = "partial";
        if (incompleteCountries.length > 0) {
            notes.push(`Incomplete coverage: ${incompleteCountries.map((c) => `${c.country} (${c.gaps[0]})`).join("; ")}.`);
        }
        if (retrievalDiagnostics.some((d) => d.status === "quota_exhausted")) {
            notes.push("Gemini googleSearch grounding returned HTTP 429; configure TAVILY_API_KEY, BRAVE_SEARCH_API_KEY, or SERPER_API_KEY for broader web coverage.");
        }
        if (docketGroups.some((g) => g.hasConflictingValues && !g.hasFinalRule)) {
            notes.push("Proposed docket contains multiple requested values with no subsequent Final Rule — do NOT treat as operative tolerances.");
        }
    }

    const diagnostics = {
        researchRunId: runContext.researchRunId,
        queryHash: runContext.queryHash,
        researchDomain: scope.researchDomain,
        schemaSelected: schemaSpec.schemaName,
        searchQueriesExecuted: queries.length,
        sourcesRetrieved: allEvaluated.length,
        sourcesOpened: auditSummary.openedCount,
        sourcesRejected: filteredOutSources.length,
        rejectionReasons: filteredOutSources.map((s) => ({ title: s.title, code: s.rejectionCode || "IRRELEVANT_COMMODITY", reason: s.commodityRelevance?.reason })),
        crossContextRejectionCount,
        finalResearchStatus: researchStatus,
    };

    const pipelineStatus = computePipelineStatus({
        retrievalStatus: normalized.length === 0 ? "RETRIEVAL_FAILED" : (hasBlocked || incompleteCountries.length > 0 ? "RETRIEVAL_PARTIAL" : "SOURCES_RETRIEVED"),
        evidenceStatus: normalized.length === 0 ? "NOT_STARTED" : (incompleteCountries.length > 0 ? "EVIDENCE_PARTIAL" : "EVIDENCE_COMPLETE"),
        synthesisStatus: "NOT_STARTED",
        renderingStatus: "NOT_STARTED",
    });

    const output = {
        status,
        researchStatus,
        pipelineStatus,
        researchRunId: runContext.researchRunId,
        queryHash: runContext.queryHash,
        researchDomain: scope.researchDomain,
        schemaSelected: schemaSpec.schemaName,
        retrievalSessionId: runContext.retrievalSessionId,
        provider: primaryProviderUsed,
        providersAttempted,
        retrievalDiagnostics,
        jurisdictionCoverage,
        coverageMatrix,
        docketGroups,
        auditSummary,
        crossContextRejectionCount,
        diagnostics,
        scope,
        sources: normalized,
        filteredOutSources,
        sourceVersionHash: hashSourceSet(normalized),
        queriesRun: queries,
        executionTrace,
        durationMs: Date.now() - startedAt,
        retrievedAt: new Date().toISOString(),
        note: notes.length > 0 ? notes.join(" ") : null,
    };

    if (canCache && researchStatus === RESEARCH_STATES.COMPLETED) {
        writeCache(cacheKey, output);
    }

    return output;
}

function resetResearchCacheForTests() {
    memoryCache.clear();
    groundingCooldownUntil = 0;
    lastGroundingError = null;
}

module.exports = {
    RESEARCH_STATES,
    runResearch,
    buildResearchScope,
    buildSearchQueries,
    buildJurisdictionBranches,
    classifySourceQuality,
    classifySourceType,
    scoreSourceAuthority,
    isSafeFetchUrl,
    isPrivateIpAddress,
    isVolatileDomainQuery,
    isRegulatoryQuery,
    extractSourceContent,
    stripHtmlToText,
    extractMetaPublishedDate,
    detectConfiguredSearchProviders,
    resetResearchCacheForTests,
};
