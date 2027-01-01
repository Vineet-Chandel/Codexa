export default function RoadmapLegend() {
    return (
        <div className="shastra-roadmap-legend">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
                <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-sm bg-[#0070F3]/25 border border-[#3291FF]" />
                    <span>Phase</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#0070F3]" />
                    <span>Completed</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                    <span className="w-4 h-0.5 bg-[#3291FF]/60 rounded" />
                    <span>Primary</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                    <span className="w-4 border-t border-dashed border-zinc-500" />
                    <span>Optional / Subtopic</span>
                </span>
            </div>
            <span className="hidden sm:inline text-[10.5px] text-zinc-600">
                Drag to pan · Scroll to zoom · Click to inspect
            </span>
        </div>
    );
}
