import React, { useEffect, useRef, useState } from 'react'
import Nav from './Nav'
import OpenCodexaButton from './OpenCodexaButton'
import { useNavigate } from 'react-router-dom';
import Brands from './Brands'
import HeroDashboardPreview from './HeroDashboardPreview'
import {
    ProjectManagementSVG,
    DevConnectSVG,
    DevDiarySVG,
    ToolkitSVG,
} from './SegmentIllustrations'

const MainCTAbutton2 = ({ ClassName = "" }) => {
    const navigate = useNavigate()
    return (


        <div onClick={() => navigate("/signup")} className={` flex items-center justify-between cursor-pointer text-black  font-bold ${ClassName}`}>

            <span className="text-white relative -right-[1px] shrink-0" >
                <svg className='h-[33px] sm:h-[40px]' viewBox="0 0 15 40" xmlns="http://www.w3.org/2000/svg" version="1.1" xmlnsXlink="http://www.w3.org/1999/xlink" transform="matrix(-1,0,0,1,0,0)">
                    <path d="M0 .5h11A3.5 3.5 0 0 1 14.5 4v20.523a5.5 5.5 0 0 1-1.416 3.684l-8.547 9.477A5.5 5.5 0 0 1 .453 39.5H0" data-stroke="true"
                        strokeWidth='2'
                        stroke='#ffffff'
                    ></path>
                </svg>
            </span>

            <button className="border-white text-white border-b-[1.5px]  border-t-[1.5px] px-2  sm:px-4 py-[4px]  sm:py-[6.9px] ">About CodeSarthi</button>
            <span className="text-white relative -left-[1px] shrink-0">
                <svg className='h-[33px] sm:h-[40px]' viewBox="0 0 15 40" xmlns="http://www.w3.org/2000/svg">
                    <path
                        d="M0 .5h11A3.5 3.5 0 0 1 14.5 4v20.523a5.5 5.5 0 0 1-1.416 3.684l-8.547 9.477A5.5 5.5 0 0 1 .453 39.5H0"

                        strokeWidth='1'
                        stroke='#ffffff'
                    />
                </svg>
            </span>
        </div>
    )
}

const SEGMENT_CARDS = [
    {
        svg: <ProjectManagementSVG />,
        Heading: "Project Management",
        subHeading: "Manage teams, projects, issues, and AI-verified milestones in one place."
    },
    {
        svg: <DevConnectSVG />,
        Heading: "DevConnect",
        subHeading: "Connect with developers, chat in real time, and collaborate effortlessly."
    },
    {
        svg: <DevDiarySVG />,
        Heading: "Dev Diary",
        subHeading: "Track daily goals, write block-editor notes, and schedule your deep work."
    },
    {
        svg: <ToolkitSVG />,
        Heading: "Developer Toolkit",
        subHeading: "Browse curated tech docs, study flashcards, and explore engineering blogs."
    },
];

const SELECTION_CORNERS = [
    'top-0 left-0 -translate-x-1/2 -translate-y-1/2',
    'top-0 right-0 translate-x-1/2 -translate-y-1/2',
    'bottom-0 left-0 -translate-x-1/2 translate-y-1/2',
    'bottom-0 right-0 translate-x-1/2 translate-y-1/2',
];

const Card = ({ idx, textRef, onActivate }) => {
    const cardRef = useRef(null);
    const [tiltStyle, setTiltStyle] = useState({
        transform: 'perspective(1000px) rotateX(0deg) rotateY(0deg) scale3d(1, 1, 1)',
        transition: 'transform 0.5s ease-out'
    });

    const handleMouseMove = (e) => {
        if (!cardRef.current) return;
        const rect = cardRef.current.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;
        const centerX = rect.width / 2;
        const centerY = rect.height / 2;

        const rotateX = ((y - centerY) / centerY) * -7; // Subtle weighted tilt (max 7deg)
        const rotateY = ((x - centerX) / centerX) * 7;

        setTiltStyle({
            transform: `perspective(1200px) rotateX(${rotateX}deg) rotateY(${rotateY}deg) scale3d(1.02, 1.02, 1.02)`,
            transition: 'transform 0.16s cubic-bezier(0.22, 1, 0.36, 1)'
        });
    };

    const handleMouseLeaveCard = () => {
        setTiltStyle({
            transform: `perspective(1200px) rotateX(0deg) rotateY(0deg) scale3d(1, 1, 1)`,
            transition: 'transform 0.65s cubic-bezier(0.22, 1, 0.36, 1)'
        });
    };

    const cardData = SEGMENT_CARDS[idx] || SEGMENT_CARDS[0];
    return (
        <div
            onMouseEnter={() => onActivate(idx)}
            onFocus={() => onActivate(idx)}
            className="group flex flex-col items-center justify-center w-full h-full"
        >
            <div className='w-[99%] h-full flex flex-col bg-transparent px-5'>
                {/* Heading & description target for the shared sliding blue selection frame */}
                <div
                    ref={textRef}
                    className="relative z-10 flex-1 mb-5 rounded-xl px-3.5 py-3.5"
                >
                    <div className="relative h-full pl-3.5 flex flex-col justify-center">
                        <span
                            aria-hidden="true"
                            className="pointer-events-none absolute left-0 top-0.5 bottom-0.5 w-px bg-zinc-300/60"
                        />
                        <div className='text-xl sm:text-2xl text-white font-display font-semibold tracking-[-0.02em]'>
                            {cardData.Heading}
                        </div>
                        <p className='text-sm sm:text-[15px] text-zinc-400 font-display font-normal leading-relaxed mt-1.5'>
                            {cardData.subHeading}
                        </p>
                    </div>
                </div>

                <div
                    ref={cardRef}
                    onMouseMove={handleMouseMove}
                    onMouseLeave={handleMouseLeaveCard}
                    style={tiltStyle}
                    className="relative w-full h-[450px] rounded-3xl overflow-hidden mt-auto border border-white/[0.10] bg-[#070709] bg-[linear-gradient(180deg,rgba(255,255,255,0.038)_0%,rgba(255,255,255,0.01)_36%,rgba(4,4,6,0.98)_100%)] shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_4px_12px_rgba(0,0,0,0.55),0_24px_48px_-20px_rgba(0,0,0,0.9)] will-change-transform transition-[background-color,border-color,box-shadow] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none hover:border-white/[0.18] hover:bg-[#0b0c10]"
                >
                    <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-white/22 to-transparent opacity-70 transition-opacity duration-500 group-hover:opacity-100 motion-reduce:transition-none"
                    />
                    <div className="w-full h-full flex items-center justify-center p-4">
                        {cardData.svg}
                    </div>
                </div>
            </div>
        </div>
    )
}

const SegmentCardsRow = () => {
    const gridRef = useRef(null);
    const textRefs = useRef([]);
    const activeIdxRef = useRef(null);
    const [frame, setFrame] = useState({
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        visible: false,
        slide: false,
    });

    const measureBox = (idx) => {
        const gridEl = gridRef.current;
        const targetEl = textRefs.current[idx];
        if (!gridEl || !targetEl) return null;
        const gridRect = gridEl.getBoundingClientRect();
        const targetRect = targetEl.getBoundingClientRect();
        return {
            x: targetRect.left - gridRect.left + gridEl.scrollLeft,
            y: targetRect.top - gridRect.top + gridEl.scrollTop,
            width: targetRect.width,
            height: targetRect.height,
        };
    };

    const handleActivate = (idx) => {
        activeIdxRef.current = idx;
        const rect = measureBox(idx);
        if (!rect) return;
        setFrame((prev) => ({
            ...rect,
            visible: true,
            slide: prev.visible,
        }));
    };

    const handleDeactivate = () => {
        activeIdxRef.current = null;
        setFrame((prev) => ({ ...prev, visible: false }));
    };

    const handleBlur = (e) => {
        if (!gridRef.current?.contains(e.relatedTarget)) {
            handleDeactivate();
        }
    };

    useEffect(() => {
        const syncPosition = () => {
            if (activeIdxRef.current === null) return;
            const rect = measureBox(activeIdxRef.current);
            if (!rect) return;
            setFrame((prev) => ({
                ...prev,
                ...rect,
                slide: false,
            }));
        };

        const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(syncPosition) : null;
        if (ro && gridRef.current) {
            ro.observe(gridRef.current);
            textRefs.current.forEach((el) => {
                if (el) ro.observe(el);
            });
        }
        window.addEventListener('resize', syncPosition);
        return () => {
            ro?.disconnect();
            window.removeEventListener('resize', syncPosition);
        };
    }, []);

    const sharedBoxStyle = {
        width: `${frame.width}px`,
        height: `${frame.height}px`,
        transform: `translate3d(${frame.x}px, ${frame.y}px, 0)`,
        opacity: frame.visible ? 1 : 0,
    };
    const slideClass = frame.slide ? 'seg-selection-box-slide' : '';

    return (
        <div
            ref={gridRef}
            onMouseLeave={handleDeactivate}
            onBlur={handleBlur}
            className='w-full py-6 relative flex flex-row lg:grid lg:grid-cols-4 gap-4 sm:gap-6 lg:gap-2 overflow-x-auto lg:overflow-x-visible snap-x snap-mandatory [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]'
        >
            {/* Shared sliding blue wash sitting behind the heading & description text */}
            <div
                aria-hidden="true"
                style={sharedBoxStyle}
                className={`seg-selection-box ${slideClass} pointer-events-none absolute left-0 top-0 z-0 rounded-xl bg-[#3b82f6]/[0.075]`}
            />

            {/* Shared sliding blue bounding border & four hollow corner anchor handles */}
            <div
                aria-hidden="true"
                style={sharedBoxStyle}
                className={`seg-selection-box ${slideClass} pointer-events-none absolute left-0 top-0 z-20`}
            >
                <div className="absolute inset-0 rounded-xl border-[1.5px] border-[#3b82f6] shadow-[0_0_24px_-6px_rgba(59,130,246,0.35),inset_0_0_0_1px_rgba(59,130,246,0.12)]" />
                {SELECTION_CORNERS.map((posClass) => (
                    <span
                        key={posClass}
                        className={`absolute ${posClass} w-[8px] h-[8px] rounded-[1px] border-2 border-[#3b82f6] bg-[#05080f] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:scale-100 motion-reduce:transition-none ${frame.visible ? 'scale-100' : 'scale-75'}`}
                    />
                ))}
            </div>

            {SEGMENT_CARDS.map((_, idx) => (
                <div key={idx} className="w-[88vw] sm:w-[46vw] lg:w-full flex-shrink-0 snap-center">
                    <Card
                        idx={idx}
                        textRef={(el) => { textRefs.current[idx] = el; }}
                        onActivate={handleActivate}
                    />
                </div>
            ))}
        </div>
    );
};


const Main2 = ({ ctaData, user, preloaderDone = true }) => {

    const navigate = useNavigate();

    const [transform, setTransform] = useState(true);

    useEffect(() => {
        const timer = setTimeout(() => {
            setTransform(false);
        }, 1500);

        return () => clearTimeout(timer);
    }, []);


    return (
        <div id="home"
            className="w-full min-h-screen bg-transparent overflow-x-hidden"
        >
            <div className="w-full min-h-screen bg-transparent flex flex-col items-start justify-start py-4 sm:py-6 px-1 sm:px-4 relative overflow-hidden">

                {/* Ambient Studio Backlight behind the Hero Showcase */}
                <div
                    aria-hidden="true"
                    className="pointer-events-none absolute top-[48px] sm:top-[64px] left-1/2 -translate-x-1/2 w-[92%] sm:w-[78%] max-w-6xl h-[200px] sm:h-[260px] rounded-full blur-[88px] z-0"
                    style={{
                        background:
                            "radial-gradient(ellipse 68% 58% at 50% 42%, rgba(255,255,255,0.18) 0%, rgba(168,195,255,0.11) 48%, transparent 78%)",
                    }}
                />

                {/* Live Static Dashboard Preview Showcase Window (non-interactive dummy data) */}
                <div
                    inert
                    aria-hidden="true"
                    className="absolute top-[74px] sm:top-[96px] left-1/2 -translate-x-1/2 w-[96%] sm:w-[92%] lg:w-[88%] max-w-[1320px] h-[380px] min-[450px]:h-[460px] sm:h-[600px] lg:h-[690px] overflow-hidden pointer-events-none select-none z-0 rounded-t-2xl sm:rounded-t-[1.5rem] border-t border-x border-white/[0.14] bg-white/[0.03] backdrop-blur-md p-2 pb-0 sm:p-3 sm:pb-0 lg:p-3.5 lg:pb-0 shadow-[0_-1px_0_rgba(255,255,255,0.16),0_-24px_70px_-24px_rgba(255,255,255,0.10),0_32px_90px_-24px_rgba(0,0,0,0.9)]"
                    style={{
                        maskImage:
                            "linear-gradient(to bottom, black 0%, black 38%, rgba(0,0,0,0.78) 46%, rgba(0,0,0,0.32) 56%, rgba(0,0,0,0.09) 66%, rgba(0,0,0,0.02) 75%, transparent 82%)",
                    }}
                >
                    {/* Crisp Top Outer Specular Bezel Highlight */}
                    <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-x-8 sm:inset-x-20 top-0 h-px bg-gradient-to-r from-transparent via-white/45 to-transparent z-20"
                    />
                    {/* Concentric Inner Screen Frame */}
                    <div className="relative w-full h-full overflow-hidden rounded-t-xl sm:rounded-t-[0.95rem] border-t border-x border-white/[0.10] bg-[#060608] shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]">
                        {/* Subtle Inner Top Specular Rim */}
                        <div
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-x-6 sm:inset-x-14 top-0 h-px bg-gradient-to-r from-transparent via-white/30 to-transparent z-20"
                        />
                        {/* Soft Overhead Glass Reflection */}
                        <div
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-white/[0.04] via-white/[0.01] to-transparent z-10"
                        />
                        <HeroDashboardPreview />
                    </div>
                </div>

                <div className="w-full">
                    <Nav ctaData={ctaData} user={user} withSpacer />
                </div>

                <div className='w-full max-[400px]:px-2 px-4 sm:px-6 py-6 relative z-10 flex flex-col items-start justify-start mt-[160px] min-[450px]:mt-[200px] sm:mt-[352px]'>
                    <h1 className='text-[#f9f9f9] font-display font-bold tracking-[-0.04em] leading-[1.03] text-3xl min-[450px]:text-4xl sm:text-5xl lg:text-6xl xl:text-[5.25rem]'>
                        An Ecosystem
                        <br />
                        designed for{' '}
                        <span className="relative inline-block ml-[0.06em]">
                            <span
                                aria-hidden="true"
                                className={`pointer-events-none absolute -left-[0.08em] -right-[0.15em] top-[0.01em] -bottom-[0.03em] z-0 rounded-lg sm:rounded-xl bg-[#3b82f6]/[0.09] ${preloaderDone ? 'dev-box-active' : 'opacity-0'}`}
                            />
                            <span className='relative z-10 font-editorial italic font-normal tracking-[-0.01em] text-zinc-200'>
                                Developers
                            </span>
                            <span
                                aria-hidden="true"
                                className={`pointer-events-none absolute -left-[0.08em] -right-[0.15em] top-[0.01em] -bottom-[0.03em] z-20 ${preloaderDone ? 'dev-box-active' : 'opacity-0'}`}
                            >
                                <span className="absolute inset-0 rounded-lg sm:rounded-xl border-[1.5px] border-[#3b82f6] shadow-[0_0_24px_-6px_rgba(59,130,246,0.42),inset_0_0_0_1px_rgba(59,130,246,0.14)]" />
                                {SELECTION_CORNERS.map((posClass) => (
                                    <span
                                        key={posClass}
                                        className={`absolute ${posClass} w-[7px] h-[7px] sm:w-[9px] sm:h-[9px] rounded-[1px] border-2 border-[#3b82f6] bg-[#05080f]`}
                                    />
                                ))}
                            </span>
                        </span>
                    </h1>

                    <div className='relative mt-7 sm:mt-10 flex flex-wrap gap-2 sm:gap-4'>
                        <OpenCodexaButton ctaData={ctaData} user={user} />
                        <MainCTAbutton2 />
                    </div>

                </div>

                <SegmentCardsRow />

                <div className='h-[1.5px] w-[95%] mx-auto bg-white/30 mt-3 sm:mt-5'>

                </div>
                <Brands />

            </div>
        </div>
    )
}

export default Main2