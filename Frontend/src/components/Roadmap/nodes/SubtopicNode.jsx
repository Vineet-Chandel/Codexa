import { memo } from 'react';
import { Handle, Position } from '@xyflow/react';
import { Check } from 'lucide-react';

/**
 * Subtopic Node — Compact nested leaf card stacked cleanly below its parent topic.
 */
const SubtopicNode = memo(function SubtopicNode({ data, selected }) {
    const isCompleted = data.status === 'completed';

    return (
        <div
            className={`relative px-3 py-2 rounded-lg border transition-all duration-200 w-[204px] text-left ${
                isCompleted
                    ? 'bg-[#0b111b] border-[#0070F3]/40 text-zinc-400'
                    : 'bg-[#0b0c10] border-white/[0.07] text-zinc-300 hover:border-white/[0.18]'
            } ${selected ? 'ring-2 ring-[#0070F3]/80 ring-offset-1 ring-offset-[#07080a]' : ''}`}
        >
            <Handle type="target" position={Position.Top} id="top" className="!bg-zinc-500 !border-zinc-700 !w-1 !h-1" />

            <div className="flex items-center gap-2">
                <span
                    className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                        isCompleted ? 'bg-[#0070F3]' : data.isRecommended ? 'bg-[#3291FF]' : 'bg-zinc-600'
                    }`}
                />
                <span className={`text-[11px] font-medium leading-snug line-clamp-2 flex-1 ${isCompleted ? 'line-through text-zinc-500' : 'text-zinc-300'}`}>
                    {data.label}
                </span>
                {isCompleted && <Check className="w-3 h-3 text-[#3291FF] shrink-0" strokeWidth={2.8} />}
            </div>

            <Handle type="source" position={Position.Bottom} id="bottom" className="!bg-zinc-500 !border-zinc-700 !w-1 !h-1" />
        </div>
    );
});

export default SubtopicNode;
