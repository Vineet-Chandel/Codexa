
import { useState, useRef, useEffect } from "react";
import { gsap } from "gsap";
import { matchPath, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import {
    Pages,
    ToolkitPage,
    NextPages,
    ProfilePlace,
    SettingPlace,
    ByePlace
} from "./Navigations";
import { useSelector } from "react-redux";
import { useDispatch } from "react-redux";
import { removeUser } from "../utils/userSlice";
import { computeDisplayPresence, resolveUserPresence } from "../utils/presenceFormat";
import axios from "axios";
import BASE_URL from "../Pages/auth/baseURL";
import Search from "./navSearch";
import { useLocation, useSearchParams } from "react-router-dom";
import { FileText, Layers, BookOpen } from "lucide-react";
import { CodexaMark } from "./CodexaBrand";

const NavBar = ({ setSelectedChatUser, selectedChatUser }) => {
    const location = useLocation();
    const [searchParams] = useSearchParams();

    // Toolkit-specific navigation logic
    const isToolkit = location.pathname.startsWith("/app/toolkit");
    let activeTab = "docs";
    if (location.pathname.includes("/blogs") || searchParams.get("tab") === "blogs") {
        activeTab = "blogs";
    } else if (searchParams.get("tab") === "flashcards") {
        activeTab = "flashcards";
    }

    const handleToolkitTabClick = (tab) => {
        if (tab === "docs") navigate("/app/toolkit");
        if (tab === "flashcards") navigate("/app/toolkit?tab=flashcards");
        if (tab === "blogs") navigate("/app/toolkit/blogs");
    };

    const [showSidebar, setShowSidebar] = useState(false);
    const [isSidebarHovered, setIsSidebarHovered] = useState(false);
    const [isTeamsProjectsOpen, setIsTeamsProjectsOpen] = useState(false);
    const [indicatorStyle, setIndicatorStyle] = useState({ top: 0, height: 0, opacity: 0 });
    const navContainerRef = useRef(null);
    useEffect(() => {
        if (!isSidebarHovered) {
            setIsTeamsProjectsOpen(false);
        }
    }, [isSidebarHovered]);
    const [open, setOpen] = useState(false);
    const [activePage, setActivePage] = useState("Dashboard");

    useEffect(() => {
        const updateIndicator = () => {
            if (navContainerRef.current) {
                const activeEl = navContainerRef.current.querySelector('[data-active="true"]');
                if (activeEl) {
                    setIndicatorStyle({
                        top: activeEl.offsetTop,
                        height: activeEl.offsetHeight,
                        opacity: 1
                    });
                } else {
                    setIndicatorStyle(prev => ({ ...prev, opacity: 0 }));
                }
            }
        };

        const timer1 = setTimeout(updateIndicator, 10);
        const timer2 = setTimeout(updateIndicator, 320); // 320ms catches the end of the 300ms CSS max-height transition

        return () => {
            clearTimeout(timer1);
            clearTimeout(timer2);
        };
    }, [activePage, isSidebarHovered, isTeamsProjectsOpen]);

    const sidebarRef = useRef(null);
    const sidebarOverlayRef = useRef(null);
    const profileRef = useRef(null);
    const profileOverlayRef = useRef(null);
    const user = useSelector((store) => store?.user?.user?.DATA);
    const livePresenceMap = useSelector((store) => store?.presence?.byUserId || {});
    const navigate = useNavigate();

    // Sidebar functions
    const openSidebar = () => {
        setShowSidebar(true);
        window.dispatchEvent(new Event("mainSidebarOpened"));
        // Animate in after render
        setTimeout(() => {
            if (sidebarRef.current && sidebarOverlayRef.current) {
                gsap.fromTo(sidebarRef.current,
                    { x: -320 },
                    { x: 0, duration: 0.3, ease: "power2.out" }
                );
                gsap.fromTo(sidebarOverlayRef.current,
                    { opacity: 0 },
                    { opacity: 1, duration: 0.2, ease: "power2.out" }
                );
            }
        }, 0);
    };

    const closeSidebar = () => {
        if (!sidebarRef.current || !sidebarOverlayRef.current) {
            setShowSidebar(false);
            return;
        }
        const tl = gsap.timeline();
        tl.to(sidebarRef.current, {
            x: -320,
            duration: 0.3,
            ease: "power2.in"
        })
            .to(sidebarOverlayRef.current, {
                opacity: 0,
                duration: 0.2,
                ease: "power2.out",
                onComplete: () => setShowSidebar(false)
            }, 0);
    };

    // Profile functions
    const handleSidebarOverlayClick = (e) => {
        if (e.target === sidebarOverlayRef.current) {
            closeSidebar();
        }
    };



    // Close modals on Escape key
    useEffect(() => {
        const handleEscKey = (e) => {
            if (e.key === "Escape") {
                if (showSidebar) closeSidebar();
            }
        };

        document.addEventListener("keydown", handleEscKey);
        return () => document.removeEventListener("keydown", handleEscKey);
    }, [showSidebar]);

    const dispatch = useDispatch();
    const userNav = useSelector(store => store.user);
    const handelLogout = async () => {

        try {
            if (!userNav) {
                console.warn("No user is currently logged in.");
                return;
            }

            else {
                const resLogout = await axios.post(`${BASE_URL}/auth/signout`, {}, { withCredentials: true });
                dispatch(removeUser());
            }
        }
        catch (err) { console.error("Logout failed:", err); }
    }
    const allPages = [
        ...Pages,
        ...NextPages,
        ...ProfilePlace,
        ...SettingPlace,
    ];

    const getActivePage = () => {
        const path = location.pathname;

        const matched = [...allPages]
            .sort((a, b) => b.path.length - a.path.length)
            .find((item) => {
                const fullPath = `/app${item.path}`;

                return (
                    path === fullPath ||
                    path.startsWith(`${fullPath}/`)
                );
            });

        return matched?.name || "Dashboard";
    };

    useEffect(() => {
        setActivePage(getActivePage());
    }, [location]);




    return (
        <div>
            <div className="">

                {/* Left side - Menu button */}
                <div className="NavStart flex justify-center items-center gap-2.5">

                    {/* Main sidebar modal */}

                    {/* Fixed Mini Sidebar */}
                    <aside
                        className={`fixed left-3 sm:left-4 top-1/2 -translate-y-1/2 h-[85vh] bg-theme-bg-inverted border border-theme-border-primary/10 shadow-2xl z-50 transition-all duration-300 flex flex-col overflow-hidden rounded-[2rem] ${isSidebarHovered ? 'w-64' : 'w-[64px]'}`}
                        onMouseEnter={() => setIsSidebarHovered(true)}
                        onMouseLeave={() => setIsSidebarHovered(false)}
                    >

                        {/* Sidebar header */}
                        <div className={`flex items-center ${isSidebarHovered ? 'justify-between p-3' : 'justify-center py-3'} border-b mb-2 pb-4 relative top-1 border-theme-border-primary/10 shrink-0`} >
                            <div className={`top flex ${isSidebarHovered ? 'gap-3' : 'justify-center w-full'}`}>
                                <div className={`flex items-center ${isSidebarHovered ? 'gap-2' : 'justify-center w-full'}`}>
                                    <CodexaMark
                                        onClick={() => navigate("/app/dashboard")}
                                        className={`${isSidebarHovered ? 'w-[38px] ml-1' : 'w-[40px]'} h-auto cursor-pointer text-theme-text-inverted transition-all duration-300`}
                                    />
                                </div>
                                <div className={`flex flex-col items-start gap-1 transition-opacity duration-300 ${isSidebarHovered ? 'opacity-100' : 'opacity-0 hidden'}`}>
                                    <span className="text-lg font-bold text-theme-text-inverted whitespace-nowrap">CodeSarthi</span>
                                    <p className="text-[10px] text-theme-text-inverted-muted mt-[-8px] whitespace-nowrap">Empowering Dev Workflows</p>
                                </div>
                            </div>


                        </div>

                        {/* Scrollable Navigation links */}
                        <div className="flex-1 overflow-y-auto scrollbar-none overflow-x-hidden custom-scrollbar p-2 pb-6 relative" ref={navContainerRef}>
                            {/* Sliding Background Indicator */}
                            <div
                                className={`absolute left-1/2 -translate-x-1/2 transition-all duration-300 ease-in-out pointer-events-none ${isSidebarHovered ? 'w-[calc(100%-16px)] rounded-xl bg-gradient-to-r from-theme-text-inverted/20 to-theme-text-inverted/5' : 'w-10 rounded-full bg-theme-text-inverted/10'}`}
                                style={{
                                    top: indicatorStyle.top + (isSidebarHovered ? 0 : (indicatorStyle.height - 40) / 2),
                                    height: isSidebarHovered ? indicatorStyle.height : '40px',
                                    opacity: indicatorStyle.opacity,
                                }}
                            ></div>
                            <nav className="p-1 space-y-1 border-b mb-5 pb-5 border-theme-text-inverted/10">
                                {Pages.map((item) => (
                                    <button
                                        key={item.id}
                                        onClick={() => {
                                            setActivePage(item.name); closeSidebar(); navigate(`/app${item.path}`)
                                        }}
                                        data-active={activePage === item.name}
                                        className={`group relative flex items-center py-2.5 w-full text-left ${isSidebarHovered ? 'px-4 gap-3' : 'justify-center'} text-theme-text-inverted ${activePage !== item.name ? "hover:bg-theme-text-inverted/10" : ""} rounded-xl`}
                                    >
                                        <span className={`absolute left-1.5 w-1.5 h-6 rounded-full transition-all duration-200 ${activePage === item.name && isSidebarHovered ? "bg-theme-text-inverted " : "bg-transparent opacity-0"}`}></span>

                                        <span className={`font-medium transition-all duration-200 ${activePage === item.name ? "font-semibold" : "font-normal"}`}>
                                            {item.icon}
                                        </span>
                                        <span className={`font-medium transition-all duration-200 whitespace-nowrap ${activePage === item.name ? "font-semibold" : "font-normal"} ${isSidebarHovered ? 'opacity-100' : 'opacity-0 hidden w-0'}`}>{item.name}</span>
                                    </button>
                                ))}



                            </nav>
                            <nav className="p-1 space-y-1 border-b mb-5 pb-5 border-theme-text-inverted/10">
                                {/* Teams & Projects Dropdown */}
                                <div>
                                    <button
        onClick={() => setIsTeamsProjectsOpen(!isTeamsProjectsOpen)}
        data-active={(!isSidebarHovered || !isTeamsProjectsOpen) && NextPages.some(p => p.name === activePage)}
        className={`group relative flex items-center ${isSidebarHovered ? 'justify-between px-4' : 'justify-center'} py-2.5 w-full text-left text-theme-text-inverted hover:text-theme-text-inverted hover:bg-theme-text-inverted/10 rounded-xl`}
    >
        <div className={`flex items-center ${isSidebarHovered ? 'gap-3' : ''}`}>
            <span className="font-medium font-normal flex items-center justify-center">
                {(!isSidebarHovered && NextPages.find(p => p.name === activePage)) ? (
                    NextPages.find(p => p.name === activePage).icon
                ) : (
                    <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24">
                        <path fill="currentColor" d="M12 10a4 4 0 1 0 0-8a4 4 0 0 0 0 8m-6.5 3a2.5 2.5 0 1 0 0-5a2.5 2.5 0 0 0 0 5M21 10.5a2.5 2.5 0 1 1-5 0a2.5 2.5 0 0 1 5 0m-9 .5a5 5 0 0 1 5 5v6H7v-6a5 5 0 0 1 5-5m-7 5c0-.693.1-1.362.288-1.994l-.17.014A3.5 3.5 0 0 0 2 17.5V22h3zm17 6v-4.5a3.5 3.5 0 0 0-3.288-3.494c.187.632.288 1.301.288 1.994v6z"></path>
                    </svg>
                )}
            </span>
            <span className={`font-medium font-normal whitespace-nowrap ${isSidebarHovered ? 'opacity-100' : 'opacity-0 hidden w-0'}`}>Teams & Projects</span>
        </div>
                                        <svg
                                            xmlns="http://www.w3.org/2000/svg"
                                            className={`h-4 w-4 transition-transform duration-300 ${isTeamsProjectsOpen ? "rotate-180" : ""} ${isSidebarHovered ? 'opacity-100' : 'opacity-0 hidden w-0'}`}
                                            fill="none"
                                            viewBox="0 0 24 24"
                                            stroke="currentColor"
                                        >
                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                                        </svg>
                                    </button>

                                    {/* Dropdown Items */}
                                    <div className={`overflow-hidden transition-all duration-300 ease-in-out ${isTeamsProjectsOpen ? "max-h-[1000px] opacity-100" : "max-h-0 opacity-0"}`}>
                                        <div className={`mt-1 space-y-1 ${isSidebarHovered ? 'pl-4' : 'pl-0'}`}>
                                            {NextPages.map((item) => (
                                                <button
                                                    key={item.id}
                                                    onClick={() => {
                                                        setActivePage(item.name); closeSidebar(); navigate(`/app${item.path}`)
                                                    }}
                                                    data-active={isSidebarHovered && isTeamsProjectsOpen && activePage === item.name}
                                                    className={`group relative flex items-center py-2 w-full text-left text-sm ${isSidebarHovered ? 'px-4 gap-3' : 'justify-center'} text-theme-text-inverted ${activePage !== item.name ? "hover:bg-theme-text-inverted/10" : ""} rounded-xl`}
                                                >
                                                    <span className={`absolute left-1.5 w-1 h-4 rounded-full transition-all duration-200 ${activePage === item.name && isSidebarHovered ? "bg-theme-text-inverted" : "bg-transparent opacity-0"}`}></span>
                                                    <span className="flex items-center justify-center opacity-80">
                                                        {item.icon}
                                                    </span>
                                                    <span className={`transition-all duration-200 whitespace-nowrap ${activePage === item.name ? "font-semibold" : "font-normal"} ${isSidebarHovered ? 'opacity-100' : 'opacity-0 hidden w-0'}`}>{item.name}</span>
                                                </button>
                                            ))}
                                        </div>
                                    </div>
                                </div>

                                {/* Toolkit - standalone below Teams & Projects */}
                                <button
                                    onClick={() => {
                                        setActivePage(ToolkitPage.name); closeSidebar(); navigate(`/app${ToolkitPage.path}`)
                                    }}
                                    data-active={activePage === ToolkitPage.name}
                                    className={`group relative flex items-center py-2.5 w-full text-left ${isSidebarHovered ? 'px-4 gap-3' : 'justify-center'} text-theme-text-inverted ${activePage !== ToolkitPage.name ? "hover:bg-theme-text-inverted/10" : ""} rounded-xl`}
                                >
                                    <span className={`absolute left-1.5 w-1.5 h-6 rounded-full transition-all duration-200 ${activePage === ToolkitPage.name && isSidebarHovered ? "bg-theme-text-inverted" : "bg-transparent opacity-0"}`}></span>
                                    <span className={`font-medium transition-all duration-200 ${activePage === ToolkitPage.name ? "font-semibold" : "font-normal"}`}>
                                        {ToolkitPage.icon}
                                    </span>
                                    <span className={`font-medium transition-all duration-200 whitespace-nowrap ${activePage === ToolkitPage.name ? "font-semibold" : "font-normal"} ${isSidebarHovered ? 'opacity-100' : 'opacity-0 hidden w-0'}`}>{ToolkitPage.name}</span>
                                </button>
                            </nav>
                        </div>

                        {/* Sidebar Bottom - Profile & Chat */}
                        <div className="shrink-0 p-3 mt-auto border-t border-theme-border-primary/10 flex justify-center w-full">
                            {(activePage !== "Discussions" || !selectedChatUser?.info) && (
                                
        <button
            onClick={() => navigate('/app/account')}
            className={`group flex items-center ${isSidebarHovered ? 'w-full gap-3 px-2' : 'justify-center'} cursor-pointer transition-all duration-300`}
            aria-label="Open profile menu"
        >
            <div className={`shrink-0 h-11 w-11 rounded-full overflow-hidden bg-theme-text-inverted/10 relative flex items-center justify-center ${user?.tier === "Saarthi Pro"
                ? "border-2 border-[#d4af37] shadow-[0_0_10px_rgba(212,175,55,0.4)]"
                : user?.tier === "Saarthi Team"
                    ? "border-2 border-[#3b82f6] shadow-[0_0_10px_rgba(59,130,246,0.4)]"
                    : ""
                }`}>
                <img
                    src={user?.photoUrl?.url}
                    alt="Profile"
                    className="h-full w-full object-cover transition-all duration-500"
                />
            </div>
            <div className={`flex flex-col items-start overflow-hidden text-left transition-all duration-300 ${isSidebarHovered ? 'opacity-100 w-full' : 'opacity-0 hidden w-0'}`}>
                <span className="text-sm font-bold text-theme-text-inverted truncate w-full">{user?.firstName} {user?.lastName}</span>
                <span className="text-[11px] text-theme-text-inverted-muted truncate w-full">{user?.gmail}</span>
            </div>
        </button>
    

                            )}


                            {activePage === "Discussions" && selectedChatUser.info !== null && (

                                <div className={`bg-theme-text-inverted/10 flex rounded-full p-1 ${isSidebarHovered ? "flex-row items-center gap-1 h-12" : "flex-col items-center gap-2 w-12 mx-auto"}`}>
                                    <button
                                        onClick={() => setSelectedChatUser({ ...selectedChatUser, isOpenTab: true })}
                                        className={`shrink-0 h-10 w-10 rounded-full overflow-hidden bg-theme-text-inverted/10 cursor-pointer transition-all duration-300 border-2 ${
                                            selectedChatUser?.info?.type === 'saved_messages'
                                                ? "border-zinc-500"
                                                : (() => {
                                                    const cid = selectedChatUser?.info?._id || selectedChatUser?.info?.userId || selectedChatUser?.info?.id;
                                                    const merged = resolveUserPresence(cid ? livePresenceMap[String(cid)] : null, selectedChatUser?.info);
                                                    return computeDisplayPresence(merged).ringClass;
                                                })()
                                        } relative group`}
                                        aria-label="Open profile menu"
                                    >
                                        <div className="h-full w-full rounded-full overflow-hidden  ">
                                            <img
                                                src={selectedChatUser?.info?.photoUrl?.url || user?.photoUrl?.url}
                                                alt="Profile"
                                                className="h-full w-full object-cover transition-all duration-500   "
                                            />
                                        </div>

                                    </button>

                                    <span className={`flex items-center animate-pulse ${isSidebarHovered ? "flex-row h-10" : "hidden"}`}>
                                        <svg className="rotate-[270deg] w-4 h-4 sm:w-5 sm:h-5" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">
                                            <path fill="currentColor" d="M16.21 16H7.79a1.76 1.76 0 0 1-1.59-1a2.1 2.1 0 0 1 .26-2.21l4.21-5.1a1.76 1.76 0 0 1 2.66 0l4.21 5.1A2.1 2.1 0 0 1 17.8 15a1.76 1.76 0 0 1-1.59 1"></path>
                                        </svg>
                                        <svg className="rotate-[270deg] w-4 h-4 sm:w-5 sm:h-5" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">
                                            <path fill="currentColor" d="M16.21 16H7.79a1.76 1.76 0 0 1-1.59-1a2.1 2.1 0 0 1 .26-2.21l4.21-5.1a1.76 1.76 0 0 1 2.66 0l4.21 5.1A2.1 2.1 0 0 1 17.8 15a1.76 1.76 0 0 1-1.59 1"></path>
                                        </svg>
                                        <svg className="rotate-[270deg] w-4 h-4 sm:w-5 sm:h-5" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">
                                            <path fill="currentColor" d="M16.21 16H7.79a1.76 1.76 0 0 1-1.59-1a2.1 2.1 0 0 1 .26-2.21l4.21-5.1a1.76 1.76 0 0 1 2.66 0l4.21 5.1A2.1 2.1 0 0 1 17.8 15a1.76 1.76 0 0 1-1.59 1"></path>
                                        </svg>
                                    </span>

                                    <button
                                        onClick={() => navigate('/app/account')}
                                        className={`shrink-0 h-12 w-12  overflow-hidden bg-theme-text-inverted/10 cursor-pointer transition-all duration-300 relative group flex items-center justify-center ${user?.tier === "Saarthi Pro"
                                            ? "border-2 border-[#d4af37] shadow-[0_0_10px_rgba(212,175,55,0.4)]"
                                            : user?.tier === "Saarthi Team"
                                                ? "border-2 border-[#3b82f6] shadow-[0_0_10px_rgba(59,130,246,0.4)]"
                                                : "border-2 border-[#0070F3]"
                                            }`}
                                        aria-label="Open profile menu"
                                    >
                                        <div className="h-full w-full rounded-full overflow-hidden  ">
                                            <img
                                                src={user?.photoUrl?.url}
                                                alt="Profile"
                                                className="h-full w-full object-cover transition-all duration-500   "
                                            />
                                        </div>

                                    </button>
                                </div>
                            )}


                        </div>
                    </aside>


                    
                </div >

                {isToolkit && (
                    <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 md:absolute md:top-1/2 md:-translate-y-1/2 md:bottom-auto flex items-center justify-center pointer-events-auto">
                        <div className="inline-flex items-center gap-1 rounded-full md:rounded-2xl bg-[#0d0d12]/95 border border-theme-border-primary/10 p-1.5 shadow-[0_8px_30px_rgb(0,0,0,0.6)] md:shadow-inner backdrop-blur-xl transition-all duration-300 hover:border-white/20">
                            <button
                                type="button"
                                onClick={() => handleToolkitTabClick("docs")}
                                className={`flex items-center gap-2 px-4 py-2 md:py-1.5 rounded-full md:rounded-xl text-sm font-bold transition-all duration-200 cursor-pointer ${activeTab === "docs"
                                    ? "bg-white text-black shadow-[0_0_15px_rgba(255,255,255,0.25)] scale-[1.02]"
                                    : "text-theme-text-muted hover:text-theme-text-primary hover:bg-theme-border-theme-text-inverted/10/5"
                                    }`}
                            >
                                <FileText size={14} className={activeTab === "docs" ? "text-black" : "text-theme-text-muted"} />
                                <span>Docs</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => handleToolkitTabClick("flashcards")}
                                className={`flex items-center gap-2 px-4 py-2 md:py-1.5 rounded-full md:rounded-xl text-sm font-bold transition-all duration-200 cursor-pointer ${activeTab === "flashcards"
                                    ? "bg-white text-black shadow-[0_0_15px_rgba(255,255,255,0.25)] scale-[1.02]"
                                    : "text-theme-text-muted hover:text-theme-text-primary hover:bg-theme-border-theme-text-inverted/10/5"
                                    }`}
                            >
                                <Layers size={14} className={activeTab === "flashcards" ? "text-black" : "text-theme-text-muted"} />
                                <span>Flashcards</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => handleToolkitTabClick("blogs")}
                                className={`flex items-center gap-2 px-4 py-2 md:py-1.5 rounded-full md:rounded-xl text-sm font-bold transition-all duration-200 cursor-pointer ${activeTab === "blogs"
                                    ? "bg-white text-black shadow-[0_0_15px_rgba(255,255,255,0.25)] scale-[1.02]"
                                    : "text-theme-text-muted hover:text-theme-text-primary hover:bg-theme-border-theme-text-inverted/10/5"
                                    }`}
                            >
                                <BookOpen size={14} className={activeTab === "blogs" ? "text-black" : "text-theme-text-muted"} />
                                <span>Blogs</span>
                            </button>
                        </div>
                    </div>
                )}



                {/* Right side - Profile button */}
                <div className="fixed top-4 right-6 z-50 flex gap-2 items-center pointer-events-auto">
                    {activePage === "Discussions" && selectedChatUser?.info && < div onClick={() => setSelectedChatUser({ info: null })} className="relative md:hidden flex  items-center bg-[#212121] p-2 rounded-full justify-center text-theme-text-primary/50 hover:text-[#fff] transition-all duration-300">
                        <svg className="rotate-[270deg]" xmlns="http://www.w3.org/2000/svg" width="1em" height="1em" viewBox="0 0 80 80">
                            <g fill="none">
                                <path fill="currentColor" d="M36.964 17.7a3 3 0 1 1 6 .004zm3 .078l3 .002zm0 .889l-3-.003zm0 .888l3 .002zm-.001.89l3 .001zm-.001.888l-3-.002zm0 .889h-3v-.002zm3 20.074a3 3 0 0 1-6 0zm-6 .037a3 3 0 0 1 6 0zm6 21.667a3 3 0 0 1-6 0zm.002-46.296v.075l-6-.003V17.7zm0 .075v.89l-6-.005v-.888zm0 .89v.888l-6-.004v-.889zm0 .888l-.001.89l-6-.005v-.889zm-.001.89l-.001.888l-6-.004v-.889zm-.001.888v.889l-6-.004v-.889zm0 .887v20.074h-6V22.222zm0 20.111V64h-6V42.333z"></path>
                                <path stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth={6} d="m15.11 39.11l21.177-21.176a5.25 5.25 0 0 1 7.425 0l21.176 21.177"></path>
                            </g>
                        </svg>
                    </div>}
                    
            </div >
        </div >
        </div >
    );
};
export default NavBar;
