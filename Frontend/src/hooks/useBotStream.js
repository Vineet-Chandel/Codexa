import { useState, useRef, useEffect, useCallback, useContext } from "react";
import { useSelector } from "react-redux";
import { useNavigate } from "react-router-dom";
import BASE_URL from "../Pages/auth/baseURL";
import { useShastraPreferences } from "./useShastraPreferences";
import { useTextToSpeech } from "./useTextToSpeech";
import { SocketContext } from "../socket/SocketContext";

/**
 * useBotStream
 *
 * Full-stack state controller for Shastra AI:
 * - Manages conversation history threads (list, create, select, rename, pin, archive, delete).
 * - Handles real-time SSE streaming for conversational turns.
 * - Listens for dynamic title and topic `meta` events to update sidebar in real time.
 * - Supports Tier 1 capabilities: Stop generation, Like/Dislike feedback notes, response regeneration, user turn editing, and search.
 */
export function useBotStream(urlConversationId) {
    const navigate = useNavigate();
    const [conversations, setConversations] = useState([]);
    const [activeId, setActiveId] = useState(null);
    const [messages, setMessages] = useState([]);
    const [isStreaming, setIsStreaming] = useState(false);
    const [isLoadingHistory, setIsLoadingHistory] = useState(false);
    const [searchQuery, setSearchQuery] = useState("");
    const [showArchived, setShowArchived] = useState(false);
    const { preferences } = useShastraPreferences();
    const { play } = useTextToSpeech();

    const abortRef = useRef(null);
    const socketRef = useContext(SocketContext);
    const activeWsStreamRef = useRef(null); // { requestId, conversationId, tempBotId, messageId, lastSeq, fullText, autoPlay }
    const deltaQueueRef = useRef("");
    const rafIdRef = useRef(null);

    // Extract user from Redux state matching Dashboard selector pattern
    const authUser = useSelector((state) => state?.user?.user?.DATA || state?.user);
    const userName = authUser?.firstName
        ? `${authUser.firstName} ${authUser.lastName || ""}`.trim()
        : (authUser?.username || "");

    // ── Fetch user's persistent conversation list ──────────────────────────
    const fetchConversations = useCallback(async (search = "", archived = false) => {
        try {
            const res = await fetch(`${BASE_URL}/conversations?search=${encodeURIComponent(search)}&archived=${archived}`, {
                credentials: "include",
            });
            if (res.ok) {
                const data = await res.json();
                setConversations(data.conversations || []);
            }
        } catch (err) {
            console.error("Failed to fetch conversations:", err);
        }
    }, []);

    // Handle initial load, instant sidebar search debouncing, and archived mode switching
    useEffect(() => {
        if (!authUser) return;
        const timer = setTimeout(() => {
            fetchConversations(searchQuery, showArchived);
        }, 150);
        return () => clearTimeout(timer);
    }, [authUser, searchQuery, showArchived, fetchConversations]);

    // ── Select and load a historical thread ───────────────────────────────
    const loadConversationHistory = useCallback(async (id) => {
        if (abortRef.current) abortRef.current.abort();
        setIsStreaming(false);
        setActiveId(id);
        setIsLoadingHistory(true);

        try {
            const res = await fetch(`${BASE_URL}/conversations/${id}`, {
                credentials: "include",
            });
            if (res.ok) {
                const data = await res.json();
                const mappedMessages = (data.messages || []).map((m) => ({
                    id: m._id || Date.now() + Math.random(),
                    _id: m._id,
                    role: m.role === "assistant" ? "bot" : m.role,
                    text: m.content || "",
                    reaction: m.reaction || null,
                    feedbackNote: m.feedbackNote || null,
                    schemaVersion: m.schemaVersion || null,
                    structuredData: m.structuredData || null,
                    sources: Array.isArray(m.sources) ? m.sources : [],
                    researchMode: m.researchMode || "none",
                    researchMeta: m.researchMeta || null,
                    followUps: Array.isArray(m.followUps) ? m.followUps : [],
                    savedToLibrary: Boolean(m.savedToLibrary),
                }));
                setMessages(mappedMessages);
            } else {
                setMessages([]);
                navigate("/app/shastraAI", { replace: true });
            }
        } catch (err) {
            console.error("Failed to load conversation history:", err);
            setMessages([]);
            navigate("/app/shastraAI", { replace: true });
        } finally {
            setIsLoadingHistory(false);
        }
    }, [navigate]);

    const selectConversation = useCallback((id) => {
        navigate(`/app/shastraAI/c/${id}`);
    }, [navigate]);

    // ── Start a fresh new chat ─────────────────────────────────────────────
    const resetToNewChat = useCallback(() => {
        if (abortRef.current) abortRef.current.abort();
        setActiveId(null);
        setMessages([]);
        setIsStreaming(false);
    }, []);

    const newChat = useCallback(() => {
        navigate(`/app/shastraAI`);
    }, [navigate]);

    const clearMessages = newChat; // Alias for compatibility with existing UI

    useEffect(() => {
        if (urlConversationId) {
            if (activeId !== urlConversationId) {
                loadConversationHistory(urlConversationId);
            }
        } else {
            if (activeId !== null) {
                resetToNewChat();
            }
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [urlConversationId, loadConversationHistory, resetToNewChat]);

    // Flush queued WebSocket text deltas on animation frames (smooth 60fps, zero fake typing delay!)
    const flushPendingDeltas = useCallback(() => {
        rafIdRef.current = null;
        const chunk = deltaQueueRef.current;
        const active = activeWsStreamRef.current;
        if (!chunk || !active) return;
        deltaQueueRef.current = "";
        active.fullText += chunk;
        const targetId = active.tempBotId;
        const realId = active.messageId;
        setMessages((prev) =>
            prev.map((m) =>
                m.id === targetId || (realId && m._id === realId)
                    ? { ...m, text: m.text + chunk, statusLabel: null, streamState: "streaming" }
                    : m,
            ),
        );
    }, []);

    // Attach listener to the EXISTING authenticated WebSocket (reused from SocketProvider)
    useEffect(() => {
        let attachedSocket = null;

        const handleWsMessage = (event) => {
            let payload;
            try {
                payload = JSON.parse(event.data);
            } catch {
                return;
            }
            if (!payload?.type?.startsWith("ai:stream:")) return;

            const active = activeWsStreamRef.current;
            if (!active || payload.requestId !== active.requestId) return;

            // Strict sequence-number deduplication prevents duplicate text on reconnect replay
            const seq = Number(payload.sequenceNumber) || 0;
            if (seq > 0 && seq <= active.lastSeq) return;
            if (seq > 0) active.lastSeq = seq;

            switch (payload.type) {
                case "ai:stream:started": {
                    if (payload.userMessageId) {
                        const uTemp = active.tempUserId;
                        setMessages((prev) =>
                            prev.map((m) =>
                                m.id === uTemp ? { ...m, _id: payload.userMessageId, id: payload.userMessageId } : m,
                            ),
                        );
                    }
                    if (payload.messageId) {
                        active.messageId = payload.messageId;
                    }
                    break;
                }
                case "ai:stream:status": {
                    if (payload.detail) {
                        const targetId = active.tempBotId;
                        const realId = active.messageId;
                        setMessages((prev) =>
                            prev.map((m) =>
                                m.id === targetId || (realId && m._id === realId)
                                    ? { ...m, statusLabel: payload.detail }
                                    : m,
                            ),
                        );
                    }
                    break;
                }
                case "ai:stream:replace": {
                    if (rafIdRef.current !== null && typeof window !== "undefined") {
                        window.cancelAnimationFrame(rafIdRef.current);
                        rafIdRef.current = null;
                    }
                    deltaQueueRef.current = "";
                    const nextText = payload.content || "";
                    active.fullText = nextText;
                    const targetId = active.tempBotId;
                    const realId = active.messageId;
                    setMessages((prev) =>
                        prev.map((m) =>
                            m.id === targetId || (realId && m._id === realId)
                                ? {
                                      ...m,
                                      text: nextText,
                                      researchMeta: payload.pipelineStatus
                                          ? { ...(m.researchMeta || {}), pipelineStatus: payload.pipelineStatus }
                                          : m.researchMeta,
                                      statusLabel: null,
                                      streamState: "streaming",
                                  }
                                : m,
                        ),
                    );
                    break;
                }
                case "ai:stream:delta": {
                    if (payload.contentDelta) {
                        deltaQueueRef.current += payload.contentDelta;
                        if (rafIdRef.current === null && typeof window !== "undefined") {
                            rafIdRef.current = window.requestAnimationFrame(flushPendingDeltas);
                        }
                    }
                    break;
                }
                case "ai:stream:block": {
                    if (rafIdRef.current !== null && typeof window !== "undefined") {
                        window.cancelAnimationFrame(rafIdRef.current);
                        flushPendingDeltas();
                    }
                    const targetId = active.tempBotId;
                    const realId = active.messageId;
                    setMessages((prev) =>
                        prev.map((m) =>
                            m.id === targetId || (realId && m._id === realId)
                                ? {
                                      ...m,
                                      structuredData: payload.block,
                                      schemaVersion: payload.block?.schemaVersion || "1.0",
                                      sources: payload.block?.sources || m.sources || [],
                                      followUps: payload.block?.suggestedFollowUps || [],
                                      researchMeta: payload.meta?.researchMeta || m.researchMeta,
                                      statusLabel: null,
                                  }
                                : m,
                        ),
                    );
                    break;
                }
                case "ai:stream:citation": {
                    const targetId = active.tempBotId;
                    const realId = active.messageId;
                    setMessages((prev) =>
                        prev.map((m) =>
                            m.id === targetId || (realId && m._id === realId)
                                ? { ...m, sources: payload.sources || [] }
                                : m,
                        ),
                    );
                    break;
                }
                case "ai:stream:completed": {
                    if (rafIdRef.current !== null && typeof window !== "undefined") {
                        window.cancelAnimationFrame(rafIdRef.current);
                        flushPendingDeltas();
                    }
                    const targetId = active.tempBotId;
                    const realId = payload.messageId || active.messageId;
                    const fullText = payload.finalContent || active.fullText;
                    const convoId = active.conversationId;
                    setMessages((prev) =>
                        prev.map((m) =>
                            m.id === targetId || m._id === payload.tempMessageId || (realId && m._id === realId)
                                ? {
                                      ...m,
                                      _id: realId,
                                      id: realId,
                                      // Sync complete backend fallback report so UI NEVER gets stuck on an intro-only paragraph
                                      text: payload.finalContent && (!m.text || m.text.length < payload.finalContent.length)
                                          ? payload.finalContent
                                          : m.text,
                                      followUps: payload.followUps ?? m.followUps,
                                      researchMeta: payload.researchMeta ?? m.researchMeta,
                                      statusLabel: null,
                                      streamState: "completed",
                                  }
                                : m,
                        ),
                    );
                    if (payload.meta && convoId) {
                        setConversations((prev) => {
                            const updated = prev.map((c) =>
                                c._id === convoId
                                    ? {
                                          ...c,
                                          title: payload.meta.title || c.title,
                                          topic: payload.meta.topic || c.topic,
                                          updatedAt: new Date().toISOString(),
                                      }
                                    : c,
                            );
                            return [...updated].sort((a, b) => {
                                if (a.isPinned !== b.isPinned) return b.isPinned ? 1 : -1;
                                return new Date(b.updatedAt) - new Date(a.updatedAt);
                            });
                        });
                    }
                    if (preferences.autoPlay && fullText) {
                        play(realId, fullText, { language: preferences.language, speed: preferences.voiceSpeed });
                    }
                    activeWsStreamRef.current = null;
                    setIsStreaming(false);
                    break;
                }
                case "ai:stream:cancelled": {
                    if (rafIdRef.current !== null && typeof window !== "undefined") {
                        window.cancelAnimationFrame(rafIdRef.current);
                        flushPendingDeltas();
                    }
                    const targetId = active.tempBotId;
                    const realId = payload.messageId || active.messageId;
                    setMessages((prev) =>
                        prev.map((m) =>
                            m.id === targetId || (realId && m._id === realId)
                                ? {
                                      ...m,
                                      _id: realId || m._id,
                                      id: realId || m.id,
                                      statusLabel: null,
                                      streamState: "cancelled",
                                  }
                                : m,
                        ),
                    );
                    activeWsStreamRef.current = null;
                    setIsStreaming(false);
                    break;
                }
                case "ai:stream:error": {
                    if (rafIdRef.current !== null && typeof window !== "undefined") {
                        window.cancelAnimationFrame(rafIdRef.current);
                        flushPendingDeltas();
                    }
                    const targetId = active.tempBotId;
                    const realId = active.messageId;
                    const preserve = Boolean(payload.partialPreserved && active.fullText);
                    setMessages((prev) =>
                        prev.map((m) =>
                            m.id === targetId || (realId && m._id === realId)
                                ? {
                                      ...m,
                                      text: preserve ? m.text : (payload.error || "Sorry, something went wrong. Please try again."),
                                      statusLabel: null,
                                      streamState: preserve ? "interrupted" : "error",
                                  }
                                : m,
                        ),
                    );
                    activeWsStreamRef.current = null;
                    setIsStreaming(false);
                    break;
                }
                default:
                    break;
            }
        };

        const handleWsOpen = () => {
            const active = activeWsStreamRef.current;
            if (active && attachedSocket && attachedSocket.readyState === WebSocket.OPEN) {
                try {
                    attachedSocket.send(
                        JSON.stringify({
                            does: "ai:resume",
                            requestId: active.requestId,
                            conversationId: active.conversationId,
                            lastSeq: active.lastSeq,
                        }),
                    );
                } catch {
                    // ignore transient send error
                }
            }
        };

        const checkAndAttach = () => {
            const ws = socketRef?.current;
            if (ws && ws !== attachedSocket) {
                if (attachedSocket) {
                    attachedSocket.removeEventListener("message", handleWsMessage);
                    attachedSocket.removeEventListener("open", handleWsOpen);
                }
                attachedSocket = ws;
                ws.addEventListener("message", handleWsMessage);
                ws.addEventListener("open", handleWsOpen);
            }
        };

        checkAndAttach();
        const pollId = window.setInterval(checkAndAttach, 1000);

        return () => {
            window.clearInterval(pollId);
            if (rafIdRef.current !== null && typeof window !== "undefined") {
                window.cancelAnimationFrame(rafIdRef.current);
            }
            if (attachedSocket) {
                attachedSocket.removeEventListener("message", handleWsMessage);
                attachedSocket.removeEventListener("open", handleWsOpen);
            }
        };
    }, [socketRef, flushPendingDeltas, preferences.autoPlay, preferences.language, preferences.voiceSpeed, play]);

    // ── Stop in-flight generation (WebSocket + SSE fallback) ───────────────
    const stopStreaming = useCallback(() => {
        const activeWs = activeWsStreamRef.current;
        const ws = socketRef?.current;
        if (activeWs && ws && ws.readyState === WebSocket.OPEN) {
            try {
                ws.send(
                    JSON.stringify({
                        does: "ai:cancel",
                        requestId: activeWs.requestId,
                        conversationId: activeWs.conversationId,
                    }),
                );
            } catch {
                // fallback below clears UI state
            }
        }
        if (abortRef.current) {
            abortRef.current.abort();
        }
        setIsStreaming(false);
    }, [socketRef]);

    // Helper to convert real server phase events into concise UI status labels (never fake percentages)
    const formatPhaseStatus = (parsed) => {
        if (parsed.detail) return parsed.detail;
        if (parsed.phase === "planning") return "Planning response structure…";
        if (parsed.phase === "researching") {
            if (parsed.stage === "verifying" || parsed.stage === "VERIFYING") {
                return `Verifying ${parsed.sourceCount || ""} retrieved sources…`.replace(/\s+/g, " ");
            }
            if (parsed.stage === "EXTRACTING") return "Extracting text from official sources…";
            if (parsed.stage === "EVALUATING") return "Evaluating source authority tiers…";
            return parsed.mode === "deep" ? "Running deep web research…" : "Searching verified sources…";
        }
        if (parsed.phase === "validating") return "Validating consistency & citations…";
        if (parsed.phase === "generating") {
            return parsed.responseType && parsed.responseType !== "simple_answer"
                ? `Drafting ${String(parsed.responseType).replace(/_/g, " ")}…`
                : "Generating answer…";
        }
        return null;
    };

    // ── Send message & stream response over SSE ─────────────────────────────
    const sendMessage = useCallback(async (text, promptBlocks = [], options = {}) => {
        if ((!text.trim() && promptBlocks.length === 0) || isStreaming) return;
        const { researchMode = "auto", webResearch = false } = options;

        let currentConvoId = activeId;

        // Auto-create persistent thread if none active
        if (!currentConvoId) {
            try {
                const createRes = await fetch(`${BASE_URL}/conversations`, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    credentials: "include",
                    body: JSON.stringify({ title: "New Chat", topic: "General" }),
                });
                if (createRes.ok) {
                    const data = await createRes.json();
                    currentConvoId = data.conversation._id;
                    setActiveId(currentConvoId);
                    setConversations((prev) => [data.conversation, ...prev]);
                    // Update URL silently
                    navigate(`/app/shastraAI/c/${currentConvoId}`, { replace: true });
                }
            } catch (err) {
                console.error("Failed to create thread, falling back to standalone stream:", err);
            }
        }

        const tempUserId = Date.now();
        const tempBotId = tempUserId + 1;
        
        // Format payload for AI
        let combinedTextForAI = text.trim();
        if (promptBlocks.length > 0) {
            if (combinedTextForAI) combinedTextForAI += "\n\n";
            promptBlocks.forEach((block) => {
                combinedTextForAI += `[//]: # (ATTACHMENT|${block.type}|${block.title}|${block.language || ''})\n`;
                combinedTextForAI += `\`\`\`${block.language || ''}\n${block.content}\n\`\`\`\n\n`;
            });
        }

        const userMsg = { id: tempUserId, role: "user", text: combinedTextForAI, promptBlocks };
        const botMsg = {
            id: tempBotId,
            role: "bot",
            text: "",
            structuredData: null,
            sources: [],
            followUps: [],
            researchMeta: null,
            statusLabel: researchMode === "deep" ? "Starting deep research…" : "Thinking…",
        };

        setMessages((prev) => [...prev, userMsg, botMsg]);
        setIsStreaming(true);

        const ws = socketRef?.current;
        // Prefer genuine WebSocket token streaming when the existing authenticated socket is open
        if (currentConvoId && ws && ws.readyState === WebSocket.OPEN) {
            const requestId = `req_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
            deltaQueueRef.current = "";
            activeWsStreamRef.current = {
                requestId,
                conversationId: currentConvoId,
                tempUserId,
                tempBotId,
                messageId: null,
                lastSeq: 0,
                fullText: "",
            };
            try {
                ws.send(
                    JSON.stringify({
                        does: "ai:request",
                        requestId,
                        conversationId: currentConvoId,
                        prompt: combinedTextForAI,
                        language: preferences.language,
                        researchMode,
                        webResearch,
                    }),
                );
                return;
            } catch {
                activeWsStreamRef.current = null;
                // Fall through to SSE fallback below
            }
        }

        if (abortRef.current) abortRef.current.abort();
        const controller = new AbortController();
        abortRef.current = controller;

        const targetUrl = currentConvoId
            ? `${BASE_URL}/conversations/${currentConvoId}/messages`
            : `${BASE_URL}/bot/chat`;

        try {
            const response = await fetch(targetUrl, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                credentials: "include",
                body: JSON.stringify({
                    message: combinedTextForAI,
                    userName,
                    language: preferences.language,
                    researchMode,
                    webResearch,
                }),
                signal: controller.signal,
            });

            if (!response.ok) {
                const err = await response.json().catch(() => ({}));
                throw new Error(err.error || `HTTP ${response.status}`);
            }

            const reader = response.body.getReader();
            const decoder = new TextDecoder();
            let buffer = "";
            let fullBotText = "";
            let finalMessageId = tempBotId;

            while (true) {
                const { done, value } = await reader.read();
                if (done) break;

                buffer += decoder.decode(value, { stream: true });
                const lines = buffer.split("\n");
                buffer = lines.pop() ?? "";

                for (const line of lines) {
                    if (!line.startsWith("data: ")) continue;
                    const payload = line.slice(6).trim();
                    if (payload === "[DONE]") break;

                    try {
                        const parsed = JSON.parse(payload);

                        if (parsed.error) {
                            setMessages((prev) =>
                                prev.map((m) =>
                                    m.id === tempBotId ? { ...m, text: "Sorry, something went wrong. Please try again." } : m
                                )
                            );
                            break;
                        }

                        if (parsed.userMessageId) {
                            setMessages((prev) =>
                                prev.map((m) => (m.id === tempUserId ? { ...m, _id: parsed.userMessageId, id: parsed.userMessageId } : m))
                            );
                        }

                        if (parsed.messageId) {
                            finalMessageId = parsed.messageId;
                            setMessages((prev) =>
                                prev.map((m) => (m.id === tempBotId ? { ...m, _id: parsed.messageId, id: parsed.messageId } : m))
                            );
                        }

                        if (parsed.phase) {
                            const statusLabel = formatPhaseStatus(parsed);
                            if (statusLabel) {
                                setMessages((prev) =>
                                    prev.map((m) =>
                                        m.id === tempBotId || m._id === finalMessageId ? { ...m, statusLabel } : m,
                                    ),
                                );
                            }
                        }

                        if (parsed.structured) {
                            setMessages((prev) =>
                                prev.map((m) =>
                                    m.id === tempBotId || m._id === finalMessageId
                                        ? {
                                              ...m,
                                              structuredData: parsed.structured,
                                              schemaVersion: parsed.structured.schemaVersion || "1.0",
                                              sources: Array.isArray(parsed.sources) ? parsed.sources : (parsed.structured.sources || []),
                                              followUps: parsed.structured.suggestedFollowUps || [],
                                              researchMeta: parsed.meta?.researchMeta || m.researchMeta,
                                              statusLabel: null,
                                          }
                                        : m,
                                ),
                            );
                        }

                        if (parsed.sources && !parsed.structured) {
                            setMessages((prev) =>
                                prev.map((m) =>
                                    m.id === tempBotId || m._id === finalMessageId ? { ...m, sources: parsed.sources } : m,
                                ),
                            );
                        }

                        if (parsed.followUps || parsed.researchMeta) {
                            setMessages((prev) =>
                                prev.map((m) =>
                                    m.id === tempBotId || m._id === parsed.messageId || m._id === finalMessageId
                                        ? {
                                              ...m,
                                              followUps: parsed.followUps ?? m.followUps,
                                              researchMeta: parsed.researchMeta ?? m.researchMeta,
                                          }
                                        : m,
                                ),
                            );
                        }

                        if (parsed.token) {
                            fullBotText += parsed.token;
                            setMessages((prev) =>
                                prev.map((m) =>
                                    m.id === tempBotId || m._id === parsed.messageId
                                        ? { ...m, text: m.text + parsed.token, statusLabel: null }
                                        : m,
                                ),
                            );
                        }

                        // Real-time title and topic updates from non-blocking generator
                        if (parsed.meta) {
                            const { title, topic } = parsed.meta;
                            setConversations((prev) =>
                                prev.map((c) => (c._id === currentConvoId ? { ...c, title, topic, updatedAt: new Date().toISOString() } : c))
                            );
                        }
                    } catch {
                        // Ignore partial or malformed chunks
                    }
                }
            }

            // Update local conversation list recency and preview
            if (currentConvoId) {
                const preview = text.trim().slice(0, 80) + (text.trim().length > 80 ? "..." : "");
                setConversations((prev) => {
                    const updated = prev.map((c) =>
                        c._id === currentConvoId ? { ...c, lastMessagePreview: preview, updatedAt: new Date().toISOString() } : c
                    );
                    return [...updated].sort((a, b) => {
                        if (a.isPinned !== b.isPinned) return b.isPinned ? 1 : -1;
                        return new Date(b.updatedAt) - new Date(a.updatedAt);
                    });
                });
            }
            
            if (preferences.autoPlay && fullBotText) {
                play(finalMessageId, fullBotText, { language: preferences.language, speed: preferences.voiceSpeed });
            }
        } catch (err) {
            if (err.name === "AbortError") return;
            setMessages((prev) =>
                prev.map((m) => (m.id === tempBotId ? { ...m, text: "Connection error. Please check your network and try again." } : m))
            );
        } finally {
            setIsStreaming(false);
        }
    }, [activeId, isStreaming, userName, preferences.language, preferences.autoPlay, preferences.voiceSpeed, play]);

    // ── Message Reactions & Dislike feedback notes ─────────────────────────
    const toggleReaction = useCallback(async (msgId, reaction, feedbackNote) => {
        setMessages((prev) =>
            prev.map((m) => ((m._id === msgId || m.id === msgId) ? { ...m, reaction, feedbackNote: feedbackNote ?? m.feedbackNote } : m))
        );
        try {
            await fetch(`${BASE_URL}/messages/${msgId}/reaction`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                credentials: "include",
                body: JSON.stringify({ reaction, feedbackNote }),
            });
        } catch (err) {
            console.error("Failed to save feedback reaction:", err);
        }
    }, []);

    // ── Save / Unsave Assistant Research Answer ────────────────────────────
    const toggleSaveMessage = useCallback(async (msgId) => {
        if (!msgId) return;
        let nextSaved = true;
        setMessages((prev) =>
            prev.map((m) => {
                if (m._id === msgId || m.id === msgId) {
                    nextSaved = !m.savedToLibrary;
                    return { ...m, savedToLibrary: nextSaved };
                }
                return m;
            }),
        );
        try {
            const res = await fetch(`${BASE_URL}/messages/${msgId}/save`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                credentials: "include",
                body: JSON.stringify({ saved: nextSaved }),
            });
            if (!res.ok) throw new Error("Save failed");
        } catch (err) {
            console.error("Failed to toggle saved research:", err);
            setMessages((prev) =>
                prev.map((m) => ((m._id === msgId || m.id === msgId) ? { ...m, savedToLibrary: !nextSaved } : m)),
            );
        }
    }, []);

    // ── Regenerate assistant response ──────────────────────────────────────
    const regenerateResponse = useCallback(async (msgId, options = {}) => {
        if (isStreaming) return;
        setIsStreaming(true);

        // Clear existing response content in UI while streaming fresh tokens / canonical envelope
        setMessages((prev) =>
            prev.map((m) =>
                m._id === msgId || m.id === msgId
                    ? { ...m, text: "", structuredData: null, sources: [], followUps: [], statusLabel: "Regenerating…" }
                    : m,
            ),
        );

        const ws = socketRef?.current;
        // Prefer genuine WebSocket token streaming when the existing authenticated socket is open
        if (currentConvoId && ws && ws.readyState === WebSocket.OPEN) {
            const requestId = `req_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
            deltaQueueRef.current = "";
            activeWsStreamRef.current = {
                requestId,
                conversationId: currentConvoId,
                tempUserId,
                tempBotId,
                messageId: null,
                lastSeq: 0,
                fullText: "",
            };
            try {
                ws.send(
                    JSON.stringify({
                        does: "ai:request",
                        requestId,
                        conversationId: currentConvoId,
                        prompt: combinedTextForAI,
                        language: preferences.language,
                        researchMode,
                        webResearch,
                    }),
                );
                return;
            } catch {
                activeWsStreamRef.current = null;
                // Fall through to SSE fallback below
            }
        }

        if (abortRef.current) abortRef.current.abort();
        const controller = new AbortController();
        abortRef.current = controller;

        try {
            const res = await fetch(`${BASE_URL}/messages/${msgId}/regenerate`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                credentials: "include",
                body: JSON.stringify({
                    language: preferences.language,
                    researchMode: options.researchMode || "auto",
                    webResearch: Boolean(options.webResearch),
                }),
                signal: controller.signal,
            });

            if (!res.ok) throw new Error("Regeneration failed");
            const reader = res.body.getReader();
            const decoder = new TextDecoder();
            let buffer = "";
            let fullBotText = "";

            while (true) {
                const { done, value } = await reader.read();
                if (done) break;
                buffer += decoder.decode(value, { stream: true });
                const lines = buffer.split("\n");
                buffer = lines.pop() ?? "";
                for (const line of lines) {
                    if (!line.startsWith("data: ")) continue;
                    const payload = line.slice(6).trim();
                    if (payload === "[DONE]") break;
                    try {
                        const parsed = JSON.parse(payload);
                        if (parsed.phase) {
                            const statusLabel = formatPhaseStatus(parsed);
                            if (statusLabel) {
                                setMessages((prev) =>
                                    prev.map((m) => ((m._id === msgId || m.id === msgId) ? { ...m, statusLabel } : m)),
                                );
                            }
                        }
                        if (parsed.structured) {
                            setMessages((prev) =>
                                prev.map((m) =>
                                    m._id === msgId || m.id === msgId
                                        ? {
                                              ...m,
                                              structuredData: parsed.structured,
                                              schemaVersion: parsed.structured.schemaVersion || "1.0",
                                              sources: Array.isArray(parsed.sources) ? parsed.sources : (parsed.structured.sources || []),
                                              followUps: parsed.structured.suggestedFollowUps || [],
                                              researchMeta: parsed.meta?.researchMeta || m.researchMeta,
                                              statusLabel: null,
                                          }
                                        : m,
                                ),
                            );
                        }
                        if (parsed.sources && !parsed.structured) {
                            setMessages((prev) =>
                                prev.map((m) => ((m._id === msgId || m.id === msgId) ? { ...m, sources: parsed.sources } : m)),
                            );
                        }
                        if (parsed.token) {
                            fullBotText += parsed.token;
                            setMessages((prev) =>
                                prev.map((m) =>
                                    m._id === msgId || m.id === msgId
                                        ? { ...m, text: m.text + parsed.token, statusLabel: null }
                                        : m,
                                ),
                            );
                        }
                    } catch {
                        // ignore
                    }
                }
            }
            
            if (preferences.autoPlay && fullBotText) {
                play(msgId, fullBotText, { language: preferences.language, speed: preferences.voiceSpeed });
            }
        } catch (err) {
            if (err.name !== "AbortError") console.error("Regeneration error:", err);
        } finally {
            setIsStreaming(false);
        }
    }, [isStreaming, preferences.language, preferences.autoPlay, preferences.voiceSpeed, play]);

    // ── Edit User Message & regenerate sequence ────────────────────────────
    const editUserMessage = useCallback(async (msgId, newText) => {
        if (!newText.trim() || isStreaming) return;
        setIsStreaming(true);

        const tempBotId = Date.now();
        setMessages((prev) => {
            const idx = prev.findIndex((m) => m._id === msgId || m.id === msgId);
            if (idx === -1) return prev;
            const updatedUser = { ...prev[idx], text: newText.trim() };
            const pruned = prev.slice(0, idx);
            return [...pruned, updatedUser, { id: tempBotId, role: "bot", text: "" }];
        });

        const ws = socketRef?.current;
        // Prefer genuine WebSocket token streaming when the existing authenticated socket is open
        if (currentConvoId && ws && ws.readyState === WebSocket.OPEN) {
            const requestId = `req_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
            deltaQueueRef.current = "";
            activeWsStreamRef.current = {
                requestId,
                conversationId: currentConvoId,
                tempUserId,
                tempBotId,
                messageId: null,
                lastSeq: 0,
                fullText: "",
            };
            try {
                ws.send(
                    JSON.stringify({
                        does: "ai:request",
                        requestId,
                        conversationId: currentConvoId,
                        prompt: combinedTextForAI,
                        language: preferences.language,
                        researchMode,
                        webResearch,
                    }),
                );
                return;
            } catch {
                activeWsStreamRef.current = null;
                // Fall through to SSE fallback below
            }
        }

        if (abortRef.current) abortRef.current.abort();
        const controller = new AbortController();
        abortRef.current = controller;

        try {
            const res = await fetch(`${BASE_URL}/messages/${msgId}`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                credentials: "include",
                body: JSON.stringify({ content: newText.trim(), stream: true, language: preferences.language }),
                signal: controller.signal,
            });

            if (!res.ok) throw new Error("Edit failed");
            const reader = res.body.getReader();
            const decoder = new TextDecoder();
            let buffer = "";
            let fullBotText = "";
            let finalMessageId = tempBotId;

            while (true) {
                const { done, value } = await reader.read();
                if (done) break;
                buffer += decoder.decode(value, { stream: true });
                const lines = buffer.split("\n");
                buffer = lines.pop() ?? "";
                for (const line of lines) {
                    if (!line.startsWith("data: ")) continue;
                    const payload = line.slice(6).trim();
                    if (payload === "[DONE]") break;
                    try {
                        const parsed = JSON.parse(payload);
                        if (parsed.messageId) {
                            finalMessageId = parsed.messageId;
                            setMessages((prev) => prev.map((m) => (m.id === tempBotId ? { ...m, _id: parsed.messageId, id: parsed.messageId } : m)));
                        }
                        if (parsed.phase) {
                            const statusLabel = formatPhaseStatus(parsed);
                            if (statusLabel) {
                                setMessages((prev) => prev.map((m) => (m.id === tempBotId || m._id === finalMessageId ? { ...m, statusLabel } : m)));
                            }
                        }
                        if (parsed.structured) {
                            setMessages((prev) =>
                                prev.map((m) =>
                                    m.id === tempBotId || m._id === finalMessageId
                                        ? {
                                              ...m,
                                              structuredData: parsed.structured,
                                              schemaVersion: parsed.structured.schemaVersion || "1.0",
                                              sources: Array.isArray(parsed.sources) ? parsed.sources : (parsed.structured.sources || []),
                                              followUps: parsed.structured.suggestedFollowUps || [],
                                              researchMeta: parsed.meta?.researchMeta || m.researchMeta,
                                              statusLabel: null,
                                          }
                                        : m,
                                ),
                            );
                        }
                        if (parsed.sources && !parsed.structured) {
                            setMessages((prev) => prev.map((m) => (m.id === tempBotId || m._id === finalMessageId ? { ...m, sources: parsed.sources } : m)));
                        }
                        if (parsed.token) {
                            fullBotText += parsed.token;
                            setMessages((prev) => prev.map((m) => (m.id === tempBotId || m._id === parsed.messageId ? { ...m, text: m.text + parsed.token, statusLabel: null } : m)));
                        }
                    } catch {
                        // ignore
                    }
                }
            }
            
            if (preferences.autoPlay && fullBotText) {
                play(finalMessageId, fullBotText, { language: preferences.language, speed: preferences.voiceSpeed });
            }
        } catch (err) {
            if (err.name !== "AbortError") console.error("Edit message error:", err);
        } finally {
            setIsStreaming(false);
        }
    }, [isStreaming, preferences.language, preferences.autoPlay, preferences.voiceSpeed, play]);

    // ── Sidebar Thread Management (Rename, Pin, Archive, Delete) ───────────
    const renameConversation = useCallback(async (id, newTitle) => {
        setConversations((prev) => prev.map((c) => (c._id === id ? { ...c, title: newTitle.trim() } : c)));
        try {
            await fetch(`${BASE_URL}/conversations/${id}`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                credentials: "include",
                body: JSON.stringify({ title: newTitle.trim() }),
            });
        } catch (err) {
            console.error("Failed to rename conversation:", err);
        }
    }, []);

    const togglePinConversation = useCallback(async (id, currentPinState) => {
        setConversations((prev) => {
            const updated = prev.map((c) => (c._id === id ? { ...c, isPinned: !currentPinState } : c));
            return [...updated].sort((a, b) => {
                if (a.isPinned !== b.isPinned) return b.isPinned ? 1 : -1;
                return new Date(b.updatedAt) - new Date(a.updatedAt);
            });
        });
        try {
            await fetch(`${BASE_URL}/conversations/${id}`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                credentials: "include",
                body: JSON.stringify({ isPinned: !currentPinState }),
            });
        } catch (err) {
            console.error("Failed to toggle pin state:", err);
        }
    }, []);

    const archiveConversation = useCallback(async (id, archiveState = true) => {
        setConversations((prev) => prev.filter((c) => c._id !== id));
        if (id === activeId && archiveState) newChat();
        try {
            await fetch(`${BASE_URL}/conversations/${id}`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                credentials: "include",
                body: JSON.stringify({ isArchived: archiveState }),
            });
        } catch (err) {
            console.error("Failed to archive/unarchive conversation:", err);
        }
    }, [activeId, newChat]);

    const deleteConversation = useCallback(async (id) => {
        setConversations((prev) => prev.filter((c) => c._id !== id));
        if (id === activeId) newChat();
        try {
            await fetch(`${BASE_URL}/conversations/${id}`, {
                method: "DELETE",
                credentials: "include",
            });
        } catch (err) {
            console.error("Failed to delete conversation:", err);
        }
    }, [activeId, newChat]);

    return {
        conversations,
        activeId,
        messages,
        isStreaming,
        isLoadingHistory,
        searchQuery,
        setSearchQuery,
        selectConversation,
        newChat,
        clearMessages,
        sendMessage,
        stopStreaming,
        toggleReaction,
        toggleSaveMessage,
        regenerateResponse,
        editUserMessage,
        renameConversation,
        togglePinConversation,
        archiveConversation,
        deleteConversation,
        showArchived,
        setShowArchived,
    };
}
