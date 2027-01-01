import { useState, useRef, useEffect } from "react";
import { ExternalLink, Globe, FileText } from "lucide-react";

const STATUS_LABELS = {
    effective: "Effective",
    adopted: "Adopted",
    published: "Published",
    proposed: "Proposed",
    superseded: "Superseded",
    repealed: "Repealed",
    expired: "Expired",
};

function isSafeHttpUrl(rawUrl) {
    if (!rawUrl || typeof rawUrl !== "string") return false;
    try {
        const u = new URL(rawUrl.trim());
        return u.protocol === "https:" || u.protocol === "http:";
    } catch {
        return false;
    }
}

function shortLabel(src) {
    const publisher = String(src?.publisher || "").trim();
    if (/eur-lex/i.test(publisher) || /eur-lex\.europa\.eu/i.test(src?.domain || "")) return "EUR-Lex";
    if (/european commission/i.test(publisher) || /digital-strategy\.ec\.europa\.eu/i.test(src?.domain || "")) return "European Commission";
    if (/ecfr\.gov/i.test(src?.domain || "")) return "eCFR";
    if (/federalregister\.gov/i.test(src?.domain || "")) return "Federal Register";
    if (/fao\.org|codex/i.test(src?.domain || "")) return "Codex / FAO";
    if (/mhlw\.go\.jp/i.test(src?.domain || "")) return "MHLW";
    if (/caa\.go\.jp/i.test(src?.domain || "")) return "CAA";
    if (/uaelegislation/i.test(src?.domain || "")) return "uaelegislation";
    if (/nabl-india/i.test(src?.domain || "")) return "NABL";
    if (src?.domain) return src.domain.replace(/^www\./, "").slice(0, 22);
    return src?.title?.slice(0, 18) || "Source";
}

/**
 * ChatGPT-style inline clickable citation tag pill (e.g. `EUR-Lex +1`, `eCFR`)
 * with an accessible dark Obsidian hover/click preview card showing title,
 * publisher, legal status, effective date, and extracted clause.
 */
export default function CitationPill({ sources = [], compact = false }) {
    const [open, setOpen] = useState(false);
    const wrapRef = useRef(null);
    const valid = Array.isArray(sources) ? sources.filter(Boolean) : [];

    useEffect(() => {
        if (!open) return;
        const onDocClick = (e) => {
            if (wrapRef.current && !wrapRef.current.contains(e.target)) {
                setOpen(false);
            }
        };
        const onKey = (e) => {
            if (e.key === "Escape") setOpen(false);
        };
        document.addEventListener("mousedown", onDocClick);
        document.addEventListener("keydown", onKey);
        return () => {
            document.removeEventListener("mousedown", onDocClick);
            document.removeEventListener("keydown", onKey);
        };
    }, [open]);

    if (valid.length === 0) return null;

    const primary = valid[0];
    const extraCount = valid.length - 1;
    const label = shortLabel(primary);
    const safeUrl = isSafeHttpUrl(primary.url);

    return (
        <span
            ref={wrapRef}
            className="relative inline-flex items-center align-baseline mx-1"
            onMouseEnter={() => setOpen(true)}
            onMouseLeave={() => setOpen(false)}
        >
            {valid.length === 1 && safeUrl && !compact ? (
                <a
                    href={primary.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    onFocus={() => setOpen(true)}
                    onBlur={() => setOpen(false)}
                    className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-[#161922] hover:bg-[#0070F3]/20 border border-white/[0.12] hover:border-[#0070F3]/50 text-[17px] font-medium text-zinc-200 hover:text-white leading-[1.35] transition-colors no-underline"
                    aria-label={`Source: ${primary.title || label}`}
                >
                    <Globe className="w-3.5 h-3.5 text-[#3291FF] shrink-0" aria-hidden="true" />
                    <span className="truncate max-w-[200px]">{label}</span>
                </a>
            ) : (
                <button
                    type="button"
                    onClick={() => setOpen((v) => !v)}
                    className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-[#161922] hover:bg-[#0070F3]/20 border border-white/[0.12] hover:border-[#0070F3]/50 text-[17px] font-medium text-zinc-200 hover:text-white leading-[1.35] transition-colors cursor-pointer"
                    aria-expanded={open}
                    aria-label={`View ${valid.length} sources starting with ${label}`}
                >
                    <Globe className="w-3.5 h-3.5 text-[#3291FF] shrink-0" aria-hidden="true" />
                    <span className="truncate max-w-[190px]">{label}</span>
                    {extraCount > 0 && (
                        <span className="text-[#3291FF] font-semibold tabular-nums">+{extraCount}</span>
                    )}
                </button>
            )}

            {open && (
                <span
                    role="tooltip"
                    className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 z-50 w-[380px] sm:w-[460px] rounded-xl bg-[#0e1016] border border-white/[0.14] shadow-[0_18px_48px_rgba(0,0,0,0.85)] p-4 text-left block font-sans"
                >
                    <span className="block space-y-3 max-h-[360px] overflow-y-auto">
                        {valid.map((src, i) => {
                            const safe = isSafeHttpUrl(src.url);
                            const st = STATUS_LABELS[String(src.legalStatus || "").toLowerCase()];
                            const excerpt = src.relevantExtracts?.[0] || src.snippet || "";
                            return (
                                <span
                                    key={src.id || i}
                                    className="block pt-2.5 first:pt-0 border-t border-white/[0.06] first:border-t-0 space-y-1.5"
                                >
                                    <span className="flex items-center justify-between gap-2">
                                        <span className="text-[16px] font-mono text-zinc-400 truncate">
                                            {src.publisher || src.domain || "Uploaded doc"}
                                        </span>
                                        {st && (
                                            <span className="text-[14px] font-semibold uppercase tracking-wider text-[#3291FF] bg-[#0070F3]/12 px-2 py-0.5 rounded shrink-0">
                                                {st}
                                            </span>
                                        )}
                                    </span>
                                    {safe ? (
                                        <a
                                            href={src.url}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="flex items-start gap-1.5 text-[19px] font-semibold text-zinc-100 hover:text-[#3291FF] leading-snug no-underline"
                                        >
                                            <span className="line-clamp-2 flex-1">{src.title || src.domain}</span>
                                            <ExternalLink className="w-4 h-4 shrink-0 mt-1 opacity-80" aria-hidden="true" />
                                        </a>
                                    ) : (
                                        <span className="flex items-start gap-1.5 text-[19px] font-semibold text-zinc-100 leading-snug">
                                            <FileText className="w-4 h-4 text-[#3291FF] shrink-0 mt-1" aria-hidden="true" />
                                            <span>{src.title || "Uploaded document"}</span>
                                        </span>
                                    )}
                                    {(src.publishedAt || src.effectiveAt) && (
                                        <span className="block text-[16px] font-mono text-zinc-500">
                                            {src.publishedAt ? `Published ${src.publishedAt}` : ""}
                                            {src.publishedAt && src.effectiveAt ? " · " : ""}
                                            {src.effectiveAt ? `Effective ${src.effectiveAt}` : ""}
                                        </span>
                                    )}
                                    {excerpt && (
                                        <span className="block text-[17px] text-zinc-400 leading-relaxed line-clamp-2">
                                            {excerpt}
                                        </span>
                                    )}
                                </span>
                            );
                        })}
                    </span>
                </span>
            )}
        </span>
    );
}
