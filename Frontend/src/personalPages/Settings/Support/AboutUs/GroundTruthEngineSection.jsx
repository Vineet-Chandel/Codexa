import React from 'react';
import { motion } from 'framer-motion';

const GroundTruthEngineSection = () => {
  return (
    <section id="ground-truth-engine" className="py-36 px-4 w-full text-center relative select-none">
      {/* Background Section Index Number */}
      <div className="absolute top-10 right-8 text-[120px] font-black text-theme-text-primary/[0.02] font-mono select-none pointer-events-none">
        07
      </div>

      {/* Atmospheric Soft Light */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[350px] bg-[#0070F3]/20 rounded-full blur-[160px] pointer-events-none" />

      <div className="text-xs font-mono text-[#3291FF] uppercase tracking-[0.3em] mb-6">
        ENGINEERING SOURCE OF TRUTH
      </div>

      {/* Ground Truth Climax Title */}
      <h2 className="text-5xl sm:text-7xl lg:text-9xl font-black text-theme-text-primary tracking-tight leading-none mb-8">
        GROUND TRUTH.
      </h2>

      {/* 4-Stage Convergence Flow */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-6 my-16 max-w-4xl mx-auto font-mono text-xs text-left">
        <div className="p-4 bg-gradient-to-b from-white/[0.04] to-transparent rounded-xl">
          <div className="text-theme-text-disabled mb-1">01 — INTENT</div>
          <div className="text-theme-text-primary font-bold text-sm mb-1">What was planned</div>
          <p className="text-theme-text-disabled text-[11px]">Documented issues on board</p>
        </div>

        <div className="p-4 bg-gradient-to-b from-white/[0.04] to-transparent rounded-xl">
          <div className="text-theme-text-disabled mb-1">02 — CLAIM</div>
          <div className="text-theme-text-primary font-bold text-sm mb-1">What was claimed</div>
          <p className="text-theme-text-disabled text-[11px]">Assigned tasks & contracts</p>
        </div>

        <div className="p-4 bg-gradient-to-b from-white/[0.04] to-transparent rounded-xl">
          <div className="text-theme-text-disabled mb-1">03 — REALITY</div>
          <div className="text-theme-text-primary font-bold text-sm mb-1">What was changed</div>
          <p className="text-theme-text-disabled text-[11px]">Git commits & pushed diffs</p>
        </div>

        <div className="p-4 bg-gradient-to-b from-[#0070F3]/[0.08] to-transparent rounded-xl">
          <div className="text-[#3291FF] mb-1">04 — VERIFIED</div>
          <div className="text-[#3291FF] font-bold text-sm mb-1">Actually completed</div>
          <p className="text-[#3291FF]/70 text-[11px]">Shastra semantic proof</p>
        </div>
      </div>

      {/* Core Summary Callout */}
      <div className="max-w-2xl mx-auto space-y-3 font-light text-xl sm:text-2xl text-theme-text-secondary">
        <p>The issue says what should happen.</p>
        <p>The code shows what happened.</p>
        <p className="text-theme-text-primary font-bold pt-2">CodeSarthi connects the two.</p>
      </div>
    </section>
  );
};

export default GroundTruthEngineSection;
