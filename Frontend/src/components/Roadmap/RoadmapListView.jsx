import { useState } from 'react';
import { Check, ChevronDown, Clock } from 'lucide-react';

/**
 * Responsive vertical timeline/list view for Roadmap blocks.
 * Default on mobile (<640px) and 1-click toggle on desktop.
 */
export default function RoadmapListView({
    stages = [],
    completedIds,
    onToggleComplete,
    onSelectItem,
}) {
    const [collapsed, setCollapsed] = useState(() => new Set());

    const toggleStage = (idx) => {
        setCollapsed((prev) => {
            const next = new Set(prev);
            if (next.has(idx)) next.delete(idx);
            else next.add(idx);
            return next;
        });
    };

    return (
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 bg-[#07080a] scrollbar-thin scrollbar-thumb-zinc-800">
            {stages.map((stage, sIdx) => {
                const isCollapsed = collapsed.has(sIdx);
                const topics = stage.topics || [];
                const doneCount = topics.filter((_, tIdx) => completedIds?.has(`stage-${sIdx}-topic-${tIdx}`)).length;

                return (
                    <section key={sIdx} className="rounded-xl bg-[#0d0f14] border border-white/[0.07] overflow-hidden">
                        <button
                            type="button"
                            onClick={() => toggleStage(sIdx)}
                            aria-expanded={!isCollapsed}
                            className="w-full flex items-center justify-between gap-3 px-4 py-3 text-left hover:bg-white/[0.025] transition-colors cursor-pointer"
                        >
                            <div className="flex items-center gap-3 min-w-0">
                                <span className="inline-flex items-center justify-center min-w-[26px] h-6 px-2 rounded-lg bg-[#0070F3]/15 text-[#3291FF] font-mono text-[10px] font-bold">
                                    {sIdx + 1}
                                </span>
                                <div className="min-w-0">
                                    <h4 className="text-[13.5px] font-bold text-white truncate">{stage.title}</h4>
                                    {stage.description && (
                                        <p className="text-[11px] text-zinc-500 truncate">{stage.description}</p>
                                    )}
                                </div>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                                <span className="text-[10.5px] font-mono text-zinc-400 tabular-nums">
                                    {doneCount}/{topics.length}
                                </span>
                                <ChevronDown
                                    className={`w-4 h-4 text-zinc-500 transition-transform duration-200 ${isCollapsed ? '-rotate-90' : ''}`}
                                    aria-hidden="true"
                                />
                            </div>
                        </button>

                        {!isCollapsed && topics.length > 0 && (
                            <ol className="divide-y divide-white/[0.05] border-t border-white/[0.06]">
                                {topics.map((topic, tIdx) => {
                                    const topicId = `stage-${sIdx}-topic-${tIdx}`;
                                    const done = completedIds?.has(topicId);

                                    return (
                                        <li key={topicId} className="px-4 py-3 hover:bg-white/[0.02] transition-colors">
                                            <div className="flex items-start gap-3">
                                                <button
                                                    type="button"
                                                    onClick={() => onToggleComplete?.(topicId)}
                                                    aria-label={done ? `Mark ${topic.title} incomplete` : `Mark ${topic.title} complete`}
                                                    aria-pressed={done}
                                                    className={`mt-0.5 w-4 h-4 rounded-md border flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                                                        done
                                                            ? 'bg-[#0070F3] border-[#0070F3] text-white'
                                                            : 'border-white/25 hover:border-[#3291FF]'
                                                    }`}
                                                >
                                                    {done && <Check className="w-2.5 h-2.5" strokeWidth={3} aria-hidden="true" />}
                                                </button>

                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        onSelectItem?.({
                                                            id: topicId,
                                                            type: 'topic',
                                                            data: {
                                                                id: topicId,
                                                                label: topic.title,
                                                                description: topic.description,
                                                                status: done ? 'completed' : 'not-started',
                                                                isRecommended: topic.isRecommended,
                                                                isAlternative: topic.isAlternative,
                                                                isOptional: topic.isOptional,
                                                                estimatedTime: topic.estimatedTime,
                                                                priority: topic.priority,
                                                                resource: topic.resource,
                                                                successMetric: topic.successMetric,
                                                                stageTitle: stage.title,
                                                            },
                                                        })
                                                    }
                                                    className="flex-1 min-w-0 text-left cursor-pointer"
                                                >
                                                    <div className="flex flex-wrap items-center gap-2">
                                                        <span className={`text-[13px] font-semibold leading-snug ${done ? 'line-through text-zinc-500' : 'text-zinc-100'}`}>
                                                            {topic.title}
                                                        </span>
                                                        {topic.isRecommended && (
                                                            <span className="text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-[#0070F3]/14 text-[#3291FF]">
                                                                Core
                                                            </span>
                                                        )}
                                                        {topic.estimatedTime && (
                                                            <span className="inline-flex items-center gap-1 text-[10px] font-mono text-zinc-500">
                                                                <Clock className="w-2.5 h-2.5" aria-hidden="true" />
                                                                {topic.estimatedTime}
                                                            </span>
                                                        )}
                                                    </div>
                                                    {topic.description && (
                                                        <p className="text-[12px] text-zinc-400 leading-relaxed mt-1 line-clamp-2">
                                                            {topic.description}
                                                        </p>
                                                    )}
                                                </button>
                                            </div>

                                            {topic.subtopics?.length > 0 && (
                                                <ul className="mt-2.5 ml-7 space-y-1.5">
                                                    {topic.subtopics.map((sub, subIdx) => {
                                                        const subId = `${topicId}-sub-${subIdx}`;
                                                        const subDone = completedIds?.has(subId);
                                                        const subTitle = typeof sub === 'string' ? sub : sub.title;
                                                        return (
                                                            <li key={subId} className="flex items-center gap-2">
                                                                <button
                                                                    type="button"
                                                                    onClick={() => onToggleComplete?.(subId)}
                                                                    aria-label={subDone ? `Mark ${subTitle} incomplete` : `Mark ${subTitle} complete`}
                                                                    aria-pressed={subDone}
                                                                    className={`w-3.5 h-3.5 rounded border flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                                                                        subDone
                                                                            ? 'bg-[#0070F3] border-[#0070F3] text-white'
                                                                            : 'border-white/20 hover:border-[#3291FF]'
                                                                    }`}
                                                                >
                                                                    {subDone && <Check className="w-2 h-2" strokeWidth={3} aria-hidden="true" />}
                                                                </button>
                                                                <span className={`text-[12px] ${subDone ? 'line-through text-zinc-500' : 'text-zinc-400'}`}>
                                                                    {subTitle}
                                                                </span>
                                                            </li>
                                                        );
                                                    })}
                                                </ul>
                                            )}
                                        </li>
                                    );
                                })}
                            </ol>
                        )}
                    </section>
                );
            })}
        </div>
    );
}
