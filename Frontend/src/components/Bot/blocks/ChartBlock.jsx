import { BarChart3 } from "lucide-react";
import {
    ResponsiveContainer,
    BarChart,
    Bar,
    AreaChart,
    Area,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip,
    Cell,
} from "recharts";

const PALETTE = ["#0070F3", "#3291FF", "#e4e4e7", "#71717a", "#52525b"];

function ChartTooltip({ active, payload, label, unit }) {
    if (!active || !payload?.length) return null;
    return (
        <div className="rounded-xl bg-[#0e1016] border border-white/[0.14] px-4 py-3 shadow-2xl text-[19px] font-sans">
            <div className="font-semibold text-zinc-100 mb-1.5">{label}</div>
            {payload.map((entry, idx) => (
                <div key={idx} className="flex items-center justify-between gap-4 text-zinc-300 tabular-nums">
                    <span className="inline-flex items-center gap-2">
                        <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: entry.color || "#3291FF" }} />
                        {entry.name}
                    </span>
                    <strong className="text-zinc-100">
                        {entry.value}
                        {unit ? ` ${unit}` : ""}
                    </strong>
                </div>
            ))}
        </div>
    );
}

/**
 * Monochrome Obsidian + Vercel Blue interactive data chart block using Recharts.
 * Accepts structured `{ title, type, unit, data, series, caption, sourceNote, isIllustrative }`.
 */
export default function ChartBlock({ chart = null, rawJson = null }) {
    let cfg = chart;
    if (!cfg && typeof rawJson === "string") {
        try {
            cfg = JSON.parse(rawJson);
        } catch {
            return null;
        }
    }
    if (!cfg || !Array.isArray(cfg.data) || cfg.data.length === 0) return null;

    const chartType = String(cfg.type || "bar").toLowerCase();
    const xKey = cfg.xKey || "label";
    const series = Array.isArray(cfg.series) && cfg.series.length > 0
        ? cfg.series
        : [{ key: cfg.valueKey || "value", label: cfg.valueLabel || cfg.unit || "Value" }];
    const unit = cfg.unit || "";
    const isHorizontal = chartType === "horizontal_bar" || chartType === "horizontal";

    return (
        <figure className="my-5 rounded-2xl bg-[#0b0c0f] border border-white/[0.08] overflow-hidden font-sans shadow-[0_8px_30px_rgba(0,0,0,0.4)]">
            <div className="flex flex-wrap items-center justify-between gap-2.5 px-5 py-3.5 bg-[#101217] border-b border-white/[0.07]">
                <div className="flex items-center gap-2.5 min-w-0">
                    <span className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-[#0070F3]/12 text-[#3291FF] shrink-0">
                        <BarChart3 className="w-5 h-5" aria-hidden="true" />
                    </span>
                    <span className="text-[20px] font-semibold text-zinc-100 truncate">
                        {cfg.title || "Data Comparison"}
                    </span>
                </div>
                <div className="flex items-center gap-2.5">
                    {unit && (
                        <span className="text-[16.5px] font-mono text-zinc-400 bg-white/[0.04] px-2.5 py-0.5 rounded">
                            {unit}
                        </span>
                    )}
                    {cfg.isIllustrative && (
                        <span className="text-[16px] font-medium text-zinc-400 border border-white/[0.1] px-3 py-0.5 rounded-full">
                            Illustrative
                        </span>
                    )}
                </div>
            </div>

            <div className="px-5 pt-6 pb-4 h-[340px] sm:h-[380px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                    {chartType === "area" || chartType === "line" ? (
                        <AreaChart data={cfg.data} margin={{ top: 10, right: 20, left: 10, bottom: 12 }}>
                            <CartesianGrid stroke="rgba(255,255,255,0.06)" strokeDasharray="3 3" vertical={false} />
                            <XAxis dataKey={xKey} tick={{ fill: "#a1a1aa", fontSize: 18 }} axisLine={{ stroke: "rgba(255,255,255,0.1)" }} tickLine={false} />
                            <YAxis tick={{ fill: "#a1a1aa", fontSize: 18 }} axisLine={false} tickLine={false} width={72} />
                            <Tooltip content={<ChartTooltip unit={unit} />} />
                            {series.map((s, idx) => (
                                <Area
                                    key={s.key}
                                    type="monotone"
                                    dataKey={s.key}
                                    name={s.label || s.key}
                                    stroke={PALETTE[idx % PALETTE.length]}
                                    fill={PALETTE[idx % PALETTE.length]}
                                    fillOpacity={idx === 0 ? 0.16 : 0.08}
                                    strokeWidth={2.5}
                                />
                            ))}
                        </AreaChart>
                    ) : isHorizontal ? (
                        <BarChart data={cfg.data} layout="vertical" margin={{ top: 6, right: 28, left: 14, bottom: 6 }}>
                            <CartesianGrid stroke="rgba(255,255,255,0.06)" strokeDasharray="3 3" horizontal={false} />
                            <XAxis type="number" tick={{ fill: "#a1a1aa", fontSize: 18 }} axisLine={{ stroke: "rgba(255,255,255,0.1)" }} tickLine={false} />
                            <YAxis dataKey={xKey} type="category" width={190} tick={{ fill: "#e4e4e7", fontSize: 18 }} axisLine={false} tickLine={false} />
                            <Tooltip content={<ChartTooltip unit={unit} />} cursor={{ fill: "rgba(255,255,255,0.03)" }} />
                            {series.map((s, idx) => (
                                <Bar key={s.key} dataKey={s.key} name={s.label || s.key} radius={[0, 6, 6, 0]} maxBarSize={36} fill={PALETTE[idx % PALETTE.length]}>
                                    {series.length === 1 &&
                                        cfg.data.map((_, dIdx) => (
                                            <Cell key={dIdx} fill={dIdx === 0 ? "#0070F3" : dIdx === 1 ? "#3291FF" : "#52525b"} />
                                        ))}
                                </Bar>
                            ))}
                        </BarChart>
                    ) : (
                        <BarChart data={cfg.data} margin={{ top: 10, right: 20, left: 8, bottom: 12 }}>
                            <CartesianGrid stroke="rgba(255,255,255,0.06)" strokeDasharray="3 3" vertical={false} />
                            <XAxis dataKey={xKey} tick={{ fill: "#d4d4d8", fontSize: 18 }} axisLine={{ stroke: "rgba(255,255,255,0.1)" }} tickLine={false} />
                            <YAxis tick={{ fill: "#a1a1aa", fontSize: 18 }} axisLine={false} tickLine={false} width={72} />
                            <Tooltip content={<ChartTooltip unit={unit} />} cursor={{ fill: "rgba(255,255,255,0.03)" }} />
                            {series.map((s, idx) => (
                                <Bar key={s.key} dataKey={s.key} name={s.label || s.key} radius={[6, 6, 0, 0]} maxBarSize={52} fill={PALETTE[idx % PALETTE.length]}>
                                    {series.length === 1 &&
                                        cfg.data.map((_, dIdx) => (
                                            <Cell key={dIdx} fill={dIdx === 0 ? "#0070F3" : dIdx === 1 ? "#3291FF" : "#71717a"} />
                                        ))}
                                </Bar>
                            ))}
                        </BarChart>
                    )}
                </ResponsiveContainer>
            </div>

            {(cfg.caption || cfg.sourceNote) && (
                <figcaption className="px-5 py-3.5 border-t border-white/[0.06] text-[19px] text-zinc-400 leading-relaxed">
                    {cfg.caption}
                    {cfg.sourceNote && <span className="block mt-1 text-[17px] text-zinc-500">{cfg.sourceNote}</span>}
                </figcaption>
            )}
        </figure>
    );
}
