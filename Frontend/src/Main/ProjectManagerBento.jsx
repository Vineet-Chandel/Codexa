import React, { useState } from "react";
import { Briefcase, LayoutGrid, } from "lucide-react";
import { Boxes, UserCircle, Command } from "lucide-react";
const featureTabs = [
  {
    id: 'agentic',
    label: 'Agentic Work Management',
    bgColor: '#f6bbf5', // pink
    icon: <Boxes className="w-6 h-6 text-black" />,
    title: 'Agentic Work Management',
    description: 'Agentic Work Management brings together AI Teammates, AI Studio, CodeSarthi Dash, and MCP and AI Connectors — so your team and your agents run critical workflows together.',
    imageUrl: 'https://res.cloudinary.com/dj0ivep44/image/upload/v1787489385/ChatGPT_Image_Aug_23_2026_06_18_16_PM_cmveed.png'
  },
  {
    id: 'service',
    label: 'CodeSarthi Service Management',
    bgColor: '#a9f3b1', // green
    icon: <UserCircle className="w-6 h-6 text-black" />,
    title: 'CodeSarthi Service Management',
    description: 'One AI-native enterprise service management platform for IT, HR, facilities, and legal.',
    imageUrl: 'https://res.cloudinary.com/dj0ivep44/image/upload/v1786027775/Screenshot_2026-08-06_at_8.19.25_PM_wjt4pq.png'
  },
  {
    id: 'client',
    label: 'CodeSarthi Client Management',
    bgColor: '#e8f75b', // yellow
    icon: <Briefcase className="w-6 h-6 text-black" />,
    title: 'CodeSarthi Client Management',
    description: 'Build lasting client relationships on an AI-native platform built for agency work.',
    imageUrl: 'https://images.unsplash.com/photo-1552664730-d307ca884978?auto=format&fit=crop&q=80&w=2000'
  },
  {
    id: 'command',
    label: 'Command by CodeSarthi',
    bgColor: '#a4d2ff', // blue
    icon: <Command className="w-6 h-6 text-black" />,
    title: 'Command by CodeSarthi',
    description: 'Ship faster with humans and agents in sync.',
    imageUrl: 'https://images.unsplash.com/photo-1551288049-bebda4e38f71?auto=format&fit=crop&q=80&w=2000'
  },
  {
    id: 'Shastra Ai',
    label: 'Shastra Ai by CodeSarthi',
    bgColor: '#F0F0F2', // purple
    icon: <LayoutGrid className="w-6 h-6 text-black" />,
    title: 'Shastra Ai by CodeSarthi',
    description: 'Drag and drop to create powerful Agentic Workflows connected to any app, with enterprise-level governance.',
    imageUrl: 'https://images.unsplash.com/photo-1618761714954-0b8cd0026356?auto=format&fit=crop&q=80&w=2000'
  }
];
export const TeamProductivitySection = () => {
  const [activeIndex, setActiveIndex] = useState(0);
  return (
    <section className="w-full bg-transparent text-white py-20 lg:py-24 px-4 md:px-8 font-display relative overflow-hidden">
      {/* Background ambient lighting */}
      <div className="pointer-events-none absolute top-0 left-1/4 w-[800px] h-[600px] bg-gradient-to-br from-white/10 via-white/5 to-transparent blur-[120px]" />

      <div className="max-w-[1500px] mx-auto relative z-10 flex flex-col">
        {/* Section Header */}
        <div className="mb-10 text-center md:text-left px-4 md:px-8">
          <h2 className="font-display text-4xl md:text-5xl font-bold text-white tracking-[-0.035em] leading-[1.06] mb-2">
            Deliver real productivity for
            <br className="hidden md:block" />{" "}
            <span className="font-editorial italic font-normal tracking-[-0.01em] text-zinc-300">
              every team.
            </span>
          </h2>
        </div>

        {/* Tab Buttons */}
        <div className="flex flex-wrap justify-center md:justify-start gap-3 mb-16 px-4 md:px-8">
          {featureTabs.map((tab, index) => {
            const isActive = activeIndex === index;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveIndex(index)}
                className={`px-6 py-2.5 rounded-full text-sm font-semibold transition-all duration-300 ${isActive
                  ? 'text-black shadow-lg scale-105'
                  : 'bg-white/10 text-white hover:bg-white/20'
                  }`}
                style={{
                  backgroundColor: isActive ? tab.bgColor : undefined,
                }}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Carousel Content */}
        <div className="relative w-full h-[550px] sm:h-[650px] md:h-[700px] flex items-center justify-center perspective-1000">
          {featureTabs.map((tab, index) => {
            let offset = index - activeIndex;

            // Calculate styles based on offset
            let transform = 'translateX(0) scale(1)';
            let opacity = 0;
            let zIndex = 0;

            if (offset === 0) {
              transform = 'translateX(0) scale(1)';
              opacity = 1;
              zIndex = 20;
            } else if (offset === -1) {
              transform = 'translateX(-85%) scale(0.9)'; // Partially visible on left
              opacity = 0.4;
              zIndex = 10;
            } else if (offset === 1) {
              transform = 'translateX(85%) scale(0.9)'; // Partially visible on right
              opacity = 0.4;
              zIndex = 10;
            } else {
              // Hide others
              transform = `translateX(${offset > 0 ? 150 : -150}%) scale(0.8)`;
              opacity = 0;
              zIndex = 0;
            }

            return (
              <div
                key={tab.id}
                className="absolute w-full max-w-4xl px-4 md:px-0 h-full transition-all duration-700 ease-[cubic-bezier(0.25,1,0.5,1)]"
                style={{ transform, opacity, zIndex, pointerEvents: offset === 0 ? 'auto' : 'none' }}
              >
                <div className="bg-[#111111] border border-white/35  p-5 flex flex-col h-full shadow-2xl relative overflow-hidden">
                  <div className="absolute border border-white/35 h-[20px]  w-[20px] top-0 right-0"></div>
                  <div className="absolute border border-white/35 h-[20px]  w-[20px] top-0 left-0"></div>
                  <div className="absolute border border-white/15 h-[20px]  w-[20px] bottom-0 right-0"></div>
                  <div className="absolute border border-white/15 h-[20px]  w-[20px] bottom-0 left-0"></div>


                  {/* Subtle top gradient based on tab color */}
                  <div
                    className="absolute top-0 left-0 w-full h-32 opacity-10 pointer-events-none"
                    style={{ background: `linear-gradient(to bottom, ${tab.bgColor}, transparent)` }}
                  />

                  <div className="border border-white/35 h-full w-full p-3 overflow-hidden">

                    <div className="flex flex-col md:flex-row md:items-start justify-between mb-8 gap-6 relative z-10">
                      <div className="flex items-start gap-4">
                        <div
                          className="w-14 h-14 rounded-2xl flex items-center justify-center shrink-0 shadow-inner"
                          style={{ backgroundColor: tab.bgColor }}
                        >
                          {tab.icon}
                        </div>
                        <div>
                          <h3 className="text-xl md:text-2xl font-semibold text-white mb-2">{tab.title}</h3>
                          <p className="text-gray-400 text-sm md:text-base max-w-lg leading-relaxed">{tab.description}</p>
                        </div>
                      </div>

                      <button className="shrink-0 px-6 py-2.5 rounded-full border border-white/20 text-white hover:bg-white text-sm font-medium hover:text-black transition-colors self-start md:self-auto">
                        Learn more
                      </button>
                    </div>

                    <div className="flex-1 w-full rounded-xl overflow-hidden border border-white/10 bg-[#0a0a0a] relative group shadow-inner">
                      {/* Bottom gradient overlay to make it look embedded */}
                      <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-[#0a0a0a] to-transparent z-10 pointer-events-none" />

                      <img
                        src={tab.imageUrl}
                        alt={tab.title}
                        className="w-full h-full object-cover object-top opacity-90 group-hover:opacity-100 transition-opacity duration-500"
                      />
                    </div>
                  </div>


                </div>
              </div>
            );
          })}
        </div>

      </div>
    </section>
  );
};

const ProjectManagerBento = () => {
  return (
    <section className="w-full bg-transparent text-white py-20 lg:py-24 px-4 md:px-8 font-display relative overflow-hidden">
      {/* Background ambient lighting */}
      <div className="pointer-events-none absolute bottom-0 right-0 w-[600px] h-[500px] bg-gradient-to-tl from-blue-500/10 via-transparent to-transparent blur-[100px]" />

      <div className="max-w-[1500px] mx-auto relative z-10 flex flex-col">

        {/* Section Header */}
        <div className="mb-16 text-center md:text-start flex flex-col md:items-start items-center">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 bg-[#0a0a0a] border border-white/10 text-[11px] font-tech font-medium uppercase tracking-[0.16em] text-zinc-400 mb-6 rounded-full shadow-lg">
            <Briefcase className="w-3.5 h-3.5 text-zinc-300" />
            <span>Project Management Engine</span>
          </div>
          <h2 className="font-display font-bold text-3xl sm:text-4xl lg:text-5xl leading-[1.06] tracking-[-0.035em] text-white mb-4">
            Orchestrate your workflow with{" "}
            <span className="font-editorial italic font-normal tracking-[-0.01em] text-zinc-300">
              precision.
            </span>
          </h2>
          <p className="text-gray-400 text-base md:text-lg max-w-2xl leading-relaxed">
            A comprehensive hub to initialize projects, manage issues, track feature requests, and analyze team contributions in real-time.
          </p>
        </div>

        {/* Vertical Bento Flow (Full Width Cards) */}
        <div className="flex flex-col gap-6">

          {/* ================= CARD 1: MAIN DASHBOARD ================= */}
          <div className="bg-[#0a0a0a] border border-white/10  p-5 relative overflow-hidden group shadow-2xl flex flex-col justify-between">

            <div className="absolute border border-white/15 h-[20px]  w-[20px] top-0 right-0"></div>
            <div className="absolute border border-white/15 h-[20px]  w-[20px] top-0 left-0"></div>
            <div className="absolute border border-white/15 h-[20px]  w-[20px] bottom-0 right-0"></div>
            <div className="absolute border border-white/15 h-[20px]  w-[20px] bottom-0 left-0"></div>


            {/* Dashboard Image */}
            <div className="relative z-10 w-full overflow-hidden border border-white/10 ">
              {/* Top fade overlay */}
              <div className="absolute inset-x-0 top-0 h-10 bg-gradient-to-b from-[#0a0a0a]/50 to-transparent pointer-events-none" />
              <img
                src="https://res.cloudinary.com/dj0ivep44/image/upload/v1787489385/ChatGPT_Image_Aug_23_2026_06_18_16_PM_cmveed.png"
                alt="Personal Project Management Dashboard"
                className="w-full h-auto object-cover"
              />
            </div>
          </div>

          {/* ================= CARD 2: STATS & ANALYTICS ================= */}
          {/* <div className="bg-[#0a0a0a] border border-white/10 rounded-[2rem] p-6 sm:p-10 relative overflow-hidden group shadow-2xl flex flex-col justify-between">
            <div className="absolute -top-32 -left-32 w-96 h-96 bg-blue-500/10 blur-[100px] rounded-full pointer-events-none transition-all group-hover:bg-blue-500/20" />

            <div className="relative z-20 mb-8 max-w-xl">
              <h3 className="text-2xl sm:text-3xl font-bold text-white tracking-tight mb-2">
                Velocity & Progress Analytics
              </h3>
              <p className="text-gray-400 text-sm leading-relaxed">
                Deep dive into your project's health. Monitor whole progress data, completion rates, and sprint velocity through beautiful, interactive charts.
              </p>
            </div>


            <div className="relative z-10 w-full rounded-xl sm:rounded-2xl overflow-hidden border border-white/10 shadow-[0_20px_50px_rgba(0,0,0,0.5)] transform group-hover:scale-[1.01] transition-transform duration-700">
              <img
                src="https://res.cloudinary.com/dj0ivep44/image/upload/v1786027775/Screenshot_2026-08-06_at_8.19.25_PM_wjt4pq.png"
                alt="Project Statistics and Progress Data"
                className="w-full h-auto object-cover"
              />
            </div>
          </div> */}

        </div>
      </div>
    </section>
  );
};

export default ProjectManagerBento;
