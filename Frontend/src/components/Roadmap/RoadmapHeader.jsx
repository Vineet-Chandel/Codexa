import {
    Target,
    Sparkles,
    ChevronLeft,
    Maximize2,
    Minimize2,
    GitBranch,
    ListChecks,
} from 'lucide-react';
import CopyActionButton from '../Bot/blocks/CopyActionButton';

export default function RoadmapHeader({
    title,
    subtitle,
    overallScore,
    progress = { completed: 0, total: 0, percent: 0 },
    viewMode = 'flow',
    onViewModeChange,
    markdownText = '',
    isFullscreen = false,
    onToggleFullscreen,
    onBack,
    onCustomize,
}) {
    return (
        <div className="shastra-roadmap-header">
            <div className="flex items-center gap-3 min-w-0">
                {onBack && (
                    <button
                        type="button"
                        onClick={onBack}
                        className="p-1.5 hover:bg-white/[0.08] rounded-lg text-zinc-400 hover:text-white transition-colors cursor-pointer"
                        aria-label="Go back"
                    >
                        <ChevronLeft className="w-4 h-4" />
                    </button>
                )}

                <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-[10px] font-mono font-bold uppercase tracking-[0.14em] text-[#3291FF] mb-0.5">
                        <Target className="w-3 h-3 shrink-0" aria-hidden="true" />
                        <span>Roadmap</span>
                        {progress.total > 0 && (
                            <span className="text-zinc-500 font-semibold">
                                · {progress.completed}/{progress.total} ({progress.percent}%)
                            </span>
                        )}
                    </div>
                    <h3 className="text-[15px] sm:text-[17px] font-bold text-white tracking-tight truncate">
                        {title || 'Learning Roadmap'}
                    </h3>
                    {subtitle && (
                        <p className="text-[11.5px] text-zinc-400 truncate max-w-xl">
                            {subtitle}
                        </p>
                    )}
                </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
                {overallScore && (
                    <div className="hidden sm:flex items-center gap-2 bg-white/[0.04] px-3 py-1 rounded-lg border border-white/[0.08]">
                        <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-500">Score</span>
                        <span className="text-xs font-bold text-white">{overallScore.score}/100</span>
                    </div>
                )}

                {/* Flow / List Switcher */}
                {onViewModeChange && (
                    <div
                        role="tablist"
                        aria-label="Roadmap view mode"
                        className="inline-flex items-center p-0.5 rounded-lg bg-white/[0.04] border border-white/[0.08]"
                    >
                        <button
                            type="button"
                            role="tab"
                            aria-selected={viewMode === 'flow'}
                            onClick={() => onViewModeChange('flow')}
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                                viewMode === 'flow'
                                    ? 'bg-white text-black'
                                    : 'text-zinc-400 hover:text-white'
                            }`}
                        >
                            <GitBranch className="w-3 h-3" aria-hidden="true" />
                            <span className="hidden sm:inline">Flow</span>
                        </button>
                        <button
                            type="button"
                            role="tab"
                            aria-selected={viewMode === 'list'}
                            onClick={() => onViewModeChange('list')}
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                                viewMode === 'list'
                                    ? 'bg-white text-black'
                                    : 'text-zinc-400 hover:text-white'
                            }`}
                        >
                            <ListChecks className="w-3 h-3" aria-hidden="true" />
                            <span className="hidden sm:inline">List</span>
                        </button>
                    </div>
                )}

                {markdownText && (
                    <CopyActionButton
                        text={markdownText}
                        label="Copy"
                        copiedLabel="Copied"
                        ariaLabel="Copy roadmap outline as Markdown"
                        compact
                    />
                )}

                {onCustomize && (
                    <button
                        type="button"
                        onClick={onCustomize}
                        className="hidden sm:inline-flex items-center gap-1.5 bg-[#0070F3]/15 hover:bg-[#0070F3]/25 text-[#3291FF] px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer"
                    >
                        <Sparkles className="w-3 h-3" aria-hidden="true" />
                        Customize
                    </button>
                )}

                {onToggleFullscreen && (
                    <button
                        type="button"
                        onClick={onToggleFullscreen}
                        aria-label={isFullscreen ? 'Exit fullscreen roadmap' : 'Expand roadmap fullscreen'}
                        title={isFullscreen ? 'Close fullscreen (Esc)' : 'Expand fullscreen'}
                        className="inline-flex items-center justify-center min-w-[28px] min-h-[28px] p-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] text-zinc-400 hover:text-white transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0070F3]/70"
                    >
                        {isFullscreen ? (
                            <Minimize2 className="w-3.5 h-3.5" aria-hidden="true" />
                        ) : (
                            <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                    </button>
                )}
            </div>
        </div>
    );
}
