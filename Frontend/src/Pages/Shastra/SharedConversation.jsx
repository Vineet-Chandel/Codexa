import React, { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { Bot, Link as LinkIcon, Sparkles } from "lucide-react";

import BASE_URL from "../auth/baseURL";
import MessageList from "../../components/Bot/MessageList";

const Background = () => (
    <div className="pointer-events-none absolute inset-0 overflow-hidden bg-[#090909]">
        {/* top glow */}
        <div
            className="absolute left-1/2 top-[-10%] h-[520px] w-[900px] -translate-x-1/2 rounded-full blur-3xl"
            style={{
                background: "radial-gradient(closest-side, rgba(255, 255, 255,0.12), transparent 70%)",
            }}
        />
        {/* center glow */}
        <div
            className="absolute left-1/2 top-1/2 h-[600px] w-[600px] -translate-x-1/2 -translate-y-1/2 rounded-full blur-3xl"
            style={{
                background: "radial-gradient(closest-side, rgba(255,255,255,0.05), transparent 70%)",
            }}
        />
        {/* bottom fade */}
        <div
            className="absolute bottom-0 left-1/2 h-[400px] w-[1000px] -translate-x-1/2 translate-y-1/3 rounded-full blur-3xl"
            style={{
                background: "radial-gradient(closest-side, rgba(0,0,0,0.8), transparent 70%)",
            }}
        />
    </div>
);

export default function SharedConversation() {
    const { shareId } = useParams();
    const navigate = useNavigate();
    const [conversation, setConversation] = useState(null);
    const [messages, setMessages] = useState([]);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState(null);

    useEffect(() => {
        const fetchSharedChat = async () => {
            try {
                const res = await fetch(`${BASE_URL}/share/${shareId}`);
                if (!res.ok) {
                    const data = await res.json().catch(() => ({}));
                    throw new Error(data.error || "Shared conversation not found or access denied.");
                }
                const data = await res.json();
                setConversation(data.conversation);
                
                // Map messages for MessageList compatibility
                const mappedMessages = (data.messages || []).map(m => ({
                    id: m._id,
                    _id: m._id,
                    role: m.role === "assistant" ? "bot" : m.role,
                    text: m.content || "",
                    reaction: m.reaction || null,
                    // No feedback notes or raw context exposed publicly
                }));
                setMessages(mappedMessages);
            } catch (err) {
                setError(err.message);
            } finally {
                setIsLoading(false);
            }
        };

        fetchSharedChat();
    }, [shareId]);

    return (
        <div className="relative flex h-[100vh] sm:h-[100vh] overflow-hidden bg-[#090909] text-zinc-100 font-sans">
            <Background />
            
            <main className="relative z-10 flex-1 flex flex-col min-w-0 overflow-hidden h-full">
                {/* Top Read-Only Bar */}
                <div className="flex items-center justify-between p-3 sm:p-4 absolute top-0 inset-x-0 z-30 pointer-events-auto bg-[#0d0d0f]/80 border-b border-white/5 backdrop-blur-md">
                    <div className="flex items-center gap-3">
                        <div className="bg-white/20 text-zinc-300 p-2 rounded-xl">
                            <Bot className="h-5 w-5" />
                        </div>
                        <div className="flex flex-col">
                            <span className="text-sm font-semibold text-zinc-200">
                                {conversation?.title || "Shared Chat"}
                            </span>
                            <span className="text-xs text-theme-text-disabled flex items-center gap-1">
                                <LinkIcon className="h-3 w-3" /> Read Only
                            </span>
                        </div>
                    </div>
                    
                    <button
                        onClick={() => navigate("/app/shastraAI")}
                        className="flex items-center gap-2 rounded-xl bg-white hover:bg-zinc-200 px-4 py-2 text-xs sm:text-sm text-black font-medium transition-colors shadow-lg shadow-black/20"
                    >
                        <Sparkles className="h-4 w-4" />
                        <span className="hidden sm:inline">Try Shastra AI</span>
                        <span className="sm:hidden">Open</span>
                    </button>
                </div>

                <div className="flex-1 overflow-y-auto scrollbar-none w-full pb-20 pt-20">
                    {isLoading ? (
                        <div className="flex flex-col items-center justify-center h-full">
                            <div className="w-8 h-8 border-2 border-white/30 border-t-purple-500 rounded-full animate-spin"></div>
                            <span className="mt-4 text-theme-text-disabled text-sm">Loading shared conversation...</span>
                        </div>
                    ) : error ? (
                        <div className="flex flex-col items-center justify-center h-full px-6">
                            <div className="bg-rose-500/10 border border-rose-500/30 text-rose-400 p-6 rounded-2xl max-w-md text-center">
                                <h2 className="text-lg font-semibold mb-2">Unavailable</h2>
                                <p className="text-sm">{error}</p>
                                <button
                                    onClick={() => navigate("/app/shastraAI")}
                                    className="mt-6 px-4 py-2 bg-white/10 hover:bg-white/20 text-theme-text-primary rounded-lg text-sm transition-colors"
                                >
                                    Go to Shastra AI
                                </button>
                            </div>
                        </div>
                    ) : (
                        <div className="w-[94%] sm:w-[88%] lg:w-[84%] mx-auto px-4 sm:px-6 h-full min-h-[calc(100vh-120px)]">
                            <MessageList
                                messages={messages}
                                isStreaming={false}
                                onToggleReaction={() => {}} // Disabled for read-only
                                onRegenerate={() => {}}     // Disabled for read-only
                                onEditUserMessage={() => {}}// Disabled for read-only
                                isReadOnly={true}
                            />
                        </div>
                    )}
                </div>
            </main>
        </div>
    );
}
