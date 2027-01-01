import { useId, useMemo } from "react";
import { Table } from "lucide-react";
import CopyActionButton from "./CopyActionButton";

function escapeCsvCell(val) {
    const str = String(val ?? "").replace(/\r?\n/g, " ").trim();
    if (/[",]/.test(str)) return `"${str.replace(/"/g, '""')}"`;
    return str;
}

function toMarkdownTable(headers, rows) {
    if (!headers.length) return "";
    const head = `| ${headers.join(" | ")} |`;
    const sep = `| ${headers.map(() => "---").join(" | ")} |`;
    const body = rows.map((r) => `| ${headers.map((_, i) => String(r[i] ?? "").replace(/\r?\n/g, " ")).join(" | ")} |`);
    return [head, sep, ...body].join("\n");
}

function toCsvTable(headers, rows) {
    const head = headers.map(escapeCsvCell).join(",");
    const body = rows.map((r) => headers.map((_, i) => escapeCsvCell(r[i] ?? "")).join(","));
    return [head, ...body].join("\n");
}

function parseRawMarkdown(rawMarkdownTable) {
    const lines = (rawMarkdownTable || "").trim().split("\n").filter(Boolean);
    if (lines.length < 2) return { headers: [], rows: [] };
    const splitRow = (line) =>
        line
            .split("|")
            .map((cell) => cell.trim())
            .filter((cell, idx, arr) => (idx !== 0 || cell !== "") && (idx !== arr.length - 1 || cell !== ""));

    const headers = splitRow(lines[0]);
    const rows = lines
        .slice(1)
        .filter((l) => !/^[|\s-:]+$/.test(l))
        .map(splitRow);
    return { headers, rows };
}

/**
 * Responsive dark obsidian comparison/data table with:
 * - Semantic thead/tbody/th + keyboard-scrollable region
 * - Sticky column & row headers on wide containers
 * - Container-query stacked card transformation below 560px
 * - 1-click Copy Markdown & Copy CSV actions
 */
export default function TechnicalTable({
    rawMarkdownTable = "",
    headers: propHeaders = null,
    rows: propRows = null,
    renderedHeaders = null,
    renderedRows = null,
    caption = "Reference Table",
}) {
    const captionId = useId();

    const { headers, rows } = useMemo(() => {
        if (Array.isArray(propHeaders) && Array.isArray(propRows)) {
            return { headers: propHeaders, rows: propRows };
        }
        return parseRawMarkdown(rawMarkdownTable);
    }, [propHeaders, propRows, rawMarkdownTable]);

    const markdownText = useMemo(
        () => (rawMarkdownTable?.trim() ? rawMarkdownTable.trim() : toMarkdownTable(headers, rows)),
        [rawMarkdownTable, headers, rows],
    );
    const csvText = useMemo(() => toCsvTable(headers, rows), [headers, rows]);

    if (!headers.length && !rows.length) return null;

    const labelVars = {};
    headers.forEach((h, i) => {
        labelVars[`--col-label-${i + 1}`] = JSON.stringify(String(h || `Column ${i + 1}`));
    });

    return (
        <div className="my-5 rounded-2xl overflow-hidden bg-[#0b0c0f] border border-white/[0.08] shadow-[0_8px_30px_rgba(0,0,0,0.45)] font-sans">
            {/* Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-2.5 px-5 py-3.5 bg-[#101217] border-b border-white/[0.07]">
                <div className="flex items-center gap-2.5 min-w-0">
                    <span className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-[#0070F3]/12 text-[#3291FF] shrink-0">
                        <Table className="w-5 h-5" aria-hidden="true" />
                    </span>
                    <span id={captionId} className="text-[16.5px] font-bold uppercase tracking-[0.12em] text-zinc-300 truncate">
                        {caption}
                    </span>
                    <span className="hidden sm:inline-flex text-[15px] font-mono text-zinc-500 px-2 py-0.5 rounded bg-white/[0.04]">
                        {rows.length} {rows.length === 1 ? "row" : "rows"}
                    </span>
                </div>

                <div className="flex items-center gap-1.5">
                    <CopyActionButton
                        text={markdownText}
                        label="Markdown"
                        copiedLabel="Copied MD"
                        ariaLabel="Copy table as Markdown"
                    />
                    <CopyActionButton
                        text={csvText}
                        label="CSV"
                        copiedLabel="Copied CSV"
                        ariaLabel="Copy table as CSV"
                    />
                </div>
            </div>

            {/* Keyboard-scrollable container-query region (no vertical clamp to prevent clipped rows) */}
            <div
                tabIndex={0}
                role="region"
                aria-labelledby={captionId}
                className="codexa-table-wrapper overflow-x-auto max-w-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0070F3]/60"
            >
                <table className="codexa-responsive-table w-full text-left border-separate border-spacing-0" style={labelVars}>
                    <thead>
                        <tr>
                            {headers.map((h, i) => (
                                <th
                                    key={i}
                                    scope="col"
                                    className="px-5 py-4 text-[18px] font-bold uppercase tracking-wider text-zinc-200 bg-[#101217] border-b border-white/[0.08] whitespace-nowrap"
                                >
                                    {renderedHeaders?.[i] ?? h}
                                </th>
                            ))}
                        </tr>
                    </thead>
                    <tbody>
                        {rows.map((row, rIdx) => (
                            <tr key={rIdx} className="codexa-table-row transition-colors hover:bg-white/[0.025]">
                                {headers.map((_, cIdx) => {
                                    const isRowHeader = cIdx === 0;
                                    const content = renderedRows?.[rIdx]?.[cIdx] ?? row[cIdx] ?? "";
                                    if (isRowHeader) {
                                        return (
                                            <th
                                                key={cIdx}
                                                scope="row"
                                                data-col={cIdx + 1}
                                                className="px-5 py-4 text-[22px] font-semibold text-zinc-100 bg-[#0b0c0f] border-b border-white/[0.05] align-top whitespace-nowrap"
                                            >
                                                {content}
                                            </th>
                                        );
                                    }
                                    return (
                                        <td
                                            key={cIdx}
                                            data-col={cIdx + 1}
                                            className="px-5 py-4 text-[22px] text-zinc-300 border-b border-white/[0.05] leading-relaxed align-top"
                                        >
                                            {content}
                                        </td>
                                    );
                                })}
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </div>
    );
}
