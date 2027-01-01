import React, { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ArrowUp, Square, Plus, Code, AlignLeft, Globe, FileText, Sparkles } from "lucide-react";
import { useSpeechToText } from "../../../hooks/useSpeechToText";
import VoiceInputButton from "../VoiceInputButton";
import AudioRecordingBar from "../AudioRecordingBar";
import PromptBlockList from "./PromptBlockList";
import CodeEntryPopover from "./CodeEntryPopover";

const RESEARCH_MODES = [
    { id: "auto", label: "Auto" },
    { id: "quick", label: "Quick" },
    { id: "deep", label: "Deep Research" },
];

const MAX_DOC_BYTES = 200 * 1024;

const SystemAIComposer = ({ onSend, onStop, isStreaming, inChat = false }) => {
    const [value, setValue] = useState("");
    const [promptBlocks, setPromptBlocks] = useState([]);
    const [researchMode, setResearchMode] = useState("auto");
    const [webResearch, setWebResearch] = useState(false);
    const [fileError, setFileError] = useState(null);
    
    // UI states
    const [isMenuOpen, setIsMenuOpen] = useState(false);
    const [isCodeEntryOpen, setIsCodeEntryOpen] = useState(false);
    
    // New states for Audio Recording UI
    const [isRecordingUI, setIsRecordingUI] = useState(false);
    const [recordingBuffer, setRecordingBuffer] = useState("");
    const [isSTTPaused, setIsSTTPaused] = useState(false);
    
    const inputRef = useRef(null);
    const menuRef = useRef(null);
    const fileInputRef = useRef(null);

    const {
        isListening,
        isSupported,
        interimTranscript,
        startListening,
        stopListening,
        error: speechError
    } = useSpeechToText({
        language: "en-IN",
        onFinal: (text) => {
            if (isRecordingUI) {
                setRecordingBuffer(prev => {
                    const separator = prev && !prev.endsWith(' ') ? ' ' : '';
                    return prev + separator + text;
                });
            } else {
                setValue(prev => {
                    const separator = prev && !prev.endsWith(' ') ? ' ' : '';
                    return prev + separator + text;
                });
                autoResizeTextarea();
            }
        }
    });

    const handleSend = () => {
        if ((!value.trim() && promptBlocks.length === 0) || isStreaming) return;
        onSend(value, promptBlocks, { researchMode, webResearch: webResearch || researchMode === "deep" });
        setValue("");
        setPromptBlocks([]);
        setFileError(null);
        
        if (inputRef.current) {
            inputRef.current.style.height = 'auto'; // Reset height
        }
        
        if (isListening) stopListening();
    };

    const handleFileUpload = async (e) => {
        const file = e.target.files?.[0];
        e.target.value = "";
        if (!file) return;
        setFileError(null);

        const allowedExt = /\.(txt|md|markdown|csv|json|js|jsx|ts|tsx|py|go|rs|java|sql|yaml|yml)$/i;
        if (!allowedExt.test(file.name)) {
            setFileError("Supported uploads: .txt, .md, .csv, .json, and source code files (up to 200 KB).");
            return;
        }
        if (file.size > MAX_DOC_BYTES) {
            setFileError("File exceeds 200 KB limit. Paste a focused excerpt instead.");
            return;
        }
        try {
            const text = await file.text();
            const ext = file.name.split(".").pop()?.toLowerCase() || "text";
            const isCode = /^(js|jsx|ts|tsx|py|go|rs|java|sql|yaml|yml|json)$/.test(ext);
            setPromptBlocks((prev) => [
                ...prev,
                {
                    id: `doc-${Date.now().toString(36)}`,
                    type: isCode ? "code" : "text",
                    title: file.name,
                    language: ext,
                    content: text,
                },
            ]);
            inputRef.current?.focus();
        } catch {
            setFileError("Could not read file contents.");
        }
    };

    const cycleResearchMode = () => {
        const idx = RESEARCH_MODES.findIndex((m) => m.id === researchMode);
        const next = RESEARCH_MODES[(idx + 1) % RESEARCH_MODES.length];
        setResearchMode(next.id);
        if (next.id === "deep") setWebResearch(true);
    };

    // Auto-close recording UI and preserve text if a fatal STT error occurs
    useEffect(() => {
        if (speechError && isRecordingUI) {
            setTimeout(() => {
                setIsRecordingUI(false);
                setIsSTTPaused(false);
                if (recordingBuffer) {
                    setValue(prev => {
                        const separator = prev && !prev.endsWith(' ') ? ' ' : '';
                        return prev + separator + recordingBuffer;
                    });
                    setRecordingBuffer("");
                    autoResizeTextarea();
                }
            }, 0);
        }
    }, [speechError, isRecordingUI, recordingBuffer]);
    
    // Close menu when clicking outside
    useEffect(() => {
        const handleClickOutside = (event) => {
            if (menuRef.current && !menuRef.current.contains(event.target)) {
                setIsMenuOpen(false);
            }
        };
        document.addEventListener("mousedown", handleClickOutside);
        return () => document.removeEventListener("mousedown", handleClickOutside);
    }, []);

    const handleAudioSend = () => {
        const finalBuffer = recordingBuffer + (interimTranscript ? (recordingBuffer && !recordingBuffer.endsWith(' ') ? ' ' : '') + interimTranscript : '');
        const fullMessage = value + (value && finalBuffer && !value.endsWith(' ') && !finalBuffer.startsWith(' ') ? ' ' : '') + finalBuffer;

        stopListening();
        setIsRecordingUI(false);
        setRecordingBuffer("");
        setIsSTTPaused(false);

        if ((!fullMessage.trim() && promptBlocks.length === 0) || isStreaming) return;

        onSend(fullMessage, promptBlocks);
        setValue("");
        setPromptBlocks([]);
        if (inputRef.current) inputRef.current.style.height = 'auto';
    };

    const handleAudioCancel = () => {
        stopListening();
        setIsRecordingUI(false);
        setRecordingBuffer("");
        setIsSTTPaused(false);
    };

    const handleTogglePause = () => {
        if (isSTTPaused) {
            setIsSTTPaused(false);
            startListening();
        } else {
            setIsSTTPaused(true);
            stopListening();
        }
    };

    const handleStartAudio = () => {
        setRecordingBuffer("");
        setIsSTTPaused(false);
        setIsRecordingUI(true);
        startListening();
    };

    const handleKeyDown = (e) => {
        if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            handleSend();
        }
    };
    
    const autoResizeTextarea = () => {
        if (inputRef.current) {
            inputRef.current.style.height = 'auto';
            inputRef.current.style.height = `${Math.min(inputRef.current.scrollHeight, 240)}px`;
        }
    };
    
    // Auto-conversion for massive pastes
    const handlePaste = (e) => {
        const pastedText = e.clipboardData.getData('text');
        
        // Threshold: 3000 characters or 50 lines
        const lines = pastedText.split('\n').length;
        if (pastedText.length > 3000 || lines > 50) {
            e.preventDefault();
            
            // Generate a random ID for the block
            const blockId = Date.now().toString(36) + Math.random().toString(36).substr(2);
            
            // Simple heuristic for code vs text: presence of common code symbols/keywords in high density
            const isLikelyCode = /function|const|let|var|import|export|class|=>|{|}/.test(pastedText) && pastedText.includes(';');
            
            setPromptBlocks(prev => [...prev, {
                id: blockId,
                type: isLikelyCode ? "code" : "text",
                content: pastedText,
                title: isLikelyCode ? "snippet-" + blockId.substring(0,4) + ".js" : "document-" + blockId.substring(0,4) + ".txt",
                language: isLikelyCode ? "javascript" : "plaintext" // default guess
            }]);
            
            // Ensure focus is back on textarea
            inputRef.current?.focus();
        }
    };
    
    const handleAddBlock = (block) => {
        setPromptBlocks(prev => [...prev, block]);
        setIsCodeEntryOpen(false);
        setTimeout(() => {
            inputRef.current?.focus();
            autoResizeTextarea();
        }, 50);
    };
    
    const handleRemoveBlock = (id) => {
        setPromptBlocks(prev => prev.filter(b => b.id !== id));
        inputRef.current?.focus();
    };

    const hasText = value.trim().length > 0 || (!isRecordingUI && interimTranscript.length > 0) || promptBlocks.length > 0;
    const displayValue = value + (!isRecordingUI && interimTranscript ? (value && !value.endsWith(' ') ? ' ' : '') + interimTranscript : '');
    const audioLiveText = recordingBuffer + (interimTranscript ? (recordingBuffer && !recordingBuffer.endsWith(' ') ? ' ' : '') + interimTranscript : '');

    return (
        <motion.div
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: inChat ? 0 : 0.35, ease: [0.16, 1, 0.3, 1] }}
            className="relative w-full flex flex-col items-center z-10"
        >
            <AnimatePresence>
                {inChat && isStreaming && (
                    <motion.button
                        initial={{ opacity: 0, y: 10, scale: 0.9 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 10, scale: 0.9 }}
                        onClick={onStop}
                        className="mb-4 px-4 py-2 rounded-full bg-[#18181f] border border-white/40 text-xs sm:text-sm font-semibold text-zinc-200 hover:bg-white/10 flex items-center gap-2 shadow-[0_4px_20px_rgba(0,0,0,0.6)] transition-all hover:scale-105 cursor-pointer"
                        title="Stop generating response"
                    >
                        <Square className="w-3.5 h-3.5 fill-current text-zinc-300" />
                        <span>Stop Generating</span>
                    </motion.button>
                )}
            </AnimatePresence>
            
            {/* Popovers */}
            <AnimatePresence>
                {isCodeEntryOpen && (
                    <CodeEntryPopover 
                        onClose={() => {
                            setIsCodeEntryOpen(false);
                            inputRef.current?.focus();
                        }}
                        onAdd={handleAddBlock}
                    />
                )}
            </AnimatePresence>
            
            {isRecordingUI ? (
                <AudioRecordingBar
                    isListening={isListening && !isSTTPaused}
                    isPaused={isSTTPaused}
                    onCancel={handleAudioCancel}
                    onSend={handleAudioSend}
                    onTogglePause={handleTogglePause}
                    interimText={audioLiveText}
                />
            ) : (
                <div
                    className={`relative w-full flex flex-col rounded-[24px] border border-white/[0.1] bg-[#14161b] transition-colors shadow-[0_8px_32px_rgba(0,0,0,0.45)] focus-within:border-white/[0.18] overflow-visible ${inChat ? "p-3 sm:p-4" : "p-4 sm:p-5"}`}
                >
                    {/* 1. Prompt Attachments (Top) */}
                    {promptBlocks.length > 0 && (
                        <div className="w-full">
                            <PromptBlockList blocks={promptBlocks} onRemove={handleRemoveBlock} />
                        </div>
                    )}
                    
                    {/* 2. Main Textarea (Middle) */}
                    <div className="w-full flex">
                        <textarea
                            ref={inputRef}
                            value={displayValue}
                            onChange={(e) => {
                                if (isListening) stopListening();
                                setValue(e.target.value);
                                autoResizeTextarea();
                            }}
                            onKeyDown={handleKeyDown}
                            onPaste={handlePaste}
                            disabled={isStreaming}
                            placeholder={inChat ? "Message Shastra AI..." : "Ask Shastra anything..."}
                            className="shastra-composer-input w-full bg-transparent text-sm sm:text-base text-zinc-100 placeholder:text-theme-text-disabled focus:outline-none focus-visible:outline-none resize-none scrollbar-thin scrollbar-thumb-white/10 scrollbar-track-transparent leading-relaxed border-0 ring-0 focus:ring-0"
                            rows={1}
                            style={{ minHeight: "28px", maxHeight: "240px" }}
                        />
                    </div>

                    {/* 3. Toolbar (Bottom) */}
                    <div className="flex flex-wrap items-center justify-between gap-2 mt-3 pt-3 border-t border-white/[0.06]">
                        {/* Left: Attach + Web Research + Depth Mode */}
                        <div className="flex flex-wrap items-center gap-1.5" ref={menuRef}>
                            <input
                                ref={fileInputRef}
                                type="file"
                                accept=".txt,.md,.markdown,.csv,.json,.js,.jsx,.ts,.tsx,.py,.go,.rs,.java,.sql,.yaml,.yml"
                                className="hidden"
                                onChange={handleFileUpload}
                            />
                            <div className="relative">
                                <button
                                    type="button"
                                    onClick={() => setIsMenuOpen(!isMenuOpen)}
                                    className={`flex items-center justify-center h-8 w-8 rounded-full transition-colors bg-white/[0.03] hover:bg-white/10 text-zinc-400 hover:text-zinc-100 border border-white/[0.07] cursor-pointer ${isMenuOpen ? "bg-white/10 text-zinc-100 border-white/20" : ""}`}
                                    title="Attach document, code, or text"
                                    aria-label="Attach context"
                                >
                                    <Plus className={`w-4 h-4 transition-transform duration-150 ${isMenuOpen ? "rotate-45" : ""}`} />
                                </button>
                                
                                <AnimatePresence>
                                    {isMenuOpen && (
                                        <motion.div
                                            initial={{ opacity: 0, y: 10, scale: 0.96 }}
                                            animate={{ opacity: 1, y: 0, scale: 1 }}
                                            exit={{ opacity: 0, y: 10, scale: 0.96 }}
                                            transition={{ duration: 0.14 }}
                                            className="absolute bottom-full left-0 mb-3 w-48 py-1.5 rounded-xl border border-white/[0.09] bg-[#14161b] shadow-2xl z-50 overflow-hidden"
                                        >
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setIsMenuOpen(false);
                                                    fileInputRef.current?.click();
                                                }}
                                                className="w-full flex items-center gap-3 px-3 py-2 text-xs text-zinc-200 hover:bg-white/[0.06] transition-colors cursor-pointer"
                                            >
                                                <div className="w-6 h-6 rounded-md bg-[#0070F3]/12 flex items-center justify-center">
                                                    <FileText className="w-3.5 h-3.5 text-[#3291FF]" />
                                                </div>
                                                <span className="font-medium">Upload Document</span>
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setIsMenuOpen(false);
                                                    setIsCodeEntryOpen(true);
                                                }}
                                                className="w-full flex items-center gap-3 px-3 py-2 text-xs text-zinc-200 hover:bg-white/[0.06] transition-colors cursor-pointer"
                                            >
                                                <div className="w-6 h-6 rounded-md bg-white/[0.05] flex items-center justify-center">
                                                    <Code className="w-3.5 h-3.5 text-zinc-300" />
                                                </div>
                                                <span className="font-medium">Paste Code</span>
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setIsMenuOpen(false);
                                                    setIsCodeEntryOpen(true);
                                                }}
                                                className="w-full flex items-center gap-3 px-3 py-2 text-xs text-zinc-200 hover:bg-white/[0.06] transition-colors cursor-pointer"
                                            >
                                                <div className="w-6 h-6 rounded-md bg-white/[0.05] flex items-center justify-center">
                                                    <AlignLeft className="w-3.5 h-3.5 text-zinc-300" />
                                                </div>
                                                <span className="font-medium">Paste Text</span>
                                            </button>
                                        </motion.div>
                                    )}
                                </AnimatePresence>
                            </div>

                            {/* Web Research Toggle */}
                            <button
                                type="button"
                                onClick={() => setWebResearch((prev) => !prev)}
                                className={`inline-flex items-center gap-1.5 h-8 px-2.5 rounded-full text-[11.5px] font-medium border transition-colors cursor-pointer ${
                                    webResearch || researchMode === "deep"
                                        ? "bg-[#0070F3]/14 border-[#0070F3]/40 text-[#3291FF]"
                                        : "bg-white/[0.03] border-white/[0.07] text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.07]"
                                }`}
                                title="Toggle live web research retrieval"
                                aria-pressed={webResearch || researchMode === "deep"}
                            >
                                <Globe className="w-3.5 h-3.5" aria-hidden="true" />
                                <span className="hidden sm:inline">Web</span>
                            </button>

                            {/* Research Mode Selector (Auto / Quick / Deep Research) */}
                            <button
                                type="button"
                                onClick={cycleResearchMode}
                                className={`inline-flex items-center gap-1.5 h-8 px-2.5 rounded-full text-[11.5px] font-medium border transition-colors cursor-pointer ${
                                    researchMode === "deep"
                                        ? "bg-[#0070F3]/14 border-[#0070F3]/40 text-[#3291FF]"
                                        : researchMode === "quick"
                                          ? "bg-white/[0.08] border-white/[0.16] text-zinc-200"
                                          : "bg-white/[0.03] border-white/[0.07] text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.07]"
                                }`}
                                title="Switch research depth (Auto → Quick → Deep Research)"
                            >
                                <Sparkles className="w-3 h-3" aria-hidden="true" />
                                <span>{RESEARCH_MODES.find((m) => m.id === researchMode)?.label}</span>
                            </button>
                        </div>
                        
                        {/* Right: Audio & Send */}
                        <div className="flex items-center gap-2">
                            <VoiceInputButton
                                isListening={false}
                                isSupported={isSupported}
                                startListening={handleStartAudio}
                                stopListening={stopListening}
                            />
                            <button
                                onClick={handleSend}
                                disabled={!hasText || isStreaming}
                                className={`flex h-8 w-8 sm:h-9 sm:w-9 flex-shrink-0 items-center justify-center rounded-xl transition-all duration-300 ${
                                    hasText && !isStreaming
                                    ? "bg-white text-black shadow-[0_0_15px_rgba(255,255,255,0.25)] hover:scale-105 cursor-pointer hover:bg-zinc-100"
                                    : "bg-white/[0.04] text-zinc-600 cursor-not-allowed border border-white/[0.02]"
                                    }`}
                                aria-label="Send message"
                            >
                                <ArrowUp className="w-4 h-4 sm:w-[18px] sm:h-[18px]" strokeWidth={2.5} />
                            </button>
                        </div>
                    </div>
                </div>
            )}

            <AnimatePresence>
                {(speechError || fileError) && (
                    <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        className="w-full mt-2 text-center text-[12px] text-red-400 font-medium px-4"
                    >
                        {fileError || speechError}
                    </motion.div>
                )}
            </AnimatePresence>

            <div className="mt-2 text-center text-[11px] text-theme-text-disabled font-medium px-4">
                Shastra AI can make mistakes. Check important info before use.
            </div>
        </motion.div>
    );
};

export default SystemAIComposer;
