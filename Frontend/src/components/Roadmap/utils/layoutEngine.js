import dagre from 'dagre';

const NODE_WIDTHS = {
    stage: 250,
    topic: 230,
    subtopic: 204,
    milestone: 200,
    info: 250,
};

const NODE_HEIGHTS = {
    stage: 68,
    topic: 64,
    subtopic: 42,
    milestone: 56,
    info: 80,
};

function estimateTopicHeight(topic) {
    const titleLen = String(topic.title || '').length;
    const titleLines = Math.max(1, Math.ceil(titleLen / 28));
    const hasBadge = topic.isRecommended || topic.isAlternative || topic.isOptional || topic.estimatedTime || topic.category;
    return 24 + titleLines * 18 + (hasBadge ? 24 : 0);
}

function estimateSubtopicHeight(sub) {
    const label = String(typeof sub === 'string' ? sub : sub.title || '');
    const lines = Math.max(1, Math.ceil(label.length / 26));
    return 18 + lines * 15;
}

/**
 * Apply dagre layout to generic nodes and edges.
 */
export function applyDagreLayout(nodes, edges, options = {}) {
    const {
        direction = 'TB',
        rankSep = 96,
        nodeSep = 56,
        edgeSep = 28,
    } = options;

    const g = new dagre.graphlib.Graph();
    g.setDefaultEdgeLabel(() => ({}));
    g.setGraph({ rankdir: direction, ranksep: rankSep, nodesep: nodeSep, edgesep: edgeSep, marginx: 32, marginy: 32 });

    nodes.forEach((node) => {
        const nodeType = node.type || 'topic';
        g.setNode(node.id, {
            width: NODE_WIDTHS[nodeType] || 220,
            height: NODE_HEIGHTS[nodeType] || 56,
        });
    });

    edges.forEach((edge) => {
        g.setEdge(edge.source, edge.target);
    });

    dagre.layout(g);

    const layoutedNodes = nodes.map((node) => {
        const nodeType = node.type || 'topic';
        const dagreNode = g.node(node.id);
        const width = NODE_WIDTHS[nodeType] || 220;
        const height = NODE_HEIGHTS[nodeType] || 56;
        return {
            ...node,
            position: { x: dagreNode.x - width / 2, y: dagreNode.y - height / 2 },
            measured: { width, height },
        };
    });

    return { nodes: layoutedNodes, edges };
}

/**
 * Collision-free balanced vertical spine layout.
 * Places stage milestones down the center axis, and distributes topics cleanly across
 * left and right lanes with independent Y cursors so tall cards never overlap neighbors.
 * Subtopics stack cleanly below their parent topic instead of sprawling far horizontally.
 */
export function buildSpineLayout(stages) {
    const nodes = [];
    const edges = [];

    const SPINE_X = 480;
    const STAGE_W = NODE_WIDTHS.stage;
    const STAGE_H = NODE_HEIGHTS.stage;
    const TOPIC_W = NODE_WIDTHS.topic;
    const SUB_W = NODE_WIDTHS.subtopic;

    const LEFT_COL_X = SPINE_X - STAGE_W / 2 - 72 - TOPIC_W;
    const RIGHT_COL_X = SPINE_X + STAGE_W / 2 + 72;
    const TOPIC_GAP_Y = 24;
    const SUB_GAP_Y = 10;
    const STAGE_GAP_Y = 88;
    const SUB_INDENT_X = 18;

    let currentY = 36;

    stages.forEach((stage, stageIdx) => {
        const stageId = `stage-${stageIdx}`;
        const stageTitle = stage.title || `Phase ${stageIdx + 1}`;
        const stageTopics = stage.topics || [];

        nodes.push({
            id: stageId,
            type: 'stage',
            position: { x: SPINE_X - STAGE_W / 2, y: currentY },
            data: {
                id: stageId,
                label: stageTitle,
                description: stage.description || '',
                progress: stage.progress || 0,
                status: stage.status || 'not-started',
                isRecommended: Boolean(stage.isRecommended),
                stageIndex: stageIdx,
                topicCount: stageTopics.length,
            },
        });

        if (stageIdx > 0) {
            edges.push({
                id: `e-stage-${stageIdx - 1}-${stageId}`,
                source: `stage-${stageIdx - 1}`,
                target: stageId,
                type: 'primary',
            });
        }

        // Start topic columns neatly just below stage pill top so edges curve smoothly left & right
        let leftY = currentY + STAGE_H + 34;
        let rightY = currentY + STAGE_H + 34;

        stageTopics.forEach((topic, topicIdx) => {
            const topicId = `${stageId}-topic-${topicIdx}`;
            const placeLeft = leftY <= rightY;
            const colX = placeLeft ? LEFT_COL_X : RIGHT_COL_X;
            const topicY = placeLeft ? leftY : rightY;
            const topicH = estimateTopicHeight(topic);

            nodes.push({
                id: topicId,
                type: 'topic',
                position: { x: colX, y: topicY },
                data: {
                    id: topicId,
                    label: topic.title,
                    description: topic.description || '',
                    status: topic.status || 'not-started',
                    isRecommended: Boolean(topic.isRecommended),
                    isAlternative: Boolean(topic.isAlternative),
                    isOptional: Boolean(topic.isOptional),
                    category: topic.category || '',
                    estimatedTime: topic.estimatedTime || '',
                    priority: topic.priority || '',
                    resource: topic.resource || null,
                    successMetric: topic.successMetric || '',
                    stageTitle,
                    side: placeLeft ? 'left' : 'right',
                },
            });

            edges.push({
                id: `e-${stageId}-${topicId}`,
                source: stageId,
                sourceHandle: placeLeft ? 'left' : 'right',
                target: topicId,
                targetHandle: placeLeft ? 'right' : 'left',
                type: topic.isOptional || topic.isAlternative ? 'secondary' : 'branch',
            });

            let cursorY = topicY + topicH + SUB_GAP_Y;
            const subtopics = topic.subtopics || [];

            subtopics.forEach((sub, subIdx) => {
                const subId = `${topicId}-sub-${subIdx}`;
                const subH = estimateSubtopicHeight(sub);
                const subTitle = typeof sub === 'string' ? sub : sub.title || '';
                const subDesc = typeof sub === 'object' ? sub.description || '' : '';

                nodes.push({
                    id: subId,
                    type: 'subtopic',
                    position: { x: colX + SUB_INDENT_X, y: cursorY },
                    data: {
                        id: subId,
                        label: subTitle,
                        description: subDesc,
                        status: (typeof sub === 'object' && sub.status) || 'not-started',
                        isRecommended: Boolean(typeof sub === 'object' && sub.isRecommended),
                        stageTitle,
                        parentTopic: topic.title,
                        side: placeLeft ? 'left' : 'right',
                    },
                });

                edges.push({
                    id: `e-${topicId}-${subId}`,
                    source: topicId,
                    sourceHandle: 'bottom',
                    target: subId,
                    targetHandle: 'top',
                    type: 'secondary',
                });

                cursorY += subH + SUB_GAP_Y;
            });

            const laneNextY = cursorY + TOPIC_GAP_Y;
            if (placeLeft) leftY = laneNextY;
            else rightY = laneNextY;
        });

        const blockBottom = Math.max(currentY + STAGE_H, leftY, rightY);
        currentY = blockBottom + STAGE_GAP_Y;
    });

    return { nodes, edges };
}
