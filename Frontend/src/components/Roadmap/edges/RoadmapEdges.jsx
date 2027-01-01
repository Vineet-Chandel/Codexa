import { memo } from 'react';
import { BaseEdge, getSmoothStepPath, getBezierPath } from '@xyflow/react';

export const PrimaryEdge = memo(function PrimaryEdge({
    sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, markerEnd,
}) {
    const [edgePath] = getSmoothStepPath({
        sourceX, sourceY, targetX, targetY,
        sourcePosition, targetPosition,
        borderRadius: 14,
    });

    return (
        <BaseEdge
            path={edgePath}
            markerEnd={markerEnd}
            style={{
                stroke: 'rgba(50, 145, 255, 0.55)',
                strokeWidth: 2,
                strokeLinecap: 'round',
            }}
        />
    );
});

export const SecondaryEdge = memo(function SecondaryEdge({
    sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, markerEnd,
}) {
    const [edgePath] = getBezierPath({
        sourceX, sourceY, targetX, targetY,
        sourcePosition, targetPosition,
    });

    return (
        <BaseEdge
            path={edgePath}
            markerEnd={markerEnd}
            style={{
                stroke: 'rgba(255, 255, 255, 0.18)',
                strokeWidth: 1.25,
                strokeDasharray: '4 4',
                strokeLinecap: 'round',
            }}
        />
    );
});

export const BranchEdge = memo(function BranchEdge({
    sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, markerEnd,
}) {
    const [edgePath] = getBezierPath({
        sourceX, sourceY, targetX, targetY,
        sourcePosition, targetPosition,
        curvature: 0.35,
    });

    return (
        <BaseEdge
            path={edgePath}
            markerEnd={markerEnd}
            style={{
                stroke: 'rgba(255, 255, 255, 0.24)',
                strokeWidth: 1.5,
                strokeLinecap: 'round',
            }}
        />
    );
});
