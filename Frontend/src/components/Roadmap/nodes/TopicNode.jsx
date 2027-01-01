import { memo } from 'react';
import { Handle, Position } from '@xyflow/react';
import { Check, Clock } from 'lucide-react';

/**
 * Topic Node — Clean dark card branching left or right of the center spine.
 */
const TopicNode = memo(function TopicNode({ data, selected }) {
    const status = data.status || 'not-started';
    const isCompleted = status === 'completed';

    return (
        <div
            className={`relative px-4 py-3 rounded-xl border transition-all duration-200 w-[230px] text-left ${
                isCompleted
                    ? 'bg-[#0b111b] border-[#0070F3]/45 text-zinc-300'
                    : status === 'in-progress'
                      ? 'bg-[#101319] border-[#3291FF]/55 text-zinc-100 animate-pulse-subtle'
                      : 'bg-[#0e1015] border-white/[0.09] text-zinc-100 hover:border-white/[0.22] hover:bg-[#13161d]'
            } ${selected ? 'ring-2 ring-[#0070F3] ring-offset-2 ring-offset-[#07080a] scale-[1.02]' : ''}`}
        >
            <Handle type="target" position={Position.Left} id="left" className="!bg-[#3291FF] !border-[#0070F3] !w-1.5 !h-1.5" />
            <Handle type="target" position={Position.Right} id="right" className="!bg-[#3291FF] !border-[#0070F3] !w-1.5 !h-1.5" />
            <Handle type="target" position={Position.Top} id="top" className="!bg-[#3291FF] !border-[#0070F3] !w-1.5 !h-1.5" />

            <div className="flex flex-col gap-1.5">
                <div className="flex items-start justify-between gap-2">
                    <span className={`text-[12.5px] font-semibold leading-snug line-clamp-2 ${isCompleted ? 'text-zinc-400 line-through decoration-[#0070F3]/60' : 'text-zinc-100'}`}>
                        {data.label}
                    </span>
                    {isCompleted && (
                        <span className="mt-0.5 w-4 h-4 rounded-full bg-[#0070F3] flex items-center justify-center shrink-0">
                            <Check className="w-2.5 h-2.5 text-white" strokeWidth={3} />
                        </span>
                    )}
                </div>

                {(data.isRecommended || data.isAlternative || data.isOptional || data.estimatedTime || data.category) && (
                    <div className="flex flex-wrap items-center gap-1 pt-0.5">
                        {data.isRecommended && (
                            <span className="inline-flex items-center px-1.5 py-0.5 rounded-md text-[9px] font-bold uppercase tracking-wider bg-[#0070F3]/14 text-[#3291FF]">
                                Core
                            </span>
                        )}
                        {data.isAlternative && (
                            <span className="inline-flex items-center px-1.5 py-0.5 rounded-md text-[9px] font-bold uppercase tracking-wider bg-white/[0.06] text-zinc-300">
                                Alt
                            </span>
                        )}
                        {data.isOptional && !data.isAlternative && (
                            <span className="inline-flex items-center px-1.5 py-0.5 rounded-md text-[9px] font-semibold uppercase tracking-wider bg-white/[0.05] text-zinc-400">
                                Optional
                            </span>
                        )}
                        {data.estimatedTime && (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[9px] font-mono text-zinc-400 bg-white/[0.04]">
                                <Clock className="w-2.5 h-2.5" aria-hidden="true" />
                                {data.estimatedTime}
                            </span>
                        )}
                    </div>
                )}
            </div>

            <Handle type="source" position={Position.Bottom} id="bottom" className="!bg-zinc-400 !border-zinc-600 !w-1.5 !h-1.5" />
        </div>
    );
});

export default TopicNode;
