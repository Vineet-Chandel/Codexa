import React, { useState } from "react";
import { Sparkles, Copy, Check } from "lucide-react";

export default function PromptBlock({ rawPrompt }) {
    const [copied, setCopied] = useState(false);
    const cleanPrompt = (rawPrompt || "").trim();

    const handleCopy = () => {
        navigator.clipboard.writeText(cleanPrompt);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
    };

    return (
        <div className="my-4 rounded-2xl overflow-hidden bg-[#121018]/90 backdrop-blur-md shadow-[0_8px_30px_rgba(255, 255, 255,0.15)] font-sans text-[18px] sm:text-[19.5px] transition-all">
            {/* Header */}
            <div className="flex items-center justify-between px-4 py-3 bg-[#1a1526]/80 select-none">
                <div className="flex items-center gap-2.5">
                    <div className="p-1.5 rounded-lg bg-white/20 text-zinc-300">
                        <Sparkles className="w-[18px] h-[18px]" />
                    </div>
                    <span className="font-bold text-zinc-100 text-[18px] tracking-wider uppercase">
                        AI Prompt / Workflow Specification
                    </span>
                </div>

                <button
                    onClick={handleCopy}
                    className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-white hover:bg-zinc-200 text-black transition-all text-[18px] font-semibold shadow-md cursor-pointer"
                    title="Copy prompt for Cursor / Antigravity"
                >
                    {copied ? (
                        <>
                            <Check className="w-3.5 h-3.5 text-theme-text-primary" />
                            <span>Copied</span>
                        </>
                    ) : (
                        <>
                            <Copy className="w-3.5 h-3.5" />
                            <span>Copy Prompt</span>
                        </>
                    )}
                </button>
            </div>

            {/* Prompt Body */}
            <div className="p-4 overflow-x-auto text-zinc-100/90 leading-relaxed font-mono whitespace-pre-wrap selection:bg-white/40">
                {cleanPrompt}
            </div>
        </div>
    );
}
