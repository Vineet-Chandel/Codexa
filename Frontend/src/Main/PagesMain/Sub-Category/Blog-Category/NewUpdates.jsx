import React, { useMemo } from 'react';
import SEO from '@/seo/SEO';
import seoConfig from '@/seo/seoConfig';
import { updatesData } from './updatesData';
import { UpdateCard } from './components/updates/UpdateCard';
import Nav from '../../../Nav';
import Footer from '../../../Footer';

const NewUpdates = () => {
    // Sort milestones oldest to newest for the timeline flow
    const timelineData = useMemo(() => {
        return [...updatesData].sort((a, b) => new Date(a.date) - new Date(b.date));
    }, []);

    // Helper to group by year to inject year markers
    const milestonesWithYears = useMemo(() => {
        const result = [];
        let currentYear = null;

        timelineData.forEach((milestone) => {
            const milestoneYear = new Date(milestone.date).getFullYear();
            if (milestoneYear !== currentYear) {
                result.push({ type: 'year-marker', year: milestoneYear, id: `year-${milestoneYear}` });
                currentYear = milestoneYear;
            }
            result.push({ type: 'milestone', data: milestone, id: milestone.id });
        });

        return result;
    }, [timelineData]);

    return (
        <div className="min-h-screen bg-[#000000] font-sans selection:bg-gray-800 selection:text-white pb-0">
            <SEO {...seoConfig.newUpdates} />
            <div className="text-gray-200">
                <Nav />
                
                <div className="w-full max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-12 pt-28 md:pt-36 pb-32">
                
                {/* Hero Section */}
                <header className="mb-20 text-center max-w-3xl mx-auto">
                    <h1 className="text-4xl md:text-5xl font-extrabold text-white tracking-tight mb-6">
                        How CodeSarthi Evolved
                    </h1>
                    <p className="text-lg md:text-xl text-gray-400 leading-relaxed">
                        From simple interactions to intelligent project understanding — this is the journey of CodeSarthi.
                    </p>
                </header>

                {/* Timeline Layout */}
                <div className="relative">
                    {/* The Central Spine (Desktop) / Left Spine (Mobile) */}
                    <div className="absolute left-6 md:left-1/2 top-0 bottom-0 w-px bg-gray-800 md:-translate-x-1/2 z-0" aria-hidden="true"></div>

                    <div className="space-y-16 md:space-y-24 relative z-10">
                        {milestonesWithYears.map((item, index) => {
                            if (item.type === 'year-marker') {
                                return (
                                    <div key={item.id} className="flex justify-start md:justify-center items-center">
                                        <div className="bg-[#0A0A0A] border border-gray-700 px-6 py-2 rounded-full text-white font-bold tracking-widest relative z-10 md:-ml-0 ml-[-12px]">
                                            {item.year}
                                        </div>
                                    </div>
                                );
                            }

                            const milestone = item.data;
                            // Filter out year markers for index math to alternate properly
                            const milestoneIndex = milestonesWithYears.filter(x => x.type === 'milestone').indexOf(item);
                            const isEven = milestoneIndex % 2 === 0;

                            return (
                                <div key={milestone.id} className="relative flex flex-col md:flex-row items-start md:items-center">
                                    
                                    {/* Timeline Node / Dot */}
                                    <div className="absolute left-[20px] md:left-1/2 w-4 h-4 rounded-full bg-[#0A0A0A] border-4 border-gray-600 md:-translate-x-1/2 mt-8 md:mt-0 z-20" aria-hidden="true"></div>

                                    {/* Content Container (Alternating left/right on desktop) */}
                                    <div className={`w-full md:w-1/2 pl-16 md:px-12 ${isEven ? 'md:pr-12 md:pl-0 md:text-right' : 'md:pl-12 md:pr-0 md:ml-auto'}`}>
                                        <UpdateCard update={milestone} isTimelineMode={true} alignment={isEven ? 'right' : 'left'} />
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </div>

                {/* Closing Section */}
                <div className="mt-32 text-center relative z-10">
                    <div className="inline-block w-px h-16 bg-gradient-to-b from-gray-800 to-transparent mb-8"></div>
                    <h3 className="text-2xl font-bold text-white mb-2">And we're still building.</h3>
                    <p className="text-gray-500">The next chapter of CodeSarthi is already being built.</p>
                </div>

            </div>
            </div>
            <div className="text-black">
                <Footer />
            </div>
        </div>
    );
};

export default NewUpdates;
