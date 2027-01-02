import { useId, useMemo, useState } from "react";
import { Eye, PenLine, Sparkles } from "lucide-react";
import { extractWritingPlainText } from "./writingContent";
import { WritingBench } from "./WritingBench";
import { WritingBenchContent } from "./WritingBenchContent";
import { hasEffectiveWritingValue } from "./markdownToWriting";

const SIZE_CLASSES = {
    xs: {
        editor: "min-h-[112px] [&_.tiptap]:min-h-[96px]",
        preview: "min-h-[112px]",
    },
    compact: {
        editor: "min-h-[168px] [&_.tiptap]:min-h-[148px]",
        preview: "min-h-[168px]",
    },
    tall: {
        editor: "min-h-[250px] [&_.tiptap]:min-h-[230px]",
        preview: "min-h-[250px]",
    },
};

/**
 * CodeSarthi WritingBench editor shell with a smooth borderless dark-graphite UI,
 * integrated Write / Preview segmented control, slash-command hint, and live character counter.
 */
export function WritingBenchField({
    label = "Description",
    value = "",
    content = null,
    onChange,
    placeholder = "Write something...",
    maxLength = 10000,
    size = "compact",
    showCounter = true,
    showModeSwitch = true,
    previewBadgeText = "Live Preview",
    emptyPreviewText = "Nothing written yet. Switch to Write and type / to insert headings, lists, checklists, tables, callouts, or code.",
    autoFocus = false,
    className = "",
}) {
    const [mode, setMode] = useState("write");
    const sizeClasses = SIZE_CLASSES[size] || SIZE_CLASSES.compact;
    const tabIdPrefix = useId();
    const writeTabId = `${tabIdPrefix}-write`;
    const previewTabId = `${tabIdPrefix}-preview`;
    const panelId = `${tabIdPrefix}-panel`;

    const safeValue = String(value ?? "");

    const stats = useMemo(() => {
        const plain = safeValue.trim()
            ? safeValue
            : content
              ? extractWritingPlainText(content)
              : "";
        const trimmed = plain.trim();
        return {
            words: trimmed ? trimmed.split(/\s+/).length : 0,
            chars: safeValue.length,
        };
    }, [content, safeValue]);

    const hasContent = hasEffectiveWritingValue(safeValue, content);
    const ratio = maxLength > 0 ? Math.min(1, stats.chars / maxLength) : 0;
    const nearLimit = ratio >= 0.9;
    const atLimit = maxLength > 0 && stats.chars >= maxLength;

    return (
        <div className={`wb-field ${className}`}>
            {/* Top Bar */}
            <div className="wb-field-bar">
                <div className="flex items-center gap-2.5 min-w-0">
                    {showModeSwitch && (
                        <div
                            role="tablist"
                            aria-label={`${label} editor mode`}
                            className="wb-field-tabs shrink-0"
                        >
                            <button
                                id={writeTabId}
                                type="button"
                                role="tab"
                                aria-selected={mode === "write"}
                                aria-controls={panelId}
                                onClick={() => setMode("write")}
                                className="wb-field-tab"
                            >
                                <PenLine size={12} aria-hidden="true" />
                                Write
                            </button>
                            <button
                                id={previewTabId}
                                type="button"
                                role="tab"
                                aria-selected={mode === "preview"}
                                aria-controls={panelId}
                                onClick={() => setMode("preview")}
                                className="wb-field-tab"
                            >
                                <Eye size={12} aria-hidden="true" />
                                Preview
                            </button>
                        </div>
                    )}

                    {mode === "preview" && (
                        <span className="hidden sm:inline-flex items-center gap-1.5 truncate text-[11px] font-medium text-zinc-400">
                            <Sparkles size={11} className="text-zinc-400 shrink-0" aria-hidden="true" />
                            <span className="truncate">{previewBadgeText}</span>
                        </span>
                    )}
                </div>

                {showCounter && (
                    <span
                        className={`font-mono text-[10px] font-semibold shrink-0 px-2 py-0.5 rounded-md ${
                            atLimit
                                ? "bg-red-500/15 text-red-300"
                                : nearLimit
                                  ? "bg-[#0070F3]/15 text-[#3291FF]"
                                  : "bg-white/[0.05] text-zinc-400"
                        }`}
                    >
                        {stats.words}w · {stats.chars}
                        {maxLength && maxLength < 50000 ? `/${maxLength}` : "c"}
                    </span>
                )}
            </div>

            {/* Body */}
            <div
                id={panelId}
                role="tabpanel"
                aria-labelledby={mode === "write" ? writeTabId : previewTabId}
            >
                {mode === "write" ? (
                    <div className={`px-4 py-3.5 ${sizeClasses.editor}`}>
                        <WritingBench
                            value={safeValue}
                            content={content ?? undefined}
                            onChange={(text, nextContent) => onChange?.(text, nextContent)}
                            label={label}
                            placeholder={placeholder}
                            maxLength={maxLength}
                            fallbackMode="markdown"
                            autoFocus={autoFocus}
                        />
                    </div>
                ) : (
                    <div className={`wb-field-preview-pane px-4 py-3.5 ${sizeClasses.preview}`}>
                        {hasContent ? (
                            <WritingBenchContent
                                value={safeValue}
                                content={content ?? undefined}
                                fallbackMode="markdown"
                                className="[overflow-wrap:anywhere]"
                            />
                        ) : (
                            <p className="text-xs italic text-zinc-500 py-3">{emptyPreviewText}</p>
                        )}
                    </div>
                )}
            </div>
        </div>
    );
}

export default WritingBenchField;
