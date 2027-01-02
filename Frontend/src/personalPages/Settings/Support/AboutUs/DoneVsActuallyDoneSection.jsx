import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { CheckCircle2, ShieldCheck, AlertCircle, Quote } from 'lucide-react';

const DoneVsActuallyDoneSection = () => {
  const [stage, setStage] = useState("ACTUALLY DONE");

  return (
    <section id="done-vs-actually-done" className="py-20 px-4 max-w-5xl mx-auto">
      <div className="border-t border-white/[0.08] pt-16">
        <div className="text-xs font-mono text-[#3291FF] tracking-widest uppercase mb-3">
          06 — "DONE" VS "ACTUALLY DONE"
        </div>
        <h2 className="text-3xl sm:text-4xl lg:text-5xl font-black text-theme-text-primary mb-6 leading-tight max-w-3xl">
          From Subjective Claims to Verified Reality
        </h2>
        <p className="text-sm sm:text-base text-theme-text-secondary max-w-3xl leading-relaxed mb-10">
          CodeSarthi evolved beyond traditional issue tracking. Instead of treating a checkbox as proof of completion, CodeSarthi evaluates completion claims against verifiable Git diffs, contracts, and repository activity.
        </p>

        {/* Big Split Screen Contrast */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch mb-10">
          {/* Left: Marked Done */}
          <div className="p-7 rounded-3xl bg-zinc-950/80 border border-white/[0.08] flex flex-col justify-between">
            <div>
              <div className="text-xs font-mono text-theme-text-disabled uppercase tracking-widest mb-3 flex items-center gap-1.5">
                <AlertCircle className="w-3.5 h-3.5 text-theme-text-muted" />
                CONVENTIONAL JIRA / TRELLO
              </div>
              <div className="text-xl font-bold text-theme-text-primary mb-1">Issue #142: Implement Authentication</div>
              <p className="text-xs text-theme-text-muted mb-6">Claimed by assignee.</p>

              <div className="p-4 rounded-2xl bg-white/[0.02] border border-white/[0.06] text-center">
                <div className="text-xs text-theme-text-disabled font-mono mb-1">CURRENT STATUS</div>
                <div className="text-2xl font-black text-rose-300 flex items-center justify-center gap-2">
                  <CheckCircle2 className="w-6 h-6 text-rose-400" />
                  DONE
                </div>
                <div className="text-[11px] text-theme-text-disabled mt-2 font-mono">0 commits verified • 0 diffs inspected</div>
              </div>
            </div>
            <div className="text-xs text-theme-text-disabled italic mt-6">
              Anyone can drag a card to "Done". That does not mean the code was shipped.
            </div>
          </div>

          {/* Right: Actually Done with Evidence */}
          <div className="p-7 rounded-3xl bg-gradient-to-br from-[#0060DF]/30 to-black border border-[#0070F3]/30 shadow-2xl flex flex-col justify-between">
            <div>
              <div className="text-xs font-mono text-[#3291FF] uppercase tracking-widest mb-3 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-[#3291FF]" />
                CODESARTHI GROUND TRUTH
              </div>
              <div className="text-xl font-bold text-theme-text-primary mb-1">Issue #142: Verification Contract</div>
              <p className="text-xs text-theme-text-secondary mb-6">Matched against repository commits.</p>

              <div className="p-4 rounded-2xl bg-[#0070F3]/10 border border-[#0070F3]/30 text-center">
                <div className="text-xs text-[#3291FF] font-mono mb-1">ENGINEERING VERIFICATION</div>
                <div className="text-2xl font-black text-[#3291FF] flex items-center justify-center gap-2">
                  <ShieldCheck className="w-6 h-6 text-[#3291FF]" />
                  {stage}
                </div>
                <div className="text-[11px] text-[#3291FF]/80 mt-2 font-mono">
                  3 Commits • 17 Files • +421 / -182 • Shastra Approved
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between mt-6 pt-4 border-t border-[#0070F3]/20">
              <span className="text-xs font-mono text-theme-text-muted">Interactive Simulator:</span>
              <div className="flex gap-2">
                {["DONE", "VERIFYING...", "ACTUALLY DONE"].map((s) => (
                  <button
                    key={s}
                    onClick={() => setStage(s)}
                    className={`px-2.5 py-1 rounded-lg text-[10px] font-mono transition-all ${
                      stage === s
                        ? 'bg-[#0070F3] text-black font-bold'
                        : 'bg-theme-border-primary/5 text-theme-text-muted hover:text-theme-text-primary'
                    }`}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Major Quote Callout */}
        <div className="p-8 rounded-3xl bg-gradient-to-r from-blue-900/20 via-white/20 to-[#0060DF]/20 border border-white/15 text-center relative overflow-hidden">
          <Quote className="w-8 h-8 text-theme-text-primary/10 mx-auto mb-2" />
          <p className="text-2xl sm:text-3xl font-black text-theme-text-primary leading-snug">
            “Engineering status should be backed by engineering evidence.”
          </p>
        </div>
      </div>
    </section>
  );
};

export default DoneVsActuallyDoneSection;
