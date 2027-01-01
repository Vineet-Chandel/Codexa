import { CheckCircle2, Circle, Compass } from 'lucide-react';

export default function RoadmapSidebar({
    stages = [],
    completedIds,
    progress = { completed: 0, total: 0, percent: 0 },
    onSelectStage,
}) {
    if (!stages || stages.length === 0) return null;

    return (
        <aside className="w-56 xl:w-60 bg-[#0b0c0f] border-r border-white/[0.07] hidden lg:flex flex-col h-full z-10 overflow-y-auto scrollbar-none shrink-0">
            <div className="p-4 border-b border-white/[0.06]">
                <div className="flex items-center justify-between mb-2.5">
                    <span className="text-[10px] font-mono font-bold text-zinc-400 uppercase tracking-[0.14em] flex items-center gap-1.5">
                        <Compass className="w-3.5 h-3.5 text-[#3291FF]" aria-hidden="true" />
                        Progress
                    </span>
                    <span className="text-sm font-bold text-white tabular-nums">{progress.percent}%</span>
                </div>

                <div className="w-full h-1.5 bg-white/[0.06] rounded-full overflow-hidden mb-2">
                    <div
                        className="h-full bg-[#0070F3] rounded-full transition-[width] duration-300 ease-out"
                        style={{ width: `${progress.percent}%` }}
                    />
                </div>

                <p className="text-[11px] text-zinc-500">
                    <span className="font-semibold text-zinc-200">{progress.completed}</span> of {progress.total} completed
                </p>
            </div>

            <div className="p-4 flex-1">
                <h4 className="text-[10px] font-mono font-bold text-zinc-500 uppercase tracking-[0.14em] mb-3">
                    Phases
                </h4>

                <div className="flex flex-col gap-1">
                    {stages.map((stage, stageIdx) => {
                        const topics = stage.topics || [];
                        const doneCount = topics.filter((_, tIdx) => completedIds?.has(`stage-${stageIdx}-topic-${tIdx}`)).length;
                        const allDone = topics.length > 0 && doneCount === topics.length;
                        const someDone = doneCount > 0 && doneCount < topics.length;

                        return (
                            <button
                                key={stageIdx}
                                type="button"
                                onClick={() => onSelectStage?.(`stage-${stageIdx}`)}
                                className="group flex items-start gap-2.5 text-left p-2 rounded-xl hover:bg-white/[0.05] transition-colors cursor-pointer"
                            >
                                <span className="mt-0.5 shrink-0">
                                    {allDone ? (
                                        <CheckCircle2 className="w-3.5 h-3.5 text-[#0070F3]" aria-hidden="true" />
                                    ) : someDone ? (
                                        <span className="block w-3.5 h-3.5 rounded-full border-2 border-[#3291FF] bg-[#0070F3]/20" />
                                    ) : (
                                        <Circle className="w-3.5 h-3.5 text-zinc-600 group-hover:text-zinc-400" aria-hidden="true" />
                                    )}
                                </span>
                                <span className="min-w-0 flex-1">
                                    <span className="block text-[12px] font-semibold text-zinc-200 group-hover:text-white leading-snug truncate">
                                        {stage.title}
                                    </span>
                                    <span className="block text-[10px] font-mono text-zinc-500 mt-0.5">
                                        {doneCount}/{topics.length} topics
                                    </span>
                                </span>
                            </button>
                        );
                    })}
                </div>
            </div>

            <div className="px-4 py-3 border-t border-white/[0.06] text-[10.5px] text-zinc-500">
                Click any node to inspect details or mark progress.
            </div>
        </aside>
    );
}
