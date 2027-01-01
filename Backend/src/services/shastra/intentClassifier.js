/**
 * Deterministic, sub-millisecond intent classifier & response planner for ShastraAI.
 * Avoids wasting an extra LLM round-trip on every message while enforcing
 * consistent component selection (simple questions stay simple!).
 */

const FOLLOW_UP_PATTERN =
    /\b(?:the\s+(?:first|second|third|fourth|fifth|last|above|previous)|point\s+\d+|step\s+\d+|phase\s+\d+|that\s+(?:one|option|point|approach)|compare\s+(?:it|that|this)|explain\s+(?:it|that|this|more|further|in\s+detail)|elaborate|go\s+deeper|what\s+about)\b/i;

const RULES = [
    {
        type: "document_analysis",
        intent: "document_analysis",
        test: (text, hasAttachments) =>
            hasAttachments && /\b(?:analy[sz]e|summari[sz]e|review|extract|findings?|document|pdf|paper|attached|report|csv|transcript)\b/i.test(text),
        structured: true,
        needsResearch: false,
    },
    {
        type: "literature_review",
        intent: "literature_review",
        test: (text) => /\b(?:literature\s+review|research\s+papers?|academic\s+papers?|peer[\s-]reviewed|systematic\s+review|scholarly|state\s+of\s+the\s+art)\b/i.test(text),
        structured: true,
        needsResearch: true,
    },
    {
        type: "source_collection",
        intent: "source_discovery",
        test: (text) => /\b(?:find|list|give\s+me|curate|share|collect)\b.{0,35}\b(?:sources?|references?|citations?|official\s+docs?|documentation|studies|articles|papers)\b/i.test(text),
        structured: true,
        needsResearch: true,
    },
    {
        type: "roadmap",
        intent: "learning_roadmap",
        test: (text) =>
            /\b(?:roadmap|learning\s+path|study\s+plan|career\s+path|become\s+a\s+\w+|curriculum|step[\s-]by[\s-]step\s+plan|master\s+.{2,30}\s+in\s+\d+)\b/i.test(text),
        structured: true,
        needsResearch: false,
    },
    {
        type: "research_report",
        intent: "research_question",
        test: (text) =>
            /\b(?:deep\s+research|research\s+report|research\s+(?:on|the|how|why)|investigate|market\s+analysis|current\s+adoption|latest\s+(?:trends?|statistics?|data|benchmark|state)|in\s+202[5-9]|fact[\s-]check|verify\s+(?:if|whether|that)|regulatory|regulation|mrl|maximum\s+residue\s+limit|compliance\s+report|statutory)\b/i.test(text),
        structured: true,
        needsResearch: true,
    },
    {
        type: "comparison",
        intent: "comparative_analysis",
        test: (text) =>
            /\b(?:compare|comparison|difference\s+between|differences\s+between|vs\.?|versus|pros\s+and\s+cons\s+of|which\s+is\s+better)\b/i.test(text),
        structured: true,
        needsResearch: false,
    },
    {
        type: "architecture",
        intent: "technical_architecture",
        test: (text) =>
            /\b(?:architecture|system\s+design|design\s+a\s+scalable|request\s+lifecycle|data\s+flow|how\s+do(?:es)?\s+.{2,35}\s+work\s+under\s+the\s+hood|infrastructure\s+design|blueprint\s+for)\b/i.test(text),
        structured: true,
        needsResearch: false,
    },
    {
        type: "timeline",
        intent: "chronological_planning",
        test: (text) =>
            /\b(?:timeline|chronology|history\s+of|evolution\s+of|release\s+schedule|quarter[\s-]by[\s-]quarter|week[\s-]by[\s-]week\s+schedule)\b/i.test(text),
        structured: true,
        needsResearch: false,
    },
    {
        type: "checklist",
        intent: "actionable_checklist",
        test: (text) => /\b(?:checklist|pre[\s-]launch\s+list|audit\s+list|things\s+to\s+check|to[\s-]do\s+list|production\s+readiness\s+check)\b/i.test(text),
        structured: true,
        needsResearch: false,
    },
    {
        type: "data_table",
        intent: "data_analysis",
        test: (text) => /\b(?:give\s+me\s+a\s+table|in\s+a\s+table|tabular|matrix\s+of|breakdown\s+table)\b/i.test(text),
        structured: true,
        needsResearch: false,
    },
    {
        type: "tutorial",
        intent: "educational_tutorial",
        test: (text) =>
            /\b(?:tutorial|step[\s-]by[\s-]step\s+(?:guide|walkthrough|implementation)|how\s+to\s+(?:build|implement|set\s+up|configure|deploy|create))\b/i.test(text),
        structured: true,
        needsResearch: false,
    },
    {
        type: "code_explanation",
        intent: "coding_explanation",
        test: (text) => /\b(?:explain\s+this\s+code|debug|stack\s+trace|fix\s+this|refactor|time\s+complexity|leetcode|algorithm|code\s+review)\b/i.test(text),
        structured: false, // Stream code answers natively for speed and readability!
        needsResearch: false,
    },
];

function detectRequestedDepth(text, requestedMode) {
    if (requestedMode === "deep") return "deep";
    if (requestedMode === "quick") return "quick";
    if (/\b(?:deep\s+research|comprehensive|thorough|in[\s-]depth|detailed\s+report|literature\s+review)\b/i.test(text)) {
        return "deep";
    }
    return "quick";
}

function classifyResponseIntent({
    message = "",
    hasAttachments = false,
    researchMode = "auto", // "auto" | "quick" | "deep" | "off"
    webResearchEnabled = false,
    hasConversationHistory = false,
    preferredLanguage = "english",
}) {
    const clean = String(message || "").trim();
    const isShortGreeting =
        clean.length < 28 &&
        /^(?:hi|hello|hey|yo|namaste|good\s+(?:morning|afternoon|evening)|thanks|thank\s+you|bye|ok|okay|cool)[\s!.?]*$/i.test(clean);

    if (isShortGreeting) {
        return {
            primaryType: "simple_answer",
            intents: ["general_explanation"],
            structured: false,
            researchMode: "none",
            needsResearch: false,
            isFollowUp: false,
            followUpReference: null,
            language: preferredLanguage,
            responsePlan: {
                objective: clean,
                depth: "concise",
                requiredSections: ["direct_answer"],
                visualizationHint: "none",
            },
        };
    }

    const followUpMatch = hasConversationHistory ? clean.match(FOLLOW_UP_PATTERN) : null;
    const isFollowUp = Boolean(followUpMatch) && clean.split(/\s+/).length <= 18;

    const matchedRules = RULES.filter((r) => r.test(clean, hasAttachments));
    const intents = matchedRules.map((r) => r.intent);

    // Explicit follow-ups asking "explain the second point" or "compare it with X" stay concise & direct unless demanding deep/comparison card
    const explicitCompare = /\b(?:compare|vs\.?|versus|difference\s+between)\b/i.test(clean);
    let primaryRule = matchedRules[0] || null;

    if (isFollowUp && !explicitCompare && researchMode !== "deep" && !/\b(?:roadmap|architecture|timeline|checklist)\b/i.test(clean)) {
        primaryRule = null;
    }

    // Explicit Deep Research mode upgrades general/comparison prompts to research_report
    // (comparison tables live inside research_report.comparisonTables[] instead of flattening into a bare card)
    const effectiveDepth = detectRequestedDepth(clean, researchMode === "off" ? "quick" : researchMode);
    let primaryType = primaryRule ? primaryRule.type : "simple_answer";
    let structured = primaryRule ? primaryRule.structured : false;

    const isExplicitDeepResearch =
        researchMode === "deep" ||
        /\b(?:deep\s+research|research\s+report|comprehensive\s+research|regulatory\s+research)\b/i.test(clean);

    if (isExplicitDeepResearch && (!primaryRule || primaryRule.type === "comparison" || primaryRule.type === "data_table")) {
        primaryType = "research_report";
        structured = true;
        if (!intents.includes("deep_research")) intents.unshift("deep_research");
    }

    // Check architectural prompts explicitly asking to "Research how a scalable AI app..."
    // Keep architecture as primaryType when system design / scalable app architecture is the core ask.
    if (
        /\b(?:architecture|system\s+design|design\s+a\s+scalable|concurrent\s+users)\b/i.test(clean) &&
        !/\b(?:mrl|pesticide|regulation|legislation|statutory|clinical|medical)\b/i.test(clean)
    ) {
        primaryType = "architecture";
        structured = true;
        if (!intents.includes("technical_architecture")) intents.unshift("technical_architecture");
    }

    // Determine whether actual web retrieval should run (even when primaryType is architecture/comparison!)
    const wantsFreshEvidence =
        /\b(?:latest|current|today|recent|202[5-9]|adoption|statistics?|sources?|citations?|cite|research|technical\s+documentation|official\s+docs?|references?|verify|fact[\s-]check|news|release|regulatory|regulation|mrl|legislation|statutory|effective\s+date|law|standard)\b/i.test(clean);

    const needsResearch =
        researchMode !== "off" &&
        (researchMode === "deep" ||
            webResearchEnabled ||
            matchedRules.some((r) => r.needsResearch) ||
            wantsFreshEvidence);

    const finalResearchMode = needsResearch ? (effectiveDepth === "deep" ? "deep" : "quick") : "none";

    // Short simple definition questions ("What is Redis?") stay clean simple_answer prose
    const isSimpleDefinition =
        /^what\s+(?:is|are)\s+[a-z0-9._\-\s]{2,40}\??$/i.test(clean) && !webResearchEnabled && researchMode !== "deep";
    if (isSimpleDefinition) {
        primaryType = "simple_answer";
        structured = false;
    }

    const sectionHints = {
        roadmap: ["overview", "sequential_phases", "topics_per_phase", "milestones", "derived_schedule_table"],
        comparison: ["summary", "comparable_items", "aligned_attributes", "trade_offs", "recommendation"],
        architecture: ["summary", "components", "connections", "flow_steps", "trade_offs"],
        research_report: ["summary", "background_and_scope", "key_findings", "detailed_analysis", "limitations", "sources"],
        literature_review: ["summary", "themes", "key_findings", "conflicting_evidence", "limitations", "sources"],
        document_analysis: ["summary", "document_facts", "external_findings", "assumptions", "limitations"],
        timeline: ["summary", "chronological_events"],
        checklist: ["summary", "grouped_items"],
        tutorial: ["summary", "prerequisites", "ordered_steps", "pitfalls", "knowledge_check"],
        data_table: ["summary", "aligned_table"],
        source_collection: ["summary", "verified_sources"],
        code_explanation: ["direct_explanation", "code_example", "complexity_or_pitfalls"],
        simple_answer: ["direct_answer", "key_concepts"],
    };

    // Detect Hinglish cue vs clear English prompt (don't leak Hinglish onto formal English prompts)
    const hinglishCue = /\b(?:kya|hai|hain|kaise|batao|samjhao|karna|chahiye|mein|aur|nahi|banaye|banao|hota|hoti|ke\s+liye|apna|mera|mujhe|bhi|ya|toh|se)\b/i.test(clean);
    const explicitHindi = /\b(?:in\s+hindi|hindi\s+mein)\b/i.test(clean);
    const explicitHinglish = /\b(?:in\s+hinglish|hinglish\s+mein)\b/i.test(clean);
    const explicitEnglish = /\b(?:formal\s+english|in\s+english|english\s+only)\b/i.test(clean);
    const looksPureEnglish = !hinglishCue && /^[a-z0-9\s.,?!'"():;\/\-_+&]+$/i.test(clean) && clean.split(/\s+/).length >= 4;

    const detectedLanguage = explicitEnglish
        ? "english"
        : explicitHindi
          ? "hindi"
          : explicitHinglish || hinglishCue
            ? "hinglish"
            : looksPureEnglish
              ? "english"
              : (preferredLanguage || "english");

    return {
        primaryType,
        intents: intents.length ? intents : [isFollowUp ? "follow_up" : "general_explanation"],
        structured,
        researchMode: finalResearchMode,
        needsResearch,
        isFollowUp,
        followUpReference: followUpMatch ? followUpMatch[0] : null,
        language: detectedLanguage,
        responsePlan: {
            objective: clean.slice(0, 240),
            depth: finalResearchMode === "deep" ? "deep" : structured ? "structured" : "concise",
            requiredSections: sectionHints[primaryType] || ["direct_answer"],
            visualizationHint:
                primaryType === "architecture"
                    ? "connected_flow"
                    : primaryType === "roadmap"
                      ? "sequential_phases"
                      : primaryType === "comparison" || primaryType === "data_table"
                        ? "aligned_table"
                        : "none",
        },
    };
}

module.exports = {
    classifyResponseIntent,
};
