import React from 'react';
import { motion } from 'framer-motion';

const ShastraIntelligenceSection = () => {
  return (
    <section id="shastra" className="py-36 px-4 w-full text-center relative select-none">
      {/* Background Section Index Number */}
      <div className="absolute top-10 right-8 text-[120px] font-black text-theme-text-primary/[0.02] font-mono select-none pointer-events-none">
        06
      </div>

      {/* Atmospheric Focus Glow */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[500px] h-[300px] bg-white/15 rounded-full blur-[160px] pointer-events-none" />

      <div className="text-xs font-mono text-[#3291FF] uppercase tracking-[0.3em] mb-6">
        INTELLIGENCE LAYER
      </div>

      {/* Shastra Hero Title */}
      <h2 className="text-6xl sm:text-8xl lg:text-9xl font-black text-transparent bg-clip-text bg-gradient-to-b from-white via-zinc-200 to-zinc-600 tracking-tighter mb-8">
        SHASTRA
      </h2>

      <p className="text-xl sm:text-3xl font-light text-theme-text-secondary max-w-3xl mx-auto leading-relaxed mb-16">
        It doesn't just count commits. <span className="text-theme-text-primary font-medium">It understands what changed.</span>
      </p>

      {/* Convergence Architecture Flow */}
      <div className="flex flex-wrap items-center justify-center gap-4 sm:gap-8 font-mono text-xs text-theme-text-disabled my-12">
        <span>COMMITS</span>
        <span>•</span>
        <span>DIFFS</span>
        <span>•</span>
        <span className="px-3 py-1 bg-[#0070F3]/10 text-[#3291FF] rounded-full font-bold">SHASTRA AI</span>
        <span>•</span>
        <span>ISSUES</span>
        <span>•</span>
        <span>EVIDENCE</span>
      </div>

      {/* Meaning > Count Typographic Moment */}
      <div className="my-20 max-w-3xl mx-auto">
        <h3 className="text-4xl sm:text-6xl lg:text-7xl font-black text-theme-text-primary tracking-tight mb-6">
          Meaning <span className="text-[#3291FF]">&gt;</span> Count
        </h3>
        <p className="text-base sm:text-lg text-theme-text-muted font-light leading-relaxed max-w-2xl mx-auto">
          A developer can make ten commits without solving the problem. Another developer can solve it in one meaningful change. CodeSarthi measures the difference.
        </p>
      </div>
    </section>
  );
};

export default ShastraIntelligenceSection;
