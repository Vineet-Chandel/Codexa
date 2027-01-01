import { ZoomIn, ZoomOut, Maximize2, Map } from 'lucide-react';
import { useReactFlow } from '@xyflow/react';

export default function RoadmapToolbar({ showMiniMap = false, onToggleMiniMap }) {
    const { zoomIn, zoomOut, fitView } = useReactFlow();

    return (
        <div className="shastra-roadmap-toolbar" role="toolbar" aria-label="Roadmap canvas controls">
            <button
                type="button"
                onClick={() => zoomIn({ duration: 220 })}
                aria-label="Zoom in"
                title="Zoom in"
            >
                <ZoomIn className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
            <button
                type="button"
                onClick={() => zoomOut({ duration: 220 })}
                aria-label="Zoom out"
                title="Zoom out"
            >
                <ZoomOut className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
            <button
                type="button"
                onClick={() => fitView({ padding: 0.18, duration: 400 })}
                aria-label="Fit roadmap to view"
                title="Fit to screen"
            >
                <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
            {onToggleMiniMap && (
                <button
                    type="button"
                    onClick={onToggleMiniMap}
                    aria-pressed={showMiniMap}
                    aria-label="Toggle minimap"
                    title={showMiniMap ? 'Hide minimap' : 'Show minimap'}
                >
                    <Map className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
            )}
        </div>
    );
}
