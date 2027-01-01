import React from "react";
import ProjectTeamAnalyticsPreview from "./ProjectTeamAnalyticsPreview";

const BulletItem = ({ text, dark = false }) => (
    <div className="flex items-start gap-2.5">
        <span
            aria-hidden="true"
            className={`mt-2 h-1.5 w-1.5 shrink-0 rounded-full ${
                dark ? "bg-zinc-500" : "bg-zinc-400"
            }`}
        />
        <span
            className={`text-sm leading-relaxed font-display ${
                dark ? "text-zinc-300" : "text-zinc-700"
            }`}
        >
            {text}
        </span>
    </div>
);

const ContentFirst = () => {
    return (
        <section
            id="scaling"
            className="w-full bg-transparent text-white flex flex-col items-center justify-center px-2 sm:px-4 pt-12 pb-8 lg:pt-16 lg:pb-12"
        >
            <div className="w-[95%] max-w-[1500px] mx-auto flex flex-col items-start mb-5 lg:mb-7">
                <h2 className="font-display font-bold text-3xl sm:text-4xl lg:text-5xl leading-[1.06] tracking-[-0.035em] text-white text-left">
                    Scaling Successful{" "}
                    <span className="font-editorial italic font-normal tracking-[-0.01em] text-zinc-300">
                        Teams.
                    </span>
                </h2>
            </div>

            <div className="w-[95%] max-w-[1500px] flex flex-col items-center gap-4">
                {/* Top Cards */}
                <div className="w-full flex flex-col lg:flex-row gap-4">
                    {/* Left Card */}
                    <div className="relative overflow-hidden w-full lg:w-1/2 rounded-3xl bg-zinc-950 border border-white/10 p-4 sm:p-5 flex flex-col sm:flex-row lg:flex-col gap-5 shadow-[0_10px_32px_-16px_rgba(0,0,0,0.5)]">
                        {/* Subtle ambient sheen */}
                        <div className="pointer-events-none absolute inset-0 z-0 bg-[radial-gradient(circle_at_top_right,rgba(255,255,255,0.12),transparent_42%),radial-gradient(circle_at_bottom_left,rgba(255,255,255,0.06),transparent_42%)]" />

                        {/* Stats */}
                        <div className="relative z-10 overflow-hidden w-full sm:w-1/2 lg:w-full min-h-[280px] sm:min-h-[320px] rounded-2xl bg-white/[0.06] flex items-center justify-center p-6">
                            <div className="text-center">
                                <p className="text-6xl sm:text-7xl lg:text-8xl xl:text-9xl font-bold font-display tracking-[-0.05em] tabular-nums text-white leading-none">
                                    100+
                                </p>
                                <p className="mt-3 text-sm sm:text-base font-medium text-zinc-400 font-display">
                                    Teams Served
                                </p>
                            </div>
                        </div>

                        {/* Content */}
                        <div className="relative z-10 w-full sm:w-1/2 lg:w-full flex-1 flex flex-col justify-center px-1 pb-1">
                            <h3 className="text-xl sm:text-2xl font-bold tracking-[-0.025em] text-white font-display mb-4">
                                Keep Developers Engaged
                            </h3>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-3">
                                <BulletItem dark text="One unified workspace for code, tasks, and notes." />
                                <BulletItem dark text="Real-time WebSocket chat powered by DevConnect." />
                                <BulletItem dark text="Turn Dev Diary notes straight into tracked issues." />
                                <BulletItem dark text="Curated tech docs and flashcards built into flow." />
                            </div>
                        </div>
                    </div>

                    {/* Right Card */}
                    <div className="relative overflow-hidden w-full lg:w-1/2 rounded-3xl bg-zinc-950 border border-white/10 p-4 sm:p-5 flex flex-col sm:flex-row lg:flex-col gap-5 shadow-[0_10px_32px_-16px_rgba(0,0,0,0.5)]">
                        {/* Subtle ambient sheen */}
                        <div className="pointer-events-none absolute inset-0 z-0 bg-[radial-gradient(circle_at_top_right,rgba(255,255,255,0.12),transparent_42%),radial-gradient(circle_at_bottom_left,rgba(255,255,255,0.06),transparent_42%)]" />

                        {/* Illustration */}
                        <div className="relative z-10 w-full sm:w-1/2 lg:w-full min-h-[280px] sm:min-h-[320px] rounded-2xl bg-white/[0.06] flex items-center justify-center p-6">
                            <svg
                                className="w-32 h-32 sm:w-40 sm:h-40 lg:w-48 lg:h-48 text-white"
                                xmlns="http://www.w3.org/2000/svg"
                                viewBox="0 0 512 512"
                                aria-hidden="true"
                            >
                                <path
                                    fill="currentColor"
                                    fillRule="evenodd"
                                    d="M280.4 68.995c26.79-29.767 76.077-15.992 83.552 23.35l14.88 78.321h-245.67l14.881-78.32c7.475-39.343 56.762-53.118 83.552-23.351c13.041 14.49 35.764 14.49 48.805 0M129.109 191.999l-8.106 42.667h-35.67v42.666h341.334v-42.666h-35.675l-8.106-42.667zm41.558 234.667L128 405.332l-42.667-21.333v85.333h341.334v-85.333L384 405.332l-42.667 21.334L256 469.332zm213.333-128H128v21.333h.062c1.392 29.69 25.904 53.333 55.938 53.333h8c22.679 0 34.959-14.259 39.955-32.235c3.155-11.352 12.263-21.098 24.045-21.098s20.89 9.746 24.045 21.098c4.996 17.976 17.276 32.235 39.955 32.235h8c30.034 0 54.546-23.643 55.938-53.333H384z"
                                    clipRule="evenodd"
                                />
                            </svg>
                        </div>

                        {/* Content */}
                        <div className="relative z-10 w-full sm:w-1/2 lg:w-full flex-1 flex flex-col justify-center px-1 pb-1">
                            <h3 className="text-xl sm:text-2xl font-bold tracking-[-0.025em] text-white font-display mb-4">
                                Eliminate PM Dependency
                            </h3>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-3">
                                <BulletItem dark text="Self-claiming workflows for autonomous teams." />
                                <BulletItem dark text="AI-verified milestones — proof over status updates." />
                                <BulletItem dark text="Live GitHub sync across commits, PRs, and issues." />
                                <BulletItem dark text="Spot bottlenecks early with real-time heatmaps." />
                            </div>
                        </div>
                    </div>
                </div>

                {/* Bottom Card */}
                <div className="relative overflow-hidden w-full rounded-3xl bg-zinc-950 border border-white/10 p-4 sm:p-5 flex flex-col sm:flex-row gap-5 shadow-[0_10px_32px_-16px_rgba(0,0,0,0.5)]">
                    {/* Subtle ambient sheen */}
                    <div className="pointer-events-none absolute inset-0 z-0 bg-[radial-gradient(circle_at_top_right,rgba(255,255,255,0.08),transparent_42%),radial-gradient(circle_at_bottom_left,rgba(255,255,255,0.06),transparent_42%)]" />

                    {/* Live Project & Team Analytics Showcase */}
                    <div className="relative z-10 w-full sm:w-[58%] lg:w-[62%] flex">
                        <ProjectTeamAnalyticsPreview />
                    </div>

                    {/* Content */}
                    <div className="relative z-10 w-full sm:w-[42%] lg:w-[38%] flex flex-col justify-center rounded-2xl bg-white/[0.04] px-6 sm:px-8 py-6 sm:py-8">
                        <h3 className="text-2xl md:text-3xl font-bold tracking-[-0.025em] text-white font-display">
                            Time is Precious
                        </h3>

                        <div className="mt-6 grid grid-cols-1 lg:grid-cols-2 gap-x-8 gap-y-3">
                            <BulletItem dark text="Live commit, PR & sprint velocity at a glance." />
                            <BulletItem dark text="Skip status meetings with automated activity feeds." />
                            <BulletItem dark text="Track code churn, merge time, and review coverage." />
                            <BulletItem dark text="Surface idle gaps before delivery deadlines slip." />
                            <BulletItem dark text="Turn every merged PR into verifiable output." />
                            <BulletItem dark text="Keep repos, schemas, and issues always in sync." />
                            <BulletItem dark text="Actionable engineering telemetry, zero clutter." />
                            <BulletItem dark text="Built for high-velocity shipping teams." />
                        </div>
                    </div>
                </div>
            </div>
        </section>
    );
};

export default ContentFirst;