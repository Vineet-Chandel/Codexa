import React from 'react';
import { motion } from 'framer-motion';

const AboutHero = () => {
  return (
    <section id="hero" className="relative min-h-[92vh] flex flex-col justify-center items-center text-center px-4 py-20 overflow-hidden">
      {/* Background Code Fragments */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden select-none opacity-[0.04] font-mono text-xs text-[#3291FF]">
        <div className="absolute top-12 left-10">const issue = project.getActiveIssue(#142);</div>
        <div className="absolute top-1/3 right-16">const commits = await repository.fetchDiffs(branch);</div>
        <div className="absolute bottom-24 left-1/4">const evidence = Shastra.verifySemanticContract(commits, issue);</div>
      </div>

      {/* Atmospheric Soft Light */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[700px] h-[400px] bg-gradient-to-tr from-[#0060DF]/10 via-blue-900/10 to-transparent rounded-full blur-[160px] pointer-events-none -z-10" />

      {/* Subtle Eyebrow */}
      <motion.div
        initial={{ opacity: 0, y: -8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.8 }}
        className="text-[11px] font-mono tracking-[0.3em] text-theme-text-disabled uppercase mb-8"
      >
        THE STORY OF CODESARTHI
      </motion.div>

      {/* Giant Cinematic Headline */}
      <motion.h1
        initial={{ opacity: 0, y: 25 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.9, delay: 0.15 }}
        className="text-5xl sm:text-7xl lg:text-8xl font-black text-theme-text-primary tracking-tight leading-[1.02] max-w-5xl mb-8"
      >
        The CodeSarthi <br />
        <span className="text-transparent bg-clip-text bg-gradient-to-r from-white via-zinc-200 to-zinc-500">
          Story.
        </span>
      </motion.h1>

      {/* Primary Provocation */}
      <motion.p
        initial={{ opacity: 0, y: 25 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.9, delay: 0.3 }}
        className="text-xl sm:text-2xl lg:text-3xl font-medium text-theme-text-secondary max-w-3xl leading-relaxed mb-6"
      >
        What if your project management could actually <span className="text-[#3291FF] font-semibold">understand your code</span>?
      </motion.p>

      {/* Narrative Intro */}
      <motion.p
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.9, delay: 0.45 }}
        className="text-sm sm:text-base text-theme-text-disabled max-w-2xl leading-relaxed mb-16"
      >
        CodeSarthi started with a simple question: how do you know what a development team is actually building—not just what their project board says they are building?
      </motion.p>

      {/* Animated Constellation Network Transition */}
      <motion.div
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 1.2, delay: 0.6 }}
        className="w-full max-w-2xl flex flex-col items-center select-none"
      >
        {/* Constellation Nodes */}
        <div className="flex items-center justify-between w-full max-w-md px-4 font-mono text-[11px] text-theme-text-disabled tracking-wider">
          <span className="text-theme-text-secondary font-bold">PROJECT</span>
          <span className="text-theme-text-disabled">───●───</span>
          <span className="text-theme-text-secondary font-bold">ISSUE</span>
          <span className="text-theme-text-disabled">───●───</span>
          <span className="text-[#3291FF] font-bold">GIT COMMIT</span>
          <span className="text-theme-text-disabled">───●───</span>
          <span className="text-[#3291FF] font-bold">GROUND TRUTH</span>
        </div>

        {/* Central Luminous Ray downward */}
        <div className="w-[1px] h-20 bg-gradient-to-b from-[#0070F3]/60 via-[#0070F3]/20 to-transparent my-6" />
      </motion.div>

      {/* Scroll indicator */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 1.2, duration: 1 }}
        className="text-[11px] font-mono tracking-widest text-zinc-600 uppercase flex items-center gap-2"
      >
        <span>SCROLL TO UNRAVEL THE STORY</span>
        <span className="animate-pulse text-[#3291FF]">↓</span>
      </motion.div>
    </section>
  );
};

export default AboutHero;
