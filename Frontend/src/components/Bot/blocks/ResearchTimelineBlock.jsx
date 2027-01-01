import { Calendar } from "lucide-react";
import CitationPill from "./CitationPill";

/**
 * Centered high-craft formula / legal-rule conversion display block
 * (e.g., `1 mg/kg = 1 ppm`, `Fine = min(€35M, 7% global turnover)`).
 */
export function FormulaBlock({ formula = null, rawText = null, caption = null }) {
    const expr = formula?.expression || rawText || "";
    const note = formula?.note || caption || "";
    if (!String(expr).trim()) return null;

    return (
        <figure className="my-5 rounded-2xl bg-[#0b0c0f] border border-white/[0.08] px-6 py-6 text-center font-sans">
            <div className="font-mono text-[26px] sm:text-[28.5px] font-medium text-white tracking-wide break-words">
                {String(expr).trim()}
            </div>
            {note && (
                <figcaption className="mt-2.5 text-[19.5px] text-zinc-400 leading-relaxed max-w-none mx-auto">
                    {note}
                </figcaption>
            )}
        </figure>
    );
}

/**
 * High-craft vertical timeline rail with In Force / Upcoming / Transitional pills
 * (strictly Black/Gray/White + Vercel Blue).
 */
export default function ResearchTimelineBlock({ title = null, events = [], sources = [] }) {
    if (!Array.isArray(events) || events.length === 0) return null;
    const sourceById = new Map((sources || []).map((s) => [s.id, s]));

    return (
        <section className="my-5 rounded-2xl bg-[#0b0c0f] border border-white/[0.08] p-6 sm:p-7 font-sans">
            {title && (
                <h3 className="text-[18px] font-bold uppercase tracking-[0.14em] text-[#3291FF] mb-5 flex items-center gap-2.5">
                    <Calendar className="w-5 h-5" aria-hidden="true" />
                    {title}
                </h3>
            )}
            <ol className="list-none m-0 p-0 space-y-0">
                {events.map((ev, idx) => {
                    const isLast = idx === events.length - 1;
                    const st = String(ev.status || "").toLowerCase();
                    const isInForce = /in[\s_]force|effective|active|operative|applicable/.test(st);
                    const cited = (ev.citationIds || []).map((id) => sourceById.get(id)).filter(Boolean);

                    return (
                        <li key={ev.id || idx} className="flex gap-5 items-stretch">
                            <div className="flex flex-col items-center w-5 shrink-0">
                                <span
                                    className={`mt-2 w-3.5 h-3.5 rounded-full shrink-0 border-2 ${
                                        isInForce
                                            ? "bg-[#0070F3] border-[#3291FF] shadow-[0_0_12px_rgba(0,112,243,0.45)]"
                                            : "bg-[#0b0c0f] border-zinc-400"
                                    }`}
                                />
                                {!isLast && <span className="w-px flex-1 bg-white/[0.12] my-1" />}
                            </div>
                            <div className={`flex-1 min-w-0 ${isLast ? "" : "pb-6"}`}>
                                <div className="flex flex-wrap items-center gap-2.5">
                                    <span className="font-mono text-[19.5px] font-semibold text-zinc-100">
                                        {ev.date || ev.period}
                                    </span>
                                    {ev.status && (
                                        <span
                                            className={`text-[16px] font-semibold uppercase tracking-wider px-2.5 py-0.5 rounded-full border ${
                                                isInForce
                                                    ? "text-[#3291FF] bg-[#0070F3]/12 border-[#0070F3]/35"
                                                    : "text-zinc-300 bg-white/[0.04] border-white/[0.12]"
                                            }`}
                                        >
                                            {ev.status.replace(/_/g, " ")}
                                        </span>
                                    )}
                                    {ev.dateKind && (
                                        <span className="text-[16.5px] text-zinc-500">
                                            {ev.dateKind}
                                        </span>
                                    )}
                                </div>
                                <h4 className="mt-1.5 text-[23px] font-semibold text-zinc-100 leading-snug">
                                    {ev.title}
                                </h4>
                                {ev.description && (
                                    <p className="mt-1.5 text-[22px] text-zinc-300 leading-relaxed max-w-none">
                                        {ev.description}
                                        {cited.length > 0 && <CitationPill sources={cited} />}
                                    </p>
                                )}
                                {ev.milestone && (
                                    <p className="mt-1.5 text-[19.5px] text-zinc-400">
                                        Milestone: {ev.milestone}
                                    </p>
                                )}
                            </div>
                        </li>
                    );
                })}
            </ol>
        </section>
    );
}
