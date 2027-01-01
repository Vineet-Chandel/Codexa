import React, { useState } from "react";
import { Prism as SyntaxHighlighter } from "react-syntax-highlighter";
import { vscDarkPlus } from "react-syntax-highlighter/dist/esm/styles/prism";
import { Copy, Check, Code, ChevronDown, ChevronUp, FileCode } from "lucide-react";

/**
 * Enhanced CodeBlock Component
 * Features:
 * - Syntax highlighting via react-syntax-highlighter (VS Code Dark+)
 * - Language badge & optional filename extraction
 * - Interactive copy button with animated state feedback
 * - Expand / Collapse toggle for long code files (> 28 lines)
 * - Line numbers toggle and line count badge
 */
export default function CodeBlock({ rawCode, language = "code", filename = null }) {
    const [copied, setCopied] = useState(false);
    const [isExpanded, setIsExpanded] = useState(false);

    let cleanLang = (language || "text").toLowerCase().trim();
    let codeContent = (rawCode || "").trim();
    let detectedFilename = filename;

    // Detect language or filename if first line has format: // filename: xyz or language
    const lines = codeContent.split("\n");
    const lineCount = lines.length;
    const isLongCode = lineCount > 28;

    // Check if first line contains filename hint like // auth.controller.js or // filename: ...
    if (lines[0] && (lines[0].startsWith("// ") || lines[0].startsWith("# "))) {
        const firstLine = lines[0].replace(/^(\/\/|#)\s*/, "").trim();
        if (firstLine.includes(".") && !firstLine.includes(" ")) {
            detectedFilename = firstLine;
            codeContent = lines.slice(1).join("\n").trim();
        }
    }

    // Map common aliases to prism languages
    const langMap = {
        js: "javascript",
        jsx: "jsx",
        ts: "typescript",
        tsx: "tsx",
        py: "python",
        rb: "ruby",
        sh: "bash",
        zsh: "bash",
        yml: "yaml",
        golang: "go",
        rs: "rust",
        cs: "csharp",
        cpp: "cpp",
        c: "c",
        sql: "sql",
        json: "json",
        html: "html",
        css: "css",
        md: "markdown",
    };

    const prismLang = langMap[cleanLang] || cleanLang;

    const handleCopy = () => {
        navigator.clipboard.writeText(codeContent);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
    };

    const displayedCode = isLongCode && !isExpanded
        ? lines.slice(0, 25).join("\n")
        : codeContent;

    return (
        <div className="my-4 rounded-2xl overflow-hidden bg-[#111116]/90 backdrop-blur-md shadow-[0_8px_30px_rgba(0,0,0,0.4)] font-mono text-[18px] sm:text-[19.5px] group/code transition-all duration-200">
            {/* Code Block Header */}
            <div className="flex items-center justify-between px-4 py-3 bg-[#17171e]/80 text-theme-text-muted select-none">
                <div className="flex items-center gap-2.5 min-w-0">
                    {detectedFilename ? (
                        <div className="flex items-center gap-2 text-zinc-200 font-sans text-[18px] font-medium truncate">
                            <FileCode className="w-[18px] h-[18px] text-zinc-300 flex-shrink-0" />
                            <span className="truncate">{detectedFilename}</span>
                        </div>
                    ) : (
                        <div className="flex items-center gap-2 font-semibold text-zinc-300 uppercase tracking-wider text-[16.5px]">
                            <Code className="w-[18px] h-[18px] text-zinc-300" />
                            <span>{cleanLang || "CODE"}</span>
                        </div>
                    )}
                    <span className="text-[15px] text-theme-text-disabled hidden sm:inline px-2 py-0.5 rounded bg-white/[0.04]">
                        {lineCount} {lineCount === 1 ? "line" : "lines"}
                    </span>
                </div>

                <div className="flex items-center gap-1.5">
                    <button
                        onClick={handleCopy}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/[0.05] hover:bg-white/10 text-theme-text-secondary hover:text-theme-text-primary transition-all text-[18px] font-medium cursor-pointer"
                        title="Copy code"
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
            </div>

            {/* Code Area */}
            <div className="relative">
                <div className="overflow-x-auto p-3.5 scrollbar-thin scrollbar-thumb-zinc-700 scrollbar-track-transparent">
                    <SyntaxHighlighter
                        language={prismLang}
                        style={vscDarkPlus}
                        showLineNumbers={lineCount > 3}
                        lineNumberStyle={{
                            minWidth: "2.2em",
                            paddingRight: "1em",
                            color: "rgba(255, 255, 255, 0.2)",
                            userSelect: "none",
                            fontSize: "16.5px",
                        }}
                        customStyle={{
                            margin: 0,
                            padding: 0,
                            background: "transparent",
                            fontSize: "inherit",
                            lineHeight: "1.6",
                        }}
                        codeTagProps={{
                            style: {
                                fontFamily: "inherit",
                            },
                        }}
                    >
                        {displayedCode}
                    </SyntaxHighlighter>
                </div>

                {/* Fade overlay & Show more button for long code */}
                {isLongCode && !isExpanded && (
                    <div className="absolute bottom-0 inset-x-0 h-20 bg-gradient-to-t from-[#111116] via-[#111116]/90 to-transparent flex items-end justify-center pb-2">
                        <button
                            onClick={() => setIsExpanded(true)}
                            className="flex items-center gap-2 px-4 py-1.5 rounded-full bg-white/20 hover:bg-white/30 text-zinc-300 hover:text-theme-text-primary text-[18px] font-semibold shadow-lg backdrop-blur-md transition-all cursor-pointer"
                        >
                            <ChevronDown className="w-[18px] h-[18px]" />
                            <span>Expand {lineCount - 25} more lines</span>
                        </button>
                    </div>
                )}
            </div>

            {/* Collapse footer when expanded */}
            {isLongCode && isExpanded && (
                <div className="flex justify-center py-2 bg-[#14141a]">
                    <button
                        onClick={() => setIsExpanded(false)}
                        className="flex items-center gap-1.5 text-[16.5px] text-theme-text-muted hover:text-zinc-300 transition-colors font-medium cursor-pointer"
                    >
                        <ChevronUp className="w-[18px] h-[18px]" />
                        <span>Collapse code</span>
                    </button>
                </div>
            )}
        </div>
    );
}
