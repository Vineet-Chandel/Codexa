const crypto = require("crypto");
const BotConversation = require("../../models/botConversation");
const BotMessage = require("../../models/botMessage");
const ResearchRecord = require("../../models/researchRecord");
const TeamMember = require("../../models/teamMember");
const { BOT_SYSTEM_PROMPT } = require("../../config/botKnowledge");
const { orchestrateShastraResponse } = require("../../services/shastra/responseOrchestrator");
const { generateChatCompletion } = require("../../services/ai/aiRouter");
const { sanitizeErrorMessage } = require("../../services/ai/aiErrorClassifier");
const { getSockets } = require("../Services/OnlineUserManager");

const MAX_TOKENS = 4500;
const SESSION_RETENTION_MS = 5 * 60 * 1000;
const MAX_REPLAY_EVENTS = 500;

// Active & recently completed stream sessions scoped by requestId (for cancel & reconnect replay)
const activeStreams = new Map();

// Bounded low-cardinality observability counters
const streamMetrics = {
    requestsReceived: 0,
    requestsAccepted: 0,
    streamsStarted: 0,
    streamsCompleted: 0,
    streamsCancelled: 0,
    streamsErrored: 0,
    midStreamInterruptions: 0,
    validationFailures: 0,
    totalTtftMs: 0,
    ttftSamples: 0,
    totalDurationMs: 0,
    durationSamples: 0,
    totalChunkDelayMs: 0,
    chunkDelaySamples: 0,
};

function getAIStreamMetrics() {
    return {
        ...streamMetrics,
        activeStreams: Array.from(activeStreams.values()).filter((s) => s.status === "streaming").length,
        avgTtftMs: streamMetrics.ttftSamples ? Math.round(streamMetrics.totalTtftMs / streamMetrics.ttftSamples) : 0,
        avgDurationMs: streamMetrics.durationSamples ? Math.round(streamMetrics.totalDurationMs / streamMetrics.durationSamples) : 0,
        avgChunkDelayMs: streamMetrics.chunkDelaySamples ? Math.round(streamMetrics.totalChunkDelayMs / streamMetrics.chunkDelaySamples) : 0,
    };
}

function sendToUser(userId, payload, fallbackSocket = null) {
    const serialized = JSON.stringify(payload);
    let sent = false;
    if (typeof getSockets === "function") {
        const sockets = getSockets(userId);
        if (sockets && sockets.size > 0) {
            for (const ws of sockets) {
                if (ws.readyState === 1) {
                    try {
                        ws.send(serialized);
                        sent = true;
                    } catch {
                        // ignore closed socket race
                    }
                }
            }
        }
    }
    if (!sent && fallbackSocket && fallbackSocket.readyState === 1) {
        try {
            fallbackSocket.send(serialized);
            sent = true;
        } catch {
            // ignore closed socket race
        }
    }
    return sent;
}

function scheduleCleanup(requestId) {
    const timer = setTimeout(() => {
        activeStreams.delete(requestId);
    }, SESSION_RETENTION_MS);
    if (typeof timer.unref === "function") timer.unref();
}

function recordAndEmit(session, event, fallbackSocket) {
    if (session.replayBuffer.length >= MAX_REPLAY_EVENTS) {
        session.replayBuffer.shift();
    }
    session.replayBuffer.push(event);
    sendToUser(session.userId, event, fallbackSocket);
}

async function generateQuickTitle(userText) {
    try {
        const prompt = `Create a short 3-5 word concise title and classify into one of: ["Coding", "Architecture", "DSA", "Roadmap", "Debugging", "Research", "DevConnect", "ProjectManager", "DevToolkit", "General"]. Return pure JSON only: {"title":"...","topic":"..."}.\n\nUser Message: "${userText.slice(0, 300)}"`;
        const { content } = await generateChatCompletion({
            task: "chat_fast",
            temperature: 0.3,
            maxTokens: 60,
            responseFormat: { type: "json_object" },
            timeoutMs: 12_000,
            messages: [{ role: "user", content: prompt }],
        });
        const parsed = JSON.parse(content);
        const validTopics = ["Coding", "Architecture", "DSA", "Roadmap", "Debugging", "Research", "DevConnect", "ProjectManager", "DevToolkit", "General"];
        return {
            title: parsed.title || userText.slice(0, 32),
            topic: validTopics.includes(parsed.topic) ? parsed.topic : "General",
        };
    } catch {
        return {
            title: userText.slice(0, 32) + (userText.length > 32 ? "..." : ""),
            topic: "General",
        };
    }
}

/**
 * Handles `does: "ai:request"` over the existing authenticated WebSocket.
 * Streams genuine provider chunks immediately with monotonic sequence numbers.
 */
async function handleAIRequest(socket, data, deps = {}) {
    streamMetrics.requestsReceived += 1;
    const userId = socket?.userId;
    if (!userId) return;

    const requestId = typeof data?.requestId === "string" && data.requestId.trim()
        ? data.requestId.trim()
        : `req_${crypto.randomBytes(6).toString("hex")}`;
    const conversationId = data?.conversationId;
    const prompt = typeof data?.prompt === "string" ? data.prompt.trim() : "";
    const regenerateMessageId = data?.regenerateMessageId || null;
    const researchMode = ["auto", "quick", "deep", "off"].includes(data?.researchMode) ? data.researchMode : "auto";
    const responseMode = ["auto", "conversational", "structured"].includes(data?.responseMode) ? data.responseMode : "auto";
    const webResearch = Boolean(data?.webResearch);
    const language = typeof data?.language === "string" ? data.language : "english";

    if (!conversationId || (!prompt && !regenerateMessageId)) {
        sendToUser(userId, {
            type: "ai:stream:error",
            requestId,
            conversationId: conversationId || null,
            messageId: data?.messageId || null,
            sequenceNumber: 0,
            error: "conversationId and prompt are required.",
            partialPreserved: false,
        }, socket);
        return;
    }

    // Strict ownership verification — never leak or mutate another user's conversation
    const ConvoModel = deps.ConversationModel || BotConversation;
    const MsgModel = deps.MessageModel || BotMessage;
    const conversation = await ConvoModel.findOne({ _id: conversationId, userId });
    if (!conversation) {
        sendToUser(userId, {
            type: "ai:stream:error",
            requestId,
            conversationId,
            messageId: data?.messageId || null,
            sequenceNumber: 0,
            error: "Conversation not found or access denied.",
            partialPreserved: false,
        }, socket);
        return;
    }

    // Protect against duplicate requestId submission
    if (activeStreams.has(requestId)) {
        return;
    }

    let userMsg = null;
    let assistantMsgTarget = null;
    let effectivePrompt = prompt;
    let earlierMsgs = [];

    if (regenerateMessageId) {
        assistantMsgTarget = await MsgModel.findOne({ _id: regenerateMessageId, conversationId, role: "assistant" });
        if (!assistantMsgTarget) {
            sendToUser(userId, {
                type: "ai:stream:error",
                requestId,
                conversationId,
                messageId: regenerateMessageId,
                sequenceNumber: 0,
                error: "Assistant message not found.",
                partialPreserved: false,
            }, socket);
            return;
        }
        assistantMsgTarget.previousContent.push({
            content: assistantMsgTarget.content,
            createdAt: assistantMsgTarget.updatedAt || assistantMsgTarget.createdAt,
        });
        earlierMsgs = await MsgModel.find({
            conversationId,
            createdAt: { $lt: assistantMsgTarget.createdAt },
        }).sort({ createdAt: -1 }).limit(12).select("role content structuredData sources").lean();
        earlierMsgs.reverse();
        const lastUser = [...earlierMsgs].reverse().find((m) => m.role === "user");
        effectivePrompt = lastUser?.content || prompt;
        if (lastUser) earlierMsgs = earlierMsgs.filter((m) => m._id !== lastUser._id);
    } else {
        userMsg = await MsgModel.create({
            conversationId,
            role: "user",
            content: prompt,
        });
        earlierMsgs = await MsgModel.find({
            conversationId,
            _id: { $ne: userMsg._id },
        }).sort({ createdAt: -1 }).limit(12).select("role content structuredData sources").lean();
        earlierMsgs.reverse();
    }

    const messageId = assistantMsgTarget ? String(assistantMsgTarget._id) : (data?.messageId || `msg_${crypto.randomBytes(6).toString("hex")}`);
    const abortController = new AbortController();
    const session = {
        requestId,
        userId: String(userId),
        conversationId: String(conversationId),
        messageId,
        abortController,
        seq: 0,
        partialText: "",
        status: "streaming",
        replayBuffer: [],
        createdAt: Date.now(),
    };
    activeStreams.set(requestId, session);
    streamMetrics.requestsAccepted += 1;
    streamMetrics.streamsStarted += 1;

    const nextSeq = () => {
        session.seq += 1;
        return session.seq;
    };

    recordAndEmit(session, {
        type: "ai:stream:started",
        requestId,
        conversationId: session.conversationId,
        userMessageId: userMsg ? String(userMsg._id) : null,
        messageId,
        sequenceNumber: nextSeq(),
        responseMode,
    }, socket);

    let teamContext = "";
    if (!deps.skipTeamLookup) {
        try {
            const memberships = await TeamMember.find({ userId, status: "active" }).populate("teamId", "name");
            const activeTeams = memberships.map((m) => m.teamId).filter(Boolean);
            if (activeTeams.length > 0 && /\b(?:team|project|codesarthi|codesarthi|goal|workspace)\b/i.test(effectivePrompt)) {
                teamContext = `Active CodeSarthi teams: ${activeTeams.map((t) => `"${t.name}" (ID: ${t._id})`).join(", ")}.`;
            }
        } catch {
            // non-fatal
        }
    }

    let firstDeltaEmitted = false;
        const statusMap = {
        planning: "Understanding request…",
        researching: "Searching verified sources…",
        research_done: "Synthesizing retrieved evidence…",
        generating: "Generating response…",
        validating: "Validating citations & consistency…",
    };

    const orchestrate = deps.orchestrateFn || orchestrateShastraResponse;

    try {
        const result = await orchestrate({
            message: effectivePrompt,
            pastMessages: earlierMsgs,
            researchMode,
            responseMode,
            webResearchEnabled: webResearch,
            preferredLanguage: language,
            teamContext,
            platformKnowledge: BOT_SYSTEM_PROMPT,
            maxTokens: MAX_TOKENS,
            signal: abortController.signal,
            tenantId: String(userId),
            conversationId: String(conversationId),
            requestId,
            streamStructuredIntro: true,
            emit: (payload) => {
                if (abortController.signal.aborted) return false;
                if (payload.phase) {
                    const label = payload.detail
                        ? payload.detail
                        : payload.stage === "verifying" || payload.stage === "VERIFYING" || payload.stage === "CITATION_VALIDATION"
                          ? `Validating ${payload.sourceCount || ""} citations & evidence…`.replace(/\s+/g, " ")
                          : payload.stage === "SOURCES_CLASSIFIED"
                            ? "Classifying legal statuses & relevance…"
                            : payload.stage === "EVIDENCE_EXTRACTED" || payload.stage === "EXTRACTING"
                              ? "Extracting regulatory tables & clauses…"
                              : payload.stage === "EVIDENCE_VALIDATED"
                                ? "Validating commodity relevance & dockets…"
                                : payload.stage === "EVALUATING"
                                  ? "Evaluating source authority tiers…"
                                  : payload.stage === "structuring"
                                    ? "Structuring validated response…"
                                    : payload.retrying
                                      ? "Repairing consistency issues…"
                                      : (statusMap[payload.phase] || "Processing…");
                    recordAndEmit(session, {
                        type: "ai:stream:status",
                        requestId,
                        conversationId: session.conversationId,
                        messageId,
                        sequenceNumber: nextSeq(),
                        status: payload.researchStatus || payload.phase,
                        stage: payload.stage || null,
                        detail: label,
                    }, socket);
                    return true;
                }
                if (payload.replaceContent) {
                    firstDeltaEmitted = true;
                    session.partialText = payload.replaceContent;
                    recordAndEmit(session, {
                        type: "ai:stream:replace",
                        requestId,
                        conversationId: session.conversationId,
                        messageId,
                        sequenceNumber: nextSeq(),
                        content: payload.replaceContent,
                        pipelineStatus: payload.pipelineStatus || null,
                    }, socket);
                    return true;
                }
                if (payload.token) {
                    firstDeltaEmitted = true;
                    session.partialText += payload.token;
                    recordAndEmit(session, {
                        type: "ai:stream:delta",
                        requestId,
                        conversationId: session.conversationId,
                        messageId,
                        sequenceNumber: nextSeq(),
                        contentDelta: payload.token,
                    }, socket);
                    return true;
                }
                if (payload.structured) {
                    recordAndEmit(session, {
                        type: "ai:stream:block",
                        requestId,
                        conversationId: session.conversationId,
                        messageId,
                        sequenceNumber: nextSeq(),
                        block: payload.structured,
                        meta: payload.meta || null,
                    }, socket);
                    return true;
                }
                if (payload.sources && payload.sources.length > 0) {
                    recordAndEmit(session, {
                        type: "ai:stream:citation",
                        requestId,
                        conversationId: session.conversationId,
                        messageId,
                        sequenceNumber: nextSeq(),
                        sources: payload.sources,
                    }, socket);
                    return true;
                }
                return true;
            },
        });

        if (abortController.signal.aborted) {
            throw Object.assign(new Error("Cancelled"), { code: "AI_CANCELLED" });
        }

        if (!result.validation?.valid) {
            streamMetrics.validationFailures += 1;
        }

        // Persist completed assistant message
        let savedMsg;
        if (assistantMsgTarget) {
            assistantMsgTarget.content = result.content || session.partialText;
            assistantMsgTarget.schemaVersion = result.schemaVersion || null;
            assistantMsgTarget.structuredData = result.structuredData || null;
            assistantMsgTarget.sources = result.sources || [];
            assistantMsgTarget.researchMode = result.researchMode || "none";
            assistantMsgTarget.researchMeta = result.researchMeta || null;
            assistantMsgTarget.followUps = result.structuredData?.suggestedFollowUps || [];
            savedMsg = await assistantMsgTarget.save();
        } else {
            savedMsg = await MsgModel.create({
                conversationId,
                role: "assistant",
                content: result.content || session.partialText || "I couldn't generate a response at this moment.",
                schemaVersion: result.schemaVersion || null,
                structuredData: result.structuredData || null,
                sources: result.sources || [],
                researchMode: result.researchMode || "none",
                researchMeta: result.researchMeta || null,
                followUps: result.structuredData?.suggestedFollowUps || [],
            });
        }

        session.messageId = String(savedMsg._id);
        session.status = "completed";

        // Persist traceable research record (non-fatal if DB write fails)
        if (result.researchRecordPayload) {
            const RecordModel = deps.ResearchRecordModel || ResearchRecord;
            try {
                await RecordModel.create({
                    ...result.researchRecordPayload,
                    userId,
                    conversationId,
                    messageId: savedMsg._id,
                });
            } catch (recErr) {
                console.warn("⚠️ Failed to persist ResearchRecord:", recErr.message);
            }
        }

        if (result.metrics?.ttftMs != null) {
            streamMetrics.totalTtftMs += result.metrics.ttftMs;
            streamMetrics.ttftSamples += 1;
        }
        if (result.durationMs != null) {
            streamMetrics.totalDurationMs += result.durationMs;
            streamMetrics.durationSamples += 1;
        }
        if (result.metrics?.avgChunkDelayMs) {
            streamMetrics.totalChunkDelayMs += result.metrics.avgChunkDelayMs;
            streamMetrics.chunkDelaySamples += 1;
        }
        streamMetrics.streamsCompleted += 1;

        // Update conversation summary & optional auto-title on first turn
        const previewText = effectivePrompt.slice(0, 80) + (effectivePrompt.length > 80 ? "..." : "");
        let updatedTitle = conversation.title;
        let updatedTopic = conversation.topic;
        if (!regenerateMessageId && conversation.title === "New Chat" && !deps.skipAutoTitle) {
            const meta = await generateQuickTitle(effectivePrompt);
            updatedTitle = meta.title;
            updatedTopic = meta.topic;
        }

        await ConvoModel.findByIdAndUpdate(conversationId, {
            title: updatedTitle,
            topic: updatedTopic,
            lastMessagePreview: previewText,
            updatedAt: new Date(),
        });

        const finalPipeline = result.pipelineStatus || result.researchMeta?.pipelineStatus || null;
        const completedPipeline = finalPipeline ? { ...finalPipeline, rendering: "FINALIZED" } : null;
        const finalText = savedMsg.content || "";
        const shouldSendFinalContent = Boolean(result.validation?.fellBack || (finalText && finalText.length > (session.partialText || "").length));

        recordAndEmit(session, {
            type: "ai:stream:completed",
            requestId,
            conversationId: session.conversationId,
            messageId: String(savedMsg._id),
            tempMessageId: messageId,
            sequenceNumber: nextSeq(),
            followUps: savedMsg.followUps || [],
            researchMeta: completedPipeline && savedMsg.researchMeta ? { ...savedMsg.researchMeta, pipelineStatus: completedPipeline } : (savedMsg.researchMeta || null),
            pipelineStatus: completedPipeline,
            finalContentLength: finalText.length,
            finalContent: shouldSendFinalContent && !result.structuredData ? finalText : null,
            meta: !regenerateMessageId ? { title: updatedTitle, topic: updatedTopic } : null,
            metrics: result.metrics || null,
        }, socket);
    } catch (err) {
        if (err?.code === "AI_CANCELLED" || abortController.signal.aborted) {
            session.status = "cancelled";
            streamMetrics.streamsCancelled += 1;

            // Retain partial text safely on cancellation
            let savedPartialId = messageId;
            if (session.partialText && !assistantMsgTarget) {
                try {
                    const partialDoc = await MsgModel.create({
                        conversationId,
                        role: "assistant",
                        content: session.partialText,
                        researchMode,
                    });
                    savedPartialId = String(partialDoc._id);
                } catch {
                    // non-fatal
                }
            }

            recordAndEmit(session, {
                type: "ai:stream:cancelled",
                requestId,
                conversationId: session.conversationId,
                messageId: savedPartialId,
                tempMessageId: messageId,
                sequenceNumber: nextSeq(),
                partialPreserved: Boolean(session.partialText),
            }, socket);
        } else {
            session.status = "error";
            streamMetrics.streamsErrored += 1;
            const isMidStream = firstDeltaEmitted || err?.phase === "mid_stream";
            if (isMidStream) streamMetrics.midStreamInterruptions += 1;

            recordAndEmit(session, {
                type: "ai:stream:error",
                requestId,
                conversationId: session.conversationId,
                messageId,
                sequenceNumber: nextSeq(),
                phase: isMidStream ? "mid_stream" : "pre_token",
                error: sanitizeErrorMessage(err?.message || "Stream interrupted. Please try again."),
                partialPreserved: Boolean(session.partialText),
            }, socket);
        }
    } finally {
        scheduleCleanup(requestId);
    }
}

/**
 * Handles `does: "ai:cancel"` — idempotent, strictly user-scoped.
 */
function handleAICancel(socket, data) {
    const userId = socket?.userId;
    const requestId = data?.requestId;
    if (!userId || !requestId) return false;
    const session = activeStreams.get(requestId);
    if (!session || session.userId !== String(userId)) return false;
    if (session.status !== "streaming" || session.abortController.signal.aborted) return false;
    session.abortController.abort(Object.assign(new Error("Cancelled by user"), { code: "AI_CANCELLED" }));
    return true;
}

/**
 * Handles `does: "ai:resume"` — replays strictly unseen events (`sequenceNumber > lastSeq`)
 * for the owning authenticated user only (zero duplicate text!).
 */
function handleAIResume(socket, data) {
    const userId = socket?.userId;
    const requestId = data?.requestId;
    const lastSeq = Number(data?.lastSeq) || 0;
    if (!userId || !requestId) return false;
    const session = activeStreams.get(requestId);
    if (!session || session.userId !== String(userId)) return false;
    const missed = session.replayBuffer.filter((ev) => (ev.sequenceNumber || 0) > lastSeq);
    for (const ev of missed) {
        sendToUser(userId, ev, socket);
    }
    return true;
}

module.exports = {
    handleAIRequest,
    handleAICancel,
    handleAIResume,
    getAIStreamMetrics,
    activeStreams,
};
