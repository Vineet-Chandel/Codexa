import React from 'react';
import { motion } from 'framer-motion';

const TheQuestionSection = () => {
  return (
    <section id="the-question" className="py-32 px-4 w-full relative">
      {/* Background Section Index Number */}
      <div className="absolute top-10 right-8 text-[120px] font-black text-theme-text-primary/[0.02] font-mono select-none pointer-events-none">
        01
      </div>

      {/* Major Editorial Provocation */}
      <div className="max-w-4xl mb-24">
        <p className="text-2xl sm:text-4xl lg:text-5xl font-light text-theme-text-muted leading-tight mb-4">
          A project board can tell you something was marked <span className="text-zinc-200 font-semibold underline decoration-zinc-700 underline-offset-8">Done</span>.
        </p>
        <p className="text-3xl sm:text-5xl lg:text-6xl font-black text-theme-text-primary leading-tight">
          But can it tell you what <span className="text-transparent bg-clip-text bg-gradient-to-r from-[#3291FF] to-[#3291FF]">actually happened</span> in the code?
        </p>
      </div>

      {/* Floating System Visual Metaphor (Borderless) */}
      <div className="flex flex-col items-center justify-center my-12 max-w-2xl mx-auto font-mono">
        {/* Project Intent Fragment */}
        <motion.div
          whileHover={{ y: -2 }}
          className="w-full p-6 bg-gradient-to-b from-white/[0.04] to-transparent rounded-2xl backdrop-blur-md"
        >
          <div className="flex justify-between items-center text-xs text-theme-text-disabled mb-2">
            <span>PROJECT BOARD INTENT</span>
            <span className="text-rose-400 font-bold">UNVERIFIED CLAIM</span>
          </div>
          <div className="text-lg font-bold text-theme-text-primary mb-1">Issue #142 — Implement Authentication Flow</div>
          <div className="text-xs text-theme-text-muted">Assigned: Ankit Sharma • Status: <span className="text-[#3291FF] font-bold">Done ✓</span></div>
        </motion.div>

        {/* Luminous Connector extending down */}
        <div className="flex flex-col items-center my-2">
          <div className="w-[1px] h-12 bg-gradient-to-b from-white/30 via-[#0070F3] to-[#0070F3]" />
          <div className="w-2 h-2 rounded-full bg-[#0070F3] shadow-[0_0_10px_rgba(6,182,212,0.8)]" />
          <div className="w-[1px] h-12 bg-gradient-to-b from-[#0070F3] to-[#0070F3]" />
        </div>

        {/* Code Reality Fragment */}
        <motion.div
          whileHover={{ y: -2 }}
          className="w-full p-6 bg-gradient-to-b from-[#0070F3]/[0.06] to-transparent rounded-2xl backdrop-blur-md"
        >
          <div className="flex justify-between items-center text-xs text-theme-text-disabled mb-2">
            <span>REPOSITORY REALITY</span>
            <span className="text-[#3291FF] font-bold">GROUND TRUTH SIGNAL</span>
          </div>
          <div className="text-lg font-bold text-theme-text-primary mb-1">commit a82f91c — JWT auth & refresh token rotation</div>
          <div className="text-xs text-theme-text-muted">
            17 files changed • <span className="text-[#3291FF]">+421</span> / <span className="text-rose-400">-182</span> lines
          </div>
        </motion.div>
      </div>

      {/* Editorial Concluding Note */}
      <div className="mt-16 text-center max-w-xl mx-auto">
        <p className="text-sm text-theme-text-muted font-mono">
          CodeSarthi was born to bridge this exact void between the ticket and the commit.
        </p>
      </div>
    </section>
  );
};

export default TheQuestionSection;
