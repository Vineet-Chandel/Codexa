import { FileCheck2 } from "lucide-react";

/**
 * Structured Scorecard / Case Study preview card inspired by ChatGPT's
 * compliance assessment card: metadata grid + inner comparison rows + overall verdict.
 * Styled strictly in Black/Obsidian/Gray/White + Vercel Blue.
 */
export default function CaseStudyCard({ card = null, rawJson = null }) {
    let data = card;
    if (!data && typeof rawJson === "string") {
        try {
            data = JSON.parse(rawJson);
        } catch {
            return null;
        }
    }
    if (!data || !data.title) return null;

    const meta = Array.isArray(data.metadata) ? data.metadata : [];
    const columns = Array.isArray(data.columns) ? data.columns : [];
    const rows = Array.isArray(data.rows) ? data.rows : [];
    const verdict = data.verdict || null;

    return (
        <section className="my-5 rounded-2xl bg-[#0b0c0f] border border-white/[0.1] overflow-hidden font-sans shadow-[0_10px_34px_rgba(0,0,0,0.45)]">
            <div className="px-6 py-5 border-b border-white/[0.07] bg-[#101217]">
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                    <h3 className="text-[24px] font-semibold text-zinc-100 flex items-center gap-2.5">
                        <FileCheck2 className="w-[22px] h-[22px] text-[#3291FF] shrink-0" aria-hidden="true" />
                        {data.title}
                    </h3>
                    {data.isIllustrative !== false && (
                        <span className="text-[16.5px] font-medium text-zinc-400 border border-white/[0.1] px-3 py-0.5 rounded-full">
                            Illustrative example
                        </span>
                    )}
                </div>
                {data.subtitle && (
                    <p className="mt-1.5 text-[19.5px] text-zinc-400 leading-relaxed">{data.subtitle}</p>
                )}
            </div>

            {meta.length > 0 && (
                <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-4 px-6 py-5 border-b border-white/[0.06] m-0">
                    {meta.map((item, idx) => (
                        <div key={idx}>
                            <dt className="text-[17px] font-medium text-zinc-500">{item.label}</dt>
                            <dd className="mt-0.5 text-[22.5px] font-semibold text-zinc-100 m-0">{item.value}</dd>
                        </div>
                    ))}
                </dl>
            )}

            {columns.length > 0 && rows.length > 0 && (
                <div className="px-6 py-5 overflow-x-auto">
                    {data.tableLabel && (
                        <div className="text-[18px] font-semibold uppercase tracking-wider text-zinc-400 mb-3">
                            {data.tableLabel}
                        </div>
                    )}
                    <table className="w-full text-left border-collapse">
                        <thead>
                            <tr>
                                {columns.map((col, idx) => (
                                    <th
                                        key={idx}
                                        className="pb-3 pr-5 text-[18px] font-semibold text-zinc-400 border-b border-white/[0.08] whitespace-nowrap"
                                    >
                                        {col}
                                    </th>
                                ))}
                            </tr>
                        </thead>
                        <tbody>
                            {rows.map((row, rIdx) => (
                                <tr key={rIdx}>
                                    {columns.map((_, cIdx) => (
                                        <td
                                            key={cIdx}
                                            className={`py-3 pr-5 text-[21px] border-b border-white/[0.05] align-top ${
                                                cIdx === 0 ? "font-medium text-zinc-100" : "text-zinc-300"
                                            }`}
                                        >
                                            {row[cIdx] ?? "—"}
                                        </td>
                                    ))}
                                </tr>
                            ))}
                        </tbody>
                    </table>
                    {data.footnote && (
                        <p className="mt-3 text-[18px] text-zinc-500 leading-relaxed">{data.footnote}</p>
                    )}
                </div>
            )}

            {verdict && (
                <div className="px-6 py-4 bg-[#0e1015] border-t border-white/[0.07] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="min-w-0">
                        <div className="text-[20px] font-semibold text-zinc-100">
                            {verdict.label || "Overall assessment"}
                        </div>
                        {verdict.summary && (
                            <p className="mt-1 text-[20px] text-zinc-400 leading-relaxed">{verdict.summary}</p>
                        )}
                    </div>
                    {verdict.status && (
                        <span className="self-start sm:self-center shrink-0 text-[18px] font-semibold px-4 py-1.5 rounded-full bg-[#0070F3]/14 border border-[#0070F3]/40 text-[#3291FF]">
                            {verdict.status}
                        </span>
                    )}
                </div>
            )}
        </section>
    );
}
