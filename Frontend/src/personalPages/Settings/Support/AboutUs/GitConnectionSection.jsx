import React from 'react';
import { motion } from 'framer-motion';

const GitConnectionSection = () => {
  return (
    <section id="git-connection" className="py-32 px-4 w-full relative">
      {/* Background Section Index Number */}
      <div className="absolute top-10 right-8 text-[120px] font-black text-theme-text-primary/[0.02] font-mono select-none pointer-events-none">
        04
      </div>

      <div className="text-xs font-mono text-theme-text-disabled uppercase tracking-[0.3em] mb-4">
        GIT INTEGRATION
      </div>

      <h2 className="text-4xl sm:text-6xl font-black text-theme-text-primary tracking-tight leading-tight max-w-4xl mb-8">
        The Project Meets the Repository.
      </h2>

      <p className="text-lg sm:text-xl text-theme-text-muted max-w-3xl leading-relaxed font-light mb-16">
        Projects can now be associated with their actual codebases, allowing CodeSarthi to look beyond what developers <span className="text-zinc-200 font-normal">say</span> they completed and start examining what they <span className="text-[#3291FF] font-semibold">actually pushed</span>.
      </p>

      {/* Living Git Graph Visual (Thin Luminous Vector Paths) */}
      <div className="my-16 flex flex-col items-center justify-center font-mono select-none">
        {/* Main Branch Line */}
        <div className="flex items-center gap-3 text-xs text-theme-text-muted">
          <span className="w-2 h-2 rounded-full bg-[#0070F3] shadow-[0_0_8px_rgba(6,182,212,0.8)]" />
          <span className="text-theme-text-primary font-bold">branch: main</span>
          <span className="text-zinc-600">─────────────────────────</span>
        </div>

        {/* Branching SVG Tree */}
        <svg className="w-48 h-20 text-[#3291FF]/60 my-1" viewBox="0 0 160 80" fill="none">
          <path d="M20 0 V40 C20 60 50 70 80 70 H150" stroke="currentColor" strokeWidth="1.5" strokeDasharray="3 3" />
          <circle cx="20" cy="0" r="3" fill="#0070F3" />
          <circle cx="80" cy="70" r="3" fill="#0070F3" />
          <circle cx="140" cy="70" r="3" fill="#0070F3" />
        </svg>

        {/* Feature Branch & Commits */}
        <div className="flex flex-col sm:flex-row items-center gap-6 text-xs text-theme-text-secondary">
          <span className="text-[#3291FF] font-bold">branch: feat/authentication</span>
          <span className="text-zinc-600 hidden sm:inline">•</span>
          <span className="text-theme-text-muted">linked to <strong className="text-theme-text-primary">Issue #142</strong></span>
          <span className="text-zinc-600 hidden sm:inline">•</span>
          <div className="flex items-center gap-2 text-[#3291FF]">
            <span>commit a82f91</span>
            <span className="text-zinc-600">→</span>
            <span>commit 9bf31e</span>
          </div>
        </div>
      </div>

      <div className="text-center max-w-xl mx-auto mt-16">
        <p className="text-base sm:text-lg font-medium text-theme-text-secondary">
          Commits become an irreplaceable source of truth.
        </p>
      </div>
    </section>
  );
};

export default GitConnectionSection;
