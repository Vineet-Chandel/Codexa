import React from 'react';
import { motion } from 'framer-motion';

const visions = [
  "MULTI-REPOSITORY INTELLIGENCE",
  "DEEP SEMANTIC AST ANALYSIS",
  "DIFF-BACKED VELOCITY METRICS",
  "AUTOMATED CONTRACT VERIFICATION",
  "GROUND TRUTH EXECUTIVE REPORTING"
];

const TodayAndBeyondSection = () => {
  return (
    <section id="ecosystem-future" className="py-32 px-4 w-full text-center relative select-none">
      {/* Background Section Index Number */}
      <div className="absolute top-10 right-8 text-[120px] font-black text-theme-text-primary/[0.02] font-mono select-none pointer-events-none">
        08
      </div>

      <div className="text-xs font-mono text-theme-text-disabled uppercase tracking-[0.3em] mb-6">
        2026 AND BEYOND
      </div>

      <h2 className="text-4xl sm:text-6xl font-black text-theme-text-primary tracking-tight leading-tight max-w-4xl mx-auto mb-8">
        We're Just Getting Started.
      </h2>

      <p className="text-lg sm:text-xl text-theme-text-muted max-w-2xl mx-auto leading-relaxed font-light mb-16">
        CodeSarthi is continuing toward one singular standard: to become the most reliable source of truth for what engineering teams are actually building.
      </p>

      {/* Floating Vision Horizon (Borderless, Typographic) */}
      <div className="flex flex-wrap items-center justify-center gap-4 sm:gap-6 max-w-3xl mx-auto font-mono text-xs text-theme-text-muted my-12">
        {visions.map((v, i) => (
          <div key={v} className="flex items-center gap-3 group hover:text-theme-text-primary transition-colors cursor-default">
            <span className="w-1.5 h-1.5 rounded-full bg-[#0070F3]/80" />
            <span>{v}</span>
            {i < visions.length - 1 && <span className="text-zinc-700 hidden sm:inline">•</span>}
          </div>
        ))}
      </div>

      <div className="max-w-xl mx-auto mt-16 text-sm font-light text-theme-text-muted italic">
        "The future of project management isn't just knowing what your team says they are doing. It's understanding what they actually built."
      </div>
    </section>
  );
};

export default TodayAndBeyondSection;
