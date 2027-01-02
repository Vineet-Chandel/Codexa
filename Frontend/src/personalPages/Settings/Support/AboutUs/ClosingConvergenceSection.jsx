import React from 'react';
import { motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';

const ClosingConvergenceSection = () => {
  const navigate = useNavigate();

  return (
    <section id="closing" className="py-44 px-4 w-full text-center relative select-none">
      {/* Central Singularity Glow */}
      <motion.div
        initial={{ scale: 0.8, opacity: 0 }}
        whileInView={{ scale: 1, opacity: 1 }}
        viewport={{ once: true }}
        transition={{ duration: 1 }}
        className="w-20 h-20 mx-auto rounded-full bg-gradient-to-tr from-[#0070F3]/20 via-blue-500/20 to-white/20 flex items-center justify-center mb-10 shadow-[0_0_60px_rgba(6,182,212,0.3)]"
      >
        <img
          src="https://res.cloudinary.com/dggoaxqxl/image/upload/v1776693732/image_wxefat.png"
          alt="CodeSarthi Logo"
          className="w-12 h-12 object-contain rounded-full"
        />
      </motion.div>

      {/* CodeSarthi Wordmark */}
      <h2 className="text-5xl sm:text-7xl lg:text-9xl font-black text-theme-text-primary tracking-tight leading-none mb-8">
        CodeSarthi
      </h2>

      <p className="text-2xl sm:text-3xl font-light text-theme-text-secondary max-w-2xl mx-auto leading-relaxed mb-6">
        Where your project meets your code.
      </p>

      {/* Manifesto */}
      <div className="space-y-2 text-sm sm:text-base text-theme-text-disabled font-mono max-w-lg mx-auto mb-16 leading-relaxed">
        <p>Because software teams don't just manage tickets.</p>
        <p className="text-theme-text-secondary font-bold">They build software.</p>
        <p>And CodeSarthi was built to understand both.</p>
      </div>

      {/* Editorial Text Interactions */}
      <div className="flex flex-wrap items-center justify-center gap-10 font-mono text-xs sm:text-sm">
        <button
          onClick={() => navigate('/app/dashboard')}
          className="text-theme-text-primary hover:text-[#3291FF] transition-colors flex items-center gap-2 group cursor-pointer"
        >
          <span className="underline decoration-white/20 underline-offset-8 group-hover:decoration-[#0070F3]">
            Explore Dashboard
          </span>
          <span className="group-hover:translate-x-1 transition-transform">→</span>
        </button>

        <span className="text-zinc-700 hidden sm:inline">•</span>

        <button
          onClick={() => navigate('/app/projects')}
          className="text-theme-text-muted hover:text-theme-text-primary transition-colors flex items-center gap-2 group cursor-pointer"
        >
          <span className="underline decoration-white/10 underline-offset-8 group-hover:decoration-white">
            Open Projects
          </span>
          <span className="group-hover:translate-x-1 transition-transform">→</span>
        </button>
      </div>
    </section>
  );
};

export default ClosingConvergenceSection;
