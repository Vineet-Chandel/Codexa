import React, { useState, useEffect, useRef, useId, useCallback } from "react";
import mermaid from "mermaid";
import { motion, AnimatePresence } from "framer-motion";
import {
    Network,
    Code,
    Copy,
    Check,
    Maximize2,
    X,
    ZoomIn,
    ZoomOut,
    RotateCcw,
    AlertCircle,
    Eye,
    Target
} from "lucide-react";

// Initialize mermaid once with crisp Obsidian + Vercel Blue flowchart theme
mermaid.initialize({
    startOnLoad: false,
    theme: "dark",
    themeVariables: {
        darkMode: true,
        background: "#0b0c0f",
        primaryColor: "#0c2345",
        primaryTextColor: "#f4f4f5",
        primaryBorderColor: "#0070F3",
        lineColor: "#52525b",
        secondaryColor: "#111622",
        tertiaryColor: "#14171f",
        textColor: "#f4f4f5",
        mainBkg: "#0c2345",
        nodeBorder: "#0070F3",
        clusterBkg: "rgba(16, 22, 34, 0.75)",
        clusterBorder: "rgba(50, 145, 255, 0.35)",
        fontFamily: "ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
        fontSize: "14px",
    },
    securityLevel: "loose",
    flowchart: {
        curve: "basis",
        htmlLabels: true,
        useMaxWidth: true,
        padding: 14,
    },
});

const MIN_ZOOM = 0.25;
const MAX_ZOOM = 5;

export default function DiagramBlock({ rawCode, isStreaming = false }) {
    const [viewMode, setViewMode] = useState("preview"); // "preview" | "source"
    const [svgContent, setSvgContent] = useState("");
    const [renderError, setRenderError] = useState(null);
    const [copied, setCopied] = useState(false);
    const [isFullscreen, setIsFullscreen] = useState(false);
    
    // Unified Strict Camera State
    const [camera, setCamera] = useState({ x: 0, y: 0, scale: 1 });
    const [isDragging, setIsDragging] = useState(false);

    const normalContainerRef = useRef(null);
    const fullscreenViewportRef = useRef(null);
    const dragStartRef = useRef({ x: 0, y: 0, tx: 0, ty: 0 });
    const hasInitializedFit = useRef(false);
    
    const uniqueId = "mermaid-" + useId().replace(/[:]/g, "-");
    const cleanCode = (rawCode || "").trim();

    const adjustCenterZoom = useCallback((prev, newScale) => {
        if (!fullscreenViewportRef.current) return { ...prev, scale: newScale };
        const rect = fullscreenViewportRef.current.getBoundingClientRect();
        const centerX = rect.width / 2;
        const centerY = rect.height / 2;
        
        // Translate center to world coords, then scale, then translate back
        const worldX = (centerX - prev.x) / prev.scale;
        const worldY = (centerY - prev.y) / prev.scale;
        
        return {
            x: centerX - (worldX * newScale),
            y: centerY - (worldY * newScale),
            scale: newScale
        };
    }, []);

    const handleZoomIn = useCallback(() => setCamera(p => {
        const newScale = Math.min(p.scale * 1.25, MAX_ZOOM);
        return adjustCenterZoom(p, newScale);
    }), [adjustCenterZoom]);
    
    const handleZoomOut = useCallback(() => setCamera(p => {
        const newScale = Math.max(p.scale / 1.25, MIN_ZOOM);
        return adjustCenterZoom(p, newScale);
    }), [adjustCenterZoom]);

    useEffect(() => {
        if (!cleanCode) return;
        let isMounted = true;

        const renderDiagram = async () => {
            try {
                // Preprocess Mermaid code to auto-fix common syntax errors (like unquoted labels with parentheses)
                let preprocessedCode = cleanCode;
                // Fix unquoted square bracket labels containing parens, skipping quoted ["..."], cylinder [(...)], and subroutine [[...]]
                preprocessedCode = preprocessedCode.replace(
                    /([a-zA-Z0-9_-]+)\[(?!\s*["(\[])([^\]\n]+)\]/g,
                    '$1["$2"]',
                );

                // Ensure mermaid can parse the syntax
                const parseResult = await mermaid.parse(preprocessedCode).catch((err) => err);
                
                if (parseResult instanceof Error || !parseResult || (typeof parseResult === 'object' && !parseResult.diagramType && !parseResult.config)) {
                    if (isMounted) {
                        setRenderError(`Parse Error: ${parseResult?.message || parseResult?.toString() || "Unknown error"}`);
                    }
                    return;
                }

                // Render diagram to SVG
                const { svg } = await mermaid.render(uniqueId, preprocessedCode);
                
                // CRITICAL SVG MATH FIX: 
                // Force SVG to map 1:1 internal units to CSS pixels.
                const parser = new DOMParser();
                const doc = parser.parseFromString(svg, "image/svg+xml");
                const svgEl = doc.querySelector("svg");
                if (svgEl) {
                    const viewBox = svgEl.getAttribute("viewBox");
                    if (viewBox) {
                        const [, , w, h] = viewBox.split(" ").map(Number);
                        svgEl.setAttribute("width", `${w}px`);
                        svgEl.setAttribute("height", `${h}px`);
                        svgEl.style.maxWidth = "none";
                    }

                    // --- ONE SHARED RENDERING FIX ---
                    // Mount temporarily to compute styles and fix contrast permanently in the string
                    const tempDiv = document.createElement("div");
                    tempDiv.style.position = "absolute";
                    tempDiv.style.visibility = "hidden";
                    tempDiv.style.pointerEvents = "none";
                    tempDiv.innerHTML = svgEl.outerHTML;
                    document.body.appendChild(tempDiv);
                    
                    const tempSvg = tempDiv.querySelector("svg");
                    if (tempSvg) {
                        const getLuminance = (r, g, b) => {
                            const a = [r, g, b].map((v) => {
                                v /= 255;
                                return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
                            });
                            return a[0] * 0.2126 + a[1] * 0.7152 + a[2] * 0.0722;
                        };

                        const hexToRgb = (hex) => {
                            let h = hex.replace("#", "").trim();
                            if (h.length === 3) h = h.split("").map(c => c + c).join("");
                            if (h.length === 8) h = h.substring(0, 6);
                            if (h.length !== 6) return null;
                            return { r: parseInt(h.substring(0,2), 16), g: parseInt(h.substring(2,4), 16), b: parseInt(h.substring(4,6), 16) };
                        };

                        const nodes = tempSvg.querySelectorAll(".node, .cluster");
                        nodes.forEach(node => {
                            const bgEl = node.querySelector("rect, polygon, circle, ellipse, path");
                            if (!bgEl) return;

                            const computed = window.getComputedStyle(bgEl);
                            let fill = computed.fill;
                            
                            if (fill && fill !== "none" && fill !== "transparent" && fill !== "rgba(0, 0, 0, 0)") {
                                let rgb = null;
                                if (fill.startsWith("rgb")) {
                                    const m = fill.match(/\d+/g);
                                    if (m && m.length >= 3) rgb = { r: parseInt(m[0]), g: parseInt(m[1]), b: parseInt(m[2]) };
                                } else if (fill.startsWith("#")) {
                                    rgb = hexToRgb(fill);
                                }

                                if (rgb) {
                                    const lum = getLuminance(rgb.r, rgb.g, rgb.b);
                                    const targetColor = lum > 0.45 ? "#18181b" : "#f4f4f5";
                                    const textNodes = node.querySelectorAll("text, tspan, .nodeLabel, foreignObject div, foreignObject span, foreignObject p");
                                    textNodes.forEach(t => {
                                        t.style.setProperty("color", targetColor, "important");
                                        t.style.setProperty("fill", targetColor, "important");
                                    });
                                }
                            }
                        });

                        const finalSvgHtml = tempSvg.outerHTML;
                        if (isMounted) {
                            setSvgContent(finalSvgHtml);
                            setRenderError(null);
                            hasInitializedFit.current = false;
                        }
                    }
                    document.body.removeChild(tempDiv);
                } else if (isMounted) {
                    setSvgContent(svg);
                    setRenderError(null);
                    hasInitializedFit.current = false;
                }
            } catch (err) {
                if (isMounted) {
                    console.warn("Mermaid render error:", err.message);
                    setRenderError(err.message || "Failed to render diagram");
                }
            }
        };

        const timer = setTimeout(renderDiagram, isStreaming ? 200 : 0);
        return () => {
            isMounted = false;
            clearTimeout(timer);
        };
    }, [cleanCode, uniqueId, isStreaming]);

    const handleCopy = () => {
        navigator.clipboard.writeText(cleanCode);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
    };

    // --- Strict Camera Fit Logic ---
    const fitToScreen = useCallback(() => {
        if (!fullscreenViewportRef.current) return;
        const container = fullscreenViewportRef.current;
        const svg = container.querySelector("svg");
        
        if (!svg) return;

        // Try to get actual physical graphical bounds (usually <g class="root"> or similar)
        let bbox = { x: 0, y: 0, width: 0, height: 0 };
        try {
            const innerG = svg.querySelector("g");
            if (innerG && innerG.getBBox) {
                bbox = innerG.getBBox();
            } else if (svg.getBBox) {
                bbox = svg.getBBox();
            }
        } catch {
            // fallback if getBBox fails
            bbox = { x: 0, y: 0, width: svg.clientWidth, height: svg.clientHeight };
        }

        if (bbox.width === 0 || bbox.height === 0) return;

        const containerRect = container.getBoundingClientRect();
        
        // Target 90% of viewport
        const targetWidth = containerRect.width * 0.9;
        const targetHeight = containerRect.height * 0.85;

        // Calculate fit scale based on actual geometric content
        let fitScale = Math.min(
            targetWidth / bbox.width,
            targetHeight / bbox.height
        );
        
        // Clamp scale within sane bounds
        fitScale = Math.min(Math.max(fitScale, MIN_ZOOM), MAX_ZOOM);

        // Center based on actual graphics, not just SVG canvas corners
        const x = (containerRect.width - bbox.width * fitScale) / 2 - (bbox.x * fitScale);
        const y = (containerRect.height - bbox.height * fitScale) / 2 - (bbox.y * fitScale);

        setCamera({ x, y, scale: fitScale });
    }, []);

    // Initial fit when fullscreen opens, synchronized with the DOM
    useEffect(() => {
        if (isFullscreen && viewMode === "preview" && !hasInitializedFit.current && svgContent) {
            // Give the browser one layout tick to compute bounding boxes and sizes
            const t = setTimeout(() => {
                fitToScreen();
                hasInitializedFit.current = true;
            }, 50);
            return () => clearTimeout(t);
        }
    }, [isFullscreen, viewMode, svgContent, fitToScreen]);

    // Handle global resize
    useEffect(() => {
        if (!isFullscreen || viewMode !== "preview") return;
        const onResize = () => fitToScreen();
        window.addEventListener("resize", onResize);
        return () => window.removeEventListener("resize", onResize);
    }, [isFullscreen, viewMode, fitToScreen]);

    // Global Keyboard Shortcuts
    useEffect(() => {
        if (!isFullscreen) return;

        const handleKeyDown = (e) => {
            if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;

            switch (e.key) {
                case "Escape":
                    setIsFullscreen(false);
                    break;
                case "0":
                    fitToScreen();
                    break;
                case "=":
                case "+":
                    handleZoomIn();
                    break;
                case "-":
                case "_":
                    handleZoomOut();
                    break;
                case "r":
                case "R":
                    fitToScreen(); // Fit is more useful than blind reset
                    break;
                default:
                    break;
            }
        };

        window.addEventListener("keydown", handleKeyDown);
        return () => window.removeEventListener("keydown", handleKeyDown);
    }, [isFullscreen, fitToScreen, handleZoomIn, handleZoomOut]);

    // Cursor-anchored wheel zoom
    const handleWheel = (e) => {
        if (!isFullscreen || viewMode !== "preview") return;
        e.preventDefault();
        
        const zoomSensitivity = 0.001;
        const delta = -e.deltaY * zoomSensitivity;
        
        setCamera(prev => {
            // Smooth multiplicative zoom
            let newScale = prev.scale * Math.exp(delta);
            newScale = Math.min(Math.max(newScale, MIN_ZOOM), MAX_ZOOM);

            const container = fullscreenViewportRef.current;
            if (!container) return prev;
            
            const rect = container.getBoundingClientRect();
            const pointerX = e.clientX - rect.left;
            const pointerY = e.clientY - rect.top;

            // Math to keep the pointer stationary in world space
            const worldX = (pointerX - prev.x) / prev.scale;
            const worldY = (pointerY - prev.y) / prev.scale;

            const newX = pointerX - (worldX * newScale);
            const newY = pointerY - (worldY * newScale);

            return { x: newX, y: newY, scale: newScale };
        });
    };

    // Robust pointer panning
    const handlePointerDown = (e) => {
        if (e.button !== 0 && e.button !== 1) return; // Only left or middle click
        // Block drag if clicking toolbar or interactive nodes
        if (e.target.closest("button") || e.target.closest("a")) return;
        
        setIsDragging(true);
        dragStartRef.current = {
            x: e.clientX,
            y: e.clientY,
            tx: camera.x,
            ty: camera.y
        };
        
        if (e.target.setPointerCapture) {
            e.target.setPointerCapture(e.pointerId);
        }
    };

    const handlePointerMove = (e) => {
        if (!isDragging) return;
        
        const dx = e.clientX - dragStartRef.current.x;
        const dy = e.clientY - dragStartRef.current.y;
        
        setCamera(prev => ({
            ...prev,
            // 1:1 pixel pan. Do not multiply by scale here!
            x: dragStartRef.current.tx + dx,
            y: dragStartRef.current.ty + dy
        }));
    };

    const handlePointerUp = (e) => {
        if (!isDragging) return;
        setIsDragging(false);
        if (e.target.releasePointerCapture) {
            e.target.releasePointerCapture(e.pointerId);
        }
    };

    // Close handler reset
    const handleCloseFullscreen = () => {
        setIsFullscreen(false);
    };

    // Prevent default on container wheel to block scrolling natively
    useEffect(() => {
        const node = fullscreenViewportRef.current;
        if (!node) return;
        const preventWheel = (e) => e.preventDefault();
        node.addEventListener('wheel', preventWheel, { passive: false });
        return () => node.removeEventListener('wheel', preventWheel);
    }, [isFullscreen]);

    return (
        <div className="my-4 rounded-2xl overflow-hidden bg-[#0d0d12]/90 backdrop-blur-md shadow-[0_10px_35px_rgba(0,0,0,0.5)] font-sans text-[18px] transition-all duration-300">
            {/* Standard Header / Toolbar */}
            <div className="flex items-center justify-between px-5 py-3.5 bg-[#14141d]/80 text-theme-text-muted select-none">
                <div className="flex items-center gap-2.5">
                    <div className="p-1.5 rounded-lg bg-white/20 text-zinc-300">
                        <Network className="w-[18px] h-[18px]" />
                    </div>
                    <span className="font-semibold text-zinc-200 tracking-wide text-[18px]">
                        Architecture & Flow Diagram
                    </span>
                </div>

                <div className="flex items-center gap-1.5 sm:gap-2.5">
                    {/* Preview / Source Tab Switcher */}
                    <div className="flex items-center bg-theme-bg-primary/40 p-1 rounded-lg">
                        <button
                            onClick={() => setViewMode("preview")}
                            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[16.5px] font-medium transition-all ${
                                viewMode === "preview" ? "bg-white text-black shadow-sm" : "text-theme-text-muted hover:text-zinc-200"
                            }`}
                        >
                            <Eye className="w-4 h-4" />
                            <span>Preview</span>
                        </button>
                        <button
                            onClick={() => setViewMode("source")}
                            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[16.5px] font-medium transition-all ${
                                viewMode === "source" ? "bg-white text-black shadow-sm" : "text-theme-text-muted hover:text-zinc-200"
                            }`}
                        >
                            <Code className="w-4 h-4" />
                            <span>Source</span>
                        </button>
                    </div>

                    <button
                        onClick={handleCopy}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/[0.05] hover:bg-white/10 text-theme-text-secondary hover:text-theme-text-primary transition-all text-[18px] cursor-pointer"
                        title="Copy Mermaid source"
                    >
                        {copied ? (
                            <>
                                <Check className="w-3 h-3 text-[#3291FF]" />
                                <span className="text-[#3291FF] font-medium hidden sm:inline">Copied</span>
                            </>
                        ) : (
                            <>
                                <Copy className="w-3 h-3 text-theme-text-muted" />
                                <span className="hidden sm:inline">Copy</span>
                            </>
                        )}
                    </button>

                    {/* Fullscreen Expand Button */}
                    {!renderError && (
                        <button
                            onClick={() => {
                                setIsFullscreen(true);
                                hasInitializedFit.current = false; // Reset to force fit on open
                            }}
                            className="p-1 rounded-lg bg-white/[0.05] hover:bg-white/10 text-theme-text-muted hover:text-theme-text-primary transition-all cursor-pointer"
                            title="Expand Fullscreen"
                        >
                            <Maximize2 className="w-3.5 h-3.5" />
                        </button>
                    )}
                </div>
            </div>

            {/* Standard Content Display */}
            <div className="p-4 overflow-x-auto min-h-[140px] flex items-center justify-center relative bg-gradient-to-b from-[#0e0e14] to-[#0a0a0e]">
                {viewMode === "source" ? (
                    <pre className="w-full text-theme-text-secondary font-mono text-xs leading-relaxed p-3 bg-theme-bg-primary/40 rounded-xl overflow-x-auto selection:bg-white/30">
                        <code>{cleanCode}</code>
                    </pre>
                ) : renderError ? (
                    <div className="flex flex-col items-center justify-center p-6 text-center text-theme-text-muted space-y-2 max-w-md">
                        <AlertCircle className="w-7 h-7 text-red-400 opacity-80" />
                        <span className="font-semibold text-red-300 text-sm">
                            Diagram Rendering Error
                        </span>
                        <p className="text-xs text-red-400/80 mt-2 p-2 bg-red-500/10 rounded border border-red-500/20 max-w-full overflow-hidden text-ellipsis whitespace-nowrap" title={renderError}>
                            {renderError.toString()}
                        </p>
                        <div className="flex gap-2 pt-2">
                            <button
                                onClick={() => setViewMode("source")}
                                className="px-3 py-1.5 rounded-lg bg-white/20 hover:bg-white/30 text-zinc-300 text-xs font-semibold transition-all cursor-pointer"
                            >
                                View Source
                            </button>
                        </div>
                    </div>
                ) : (!isFullscreen && svgContent) ? (
                    <div
                        ref={normalContainerRef}
                        className="w-full flex justify-center items-center py-2 transition-all duration-300 [&>svg]:max-w-full [&>svg]:h-auto [&>svg]:rounded-lg"
                        dangerouslySetInnerHTML={{ __html: svgContent }}
                    />
                ) : !isFullscreen ? (
                    <div className="flex items-center gap-2 text-theme-text-disabled text-xs py-8">
                        <div className="w-4 h-4 border-2 border-white/40 border-t-purple-400 rounded-full animate-spin" />
                        <span>Rendering diagram...</span>
                    </div>
                ) : null}
            </div>

            {/* Advanced Fullscreen Modal View */}
            <AnimatePresence>
                {isFullscreen && (
                    <motion.div
                        initial={{ opacity: 0, scale: 0.98 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.98 }}
                        transition={{ duration: 0.15, ease: "easeOut" }}
                        className="fixed inset-0 z-[100] flex flex-col font-sans select-none"
                        style={{
                            // Premium Canvas Background
                            backgroundColor: "#08080b",
                            backgroundImage: "radial-gradient(rgba(255, 255, 255, 0.05) 1px, transparent 1px)",
                            backgroundSize: "24px 24px",
                            backgroundPosition: "center center"
                        }}
                    >
                        {/* Interactive Canvas Viewport */}
                        <div 
                            className={`flex-1 w-full h-full relative overflow-hidden ${isDragging ? 'cursor-grabbing' : 'cursor-grab'}`}
                            ref={fullscreenViewportRef}
                            onWheel={handleWheel}
                            onPointerDown={handlePointerDown}
                            onPointerMove={handlePointerMove}
                            onPointerUp={handlePointerUp}
                            onPointerCancel={handlePointerUp}
                            style={{ touchAction: "none" }} // Protect against mobile scrolling
                        >
                            {viewMode === "source" ? (
                                <div className="absolute inset-0 flex items-center justify-center p-8 sm:p-24 bg-[#0a0a0f] cursor-default" onPointerDown={e => e.stopPropagation()}>
                                    <pre className="w-full h-full max-w-5xl text-theme-text-secondary font-mono text-sm leading-relaxed p-6 bg-theme-bg-primary/60 rounded-2xl overflow-auto selection:bg-white/30">
                                        <code>{cleanCode}</code>
                                    </pre>
                                </div>
                            ) : svgContent ? (
                                <div
                                    className="absolute top-0 left-0 [&>svg]:max-w-none [&>svg]:h-auto"
                                    style={{
                                        // The Unified Camera Transform
                                        transform: `translate3d(${camera.x}px, ${camera.y}px, 0) scale(${camera.scale})`,
                                        transformOrigin: "0 0",
                                        willChange: "transform",
                                        pointerEvents: "none", // Let viewport catch events
                                    }}
                                    // Pointer events are re-enabled inside SVG to allow interacting with nodes if mermaid supports it
                                    dangerouslySetInnerHTML={{ __html: `<div style="pointer-events: auto;">${svgContent}</div>` }}
                                />
                            ) : renderError ? (
                                <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center text-theme-text-muted space-y-4 cursor-default">
                                    <AlertCircle className="w-12 h-12 text-red-400 opacity-80" />
                                    <span className="font-semibold text-red-300 text-lg">Diagram Rendering Error</span>
                                    <p className="text-sm text-red-400/80 p-4 bg-red-500/10 rounded-xl border border-red-500/20 max-w-2xl">{renderError.toString()}</p>
                                </div>
                            ) : null}
                        </div>
                        
                        {/* Premium Floating Toolbar (Bottom Center) */}
                        <div className="absolute bottom-8 left-1/2 -translate-x-1/2 z-10 flex items-center gap-2 px-3 py-2 bg-[#12121a]/85 backdrop-blur-xl rounded-2xl shadow-[0_20px_50px_rgba(0,0,0,0.5)]">
                            {/* Zoom Controls */}
                            {viewMode === "preview" && (
                                <div className="flex items-center gap-1 border-r border-theme-border-primary/10 pr-2">
                                    <button onClick={handleZoomOut} className="p-2 rounded-xl hover:bg-white/10 text-theme-text-secondary transition-colors" title="Zoom Out (-)" aria-label="Zoom out"><ZoomOut className="w-4 h-4" /></button>
                                    <span className="w-12 text-center text-[11px] font-mono text-theme-text-secondary font-medium">{Math.round(camera.scale * 100)}%</span>
                                    <button onClick={handleZoomIn} className="p-2 rounded-xl hover:bg-white/10 text-theme-text-secondary transition-colors" title="Zoom In (+)" aria-label="Zoom in"><ZoomIn className="w-4 h-4" /></button>
                                </div>
                            )}

                            {viewMode === "preview" && (
                                <div className="flex items-center gap-1 border-r border-theme-border-primary/10 pr-2 pl-1">
                                    <button onClick={fitToScreen} className="p-2 rounded-xl hover:bg-white/10 text-theme-text-secondary transition-colors" title="Fit to Screen (0)" aria-label="Fit to screen"><Target className="w-4 h-4" /></button>
                                </div>
                            )}

                            {/* Source/Diagram Toggle */}
                            <div className="flex items-center gap-1 pl-1">
                                <button
                                    onClick={() => setViewMode(viewMode === "preview" ? "source" : "preview")}
                                    className="flex items-center gap-2 px-3 py-1.5 rounded-xl hover:bg-white/10 text-theme-text-secondary transition-colors"
                                    aria-label={viewMode === "preview" ? "View source code" : "View diagram"}
                                >
                                    {viewMode === "preview" ? <Code className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                                    <span className="text-[11px] font-semibold">{viewMode === "preview" ? "Source" : "Diagram"}</span>
                                </button>
                                
                                <button
                                    onClick={handleCopy}
                                    className="flex items-center gap-2 px-3 py-1.5 rounded-xl hover:bg-white/10 text-theme-text-secondary transition-colors"
                                    aria-label="Copy Mermaid code"
                                >
                                    {copied ? <Check className="w-4 h-4 text-[#3291FF]" /> : <Copy className="w-4 h-4" />}
                                    <span className="text-[11px] font-semibold text-[#3291FF]">{copied ? "Copied" : "Copy"}</span>
                                </button>
                            </div>

                            {/* Close */}
                            <div className="pl-2 border-l border-theme-border-primary/10">
                                <button onClick={handleCloseFullscreen} className="p-2 rounded-xl bg-red-500/10 hover:bg-red-500/20 text-red-400 transition-colors" title="Exit Fullscreen (Esc)" aria-label="Close fullscreen">
                                    <X className="w-4 h-4" />
                                </button>
                            </div>
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
}
