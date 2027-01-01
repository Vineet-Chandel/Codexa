import { X, ExternalLink, PlayCircle, BookOpen, Target, Clock, Check, RotateCcw } from 'lucide-react';
import CopyActionButton from '../Bot/blocks/CopyActionButton';

export default function RoadmapDetailPanel({
    isOpen,
    nodeData,
    isCompleted = false,
    onToggleComplete,
    onClose,
}) {
    if (!nodeData) return null;

    const data = nodeData.data || {};
    const type = nodeData.type;
    const isToggleable = type === 'topic' || type === 'subtopic';
    const copySummary = [data.label, data.description, data.successMetric ? `Goal: ${data.successMetric}` : '']
        .filter(Boolean)
        .join('\n\n');

    return (
        <div
            className={`shastra-roadmap-detail-panel ${isOpen ? 'open' : ''}`}
            role="dialog"
            aria-label={data.label || 'Roadmap item details'}
            aria-hidden={!isOpen}
        >
            <div className="detail-panel-header">
                <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5 mb-2">
                        <span className="text-[10px] font-mono font-bold uppercase tracking-[0.12em] text-zinc-400 bg-white/[0.06] px-2 py-0.5 rounded-md">
                            {type === 'stage' ? 'Phase' : type === 'topic' ? 'Topic' : 'Subtopic'}
                        </span>
                        {isCompleted && (
                            <span className="text-[10px] font-bold uppercase tracking-wider text-[#3291FF] bg-[#0070F3]/15 px-2 py-0.5 rounded-md inline-flex items-center gap-1">
                                <Check className="w-3 h-3" strokeWidth={2.8} aria-hidden="true" />
                                Completed
                            </span>
                        )}
                        {data.isRecommended && !isCompleted && (
                            <span className="text-[10px] font-bold uppercase tracking-wider text-[#3291FF] bg-[#0070F3]/12 px-2 py-0.5 rounded-md">
                                Core
                            </span>
                        )}
                    </div>
                    <h4 className="text-base font-bold text-white leading-snug">{data.label}</h4>
                    {data.stageTitle && type !== 'stage' && (
                        <p className="text-[11px] text-zinc-500 mt-1">{data.stageTitle}</p>
                    )}
                </div>
                <div className="flex items-center gap-1 shrink-0">
                    <CopyActionButton
                        text={copySummary}
                        ariaLabel="Copy topic details"
                        compact
                    />
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="Close details panel"
                        className="p-1.5 hover:bg-white/[0.08] rounded-lg text-zinc-400 hover:text-white transition-colors cursor-pointer"
                    >
                        <X className="w-4 h-4" />
                    </button>
                </div>
            </div>

            <div className="detail-panel-content space-y-5">
                {(data.estimatedTime || data.priority) && (
                    <div className="flex gap-4 p-3 bg-white/[0.03] rounded-xl border border-white/[0.06]">
                        {data.estimatedTime && (
                            <div>
                                <span className="flex items-center gap-1 text-[10px] font-mono uppercase text-zinc-500 tracking-wider mb-0.5">
                                    <Clock className="w-3 h-3" aria-hidden="true" /> Estimate
                                </span>
                                <span className="text-xs font-semibold text-zinc-200">{data.estimatedTime}</span>
                            </div>
                        )}
                        {data.priority && (
                            <div>
                                <span className="flex items-center gap-1 text-[10px] font-mono uppercase text-zinc-500 tracking-wider mb-0.5">
                                    <Target className="w-3 h-3" aria-hidden="true" /> Priority
                                </span>
                                <span className="text-xs font-semibold text-zinc-200 capitalize">{data.priority}</span>
                            </div>
                        )}
                    </div>
                )}

                {data.description ? (
                    <div>
                        <h5 className="text-[10.5px] font-mono font-bold uppercase tracking-[0.12em] text-zinc-500 mb-2">
                            Overview
                        </h5>
                        <p className="text-[13px] text-zinc-300 leading-relaxed">
                            {data.description}
                        </p>
                    </div>
                ) : (
                    <p className="text-xs text-zinc-500 italic">
                        {type === 'stage'
                            ? 'Select any topic branching from this phase to view details and track progress.'
                            : 'No additional notes attached to this milestone yet.'}
                    </p>
                )}

                {data.successMetric && (
                    <div className="bg-[#0070F3]/10 p-3.5 rounded-xl border border-[#0070F3]/25">
                        <h5 className="text-[10.5px] font-mono font-bold uppercase tracking-wider text-[#3291FF] mb-1.5 flex items-center gap-1.5">
                            <Target className="w-3.5 h-3.5" aria-hidden="true" /> Target Milestone
                        </h5>
                        <p className="text-[12.5px] text-zinc-200 leading-relaxed">
                            {data.successMetric}
                        </p>
                    </div>
                )}

                {data.resource?.name && (
                    <div>
                        <h5 className="text-[10.5px] font-mono font-bold uppercase tracking-[0.12em] text-zinc-500 mb-2">
                            Resource
                        </h5>
                        <a
                            href={data.resource.url || '#'}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="group flex items-start justify-between gap-3 p-3 rounded-xl bg-white/[0.03] border border-white/[0.08] hover:border-[#0070F3]/45 hover:bg-[#0070F3]/[0.06] transition-colors"
                        >
                            <div className="flex items-start gap-2.5 min-w-0">
                                <span className="mt-0.5 text-zinc-400 group-hover:text-[#3291FF] shrink-0">
                                    {data.resource.type === 'video' || data.resource.type === 'course' ? (
                                        <PlayCircle className="w-4 h-4" />
                                    ) : (
                                        <BookOpen className="w-4 h-4" />
                                    )}
                                </span>
                                <span className="min-w-0">
                                    <span className="block text-xs font-semibold text-zinc-100 truncate">
                                        {data.resource.name}
                                    </span>
                                    {data.resource.type && (
                                        <span className="block text-[10.5px] text-zinc-500 capitalize">
                                            {data.resource.type}
                                        </span>
                                    )}
                                </span>
                            </div>
                            <ExternalLink className="w-3.5 h-3.5 text-zinc-500 group-hover:text-[#3291FF] shrink-0 mt-0.5" />
                        </a>
                    </div>
                )}
            </div>

            {isToggleable && (
                <div className="p-3.5 border-t border-white/[0.07] bg-[#0b0c0f]">
                    <button
                        type="button"
                        onClick={() => onToggleComplete?.(data.id)}
                        className={`w-full py-2.5 px-4 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-2 transition-all cursor-pointer ${
                            isCompleted
                                ? 'bg-white/[0.07] hover:bg-white/[0.12] text-zinc-200 border border-white/[0.1]'
                                : 'bg-[#0070F3] hover:bg-[#0060DF] text-white shadow-[0_6px_18px_rgba(0,112,243,0.28)]'
                        }`}
                    >
                        {isCompleted ? (
                            <>
                                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                                Mark as Not Started
                            </>
                        ) : (
                            <>
                                <Check className="w-3.5 h-3.5" strokeWidth={2.8} aria-hidden="true" />
                                Mark as Completed
                            </>
                        )}
                    </button>
                </div>
            )}
        </div>
    );
}
