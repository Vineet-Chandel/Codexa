import React from 'react';
import { motion } from 'framer-motion';
import { RefreshCw, Settings, GitFork, Banknote, Shield, GitBranch } from 'lucide-react';

const cards = [
  {
    title: 'A Single Source of Truth',
    description:
      'Centralize your application configurations and secrets in one secure workspace. Organize variables across projects, environments, and workloads with a structured hierarchy that keeps every team aligned and every configuration within reach.',
    icon: <Shield className="w-[30px] h-[30px] text-white transition-colors duration-300" />
  },
  {
    title: 'Structured Project Environments',
    description:
      'Keep every project organized with dedicated environments for Development, Staging, and Production. Manage configurations independently, maintain consistency across deployments, and eliminate the chaos of scattered .env files.',
    icon: <GitBranch className="w-[30px] h-[30px] text-white transition-colors duration-300" />
  },
  {
    title: 'Controlled Change Requests',
    description:
      'Enable developers to propose configuration changes without granting unnecessary write access. Submit, review, and approve changes through a transparent workflow that preserves access boundaries, strengthens accountability, and keeps teams moving without compromising security.',
    icon: <GitFork className="w-[30px] h-[30px] text-white transition-colors duration-300" />
  },
  {
    title: 'Developer-First Secrets Editor',
    description:
      'Work with environment variables in an editor built for the way developers think. Experience lightning-fast editing, intuitive organization, real-time validation, and safeguards against accidental configuration errors—all while keeping sensitive values protected.',
    icon: <Banknote className="w-[30px] h-[30px] text-white transition-colors duration-300" />
  }
];

const DifferenceSection = () => {
  return (
    <section className="w-full bg-black py-24 px-6 md:px-12 lg:px-24 flex flex-col items-center font-sans border-t border-white/[0.02]">
      <div className="max-w-7xl w-full flex flex-col">
        <div className="mb-16 flex flex-col md:flex-row md:items-end justify-between gap-6">
          <div className="max-w-xl">
            <h2 className="text-3xl md:text-4xl font-semibold text-white tracking-tight mb-4">
              The CodeSarthi difference
            </h2>
            <p className="text-gray-400 text-lg leading-relaxed">
              Engineered for high-performing teams. We don't just find bugs—we orchestrate a seamless developer experience.
            </p>
          </div>
        </div>

        <div className="w-full grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {cards.map((card, idx) => (
            <motion.div
              key={idx}
              initial={{ opacity: 0, y: 10 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-50px" }}
              transition={{ duration: 0.5, delay: idx * 0.1, ease: "easeOut" }}
              className="group flex flex-col p-8 rounded-[20px] bg-[#050505] border border-white  transition-all duration-500 hover:bg-[#0a0a0a]"
            >
              <div className="mb-6 flex items-center justify-center w-10 h-10 rounded-full bg-black border border-white/[0.05] ">
                {card.icon}
              </div>
              <h3 className="text-[25px] font-medium text-gray-200 mb-3 tracking-tight group-hover:text-white transition-colors duration-300">
                {card.title}
              </h3>
              <p className="text-[19px] text-gray-500 leading-relaxed font-light">
                {card.description}
              </p>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
};

export default DifferenceSection;
