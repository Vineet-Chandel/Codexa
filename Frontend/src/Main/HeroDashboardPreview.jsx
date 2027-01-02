import {
    AlertCircle,
    Calendar,
    Check,
    ChevronLeft,
    ChevronRight,
    Info,
    Layers,
    PanelLeft,
    Plus,
    Search,
    Target,
} from "lucide-react";

const DUMMY_TEAM_STATS = [
    { label: "Members", value: "12" },
    { label: "Active", value: "9" },
    { label: "Idle", value: "3" },
];

const DUMMY_ACTIVITY_BARS = [
    { day: "Mon", hours: 6.4, heightPct: 72 },
    { day: "Tue", hours: 7.8, heightPct: 88 },
    { day: "Wed", hours: 5.2, heightPct: 58 },
    { day: "Thu", hours: 8.6, heightPct: 96 },
    { day: "Fri", hours: 7.1, heightPct: 80 },
    { day: "Sat", hours: 4.5, heightPct: 50 },
    { day: "Sun", hours: 5.9, heightPct: 66 },
];

const DUMMY_FOCUS_ITEMS = [
    {
        id: "focus-1",
        type: "goal",
        title: "Ship OAuth token rotation & audit logs",
        priority: "High",
        completed: true,
    },
    {
        id: "focus-2",
        type: "issue",
        title: "Verify webhook HMAC middleware PR #142",
        priority: "Medium",
        completed: true,
    },
    {
        id: "focus-3",
        type: "issue",
        title: "Index project dependency graph schema",
        priority: "High",
        completed: false,
    },
    {
        id: "focus-4",
        type: "goal",
        title: "Review Shastra AI streaming retry limits",
        priority: "Medium",
        completed: false,
    },
];

const DUMMY_ACTIVITY_FEED = [
    {
        id: "act-1",
        icon: "alert",
        text: "2 PR verification checks passed in codesarthi-api.",
        time: "Just now",
    },
    {
        id: "act-2",
        icon: "info",
        text: "3 issues are waiting in active sprint milestones.",
        time: "Recommendation",
    },
    {
        id: "act-3",
        icon: "goal",
        text: 'Goal scheduled: "Ship v2.4 telemetry" (High)',
        time: "Due Jan 12",
    },
    {
        id: "act-4",
        icon: "issue",
        text: "Architecture snapshot updated for web-client.",
        time: "14m ago",
    },
];

const DUMMY_CALENDAR_DAYS = [
    { num: 28, muted: true },
    { num: 29, muted: true },
    { num: 30, muted: true },
    { num: 31, muted: true },
    { num: 1, tag: "Release v2.4" },
    { num: 2 },
    { num: 3 },
    { num: 4 },
    { num: 5, active: true, tag: "API Audit" },
    { num: 6, tag: "Schema Sync" },
    { num: 7 },
    { num: 8, tag: "Sprint Demo" },
    { num: 9 },
    { num: 10 },
];

const COVERAGE_LEGEND = [
    { name: "Completed", value: 18, color: "#FFFFFF" },
    { name: "Active", value: 9, color: "#71717A" },
    { name: "On Hold", value: 4, color: "#3F3F46" },
];

const ACTIVITY_ICONS = {
    alert: AlertCircle,
    info: Info,
    calendar: Calendar,
    issue: Layers,
    goal: Target,
};

/**
 * Static, non-interactive replica of CodeSarthi's MainDashboard for hero presentation.
 * Uses strictly dummy data with zero network requests, Redux hooks, or focusable controls.
 */
const HeroDashboardPreview = () => {
    const completedCount = DUMMY_FOCUS_ITEMS.filter((item) => item.completed).length;

    return (
        <div
            aria-hidden="true"
            className="w-full h-full bg-[#09090b] text-white font-sans select-none pointer-events-none flex flex-col overflow-hidden"
        >
            {/* Top App Chrome (matches CodeSarthi's real dashboard shell) */}
            <div className="shrink-0 flex items-center justify-between gap-3 px-3.5 sm:px-5 py-2.5 sm:py-3 border-b border-white/[0.06] bg-[#0b0b0e]">
                <div className="inline-flex items-center gap-2 rounded-lg bg-white text-black px-2.5 py-1 text-[11px] sm:text-xs font-semibold shadow-sm">
                    <PanelLeft className="w-3.5 h-3.5 shrink-0" strokeWidth={2.2} />
                    <ChevronRight className="w-3 h-3 text-black/50 -mx-0.5 shrink-0" />
                    <span>Dashboard</span>
                </div>

                <div className="flex items-center gap-2.5">
                    <div className="hidden min-[460px]:flex items-center gap-2 w-[140px] sm:w-[196px] rounded-full border border-white/[0.10] bg-white/[0.04] px-3 py-1 text-[11px] text-zinc-500">
                        <Search className="w-3 h-3 shrink-0 text-zinc-500" />
                        <span className="truncate">Search</span>
                    </div>
                    <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-full border border-white/[0.22] bg-zinc-900 overflow-hidden shrink-0">
                        <img
                            src="https://res.cloudinary.com/dggoaxqxl/image/upload/q_auto/f_auto/v1778848890/robo6_qerfgw.jpg"
                            alt=""
                            draggable={false}
                            decoding="async"
                            className="w-full h-full object-cover"
                        />
                    </div>
                </div>
            </div>

            {/* Dashboard Grid Body (extracted from MainDashboard.jsx structure) */}
            <div className="flex-1 min-h-0 p-3 sm:p-4 lg:p-5 flex flex-col gap-3.5 sm:gap-4 overflow-hidden">
                {/* Top 3-Column Bento Row */}
                <div className="shrink-0 grid grid-cols-1 md:grid-cols-3 gap-3 sm:gap-4">
                    {/* Card 1: Team Growth Analytics */}
                    <div className="bg-[#0e0e11] border border-white/[0.08] rounded-2xl p-3.5 sm:p-4 h-[212px] sm:h-[228px] flex flex-col justify-between overflow-hidden">
                        <div className="flex items-center justify-between gap-2 border-b border-white/[0.07] pb-2.5 mb-2.5 shrink-0">
                            <div className="min-w-0">
                                <div className="text-[12px] sm:text-[13px] font-semibold text-white truncate">
                                    Team Growth Analytics
                                </div>
                                <div className="text-[10px] text-zinc-500 font-medium truncate">
                                    Leadership &amp; engagement
                                </div>
                            </div>
                            <span className="shrink-0 rounded-md border border-white/[0.10] bg-[#09090b] px-2 py-0.5 text-[10px] font-medium text-zinc-300">
                                Core API
                            </span>
                        </div>

                        <div className="grid grid-cols-3 gap-1.5 sm:gap-2 shrink-0">
                            {DUMMY_TEAM_STATS.map((stat) => (
                                <div
                                    key={stat.label}
                                    className="bg-[#141418] border border-white/[0.07] rounded-xl py-2 px-1 text-center"
                                >
                                    <span className="text-base sm:text-lg font-bold text-white leading-none tracking-tight block">
                                        {stat.value}
                                    </span>
                                    <span className="text-[8.5px] sm:text-[9px] font-semibold text-zinc-400 uppercase tracking-wider mt-1 block">
                                        {stat.label}
                                    </span>
                                </div>
                            ))}
                        </div>

                        {/* Static 7-day monochrome bar chart */}
                        <div className="flex-1 min-h-0 flex items-end justify-between gap-1.5 pt-3 px-1">
                            {DUMMY_ACTIVITY_BARS.map((bar) => (
                                <div
                                    key={bar.day}
                                    className="flex-1 h-full flex flex-col items-center justify-end gap-1"
                                >
                                    <div className="w-full flex-1 flex items-end justify-center">
                                        <div
                                            className={`w-full max-w-[18px] rounded-t-[4px] ${
                                                bar.day === "Thu"
                                                    ? "bg-white"
                                                    : "bg-zinc-500/75"
                                            }`}
                                            style={{ height: `${bar.heightPct}%` }}
                                        />
                                    </div>
                                    <span className="text-[8.5px] font-medium text-zinc-500 leading-none">
                                        {bar.day}
                                    </span>
                                </div>
                            ))}
                        </div>
                    </div>

                    {/* Card 2: Today's Focus */}
                    <div className="bg-[#0e0e11] border border-white/[0.08] rounded-2xl p-3.5 sm:p-4 h-[212px] sm:h-[228px] flex flex-col justify-between overflow-hidden">
                        <div className="flex items-center justify-between gap-2 border-b border-white/[0.07] pb-2.5 mb-2.5 shrink-0">
                            <div className="text-[12px] sm:text-[13px] font-semibold text-white">
                                Today&apos;s Focus
                            </div>
                            <span className="text-[10px] sm:text-[11px] text-zinc-400 font-semibold shrink-0">
                                {completedCount} of {DUMMY_FOCUS_ITEMS.length} done today
                            </span>
                        </div>

                        <div className="flex-1 min-h-0 space-y-1.5 overflow-hidden">
                            {DUMMY_FOCUS_ITEMS.map((item) => {
                                const TypeIcon = item.type === "goal" ? Target : Layers;
                                return (
                                    <div
                                        key={item.id}
                                        className={`flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-xl border ${
                                            item.completed
                                                ? "bg-white/[0.015] border-white/[0.06] text-zinc-500"
                                                : "bg-[#141418] border-white/[0.08] text-zinc-100"
                                        }`}
                                    >
                                        <div className="flex items-center gap-2 min-w-0 flex-1">
                                            <span
                                                className={`w-3.5 h-3.5 rounded shrink-0 border flex items-center justify-center ${
                                                    item.completed
                                                        ? "bg-white text-black border-white"
                                                        : "border-zinc-500"
                                                }`}
                                            >
                                                {item.completed && (
                                                    <Check className="w-2.5 h-2.5 stroke-[3]" />
                                                )}
                                            </span>
                                            <span
                                                className={`text-[11px] font-medium truncate ${
                                                    item.completed
                                                        ? "line-through text-zinc-500"
                                                        : "text-zinc-200"
                                                }`}
                                            >
                                                {item.title}
                                            </span>
                                        </div>
                                        <div className="flex items-center gap-1.5 shrink-0">
                                            <span className="inline-flex items-center gap-1 text-[9px] text-zinc-400 font-semibold bg-white/[0.04] px-1.5 py-0.5 rounded">
                                                <span
                                                    className={`w-1.5 h-1.5 rounded-full ${
                                                        item.priority === "High"
                                                            ? "bg-zinc-200"
                                                            : "bg-zinc-500"
                                                    }`}
                                                />
                                                {item.priority}
                                            </span>
                                            <TypeIcon className="w-3 h-3 text-zinc-500" />
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </div>

                    {/* Card 3: Activity & Recommendations */}
                    <div className="bg-[#0e0e11] border border-white/[0.08] rounded-2xl p-3.5 sm:p-4 h-[212px] sm:h-[228px] flex flex-col justify-between overflow-hidden">
                        <div className="border-b border-white/[0.07] pb-2.5 mb-2.5 shrink-0">
                            <div className="text-[12px] sm:text-[13px] font-semibold text-white">
                                Activity &amp; Recommendations
                            </div>
                            <div className="text-[10px] text-zinc-500 font-medium">
                                System signals &amp; updates
                            </div>
                        </div>

                        <div className="flex-1 min-h-0 space-y-2 overflow-hidden">
                            {DUMMY_ACTIVITY_FEED.map((entry) => {
                                const IconComp = ACTIVITY_ICONS[entry.icon] || Info;
                                return (
                                    <div
                                        key={entry.id}
                                        className="flex items-start gap-2.5 bg-[#141418] border border-white/[0.07] rounded-xl px-2.5 py-2"
                                    >
                                        <div className="p-1 rounded-md bg-white/[0.05] text-zinc-300 shrink-0 mt-0.5">
                                            <IconComp className="w-3 h-3" />
                                        </div>
                                        <div className="min-w-0 flex-1">
                                            <p className="text-[10.5px] font-medium text-zinc-200 leading-snug truncate">
                                                {entry.text}
                                            </p>
                                            <span className="text-[9.5px] text-zinc-500 font-semibold mt-0.5 block">
                                                {entry.time}
                                            </span>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                </div>

                {/* Bottom 2-Column Bento Row (smoothly fades into hero headline) */}
                <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-12 gap-3 sm:gap-4 overflow-hidden">
                    {/* Scheduler & Goal Tracker */}
                    <div className="md:col-span-7 bg-[#0e0e11] border border-white/[0.08] rounded-2xl p-3.5 sm:p-4 flex flex-col gap-3 overflow-hidden">
                        <div className="flex items-start justify-between gap-3 border-b border-white/[0.07] pb-2.5 shrink-0">
                            <div>
                                <div className="text-[12px] sm:text-[13px] font-semibold text-white">
                                    Scheduler &amp; Goal Tracker
                                </div>
                                <div className="text-[10px] text-zinc-500">
                                    Inspect daily focus schedules or plan sprint milestones
                                </div>
                            </div>
                        </div>

                        <div className="flex items-center justify-between gap-2 shrink-0">
                            <div className="flex items-center gap-2">
                                <span className="text-xs font-semibold text-white">
                                    January 2027
                                </span>
                                <span className="rounded-md border border-white/[0.10] bg-white/[0.04] px-2 py-0.5 text-[10px] font-medium text-zinc-300">
                                    Today
                                </span>
                                <span className="inline-flex items-center gap-1 text-zinc-500 ml-1">
                                    <ChevronLeft className="w-3.5 h-3.5" />
                                    <ChevronRight className="w-3.5 h-3.5" />
                                </span>
                            </div>
                            <span className="inline-flex items-center gap-1 rounded-lg bg-white text-black px-2.5 py-1 text-[10px] font-semibold">
                                <Plus className="w-3 h-3" strokeWidth={2.5} />
                                Add Task
                            </span>
                        </div>

                        <div className="grid grid-cols-7 gap-1.5 text-[9px] font-semibold uppercase tracking-wider text-zinc-500 shrink-0">
                            {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
                                <div key={d} className="text-center">
                                    {d}
                                </div>
                            ))}
                        </div>

                        <div className="grid grid-cols-7 gap-1.5 flex-1 min-h-0">
                            {DUMMY_CALENDAR_DAYS.map((day, idx) => (
                                <div
                                    key={`${day.num}-${idx}`}
                                    className={`rounded-lg border p-1.5 flex flex-col gap-1 ${
                                        day.active
                                            ? "border-white/30 bg-white/[0.07]"
                                            : "border-white/[0.06] bg-[#141418]/70"
                                    }`}
                                >
                                    <span
                                        className={`text-[10px] font-semibold ${
                                            day.muted ? "text-zinc-600" : "text-zinc-300"
                                        }`}
                                    >
                                        {day.num}
                                    </span>
                                    {day.tag && (
                                        <span className="truncate rounded bg-white/[0.08] px-1 py-0.5 text-[8.5px] font-medium text-zinc-200">
                                            {day.tag}
                                        </span>
                                    )}
                                </div>
                            ))}
                        </div>
                    </div>

                    {/* Performance & Coverage */}
                    <div className="md:col-span-5 bg-[#0e0e11] border border-white/[0.08] rounded-2xl p-3.5 sm:p-4 flex flex-col gap-3 overflow-hidden">
                        <div className="border-b border-white/[0.07] pb-2.5 shrink-0">
                            <div className="text-[12px] sm:text-[13px] font-semibold text-white">
                                Performance &amp; Coverage
                            </div>
                            <div className="text-[10px] text-zinc-500">
                                Monochrome cross-team analytics
                            </div>
                        </div>

                        <div className="bg-[#141418] border border-white/[0.07] rounded-xl p-3 flex flex-col gap-2.5 shrink-0">
                            <div className="text-[11px] font-semibold text-zinc-200">
                                Project Coverage Comparison
                            </div>

                            <div className="flex items-center justify-center py-1">
                                {/* Static crisp monochrome donut chart (18 completed / 9 active / 4 on hold) */}
                                <svg
                                    viewBox="0 0 120 120"
                                    className="w-24 h-24 sm:w-28 sm:h-28"
                                    fill="none"
                                >
                                    <circle
                                        cx="60"
                                        cy="60"
                                        r="42"
                                        stroke="#27272A"
                                        strokeWidth="12"
                                    />
                                    <circle
                                        cx="60"
                                        cy="60"
                                        r="42"
                                        stroke="#FFFFFF"
                                        strokeWidth="12"
                                        strokeDasharray="150 264"
                                        strokeDashoffset="0"
                                        transform="rotate(-90 60 60)"
                                    />
                                    <circle
                                        cx="60"
                                        cy="60"
                                        r="42"
                                        stroke="#71717A"
                                        strokeWidth="12"
                                        strokeDasharray="72 264"
                                        strokeDashoffset="-156"
                                        transform="rotate(-90 60 60)"
                                    />
                                    <circle
                                        cx="60"
                                        cy="60"
                                        r="42"
                                        stroke="#3F3F46"
                                        strokeWidth="12"
                                        strokeDasharray="30 264"
                                        strokeDashoffset="-234"
                                        transform="rotate(-90 60 60)"
                                    />
                                </svg>
                            </div>

                            <div className="flex flex-wrap items-center justify-center gap-3 pt-1.5 border-t border-white/[0.06] text-[10px]">
                                {COVERAGE_LEGEND.map((item) => (
                                    <div
                                        key={item.name}
                                        className="flex items-center gap-1.5 font-medium text-zinc-400"
                                    >
                                        <span
                                            className="w-2 h-2 rounded-[2px]"
                                            style={{ backgroundColor: item.color }}
                                        />
                                        <span>
                                            {item.name} ({item.value})
                                        </span>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default HeroDashboardPreview;
