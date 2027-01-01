import { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { ReactFlowProvider } from '@xyflow/react';
import RoadmapHeader from './RoadmapHeader';
import RoadmapSidebar from './RoadmapSidebar';
import RoadmapCanvas from './RoadmapCanvas';
import RoadmapLegend from './RoadmapLegend';
import RoadmapListView from './RoadmapListView';
import RoadmapDetailPanel from './RoadmapDetailPanel';
import { parseMarkdownToRoadmap, roadmapToMarkdown } from './utils/markdownToRoadmap';
import { parseGrowthPlanToRoadmap } from './utils/jsonToRoadmap';
import { buildSpineLayout } from './utils/layoutEngine';
import './roadmap.css';

function computeStorageKey(title, stageCount) {
    const slug = String(title || 'roadmap')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .slice(0, 48);
    return `codexa_roadmap_progress:${slug}:${stageCount}`;
}

function loadCompletedSet(key) {
    try {
        const raw = window.localStorage.getItem(key);
        if (!raw) return new Set();
        const arr = JSON.parse(raw);
        return Array.isArray(arr) ? new Set(arr) : new Set();
    } catch {
        return new Set();
    }
}

function saveCompletedSet(key, set) {
    try {
        window.localStorage.setItem(key, JSON.stringify(Array.from(set)));
    } catch {
        // ignore storage quota/privacy failures
    }
}

/**
 * Interactive dark-obsidian Roadmap UI supporting embedded chat blocks,
 * fullscreen expansion, Flow/List modes, and persistent milestone progress.
 */
export default function RoadmapShell({
    markdownData = null,
    jsonData = null,
    variant = 'embedded', // 'embedded' | 'page'
    onBack = null,
    onCustomize = null,
}) {
    const [selectedNode, setSelectedNode] = useState(null);
    const [isDetailOpen, setIsDetailOpen] = useState(false);
    const [isFullscreen, setIsFullscreen] = useState(false);
    const [focusNodeId, setFocusNodeId] = useState(null);
    const [viewMode, setViewMode] = useState(() =>
        typeof window !== 'undefined' && window.innerWidth < 640 ? 'list' : 'flow',
    );

    const parsedData = useMemo(() => {
        if (markdownData) return parseMarkdownToRoadmap(markdownData);
        if (jsonData) return parseGrowthPlanToRoadmap(jsonData);
        return { title: 'Empty Roadmap', subtitle: '', stages: [] };
    }, [markdownData, jsonData]);

    const storageKey = useMemo(
        () => computeStorageKey(parsedData.title, parsedData.stages.length),
        [parsedData.title, parsedData.stages.length],
    );

    const [completedIds, setCompletedIds] = useState(() => loadCompletedSet(storageKey));

    useEffect(() => {
        setCompletedIds(loadCompletedSet(storageKey));
    }, [storageKey]);

    // Close fullscreen on Escape
    useEffect(() => {
        if (!isFullscreen) return undefined;
        const onKey = (e) => {
            if (e.key === 'Escape') setIsFullscreen(false);
        };
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
    }, [isFullscreen]);

    const toggleComplete = useCallback(
        (id) => {
            if (!id) return;
            setCompletedIds((prev) => {
                const next = new Set(prev);
                if (next.has(id)) next.delete(id);
                else next.add(id);
                saveCompletedSet(storageKey, next);
                return next;
            });
        },
        [storageKey],
    );

    const progress = useMemo(() => {
        let total = 0;
        let completed = 0;
        parsedData.stages.forEach((stage, sIdx) => {
            (stage.topics || []).forEach((_, tIdx) => {
                total += 1;
                if (completedIds.has(`stage-${sIdx}-topic-${tIdx}`)) completed += 1;
            });
        });
        return {
            completed,
            total,
            percent: total > 0 ? Math.round((completed / total) * 100) : 0,
        };
    }, [parsedData.stages, completedIds]);

    const markdownOutline = useMemo(() => roadmapToMarkdown(parsedData), [parsedData]);

    // Inject persisted completion status into nodes
    const { nodes, edges } = useMemo(() => {
        if (!parsedData.stages || parsedData.stages.length === 0) {
            return { nodes: [], edges: [] };
        }
        const built = buildSpineLayout(parsedData.stages);
        const enrichedNodes = built.nodes.map((node) => {
            if (node.type === 'stage') {
                const sIdx = node.data.stageIndex;
                const topics = parsedData.stages[sIdx]?.topics || [];
                const doneCount = topics.filter((_, tIdx) => completedIds.has(`stage-${sIdx}-topic-${tIdx}`)).length;
                const status =
                    topics.length > 0 && doneCount === topics.length
                        ? 'completed'
                        : doneCount > 0
                          ? 'in-progress'
                          : node.data.status;
                return { ...node, data: { ...node.data, status } };
            }
            if (completedIds.has(node.id)) {
                return { ...node, data: { ...node.data, status: 'completed' } };
            }
            return node;
        });
        return { nodes: enrichedNodes, edges: built.edges };
    }, [parsedData.stages, completedIds]);

    const handleNodeClick = useCallback((node) => {
        setSelectedNode(node);
        setIsDetailOpen(true);
    }, []);

    const handleCloseDetail = useCallback(() => {
        setIsDetailOpen(false);
    }, []);

    const handleSelectStage = useCallback((stageId) => {
        setViewMode('flow');
        setFocusNodeId(stageId);
        // Reset briefly so clicking the same stage again re-centers
        setTimeout(() => setFocusNodeId(null), 50);
    }, []);

    if (nodes.length === 0) {
        return (
            <div className="flex items-center justify-center h-40 w-full rounded-2xl bg-[#090a0d] border border-white/[0.08] text-zinc-500 text-sm">
                No roadmap steps detected yet.
            </div>
        );
    }

    const activeHeightClass = isFullscreen
        ? 'h-full w-full'
        : variant === 'embedded'
          ? 'h-[460px] sm:h-[520px] w-full'
          : 'h-full w-full';

    const content = (
        <div className={`shastra-roadmap-shell ${isFullscreen ? 'is-fullscreen' : ''} ${activeHeightClass}`}>
            <RoadmapHeader
                title={parsedData.title}
                subtitle={parsedData.subtitle}
                overallScore={parsedData.overallScore}
                progress={progress}
                viewMode={viewMode}
                onViewModeChange={setViewMode}
                markdownText={markdownOutline}
                isFullscreen={isFullscreen}
                onToggleFullscreen={() => setIsFullscreen((prev) => !prev)}
                onBack={isFullscreen ? () => setIsFullscreen(false) : onBack}
                onCustomize={onCustomize}
            />

            <div className="flex-1 relative flex overflow-hidden min-h-0">
                <RoadmapSidebar
                    stages={parsedData.stages}
                    completedIds={completedIds}
                    progress={progress}
                    onSelectStage={handleSelectStage}
                />

                <div className="flex-1 flex flex-col min-w-0 min-h-0 relative">
                    {viewMode === 'flow' ? (
                        <ReactFlowProvider>
                            <div className="flex-1 min-h-0 relative">
                                <RoadmapCanvas
                                    initialNodes={nodes}
                                    initialEdges={edges}
                                    focusNodeId={focusNodeId}
                                    onNodeClick={handleNodeClick}
                                />
                            </div>
                            <RoadmapLegend />
                        </ReactFlowProvider>
                    ) : (
                        <RoadmapListView
                            stages={parsedData.stages}
                            completedIds={completedIds}
                            onToggleComplete={toggleComplete}
                            onSelectItem={handleNodeClick}
                        />
                    )}
                </div>

                <RoadmapDetailPanel
                    isOpen={isDetailOpen}
                    nodeData={selectedNode}
                    isCompleted={selectedNode ? completedIds.has(selectedNode.id) : false}
                    onToggleComplete={toggleComplete}
                    onClose={handleCloseDetail}
                />
            </div>
        </div>
    );

    if (isFullscreen && typeof document !== 'undefined') {
        return createPortal(
            <div className="fixed inset-0 z-[260] bg-black/95 flex flex-col p-0 sm:p-4">
                <div className="flex-1 rounded-none sm:rounded-2xl overflow-hidden border border-white/[0.1]">
                    {content}
                </div>
            </div>,
            document.body,
        );
    }

    return content;
}
