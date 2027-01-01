const { jsonrepair } = require("jsonrepair");
const { generateChatCompletion, streamChatCompletion } = require("../ai/aiRouter");
const { sanitizeErrorMessage } = require("../ai/aiErrorClassifier");
const { classifyResponseIntent } = require("./intentClassifier");
const {
    validateStructuredResponse,
    extractRoadmapConstraints,
    SCHEMA_VERSION,
} = require("./responseSchemas");
const { normalizeStructuredResponse, envelopeToMarkdown } = require("./responseNormalizer");
const { buildStructuredPrompt, buildStreamingPrompt, buildRepairPrompt } = require("./promptBuilder");
const { runResearch } = require("./researchEngine");
const {
    buildSectionCoverageChecklist,
    validateEuAiActTimeline,
    validateArticle99Penalties,
    computePipelineStatus,
} = require("./sourceIntelligence");

const STRUCTURED_DELIMITER = "<<<SHASTRA_JSON>>>";

function isStructuredEngineEnabled() {
    return process.env.SHASTRA_STRUCTURED_ENGINE !== "false";
}

/**
 * Safely strips optional ```json fences and parses LLM JSON using jsonrepair fallback.
 */
function parseJsonCandidate(rawText) {
    if (!rawText || typeof rawText !== "string") return { ok: false, error: "Empty response." };
    let cleaned = rawText.trim();
    const fenceMatch = cleaned.match(/^```(?:json)?\s*\n([\s\S]*?)\n?```$/i);
    if (fenceMatch) cleaned = fenceMatch[1].trim();

    const firstBrace = cleaned.indexOf("{");
    const lastBrace = cleaned.lastIndexOf("}");
    if (firstBrace !== -1 && lastBrace > firstBrace) {
        cleaned = cleaned.slice(firstBrace, lastBrace + 1);
    }

    try {
        return { ok: true, value: JSON.parse(cleaned), repaired: false };
    } catch {
        try {
            const repairedText = jsonrepair(cleaned);
            return { ok: true, value: JSON.parse(repairedText), repaired: true };
        } catch (err) {
            return { ok: false, error: err.message || "Invalid JSON syntax." };
        }
    }
}

function extractUserDocumentAttachments(messageText = "") {
    const docs = [];
    const regex = /\[\/\/\]: # \(ATTACHMENT\|([^|]*)\|([^|]*)\|([^)]*)\)\n```[^\n]*\n([\s\S]*?)```/g;
    let match;
    let idx = 1;
    while ((match = regex.exec(messageText)) !== null) {
        docs.push({
            id: `doc-${idx}`,
            title: match[2] || `Attachment ${idx}`,
            url: null,
            domain: "uploaded-document",
            sourceType: "user_document",
            snippet: (match[4] || "").trim().slice(0, 500),
            publishedAt: null,
            authority: 1.0,
        });
        idx += 1;
    }
    return docs;
}

/**
 * Streams a model response containing an optional Markdown intro followed by
 * `<<<SHASTRA_JSON>>>` + JSON payload. Emits intro tokens immediately as real
 * provider deltas while silently buffering structured JSON (never leaking raw JSON).
 */
async function streamIntroAndStructuredJson({
    stream,
    onIntroDelta,
    onJsonStart,
    onChunkTiming,
}) {
    const DELIM = STRUCTURED_DELIMITER;
    const HOLD_LEN = DELIM.length - 1;
    let pending = "";
    let introText = "";
    let jsonBuffer = "";
    let mode = "detect"; // "detect" | "intro" | "json"
    let firstTokenAt = null;
    let lastChunkAt = null;
    let chunkGapSum = 0;
    let chunkCount = 0;

    const flushIntro = (text) => {
        if (!text) return;
        introText += text;
        onIntroDelta?.(text);
    };

    for await (const chunk of stream) {
        const delta = chunk.choices?.[0]?.delta?.content;
        if (!delta) continue;

        const now = Date.now();
        if (firstTokenAt === null) firstTokenAt = now;
        else if (lastChunkAt !== null) {
            chunkGapSum += now - lastChunkAt;
        }
        lastChunkAt = now;
        chunkCount += 1;

        if (mode === "json") {
            jsonBuffer += delta;
            continue;
        }

        pending += delta;

        // Detect if the model ignored the intro and emitted JSON immediately
        if (mode === "detect") {
            const trimmedStart = pending.trimStart();
            if (!trimmedStart) continue;
            if (trimmedStart.startsWith("{") || trimmedStart.startsWith("```json") || trimmedStart.startsWith("```JSON")) {
                mode = "json";
                jsonBuffer += pending;
                pending = "";
                onJsonStart?.();
                continue;
            }
            if (trimmedStart.length >= 7 || pending.includes(DELIM)) {
                mode = "intro";
            } else {
                continue;
            }
        }

        // In intro mode: watch for delimiter split across chunks
        const delimIdx = pending.indexOf(DELIM);
        if (delimIdx !== -1) {
            flushIntro(pending.slice(0, delimIdx).trimEnd());
            jsonBuffer += pending.slice(delimIdx + DELIM.length);
            pending = "";
            mode = "json";
            onJsonStart?.();
            continue;
        }

        // Also guard if model outputs raw ```json block without delimiter
        const fenceIdx = pending.search(/```(?:json)?\s*\{/i);
        if (fenceIdx !== -1) {
            flushIntro(pending.slice(0, fenceIdx).trimEnd());
            jsonBuffer += pending.slice(fenceIdx);
            pending = "";
            mode = "json";
            onJsonStart?.();
            continue;
        }

        // Emit safe prefix while holding back potential partial delimiter
        if (pending.length > HOLD_LEN) {
            const safe = pending.slice(0, pending.length - HOLD_LEN);
            flushIntro(safe);
            pending = pending.slice(pending.length - HOLD_LEN);
        }
    }

    if (mode === "detect" && pending) {
        if (pending.trimStart().startsWith("{")) {
            jsonBuffer = pending;
        } else {
            flushIntro(pending);
        }
    } else if (mode === "intro" && pending) {
        const delimIdx = pending.indexOf(DELIM);
        if (delimIdx !== -1) {
            flushIntro(pending.slice(0, delimIdx).trimEnd());
            jsonBuffer = pending.slice(delimIdx + DELIM.length);
        } else {
            flushIntro(pending);
        }
    }

    onChunkTiming?.({
        firstTokenAt,
        chunkCount,
        avgChunkDelayMs: chunkCount > 1 ? Math.round(chunkGapSum / (chunkCount - 1)) : 0,
    });

    return { introText: introText.trim(), jsonText: jsonBuffer.trim() };
}

/**
 * Executes the complete ShastraAI Research Copilot orchestration pipeline:
 * Intent -> Constraints & Plan -> Optional Research -> Generation (TRUE streaming
 * for prose AND progressive intro + silent JSON buffer for structured outputs) ->
 * Schema & Constraint Validation -> Controlled Repair (max 1) -> Normalization -> Safe Fallback.
 */
async function orchestrateShastraResponse({
    message,
    pastMessages = [],
    researchMode = "auto", // "auto" | "quick" | "deep" | "off"
    responseMode = "auto", // "auto" | "conversational" | "structured"
    webResearchEnabled = false,
    preferredLanguage = "english",
    teamContext = "",
    platformKnowledge = "",
    maxTokens = 4096,
    signal = null,
    tenantId = null,
    conversationId = null,
    requestId = null,
    emit = () => true, // Legacy SSE emitter or WS adapter
    streamStructuredIntro = false, // Enabled over WebSocket for genuine ChatGPT-style progressive intro!
    // Injectable dependencies for deterministic tests
    generateFn = generateChatCompletion,
    streamFn = streamChatCompletion,
    researchFn = runResearch,
}) {
    const startedAt = Date.now();
    const userDocSources = extractUserDocumentAttachments(message);
    const hasAttachments = userDocSources.length > 0;

    const classification = classifyResponseIntent({
        message,
        hasAttachments,
        researchMode,
        webResearchEnabled,
        hasConversationHistory: pastMessages.length > 0,
        preferredLanguage,
    });

    const useStructured =
        isStructuredEngineEnabled() &&
        responseMode !== "conversational" &&
        (responseMode === "structured" || classification.structured);

    const userConstraints = classification.primaryType === "roadmap"
        ? extractRoadmapConstraints(message)
        : null;

    emit({
        phase: "planning",
        responseType: useStructured ? classification.primaryType : "simple_answer",
        intents: classification.intents,
        researchMode: classification.researchMode,
    });

    // Optional live web research stage (emits genuine state machine transitions)
    let researchResult = {
        status: "skipped",
        researchStatus: "NOT_STARTED",
        provider: null,
        providersAttempted: [],
        retrievalDiagnostics: [],
        jurisdictionCoverage: [],
        scope: null,
        sources: [],
        queriesRun: [],
        executionTrace: [],
        durationMs: 0,
        note: null,
    };
    if (classification.needsResearch) {
        emit({ phase: "researching", stage: "SEARCHING", researchStatus: "SEARCHING", mode: classification.researchMode });
        try {
            researchResult = await researchFn({
                query: message.replace(/\[\/\/\]: # \(ATTACHMENT[\s\S]*/, "").trim(),
                mode: classification.researchMode === "deep" ? "deep" : "quick",
                signal,
                tenantId,
                userId: tenantId,
                conversationId,
                requestId,
                extractContent: classification.researchMode === "deep",
                onProgress: (info) => emit({ phase: "researching", ...info }),
            });
        } catch (err) {
            if (err?.code === "AI_CANCELLED" || signal?.aborted) throw err;
            researchResult = {
                status: "unavailable",
                researchStatus: "FAILED",
                provider: null,
                providersAttempted: [],
                retrievalDiagnostics: [{ provider: "orchestrator", status: "error", error: sanitizeErrorMessage(err?.message || "Research error") }],
                jurisdictionCoverage: [],
                scope: null,
                sources: [],
                queriesRun: [],
                executionTrace: [],
                durationMs: Date.now() - startedAt,
                note: "Live web research failed; answering without external web citations.",
            };
        }
    }

    const allRetrievedSources = [...(researchResult.sources || []), ...userDocSources];
    const allowedSourceIds = new Set();
    allRetrievedSources.forEach((s) => {
        if (s.id) allowedSourceIds.add(s.id);
        if (s.url) allowedSourceIds.add(s.url);
    });

    const researchMeta = classification.needsResearch
        ? {
              mode: classification.researchMode,
              status: researchResult.status,
              researchStatus: researchResult.researchStatus || (allRetrievedSources.length > 0 ? "COMPLETED" : "FAILED"),
              researchRunId: researchResult.researchRunId || null,
              queryHash: researchResult.queryHash || null,
              researchDomain: researchResult.researchDomain || null,
              schemaSelected: researchResult.schemaSelected || null,
              provider: researchResult.provider,
              providersAttempted: researchResult.providersAttempted || [],
              queriesRun: researchResult.queriesRun || [],
              jurisdictionCoverage: researchResult.jurisdictionCoverage || [],
              coverageMatrix: researchResult.coverageMatrix || null,
              docketGroups: researchResult.docketGroups || [],
              auditSummary: researchResult.auditSummary || null,
              crossContextRejectionCount: researchResult.crossContextRejectionCount || 0,
              diagnostics: researchResult.diagnostics || null,
              filteredOutCount: (researchResult.filteredOutSources || []).length,
              retrievalDiagnostics: researchResult.retrievalDiagnostics || [],
              scope: researchResult.scope || null,
              sourceVersionHash: researchResult.sourceVersionHash || null,
              executionTrace: researchResult.executionTrace || [],
              pipelineStatus: researchResult.pipelineStatus || null,
              sourceCount: (researchResult.sources || []).length,
              note: researchResult.note || null,
              durationMs: researchResult.durationMs || 0,
              retrievedAt: researchResult.retrievedAt || new Date().toISOString(),
          }
        : null;

    if (researchMeta && researchMeta.status !== "skipped") {
        emit({
            phase: "research_done",
            stage: "SYNTHESIZING",
            researchStatus: researchMeta.researchStatus,
            status: researchMeta.status,
            sourceCount: researchMeta.sourceCount,
            note: researchMeta.note,
        });
    }

    // ── Fast conversational path: genuine token/chunk streaming ──────────────
    if (!useStructured) {
        emit({ phase: "generating", responseType: classification.primaryType });
        const chatMessages = buildStreamingPrompt({
            classification,
            userMessage: message,
            pastMessages,
            retrievedSources: allRetrievedSources,
            teamContext,
            platformKnowledge,
        });

        const streamResult = await streamFn({
            task: "chat",
            maxTokens,
            signal,
            tenantId,
            requestId,
            messages: chatMessages,
        });

        let fullResponse = "";
        let firstTokenAt = null;
        let lastChunkAt = null;
        let chunkGapSum = 0;
        let chunkCount = 0;

        for await (const chunk of streamResult.stream) {
            const token = chunk.choices?.[0]?.delta?.content;
            if (token) {
                const now = Date.now();
                if (firstTokenAt === null) firstTokenAt = now;
                else if (lastChunkAt !== null) chunkGapSum += now - lastChunkAt;
                lastChunkAt = now;
                chunkCount += 1;
                fullResponse += token;
                if (!emit({ token })) break;
            }
        }

        if (allRetrievedSources.length > 0) {
            emit({ sources: allRetrievedSources });
        }

        return {
            content: fullResponse || "I couldn't generate a response at this moment.",
            introText: "",
            structuredData: null,
            sources: allRetrievedSources,
            schemaVersion: null,
            researchMode: classification.researchMode,
            researchMeta,
            classification,
            metrics: {
                provider: streamResult.provider || null,
                model: streamResult.model || null,
                ttftMs: firstTokenAt ? firstTokenAt - startedAt : null,
                totalMs: Date.now() - startedAt,
                chunkCount,
                avgChunkDelayMs: chunkCount > 1 ? Math.round(chunkGapSum / (chunkCount - 1)) : 0,
            },
            validation: { valid: true, repaired: false, fellBack: false },
            durationMs: Date.now() - startedAt,
        };
    }

    // ── Structured canonical path (with optional progressive intro streaming) ─
    emit({ phase: "generating", responseType: classification.primaryType });
    const structuredMessages = buildStructuredPrompt({
        classification,
        userMessage: message,
        pastMessages,
        retrievedSources: allRetrievedSources,
        teamContext,
        userConstraints,
        streamWithIntro: streamStructuredIntro,
        researchDomain: researchMeta?.researchDomain || undefined,
    });

    let rawOutput = "";
    let introText = "";
    let streamMetrics = { ttftMs: null, chunkCount: 0, avgChunkDelayMs: 0, provider: null, model: null };

    const researchMaxTokens = classification.primaryType === "research_report" || classification.researchMode === "deep"
        ? Math.max(maxTokens, 7500)
        : Math.max(maxTokens, 4500);

    if (streamStructuredIntro) {
        const streamRes = await streamFn({
            task: "chat",
            temperature: 0.25,
            maxTokens: researchMaxTokens,
            signal,
            tenantId,
            requestId,
            messages: structuredMessages,
        });
        streamMetrics.provider = streamRes.provider || null;
        streamMetrics.model = streamRes.model || null;

        const streamed = await streamIntroAndStructuredJson({
            stream: streamRes.stream,
            onIntroDelta: (delta) => emit({ token: delta }),
            onJsonStart: () => emit({ phase: "validating", stage: "structuring" }),
            onChunkTiming: (t) => {
                streamMetrics.ttftMs = t.firstTokenAt ? t.firstTokenAt - startedAt : null;
                streamMetrics.chunkCount = t.chunkCount;
                streamMetrics.avgChunkDelayMs = t.avgChunkDelayMs;
            },
        });
        introText = streamed.introText;
        rawOutput = streamed.jsonText || streamed.introText;
    } else {
        const genResult = await generateFn({
            task: "chat",
            temperature: 0.25,
            maxTokens: researchMaxTokens,
            responseFormat: { type: "json_object" },
            signal,
            tenantId,
            requestId,
            messages: structuredMessages,
        });
        rawOutput = genResult?.content || "";
        streamMetrics.provider = genResult?.provider || null;
        streamMetrics.model = genResult?.model || null;
        streamMetrics.ttftMs = Date.now() - startedAt;
    }

    const validationOpts = {
        allowedSourceIds: classification.needsResearch ? allowedSourceIds : null,
        userConstraints,
        researchContext: researchMeta,
    };

    const parsedAttempt1 = parseJsonCandidate(rawOutput);
    // Auto-sanitize minor citationId drift or unretrieved URLs in LLM JSON BEFORE deciding to discard the rich structured envelope!
    const sanitizeReportCitations = (obj) => {
        if (!obj || typeof obj !== "object" || !classification.needsResearch) return obj;
        // Map both exact IDs ("source-001") and unpadded numeric forms ("source-1", "1") to canonical retrieved IDs
        const canonicalIdMap = new Map();
        for (const s of allRetrievedSources) {
            if (!s?.id) continue;
            canonicalIdMap.set(String(s.id).toLowerCase(), s.id);
            const m = String(s.id).match(/source-0*(\d+)/i);
            if (m) {
                canonicalIdMap.set(`source-${m[1]}`, s.id);
                canonicalIdMap.set(m[1], s.id);
            }
        }
        const mapCite = (id) => canonicalIdMap.get(String(id || "").trim().toLowerCase()) || null;

        // Always keep verified retrieved sources if the model omitted or partially copied sources[]
        if (Array.isArray(obj.sources) && obj.sources.length > 0) {
            const matched = [];
            const seen = new Set();
            for (const s of obj.sources) {
                if (!s) continue;
                if (s.sourceType === "user_document") {
                    matched.push(s);
                    continue;
                }
                const mappedId = mapCite(s.id);
                const match = allRetrievedSources.find((r) => (mappedId && r.id === mappedId) || (s.url && r.url === s.url));
                if (match && !seen.has(match.id)) {
                    seen.add(match.id);
                    matched.push(match);
                }
            }
            obj.sources = matched.length > 0 ? matched : [...allRetrievedSources];
        } else if (allRetrievedSources.length > 0) {
            obj.sources = [...allRetrievedSources];
        }

        const fixList = (arr) => (Array.isArray(arr) ? [...new Set(arr.map(mapCite).filter(Boolean))] : arr);
        if (Array.isArray(obj.sections)) {
            obj.sections.forEach((sec) => {
                if (Array.isArray(sec?.citationIds)) sec.citationIds = fixList(sec.citationIds);
            });
        }
        if (Array.isArray(obj.timelineEvents)) {
            obj.timelineEvents.forEach((ev) => {
                if (Array.isArray(ev?.citationIds)) ev.citationIds = fixList(ev.citationIds);
            });
        }
        if (Array.isArray(obj.evidence)) {
            obj.evidence.forEach((ev) => {
                if (Array.isArray(ev?.sourceIds)) ev.sourceIds = fixList(ev.sourceIds);
                if (ev?.sourceId) {
                    const mapped = mapCite(ev.sourceId);
                    if (mapped) ev.sourceId = mapped;
                    else delete ev.sourceId;
                }
            });
        }
        if (Array.isArray(obj.regulatoryEntries)) {
            obj.regulatoryEntries.forEach((re) => {
                if (Array.isArray(re?.sourceIds)) re.sourceIds = fixList(re.sourceIds);
            });
        }
        if (Array.isArray(obj.comparisonTables)) {
            obj.comparisonTables.forEach((tbl) => {
                if (Array.isArray(tbl?.rowEvidence)) {
                    tbl.rowEvidence.forEach((re) => {
                        if (Array.isArray(re?.sourceIds)) re.sourceIds = fixList(re.sourceIds);
                    });
                }
            });
        }
        return obj;
    };

    const sanitized1 = parsedAttempt1.ok ? sanitizeReportCitations(parsedAttempt1.value) : null;
    let validation = sanitized1
        ? validateStructuredResponse(sanitized1, validationOpts)
        : { valid: false, errors: [{ path: "$", code: "PARSE_ERROR", message: parsedAttempt1.error }], warnings: [] };

    let chosenObj = sanitized1;
    let repaired = Boolean(parsedAttempt1.repaired);

    // At most 1 controlled repair attempt for invalid / timeline-violating / missing-tech output
    if (!validation.valid) {
        emit({ phase: "validating", retrying: true, errorCount: validation.errors.length });
        try {
            const repairMessages = buildRepairPrompt({
                originalPayload: rawOutput,
                errors: validation.errors,
                targetType: classification.primaryType,
            });
            const repairRes = await generateFn({
                task: "chat",
                temperature: 0.1,
                maxTokens: researchMaxTokens,
                responseFormat: { type: "json_object" },
                signal,
                tenantId,
                requestId,
                messages: repairMessages,
            });

            const parsedAttempt2 = parseJsonCandidate(repairRes?.content || "");
            if (parsedAttempt2.ok) {
                const san2 = sanitizeReportCitations(parsedAttempt2.value);
                const v2 = validateStructuredResponse(san2, validationOpts);
                if (v2.valid) {
                    chosenObj = san2;
                    validation = v2;
                    repaired = true;
                }
            }
        } catch (repairErr) {
            if (repairErr?.code === "AI_CANCELLED" || signal?.aborted) throw repairErr;
        }
    }

    if (validation.valid && chosenObj) {
        const warnings = [...(validation.warnings || [])];
        const normalized = normalizeStructuredResponse(chosenObj, {
            retrievedSources: classification.needsResearch
                ? allRetrievedSources
                : (allRetrievedSources.length ? allRetrievedSources : null),
            researchMeta,
            warnings,
            userConstraints,
        });

        const markdownFallback = envelopeToMarkdown(normalized);
        const sectionCoverage = buildSectionCoverageChecklist(normalized, researchMeta?.researchDomain);
        const incompleteSections = sectionCoverage.filter((s) => s.status !== "completed");
        const timelineValidation = researchMeta?.researchDomain === "ai_legislation" ? validateEuAiActTimeline(markdownFallback) : null;
        const penaltyValidation = researchMeta?.researchDomain === "ai_legislation" ? validateArticle99Penalties(markdownFallback) : null;
        const baseRetrieval = researchMeta?.pipelineStatus?.retrieval || (allRetrievedSources.length > 0 ? "SOURCES_RETRIEVED" : "RETRIEVAL_FAILED");
        const baseEvidence = researchMeta?.pipelineStatus?.evidence || (allRetrievedSources.length > 0 ? "EVIDENCE_PARTIAL" : "NOT_STARTED");
        const synthesisState = sectionCoverage.length > 0 && incompleteSections.length > 0
            ? "PARTIAL"
            : (timelineValidation && !timelineValidation.valid) || (penaltyValidation && !penaltyValidation.valid)
              ? "PARTIAL"
              : "COMPLETED";
        const pipelineStatus = computePipelineStatus({
            retrievalStatus: baseRetrieval,
            evidenceStatus: baseEvidence,
            synthesisStatus: synthesisState,
            renderingStatus: "NOT_STARTED",
        });

        normalized.sectionCoverage = sectionCoverage;
        normalized.timelineValidation = timelineValidation;
        normalized.penaltyValidation = penaltyValidation;
        normalized.pipelineStatus = pipelineStatus;
        if (researchMeta) {
            researchMeta.pipelineStatus = pipelineStatus;
            researchMeta.sectionCoverage = sectionCoverage;
        }
        // Only mark COMPLETED when ALL stages (retrieval, evidence, synthesis) truly succeeded!
        if (pipelineStatus.overallStatus !== "COMPLETED" && normalized.researchStatus === "completed") {
            normalized.researchStatus = "partially_completed";
        }

        emit({
            structured: normalized,
            sources: normalized.sources || [],
            meta: {
                responseType: normalized.type,
                schemaVersion: SCHEMA_VERSION,
                researchMeta,
                pipelineStatus,
            },
        });

        const researchRecordPayload = classification.needsResearch
            ? {
                  query: message.slice(0, 2000),
                  researchMode: classification.researchMode,
                  researchStatus: String(normalized.researchStatus || researchMeta?.researchStatus || "PARTIALLY_COMPLETED").toUpperCase(),
                  isVolatileDomain: Boolean(researchMeta?.scope?.isVolatileDomain),
                  searchQueries: researchMeta?.queriesRun || [],
                  providersAttempted: researchMeta?.providersAttempted || [],
                  providerUsed: researchMeta?.provider || null,
                  jurisdictionCoverage: researchMeta?.jurisdictionCoverage || [],
                  retrievalDiagnostics: researchMeta?.retrievalDiagnostics || [],
                  executionTrace: researchMeta?.executionTrace || [],
                  sources: normalized.sources || [],
                  evidence: normalized.evidence || [],
                  citationMappings: (normalized.sections || []).map((s) => ({ heading: s.heading, citationIds: s.citationIds || [] })),
                  reportSnapshot: normalized,
                  sourceVersionHash: researchMeta?.sourceVersionHash || null,
                  retrievedAt: researchMeta?.retrievedAt ? new Date(researchMeta.retrievedAt) : new Date(),
                  expiresAt: researchMeta?.scope?.isVolatileDomain ? new Date() : new Date(Date.now() + 24 * 60 * 60 * 1000),
              }
            : null;

        return {
            content: introText ? `${introText}\n\n${markdownFallback}` : markdownFallback,
            introText,
            structuredData: normalized,
            sources: normalized.sources || [],
            schemaVersion: SCHEMA_VERSION,
            researchMode: classification.researchMode,
            researchMeta,
            researchRecordPayload,
            classification,
            metrics: {
                ...streamMetrics,
                totalMs: Date.now() - startedAt,
            },
            validation: { valid: true, repaired, fellBack: false, warnings },
            durationMs: Date.now() - startedAt,
        };
    }

    // Safe fallback: never render broken/contradictory components or a truncated `# Title` fragment!
    // Only reuse chosenObj directly when it contains substantive report content; otherwise regenerate full Markdown.
    let fallbackText = "";
    const hasSubstantiveBody = Boolean(
        chosenObj &&
        ((Array.isArray(chosenObj.sections) && chosenObj.sections.length >= 2) ||
            (typeof chosenObj.body === "string" && chosenObj.body.trim().length >= 300) ||
            (typeof chosenObj.summary === "string" && chosenObj.summary.trim().length >= 250)),
    );
    if (introText && hasSubstantiveBody) {
        fallbackText = `${introText}\n\n${envelopeToMarkdown(
            normalizeStructuredResponse(
                { ...chosenObj, type: "simple_answer", body: chosenObj.body || "" },
                { retrievedSources: classification.needsResearch ? allRetrievedSources : null, researchMeta },
            ),
        )}`;
    } else if (hasSubstantiveBody) {
        fallbackText = envelopeToMarkdown(
            normalizeStructuredResponse(
                { ...chosenObj, type: "simple_answer", body: chosenObj.body || "" },
                { retrievedSources: classification.needsResearch ? allRetrievedSources : null, researchMeta },
            ),
        );
    } else {
        try {
            const plainMessages = buildStreamingPrompt({
                classification: { ...classification, primaryType: "simple_answer", structured: false },
                userMessage: message,
                pastMessages,
                retrievedSources: allRetrievedSources,
                teamContext,
                platformKnowledge,
            });
            const fallbackRes = await generateFn({
                task: "chat",
                temperature: 0.4,
                maxTokens,
                signal,
                tenantId,
                requestId,
                messages: plainMessages,
            });
            fallbackText = fallbackRes?.content || "";
        } catch (fallbackErr) {
            if (fallbackErr?.code === "AI_CANCELLED" || signal?.aborted) throw fallbackErr;
            fallbackText = introText || sanitizeErrorMessage(rawOutput).slice(0, 1200) || "I couldn't format this response cleanly. Please try again.";
        }
    }

    const fallbackPipelineStatus = computePipelineStatus({
        retrievalStatus: researchMeta?.pipelineStatus?.retrieval || (allRetrievedSources.length > 0 ? "SOURCES_RETRIEVED" : "RETRIEVAL_FAILED"),
        evidenceStatus: researchMeta?.pipelineStatus?.evidence || (allRetrievedSources.length > 0 ? "EVIDENCE_PARTIAL" : "NOT_STARTED"),
        synthesisStatus: fallbackText && fallbackText.length > 400 ? "PARTIAL" : "FAILED",
        renderingStatus: "NOT_STARTED",
    });
    if (researchMeta) researchMeta.pipelineStatus = fallbackPipelineStatus;

    // CRITICAL FIX: Previously `if (!introText) emit({ token: fallbackText })` silently DROPPED the full
    // 6,400+ char fallback report whenever an intro paragraph had already streamed!
    if (introText && fallbackText && fallbackText !== introText) {
        emit({ replaceContent: fallbackText, pipelineStatus: fallbackPipelineStatus });
    } else if (!introText && fallbackText) {
        emit({ token: fallbackText });
    }
    if (allRetrievedSources.length > 0) emit({ sources: allRetrievedSources });

    const fallbackRecordPayload = classification.needsResearch
        ? {
              query: message.slice(0, 2000),
              researchMode: classification.researchMode,
              researchStatus: fallbackPipelineStatus.overallStatus,
              isVolatileDomain: Boolean(researchMeta?.scope?.isVolatileDomain),
              searchQueries: researchMeta?.queriesRun || [],
              providersAttempted: researchMeta?.providersAttempted || [],
              providerUsed: researchMeta?.provider || null,
              jurisdictionCoverage: researchMeta?.jurisdictionCoverage || [],
              retrievalDiagnostics: researchMeta?.retrievalDiagnostics || [],
              executionTrace: researchMeta?.executionTrace || [],
              sources: allRetrievedSources,
              evidence: [],
              citationMappings: [],
              reportSnapshot: null,
              sourceVersionHash: researchMeta?.sourceVersionHash || null,
              retrievedAt: researchMeta?.retrievedAt ? new Date(researchMeta.retrievedAt) : new Date(),
              expiresAt: researchMeta?.scope?.isVolatileDomain ? new Date() : new Date(Date.now() + 24 * 60 * 60 * 1000),
          }
        : null;

    return {
        content: fallbackText,
        introText,
        structuredData: null,
        sources: allRetrievedSources,
        schemaVersion: null,
        researchMode: classification.researchMode,
        researchMeta,
        pipelineStatus: fallbackPipelineStatus,
        researchRecordPayload: fallbackRecordPayload,
        classification,
        metrics: {
            ...streamMetrics,
            totalMs: Date.now() - startedAt,
        },
        validation: {
            valid: false,
            repaired,
            fellBack: true,
            errors: validation.errors,
        },
        durationMs: Date.now() - startedAt,
    };
}

module.exports = {
    orchestrateShastraResponse,
    streamIntroAndStructuredJson,
    parseJsonCandidate,
    extractUserDocumentAttachments,
    isStructuredEngineEnabled,
    STRUCTURED_DELIMITER,
};
