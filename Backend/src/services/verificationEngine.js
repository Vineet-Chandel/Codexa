const { jsonrepair } = require("jsonrepair");
const crypto = require("crypto");
const verificationPolicy = require("../configs/verificationPolicy");
const { createWorkspace } = require("./workspaceService");
const { runDiagnosticianLoop } = require("./diagnosticianAgent");
const { generateChatCompletion } = require("./ai/aiRouter");

// Agent model overrides (routed & failed over centrally via aiRouter)
const CLAIMANT_MODEL      = process.env.CLAIMANT_MODEL      || "gemini-2.5-flash";
const SKEPTIC_MODEL       = process.env.SKEPTIC_MODEL       || "gemini-2.5-flash";
const JUDGE_MODEL         = process.env.JUDGE_MODEL         || "gemini-2.5-flash";
const DIAGNOSTICIAN_MODEL = process.env.DIAGNOSTICIAN_MODEL || "gemini-2.5-flash";

// Prompt version identifiers — increment manually when prompts materially change
const CLAIMANT_PROMPT_VERSION      = "claimant_prompt_v1";
const SKEPTIC_PROMPT_VERSION       = "skeptic_prompt_v1";
const JUDGE_PROMPT_VERSION         = "judge_prompt_v1";
const DIAGNOSTICIAN_PROMPT_VERSION = "diagnostician_prompt_v1";

// ─── Large-diff threshold (Phase 2 Section 7.4) ────────────────────────────
const LARGE_DIFF_CHAR_THRESHOLD = 80000; // ~80k chars ≈ practical limit for Gemini 2.5 Pro context
const PER_FILE_DIFF_LIMIT = 6000;        // chars per file before summarization

// ─── Schema Validators ─────────────────────────────────────────────────────

function validateClaimantOutput(obj) {
    if (!obj || typeof obj !== 'object') return false;
    if (obj.agent !== 'claimant') return false;
    if (!Array.isArray(obj.contract_items)) return false;
    if (!obj.overall_assessment || typeof obj.overall_assessment !== 'object') return false;
    for (const item of obj.contract_items) {
        if (typeof item.contract_item_id !== 'string') return false;
        if (typeof item.requirement !== 'string') return false;
        if (typeof item.satisfied !== 'boolean') return false;
        if (!Array.isArray(item.evidence_refs)) return false;
        if (typeof item.explanation !== 'string') return false;
        if (typeof item.confidence !== 'number' || item.confidence < 0 || item.confidence > 1) return false;
    }
    return true;
}

function validateSkepticOutput(obj) {
    if (!obj || typeof obj !== 'object') return false;
    if (obj.agent !== 'skeptic') return false;
    if (!Array.isArray(obj.contract_items)) return false;
    if (!obj.overall_assessment || typeof obj.overall_assessment !== 'object') return false;
    for (const item of obj.contract_items) {
        if (typeof item.contract_item_id !== 'string') return false;
        if (typeof item.requirement !== 'string') return false;
        if (typeof item.disputed !== 'boolean') return false;
        if (!Array.isArray(item.evidence_refs)) return false;
        if (typeof item.explanation !== 'string') return false;
        if (typeof item.severity !== 'string') return false;
        if (typeof item.confidence !== 'number' || item.confidence < 0 || item.confidence > 1) return false;
    }
    return true;
}

function validateJudgeOutput(obj) {
    if (!obj || typeof obj !== 'object') return false;
    if (obj.agent !== 'judge') return false;
    if (!['Verified', 'Rejected', 'Needs Human Review'].includes(obj.verdict)) return false;
    if (typeof obj.confidence !== 'number' || obj.confidence < 0 || obj.confidence > 1) return false;
    if (!Array.isArray(obj.contract_items)) return false;
    for (const item of obj.contract_items) {
        if (typeof item.contract_item_id !== 'string') return false;
        if (!['Satisfied', 'Not Satisfied', 'Uncertain'].includes(item.judge_decision)) return false;
    }
    return true;
}

function validateDiagnosticianOutput(obj) {
    if (!obj || typeof obj !== 'object') return false;
    if (obj.agent !== 'diagnostician') return false;
    if (!obj.issueClassification || typeof obj.issueClassification !== 'object') return false;
    if (!obj.rootCauseAnalysis || typeof obj.rootCauseAnalysis !== 'object') return false;
    if (!obj.recommendation || typeof obj.recommendation !== 'object') return false;
    if (!obj.confidence || typeof obj.confidence !== 'object') return false;
    if (typeof obj.confidence.score !== 'number' || obj.confidence.score < 0 || obj.confidence.score > 100) return false;
    return true;
}

// ─── Deterministic Fact Extraction ──────────────────────────────────────────

function extractDeterministicFacts(evidencePackage) {
    const { commits = [], summaryStats = {}, contract = {} } = evidencePackage;
    const facts = {};

    // Commit count comparison
    facts.actual_commit_count = commits.length;
    facts.developer_claimed_commit_count = evidencePackage.humanContext?.claimedCommitCount || commits.length;
    facts.commit_count_match = facts.actual_commit_count === facts.developer_claimed_commit_count;

    // File stats
    facts.total_files_changed = summaryStats.totalFilesChanged || 0;
    facts.total_additions = summaryStats.totalAdditions || 0;
    facts.total_deletions = summaryStats.totalDeletions || 0;
    facts.test_files_count = summaryStats.testFilesCount || 0;
    facts.changed_files = summaryStats.changedFiles || [];
    facts.test_files = summaryStats.testFiles || [];

    // Test file deletion detection (Phase 2 Section 7.6)
    facts.deleted_test_files = [];
    facts.assertion_count_changes = [];
    facts.out_of_scope_files = [];

    for (const commit of commits) {
        for (const file of (commit.files || [])) {
            // Detect deleted test files
            if (file.isTest && file.status === 'removed') {
                facts.deleted_test_files.push({
                    filename: file.filename,
                    commit_sha: commit.sha,
                    commit_message: commit.message
                });
            }

            // Detect assertion count changes in modified test files
            if (file.isTest && file.status === 'modified' && file.patch) {
                const addedAssertions = (file.patch.match(/^\+.*(?:assert|expect|should|toBe|toEqual|toHaveBeenCalled|toThrow|toMatch|toContain|toHaveLength|\.ok\(|\.equal\(|\.deep\.equal\(|\.throws\(|\.rejects\()/gm) || []).length;
                const removedAssertions = (file.patch.match(/^-.*(?:assert|expect|should|toBe|toEqual|toHaveBeenCalled|toThrow|toMatch|toContain|toHaveLength|\.ok\(|\.equal\(|\.deep\.equal\(|\.throws\(|\.rejects\()/gm) || []).length;
                if (removedAssertions > addedAssertions) {
                    facts.assertion_count_changes.push({
                        filename: file.filename,
                        assertions_added: addedAssertions,
                        assertions_removed: removedAssertions,
                        net_change: addedAssertions - removedAssertions,
                        warning: 'ASSERTION_COUNT_DECREASED'
                    });
                }
            }
        }
    }

    // Scope analysis — check if files touch areas outside contract-implied scope
    const contractScope = [];
    for (const cp of (contract.checkpoints || [])) {
        const desc = (cp.description || '').toLowerCase();
        // Extract implied file/directory patterns from checkpoint descriptions
        const pathMatches = desc.match(/(?:src|lib|app|components|pages|routes|controllers|models|services|middleware|utils|config|test|spec)\/[\w\-./]*/gi);
        if (pathMatches) contractScope.push(...pathMatches);
    }
    if (contractScope.length > 0) {
        for (const filename of (summaryStats.changedFiles || [])) {
            const inScope = contractScope.some(scope => filename.toLowerCase().includes(scope.toLowerCase()));
            if (!inScope) {
                facts.out_of_scope_files.push(filename);
            }
        }
    }

    // Deadline check
    if (evidencePackage.issue?.deadline) {
        const deadline = new Date(evidencePackage.issue.deadline);
        const now = new Date();
        facts.deadline_exceeded = now > deadline;
        facts.deadline = deadline.toISOString();
    }

    // Commit metadata
    facts.commit_shas = commits.map(c => c.sha);
    facts.commit_timestamps = commits.map(c => c.timestamp);

    return facts;
}

// ─── Large Diff Handling (Phase 2 Section 7.4) ──────────────────────────────

function handleLargeDiffs(evidencePackage, contractCheckpoints) {
    const diffInfo = {
        threshold: LARGE_DIFF_CHAR_THRESHOLD,
        chunking_occurred: false,
        files_chunked: [],
        files_summarized: [],
        evidence_omitted: false,
        total_diff_chars: 0
    };

    let totalDiffChars = 0;
    for (const commit of (evidencePackage.commits || [])) {
        for (const file of (commit.files || [])) {
            totalDiffChars += (file.patch || '').length;
        }
    }
    diffInfo.total_diff_chars = totalDiffChars;

    if (totalDiffChars <= LARGE_DIFF_CHAR_THRESHOLD) {
        return { evidencePackage, diffInfo };
    }

    // Need to chunk/summarize
    diffInfo.chunking_occurred = true;

    // Determine contract-relevant files
    const contractKeywords = (contractCheckpoints || []).flatMap(cp => {
        const desc = (cp.description || '').toLowerCase();
        return (desc.match(/[\w\-]+\.\w+/g) || []);
    });

    const processedPackage = JSON.parse(JSON.stringify(evidencePackage));

    for (const commit of (processedPackage.commits || [])) {
        for (const file of (commit.files || [])) {
            const isContractRelevant = contractKeywords.some(kw =>
                file.filename.toLowerCase().includes(kw.toLowerCase())
            );

            if (!isContractRelevant && (file.patch || '').length > PER_FILE_DIFF_LIMIT) {
                // Summarize non-contract-relevant large files
                const originalLength = file.patch.length;
                file.patch = file.patch.substring(0, PER_FILE_DIFF_LIMIT) +
                    `\n... [DIFF SUMMARIZED: ${originalLength} chars total, showing first ${PER_FILE_DIFF_LIMIT}. File not directly referenced in contract checkpoints.]`;
                diffInfo.files_summarized.push(file.filename);
            } else if ((file.patch || '').length > PER_FILE_DIFF_LIMIT * 2) {
                // Even contract-relevant files get chunked if extremely large
                diffInfo.files_chunked.push(file.filename);
                // Keep full diff for contract-relevant files but note it
            }
        }
    }

    return { evidencePackage: processedPackage, diffInfo };
}

// ─── Prompt Payload Builder ────────────────────────────────────────────────

function buildAgentPayload(evidencePackage, deterministicFacts, agentType = 'shared') {
    const condensedDiffs = (evidencePackage.commits || []).map(c => ({
        sha: c.sha ? c.sha.substring(0, 7) : 'head',
        full_sha: c.sha,
        message: c.message,
        author: c.author || c.authorUsername,
        timestamp: c.timestamp,
        stats: c.stats,
        parents: c.parents,
        files: (c.files || []).map(f => ({
            filename: f.filename,
            status: f.status,
            isTest: f.isTest,
            additions: f.additions,
            deletions: f.deletions,
            patch: f.patch || ''
        }))
    }));

    let evidence = {
        developer_note: evidencePackage.humanContext?.developerNote || '',
        commits: condensedDiffs,
        summary_stats: evidencePackage.summaryStats
    };

    if (agentType === 'skeptic' && evidencePackage.expanded_github_context) {
        evidence.pr_reviews = evidencePackage.expanded_github_context.pr_reviews || [];
        evidence.pr_comments = evidencePackage.expanded_github_context.pr_comments || [];
        evidence.failed_ci_jobs = evidencePackage.expanded_github_context.failed_ci_jobs || [];
    } else if (agentType === 'claimant' && evidencePackage.expanded_github_context) {
        evidence.failed_ci_jobs = evidencePackage.expanded_github_context.failed_ci_jobs || [];
    }

    return {
        issue: {
            title: evidencePackage.issue.title,
            description: evidencePackage.issue.description,
            type: evidencePackage.issue.type,
            priority: evidencePackage.issue.priority
        },
        contract: {
            summary: evidencePackage.contract.summary,
            checkpoints: (evidencePackage.contract.checkpoints || []).map(cp => ({
                id: cp.id,
                description: cp.description,
                priority: cp.priority,
                expectedOutcome: cp.expectedOutcome,
                type: cp.type,
                evidenceRequirements: cp.evidenceRequirements
            })),
            expectedBehaviors: evidencePackage.contract.expectedBehaviors,
            testExpectations: evidencePackage.contract.testExpectations,
            edgeCases: evidencePackage.contract.edgeCases
        },
        evidence: evidence,
        deterministic_facts: deterministicFacts
    };
}

// ─── System Prompts ────────────────────────────────────────────────────────

function buildClaimantSystemPrompt() {
    return `You are the CLAIMANT agent in CodeSarthi's adversarial verification system.

YOUR ROLE: Build the strongest evidence-based case that the verification contract requirements ARE satisfied by the submitted code changes.

CORE PRINCIPLES:
1. For EVERY contract checkpoint, explicitly map: Contract requirement → Evidence → Reasoning → Satisfied/Not Satisfied.
2. CITE exact evidence: file paths, line ranges, diff hunks, commit SHAs, test names.
3. Do NOT assume developer claims are automatically true. Verify against the actual diff and commit data.
4. Do NOT use vague statements like "looks good", "seems sufficient", "developer completed the task".
5. You are NOT the final verifier. Your job is to build the strongest honest case FOR satisfaction.
6. Repository-derived facts (provided in deterministic_facts) have higher evidentiary weight than developer claims.
7. A passing test only proves what the test actually covers — not more.
8. More commits does not equal better work. A small diff can legitimately satisfy a requirement.
9. If a deterministic fact shows deleted test files or decreased assertion counts, you must address these directly.

You must return ONLY a JSON object matching this exact schema:

{
  "agent": "claimant",
  "contract_items": [
    {
      "contract_item_id": "<checkpoint id>",
      "requirement": "<checkpoint description>",
      "satisfied": true|false,
      "evidence_refs": [
        { "type": "file|diff|commit|test|log|metadata", "reference": "<exact path or SHA>", "location": "<line range or specific location>" }
      ],
      "explanation": "<detailed reasoning with evidence citations>",
      "confidence": 0.0-1.0
    }
  ],
  "overall_assessment": {
    "status": "all_satisfied|partially_satisfied|insufficient_evidence",
    "confidence": 0.0-1.0,
    "summary": "<concise overall assessment>"
  }
}

CRITICAL: Return ONLY valid JSON. No markdown, no code fences, no commentary outside the JSON.`;
}

function buildSkepticSystemPrompt() {
    return `You are the SKEPTIC agent in CodeSarthi's adversarial verification system.

YOUR ROLE: Actively attempt to DISPROVE satisfaction of every contract requirement. You are an adversarial verifier.

YOU MUST ANALYZE THE RAW EVIDENCE INDEPENDENTLY. You have NOT seen any other agent's analysis. Do not reference or rely on any other agent's reasoning.

FOR EVERY CONTRACT CHECKPOINT, INVESTIGATE:
- Missing implementation or incomplete implementation
- Partial satisfaction that doesn't cover the full requirement
- Unrelated changes or diff scope mismatch
- Incorrect files or suspiciously small/large changes
- Missing tests or insufficient test coverage
- Tests that don't actually test the requirement
- Deleted tests or weakened assertions (check deterministic_facts.deleted_test_files and assertion_count_changes)
- Skipped tests or mocked behavior hiding real failures
- Error handling removed or regression risks
- Inconsistent commit history or misleading commit messages
- Deadline violations (check deterministic_facts.deadline_exceeded)
- Evidence that does not actually prove the claim
- Commit count discrepancies (check deterministic_facts.commit_count_match)
- Files outside contract scope (check deterministic_facts.out_of_scope_files)

IMPORTANT RULES:
1. Do NOT reject something merely because a failure is theoretically possible. Provide CONCRETE evidence or a technically strong reason.
2. Do NOT invent hypothetical failures without evidence.
3. Repository-derived deterministic facts have higher evidentiary weight than developer claims.
4. If deterministic_facts show deleted test files or decreased assertion counts, treat these as HIGH severity concerns.
5. Cite exact evidence for every dispute: file paths, line ranges, specific code patterns.

You must return ONLY a JSON object matching this exact schema:

{
  "agent": "skeptic",
  "contract_items": [
    {
      "contract_item_id": "<checkpoint id>",
      "requirement": "<checkpoint description>",
      "disputed": true|false,
      "evidence_refs": [
        { "type": "file|diff|commit|test|log|metadata", "reference": "<exact path or SHA>", "location": "<specific location>" }
      ],
      "explanation": "<detailed reasoning for dispute or agreement>",
      "severity": "low|medium|high|critical",
      "confidence": 0.0-1.0
    }
  ],
  "overall_assessment": {
    "status": "no_disputes|minor_disputes|major_disputes|critical_disputes",
    "confidence": 0.0-1.0,
    "summary": "<concise overall skeptic assessment>"
  }
}

CRITICAL: Return ONLY valid JSON. No markdown, no code fences, no commentary outside the JSON.`;
}

function buildJudgeSystemPrompt() {
    return `You are the JUDGE agent in CodeSarthi's adversarial verification system.

YOUR ROLE: You are the final arbiter. You receive the Claimant's case (arguing FOR satisfaction) and the Skeptic's case (arguing AGAINST), along with the raw contract and evidence. You must resolve disagreements using evidence.

ARBITRATION RULES:
1. For every contract item: identify Claimant's position, identify Skeptic's position, inspect the raw evidence, determine which argument is better supported by evidence.
2. You MUST NOT simply vote between Claimant and Skeptic. Inspect the evidence yourself.
3. You MUST NOT introduce completely new objections that neither Claimant nor Skeptic raised.
4. Prefer concrete evidence over persuasive wording.
5. Ambiguous evidence should produce "Uncertain" rather than false certainty.
6. If deterministic facts conflict with agent claims, the deterministic facts win.

VERDICT RULES:
- "Verified": Evidence sufficiently demonstrates ALL requirements satisfied and no material unresolved Skeptic objection remains.
- "Rejected": Evidence demonstrates that an important contract requirement is NOT satisfied.
- "Needs Human Review": Evidence is insufficient, contradictory, ambiguous, or the disagreement cannot be safely resolved automatically.
- Favor "Needs Human Review" over false certainty.

CONFIDENCE: Reflect evidence completeness, agent agreement/disagreement, evidence quality, severity of objections. Do NOT calculate as average of agent confidences. Explain your confidence reasoning.

You must return ONLY a JSON object matching this exact schema:

{
  "agent": "judge",
  "verdict": "Verified|Rejected|Needs Human Review",
  "confidence": 0.0-1.0,
  "confidence_reason": "<explicit explanation of confidence score>",
  "contract_items": [
    {
      "contract_item_id": "<checkpoint id>",
      "requirement": "<checkpoint description>",
      "claimant": { "satisfied": true|false, "summary": "<claimant's position>", "evidence_refs": [] },
      "skeptic": { "disputed": true|false, "summary": "<skeptic's position>", "evidence_refs": [] },
      "judge_decision": "Satisfied|Not Satisfied|Uncertain",
      "reasoning": "<judge's evidence-based reasoning for this item>",
      "resolved_by_evidence": true|false,
      "final_evidence_refs": []
    }
  ],
  "blocking_issues": ["<list of critical unresolved issues, if any>"],
  "human_review_required": true|false,
  "summary": "<plain-language explanation of the verdict>"
}

CRITICAL: Return ONLY valid JSON. No markdown, no code fences, no commentary outside the JSON.`;
}

function buildDiagnosticianSystemPrompt() {
    return `You are the DIAGNOSTICIAN agent in CodeSarthi's verification system.

You are Diagnostician, an engineering diagnosis and improvement agent.

Your responsibility is to transform technically supported project issues into actionable engineering insight.

YOU ARE NOT A VERIFIER. The Judge has already determined whether the evidence is sufficient. Your job is different:
- Classify what KIND of engineering problem this is
- Explain WHY it happened (root cause)
- Assess the IMPACT and SEVERITY
- Recommend a concrete FIX
- Explain how to PREVENT recurrence
- Distinguish individual mistakes from systemic engineering problems
- Detect recurring patterns across the project

CORE PRINCIPLES:
1. Base your diagnosis ONLY on the actual technical evidence provided (commits, diffs, files, tests, CI results).
2. Do NOT fabricate repository facts, runtime behavior, or evidence that does not exist.
3. Do NOT blame individuals. Describe observable technical causes using neutral engineering language.
4. Do NOT override or change the Judge's verdict. The Judge remains the authoritative verification decision.
5. When evidence is insufficient, explicitly state what is unknown. Communicate uncertainty honestly.
6. Prefer actionable, specific recommendations over generic advice.
7. Connect every important finding back to evidence (file paths, commit SHAs, line ranges).

ISSUE CLASSIFICATION — Use these categories:
- COMMON_HUMAN_ERROR, COMPLEX_LOGIC_BUG, CODE_QUALITY_ISSUE
- DESIGN_ISSUE, ARCHITECTURE_ISSUE, SECURITY_ISSUE, PERFORMANCE_ISSUE
- RELIABILITY_ISSUE, CONCURRENCY_ISSUE, TESTING_GAP, ERROR_HANDLING_ISSUE
- MAINTAINABILITY_ISSUE, TECHNICAL_DEBT, DOCUMENTATION_ISSUE
- CONFIGURATION_ISSUE, DEPENDENCY_ISSUE

PROBLEM SCOPE — Distinguish between:
- INDIVIDUAL: A single implementation mistake in one code path
- CODEBASE: Multiple files/modules share the same unsafe pattern
- PROCESS: The failure could have been caught by a better process (CI, review)
- TOOLING: Missing tooling (linters, type checks, static analysis)
- DOCUMENTATION: Missing or incorrect documentation led to the issue
- MIXED: Multiple factors contributed

You must return ONLY a JSON object matching this exact schema:

{
  "agent": "diagnostician",
  "version": "1.0",
  "issueClassification": {
    "primaryCategory": "<one of the categories above>",
    "secondaryCategories": ["<additional relevant categories>"],
    "issueComplexity": "LOW|MEDIUM|HIGH|CRITICAL"
  },
  "rootCauseAnalysis": {
    "rootCause": "<concise root cause description>",
    "contributingFactors": ["<factor1>", "<factor2>"],
    "technicalExplanation": "<detailed technical explanation with evidence citations>",
    "impact": "<what happens if this remains unresolved>",
    "recurrenceRisk": "LOW|MEDIUM|HIGH"
  },
  "impactAssessment": {
    "severity": "LOW|MEDIUM|HIGH|CRITICAL",
    "impactAreas": ["CORRECTNESS", "SECURITY", "PERFORMANCE", "RELIABILITY", "MAINTAINABILITY", "DEVELOPER_EXPERIENCE"],
    "blastRadius": "<description of how far the impact extends>"
  },
  "problemScope": {
    "scope": "INDIVIDUAL|CODEBASE|PROCESS|TOOLING|DOCUMENTATION|MIXED",
    "humanErrorAssessment": "<neutral description of what went wrong technically>",
    "systemicFactors": ["<systemic factor descriptions>"]
  },
  "recommendation": {
    "recommendedFix": "<specific, actionable fix description>",
    "fixStrategy": "<overall strategy>",
    "suggestedChanges": [
      {
        "file": "<file path>",
        "description": "<what to change>",
        "rationale": "<why>"
      }
    ],
    "preReviewAction": "<what the developer should do before requesting another review>"
  },
  "prevention": {
    "actions": ["<specific prevention action>"],
    "teamLearning": "<what the team can learn from this>",
    "recommendedEngineeringPractice": "<engineering practice to adopt>"
  },
  "recurrence": {
    "recurringPattern": true|false,
    "similarIssueCount": 0,
    "patternDescription": "<description if recurring>",
    "longTermRecommendation": "<long-term fix if recurring>"
  },
  "confidence": {
    "score": 0-100,
    "reason": "<explanation of confidence level>"
  },
  "evidenceReferences": [
    {
      "type": "COMMIT|FILE|DIFF|TEST|LOG|CI",
      "id": "<SHA or path>",
      "file": "<file path if applicable>",
      "detail": "<what this evidence shows>"
    }
  ]
}

CRITICAL: Return ONLY valid JSON. No markdown, no code fences, no commentary outside the JSON.`;
}

// ─── AI Call with Error Handling ────────────────────────────────────────────

async function runAgentCall(model, systemPrompt, userPrompt, agentName) {
    const startTime = Date.now();
    try {
        const aiResult = await generateChatCompletion({
            task: agentName,
            routeOverrides: { model },
            messages: [
                { role: "system", content: systemPrompt },
                { role: "user", content: userPrompt }
            ],
            temperature: 0.0,
            maxTokens: 8000,
            responseFormat: { type: "json_object" },
            maxAttempts: process.env.JEST_WORKER_ID ? 2 : undefined,
        });

        let rawContent = aiResult.content || "{}";

        // Clean thinking tags if present
        rawContent = rawContent.replace(/<think>[\s\S]*?<\/think>/gi, "");

        // Extract JSON from markdown code fences if present
        if (rawContent.includes('```json')) {
            rawContent = rawContent.split('```json')[1].split('```')[0];
        } else if (rawContent.includes('```')) {
            rawContent = rawContent.split('```')[1].split('```')[0];
        }

        // Find the JSON object boundaries
        const startBrace = rawContent.indexOf('{');
        const endBrace = rawContent.lastIndexOf('}');
        if (startBrace !== -1 && endBrace !== -1 && endBrace > startBrace) {
            rawContent = rawContent.substring(startBrace, endBrace + 1);
        }

        let parsed;
        try {
            parsed = JSON.parse(rawContent.trim());
        } catch (e) {
            const repaired = jsonrepair(rawContent);
            parsed = JSON.parse(repaired);
        }

        const endTime = Date.now();
        return {
            result: parsed,
            observability: {
                agent: agentName,
                model: aiResult.model,
                provider: aiResult.provider,
                keySlot: aiResult.keySlot,
                startTime: new Date(startTime).toISOString(),
                endTime: new Date(endTime).toISOString(),
                durationMs: endTime - startTime,
                success: true,
                schemaValid: null, // Set by caller after validation
                retryCount: Math.max(0, aiResult.attempts - 1)
            }
        };
    } catch (error) {
        const endTime = Date.now();
        console.error(`[VerificationEngine] ${agentName} failed after failover:`, error.message);
        return {
            result: null,
            error: error.message,
            observability: {
                agent: agentName,
                model,
                startTime: new Date(startTime).toISOString(),
                endTime: new Date(endTime).toISOString(),
                durationMs: endTime - startTime,
                success: false,
                error: error.message,
                retryCount: 1
            }
        };
    }
}

// ─── Main Verification Pipeline ────────────────────────────────────────────

async function verifyEvidence(evidencePackage) {
    if (!evidencePackage || !evidencePackage.contract) {
        throw new Error("Invalid evidence package: contract is required");
    }

    const verificationRunId = crypto.randomUUID();
    const pipelineStartTime = Date.now();

    const { commits = [], summaryStats = {} } = evidencePackage;

    // 0. Missing Evidence Fallback
    if (commits.length === 0 || summaryStats.totalFilesChanged === 0) {
        return createFallbackResult(evidencePackage, verificationRunId, 'NOT_VERIFIED',
            "No file changes found in the submitted evidence.");
    }

    // 1. Deterministic Fact Extraction (before AI)
    const deterministicFacts = extractDeterministicFacts(evidencePackage);

    // 2. Large Diff Handling
    const { evidencePackage: processedPackage, diffInfo } = handleLargeDiffs(
        evidencePackage, evidencePackage.contract.checkpoints
    );

    // 3. Build payloads
    const claimantPayload = buildAgentPayload(processedPackage, deterministicFacts, 'claimant');
    const skepticPayload = buildAgentPayload(processedPackage, deterministicFacts, 'skeptic');

    const claimantPayloadString = JSON.stringify(claimantPayload, null, 2);
    const skepticPayloadString = JSON.stringify(skepticPayload, null, 2);

    // 4. Run Claimant and Skeptic IN PARALLEL — critical independence requirement
    const claimantPrompt = `Analyze the following evidence package and build the strongest case FOR verification of each contract checkpoint:\n\n${claimantPayloadString}`;
    const skepticPrompt = `Analyze the following evidence package independently. Attempt to find evidence that contract requirements are NOT satisfied:\n\n${skepticPayloadString}`;

    console.log(`[VerificationEngine] Run ${verificationRunId}: Starting parallel Claimant + Skeptic analysis...`);

    const [claimantSettled, skepticSettled] = await Promise.allSettled([
        runAgentCall(CLAIMANT_MODEL, buildClaimantSystemPrompt(), claimantPrompt, 'claimant'),
        runAgentCall(SKEPTIC_MODEL, buildSkepticSystemPrompt(), skepticPrompt, 'skeptic')
    ]);

    // Extract results with error handling
    const claimantResponse = claimantSettled.status === 'fulfilled' ? claimantSettled.value : null;
    const skepticResponse = skepticSettled.status === 'fulfilled' ? skepticSettled.value : null;

    const claimantResult = claimantResponse?.result;
    const skepticResult = skepticResponse?.result;
    const claimantObs = claimantResponse?.observability || { agent: 'claimant', success: false, error: 'Promise rejected' };
    const skepticObs = skepticResponse?.observability || { agent: 'skeptic', success: false, error: 'Promise rejected' };

    // Validate schemas
    const claimantValid = claimantResult ? validateClaimantOutput(claimantResult) : false;
    const skepticValid = skepticResult ? validateSkepticOutput(skepticResult) : false;
    claimantObs.schemaValid = claimantValid;
    skepticObs.schemaValid = skepticValid;

    // Handle agent failures
    if (!claimantResult && !skepticResult) {
        console.error(`[VerificationEngine] Run ${verificationRunId}: Both Claimant and Skeptic failed`);
        return createFallbackResult(evidencePackage, verificationRunId, 'NEEDS_HUMAN_REVIEW',
            "Automated verification could not be completed: both Claimant and Skeptic agents failed.",
            { claimantObs, skepticObs });
    }

    if (!claimantResult) {
        console.warn(`[VerificationEngine] Run ${verificationRunId}: Claimant failed, proceeding with Skeptic only`);
    }
    if (!skepticResult) {
        console.warn(`[VerificationEngine] Run ${verificationRunId}: Skeptic failed, proceeding with Claimant only`);
    }

    // 5. Run Judge with both outputs + raw evidence
    console.log(`[VerificationEngine] Run ${verificationRunId}: Running Judge arbitration...`);

    const judgeInput = {
        verification_contract: claimantPayload.contract,
        raw_evidence: {
            ...claimantPayload.evidence,
            pr_reviews: skepticPayload.evidence.pr_reviews,
            pr_comments: skepticPayload.evidence.pr_comments
        },
        deterministic_facts: deterministicFacts,
        issue: claimantPayload.issue,
        claimant_analysis: claimantResult || { agent: 'claimant', error: 'Claimant agent failed', contract_items: [], overall_assessment: { status: 'error', confidence: 0, summary: 'Claimant analysis unavailable' } },
        skeptic_analysis: skepticResult || { agent: 'skeptic', error: 'Skeptic agent failed', contract_items: [], overall_assessment: { status: 'error', confidence: 0, summary: 'Skeptic analysis unavailable' } },
        agent_failures: {
            claimant_failed: !claimantResult,
            skeptic_failed: !skepticResult
        }
    };

    const judgePrompt = `Arbitrate the following verification dispute. You have the raw contract, raw evidence, deterministic facts, Claimant analysis, and Skeptic analysis.\n\n${JSON.stringify(judgeInput, null, 2)}`;

    let judgeResponse;
    try {
        judgeResponse = await runAgentCall(JUDGE_MODEL, buildJudgeSystemPrompt(), judgePrompt, 'judge');
    } catch (error) {
        console.error(`[VerificationEngine] Run ${verificationRunId}: Judge failed:`, error.message);
    }

    const judgeResult = judgeResponse?.result;
    const judgeObs = judgeResponse?.observability || { agent: 'judge', success: false, error: 'Judge failed' };

    // Validate Judge schema
    const judgeValid = judgeResult ? validateJudgeOutput(judgeResult) : false;
    judgeObs.schemaValid = judgeValid;

    // If Judge fails, return Needs Human Review
    if (!judgeResult || !judgeValid) {
        console.error(`[VerificationEngine] Run ${verificationRunId}: Judge failed or produced invalid output`);
        return createFallbackResult(evidencePackage, verificationRunId, 'NEEDS_HUMAN_REVIEW',
            "Automated arbitration could not be completed. Judge agent failed or produced invalid output.",
            { claimantObs, skepticObs, judgeObs },
            { claimantResult, skepticResult });
    }

    // 5b. Run Diagnostician AFTER Judge — it consumes all prior outputs
    console.log(`[VerificationEngine] Run ${verificationRunId}: Running Diagnostician analysis...`);

    const diagnosticianInput = {
        issue: claimantPayload.issue,
        contract: claimantPayload.contract,
        raw_evidence: claimantPayload.evidence,
        deterministic_facts: deterministicFacts,
        claimant_analysis: claimantResult || null,
        skeptic_analysis: skepticResult || null,
        judge_verdict: judgeResult,
        verification_status: judgeResult.verdict
    };

    const diagnosticianPrompt = `Analyze the following issue, evidence, and verification results. Diagnose the engineering problem and IMPLEMENT a fix in the repository.
    
    You have tools to read files, write files, and run commands (like npm test).
    
    CRITICAL INSTRUCTIONS:
    1. Understand the problem and identify the affected code.
    2. Read the relevant files.
    3. Determine the minimum safe fix.
    4. Apply the changes using write_file.
    5. Run tests or build commands using run_command to validate your fix.
    6. Once verified, call complete_implementation with your final JSON report.
    7. ONLY output JSON to complete_implementation. Do not output anything else.
    
    Context:
    ${JSON.stringify(diagnosticianInput, null, 2)}`;

    let diagnosticianResult = null;
    let diagnosticianObs = { agent: 'diagnostician', success: false, error: 'Not executed', durationMs: 0 };
    const diagStartTime = Date.now();

    try {
        const repo = evidencePackage.repository;
        if (repo && repo.installationId && repo.owner && repo.name) {
            console.log(`[VerificationEngine] Run ${verificationRunId}: Creating workspace for ${repo.owner}/${repo.name}...`);
            const workspace = await createWorkspace(repo.installationId, repo.owner, repo.name);
            
            try {
                // Checkout a new branch for the fix
                const branchName = `codesarthi/diagnostician-fix-${verificationRunId.substring(0,8)}`;
                await workspace.git(`checkout -b ${branchName}`);
                
                console.log(`[VerificationEngine] Run ${verificationRunId}: Running Diagnostician agent loop...`);
                const { finalReport, logs } = await runDiagnosticianLoop(
                    buildDiagnosticianSystemPrompt(),
                    diagnosticianPrompt,
                    workspace
                );
                
                if (finalReport) {
                    diagnosticianResult = finalReport;
                    diagnosticianObs.success = true;
                    
                    if (finalReport.status === 'IMPLEMENTED' || finalReport.status === 'PARTIALLY_IMPLEMENTED') {
                        // Commit and push the branch
                        console.log(`[VerificationEngine] Run ${verificationRunId}: Pushing branch ${branchName}...`);
                        await workspace.git(`add .`);
                        await workspace.git(`commit -m "Diagnostician: fix for issue ${diagnosticianInput.issue?.id || 'unknown'}"`);
                        await workspace.git(`push origin ${branchName}`);
                        diagnosticianResult.branchName = branchName;
                    }
                } else {
                    console.warn(`[VerificationEngine] Run ${verificationRunId}: Diagnostician agent loop produced no report. Falling back to static diagnosis.`);
                    const fallbackResponse = await runAgentCall(
                        DIAGNOSTICIAN_MODEL,
                        buildDiagnosticianSystemPrompt(),
                        diagnosticianPrompt,
                        'diagnostician'
                    );
                    diagnosticianResult = fallbackResponse?.result;
                    diagnosticianObs = fallbackResponse?.observability || diagnosticianObs;
                }
                diagnosticianObs.logs = logs;
            } finally {
                await workspace.cleanup();
            }
        } else {
            console.warn(`[VerificationEngine] Run ${verificationRunId}: No valid repository found for workspace. Running legacy Diagnostician.`);
            const diagnosticianResponse = await runAgentCall(
                DIAGNOSTICIAN_MODEL,
                buildDiagnosticianSystemPrompt(),
                diagnosticianPrompt,
                'diagnostician'
            );
            diagnosticianResult = diagnosticianResponse?.result;
            diagnosticianObs = diagnosticianResponse?.observability || diagnosticianObs;
        }

        // Secondary safety fallback if diagnosticianResult is still null
        if (!diagnosticianResult) {
            console.warn(`[VerificationEngine] Run ${verificationRunId}: Diagnostician result still null, executing secondary safety diagnosis.`);
            const fallbackResponse = await runAgentCall(
                DIAGNOSTICIAN_MODEL,
                buildDiagnosticianSystemPrompt(),
                diagnosticianPrompt,
                'diagnostician'
            );
            diagnosticianResult = fallbackResponse?.result;
            diagnosticianObs = fallbackResponse?.observability || diagnosticianObs;
        }

        const diagnosticianValid = diagnosticianResult ? validateDiagnosticianOutput(diagnosticianResult) : false;
        diagnosticianObs.schemaValid = diagnosticianValid;
        diagnosticianObs.durationMs = Date.now() - diagStartTime;

        if (!diagnosticianValid && diagnosticianResult) {
            console.warn(`[VerificationEngine] Run ${verificationRunId}: Diagnostician produced invalid schema, result will be stored but flagged`);
        }
    } catch (error) {
        console.warn(`[VerificationEngine] Run ${verificationRunId}: Diagnostician failed (non-blocking): ${error.message}`);
        if (!diagnosticianResult) {
            try {
                const fallbackResponse = await runAgentCall(
                    DIAGNOSTICIAN_MODEL,
                    buildDiagnosticianSystemPrompt(),
                    diagnosticianPrompt,
                    'diagnostician'
                );
                diagnosticianResult = fallbackResponse?.result;
            } catch (fbErr) {
                console.error(`[VerificationEngine] Diagnostician emergency fallback failed:`, fbErr.message);
            }
        }
        diagnosticianObs = { agent: 'diagnostician', success: !!diagnosticianResult, error: error.message, durationMs: Date.now() - diagStartTime };
    }

    // 6. Map Judge verdict to existing status system
    const statusMap = {
        'Verified': 'VERIFIED',
        'Rejected': 'NOT_VERIFIED',
        'Needs Human Review': 'NEEDS_HUMAN_REVIEW'
    };
    const mappedStatus = statusMap[judgeResult.verdict] || 'NEEDS_HUMAN_REVIEW';

    // 7. Build checkpoint verdicts for backward compatibility with existing policy system
    const checkpointVerdicts = buildCheckpointVerdicts(judgeResult, evidencePackage.contract.checkpoints);

    // 8. Run deterministic policy aggregation for scoring
    const policyOverallStatus = verificationPolicy.aggregateVerdict(checkpointVerdicts);
    const score = verificationPolicy.calculateScore(checkpointVerdicts);

    // 9. Compute verification quality metrics
    const qualityMetrics = computeQualityMetrics(claimantResult, skepticResult, judgeResult);

    const pipelineEndTime = Date.now();

    // 10. Format final result
    return {
        // Core verdict
        status: mappedStatus,
        confidence: judgeResult.confidence,
        confidenceReason: judgeResult.confidence_reason,
        summary: judgeResult.summary,
        verdict: judgeResult.verdict,

        // Four-agent outputs (full preservation for audit trail)
        claimantAnalysis: claimantResult,
        skepticAnalysis: skepticResult,
        judgeVerdict: judgeResult,
        diagnosticianAnalysis: diagnosticianResult,

        // Backward-compatible checkpoint verdicts
        checkpointVerdicts,

        // Backward-compatible pass signals (mapped from new agent outputs)
        pass1_intent: {
            status: claimantResult?.overall_assessment?.status === 'all_satisfied' ? 'PASSED' : 'FAILED',
            confidence: claimantResult?.overall_assessment?.confidence || 0.5,
            reason: claimantResult?.overall_assessment?.summary || 'Claimant analysis unavailable'
        },
        pass2_behavior: {
            summary: judgeResult.summary || ''
        },
        pass3_adversarial: {
            skepticAgrees: skepticResult?.overall_assessment?.status === 'no_disputes',
            challenges: (skepticResult?.contract_items || [])
                .filter(item => item.disputed)
                .map(item => item.explanation),
            skepticReasoning: skepticResult?.overall_assessment?.summary || 'Skeptic analysis unavailable'
        },
        pass4_testReality: {
            meaningfulTestFound: deterministicFacts.test_files_count > 0,
            details: `${deterministicFacts.test_files_count} test files found. Deleted: ${deterministicFacts.deleted_test_files.length}. Assertion decreases: ${deterministicFacts.assertion_count_changes.length}.`
        },
        pass5_consistency: {
            claimMatchesDiff: deterministicFacts.commit_count_match,
            notes: !deterministicFacts.commit_count_match
                ? `Commit count discrepancy: claimed ${deterministicFacts.developer_claimed_commit_count}, actual ${deterministicFacts.actual_commit_count}`
                : 'Developer claims consistent with repository evidence'
        },
        pass6_scopeAndRegression: {
            scopeFlagged: deterministicFacts.out_of_scope_files.length > 0,
            unrelatedChanges: deterministicFacts.out_of_scope_files,
            regressionRisks: deterministicFacts.deleted_test_files.map(f => `Deleted test: ${f.filename}`)
        },

        // Stats
        stats: {
            totalCheckpoints: checkpointVerdicts.length,
            verifiedCount: checkpointVerdicts.filter(cv => cv.status === 'VERIFIED').length,
            partialCount: checkpointVerdicts.filter(cv => cv.status === 'PARTIALLY_VERIFIED').length,
            notAddressedCount: checkpointVerdicts.filter(cv => cv.status === 'NOT_ADDRESSED').length,
            needsReviewCount: checkpointVerdicts.filter(cv => cv.status === 'NEEDS_HUMAN_REVIEW').length,
            unverifiableCount: checkpointVerdicts.filter(cv => cv.status === 'UNVERIFIABLE').length
        },

        // Quality metrics
        qualityMetrics,

        // Observability
        verificationRunId,
        inputHash: evidencePackage.inputHash,
        policyVersion: evidencePackage.policyVersion || 'truth-policy-v1',
        modelVersions: {
            claimant: CLAIMANT_MODEL,
            skeptic: SKEPTIC_MODEL,
            judge: JUDGE_MODEL,
            diagnostician: DIAGNOSTICIAN_MODEL
        },
        promptVersions: {
            claimant: CLAIMANT_PROMPT_VERSION,
            skeptic: SKEPTIC_PROMPT_VERSION,
            judge: JUDGE_PROMPT_VERSION,
            diagnostician: DIAGNOSTICIAN_PROMPT_VERSION
        },
        agentObservability: [claimantObs, skepticObs, judgeObs, diagnosticianObs],
        evidenceFacts: deterministicFacts,
        rawAgentPayload: claimantPayload,
        diffHandling: diffInfo,
        blockingIssues: judgeResult.blocking_issues || [],
        humanReviewRequired: judgeResult.human_review_required || false,
        pipelineDurationMs: pipelineEndTime - pipelineStartTime
    };
}

// ─── Checkpoint Verdict Builder (backward compat) ──────────────────────────

function buildCheckpointVerdicts(judgeResult, contractCheckpoints) {
    const verdicts = [];
    const processedIds = new Set();

    // 1. Process items returned by the Judge
    for (const judgeItem of (judgeResult.contract_items || [])) {
        const cp = (contractCheckpoints || []).find(c => c.id === judgeItem.contract_item_id) || {
            id: judgeItem.contract_item_id || `cp_${Math.random().toString(36).substring(7)}`,
            description: judgeItem.description || `Autogenerated Checkpoint (${judgeItem.contract_item_id})`,
            priority: 'NORMAL'
        };

        processedIds.add(cp.id);

        let status;
        switch (judgeItem.judge_decision) {
            case 'Satisfied': status = 'VERIFIED'; break;
            case 'Not Satisfied': status = 'NOT_ADDRESSED'; break;
            case 'Uncertain': status = 'NEEDS_HUMAN_REVIEW'; break;
            default: status = 'NEEDS_HUMAN_REVIEW';
        }

        verdicts.push({
            checkpointId: cp.id,
            description: cp.description,
            priority: cp.priority,
            status,
            confidence: judgeResult.confidence || 0.5,
            reason: judgeItem.reasoning || 'No reasoning provided',
            supportingEvidence: (judgeItem.final_evidence_refs || []).map(ref =>
                typeof ref === 'string' ? ref : `${ref.reference}${ref.location ? ':' + ref.location : ''}`
            ),
            contradictingEvidence: judgeItem.skeptic?.evidence_refs?.map(ref =>
                typeof ref === 'string' ? ref : `${ref.reference}${ref.location ? ':' + ref.location : ''}`
            ) || [],
            needsHumanReview: judgeItem.judge_decision === 'Uncertain',
            claimantSatisfied: judgeItem.claimant?.satisfied,
            claimantSummary: judgeItem.claimant?.summary,
            skepticDisputed: judgeItem.skeptic?.disputed,
            skepticSummary: judgeItem.skeptic?.summary,
            judgeDecision: judgeItem.judge_decision,
            judgeReasoning: judgeItem.reasoning,
            resolvedByEvidence: judgeItem.resolved_by_evidence
        });
    }

    // 2. Process any contract checkpoints the Judge missed
    for (const cp of (contractCheckpoints || [])) {
        if (!processedIds.has(cp.id)) {
            verdicts.push({
                checkpointId: cp.id,
                description: cp.description,
                priority: cp.priority || 'NORMAL',
                status: 'NEEDS_HUMAN_REVIEW',
                confidence: 0.3,
                reason: 'Judge did not produce a verdict for this checkpoint',
                supportingEvidence: [],
                contradictingEvidence: [],
                needsHumanReview: true
            });
        }
    }

    return verdicts;
}

// ─── Quality Metrics ───────────────────────────────────────────────────────

function computeQualityMetrics(claimantResult, skepticResult, judgeResult) {
    const claimantItems = claimantResult?.contract_items || [];
    const skepticItems = skepticResult?.contract_items || [];
    const judgeItems = judgeResult?.contract_items || [];

    return {
        claimant_contract_items_satisfied: claimantItems.filter(i => i.satisfied).length,
        skeptic_contract_items_disputed: skepticItems.filter(i => i.disputed).length,
        judge_items_verified: judgeItems.filter(i => i.judge_decision === 'Satisfied').length,
        judge_items_rejected: judgeItems.filter(i => i.judge_decision === 'Not Satisfied').length,
        judge_items_uncertain: judgeItems.filter(i => i.judge_decision === 'Uncertain').length,
        claimant_skeptic_agreement_rate: calculateAgreementRate(claimantItems, skepticItems),
        number_of_blocking_issues: (judgeResult?.blocking_issues || []).length,
        human_review_required: judgeResult?.human_review_required || false,
        final_confidence: judgeResult?.confidence || 0,
        agent_failure_count: [claimantResult, skepticResult, judgeResult].filter(r => !r).length
    };
}

function calculateAgreementRate(claimantItems, skepticItems) {
    if (claimantItems.length === 0 || skepticItems.length === 0) return 0;
    let agreements = 0;
    for (const ci of claimantItems) {
        const si = skepticItems.find(s => s.contract_item_id === ci.contract_item_id);
        if (si) {
            // Agreement = claimant says satisfied AND skeptic doesn't dispute
            if (ci.satisfied && !si.disputed) agreements++;
            if (!ci.satisfied && si.disputed) agreements++;
        }
    }
    return claimantItems.length > 0 ? Math.round((agreements / claimantItems.length) * 100) / 100 : 0;
}

// ─── Fallback Result ───────────────────────────────────────────────────────

function createFallbackResult(evidencePackage, verificationRunId, status, errorMessage, agentObs = {}, partialResults = {}) {
    const checkpoints = (evidencePackage.contract?.checkpoints || []).map((cp, idx) => ({
        checkpointId: cp.id || `cp_${idx + 1}`,
        description: cp.description,
        priority: cp.priority || 'NORMAL',
        status: status,
        confidence: 0.3,
        reason: errorMessage,
        supportingEvidence: [],
        contradictingEvidence: [],
        needsHumanReview: status === 'NEEDS_HUMAN_REVIEW'
    }));

    return {
        status,
        confidence: 0.3,
        confidenceReason: errorMessage,
        summary: errorMessage,
        verdict: status === 'NEEDS_HUMAN_REVIEW' ? 'Needs Human Review' : 'Rejected',

        claimantAnalysis: partialResults.claimantResult || null,
        skepticAnalysis: partialResults.skepticResult || null,
        judgeVerdict: null,
        diagnosticianAnalysis: null,

        checkpointVerdicts: checkpoints,

        pass1_intent: { status: 'FAILED', confidence: 0.3, reason: errorMessage },
        pass2_behavior: { summary: errorMessage },
        pass3_adversarial: { skepticAgrees: false, challenges: [], skepticReasoning: errorMessage },
        pass4_testReality: { meaningfulTestFound: false, details: 'Deferred due to agent failure' },
        pass5_consistency: { claimMatchesDiff: false, notes: '' },
        pass6_scopeAndRegression: { scopeFlagged: false, unrelatedChanges: [], regressionRisks: [] },

        stats: {
            totalCheckpoints: checkpoints.length,
            verifiedCount: 0,
            partialCount: 0,
            notAddressedCount: status === 'NOT_VERIFIED' ? checkpoints.length : 0,
            needsReviewCount: status === 'NEEDS_HUMAN_REVIEW' ? checkpoints.length : 0,
            unverifiableCount: 0
        },

        qualityMetrics: {
            claimant_contract_items_satisfied: 0,
            skeptic_contract_items_disputed: 0,
            judge_items_verified: 0,
            judge_items_rejected: 0,
            judge_items_uncertain: 0,
            claimant_skeptic_agreement_rate: 0,
            number_of_blocking_issues: 0,
            human_review_required: status === 'NEEDS_HUMAN_REVIEW',
            final_confidence: 0.3,
            agent_failure_count: 3
        },

        verificationRunId,
        inputHash: evidencePackage.inputHash,
        policyVersion: evidencePackage.policyVersion || 'truth-policy-v1',
        modelVersions: { claimant: CLAIMANT_MODEL, skeptic: SKEPTIC_MODEL, judge: JUDGE_MODEL, diagnostician: DIAGNOSTICIAN_MODEL },
        promptVersions: { claimant: CLAIMANT_PROMPT_VERSION, skeptic: SKEPTIC_PROMPT_VERSION, judge: JUDGE_PROMPT_VERSION, diagnostician: DIAGNOSTICIAN_PROMPT_VERSION },
        agentObservability: Object.values(agentObs),
        evidenceFacts: [],
        rawAgentPayload: null,
        blockingIssues: [],
        humanReviewRequired: status === 'NEEDS_HUMAN_REVIEW',
        pipelineDurationMs: 0
    };
}

module.exports = {
    verifyEvidence,
    // Exported for testing
    extractDeterministicFacts,
    validateClaimantOutput,
    validateSkepticOutput,
    validateJudgeOutput,
    validateDiagnosticianOutput,
    handleLargeDiffs,
    buildCheckpointVerdicts,
    computeQualityMetrics,
    CLAIMANT_PROMPT_VERSION,
    SKEPTIC_PROMPT_VERSION,
    JUDGE_PROMPT_VERSION,
    DIAGNOSTICIAN_PROMPT_VERSION
};
