import { memo } from 'react';
import { Handle, Position } from '@xyflow/react';

/**
 * InfoCard Node — Compact dark obsidian contextual callout node.
 */
const InfoCard = memo(function InfoCard({ data }) {
    return (
        <div className="px-4 py-3 rounded-xl bg-[#101217] border border-white/[0.08] max-w-[250px] text-left">
            <Handle type="target" position={Position.Right} className="!bg-transparent !border-transparent" />
            <Handle type="target" position={Position.Left} id="left" className="!bg-transparent !border-transparent" />

            <p className="text-[12px] text-zinc-300 leading-relaxed font-normal">
                {data.label}
            </p>

            {data.actionLabel && (
                <div className="mt-2 inline-block px-2.5 py-1 rounded-md bg-white/[0.06] text-[10.5px] font-semibold text-zinc-200 border border-white/[0.08]">
                    {data.actionLabel}
                </div>
            )}
        </div>
    );
});

export default InfoCard;
