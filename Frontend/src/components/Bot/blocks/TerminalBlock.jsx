import React, { useState } from "react";
import { Terminal, Copy, Check } from "lucide-react";

export default function TerminalBlock({ rawCode }) {
    const [copied, setCopied] = useState(false);
    const cleanCommands = (rawCode || "").trim();

    const handleCopy = () => {
        // Strip leading $ or > if present when copying clean execution command
        const toCopy = cleanCommands
            .split("\n")
            .map((line) => line.replace(/^[$>]\s*/, ""))
            .join("\n");
        navigator.clipboard.writeText(toCopy);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
    };

    return (
        <div className="my-4 rounded-2xl overflow-hidden bg-[#0c0c11]/90 backdrop-blur-md shadow-[0_8px_25px_rgba(0,0,0,0.5)] font-mono text-[18px] sm:text-[19.5px] transition-all">
            {/* Terminal Window Chrome */}
            <div className="flex items-center justify-between px-4 py-3 bg-[#16161d]/80 select-none">
                <div className="flex items-center gap-3">
                    <div className="flex items-center gap-1.5">
                        <span className="w-3 h-3 rounded-full bg-[#ff5f56]/90 inline-block shadow-sm" />
                        <span className="w-3 h-3 rounded-full bg-[#ffbd2e]/90 inline-block shadow-sm" />
                        <span className="w-3 h-3 rounded-full bg-[#27c93f]/90 inline-block shadow-sm" />
                    </div>
                    <div className="flex items-center gap-2 text-theme-text-muted font-sans text-[18px] font-semibold">
                        <Terminal className="w-[18px] h-[18px] text-zinc-300" />
                        <span>Terminal</span>
                    </div>
                </div>

                <button
                    onClick={handleCopy}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/[0.05] hover:bg-white/10 text-theme-text-secondary hover:text-theme-text-primary transition-all text-[18px] font-medium cursor-pointer"
                    title="Copy commands"
                >
                    {copied ? (
                        <>
                            <Check className="w-3.5 h-3.5 text-[#3291FF]" />
                            <span className="text-[#3291FF] font-semibold">Copied</span>
                        </>
                    ) : (
                        <>
                            <Copy className="w-3.5 h-3.5 text-theme-text-muted" />
                            <span>Copy</span>
                        </>
                    )}
                </button>
            </div>

            {/* Terminal Body */}
            <div className="p-4 overflow-x-auto text-zinc-200 leading-relaxed font-mono selection:bg-white/30">
                {cleanCommands.split("\n").map((line, idx) => {
                    const isComment = line.trim().startsWith("#");
                    const hasPrompt = line.trim().startsWith("$") || line.trim().startsWith(">");
                    return (
                        <div key={idx} className="flex items-start gap-2 py-0.5">
                            {isComment ? (
                                <span className="text-theme-text-disabled italic">{line}</span>
                            ) : (
                                <>
                                    <span className="text-zinc-300/80 select-none font-bold">
                                        {hasPrompt ? "" : "$"}
                                    </span>
                                    <span className="text-[#3291FF]/90 font-medium">{line}</span>
                                </>
                            )}
                        </div>
                    );
                })}
            </div>
        </div>
    );
}
