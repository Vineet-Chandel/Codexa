import React, { useState } from "react";
import { FolderTree, Copy, Check } from "lucide-react";

export default function FileTreeBlock({ rawCode }) {
    const [copied, setCopied] = useState(false);
    const cleanTree = (rawCode || "").trim();

    const handleCopy = () => {
        navigator.clipboard.writeText(cleanTree);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
    };

    return (
        <div className="my-4 rounded-2xl overflow-hidden bg-[#0c0c11]/90 backdrop-blur-md shadow-[0_8px_25px_rgba(0,0,0,0.5)] font-mono text-[18px] sm:text-[19.5px] transition-all">
            {/* Header */}
            <div className="flex items-center justify-between px-4 py-3 bg-[#15151c]/80 select-none">
                <div className="flex items-center gap-2.5">
                    <FolderTree className="w-[18px] h-[18px] text-zinc-300" />
                    <span className="font-semibold text-theme-text-secondary text-[18px] tracking-wide">
                        Project File Structure
                    </span>
                </div>

                <button
                    onClick={handleCopy}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/[0.05] hover:bg-white/10 text-theme-text-secondary hover:text-theme-text-primary transition-all text-[18px] font-medium cursor-pointer"
                    title="Copy structure"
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

            {/* Tree Body */}
            <pre className="p-4 overflow-x-auto text-zinc-100/90 leading-relaxed font-mono selection:bg-white/30">
                <code>{cleanTree}</code>
            </pre>
        </div>
    );
}
