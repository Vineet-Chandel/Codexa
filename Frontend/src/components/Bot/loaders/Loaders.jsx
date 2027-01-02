import React, { useState, useEffect } from 'react';

const DEFAULT_STAGES = [
    "CodeSarthi is thinking...",
    "Analyzing the request...",
    "Inspecting relevant context...",
    "Comparing engineering patterns...",
    "Evaluating logic & edge cases...",
    "Synthesizing findings...",
    "Preparing response..."
];

/**
 * ShastraThinkingLoader — Gemini-style 3-dot triangular organic reasoning loader.
 * Features:
 * - Pure 60fps GPU-accelerated CSS transforms (translate3d/scale/opacity).
 * - Continuous triangular morphing motion (separate -> compress -> triangle -> invert -> expand).
 * - Staggered micro-timing for organic living feel.
 * - Smoothly transitioning multi-action status messages.
 * - 100% independent visual loop that NEVER freezes during slow network/API calls or streaming.
 * - Full prefers-reduced-motion accessibility support.
 */
export const ShastraThinking = ({ stages = DEFAULT_STAGES, customStatus }) => {
    const [stageIndex, setStageIndex] = useState(0);
    const [isFading, setIsFading] = useState(false);

    useEffect(() => {
        if (customStatus) return;

        const interval = setInterval(() => {
            setIsFading(true);
            setTimeout(() => {
                setStageIndex((prev) => (prev + 1) % stages.length);
                setIsFading(false);
            }, 300);
        }, 3200);

        return () => clearInterval(interval);
    }, [stages, customStatus]);

    const currentText = customStatus || stages[stageIndex];

    return (
        <div
            className="Codexa-thinking-container flex items-center gap-3.5 py-2 select-none"
            role="status"
            aria-live="polite"
            aria-label={currentText}
        >
            {/* Embedded GPU-accelerated CSS Keyframes */}
            <style>{`
                @keyframes Codexa-dot-1 {
                    0% {
                        transform: translate3d(-10px, 0px, 0) scale(1);
                        opacity: 0.85;
                    }
                    18% {
                        transform: translate3d(-4px, -2px, 0) scale(0.9);
                        opacity: 0.95;
                    }
                    36% {
                        transform: translate3d(0px, -7px, 0) scale(1.18);
                        opacity: 1;
                        filter: drop-shadow(0 0 6px rgba(255, 255, 255, 0.7));
                    }
                    54% {
                        transform: translate3d(0px, 0px, 0) scale(0.8);
                        opacity: 0.75;
                    }
                    72% {
                        transform: translate3d(-7px, 5px, 0) scale(1.05);
                        opacity: 0.95;
                    }
                    88% {
                        transform: translate3d(-5px, 2px, 0) scale(0.92);
                        opacity: 0.9;
                    }
                    100% {
                        transform: translate3d(-10px, 0px, 0) scale(1);
                        opacity: 0.85;
                    }
                }

                @keyframes Codexa-dot-2 {
                    0% {
                        transform: translate3d(0px, 0px, 0) scale(1.1);
                        opacity: 1;
                    }
                    18% {
                        transform: translate3d(2px, 2px, 0) scale(0.95);
                        opacity: 0.9;
                    }
                    36% {
                        transform: translate3d(-7px, 5px, 0) scale(1.05);
                        opacity: 0.95;
                    }
                    54% {
                        transform: translate3d(0px, 0px, 0) scale(0.8);
                        opacity: 0.75;
                    }
                    72% {
                        transform: translate3d(0px, -7px, 0) scale(1.18);
                        opacity: 1;
                        filter: drop-shadow(0 0 6px rgba(255, 255, 255, 0.7));
                    }
                    88% {
                        transform: translate3d(3px, -2px, 0) scale(0.95);
                        opacity: 0.9;
                    }
                    100% {
                        transform: translate3d(0px, 0px, 0) scale(1.1);
                        opacity: 1;
                    }
                }

                @keyframes Codexa-dot-3 {
                    0% {
                        transform: translate3d(10px, 0px, 0) scale(1);
                        opacity: 0.85;
                    }
                    18% {
                        transform: translate3d(4px, -1px, 0) scale(0.9);
                        opacity: 0.95;
                    }
                    36% {
                        transform: translate3d(7px, 5px, 0) scale(1.05);
                        opacity: 0.95;
                    }
                    54% {
                        transform: translate3d(0px, 0px, 0) scale(0.8);
                        opacity: 0.75;
                    }
                    72% {
                        transform: translate3d(7px, 5px, 0) scale(1.05);
                        opacity: 0.95;
                    }
                    88% {
                        transform: translate3d(5px, 2px, 0) scale(0.92);
                        opacity: 0.9;
                    }
                    100% {
                        transform: translate3d(10px, 0px, 0) scale(1);
                        opacity: 0.85;
                    }
                }

                .Codexa-dot-item-1 {
                    animation: Codexa-dot-1 3.2s cubic-bezier(0.45, 0.05, 0.55, 0.95) infinite;
                    will-change: transform, opacity;
                }

                .Codexa-dot-item-2 {
                    animation: Codexa-dot-2 3.2s cubic-bezier(0.45, 0.05, 0.55, 0.95) infinite;
                    animation-delay: 0.12s;
                    will-change: transform, opacity;
                }

                .Codexa-dot-item-3 {
                    animation: Codexa-dot-3 3.2s cubic-bezier(0.45, 0.05, 0.55, 0.95) infinite;
                    animation-delay: 0.24s;
                    will-change: transform, opacity;
                }

                @media (prefers-reduced-motion: reduce) {
                    .Codexa-dot-item-1,
                    .Codexa-dot-item-2,
                    .Codexa-dot-item-3 {
                        animation: none !important;
                        opacity: 0.9 !important;
                        transform: none !important;
                    }
                }
            `}</style>

            {/* 3-Dot Motion Stage */}
            <div className="relative w-8 h-6 flex items-center justify-center shrink-0">
                {/* Ambient Soft Glow Behind Dots */}
                <div className="absolute inset-0 bg-gradient-to-r from-white/20 via-white/20 to-[#0070F3]/20 rounded-full blur-md opacity-70 pointer-events-none animate-pulse" />

                {/* Dot 1: Left / Top Apex */}
                <div
                    className="Codexa-dot-item-1 absolute w-1.5 h-1.5 rounded-full bg-gradient-to-tr from-zinc-300 to-zinc-300 shadow-[0_0_8px_rgba(255, 255, 255,0.7)]"
                />

                {/* Dot 2: Center / Bottom-Left */}
                <div
                    className="Codexa-dot-item-2 absolute w-1.5 h-1.5 rounded-full bg-gradient-to-tr from-zinc-300 to-[#3291FF] shadow-[0_0_8px_rgba(255, 255, 255,0.7)]"
                />

                {/* Dot 3: Right / Bottom-Right */}
                <div
                    className="Codexa-dot-item-3 absolute w-1.5 h-1.5 rounded-full bg-gradient-to-tr from-zinc-300 via-[#3291FF] to-zinc-300 shadow-[0_0_8px_rgba(236,72,153,0.7)]"
                />
            </div>

            {/* Dynamic Status Text with Smooth Fade/Slide */}
            <div className="flex items-center gap-2 min-w-0">
                <span
                    className={`text-[13px] font-medium tracking-wide bg-gradient-to-r from-zinc-200 via-zinc-200 to-zinc-300 bg-clip-text text-transparent transition-all duration-300 transform ${isFading ? 'opacity-0 -translate-y-1' : 'opacity-100 translate-y-0'
                        }`}
                >
                    {currentText}
                </span>
            </div>
        </div>
    );
};

export const ShastraThinkingLoader = ShastraThinking;

export const CodexaAudioLoader = () => {
    return (
        <div className="flex items-center gap-1 h-3">
            {[0, 1, 2, 3].map((i) => (
                <div
                    key={i}
                    style={{
                        animation: `Codexa-audio-wave 0.8s ease-in-out infinite alternate`,
                        animationDelay: `${i * 0.15}s`
                    }}
                    className="w-0.5 h-full bg-zinc-300 rounded-full"
                />
            ))}
            <style>{`
                @keyframes Codexa-audio-wave {
                    0% { transform: scaleY(0.4); }
                    100% { transform: scaleY(1); }
                }
            `}</style>
        </div>
    );
};

export const CodexaSkeleton = () => {
    return (
        <div className="space-y-3 w-full max-w-lg mt-2">
            <div className="h-4 bg-theme-border-primary/5 rounded-md w-3/4 animate-pulse" />
            <div className="h-4 bg-theme-border-primary/5 rounded-md w-full animate-pulse" />
            <div className="h-4 bg-theme-border-primary/5 rounded-md w-5/6 animate-pulse" />
        </div>
    );
};

export default ShastraThinking;
