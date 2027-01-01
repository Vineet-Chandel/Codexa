import { useCallback, useEffect, useState } from 'react';
import {
    ReactFlow,
    Background,
    MiniMap,
    useNodesState,
    useEdgesState,
    useReactFlow,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';

import StageNode from './nodes/StageNode';
import TopicNode from './nodes/TopicNode';
import SubtopicNode from './nodes/SubtopicNode';
import InfoCard from './nodes/InfoCard';
import { PrimaryEdge, SecondaryEdge, BranchEdge } from './edges/RoadmapEdges';
import RoadmapToolbar from './RoadmapToolbar';

const nodeTypes = {
    stage: StageNode,
    topic: TopicNode,
    subtopic: SubtopicNode,
    info: InfoCard,
};

const edgeTypes = {
    primary: PrimaryEdge,
    secondary: SecondaryEdge,
    branch: BranchEdge,
};

export default function RoadmapCanvas({
    initialNodes,
    initialEdges,
    focusNodeId = null,
    onNodeClick,
}) {
    const [nodes, setNodes, onNodesChange] = useNodesState(initialNodes);
    const [edges, setEdges, onEdgesChange] = useEdgesState(initialEdges);
    const [showMiniMap, setShowMiniMap] = useState(false);
    const { fitView, setCenter } = useReactFlow();

    useEffect(() => {
        setNodes(initialNodes);
        setEdges(initialEdges);
        const timer = setTimeout(() => {
            fitView({ padding: 0.16, duration: 350, maxZoom: 1 });
        }, 80);
        return () => clearTimeout(timer);
    }, [initialNodes, initialEdges, setNodes, setEdges, fitView]);

    // Jump smoothly to a stage when clicked in the sidebar
    useEffect(() => {
        if (!focusNodeId) return;
        const target = nodes.find((n) => n.id === focusNodeId);
        if (target) {
            setCenter(target.position.x + 125, target.position.y + 40, { zoom: 0.9, duration: 400 });
        }
    }, [focusNodeId, nodes, setCenter]);

    const handleNodeClick = useCallback(
        (_event, node) => {
            onNodeClick?.(node);
        },
        [onNodeClick],
    );

    return (
        <div className="relative w-full h-full">
            <ReactFlow
                nodes={nodes}
                edges={edges}
                onNodesChange={onNodesChange}
                onEdgesChange={onEdgesChange}
                onNodeClick={handleNodeClick}
                nodeTypes={nodeTypes}
                edgeTypes={edgeTypes}
                minZoom={0.25}
                maxZoom={1.8}
                fitView
                fitViewOptions={{ padding: 0.16, maxZoom: 1 }}
                proOptions={{ hideAttribution: true }}
                className="shastra-roadmap-canvas"
            >
                <Background color="rgba(255,255,255,0.06)" gap={28} size={1} />
                {showMiniMap && (
                    <MiniMap
                        position="bottom-left"
                        pannable
                        zoomable
                        nodeStrokeColor={(n) => (n.type === 'stage' ? '#3291FF' : 'rgba(255,255,255,0.16)')}
                        nodeColor={(n) => {
                            if (n.type === 'stage') return '#0070F3';
                            if (n.data?.status === 'completed') return '#0e3a6e';
                            return '#1a1d24';
                        }}
                        nodeBorderRadius={6}
                        maskColor="rgba(7, 8, 10, 0.78)"
                    />
                )}
            </ReactFlow>

            <RoadmapToolbar
                showMiniMap={showMiniMap}
                onToggleMiniMap={() => setShowMiniMap((prev) => !prev)}
            />
        </div>
    );
}
