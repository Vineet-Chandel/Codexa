import { memo } from 'react';
import { Handle, Position } from '@xyflow/react';
import { Check } from 'lucide-react';

/**
 * Stage Node — Major milestone pill along the center dark-obsidian spine.
 */
const StageNode = memo(function StageNode({ data, selected }) {
    const status = data.status || 'not-started';
    const isCompleted = status === 'completed';
    const isInProgress = status === 'in-progress';

    return (
        <div
            className={`relative px-5 py-3.5 rounded-2xl border text-center transition-all duration-200 w-[250px] ${
                isCompleted
                    ? 'bg-[#0070F3]/18 border-[#0070F3]/65 text-white shadow-[0_0_24px_rgba(0,112,243,0.18)]'
                    : isInProgress
                      ? 'bg-[#0e1420] border-[#0070F3]/60 text-white animate-pulse-subtle'
                      : 'bg-[#10141c] border-[#0070F3]/40 text-zinc-100 hover:border-[#3291FF]/80'
            } ${selected ? 'ring-2 ring-[#3291FF] ring-offset-2 ring-offset-[#07080a] scale-[1.03]' : 'hover:scale-[1.015]'}`}
        >
            <Handle type="target" position={Position.Top} className="!bg-[#0070F3] !border-[#3291FF] !w-2 !h-2" />
            <Handle type="source" position={Position.Left} id="left" className="!bg-[#3291FF] !border-[#0070F3] !w-2 !h-2" />
            <Handle type="source" position={Position.Right} id="right" className="!bg-[#3291FF] !border-[#0070F3] !w-2 !h-2" />

            <div className="flex flex-col items-center gap-1">
                <div className="flex items-center gap-1.5">
                    <span className="text-[10px] font-mono font-bold uppercase tracking-[0.14em] text-[#3291FF]">
                        Phase {(data.stageIndex ?? 0) + 1}
                    </span>
                    {data.topicCount > 0 && (
                        <span className="text-[10px] font-mono text-zinc-500">
                            · {data.topicCount}
                        </span>
                    )}
                </div>
                <span className="text-[13.5px] font-bold leading-snug tracking-tight text-white line-clamp-2">
                    {data.label}
                </span>
            </div>

            {isCompleted && (
                <span className="absolute -top-2 -right-2 w-5 h-5 bg-[#0070F3] rounded-full flex items-center justify-center shadow-md">
                    <Check className="w-3 h-3 text-white" strokeWidth={3} />
                </span>
            )}

            <Handle type="source" position={Position.Bottom} className="!bg-[#0070F3] !border-[#3291FF] !w-2 !h-2" />
        </div>
    );
});

export default StageNode;
