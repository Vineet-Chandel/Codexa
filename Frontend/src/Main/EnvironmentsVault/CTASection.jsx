import React from 'react';
import { motion } from 'framer-motion';
import { MainCTAbutton, MainCTAbutton2 } from './MainHeader';

const CTASection = () => {
  return (
    <section className="w-full bg-black py-16 px-6 md:px-12 lg:px-24 flex justify-center font-sans pb-32">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, margin: "-100px" }}
        transition={{ duration: 0.8, ease: "easeOut" }}
        className="max-w-5xl w-full bg-[#08080c] border border-white/[0.06] rounded-[32px] p-12 md:p-24 flex flex-col items-center justify-center text-center relative overflow-hidden shadow-2xl"
      >
        {/* Subtle background glow mimicking the light blue from the screenshot but adapted for dark mode */}
        <div className="absolute -top-1/2 left-1/2 -translate-x-1/2 w-full h-[600px] bg-[#0070F3]/10 rounded-[100%] blur-[100px] pointer-events-none"></div>

        <div className="relative z-10 flex flex-col items-center">
          <h2 className="text-4xl md:text-5xl lg:text-[56px] font-bold text-white tracking-tight mb-12 max-w-4xl leading-[1.15]">
            Save your developers up to 15 minutes on every PR
          </h2>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-8">
            <MainCTAbutton ctaData="Sign Up" />
            <MainCTAbutton2 ctaData="About CodeSarthi" />
          </div>
        </div>
      </motion.div>
    </section>
  );
};

export default CTASection;
