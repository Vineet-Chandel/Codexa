import React, { useState } from "react";
import { GitCompare, Copy, Check } from "lucide-react";

export default function DiffBlock({ rawCode }) {
    const [copied, setCopied] = useState(false);
    const cleanDiff = (rawCode || "").trim();

    const handleCopy = () => {
        navigator.clipboard.writeText(cleanDiff);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
    };

    return (
        <div className="my-4 rounded-2xl overflow-hidden bg-[#0d0d12]/90 backdrop-blur-md shadow-[0_8px_25px_rgba(0,0,0,0.5)] font-mono text-[18px] sm:text-[19.5px] transition-all">
            {/* Header */}
            <div className="flex items-center justify-between px-4 py-3 bg-[#16161f]/80 select-none">
                <div className="flex items-center gap-2.5">
                    <GitCompare className="w-[18px] h-[18px] text-zinc-300" />
                    <span className="font-semibold text-theme-text-secondary text-[18px] uppercase tracking-wider">
                        Git Diff / Code Changes
                    </span>
                </div>

                <button
                    onClick={handleCopy}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/[0.05] hover:bg-white/10 text-theme-text-secondary hover:text-theme-text-primary transition-all text-[18px] font-medium cursor-pointer"
                    title="Copy diff"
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

            {/* Diff Body */}
            <div className="p-3 overflow-x-auto text-zinc-200 leading-relaxed font-mono selection:bg-white/30">
                {cleanDiff.split("\n").map((line, idx) => {
                    const isAddition = line.startsWith("+") && !line.startsWith("+++");
                    const isDeletion = line.startsWith("-") && !line.startsWith("---");
                    const isHeader = line.startsWith("@@") || line.startsWith("diff ") || line.startsWith("index ");

                    let lineStyle = "text-theme-text-secondary";
                    let bgStyle = "";

                    if (isAddition) {
                        lineStyle = "text-[#3291FF] font-medium";
                        bgStyle = "bg-[#0070F3]/10 -mx-3 px-3 rounded";
                    } else if (isDeletion) {
                        lineStyle = "text-rose-300 font-medium";
                        bgStyle = "bg-rose-500/10 -mx-3 px-3 rounded";
                    } else if (isHeader) {
                        lineStyle = "text-zinc-300 font-semibold";
                        bgStyle = "bg-white/5 -mx-3 px-3";
                    }

                    return (
                        <div key={idx} className={`py-0.5 whitespace-pre ${bgStyle} ${lineStyle}`}>
                            {line}
                        </div>
                    );
                })}
            </div>
        </div>
    );
}
