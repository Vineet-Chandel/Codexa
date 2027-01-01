const { RESEARCH_DOMAINS, getDynamicSchemaSpec } = require("./researchContext");

const DOCUMENT_TYPES = Object.freeze({
    PRIMARY_LEGISLATION: "primary_legislation",
    CURRENT_CONSOLIDATED_REGULATION: "current_consolidated_regulation",
    FINAL_REGULATORY_RULE: "final_regulatory_rule",
    PROPOSED_REGULATORY_RULE: "proposed_regulatory_rule",
    PETITION_NOTICE: "petition_notice",
    OFFICIAL_GOVERNMENT_GUIDANCE: "official_government_guidance",
    OFFICIAL_REGULATORY_DATABASE: "official_regulatory_database",
    TECHNICAL_STANDARD: "technical_standard",
    DRAFT_REGULATION: "draft_regulation",
    HISTORICAL_REGULATION: "historical_regulation",
    SECONDARY_GOVERNMENT_RESEARCH: "secondary_government_research",
    SCIENTIFIC_PUBLICATION: "scientific_publication",
    INDUSTRY_PUBLICATION: "industry_publication",
});

const DOCUMENT_TYPE_LABELS = Object.freeze({
    primary_legislation: "Primary Legislation",
    current_consolidated_regulation: "Consolidated Regulation",
    final_regulatory_rule: "Final Rule",
    proposed_regulatory_rule: "Proposed Rule",
    petition_notice: "Petition Notice",
    official_government_guidance: "Official Guidance",
    official_regulatory_database: "Regulatory Database",
    technical_standard: "Technical Standard",
    draft_regulation: "Draft Regulation",
    historical_regulation: "Historical Regulation",
    secondary_government_research: "Government Research",
    scientific_publication: "Scientific Publication",
    industry_publication: "Industry Publication",
});

const LEGAL_STATUSES = Object.freeze({
    PROPOSED: "proposed",
    ADOPTED: "adopted",
    PUBLISHED: "published",
    EFFECTIVE: "effective",
    SUPERSEDED: "superseded",
    REPEALED: "repealed",
    EXPIRED: "expired",
    UNKNOWN: "unknown",
});

const HISTORICAL_PATTERNS = [
    { pattern: /\bGSO\s*382\/1994\b/i, status: "superseded", note: "Legacy GSO 382/1994 — superseded by newer mandatory technical regulation (verify UAE Cabinet Resolution No. 116 of 2024)." },
    { pattern: /\bGSO\s*383\/1994\b/i, status: "superseded", note: "Legacy GSO 383/1994 — superseded by newer mandatory technical regulation." },
    { pattern: /\bUAE\.?S\s*MRL\s*1:2019\b/i, status: "repealed", note: "UAE.S MRL 1:2019 was repealed by UAE Cabinet Resolution No. 116 of 2024." },
];

const PUBLISHER_BY_DOMAIN = [
    { re: /digital-strategy\.ec\.europa\.eu/i, publisher: "European Commission (DG CNECT / European AI Office)", country: "EU" },
    { re: /eur-lex\.europa\.eu/i, publisher: "EUR-Lex / European Union", country: "EU" },
    { re: /ec\.europa\.eu/i, publisher: "European Commission (DG SANTE)", country: "EU" },
    { re: /efsa\.europa\.eu/i, publisher: "European Food Safety Authority (EFSA)", country: "EU" },
    { re: /ecfr\.gov/i, publisher: "Office of the Federal Register (eCFR)", country: "US" },
    { re: /federalregister\.gov/i, publisher: "US Federal Register / EPA", country: "US" },
    { re: /epa\.gov/i, publisher: "US Environmental Protection Agency (EPA)", country: "US" },
    { re: /fda\.gov/i, publisher: "US Food and Drug Administration (FDA)", country: "US" },
    { re: /usda\.gov/i, publisher: "US Department of Agriculture (USDA)", country: "US" },
    { re: /mhlw\.go\.jp/i, publisher: "Ministry of Health, Labour and Welfare (MHLW)", country: "JP" },
    { re: /caa\.go\.jp/i, publisher: "Consumer Affairs Agency (CAA)", country: "JP" },
    { re: /ffcr\.or\.jp/i, publisher: "Japan Food Chemical Research Foundation", country: "JP" },
    { re: /uaelegislation\.gov\.ae/i, publisher: "UAE Legislation Portal", country: "UAE" },
    { re: /moiat\.gov\.ae/i, publisher: "UAE Ministry of Industry and Advanced Technology (MoIAT)", country: "UAE" },
    { re: /moccae\.gov\.ae/i, publisher: "UAE Ministry of Climate Change and Environment (MOCCAE)", country: "UAE" },
    { re: /nabl-india\.org/i, publisher: "National Accreditation Board for Testing and Calibration Laboratories (NABL)", country: "IN" },
    { re: /fssai\.gov\.in/i, publisher: "Food Safety and Standards Authority of India (FSSAI)", country: "IN" },
    { re: /apeda\.gov\.in/i, publisher: "APEDA India", country: "IN" },
    { re: /fao\.org|codexalimentarius\.org/i, publisher: "FAO / WHO Codex Alimentarius", country: "CODEX" },
    { re: /pubmed\.ncbi\.nlm\.nih\.gov|ncbi\.nlm\.nih\.gov/i, publisher: "NCBI / PubMed", country: "GLOBAL" },
    { re: /doi\.org|openalex\.org|crossref\.org|sciencedirect\.com|springer\.com|nature\.com|wiley\.com/i, publisher: "Peer-Reviewed Academic Publisher", country: "GLOBAL" },
    { re: /nist\.gov/i, publisher: "National Institute of Standards and Technology (NIST)", country: "US" },
    { re: /ietf\.org|w3\.org|iso\.org|owasp\.org/i, publisher: "Standards Body", country: "GLOBAL" },
    { re: /legislation\.gov\.uk/i, publisher: "UK Legislation", country: "UK" },
    { re: /irs\.gov/i, publisher: "Internal Revenue Service (IRS)", country: "US" },
];

function inferPublisherAndCountry(domain = "", url = "", title = "") {
    const d = String(domain || "").toLowerCase();
    for (const entry of PUBLISHER_BY_DOMAIN) {
        if (entry.re.test(d)) {
            return { publisher: entry.publisher, country: entry.country };
        }
    }
    const combined = `${title} ${url}`.toLowerCase();
    let country = "GLOBAL";
    if (/\.europa\.eu|\beu\b|european\s+union|396\/2005/.test(combined)) country = "EU";
    else if (/\.gov\.ae|\buae\b|united\s+arab\s+emirates|116\s+of\s+2024/.test(combined)) country = "UAE";
    else if (/\.go\.jp|\bjapan\b|positive\s+list/.test(combined)) country = "JP";
    else if (/\.gov\.in|\bindia\b|\bnabl\b/.test(combined)) country = "IN";
    else if (/\.gov\b|\b40\s*cfr\b|\bepa\b|\bfda\b|\birs\b/.test(combined)) country = "US";
    else if (/codex/.test(combined)) country = "CODEX";
    return { publisher: d || "Unknown Publisher", country };
}

/**
 * Classifies ANY regulatory, legal, tax, import, software-docs, environmental,
 * or scientific document into an explicit documentType + legalStatus + authorityTier.
 */
function classifyLegalDocument({
    domain = "",
    url = "",
    title = "",
    snippet = "",
    bodyText = "",
    registerType = "", // e.g., Federal Register "Rule" | "Proposed Rule" | "Notice"
    actionText = "",   // e.g., "Final rule." | "Notice of filing of petitions..."
    publishedAt = null,
    effectiveAt = null,
    expirationDate = null,
    cutOffDate = new Date().toISOString().slice(0, 10),
} = {}) {
    const d = String(domain || "").toLowerCase();
    const u = String(url || "").toLowerCase();
    const t = String(title || "").toLowerCase();
    const rt = String(registerType || "").toLowerCase();
    const act = String(actionText || "").toLowerCase();
    const checkText = `${title} ${snippet} ${bodyText.slice(0, 1200)}`;
    const today = cutOffDate || new Date().toISOString().slice(0, 10);

    const { publisher, country } = inferPublisherAndCountry(d, u, title);

    // 1. Check historical/superseded/repealed indicators first (unless the text merely announces repealing an older rule)
    let historicalMatch = null;
    const isRepealingAction = /\brepeal(?:s|ed|ing)\b/i.test(checkText) && /116\s+of\s+2024|202[4-9]/i.test(checkText);
    if (!isRepealingAction) {
        for (const h of HISTORICAL_PATTERNS) {
            if (h.pattern.test(`${title} ${snippet}`)) {
                historicalMatch = h;
                break;
            }
        }
    }
    if (/\b(?:repealed|superseded|no\s+longer\s+in\s+force|withdrawn|revoked\s+regulation)\b/i.test(`${title} ${actionText}`)) {
        historicalMatch = { status: /repealed/i.test(`${title} ${actionText}`) ? "repealed" : "superseded", note: "Marked as superseded/repealed in document metadata." };
    }

    let documentType = DOCUMENT_TYPES.INDUSTRY_PUBLICATION;
    let legalStatus = LEGAL_STATUSES.UNKNOWN;
    let authorityLevel = "tier_4";
    let authority = 0.45;
    let isPrimary = false;
    let isOperative = false;
    let isFrameworkOnly = false;

    if (historicalMatch) {
        documentType = DOCUMENT_TYPES.HISTORICAL_REGULATION;
        legalStatus = historicalMatch.status;
        authorityLevel = /gov|europa|go\.jp|legislation/.test(d) ? "tier_1" : "tier_3";
        authority = 0.4;
        isPrimary = false;
        isOperative = false;
    } else if (
        /\b(?:receipt\s+of\s+pesticide\s+petitions|notice\s+of\s+filing\s+of\s+petitions|petition\s+notice|tolerance\s+petition)\b/i.test(`${t} ${act}`)
    ) {
        documentType = DOCUMENT_TYPES.PETITION_NOTICE;
        legalStatus = LEGAL_STATUSES.PROPOSED;
        authorityLevel = "tier_1";
        authority = 0.72; // Authentic government source, but NOT operative law
        isPrimary = false;
        isOperative = false;
    } else if (
        rt === "proposed rule" ||
        /\b(?:proposed\s+rule|notice\s+of\s+proposed\s+rulemaking|nprm)\b/i.test(`${t} ${act}`)
    ) {
        documentType = DOCUMENT_TYPES.PROPOSED_REGULATORY_RULE;
        legalStatus = LEGAL_STATUSES.PROPOSED;
        authorityLevel = "tier_1";
        authority = 0.74;
        isPrimary = false;
        isOperative = false;
    } else if (/\b(?:draft\s+regulation|draft\s+standard|exposure\s+draft|consultation\s+draft|bill\s+text)\b/i.test(`${t} ${act}`)) {
        documentType = DOCUMENT_TYPES.DRAFT_REGULATION;
        legalStatus = LEGAL_STATUSES.PROPOSED;
        authorityLevel = /gov|europa|iso|ietf|go\.jp/.test(d) ? "tier_1" : "tier_2";
        authority = 0.68;
        isPrimary = false;
        isOperative = false;
    } else if (/ecfr\.gov$/i.test(d)) {
        documentType = DOCUMENT_TYPES.CURRENT_CONSOLIDATED_REGULATION;
        legalStatus = expirationDate && expirationDate < today ? LEGAL_STATUSES.EXPIRED : LEGAL_STATUSES.EFFECTIVE;
        authorityLevel = "tier_1";
        authority = 0.99;
        isPrimary = true;
        isOperative = legalStatus === LEGAL_STATUSES.EFFECTIVE;
    } else if (/federalregister\.gov$/i.test(d) && (rt === "rule" || /\bfinal\s+rule\b/i.test(act) || (!rt && /\brule\b/i.test(t) && !/\bproposed\b/i.test(t)))) {
        documentType = DOCUMENT_TYPES.FINAL_REGULATORY_RULE;
        if (expirationDate && expirationDate < today) legalStatus = LEGAL_STATUSES.EXPIRED;
        else if (effectiveAt && effectiveAt <= today) legalStatus = LEGAL_STATUSES.EFFECTIVE;
        else if (effectiveAt && effectiveAt > today) legalStatus = LEGAL_STATUSES.ADOPTED;
        else legalStatus = LEGAL_STATUSES.PUBLISHED;
        authorityLevel = "tier_1";
        authority = 0.97;
        isPrimary = true;
        isOperative = legalStatus === LEGAL_STATUSES.EFFECTIVE;
    } else if (/eur-lex\.europa\.eu/i.test(d) && /02024r1689-20260727/i.test(`${t} ${u}`)) {
        documentType = DOCUMENT_TYPES.CURRENT_CONSOLIDATED_REGULATION;
        legalStatus = LEGAL_STATUSES.EFFECTIVE;
        authorityLevel = "tier_1";
        authority = 0.99;
        isPrimary = true;
        isOperative = true;
        isFrameworkOnly = false;
    } else if (/eur-lex\.europa\.eu|legislation\.gov\.uk|uaelegislation\.gov\.ae|congress\.gov|govinfo\.gov|tax\.gov/i.test(d)) {
        documentType = DOCUMENT_TYPES.PRIMARY_LEGISLATION;
        legalStatus = effectiveAt && effectiveAt <= today
            ? LEGAL_STATUSES.EFFECTIVE
            : /396\/2005|2024\/1689|internal\s+revenue\s+code/i.test(`${t} ${u}`)
              ? LEGAL_STATUSES.EFFECTIVE
              : publishedAt
                ? LEGAL_STATUSES.PUBLISHED
                : LEGAL_STATUSES.UNKNOWN;
        authorityLevel = "tier_1";
        authority = 0.99;
        isPrimary = true;
        isOperative = legalStatus === LEGAL_STATUSES.EFFECTIVE;
        if (/396\/2005/i.test(`${t} ${u}`)) isFrameworkOnly = true;
    } else if (/ec\.europa\.eu\/food\/plant\/pesticides|db\.ffcr\.or\.jp|codexalimentarius\.org|pestres/i.test(`${d}${u}`)) {
        documentType = DOCUMENT_TYPES.OFFICIAL_REGULATORY_DATABASE;
        legalStatus = /fao\.org|codex/.test(d) ? LEGAL_STATUSES.ADOPTED : LEGAL_STATUSES.EFFECTIVE;
        authorityLevel = /fao\.org|codex/.test(d) ? "tier_2" : "tier_1";
        authority = /fao\.org|codex/.test(d) ? 0.91 : 0.97;
        isPrimary = !/fao\.org|codex/.test(d);
        isOperative = !/fao\.org|codex/.test(d);
    } else if (/nist\.gov|ietf\.org|w3\.org|iso\.org|owasp\.org/i.test(d) || /\buae\.?s\s+mrl\s+1:2024\b/i.test(t)) {
        documentType = DOCUMENT_TYPES.TECHNICAL_STANDARD;
        legalStatus = publishedAt ? LEGAL_STATUSES.PUBLISHED : LEGAL_STATUSES.UNKNOWN;
        authorityLevel = /owasp\.org/i.test(d) ? "tier_2" : "tier_1";
        authority = /owasp\.org/i.test(d) ? 0.88 : 0.96;
        isPrimary = !/owasp\.org/i.test(d);
        isOperative = false;
    } else if (/pubmed\.ncbi\.nlm\.nih\.gov|ncbi\.nlm\.nih\.gov|openalex\.org|doi\.org|crossref\.org|arxiv\.org|ieee\.org|acm\.org|nature\.com|sciencedirect\.com|springer\.com|wiley\.com|tandfonline\.com|mdpi\.com|\.edu$|\.ac\.[a-z]{2}$/i.test(d)) {
        documentType = DOCUMENT_TYPES.SCIENTIFIC_PUBLICATION;
        legalStatus = publishedAt ? LEGAL_STATUSES.PUBLISHED : LEGAL_STATUSES.UNKNOWN;
        authorityLevel = "tier_2";
        authority = 0.86;
        isPrimary = false;
        isOperative = false;
    } else if (/efsa\.europa\.eu|usda\.gov|ers\.usda\.gov|fao\.org|who\.int|wto\.org|oecd\.org|un\.org/i.test(d)) {
        documentType = DOCUMENT_TYPES.SECONDARY_GOVERNMENT_RESEARCH;
        legalStatus = publishedAt ? LEGAL_STATUSES.PUBLISHED : LEGAL_STATUSES.UNKNOWN;
        authorityLevel = "tier_2";
        authority = 0.89;
        isPrimary = false;
        isOperative = false;
    } else if (/epa\.gov|fda\.gov|mhlw\.go\.jp|caa\.go\.jp|nabl-india\.org|fssai\.gov\.in|irs\.gov|moiat\.gov\.ae|moccae\.gov\.ae|\.gov$|\.gov\.[a-z]{2}$|\.go\.jp$|\.europa\.eu$/i.test(d)) {
        documentType = DOCUMENT_TYPES.OFFICIAL_GOVERNMENT_GUIDANCE;
        legalStatus = effectiveAt && effectiveAt <= today ? LEGAL_STATUSES.EFFECTIVE : publishedAt ? LEGAL_STATUSES.PUBLISHED : LEGAL_STATUSES.UNKNOWN;
        authorityLevel = /nabl-india\.org|fssai\.gov\.in/.test(d) ? "tier_2" : "tier_1";
        authority = /nabl-india\.org/.test(d) ? 0.88 : 0.92;
        isPrimary = false;
        isOperative = false;
    } else if (/postgresql\.org|redis\.io|nodejs\.org|react\.dev|kubernetes\.io|docs\.docker\.com|aws\.amazon\.com|cloud\.google\.com|developer\.mozilla\.org|ai\.google\.dev|python\.org|rust-lang\.org|go\.dev|typescriptlang\.org/i.test(d) || /\/docs?\//i.test(u)) {
        documentType = DOCUMENT_TYPES.OFFICIAL_GOVERNMENT_GUIDANCE;
        legalStatus = publishedAt ? LEGAL_STATUSES.PUBLISHED : LEGAL_STATUSES.UNKNOWN;
        authorityLevel = "tier_2";
        authority = 0.86;
        isPrimary = false;
        isOperative = false;
    } else if (/reuters\.com|apnews\.com|bbc\.com|bloomberg\.com|wikipedia\.org|martinfowler\.com|techcrunch\.com|theverge\.com|cloudflare\.com/i.test(d)) {
        documentType = DOCUMENT_TYPES.INDUSTRY_PUBLICATION;
        legalStatus = publishedAt ? LEGAL_STATUSES.PUBLISHED : LEGAL_STATUSES.UNKNOWN;
        authorityLevel = "tier_3";
        authority = 0.6;
        isPrimary = false;
        isOperative = false;
    } else {
        documentType = DOCUMENT_TYPES.INDUSTRY_PUBLICATION;
        legalStatus = LEGAL_STATUSES.UNKNOWN;
        authorityLevel = "tier_4";
        authority = 0.38;
        isPrimary = false;
        isOperative = false;
    }

    return {
        documentType,
        documentTypeLabel: DOCUMENT_TYPE_LABELS[documentType] || documentType,
        legalStatus,
        authorityLevel,
        authorityLabel: `${authorityLevel.replace("_", " ").replace(/^t/, "T")} · ${DOCUMENT_TYPE_LABELS[documentType] || "Source"}`,
        authority,
        isPrimary,
        isOperative,
        isFrameworkOnly,
        publisher,
        country,
        isOutdated: Boolean(historicalMatch),
        supersedesNote: historicalMatch?.note || null,
    };
}

/**
 * Extracts structured tolerances, emergency exemptions, and residue definitions
 * from eCFR enhanced HTML tables (e.g., 40 CFR § 180.586 Clothianidin).
 */
function parseEcfrToleranceTable(html = "", { section = "", targetCommodity = "rice", cutOffDate = new Date().toISOString().slice(0, 10) } = {}) {
    const raw = String(html || "");
    const clean = (s) => String(s || "").replace(/<[^>]+>/g, " ").replace(/&nbsp;/gi, " ").replace(/&amp;/gi, "&").replace(/\s+/g, " ").trim();
    const plain = clean(raw);

    // Extract chemical / active ingredient from heading (e.g., "§ 180.586 Clothianidin; tolerances for residues.")
    const chemMatch = plain.match(/§\s*180\.\d+\s+([^;]+);\s*tolerances/i);
    const activeIngredient = chemMatch ? chemMatch[1].trim() : null;

    // Extract residue definition sentence
    const resDefMatch = plain.match(/(?:compliance\s+with\s+the\s+tolerance\s+levels|residues?\s+of\s+the\s+[^.]+?including\s+its\s+metabolites[^.]{0,360}\.|measured\s+as\s+[^.]{10,260}\.)/i);
    const residueDefinition = resDefMatch ? resDefMatch[0].slice(0, 320) : null;

    // Split general (a) vs emergency exemptions (b) in eCFR HTML
    const idxB = raw.search(/(?:\(\s*b\s*\)\s*(?:<[^>]+>\s*)*[A-Za-z-]*\s*(?:Section-specific|Emergency)|emergency\s+exemptions)/i);
    const blocks = idxB > 0
        ? [
              { part: "general_tolerance", html: raw.slice(0, idxB) },
              { part: "emergency_exemption", html: raw.slice(idxB) },
          ]
        : [{ part: "general_tolerance", html: raw }];

    const entries = [];
    const targetRe = new RegExp(`\\b${targetCommodity.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i");
    const exceptTargetRe = new RegExp(`except\\s+${targetCommodity.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`, "i");

    for (const block of blocks) {
        const rows = block.html.match(/<tr[\s\S]*?<\/tr>/gi) || [];
        for (const rowHtml of rows) {
            const cells = (rowHtml.match(/<td[\s\S]*?<\/td>/gi) || []).map(clean);
            if (cells.length < 2) continue;
            const commodity = cells[0];
            if (!targetRe.test(commodity) || exceptTargetRe.test(commodity)) continue;

            const valueMatch = cells[1].match(/\b(\d+(?:\.\d+)?)\b/);
            if (!valueMatch) continue;
            const expText = cells[2] || "";
            const expDateMatch = expText.match(/(\d{1,2}\/\d{1,2}\/\d{2,4})|([A-Z][a-z]+\s+\d{1,2},\s+\d{4})/);
            let expirationDate = null;
            if (expDateMatch) {
                const slash = expDateMatch[0].match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/);
                if (slash) {
                    const mm = String(parseInt(slash[1], 10)).padStart(2, "0");
                    const dd = String(parseInt(slash[2], 10)).padStart(2, "0");
                    const yr = slash[3].length === 2 ? `20${slash[3]}` : slash[3];
                    expirationDate = `${yr}-${mm}-${dd}`;
                } else {
                    const parsed = Date.parse(`${expDateMatch[0]} UTC`);
                    if (!Number.isNaN(parsed)) expirationDate = new Date(parsed).toISOString().slice(0, 10);
                }
            }
            const isExpired = Boolean(expirationDate && expirationDate < cutOffDate);

            entries.push({
                section: section || null,
                jurisdiction: "US",
                pesticide: activeIngredient,
                commodity,
                value: Number(valueMatch[1]),
                unit: "ppm",
                residueDefinition,
                entryKind: block.part,
                legalStatus: isExpired ? LEGAL_STATUSES.EXPIRED : LEGAL_STATUSES.EFFECTIVE,
                expirationDate,
            });
        }
    }

    return { activeIngredient, residueDefinition, entries };
}

/**
 * Inspects a Federal Register full-text HTML document to distinguish:
 * - Operative CFR amendment tables (Final Rule) vs incidental dietary risk prose!
 * - Proposed pesticide petition notices (extracting docketId, pesticide, commodity, requested value).
 */
function parseFederalRegisterBody(html = "", { targetCommodity = "rice", registerType = "", docketIds = [], publishedAt = null } = {}) {
    const plain = String(html || "")
        .replace(/<!--[\s\S]*?-->/g, " ")
        .replace(/<\s*(script|style|noscript)[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, " ")
        .replace(/<[^>]+>/g, " ")
        .replace(/&nbsp;/gi, " ")
        .replace(/&amp;/gi, "&")
        .replace(/\s+/g, " ")
        .trim();

    const targetRe = new RegExp(`\\b${targetCommodity.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i");
    const isProposedOrPetition = /proposed rule/i.test(registerType) || /receipt of pesticide petitions/i.test(plain.slice(0, 800));

    // Check petition notices (extract docket-level proposed values!)
    const proposedEntries = [];
    const discoveredDockets = new Set(Array.isArray(docketIds) ? docketIds.filter((d) => /^EPA-HQ-OPP-\d{4}-\d{4}$/i.test(d)) : []);
    if (isProposedOrPetition) {
        const docketSplit = plain.split(/(?=(?:\d+\.\s*)?PP\s+[A-Z0-9]+\.\s*\(EPA-HQ-OPP-)/i);
        for (const chunk of docketSplit) {
            const dMatch = chunk.match(/\((EPA-HQ-OPP-\d{4}-\d{4})\)/i);
            if (!dMatch) continue;
            const docketId = dMatch[1].toUpperCase();
            discoveredDockets.add(docketId);

            if (!targetRe.test(chunk)) continue;
            // Extract pesticide/chemical & commodity value
            const chemMatch = chunk.match(/(?:herbicide|fungicide|insecticide|pesticide|acaricide|nematicide),?\s+([a-z0-9-]+),/i);
            const valueRe = new RegExp(`${targetCommodity.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}[^.;]{0,35}?(\\d+(?:\\.\\d+)?)\\s*(parts per million|\\(ppm\\)|ppm|mg\\/kg)`, "gi");
            const vMatch = valueRe.exec(chunk);
            const resDefMatch = chunk.match(/as measured by\s+([^.]{15,260}\.)/i);
            const commMatch = chunk.match(new RegExp(`(${targetCommodity}(?:,\\s*(?:grain|hulled|milled|polished|brown|straw|forage|bran))?)`, "i"));

            proposedEntries.push({
                docketId,
                jurisdiction: "US",
                pesticide: chemMatch ? chemMatch[1].trim() : null,
                commodity: commMatch ? commMatch[1].trim() : targetCommodity,
                value: vMatch ? Number(vMatch[1]) : null,
                unit: vMatch ? (/mg\/kg/i.test(vMatch[2]) ? "mg/kg" : "ppm") : null,
                residueDefinition: resDefMatch ? resDefMatch[1].trim() : null,
                legalStatus: LEGAL_STATUSES.PROPOSED,
                documentType: DOCUMENT_TYPES.PETITION_NOTICE,
                publishedAt,
                excerpt: chunk.slice(0, 420),
            });
        }

        return {
            isProposedOrPetition: true,
            mentionsTargetInBody: targetRe.test(plain),
            amendedTargetCommodity: false,
            incidentalMentionOnly: targetRe.test(plain) && proposedEntries.length === 0,
            docketIds: Array.from(discoveredDockets),
            proposedEntries,
            amendedCommoditiesExcerpt: null,
        };
    }

    // For Final Rules: check the LAST "List of Subjects in 40 CFR" amendment block
    const lastListIdx = plain.lastIndexOf("List of Subjects in 40 CFR");
    const amendmentBlock = lastListIdx >= 0 ? plain.slice(lastListIdx) : "";
    const exceptRe = new RegExp(`except\\s+${targetCommodity}`, "i");
    const hasAmendedTarget = Boolean(
        amendmentBlock &&
        targetRe.test(amendmentBlock) &&
        !exceptRe.test(amendmentBlock.slice(Math.max(0, amendmentBlock.search(targetRe) - 20), amendmentBlock.search(targetRe) + 25)),
    );
    const mentionsInBody = targetRe.test(plain);

    return {
        isProposedOrPetition: false,
        mentionsTargetInBody: mentionsInBody,
        amendedTargetCommodity: hasAmendedTarget,
        incidentalMentionOnly: mentionsInBody && !hasAmendedTarget,
        docketIds: Array.from(discoveredDockets),
        proposedEntries: [],
        amendedCommoditiesExcerpt: amendmentBlock ? amendmentBlock.slice(0, 600) : null,
    };
}

/**
 * Evaluates commodity-level relevance against the user's target subject (not just semantic overlap!).
 */
function evaluateCommodityRelevance(source, scope = {}) {
    // STRICT DOMAIN GUARD: Never run pesticide/rice relevance checks on AI Act, tax, architecture, or literature queries!
    if (scope.researchDomain && scope.researchDomain !== RESEARCH_DOMAINS.PESTICIDE_MRL) {
        return { commodityMatch: "not_applicable", isRelevant: true, reason: `Domain "${scope.researchDomain}" is not commodity-scoped.` };
    }
    const commodities = Array.isArray(scope.commodities) ? scope.commodities : [];
    const targetCommodity = commodities.find((c) => c === "rice" || c.includes("rice")) ? "rice" : (commodities[0] || null);

    if (!scope.isRegulatory || !targetCommodity) {
        return { commodityMatch: "not_applicable", isRelevant: true, reason: "Non-commodity query." };
    }

    // Direct structured eCFR tolerance table matches
    if (Array.isArray(source.extractedEntries) && source.extractedEntries.length > 0) {
        const hasOperative = source.extractedEntries.some((e) => e.legalStatus === LEGAL_STATUSES.EFFECTIVE);
        if (hasOperative) {
            return {
                commodityMatch: "exact_amended_or_table",
                isRelevant: true,
                reason: `Contains ${source.extractedEntries.length} operative ${targetCommodity} tolerance entry/entries.`,
            };
        }
        return {
            commodityMatch: "exact_proposed_petition",
            isRelevant: true,
            reason: `Contains ${source.extractedEntries.length} ${targetCommodity} petition/proposed entry/entries (NOT operative law).`,
        };
    }

    // Federal Register body check: amended table vs incidental dietary risk mention
    if (source.frAnalysis) {
        if (source.frAnalysis.isProposedOrPetition) {
            if (source.frAnalysis.proposedEntries?.length > 0) {
                return {
                    commodityMatch: "exact_proposed_petition",
                    isRelevant: true,
                    reason: `Proposed petition notice requests ${targetCommodity} tolerance(s) — NOT an established legal tolerance.`,
                };
            }
            return {
                commodityMatch: "different_commodity",
                isRelevant: false,
                reason: `Petition notice does not propose a ${targetCommodity} tolerance.`,
            };
        }
        if (source.frAnalysis.amendedTargetCommodity) {
            return {
                commodityMatch: "exact_amended_or_table",
                isRelevant: true,
                reason: `Final rule actually amends ${targetCommodity} tolerance entries in the CFR table.`,
            };
        }
        if (source.frAnalysis.incidentalMentionOnly) {
            return {
                commodityMatch: "incidental_mention_only",
                isRelevant: false,
                reason: `Final rule mentions ${targetCommodity} only incidentally (e.g., dietary risk assessment); its amended tolerances cover other commodities.`,
            };
        }
        return {
            commodityMatch: "different_commodity",
            isRelevant: false,
            reason: `Final rule amends non-${targetCommodity} commodities.`,
        };
    }

    // Framework legislation & official databases cover rice as part of broader regime
    if (source.isFrameworkOnly || source.documentType === DOCUMENT_TYPES.OFFICIAL_REGULATORY_DATABASE) {
        return {
            commodityMatch: "framework_scope",
            isRelevant: true,
            reason: "General regulatory framework / database; does not independently verify every individual pesticide/commodity limit.",
        };
    }

    const corpus = `${source.title || ""} ${source.snippet || ""} ${(source.relevantExtracts || []).join(" ")}`.toLowerCase();
    const targetRe = new RegExp(`\\b${targetCommodity}\\b`, "i");
    if (targetRe.test(corpus)) {
        return {
            commodityMatch: "text_match",
            isRelevant: true,
            reason: `References ${targetCommodity} in source title/extract.`,
        };
    }
    if (source.documentType === DOCUMENT_TYPES.OFFICIAL_GOVERNMENT_GUIDANCE && /nabl|lab|iso\s*17025/i.test(corpus)) {
        return {
            commodityMatch: "testing_scope",
            isRelevant: true,
            reason: "Official laboratory testing / accreditation guidance.",
        };
    }
    if (
        (source.documentType === DOCUMENT_TYPES.PRIMARY_LEGISLATION ||
            source.documentType === DOCUMENT_TYPES.OFFICIAL_GOVERNMENT_GUIDANCE ||
            source.documentType === DOCUMENT_TYPES.TECHNICAL_STANDARD) &&
        /\b(?:mrl|maximum\s+residue|positive\s+list|pesticide\s+residue)\b/i.test(corpus)
    ) {
        return {
            commodityMatch: "framework_scope",
            isRelevant: true,
            reason: "Broad MRL regulatory framework / guidance; does not independently verify individual chemical limits.",
        };
    }
    return {
        commodityMatch: "different_commodity",
        isRelevant: false,
        reason: `Does not establish relevance to ${targetCommodity}.`,
    };
}

/**
 * 8-dimension explainable source-quality scoring model.
 * Never treats search rank or source quantity as a substitute for relevance.
 */
function scoreSourceDimensions(source, scope = {}, cutOffDate = new Date().toISOString().slice(0, 10)) {
    const authMap = { tier_1: 95, tier_2: 78, tier_3: 52, tier_4: 28 };
    const authority = source.isOutdated ? 35 : (authMap[source.authorityLevel] ?? 40);

    const comm = source.commodityRelevance || evaluateCommodityRelevance(source, scope);
    const commScoreMap = {
        exact_amended_or_table: 100,
        exact_proposed_petition: 72,
        framework_scope: 68,
        testing_scope: 75,
        text_match: 70,
        incidental_mention_only: 15,
        different_commodity: 10,
        not_applicable: 80,
    };
    const commodityMatch = commScoreMap[comm.commodityMatch] ?? 40;

    // Pesticide match dimension
    const qTerms = String(scope.question || "").toLowerCase();
    const corpus = `${source.title || ""} ${source.snippet || ""} ${(source.relevantExtracts || []).join(" ")}`.toLowerCase();
    const asksSpecificChem = /\b(?:tricyclazole|carboxin|clothianidin|florpyrauxifen|iptriazopyrid|buprofezin|imidacloprid|thiamethoxam|carbendazim|glyphosate)\b/i.test(qTerms);
    let pesticideMatch = 70;
    if (asksSpecificChem) {
        const requestedChems = qTerms.match(/\b(?:tricyclazole|carboxin|clothianidin|florpyrauxifen|iptriazopyrid|buprofezin|imidacloprid|thiamethoxam|carbendazim|glyphosate)\b/gi) || [];
        const matched = requestedChems.some((c) => corpus.includes(c.toLowerCase()));
        pesticideMatch = matched ? 100 : 15;
    } else if (Array.isArray(source.extractedEntries) && source.extractedEntries.length > 0) {
        pesticideMatch = 92;
    } else if (comm.commodityMatch === "incidental_mention_only" || comm.commodityMatch === "different_commodity") {
        pesticideMatch = 15;
    }

    const statusMap = {
        effective: 100,
        adopted: 82,
        published: 78,
        proposed: 42,
        unknown: 45,
        superseded: 18,
        repealed: 12,
        expired: 15,
    };
    const legalStatus = statusMap[source.legalStatus] ?? 45;

    let effectiveDateValidity = 55; // neutral when missing (null)
    if (source.legalStatus === "expired" || source.legalStatus === "repealed" || source.legalStatus === "superseded") {
        effectiveDateValidity = 15;
    } else if (source.effectiveAt) {
        effectiveDateValidity = source.effectiveAt <= cutOffDate ? 100 : 62;
    } else if (source.legalStatus === "effective") {
        effectiveDateValidity = 85;
    }

    const eqMap = {
        success: source.extractedEntries?.length ? 98 : 84,
        partial_extract: 55,
        pdf_extraction_unsupported: 25,
        blocked_403: 10,
        blocked_401: 10,
        extraction_failed: 15,
    };
    const evidenceQuality = eqMap[source.retrievalStatus] ?? 50;

    let sourceFreshness = 50;
    if (source.publishedAt && !Number.isNaN(Date.parse(source.publishedAt))) {
        const ageDays = Math.max(0, (Date.parse(cutOffDate) - Date.parse(source.publishedAt)) / 86_400_000);
        if (ageDays <= 365) sourceFreshness = 96;
        else if (ageDays <= 365 * 3) sourceFreshness = 80;
        else if (ageDays <= 365 * 7) sourceFreshness = 62;
        else sourceFreshness = source.documentType === DOCUMENT_TYPES.PRIMARY_LEGISLATION ? 72 : 42; // Core statutes remain valid longer
    }

    const directRelevance = Math.round(
        commodityMatch * 0.45 + pesticideMatch * 0.25 + legalStatus * 0.15 + evidenceQuality * 0.15,
    );

    const compositeScore = Math.round(
        authority * 0.2 +
        directRelevance * 0.22 +
        commodityMatch * 0.18 +
        pesticideMatch * 0.08 +
        legalStatus * 0.12 +
        effectiveDateValidity * 0.07 +
        evidenceQuality * 0.08 +
        sourceFreshness * 0.05,
    );

    let relevanceLabel = "medium";
    if (!comm.isRelevant || comm.commodityMatch === "incidental_mention_only" || comm.commodityMatch === "different_commodity") {
        relevanceLabel = "irrelevant";
    } else if (source.isFrameworkOnly) {
        relevanceLabel = "framework_only";
    } else if (compositeScore >= 78 && legalStatus >= 75) {
        relevanceLabel = "high";
    } else if (compositeScore < 50 || source.legalStatus === "proposed") {
        relevanceLabel = source.legalStatus === "proposed" ? "proposed_context" : "low";
    }

    return {
        authority,
        directRelevance,
        commodityMatch,
        pesticideMatch,
        legalStatus,
        effectiveDateValidity,
        evidenceQuality,
        sourceFreshness,
        compositeScore,
        relevanceLabel,
    };
}

/**
 * Groups proposed/final versions sharing the same regulatory docket (e.g. EPA-HQ-OPP-2026-1784).
 * Preserves every historical/proposed value and flags differing values across publication dates.
 */
function groupAndReconcileDockets(sources = []) {
    const map = new Map();
    for (const src of sources) {
        const entries = [
            ...(Array.isArray(src.frAnalysis?.proposedEntries) ? src.frAnalysis.proposedEntries : []),
            ...(Array.isArray(src.extractedEntries) ? src.extractedEntries.filter((e) => e.docketId) : []),
        ];
        for (const entry of entries) {
            if (!entry.docketId) continue;
            const key = entry.docketId.toUpperCase();
            if (!map.has(key)) {
                map.set(key, {
                    docketId: key,
                    pesticide: entry.pesticide || null,
                    commodity: entry.commodity || null,
                    versions: [],
                    hasFinalRule: false,
                    hasConflictingValues: false,
                    statusSummary: "proposed_only",
                });
            }
            const g = map.get(key);
            if (!g.pesticide && entry.pesticide) g.pesticide = entry.pesticide;
            if (!g.commodity && entry.commodity) g.commodity = entry.commodity;
            g.versions.push({
                sourceId: src.id,
                url: src.url,
                publishedAt: src.publishedAt || entry.publishedAt || null,
                documentType: src.documentType,
                legalStatus: entry.legalStatus || src.legalStatus,
                value: entry.value ?? null,
                unit: entry.unit || null,
                residueDefinition: entry.residueDefinition || null,
            });
            if (src.documentType === DOCUMENT_TYPES.FINAL_REGULATORY_RULE || entry.legalStatus === LEGAL_STATUSES.EFFECTIVE) {
                g.hasFinalRule = true;
            }
        }
    }

    const groups = [];
    for (const g of map.values()) {
        g.versions.sort((a, b) => String(a.publishedAt || "").localeCompare(String(b.publishedAt || "")));
        const distinctValues = new Set(g.versions.map((v) => `${v.value}:${v.unit}`).filter((x) => !x.startsWith("null")));
        g.hasConflictingValues = distinctValues.size > 1;
        g.statusSummary = g.hasFinalRule
            ? "final_rule_found"
            : g.hasConflictingValues
              ? "multiple_proposed_values_no_final_rule"
              : "proposed_only_no_final_rule";
        groups.push(g);
    }
    return groups;
}

/**
 * Extracts verified EU AI Act dates/milestones, Article 99 penalties, and article references
 * strictly from live retrieved primary legal text. Never invents missing dates or provisions.
 */
function extractAiActTimelineFacts(plainText = "") {
    const text = String(plainText || "");
    const milestones = [
        { date: "2025-02-02", pattern: /2\s+february\s+2025|02\s+february\s+2025/i, provision: "Prohibited practices, definitions & AI literacy" },
        { date: "2025-08-02", pattern: /2\s+august\s+2025|02\s+august\s+2025/i, provision: "Governance rules & GPAI model obligations" },
        { date: "2026-07-27", pattern: /27\s+july\s+2026/i, provision: "Digital Omnibus on AI (Regulation (EU) 2026/1744) entry into force / consolidated text" },
        { date: "2026-08-02", pattern: /2\s+august\s+2026|02\s+august\s+2026/i, provision: "General AI Act application & transparency obligations" },
        { date: "2026-12-02", pattern: /0?2\s+december\s+2026/i, provision: "New Article 5 prohibited practices (AI Omnibus)" },
        { date: "2027-08-02", pattern: /0?2\s+august\s+2027/i, provision: "Pre-August 2025 GPAI model transitional compliance deadline (Article 111)" },
        { date: "2027-12-02", pattern: /0?2\s+december\s+2027/i, provision: "High-risk AI systems (Article 6(2) / Annex III)" },
        { date: "2028-08-02", pattern: /0?2\s+august\s+2028/i, provision: "High-risk AI systems in regulated products (Article 6(1) / Annex I)" },
        { date: "2030", pattern: /2030/i, provision: "Specific transitional provisions (e.g., certain large-scale IT / public-authority systems — verify exact clause)" },
    ];
    const extracts = [];
    for (const m of milestones) {
        const idx = text.search(m.pattern);
        if (idx >= 0) {
            extracts.push(`${m.date} — ${m.provision}: ${text.slice(Math.max(0, idx - 35), Math.min(text.length, idx + 190)).replace(/\s+/g, " ").trim()}`);
        }
    }
    const penaltyMatch = text.match(/35[\s\u00a0]*000[\s\u00a0]*000|15[\s\u00a0]*000[\s\u00a0]*000|7[\s\u00a0]*500[\s\u00a0]*000/i);
    if (penaltyMatch) {
        const pIdx = penaltyMatch.index || 0;
        extracts.push(`Article 99 Penalties: ${text.slice(Math.max(0, pIdx - 120), Math.min(text.length, pIdx + 360)).replace(/\s+/g, " ").trim()}`);
    }
    const articlesFound = [...new Set((text.match(/\bArticle\s+(?:2|5|6|9|10|11|12|13|14|15|16|17|18|19|20|21|22|23|24|25|26|27|50|51|52|53|54|55|99|111|112|113)\b/gi) || []).map((a) => a.replace(/\s+/g, " ")))];
    return { extracts: extracts.slice(0, 12), articlesFound };
}

const REQUIRED_AI_ACT_SECTIONS = Object.freeze([
    { key: "executive_summary", label: "Executive summary", pattern: /executive\s+summary|overview/i },
    { key: "regulatory_timeline", label: "Regulatory timeline", pattern: /timeline|application\s+date|deadlines?|schedule/i },
    { key: "risk_classifications", label: "Risk classifications", pattern: /risk\s+classif|prohibited|high[\s-]risk|limited\s+risk|minimal\s+risk/i },
    { key: "role_obligations", label: "Role-wise obligations", pattern: /role|provider|deployer|importer|distributor|downstream/i },
    { key: "high_risk_requirements", label: "High-risk system requirements", pattern: /high[\s-]risk\s+(?:system\s+)?requirement|article\s*9|articles?\s*9[–-]15|risk\s+management/i },
    { key: "gpai_obligations", label: "GPAI obligations", pattern: /gpai|general[\s-]purpose\s+ai|article\s*53|article\s*55/i },
    { key: "exemptions_transitions", label: "Exemptions and transitions", pattern: /exemption|transition|article\s*111|2030/i },
    { key: "penalties_enforcement", label: "Penalties and enforcement", pattern: /penalt|fine|article\s*99|enforcement|ai\s+office/i },
    { key: "indian_saas_case_study", label: "Indian SaaS company case study", pattern: /indian\s+saas|case\s+study|article\s*2|third[\s-]country|outside\s+the\s+eu/i },
    { key: "startup_checklist", label: "Practical startup compliance checklist", pattern: /checklist|roadmap|action\s+plan|practical\s+step|startup/i },
    { key: "source_directory", label: "Primary source directory", pattern: /source|reference|eur[\s-]lex|citation/i },
]);

/**
 * Evaluates deliverable section completeness so retrieval alone NEVER marks a report COMPLETED.
 */
function buildSectionCoverageChecklist(report = {}, researchDomain = "") {
    if (researchDomain !== RESEARCH_DOMAINS.AI_LEGISLATION) return [];
    const sections = Array.isArray(report?.sections) ? report.sections : [];
    const hasExec = Boolean(report?.executiveSummary || report?.summary);
    const hasSources = Array.isArray(report?.sources) && report.sources.length > 0;
    const hasRecs = Array.isArray(report?.recommendations) && report.recommendations.length > 0;
    const fullText = [
        report?.executiveSummary || report?.summary || "",
        ...sections.map((s) => `${s.heading || ""} ${s.content || ""} ${(s.keyPoints || []).join(" ")}`),
        ...(report?.recommendations || []),
    ].join(" ");

    return REQUIRED_AI_ACT_SECTIONS.map((req) => {
        if (req.key === "executive_summary") {
            return { key: req.key, label: req.label, status: hasExec ? "completed" : "unavailable", gap: hasExec ? null : "Missing executive summary." };
        }
        if (req.key === "source_directory") {
            return { key: req.key, label: req.label, status: hasSources ? "completed" : "unavailable", gap: hasSources ? null : "No primary sources retrieved." };
        }
        const matched = sections.find((s) => req.pattern.test(`${s.heading || ""} ${(s.content || "").slice(0, 120)}`));
        const mentionedInBody = req.pattern.test(fullText);
        if (matched && String(matched.content || "").trim().length >= 80) {
            const cited = Array.isArray(matched.citationIds) && matched.citationIds.length > 0;
            return {
                key: req.key,
                label: req.label,
                status: cited ? "completed" : "partial",
                gap: cited ? null : "Section written without inline primary source citationIds.",
            };
        }
        if (mentionedInBody || (req.key === "startup_checklist" && hasRecs)) {
            return { key: req.key, label: req.label, status: "partial", gap: "Mentioned briefly; dedicated section incomplete." };
        }
        return { key: req.key, label: req.label, status: "unavailable", gap: `Required section "${req.label}" missing from generated report.` };
    });
}

/**
 * Validates amended EU AI Act dates (post-Digital Omnibus Regulation (EU) 2026/1744).
 */
function validateEuAiActTimeline(text = "") {
    const corpus = String(text || "");
    const checks = [
        { key: "2025-02-02", label: "2 Feb 2025 (prohibited practices / AI literacy)", re: /2\s+feb(?:ruary)?\s+2025|feb(?:ruary)?\s+2,?\s+2025|2025-02-02/i },
        { key: "2025-08-02", label: "2 Aug 2025 (GPAI / governance)", re: /2\s+aug(?:ust)?\s+2025|aug(?:ust)?\s+2,?\s+2025|2025-08-02/i },
        { key: "2026-08-02", label: "2 Aug 2026 (general application)", re: /2\s+aug(?:ust)?\s+2026|aug(?:ust)?\s+2,?\s+2026|2026-08-02/i },
        { key: "2026-12-02", label: "2 Dec 2026 (new Art. 5 prohibited practices)", re: /0?2\s+dec(?:ember)?\s+2026|dec(?:ember)?\s+2,?\s+2026|2026-12-02/i },
        { key: "2027-08-02", label: "2 Aug 2027 (pre-Aug 2025 GPAI transition)", re: /0?2\s+aug(?:ust)?\s+2027|aug(?:ust)?\s+2,?\s+2027|2027-08-02/i },
        { key: "2027-12-02", label: "2 Dec 2027 (Annex III high-risk)", re: /0?2\s+dec(?:ember)?\s+2027|dec(?:ember)?\s+2,?\s+2027|2027-12-02/i },
        { key: "2028-08-02", label: "2 Aug 2028 (Annex I high-risk)", re: /0?2\s+aug(?:ust)?\s+2028|aug(?:ust)?\s+2,?\s+2028|2028-08-02/i },
        { key: "2030", label: "2030 (specific transitional provisions)", re: /\b2030\b/i },
    ];
    const missingDates = checks.filter((c) => !c.re.test(corpus)).map((c) => c.label);
    const warnings = [];
    if (/2030.{0,60}(?:all|general)\s+high[\s-]risk/i.test(corpus)) {
        warnings.push("2030 is for specific transitional provisions (e.g., certain legacy public-authority/large-scale IT systems), NOT the general high-risk deadline.");
    }
    return {
        valid: missingDates.length === 0 && warnings.length === 0,
        matchedCount: checks.length - missingDates.length,
        totalExpected: checks.length,
        missingDates,
        warnings,
    };
}

/**
 * Validates amended Article 99 administrative fine thresholds & Article 99(6) SME/startup cap.
 */
function validateArticle99Penalties(text = "") {
    const corpus = String(text || "").replace(/,/g, "").replace(/\u00a0/g, " ");
    const has35m = /(?:€|eur\s*)?35\s*(?:m|million|000\s*000)/i.test(corpus) && /\b7\s*%/i.test(corpus);
    const has15m = /(?:€|eur\s*)?15\s*(?:m|million|000\s*000)/i.test(corpus) && /\b3\s*%/i.test(corpus);
    const has75m = /(?:€|eur\s*)?7\.5\s*(?:m|million)|7\s*500\s*000/i.test(corpus) && /\b1\s*%/i.test(corpus);
    const hasSmeCap = /sme|startup|small\s+and\s+medium/i.test(corpus) && /lower\s+of|whichever\s+is\s+lower|article\s*99\s*\(\s*6\s*\)/i.test(corpus);
    const missing = [];
    if (!has35m) missing.push("€35M / 7% (prohibited practices)");
    if (!has15m) missing.push("€15M / 3% (operator obligations)");
    if (!has75m) missing.push("€7.5M / 1% (incorrect/misleading info)");
    if (!hasSmeCap) missing.push("Article 99(6) SME/startup lower-of cap rule");
    return {
        valid: missing.length === 0,
        has35m,
        has15m,
        has75m,
        hasSmeCap,
        missing,
    };
}

/**
 * Computes the 4-stage pipeline completion status strictly separating:
 * retrieval, evidence, synthesis, and rendering.
 */
function computePipelineStatus({
    retrievalStatus = "NOT_STARTED",
    evidenceStatus = "NOT_STARTED",
    synthesisStatus = "NOT_STARTED",
    renderingStatus = "NOT_STARTED",
} = {}) {
    const allComplete =
        retrievalStatus === "SOURCES_RETRIEVED" &&
        evidenceStatus === "EVIDENCE_COMPLETE" &&
        synthesisStatus === "COMPLETED" &&
        (renderingStatus === "FINALIZED" || renderingStatus === "NOT_STARTED");
    const anyFailed =
        retrievalStatus === "RETRIEVAL_FAILED" ||
        synthesisStatus === "FAILED" ||
        renderingStatus === "FAILED";
    const overallStatus = allComplete
        ? "COMPLETED"
        : anyFailed && retrievalStatus === "RETRIEVAL_FAILED"
          ? "FAILED"
          : "PARTIALLY_COMPLETED";

    return {
        retrieval: retrievalStatus,
        evidence: evidenceStatus,
        synthesis: synthesisStatus,
        rendering: renderingStatus,
        overallStatus,
    };
}

/**
 * Dynamic, domain-isolated evidence coverage matrix.
 * NEVER renders pesticide/rice columns for EU AI Act, software architecture, or unrelated topics!
 */
function buildCoverageMatrix(scope = {}, sources = [], retrievalDiagnostics = []) {
    const domain = scope.researchDomain || RESEARCH_DOMAINS.GENERAL_RESEARCH;
    const spec = getDynamicSchemaSpec(domain);
    const relevant = sources.filter((s) => s.relevanceLabel !== "irrelevant");

    if (domain === RESEARCH_DOMAINS.PESTICIDE_MRL) {
        const jurisdictions = Array.isArray(scope.jurisdictions) ? scope.jurisdictions : [];
        const targetCodes = jurisdictions.filter((c) => ["EU", "US", "JP", "UAE", "UK", "IN", "CODEX"].includes(c));
        const rows = targetCodes.map((code) => {
            const countrySources = relevant.filter((s) => s.country === code);
            const primaryOfficial = countrySources.filter((s) => s.authorityLevel === "tier_1" && !s.isOutdated);
            const blocked = retrievalDiagnostics.some(
                (d) => String(d.provider || "").toLowerCase() === `direct:${code.toLowerCase()}` && String(d.status).startsWith("blocked"),
            );
            const hasFramework = countrySources.some((s) =>
                [DOCUMENT_TYPES.PRIMARY_LEGISLATION, DOCUMENT_TYPES.CURRENT_CONSOLIDATED_REGULATION, DOCUMENT_TYPES.OFFICIAL_REGULATORY_DATABASE, DOCUMENT_TYPES.TECHNICAL_STANDARD].includes(s.documentType),
            );
            const hasOperativeRiceMrl = countrySources.some((s) => Array.isArray(s.extractedEntries) && s.extractedEntries.some((e) => e.legalStatus === LEGAL_STATUSES.EFFECTIVE));
            const hasProposedRiceMrl = countrySources.some((s) => Array.isArray(s.frAnalysis?.proposedEntries) && s.frAnalysis.proposedEntries.length > 0);
            const hasEnforcement = countrySources.some((s) =>
                /\b(?:enforcement|inspection|border\s+control|detention|sampling|fda|efsa|import\s+notification|monitoring|nabl|iso\/iec\s*17025)\b/i.test(`${s.title || ""} ${s.snippet || ""} ${(s.relevantExtracts || []).join(" ")}`),
            );
            const gaps = [];
            if (!hasFramework) gaps.push("Primary regulatory framework not retrieved");
            if (code !== "IN" && code !== "CODEX") {
                if (!hasOperativeRiceMrl) gaps.push(hasProposedRiceMrl ? "Only proposed petitions retrieved — operative MRL table not yet verified" : "Individual operative MRL values not retrieved");
                if (!hasEnforcement) gaps.push("Official enforcement procedure source not retrieved");
            }
            if (primaryOfficial.length === 0 && code !== "CODEX" && code !== "IN") {
                gaps.push(blocked ? "Official portal blocked automated access (HTTP 403)" : "No accessible Tier 1 official source");
            }
            return {
                country: code,
                framework: hasFramework ? "verified" : "missing",
                individualRiceMRLs: code === "IN" ? "not_applicable" : hasOperativeRiceMrl ? "verified" : hasProposedRiceMrl ? "proposed_only" : "missing",
                enforcement: hasEnforcement ? "verified" : "missing",
                officialSource: primaryOfficial.length > 0 ? "verified" : blocked ? "blocked" : countrySources.length > 0 ? "secondary_only" : "missing",
                sourceIds: countrySources.map((s) => s.id),
                gaps,
            };
        });
        return {
            schemaName: spec.schemaName,
            researchDomain: domain,
            headers: spec.coverageHeaders,
            rows: rows.map((r) => [
                r.country,
                r.framework.replace(/_/g, " "),
                r.individualRiceMRLs.replace(/_/g, " "),
                r.enforcement.replace(/_/g, " "),
                r.officialSource.replace(/_/g, " "),
                r.gaps.length ? r.gaps.join("; ") : "None",
            ]),
            items: rows,
        };
    }

    if (domain === RESEARCH_DOMAINS.AI_LEGISLATION) {
        const euSources = relevant.filter((s) => s.country === "EU");
        const hasPrimary = euSources.some((s) => s.documentType === DOCUMENT_TYPES.PRIMARY_LEGISLATION || s.documentType === DOCUMENT_TYPES.CURRENT_CONSOLIDATED_REGULATION);
        const hasConsolidated = euSources.some((s) => s.documentType === DOCUMENT_TYPES.CURRENT_CONSOLIDATED_REGULATION || /omnibus|2026-07-27|27\s+july\s+2026/i.test(`${s.title} ${s.snippet} ${(s.relevantExtracts || []).join(" ")}`));
        const hasTimeline = euSources.some((s) => /2025|2026|2027|2028/i.test(`${s.snippet} ${(s.relevantExtracts || []).join(" ")}`) && /article\s+(?:5|6|50|53|55|99|111|113)/i.test(`${s.snippet} ${(s.relevantExtracts || []).join(" ")}`));
        const hasCrossBorder = euSources.some((s) => /third\s+country|article\s+2|outside\s+the\s+union/i.test(`${s.snippet} ${(s.relevantExtracts || []).join(" ")}`));
        const euGaps = [];
        if (!hasPrimary) euGaps.push("EUR-Lex Regulation (EU) 2024/1689 not retrieved");
        if (!hasConsolidated) euGaps.push("Consolidated text / AI Omnibus amendment not verified");
        if (!hasTimeline) euGaps.push("Article-level timeline/obligations extract incomplete");
        if (!hasCrossBorder) euGaps.push("Article 2 extraterritorial third-country scope clause not extracted");

        const items = [{
            country: "EU",
            framework: hasPrimary ? "verified" : "missing",
            amendments: hasConsolidated ? "verified" : "missing",
            obligationsAndTimeline: hasTimeline ? "verified" : "partially_verified",
            crossBorderScope: hasCrossBorder ? "verified" : "missing",
            officialSource: hasPrimary ? "verified" : euSources.length > 0 ? "secondary_only" : "missing",
            sourceIds: euSources.map((s) => s.id),
            gaps: euGaps,
        }];

        if (Array.isArray(scope.jurisdictions) && scope.jurisdictions.includes("IN")) {
            items.push({
                country: "IN (SaaS Implications)",
                framework: hasCrossBorder ? "derived_from_eu_art_2" : "missing",
                amendments: "not_applicable",
                obligationsAndTimeline: hasCrossBorder ? "role_based" : "missing",
                crossBorderScope: hasCrossBorder ? "verified" : "missing",
                officialSource: hasPrimary ? "verified_via_eu_law" : "missing",
                sourceIds: euSources.map((s) => s.id),
                gaps: hasCrossBorder ? [] : ["Article 2 third-country provider applicability clause not yet extracted"],
            });
        }

        return {
            schemaName: spec.schemaName,
            researchDomain: domain,
            headers: spec.coverageHeaders,
            rows: items.map((r) => [
                r.country,
                r.framework.replace(/_/g, " "),
                r.amendments.replace(/_/g, " "),
                r.obligationsAndTimeline.replace(/_/g, " "),
                r.crossBorderScope.replace(/_/g, " "),
                r.officialSource.replace(/_/g, " "),
                r.gaps.length ? r.gaps.join("; ") : "None",
            ]),
            items,
        };
    }

    // Generic dynamic matrix for legal, tax, import, architecture, academic, and general queries
    const groups = Array.isArray(scope.jurisdictions) && scope.jurisdictions.length > 0
        ? scope.jurisdictions
        : [domain.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())];

    const items = groups.map((label) => {
        const matched = scope.jurisdictions?.length ? relevant.filter((s) => s.country === label) : relevant;
        const hasPrimary = matched.some((s) => s.isPrimary);
        const gaps = matched.length === 0 ? [`No relevant sources retrieved for ${label}`] : [];
        return {
            country: label,
            framework: matched.length > 0 ? "verified" : "missing",
            amendments: hasPrimary ? "verified" : matched.length > 0 ? "secondary_only" : "missing",
            enforcement: matched.some((s) => /enforce|compliance|audit|monitor|sla/i.test(`${s.snippet}`)) ? "verified" : "missing",
            officialSource: hasPrimary ? "verified" : matched.length > 0 ? "secondary_only" : "missing",
            sourceIds: matched.map((s) => s.id),
            gaps,
        };
    });

    return {
        schemaName: spec.schemaName,
        researchDomain: domain,
        headers: spec.coverageHeaders,
        rows: items.map((r) => {
            if (spec.schemaName === "regulatory_legal") {
                return [r.country, r.framework.replace(/_/g, " "), r.amendments.replace(/_/g, " "), r.enforcement.replace(/_/g, " "), r.officialSource.replace(/_/g, " "), r.gaps.length ? r.gaps.join("; ") : "None"];
            }
            return [r.country, r.framework.replace(/_/g, " "), r.gaps.length ? r.gaps.join("; ") : "None"];
        }),
        items,
    };
}

/**
 * Validates a structured factual/numerical regulatory claim against its actual retrieved source.
 */
function validateClaimEvidence(claim, sourceById = new Map(), scope = {}) {
    const issues = [];
    const src = sourceById.get(claim?.sourceId);
    if (!src) {
        return { passed: false, verificationStatus: "unverified", issues: [`Source "${claim?.sourceId}" not found in retrieved sources.`] };
    }

    if (src.relevanceLabel === "irrelevant" || src.commodityRelevance?.isRelevant === false) {
        issues.push(`Source "${src.id}" is irrelevant to target commodity (${src.commodityRelevance?.reason || "commodity mismatch"}).`);
        return { passed: false, verificationStatus: "rejected_irrelevant_source", issues };
    }

    const claimedOperative = String(claim.legalStatus || "").toLowerCase() === "effective" || String(claim.verificationStatus || "").toLowerCase() === "verified";
    if (
        claimedOperative &&
        (src.documentType === DOCUMENT_TYPES.PETITION_NOTICE ||
            src.documentType === DOCUMENT_TYPES.PROPOSED_REGULATORY_RULE ||
            src.documentType === DOCUMENT_TYPES.DRAFT_REGULATION ||
            src.legalStatus === LEGAL_STATUSES.PROPOSED)
    ) {
        issues.push(`Source "${src.id}" is a ${src.documentTypeLabel} (${src.legalStatus}); cannot validate an operative/effective tolerance.`);
        return { passed: false, verificationStatus: "proposed_not_operative", issues };
    }

    if (claimedOperative && (src.isOutdated || ["superseded", "repealed", "expired"].includes(src.legalStatus))) {
        issues.push(`Source "${src.id}" is ${src.legalStatus}; cannot be cited as current effective law.`);
        return { passed: false, verificationStatus: "rejected_outdated_source", issues };
    }

    // Cross-check extracted structured entries first, then text extracts
    const entries = [
        ...(Array.isArray(src.extractedEntries) ? src.extractedEntries : []),
        ...(Array.isArray(src.frAnalysis?.proposedEntries) ? src.frAnalysis.proposedEntries : []),
    ];

    if (claim.value !== undefined && claim.value !== null) {
        const valNum = Number(claim.value);
        const unitNorm = String(claim.unit || "").toLowerCase().trim();
        const corpus = `${src.title || ""} ${src.snippet || ""} ${(src.relevantExtracts || []).join(" ")}`.toLowerCase();

        const entryMatch = entries.find((e) => {
            const valOk = e.value != null && Math.abs(Number(e.value) - valNum) < 1e-6;
            const unitOk = !unitNorm || !e.unit || String(e.unit).toLowerCase() === unitNorm;
            const pestOk = !claim.pesticide || !e.pesticide || String(e.pesticide).toLowerCase().includes(String(claim.pesticide).toLowerCase());
            const commOk = !claim.commodity || !e.commodity || String(e.commodity).toLowerCase().includes(String(claim.commodity).toLowerCase().split(",")[0].trim());
            return valOk && unitOk && pestOk && commOk;
        });

        const textHasValue = corpus.includes(String(claim.value).toLowerCase());
        if (!entryMatch && entries.length === 0 && !textHasValue) {
            issues.push(`Claimed value "${claim.value} ${claim.unit || ""}" not verified in source "${src.id}" entries or text.`);
            return { passed: false, verificationStatus: "unsupported_number", issues };
        }
        if (entries.length > 0 && !entryMatch) {
            if (!entries.some((e) => e.value != null && Math.abs(Number(e.value) - valNum) < 1e-6)) {
                issues.push(`Claimed value "${claim.value} ${claim.unit || ""}" not verified in source "${src.id}" entries.`);
                return { passed: false, verificationStatus: "unsupported_number", issues };
            }
            // Value exists, check pesticide / commodity / unit mismatch reasons explicitly
            if (claim.pesticide && !entries.some((e) => String(e.pesticide || "").toLowerCase().includes(String(claim.pesticide).toLowerCase()))) {
                issues.push(`Pesticide "${claim.pesticide}" does not match source "${src.id}".`);
            }
            if (claim.commodity && !entries.some((e) => String(e.commodity || "").toLowerCase().includes(String(claim.commodity).toLowerCase().split(",")[0].trim()))) {
                issues.push(`Commodity "${claim.commodity}" does not match source "${src.id}".`);
            }
            if (unitNorm && !entries.some((e) => !e.unit || String(e.unit).toLowerCase() === unitNorm)) {
                issues.push(`Unit "${claim.unit}" does not match source "${src.id}".`);
            }
            if (issues.length > 0) {
                return { passed: false, verificationStatus: "partially_verified", issues };
            }
        }
    }

    if (!claim.effectiveDate && claim.legalStatus === "effective" && !src.effectiveAt) {
        issues.push("Missing explicit effective date; confirm applicability.");
    }

    const finalStatus = issues.length > 0
        ? "partially_verified"
        : src.legalStatus === LEGAL_STATUSES.PROPOSED
          ? "proposed_not_operative"
          : "verified";

    return {
        passed: finalStatus === "verified",
        verificationStatus: finalStatus,
        issues,
    };
}

/**
 * Generates clean, auditable summary counts for final research reporting (Section 13).
 */
function buildSourceAuditSummary(sources = [], claimsValidation = [], coverageMatrix = []) {
    const matrixItems = Array.isArray(coverageMatrix) ? coverageMatrix : (Array.isArray(coverageMatrix?.items) ? coverageMatrix.items : []);
    return {
        retrievedCount: sources.length,
        openedCount: sources.filter((s) => ["success", "partial_extract"].includes(s.retrievalStatus)).length,
        relevantCount: sources.filter((s) => s.relevanceLabel !== "irrelevant").length,
        irrelevantCount: sources.filter((s) => s.relevanceLabel === "irrelevant").length,
        primaryLegalCount: sources.filter((s) => s.isPrimary && s.authorityLevel === "tier_1").length,
        secondaryCount: sources.filter((s) => !s.isPrimary).length,
        proposedCount: sources.filter((s) => s.legalStatus === LEGAL_STATUSES.PROPOSED).length,
        frameworkOnlyCount: sources.filter((s) => s.isFrameworkOnly).length,
        claimsPassedCount: claimsValidation.filter((c) => c.passed).length,
        claimsTotalCount: claimsValidation.length,
        incompleteCountries: matrixItems.filter((c) => (c.gaps || []).length > 0).map((c) => c.country),
    };
}

module.exports = {
    DOCUMENT_TYPES,
    DOCUMENT_TYPE_LABELS,
    LEGAL_STATUSES,
    inferPublisherAndCountry,
    classifyLegalDocument,
    parseEcfrToleranceTable,
    parseFederalRegisterBody,
    extractAiActTimelineFacts,
    REQUIRED_AI_ACT_SECTIONS,
    buildSectionCoverageChecklist,
    validateEuAiActTimeline,
    validateArticle99Penalties,
    computePipelineStatus,
    evaluateCommodityRelevance,
    scoreSourceDimensions,
    groupAndReconcileDockets,
    buildCoverageMatrix,
    validateClaimEvidence,
    buildSourceAuditSummary,
};
