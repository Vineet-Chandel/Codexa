import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Settings, AlertTriangle, Search, KeyRound, StickyNote, GitPullRequest } from 'lucide-react';

const steps = [
  {
    id: 1,
    title: 'Multi-line Secrets',
    description:
      'Handle complex secrets without formatting headaches. CodeSarthi supports multi-line values, including encryption keys, certificates, YAML, and JSON configurations—all preserved securely as a single variable.',
    icon: <KeyRound className="text-white w-5 h-5" />,
    tooltipTitle: 'Complex Secrets, Simplified',
    tooltipDesc:
      'Store multi-line values such as private keys, certificates, JSON objects, and YAML configurations without manually escaping characters or worrying about broken formatting.'
  },
  {
    id: 2,
    title: 'Contextual Notes',
    description:
      'Keep your configurations understandable with dedicated notes for individual environment variables. Document their purpose, usage, dependencies, and important implementation details directly within your project.',
    icon: <StickyNote className="text-white w-5 h-5" />,
    tooltipTitle: 'Documentation Where It Matters',
    tooltipDesc:
      'Attach contextual notes to individual secrets at the project level, helping teammates understand what each variable does, where it is used, and why it matters—without searching through scattered documentation.'
  },
  {
    id: 3,
    title: 'Creating Change Requests',
    description:
      'Propose configuration changes without requiring direct write access. CodeSarthi enables developers to submit updates for review and approval, helping administrators maintain least-privilege access while keeping collaboration seamless.',
    icon: <GitPullRequest className="text-white w-5 h-5" />,
    tooltipTitle: 'Secure Collaboration Without Permission Creep',
    tooltipDesc:
      'Developers can request additions, modifications, or updates to configurations they cannot directly edit. Authorized reviewers can evaluate and approve changes through a controlled workflow, preserving access boundaries and accountability.'
  }
];

const AiCodeReviewSection = () => {
  const [activeStep, setActiveStep] = useState(1);

  return (
    <div className="w-full bg-black text-white relative font-sans overflow-hidden min-h-[800px] flex items-center py-24 px-6 md:px-12 lg:px-24">

      {/* Background Image Area */}
      <div className="absolute inset-0 z-0 pointer-events-none overflow-hidden">
        <AnimatePresence mode="wait">
          <motion.img
            key={activeStep}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.5 }}
            src={activeStep === 1
              ? "https://res.cloudinary.com/dj0ivep44/image/upload/v1790958934/964de9c7-6502-4d0b-9d32-4378e7a7299a.png"
              : "https://res.cloudinary.com/dj0ivep44/image/upload/v1790959288/793788e4-30d4-4b6f-aa0d-85298abadf79.png"
            }
            alt="Code Review Step"
            className="absolute inset-0 w-full h-full object-cover object-center opacity-80"
          />
        </AnimatePresence>

        {/* Smog Gradient */}
        <div className="absolute inset-0 bg-black/70 lg:bg-transparent z-10 pointer-events-none"></div>
        <div className="hidden lg:block absolute inset-0 bg-gradient-to-r from-black/40 via-black/20 to-transparent z-10 w-[60%] pointer-events-none"></div>
        <div className="absolute inset-0 bg-gradient-to-t from-black via-transparent to-black z-10 pointer-events-none"></div>
      </div>

      {/* Main Content Container */}
      <div className="relative z-10 max-w-7xl mx-auto w-full flex flex-col lg:flex-row gap-16 items-center">
        {/* Left Side - Text & Steps */}
        <div className="w-full lg:w-[55%] flex flex-col gap-8">
          <div>
            <h2 className="text-4xl md:text-5xl font-bold tracking-tight mb-4 leading-tight">
              Environment manager superpowers
            </h2>
            <p className="text-white text-xl">
              Give your developers the powers get back to the work flowlessly.
            </p>
          </div>

          <div className="flex flex-col relative ml-2 mt-4">
            {/* Background line for steps */}
            <div className="absolute left-[11px] top-0 bottom-0 w-[2px] bg-gray-800/60 rounded-full z-0"></div>

            {steps.map((step) => {
              const isActive = activeStep === step.id;

              return (
                <div
                  key={step.id}
                  className={`relative flex gap-8 pl-12 py-6 cursor-pointer transition-all duration-300 ${isActive ? 'opacity-100' : 'opacity-40 hover:opacity-70'}`}
                  onClick={() => setActiveStep(step.id)}
                >
                  {/* Animated Active Line Indicator */}
                  {isActive && (
                    <motion.div
                      layoutId="activeLine"
                      className="absolute left-[10px] top-4 bottom-4 w-[4px] bg-blue-500 rounded-full z-10"
                      initial={false}
                      transition={{ type: "spring", stiffness: 300, damping: 30 }}
                    />
                  )}

                  <div className="flex flex-col">
                    <h3 className={`text-2xl font-semibold mb-2 transition-colors duration-300 ${isActive ? 'text-white' : 'text-white'}`}>
                      {step.title}
                    </h3>
                    <AnimatePresence initial={false}>
                      {isActive && (
                        <motion.div
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: "auto", opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          transition={{ duration: 0.3 }}
                          className="overflow-hidden"
                        >
                          <p className="text-white text-lg leading-relaxed mt-2 pr-8">
                            {step.description}
                          </p>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right Side acts as empty space holder so content stays on the left */}
        <div className="hidden lg:block lg:w-[45%]"></div>
      </div>
    </div>
  );
}
export default AiCodeReviewSection;
