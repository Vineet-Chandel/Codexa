import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
    AudioLines,
    BarChart3,
    Bell,
    Blocks,
    BookOpen,
    Bot,
    BrainCircuit,
    CalendarDays,
    CheckCircle2,
    Clock,
    Cloud,
    Code2,
    Cpu,
    Database,
    FileCode2,
    FileDiff,
    FolderKanban,
    GitBranch,
    GitCommitHorizontal,
    Github,
    GitPullRequest,
    Globe,
    Kanban,
    KeyRound,
    Layers,
    Lock,
    MessageSquare,
    Network,
    NotebookPen,
    ScanSearch,
    Search,
    Send,
    Server,
    ShieldCheck,
    Sparkles,
    Target,
    Terminal,
    Users,
    Video,
    Webhook,
    Workflow,
    Zap,
} from "lucide-react";
import { CodexaWordmark } from "@/components/CodexaBrand";

// 42 icons mapped directly to real CodeSarthi modules and stack
const CODEXA_NODES = [
    // Collaboration & DevConnect
    { key: "chat", Icon: MessageSquare, label: "Discussions & Chat" },
    { key: "teams", Icon: Users, label: "Teams & Connections" },
    { key: "meetings", Icon: Video, label: "Meetings" },
    { key: "alerts", Icon: Bell, label: "Notifications" },
    { key: "messages", Icon: Send, label: "Messaging & Outbox" },
    { key: "explore", Icon: Globe, label: "Public Projects & Explore" },

    // Code, GitHub, PRs & Verification
    { key: "code", Icon: Code2, label: "Code" },
    { key: "pr", Icon: GitPullRequest, label: "Pull Requests" },
    { key: "commit", Icon: GitCommitHorizontal, label: "Commit Stream" },
    { key: "branch", Icon: GitBranch, label: "Branches & Sync" },
    { key: "github", Icon: Github, label: "GitHub Integration" },
    { key: "diff", Icon: FileDiff, label: "Commit Diffs" },
    { key: "verify", Icon: ShieldCheck, label: "AI Verification Contracts" },
    { key: "done", Icon: CheckCircle2, label: "Evidence Verified" },
    { key: "webhook", Icon: Webhook, label: "GitHub Webhooks" },

    // Architecture, Repo Analyzer & Data Models
    { key: "arch", Icon: Network, label: "Architecture Graph" },
    { key: "analyzer", Icon: ScanSearch, label: "Repo Analyzer" },
    { key: "database", Icon: Database, label: "Data Models & MongoDB" },
    { key: "workflow", Icon: Workflow, label: "Pipelines & Mermaid" },
    { key: "server", Icon: Server, label: "Express API & Workers" },
    { key: "blocks", Icon: Blocks, label: "Modular Architecture" },

    // Shastra AI & Intelligence
    { key: "shastra", Icon: Sparkles, label: "Shastra AI" },
    { key: "ai-router", Icon: BrainCircuit, label: "Multi-Model AI Router" },
    { key: "agents", Icon: Bot, label: "Verification Agents" },
    { key: "tts", Icon: AudioLines, label: "Voice & TTS" },
    { key: "cpu", Icon: Cpu, label: "Compute Engine" },
    { key: "terminal", Icon: Terminal, label: "Developer CLI" },

    // Project Manager, Scheduler & Dev Diary
    { key: "kanban", Icon: Kanban, label: "Project Boards" },
    { key: "scheduler", Icon: CalendarDays, label: "Smart Scheduler" },
    { key: "goals", Icon: Target, label: "Daily Goals" },
    { key: "clock", Icon: Clock, label: "Capacity & Focus" },
    { key: "analytics", Icon: BarChart3, label: "Team Analytics" },
    { key: "notes", Icon: NotebookPen, label: "Block-Editor Notes" },
    { key: "folders", Icon: FolderKanban, label: "Personal Projects" },

    // Toolkit, Security & Vault
    { key: "docs", Icon: BookOpen, label: "Tech Docs" },
    { key: "flashcards", Icon: Layers, label: "Flashcards" },
    { key: "blogs", Icon: FileCode2, label: "Engineering Blogs" },
    { key: "vault", Icon: KeyRound, label: "Environments Vault" },
    { key: "kms", Icon: Lock, label: "AES-256 & KMS" },
    { key: "redis", Icon: Zap, label: "Redis & BullMQ" },
    { key: "search", Icon: Search, label: "Command Search" },
    { key: "cloud", Icon: Cloud, label: "Media & Storage" },
];

const SELECTION_CORNERS = [
    "top-0 left-0 -translate-x-1/2 -translate-y-1/2",
    "top-0 right-0 translate-x-1/2 -translate-y-1/2",
    "bottom-0 left-0 -translate-x-1/2 translate-y-1/2",
    "bottom-0 right-0 translate-x-1/2 translate-y-1/2",
];

const STAGE_WIDTH = 720;
const STAGE_HEIGHT = 900;

/**
 * Builds 14 parallel, mathematically non-crossing sweeping Bezier strips
 * (translated along the shared curve normal so adjacent lanes keep >=42px
 * separation across the entire frame), carrying 3 upright rounded-square
 * icon boxes each (14 × 3 = 42 real CodeSarthi icons) plus 4 framing tracks.
 */
function buildStripsAndBadges() {
    const laneCount = 14;
    const framingIndexes = [-2, -1, 14, 15];
    const step = 45;
    const nxRaw = 0.28;
    const nyRaw = -0.96;
    const nLen = Math.hypot(nxRaw, nyRaw);
    const nx = nxRaw / nLen;
    const ny = nyRaw / nLen;

    const base = {
        x1: -110,
        y1: 255,
        cx1: 170,
        cy1: 230,
        cx2: 420,
        cy2: 530,
        x2: 840,
        y2: 525,
    };

    const makePath = (idx) => {
        const k = idx - (laneCount - 1) / 2;
        const ox = k * step * nx;
        const oy = k * step * ny;
        const r = (n) => Number(n.toFixed(1));
        return `M ${r(base.x1 + ox)} ${r(base.y1 + oy)} C ${r(base.cx1 + ox)} ${r(base.cy1 + oy)}, ${r(base.cx2 + ox)} ${r(base.cy2 + oy)}, ${r(base.x2 + ox)} ${r(base.y2 + oy)}`;
    };

    const framingStrips = framingIndexes.map((idx, pos) => ({
        id: `frame-${pos}`,
        d: makePath(idx),
        baseOpacity: 0.045,
        strokeWidth: 0.75,
    }));

    const strips = [];
    const badges = [];

    for (let i = 0; i < laneCount; i += 1) {
        const t = i / (laneCount - 1);
        const depth = Math.sin(t * Math.PI);
        const d = makePath(i);
        const duration = 22 + ((i * 5) % 8) * 2.1;
        const dash = 18 + ((i * 3) % 6) * 2.8;
        const gap = Number((100 - dash).toFixed(1));
        const baseOpacity = Number((0.065 + depth * 0.085).toFixed(3));
        const trailOpacity = Number((0.2 + depth * 0.28).toFixed(3));

        strips.push({
            id: `strip-${i}`,
            d,
            baseOpacity,
            trailOpacity,
            strokeWidth: i % 4 === 0 ? 1.05 : 0.85,
            duration: Number(duration.toFixed(1)),
            delay: Number((-((i * 2.9) % duration)).toFixed(1)),
            dashArray: `${dash} ${gap}`,
        });

        // 3 evenly phase-shifted icon boxes per lane (42 total) with calm center-weighted depth
        const laneDuration = 30 + ((i * 7) % 7) * 2.2;
        const lanePhaseOffset = ((i * 0.19) % 1) * laneDuration;
        const badgePeakOpacity = Number((0.72 + depth * 0.24).toFixed(2));
        const borderAlpha = Number((0.11 + depth * 0.09).toFixed(3));
        const iconBrightness = depth > 0.45 ? "text-zinc-100" : "text-zinc-300";

        for (let slot = 0; slot < 3; slot += 1) {
            const node = CODEXA_NODES[i * 3 + slot];
            if (!node) continue;
            const delay = -((lanePhaseOffset + (slot * laneDuration) / 3) % laneDuration);
            const restPct = Number((14 + ((slot * 29 + i * 11) % 68)).toFixed(1));
            badges.push({
                ...node,
                d,
                laneIndex: i,
                duration: Number(laneDuration.toFixed(2)),
                delay: Number(delay.toFixed(2)),
                restPct,
                badgePeakOpacity,
                borderAlpha,
                iconBrightness,
            });
        }
    }

    return { framingStrips, strips, badges };
}

const CrediRight = () => {
    const containerRef = useRef(null);
    const [stageScale, setStageScale] = useState(1);
    const { framingStrips, strips, badges } = useMemo(() => buildStripsAndBadges(), []);

    useEffect(() => {
        const el = containerRef.current;
        if (!el) return;

        const updateScale = () => {
            const rect = el.getBoundingClientRect();
            if (!rect.width || !rect.height) return;
            // Cover scale keeps SVG rails & HTML icon boxes locked to exact pixel coords
            const nextScale = Math.max(rect.width / STAGE_WIDTH, rect.height / STAGE_HEIGHT);
            setStageScale(nextScale);
        };

        updateScale();
        const observer = new ResizeObserver(updateScale);
        observer.observe(el);
        return () => observer.disconnect();
    }, []);

    return (
        <aside
            ref={containerRef}
            className="relative w-full h-full min-h-[260px] lg:min-h-screen bg-[#020203] text-white overflow-hidden flex flex-col justify-between p-7 sm:p-10 lg:p-12 select-none"
        >
            {/* Subtle radial depth wash */}
            <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_70%_55%_at_30%_25%,rgba(255,255,255,0.014),transparent_72%)]"
            />

            {/* Strictly isolated stage containing SVG tracks + HTML rounded-square icon boxes */}
            <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 overflow-hidden"
                style={{ contain: "strict", transform: "translateZ(0)" }}
            >
                <div
                    style={{
                        width: `${STAGE_WIDTH}px`,
                        height: `${STAGE_HEIGHT}px`,
                        position: "absolute",
                        left: "50%",
                        top: "50%",
                        transform: `translate(-50%, -50%) scale(${stageScale})`,
                        transformOrigin: "center center",
                    }}
                >
                    <svg
                        viewBox={`0 0 ${STAGE_WIDTH} ${STAGE_HEIGHT}`}
                        width={STAGE_WIDTH}
                        height={STAGE_HEIGHT}
                        fill="none"
                        className="absolute inset-0 block"
                    >
                        {framingStrips.map((strip) => (
                            <path
                                key={strip.id}
                                d={strip.d}
                                stroke="#ffffff"
                                strokeOpacity={strip.baseOpacity}
                                strokeWidth={strip.strokeWidth}
                                strokeLinecap="round"
                            />
                        ))}

                        {strips.map((strip) => (
                            <path
                                key={`base-${strip.id}`}
                                d={strip.d}
                                stroke="#ffffff"
                                strokeOpacity={strip.baseOpacity}
                                strokeWidth={strip.strokeWidth}
                                strokeLinecap="round"
                            />
                        ))}

                        {strips.map((strip) => (
                            <path
                                key={`trail-${strip.id}`}
                                d={strip.d}
                                pathLength="100"
                                stroke="#ffffff"
                                strokeOpacity={strip.trailOpacity}
                                strokeWidth={strip.strokeWidth}
                                strokeLinecap="round"
                                strokeDasharray={strip.dashArray}
                                className="codexa-strip-trail"
                                style={{
                                    animationDuration: `${strip.duration}s`,
                                    animationDelay: `${strip.delay}s`,
                                }}
                            />
                        ))}
                    </svg>

                    {/* 42 upright blue selection-frame icon boxes with corner anchor squares */}
                    {badges.map(({ key, Icon, d, duration, delay, restPct, badgePeakOpacity, iconBrightness }) => (
                        <div
                            key={key}
                            className={`codexa-strip-badge absolute top-0 left-0 w-[32px] h-[32px] ${iconBrightness} flex items-center justify-center`}
                            style={{
                                offsetPath: `path("${d}")`,
                                offsetRotate: "0deg",
                                offsetAnchor: "50% 50%",
                                "--codesarthi-rest": `${restPct}%`,
                                "--codesarthi-peak": badgePeakOpacity,
                                animationDuration: `${duration}s`,
                                animationDelay: `${delay}s`,
                            }}
                        >
                            {/* Blue rounded fill + border */}
                            <span
                                aria-hidden="true"
                                className="pointer-events-none absolute inset-0 rounded-[7px] border-[1.25px] border-[#3b82f6] bg-[#050b18] shadow-[0_0_12px_-4px_rgba(59,130,246,0.45),inset_0_0_0_1px_rgba(59,130,246,0.12)]"
                            />
                            {/* Four hollow corner anchor squares */}
                            {SELECTION_CORNERS.map((posClass) => (
                                <span
                                    key={posClass}
                                    aria-hidden="true"
                                    className={`pointer-events-none absolute ${posClass} w-[5px] h-[5px] rounded-[0.5px] border-[1.25px] border-[#3b82f6] bg-[#020203]`}
                                />
                            ))}
                            <Icon className="relative z-10 w-[14px] h-[14px]" strokeWidth={1.85} />
                        </div>
                    ))}
                </div>
            </div>

            {/* Protective edge scrims so brand mark, quote, and divider stay calm and razor legible */}
            <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 top-0 h-36 bg-gradient-to-b from-[#020203] via-[#020203]/80 to-transparent"
                style={{ transform: "translateZ(0)" }}
            />
            <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 bottom-0 h-64 bg-gradient-to-t from-[#020203] via-[#020203]/[0.92] to-transparent"
                style={{ transform: "translateZ(0)" }}
            />
            <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 right-0 w-16 bg-gradient-to-l from-[#020203]/80 to-transparent"
                style={{ transform: "translateZ(0)" }}
            />

            {/* Top-left CodeSarthi brand wordmark (promoted independent layer) */}
            <div className="relative z-10" style={{ transform: "translateZ(0)" }}>
                <Link
                    to="/"
                    aria-label="CodeSarthi Home"
                    className="group inline-flex items-center text-white hover:opacity-90 transition-opacity motion-reduce:transition-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-white/70 rounded-md"
                >
                    <CodexaWordmark
                        markClassName="h-[24px] sm:h-[28px]"
                        textClassName="text-[26px] sm:text-[30px]"
                    />
                </Link>
            </div>

            {/* Bottom-left editorial testimonial (promoted independent layer) */}
            <figure className="relative z-10 max-w-[480px]" style={{ transform: "translateZ(0)" }}>
                <blockquote className="text-[19px] sm:text-[22px] font-medium leading-[1.38] tracking-[-0.015em] text-zinc-100">
                    &ldquo;CodeSarthi keeps our repositories, sprint issues, and AI code reviews inside one calm workspace &mdash; so we ship faster with fewer blind spots.&rdquo;
                </blockquote>
                <figcaption className="mt-3.5 text-[15px] font-mono text-zinc-400">
                    ~ Vineet Singh &middot; Builder @CodeSarthi
                </figcaption>
            </figure>

            <style>{`
                .codexa-strip-trail {
                    stroke-dashoffset: 0;
                }
                .codexa-strip-badge {
                    offset-distance: var(--codesarthi-rest, 40%);
                    opacity: var(--codesarthi-peak, 0.9);
                }
                @media (prefers-reduced-motion: no-preference) {
                    .codexa-strip-trail {
                        animation-name: codexaStripTrail;
                        animation-timing-function: linear;
                        animation-iteration-count: infinite;
                    }
                    .codexa-strip-badge {
                        will-change: offset-distance, opacity;
                        animation-name: codexaBadgeRide;
                        animation-timing-function: linear;
                        animation-iteration-count: infinite;
                    }
                }
                @keyframes codexaStripTrail {
                    from { stroke-dashoffset: 0; }
                    to { stroke-dashoffset: -100; }
                }
                @keyframes codexaBadgeRide {
                    0% {
                        offset-distance: 0%;
                        opacity: 0;
                    }
                    10% {
                        opacity: var(--codesarthi-peak, 0.92);
                    }
                    84% {
                        opacity: var(--codesarthi-peak, 0.92);
                    }
                    100% {
                        offset-distance: 100%;
                        opacity: 0;
                    }
                }
            `}</style>
        </aside>
    );
};

export default CrediRight;
