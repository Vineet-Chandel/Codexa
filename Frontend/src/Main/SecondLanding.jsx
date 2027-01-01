import React, { useRef, useState, useEffect } from "react";


import { motion } from "framer-motion"
import { ImagesBadge } from "@/components/ui/images-badge";
import ArchitectureGraphPreview from "./ArchitectureGraphPreview";
import DataModelsGraphPreview from "./DataModelsGraphPreview";


function ImagesBadgeDemo() {
    return (
        <div className="flex h-[10rem] w-full items-center justify-center">
            <ImagesBadge
                text="From Ideas to Production according to your project's Needs!"
                images={[
                    "https://res.cloudinary.com/dj0ivep44/image/upload/v1781378265/Screenshot_2026-06-14_at_12.47.19_AM_d90eld.webp",
                    "https://res.cloudinary.com/dj0ivep44/image/upload/v1781378320/Screenshot_2026-06-14_at_12.48.06_AM_v8lzoz.webp",
                    "https://res.cloudinary.com/dj0ivep44/image/upload/v1781378380/Screenshot_2026-06-14_at_12.49.22_AM_mrct6s.webp",
                ]}
            />
        </div>
    );
}
const BulletItem = ({ text, dark = false }) => (
    <div className="flex items-start gap-2.5">
        <span
            aria-hidden="true"
            className={`mt-2 h-1.5 w-1.5 shrink-0 rounded-full ${
                dark ? "bg-zinc-500" : "bg-zinc-400"
            }`}
        />
        <span
            className={`text-sm leading-relaxed font-display ${
                dark ? "text-zinc-300" : "text-zinc-700"
            }`}
        >
            {text}
        </span>
    </div>
);

const SecondLanding = () => {
    return (
        <div id="features" className="w-full bg-transparent text-white flex flex-col items-center justify-center px-2 sm:px-4 pt-8 pb-14 lg:pt-12 lg:pb-20">
            <div className="w-[95%] max-w-[1500px] mx-auto flex flex-col items-center justify-between">
                <div className="w-full flex flex-col items-start mb-6 lg:mb-8">
                    <h2 className="font-display font-bold text-3xl sm:text-4xl lg:text-5xl leading-[1.06] tracking-[-0.035em] text-white text-left">
                        Map Every Repo. Ship{" "}
                        <span className="font-editorial italic font-normal tracking-[-0.01em] text-zinc-300">
                            Verified Code.
                        </span>
                    </h2>
                </div>
                <div className="w-full mx-auto h-full flex flex-col gap-4">
                    <div className="flex lg:flex-row flex-col w-full gap-4">
                        <div className="relative overflow-hidden w-full lg:w-1/2 rounded-3xl bg-zinc-950 border border-white/10 p-4 sm:p-5 flex flex-col sm:flex-row lg:flex-col gap-5 shadow-[0_10px_32px_-16px_rgba(0,0,0,0.5)]">
                            {/* Subtle ambient sheen */}
                            <div className="pointer-events-none absolute inset-0 z-0 bg-[radial-gradient(circle_at_top_right,rgba(255,255,255,0.12),transparent_42%),radial-gradient(circle_at_bottom_left,rgba(255,255,255,0.06),transparent_42%)]" />

                            {/* Illustration */}
                            <div className="relative z-10 w-full sm:w-1/2 lg:w-full min-h-[280px] sm:min-h-[320px] rounded-2xl bg-white/[0.06] flex items-center justify-center p-6">
                                <svg className="w-32 h-32 sm:w-40 sm:h-40 lg:w-48 lg:h-48 text-white" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" aria-hidden="true">
                                    <path fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M14 16V8c0-.943 0-1.414-.293-1.707S12.943 6 12 6s-1.414 0-1.707.293S10 7.057 10 8v8c0 .943 0 1.414.293 1.707S11.057 18 12 18s1.414 0 1.707-.293S14 16.943 14 16m7-7V7c0-.943 0-1.414-.293-1.707S19.943 5 19 5s-1.414 0-1.707.293S17 6.057 17 7v2c0 .943 0 1.414.293 1.707S18.057 11 19 11s1.414 0 1.707-.293S21 9.943 21 9M7 14v-2c0-.943 0-1.414-.293-1.707S5.943 10 5 10s-1.414 0-1.707.293S3 11.057 3 12v2c0 .943 0 1.414.293 1.707S4.057 16 5 16s1.414 0 1.707-.293S7 14.943 7 14m5 7v-3m7-5v-2m-7-5V3m7 2V3M5 18v-2m0-6V8"></path>
                                </svg>
                            </div>

                            {/* Content */}
                            <div className="relative z-10 w-full sm:w-1/2 lg:w-full flex-1 flex flex-col justify-center px-1 pb-1">
                                <h3 className="text-xl sm:text-2xl font-bold tracking-[-0.025em] text-white font-display mb-4">
                                    Architecture Intelligence
                                </h3>

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-3">
                                    <BulletItem dark text="Auto-map apps, APIs, queues & infra from GitHub" />
                                    <BulletItem dark text="Trace Mongoose, Prisma & SQL schema relations live" />
                                    <BulletItem dark text="Detect unresolved refs, drift & stale snapshots" />
                                    <BulletItem dark text="Re-scan every graph and model view on demand" />
                                </div>
                            </div>
                        </div>


                        <div className="lg:w-[50%] w-full min-h-[400px] sm:min-h-[460px] lg:min-h-[500px] bg-zinc-950 border border-white/[0.09] rounded-3xl relative p-2 overflow-hidden">
                            <ArchitectureGraphPreview />
                        </div>
                    </div>

                    <div className="w-full flex flex-col lg:flex-row gap-4">
                        {/* Left Card — Data Models Graph Preview */}
                        <div className="lg:w-1/2 w-full min-h-[400px] sm:min-h-[460px] lg:min-h-[500px] bg-zinc-950 border border-white/[0.09] rounded-3xl relative p-2 overflow-hidden">
                            <DataModelsGraphPreview />
                        </div>

                        {/* Right Card */}
                        <div className="relative overflow-hidden w-full lg:w-1/2 rounded-3xl bg-zinc-950 border border-white/10 p-4 sm:p-5 flex flex-col sm:flex-row lg:flex-col gap-5 shadow-[0_10px_32px_-16px_rgba(0,0,0,0.5)]">
                            {/* Subtle ambient sheen */}
                            <div className="pointer-events-none absolute inset-0 z-0 bg-[radial-gradient(circle_at_top_right,rgba(255,255,255,0.12),transparent_42%),radial-gradient(circle_at_bottom_left,rgba(255,255,255,0.06),transparent_42%)]" />

                            {/* Illustration */}
                            <div className="relative z-10 w-full sm:w-1/2 lg:w-full min-h-[280px] sm:min-h-[320px] rounded-2xl bg-white/[0.06] flex items-center justify-center p-6">
                                <svg className="w-32 h-32 sm:w-40 sm:h-40 lg:w-48 lg:h-48 text-white" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" aria-hidden="true">
                                    <g fill="currentColor">
                                        <path d="M6 12.5a.5.5 0 0 1 .5-.5h3a.5.5 0 0 1 0 1h-3a.5.5 0 0 1-.5-.5M3 8.062C3 6.76 4.235 5.765 5.53 5.886a26.6 26.6 0 0 0 4.94 0C11.765 5.765 13 6.76 13 8.062v1.157a.93.93 0 0 1-.765.935c-.845.147-2.34.346-4.235.346s-3.39-.2-4.235-.346A.93.93 0 0 1 3 9.219zm4.542-.827a.25.25 0 0 0-.217.068l-.92.9a25 25 0 0 1-1.871-.183a.25.25 0 0 0-.068.495c.55.076 1.232.149 2.02.193a.25.25 0 0 0 .189-.071l.754-.736l.847 1.71a.25.25 0 0 0 .404.062l.932-.97a25 25 0 0 0 1.922-.188a.25.25 0 0 0-.068-.495c-.538.074-1.207.145-1.98.189a.25.25 0 0 0-.166.076l-.754.785l-.842-1.7a.25.25 0 0 0-.182-.135"></path>
                                        <path d="M8.5 1.866a1 1 0 1 0-1 0V3h-2A4.5 4.5 0 0 0 1 7.5V8a1 1 0 0 0-1 1v2a1 1 0 0 0 1 1v1a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-1a1 1 0 0 0 1-1V9a1 1 0 0 0-1-1v-.5A4.5 4.5 0 0 0 10.5 3h-2zM14 7.5V13a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V7.5A3.5 3.5 0 0 1 5.5 4h5A3.5 3.5 0 0 1 14 7.5"></path>
                                    </g>
                                </svg>
                            </div>

                            {/* Content */}
                            <div className="relative z-10 w-full sm:w-1/2 lg:w-full flex-1 flex flex-col justify-center px-1 pb-1">
                                <h3 className="text-xl sm:text-2xl font-bold tracking-[-0.025em] text-white font-display mb-4">
                                    AI-Verified Execution
                                </h3>

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-3">
                                    <BulletItem dark text="3-agent adversarial verification before issue closure" />
                                    <BulletItem dark text="AI-generated contracts tied directly to PR evidence" />
                                    <BulletItem dark text="Automated checks across commits, diffs & artifacts" />
                                    <BulletItem dark text="Human-review escalation when confidence runs low" />
                                </div>
                            </div>
                        </div>
                    </div>
                </div>


            </div >

        </div>

    );
};

export default SecondLanding;