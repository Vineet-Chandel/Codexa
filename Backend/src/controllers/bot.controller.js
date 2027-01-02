const crypto = require("crypto");
const redis = require("../configs/redis");
const { BOT_SYSTEM_PROMPT } = require("../config/botKnowledge");
const mongoose = require("mongoose");
const BotConversation = require("../models/botConversation");
const BotMessage = require("../models/botMessage");
const ResearchRecord = require("../models/researchRecord");
const TeamMember = require("../models/teamMember");
const {
    generateChatCompletion,
    streamChatCompletion,
} = require("../services/ai/aiRouter");
const { sanitizeErrorMessage } = require("../services/ai/aiErrorClassifier");
const { orchestrateShastraResponse } = require("../services/shastra/responseOrchestrator");

const CACHE_TTL_SECONDS = 60 * 60 * 24; // 24 hours
const MAX_TOKENS = 3500;

/**
 * Safe SSE lifecycle wrapper:
 * - prevents duplicate terminal events ([DONE] + error)
 * - skips writes after client disconnect
 * - propagates client disconnect via AbortController (listening to res "close", not req "close")
 */
function createSseSession(res) {
    const abortController = new AbortController();
    let ended = false;

    const onClose = () => {
        if (!res.writableEnded) {
            abortController.abort();
        }
    };
    res.on("close", onClose);

    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");
    res.setHeader("X-Accel-Buffering", "no");
    res.flushHeaders();

    const isOpen = () => !ended && !res.writableEnded && !res.destroyed;

    return {
        signal: abortController.signal,
        isOpen,
        send: (payload) => {
            if (!isOpen()) return false;
            res.write(`data: ${JSON.stringify(payload)}\n\n`);
            return true;
        },
        endDone: () => {
            if (ended) return;
            ended = true;
            res.off("close", onClose);
            if (!res.writableEnded && !res.destroyed) {
                res.write(`data: [DONE]\n\n`);
                res.end();
            }
        },
        endError: (message, code = "STREAM_INTERRUPTED") => {
            if (ended) return;
            ended = true;
            res.off("close", onClose);
            if (!res.writableEnded && !res.destroyed) {
                res.write(`data: ${JSON.stringify({ error: sanitizeErrorMessage(message), code })}\n\n`);
                res.end();
            }
        },
        cleanup: () => {
            ended = true;
            res.off("close", onClose);
        },
    };
}

/**
 * Normalize a question for cache keying:
 * lowercase, trim whitespace, collapse multiple spaces.
 */
function normalizeQuestion(text) {
    return text.toLowerCase().trim().replace(/\s+/g, " ");
}

/**
 * Hash a normalized question to a short Redis key.
 */
function hashQuestion(normalized, userName = "") {
    const rawKey = `${normalized}:${userName.toLowerCase().trim()}`;
    return "bot:v2:cache:" + crypto.createHash("sha256").update(rawKey).digest("hex").slice(0, 32);
}

/**
 * Helper: Get Language Instruction
 */
function getLanguageInstruction(language = 'hinglish') {
    const lang = (language || 'hinglish').toLowerCase();
    let instruction = `\n\n=====================================================\nLANGUAGE INSTRUCTION\n=====================================================\n`;
    if (lang === 'english') {
        instruction += `Respond in natural English.`;
    } else if (lang === 'hindi') {
        instruction += `Respond in natural Hindi while preserving standard English technical terminology. Do not translate programming terminology awkwardly.`;
    } else {
        instruction += `Respond naturally in Hinglish (a natural mix of Hindi and English). Use English technical terminology where appropriate. Do not translate programming terminology awkwardly. Maintain the same intelligence, reasoning quality, formatting and feature behavior regardless of language.`;
    }
    return instruction;
}

/**
 * Stream a plain string back to the client as SSE chunks.
 * Used for cache hits — identical UX to a live Groq call.
 */
async function streamCachedResponse(res, text, metaData = {}) {
    if (metaData.userMessageId) {
        res.write(`data: ${JSON.stringify({ userMessageId: metaData.userMessageId })}\n\n`);
    }
    const chunkSize = 12; // characters per fake chunk
    for (let i = 0; i < text.length; i += chunkSize) {
        const chunk = text.slice(i, i + chunkSize);
        res.write(`data: ${JSON.stringify({ token: chunk })}\n\n`);
        await new Promise((r) => setTimeout(r, 10));
    }
    if (metaData.messageId) {
        res.write(`data: ${JSON.stringify({ messageId: metaData.messageId })}\n\n`);
    }
    if (metaData.title || metaData.topic) {
        res.write(`data: ${JSON.stringify({ meta: { title: metaData.title, topic: metaData.topic } })}\n\n`);
    }
    res.write(`data: [DONE]\n\n`);
    res.end();
}

/**
 * Helper: Generate auto-title and topic using fast model
 */
async function generateTitleAndTopic(userText) {
    try {
        const prompt = `You are a helpful conversation categorizer for a technical engineering & research copilot. For the user message below, create a short 3-5 word concise title and classify it into exactly one of these topics: ["Coding", "Architecture", "DSA", "Roadmap", "Debugging", "Research", "DevConnect", "ProjectManager", "DevToolkit", "General"]. Return pure valid JSON only in this exact format: {"title": "...", "topic": "..."}. Do not include markdown formatting or quotes around the JSON object.\n\nUser Message: "${userText.slice(0, 300)}"`;
        const { content } = await generateChatCompletion({
            task: "chat_fast",
            temperature: 0.3,
            maxTokens: 60,
            responseFormat: { type: "json_object" },
            timeoutMs: 12_000,
            messages: [{ role: "user", content: prompt }],
        });
        const parsed = JSON.parse(content);
        const title = parsed.title || userText.slice(0, 30) + "...";
        const validTopics = ["Coding", "Architecture", "DSA", "Roadmap", "Debugging", "Research", "DevConnect", "ProjectManager", "DevToolkit", "General"];
        const topic = validTopics.includes(parsed.topic) ? parsed.topic : "General";
        return { title, topic };
    } catch (err) {
        console.warn("⚠️ Title generation failed, using fallback:", err.message);
        return {
            title: userText.slice(0, 32) + (userText.length > 32 ? "..." : ""),
            topic: "General",
        };
    }
}

/**
 * Legacy standalone endpoint
 * POST /api/bot/chat
 */
const botChat = async (req, res) => {
    try {
        const { message, userName = "" } = req.body;

        if (!message || typeof message !== "string" || message.trim().length === 0) {
            return res.status(400).json({ error: "Message is required." });
        }

        if (message.trim().length > 1000) {
            return res.status(400).json({ error: "Message too long. Please keep it under 1000 characters." });
        }

        const sse = createSseSession(res);
        let activeStream = null;

        const normalized = normalizeQuestion(message);
        const cacheKey = hashQuestion(normalized, userName);

        const isGreetingOrShort = normalized.length < 25 || /^(hi|hello|hey|yo|namaste|good morning|good evening|good afternoon|thanks|thank you|bye|see you|how are you|what can you do)[\s!.?]*$/i.test(normalized);

        let cached = null;
        if (!isGreetingOrShort) {
            try {
                cached = await redis.get(cacheKey);
            } catch (redisErr) {
                console.warn("⚠️ Redis read error (bot cache):", redisErr.message);
            }
        }

        if (cached) {
            sse.cleanup();
            return streamCachedResponse(res, cached);
        }

        const cleanName = userName ? userName.trim() : "";
        let userContext = `\n\n=====================================================\nMANDATORY FORMATTING & STRUCTURING INSTRUCTIONS\n=====================================================\n• NEAT PARAGRAPH BREAKDOWN: You MUST format your reply cleanly with well-defined paragraphs separated by line breaks (double newlines). Avoid dense, single-paragraph responses.\n• BREAK ON TOPIC CLOSURE: Once an opening greeting or a specific topic/feature description is finished, break the line immediately before introducing the next thought or question to keep the output neat, clean, and highly scannable.`;
        if (cleanName) {
            userContext += `\n• USER GREETING: The user speaking to you is named "${cleanName}". Whenever they greet you, warmly greet them back by taking their name in your opening paragraph.`;
        }

        try {
            activeStream = await streamChatCompletion({
                task: "chat",
                maxTokens: MAX_TOKENS,
                signal: sse.signal,
                tenantId: req.user?._id ? String(req.user._id) : req.ip || null,
                requestId: req.headers?.["x-request-id"] || null,
                messages: [
                    { role: "system", content: BOT_SYSTEM_PROMPT + userContext },
                    { role: "user", content: message.trim() },
                ],
            });

            let fullResponse = "";

            for await (const chunk of activeStream.stream) {
                const token = chunk.choices?.[0]?.delta?.content;
                if (token) {
                    fullResponse += token;
                    if (!sse.send({ token })) break;
                }
            }

            if (sse.isOpen()) {
                sse.endDone();
                if (!isGreetingOrShort && fullResponse.length > 0) {
                    redis
                        .setEx(cacheKey, CACHE_TTL_SECONDS, fullResponse)
                        .then(() => console.log(`✅ Bot response cached: ${cacheKey}`))
                        .catch((err) => console.warn("⚠️ Redis write error (bot cache):", err.message));
                }
            } else {
                sse.cleanup();
            }
        } catch (streamErr) {
            if (streamErr?.code === "AI_CANCELLED") {
                sse.cleanup();
                return;
            }
            console.error("❌ Bot controller stream error:", sanitizeErrorMessage(streamErr.message));
            sse.endError("Stream interrupted. Please try again.", streamErr?.phase === "mid_stream" ? "MID_STREAM_ERROR" : "STREAM_ERROR");
        }
    } catch (err) {
        console.error("❌ Bot controller error:", sanitizeErrorMessage(err.message));
        if (!res.headersSent) {
            res.status(500).json({ error: "Something went wrong. Please try again." });
        } else if (!res.writableEnded && !res.destroyed) {
            res.write(`data: ${JSON.stringify({ error: "Stream interrupted. Please try again." })}\n\n`);
            res.end();
        }
    }
};

/* =========================================================
   PERSISTENT CONVERSATION CRUD & REAL-TIME STREAMING
========================================================= */

/**
 * GET /api/conversations
 * List user's conversations with optional search across titles & messages
 */
const listConversations = async (req, res) => {
    try {
        const userId = req.user._id;
        const { archived = "false", search = "", limit = "50", cursor } = req.query;

        const query = {
            userId,
            isArchived: archived === "true",
        };

        if (cursor) {
            query.updatedAt = { $lt: new Date(cursor) };
        }

        // If search term provided, query only conversations owned by this user
        if (search && search.trim() !== "") {
            const searchRegex = new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
            const userConvoIds = await BotConversation.find({ userId }).distinct("_id");
            const matchingMsgs = await BotMessage.find({
                conversationId: { $in: userConvoIds },
                content: { $regex: searchRegex },
            }).select("conversationId");

            const msgConvoIds = matchingMsgs.map((m) => m.conversationId);
            query.$or = [{ title: searchRegex }, { _id: { $in: msgConvoIds } }];
        }

        const conversations = await BotConversation.find(query)
            .sort({ isPinned: -1, updatedAt: -1 })
            .limit(parseInt(limit, 10))
            .lean();

        res.json({ conversations });
    } catch (err) {
        console.error("❌ listConversations error:", err.message);
        res.status(500).json({ error: "Failed to load conversations." });
    }
};

/**
 * POST /api/conversations
 * Create a new empty chat conversation
 */
const createConversation = async (req, res) => {
    try {
        const userId = req.user._id;
        const { title = "New Chat", topic = "General", contextRefs = [] } = req.body;

        const conversation = await BotConversation.create({
            userId,
            title,
            topic,
            contextRefs,
        });

        res.status(201).json({ conversation });
    } catch (err) {
        console.error("❌ createConversation error:", err.message);
        res.status(500).json({ error: "Failed to create conversation." });
    }
};

/**
 * GET /api/conversations/:id
 * Retrieve a full chat thread and its messages
 */
const getConversation = async (req, res) => {
    try {
        const { id } = req.params;
        const userId = req.user._id;

        const conversation = await BotConversation.findOne({ _id: id, userId }).lean();
        if (!conversation) {
            return res.status(404).json({ error: "Conversation not found." });
        }

        const messages = await BotMessage.find({ conversationId: id }).sort({ createdAt: 1 }).lean();

        res.json({ conversation, messages });
    } catch (err) {
        console.error("❌ getConversation error:", err.message);
        res.status(500).json({ error: "Failed to retrieve conversation." });
    }
};

/**
 * PATCH /api/conversations/:id
 * Update conversation metadata (title, isPinned, isArchived, topic)
 */
const updateConversation = async (req, res) => {
    try {
        const { id } = req.params;
        const userId = req.user._id;
        const { title, isPinned, isArchived, topic } = req.body;

        const updateFields = {};
        if (title !== undefined) updateFields.title = title.trim();
        if (isPinned !== undefined) updateFields.isPinned = isPinned;
        if (isArchived !== undefined) updateFields.isArchived = isArchived;
        if (topic !== undefined) updateFields.topic = topic;

        const conversation = await BotConversation.findOneAndUpdate(
            { _id: id, userId },
            { $set: updateFields },
            { returnDocument: 'after' }
        ).lean();

        if (!conversation) {
            return res.status(404).json({ error: "Conversation not found." });
        }

        res.json({ conversation });
    } catch (err) {
        console.error("❌ updateConversation error:", err.message);
        res.status(500).json({ error: "Failed to update conversation." });
    }
};

/**
 * DELETE /api/conversations/:id
 * Delete a conversation and all its messages
 */
const deleteConversation = async (req, res) => {
    try {
        const { id } = req.params;
        const userId = req.user._id;

        const conversation = await BotConversation.findOneAndDelete({ _id: id, userId });
        if (!conversation) {
            return res.status(404).json({ error: "Conversation not found." });
        }

        await BotMessage.deleteMany({ conversationId: id });

        res.json({ success: true, deletedId: id });
    } catch (err) {
        console.error("❌ deleteConversation error:", err.message);
        res.status(500).json({ error: "Failed to delete conversation." });
    }
};

/**
 * POST /api/conversations/:id/messages
 * Send a user message and receive an SSE stream response from Shastra AI
 */
const postMessage = async (req, res) => {
    try {
        const { id } = req.params;
        const userId = req.user._id;
        const {
            message,
            language = "english",
            researchMode = "auto",
            webResearch = false,
        } = req.body;

        if (!message || typeof message !== "string" || message.trim().length === 0) {
            return res.status(400).json({ error: "Message is required." });
        }

        const conversation = await BotConversation.findOne({ _id: id, userId });
        if (!conversation) {
            return res.status(404).json({ error: "Conversation not found." });
        }

        // Save user message to database
        const userMsg = await BotMessage.create({
            conversationId: id,
            role: "user",
            content: message.trim(),
        });

        const sse = createSseSession(res);

        // Inform client of user message ID immediately
        sse.send({ userMessageId: userMsg._id });

        // Load recent history (up to 12 messages / 6 turns) including structuredData for continuity
        const pastMessages = await BotMessage.find({ conversationId: id, _id: { $ne: userMsg._id } })
            .sort({ createdAt: -1 })
            .limit(12)
            .select("role content structuredData sources")
            .lean();
        pastMessages.reverse();

        // Build optional user team context (used only when asking about CodeSarthi workspaces)
        const userName = req.user.firstName || req.user.userName || req.user.username || "";
        let teamContext = "";
        if (userName) teamContext += `User's name: "${userName}".\n`;
        try {
            const memberships = await TeamMember.find({ userId, status: "active" }).populate("teamId", "name");
            const activeTeams = memberships.map((m) => m.teamId).filter(Boolean);
            if (activeTeams.length > 0 && /\b(?:team|project|codesarthi|codesarthi|goal|workspace)\b/i.test(message)) {
                teamContext += `Active CodeSarthi teams: ${activeTeams.map((t) => `"${t.name}" (ID: ${t._id})`).join(", ")}.`;
            }
        } catch (err) {
            console.warn("⚠️ Could not fetch user teams for bot context:", err.message);
        }

        try {
            const safeResearchMode = ["auto", "quick", "deep", "off"].includes(researchMode) ? researchMode : "auto";
            const result = await orchestrateShastraResponse({
                message: message.trim(),
                pastMessages,
                researchMode: safeResearchMode,
                webResearchEnabled: Boolean(webResearch),
                preferredLanguage: language,
                teamContext,
                platformKnowledge: BOT_SYSTEM_PROMPT,
                maxTokens: MAX_TOKENS,
                signal: sse.signal,
                tenantId: String(userId),
                conversationId: String(id),
                requestId: req.headers?.["x-request-id"] || null,
                emit: (payload) => sse.send(payload),
            });

            if (!sse.isOpen() && !result.content) {
                sse.cleanup();
                return;
            }

            // Persist completed assistant response with canonical envelope & verified sources
            const assistantMsg = await BotMessage.create({
                conversationId: id,
                role: "assistant",
                content: result.content || "I couldn't generate a response at this moment.",
                schemaVersion: result.schemaVersion || null,
                structuredData: result.structuredData || null,
                sources: result.sources || [],
                researchMode: result.researchMode || "none",
                researchMeta: result.researchMeta || null,
                followUps: result.structuredData?.suggestedFollowUps || [],
            });

            if (result.researchRecordPayload) {
                ResearchRecord.create({
                    ...result.researchRecordPayload,
                    userId,
                    conversationId: id,
                    messageId: assistantMsg._id,
                }).catch((e) => console.warn("⚠️ ResearchRecord persist warning:", e.message));
            }

            sse.send({
                messageId: assistantMsg._id,
                followUps: assistantMsg.followUps,
                researchMeta: assistantMsg.researchMeta,
            });

            // Update conversation summary and updatedAt
            const previewText = message.trim().slice(0, 80) + (message.trim().length > 80 ? "..." : "");
            let updatedTitle = conversation.title;
            let updatedTopic = conversation.topic;

            // Auto-generate title on first turn
            if (conversation.title === "New Chat") {
                const meta = await generateTitleAndTopic(message.trim());
                updatedTitle = meta.title;
                updatedTopic = meta.topic;
                sse.send({ meta: { title: updatedTitle, topic: updatedTopic } });
            }

            await BotConversation.findByIdAndUpdate(id, {
                title: updatedTitle,
                topic: updatedTopic,
                lastMessagePreview: previewText,
                updatedAt: new Date(),
            });

            sse.endDone();
        } catch (streamErr) {
            if (streamErr?.code === "AI_CANCELLED") {
                sse.cleanup();
                return;
            }
            console.error("❌ postMessage stream error:", sanitizeErrorMessage(streamErr.message));
            sse.endError(
                "Stream interrupted: " + sanitizeErrorMessage(streamErr.message),
                streamErr?.phase === "mid_stream" ? "MID_STREAM_ERROR" : "STREAM_ERROR",
            );
        }
    } catch (err) {
        console.error("❌ postMessage error:", sanitizeErrorMessage(err.message));
        if (!res.headersSent) {
            res.status(500).json({ error: "Something went wrong: " + sanitizeErrorMessage(err.message) });
        } else {
            res.write(`data: ${JSON.stringify({ error: "Stream interrupted: " + sanitizeErrorMessage(err.message) })}\n\n`);
            res.end();
        }
    }
};

/**
 * PATCH /api/messages/:id/reaction
 * Update user feedback reaction on an assistant message
 */
const updateMessageReaction = async (req, res) => {
    try {
        const { id } = req.params;
        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({ error: "Invalid message ID format." });
        }

        const { reaction, feedbackNote } = req.body;
        const userId = req.user._id;

        const existing = await BotMessage.findById(id).select("conversationId").lean();
        if (!existing) {
            return res.status(404).json({ error: "Message not found." });
        }
        const ownsConversation = await BotConversation.exists({ _id: existing.conversationId, userId });
        if (!ownsConversation) {
            return res.status(403).json({ error: "Access denied." });
        }

        const updateObj = {
            reaction,
            reactedAt: reaction ? new Date() : null,
        };
        if (feedbackNote !== undefined) {
            updateObj.feedbackNote = feedbackNote;
        }

        const message = await BotMessage.findByIdAndUpdate(id, { $set: updateObj }, { returnDocument: "after" }).lean();
        res.json({ message });
    } catch (err) {
        console.error("❌ updateMessageReaction error:", err.message);
        res.status(500).json({ error: "Failed to update feedback reaction." });
    }
};

/**
 * POST /api/messages/:id/regenerate
 * Regenerate an assistant response via SSE
 */
const regenerateMessage = async (req, res) => {
    try {
        const { id } = req.params;
        const { language = 'hinglish' } = req.body;
        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({ error: "Cannot regenerate a message that hasn't finished saving. Please refresh or try again later." });
        }
        const userId = req.user._id;

        const assistantMsg = await BotMessage.findById(id);
        if (!assistantMsg || assistantMsg.role !== "assistant") {
            return res.status(404).json({ error: "Assistant message not found." });
        }

        const conversation = await BotConversation.findOne({ _id: assistantMsg.conversationId, userId });
        if (!conversation) {
            return res.status(403).json({ error: "Access denied." });
        }

        // Save previous version
        assistantMsg.previousContent.push({
            content: assistantMsg.content,
            createdAt: assistantMsg.updatedAt || assistantMsg.createdAt,
        });

        // Get recent past history up to this assistant message
        const earlierMsgs = await BotMessage.find({
            conversationId: assistantMsg.conversationId,
            createdAt: { $lt: assistantMsg.createdAt },
        }).sort({ createdAt: -1 }).limit(12).select("role content structuredData sources").lean();
        earlierMsgs.reverse();

        const lastUserTurn = [...earlierMsgs].reverse().find((m) => m.role === "user");
        const promptText = lastUserTurn?.content || "";
        const priorHistory = lastUserTurn ? earlierMsgs.filter((m) => m._id !== lastUserTurn._id) : earlierMsgs;

        const sse = createSseSession(res);

        try {
            const safeResearchMode = ["auto", "quick", "deep", "off"].includes(req.body?.researchMode) ? req.body.researchMode : (assistantMsg.researchMode && assistantMsg.researchMode !== "none" ? assistantMsg.researchMode : "auto");
            const result = await orchestrateShastraResponse({
                message: promptText,
                pastMessages: priorHistory,
                researchMode: safeResearchMode,
                webResearchEnabled: Boolean(req.body?.webResearch),
                preferredLanguage: language,
                platformKnowledge: BOT_SYSTEM_PROMPT,
                maxTokens: MAX_TOKENS,
                signal: sse.signal,
                tenantId: String(userId),
                conversationId: String(assistantMsg.conversationId),
                requestId: req.headers?.["x-request-id"] || null,
                emit: (payload) => sse.send(payload),
            });

            if (!sse.isOpen() && !result.content) {
                sse.cleanup();
                return;
            }

            assistantMsg.content = result.content || "Unable to regenerate response.";
            assistantMsg.schemaVersion = result.schemaVersion || null;
            assistantMsg.structuredData = result.structuredData || null;
            assistantMsg.sources = result.sources || [];
            assistantMsg.researchMode = result.researchMode || "none";
            assistantMsg.researchMeta = result.researchMeta || null;
            assistantMsg.followUps = result.structuredData?.suggestedFollowUps || [];
            await assistantMsg.save();

            sse.send({
                messageId: assistantMsg._id,
                regenerated: true,
                followUps: assistantMsg.followUps,
                researchMeta: assistantMsg.researchMeta,
            });
            sse.endDone();
        } catch (streamErr) {
            if (streamErr?.code === "AI_CANCELLED") {
                sse.cleanup();
                return;
            }
            console.error("❌ regenerateMessage stream error:", sanitizeErrorMessage(streamErr.message));
            sse.endError(
                "Stream interrupted: " + sanitizeErrorMessage(streamErr.message),
                streamErr?.phase === "mid_stream" ? "MID_STREAM_ERROR" : "STREAM_ERROR",
            );
        }
    } catch (err) {
        console.error("❌ regenerateMessage error:", sanitizeErrorMessage(err.message));
        if (!res.headersSent) {
            res.status(500).json({ error: "Failed to regenerate message: " + sanitizeErrorMessage(err.message) });
        } else {
            res.write(`data: ${JSON.stringify({ error: "Stream interrupted: " + sanitizeErrorMessage(err.message) })}\n\n`);
            res.end();
        }
    }
};

/**
 * PATCH /api/messages/:id
 * Edit a user message and regenerate subsequent AI response via SSE if requested
 */
const editMessage = async (req, res) => {
    try {
        const { id } = req.params;
        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({ error: "Cannot edit a message that hasn't finished saving." });
        }
        const userId = req.user._id;
        const { content, stream: doStream = false, language = 'hinglish' } = req.body;

        const userMsg = await BotMessage.findById(id);
        if (!userMsg || userMsg.role !== "user") {
            return res.status(404).json({ error: "User message not found." });
        }

        const conversation = await BotConversation.findOne({ _id: userMsg.conversationId, userId });
        if (!conversation) {
            return res.status(403).json({ error: "Access denied." });
        }

        userMsg.previousContent.push({
            content: userMsg.content,
            createdAt: userMsg.updatedAt || userMsg.createdAt,
        });
        userMsg.content = content.trim();
        await userMsg.save();

        // Remove any messages that happened after this edited user message
        await BotMessage.deleteMany({
            conversationId: userMsg.conversationId,
            createdAt: { $gt: userMsg.createdAt },
        });

        if (!doStream) {
            return res.json({ success: true, message: userMsg });
        }

        // Stream fresh orchestrated response
        const sse = createSseSession(res);

        const earlierMsgs = await BotMessage.find({
            conversationId: userMsg.conversationId,
            createdAt: { $lt: userMsg.createdAt },
        }).sort({ createdAt: -1 }).limit(12).select("role content structuredData sources").lean();
        earlierMsgs.reverse();

        try {
            const result = await orchestrateShastraResponse({
                message: userMsg.content,
                pastMessages: earlierMsgs,
                researchMode: ["auto", "quick", "deep", "off"].includes(req.body?.researchMode) ? req.body.researchMode : "auto",
                webResearchEnabled: Boolean(req.body?.webResearch),
                preferredLanguage: language,
                platformKnowledge: BOT_SYSTEM_PROMPT,
                maxTokens: MAX_TOKENS,
                signal: sse.signal,
                tenantId: String(userId),
                conversationId: String(userMsg.conversationId),
                requestId: req.headers?.["x-request-id"] || null,
                emit: (payload) => sse.send(payload),
            });

            if (!sse.isOpen() && !result.content) {
                sse.cleanup();
                return;
            }

            const assistantMsg = await BotMessage.create({
                conversationId: userMsg.conversationId,
                role: "assistant",
                content: result.content,
                schemaVersion: result.schemaVersion || null,
                structuredData: result.structuredData || null,
                sources: result.sources || [],
                researchMode: result.researchMode || "none",
                researchMeta: result.researchMeta || null,
                followUps: result.structuredData?.suggestedFollowUps || [],
            });

            sse.send({
                messageId: assistantMsg._id,
                followUps: assistantMsg.followUps,
                researchMeta: assistantMsg.researchMeta,
            });
            sse.endDone();
        } catch (streamErr) {
            if (streamErr?.code === "AI_CANCELLED") {
                sse.cleanup();
                return;
            }
            console.error("❌ editMessage stream error:", sanitizeErrorMessage(streamErr.message));
            sse.endError(
                "Stream interrupted: " + sanitizeErrorMessage(streamErr.message),
                streamErr?.phase === "mid_stream" ? "MID_STREAM_ERROR" : "STREAM_ERROR",
            );
        }
    } catch (err) {
        console.error("❌ editMessage error:", sanitizeErrorMessage(err.message));
        if (!res.headersSent) {
            res.status(500).json({ error: "Failed to edit message: " + sanitizeErrorMessage(err.message) });
        } else {
            res.write(`data: ${JSON.stringify({ error: "Stream interrupted: " + sanitizeErrorMessage(err.message) })}\n\n`);
            res.end();
        }
    }
};
/**
 * POST /api/conversations/:id/share
 * Share a conversation publicly
 */
const shareConversation = async (req, res) => {
    try {
        const { id } = req.params;
        const userId = req.user._id;
        const { enable = true } = req.body;

        const conversation = await BotConversation.findOne({ _id: id, userId });
        if (!conversation) {
            return res.status(404).json({ error: "Conversation not found or access denied." });
        }

        if (!conversation.share) {
            conversation.share = {};
        }

        if (enable) {
            conversation.share.enabled = true;
            if (!conversation.share.shareId) {
                conversation.share.shareId = crypto.randomBytes(12).toString("hex");
                conversation.share.createdAt = new Date();
            }
        } else {
            conversation.share.enabled = false;
        }

        await conversation.save();

        res.json({
            success: true,
            share: conversation.share,
            shareUrl: conversation.share.enabled ? `/CodeSarthi/share/${conversation.share.shareId}` : null,
        });
    } catch (err) {
        console.error("❌ shareConversation error:", err.message);
        res.status(500).json({ error: "Failed to update sharing settings." });
    }
};

/**
 * GET /api/share/:shareId
 * Retrieve a public read-only conversation
 */
const getSharedConversation = async (req, res) => {
    try {
        const { shareId } = req.params;

        const conversation = await BotConversation.findOne({
            "share.shareId": shareId,
            "share.enabled": true
        }).lean();

        if (!conversation) {
            return res.status(404).json({ error: "Shared conversation not found or is no longer available." });
        }

        const messages = await BotMessage.find({ conversationId: conversation._id })
            .sort({ createdAt: 1 })
            .select("role content reaction createdAt schemaVersion structuredData sources researchMode researchMeta followUps")
            .lean();

        // Remove sensitive fields from conversation
        delete conversation.userId;
        delete conversation.contextRefs;

        res.json({ conversation, messages });
    } catch (err) {
        console.error("❌ getSharedConversation error:", err.message);
        res.status(500).json({ error: "Failed to retrieve shared conversation." });
    }
};

/**
 * PATCH /api/messages/:id/save
 * Toggle saving an assistant research answer to the user's Research Library
 */
const toggleSaveMessage = async (req, res) => {
    try {
        const { id } = req.params;
        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({ error: "Invalid message ID format." });
        }
        const userId = req.user._id;
        const msg = await BotMessage.findById(id);
        if (!msg || msg.role !== "assistant") {
            return res.status(404).json({ error: "Message not found." });
        }
        const ownsConversation = await BotConversation.exists({ _id: msg.conversationId, userId });
        if (!ownsConversation) {
            return res.status(403).json({ error: "Access denied." });
        }
        const nextSaved = typeof req.body?.saved === "boolean" ? req.body.saved : !msg.savedToLibrary;
        msg.savedToLibrary = nextSaved;
        msg.savedAt = nextSaved ? new Date() : null;
        await msg.save();
        res.json({ messageId: msg._id, savedToLibrary: msg.savedToLibrary, savedAt: msg.savedAt });
    } catch (err) {
        console.error("❌ toggleSaveMessage error:", err.message);
        res.status(500).json({ error: "Failed to update saved research status." });
    }
};

/**
 * GET /api/research-library
 * Retrieve user's saved research answers across conversations
 */
const listSavedResearch = async (req, res) => {
    try {
        const userId = req.user._id;
        const convos = await BotConversation.find({ userId }).select("_id title topic").lean();
        const convoMap = new Map(convos.map((c) => [String(c._id), c]));
        const items = await BotMessage.find({
            conversationId: { $in: convos.map((c) => c._id) },
            savedToLibrary: true,
        })
            .sort({ savedAt: -1, updatedAt: -1 })
            .limit(100)
            .select("conversationId content structuredData sources schemaVersion researchMode savedAt createdAt")
            .lean();

        res.json({
            items: items.map((item) => ({
                ...item,
                conversationTitle: convoMap.get(String(item.conversationId))?.title || "Conversation",
                conversationTopic: convoMap.get(String(item.conversationId))?.topic || "General",
            })),
        });
    } catch (err) {
        console.error("❌ listSavedResearch error:", err.message);
        res.status(500).json({ error: "Failed to load research library." });
    }
};

module.exports = {
    botChat,
    listConversations,
    createConversation,
    getConversation,
    updateConversation,
    deleteConversation,
    postMessage,
    updateMessageReaction,
    regenerateMessage,
    editMessage,
    toggleSaveMessage,
    listSavedResearch,
    shareConversation,
    getSharedConversation,
};
