import React, { useState, useEffect } from "react";
import { useSelector, useDispatch } from "react-redux";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import { removeUser } from "../utils/userSlice";
import BASE_URL from "./auth/baseURL";
import { WritingBenchContent, ExpandableMistBlock } from "../components/WritingBench";

// Icons
import {
    User,
    Settings,
    LogOut,
    UserRoundCheck,
    UserRound,
    Sun,
    Moon,
    Users,
    Building2,
    Briefcase,
    FileText,
    Code2,
    ChevronRight,
    Github
} from "lucide-react";

const Account = () => {
    const user = useSelector((store) => store.user.user?.DATA || store.user.user);
    const dispatch = useDispatch();
    const navigate = useNavigate();

    // Theme toggle state
    const [theme, setTheme] = useState(
        document.documentElement.getAttribute("data-theme") || "dark"
    );

    useEffect(() => {
        const observer = new MutationObserver((mutations) => {
            mutations.forEach((mutation) => {
                if (mutation.attributeName === "data-theme") {
                    setTheme(document.documentElement.getAttribute("data-theme") || "dark");
                }
            });
        });

        observer.observe(document.documentElement, {
            attributes: true
        });

        return () => observer.disconnect();
    }, []);

    const toggleTheme = () => {
        const newTheme = theme === "light" ? "dark" : "light";
        document.documentElement.setAttribute("data-theme", newTheme);
        localStorage.setItem("theme", newTheme);
        setTheme(newTheme);
    };

    const handleLogout = async () => {
        try {
            await axios.post(`${BASE_URL}/auth/signout`, {}, { withCredentials: true });
            dispatch(removeUser());
            navigate("/login");
        } catch (err) {
            console.error("Logout error", err);
        }
    };

    if (!user) {
        return (
            <div className="h-full w-full flex items-center justify-center bg-theme-bg-primary">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-theme-text-primary"></div>
            </div>
        );
    }

    const navGroups = [
        {
            title: "Profile",
            items: [
                { name: "Edit Profile", icon: <User size={16} />, path: "/app/editprofile", desc: "Update your identity and tech stack" },
                {
                    name: "GitHub Connection",
                    icon: <Github size={16} />,
                    path: "/app/editprofile",
                    desc: user?.github?.connected && user?.github?.username
                        ? `Connected as @${user.github.username}`
                        : "Connect GitHub to analyze repos and verify PRs"
                }
            ]
        },
        {
            title: "Network",
            items: [
                { name: "Connections", icon: <Users size={16} />, path: "/app/connections", desc: "Manage your developer network" },
                { name: "Requested Users", icon: <UserRoundCheck size={16} />, path: "/app/requestedUser", desc: "View outgoing connection requests" },
                { name: "Received Requests", icon: <UserRound size={16} />, path: "/app/requestreceived", desc: "Review incoming requests" }
            ]
        },
        {
            title: "Account",
            items: [
                { name: "Settings", icon: <Settings size={16} />, path: "/app/settings", desc: "App preferences and configurations" }
            ]
        }
    ];

    return (
        <div className="h-full w-full bg-theme-bg-primary text-theme-text-primary overflow-y-auto scrollbar-none custom-scrollbar flex justify-center p-6 sm:p-10 lg:p-16">
            <div className="w-full max-w-5xl flex flex-col lg:flex-row gap-12 lg:gap-24 animate-fade-in-up">

                {/* LEFT COLUMN: Profile Identity & Stack */}
                <div className="w-full lg:w-[45%] flex flex-col space-y-12 lg:space-y-16 shrink-0">

                    {/* Header Section */}
                    <div className="flex flex-col gap-6 relative">
                        <div className="flex justify-between items-start">
                            <div className="relative group">
                                <div className={`h-24 w-24 sm:h-28 sm:w-28 rounded-full overflow-hidden transition-transform duration-300 group-hover:scale-105 shadow-sm ${user?.tier === "Saarthi Pro" ? "ring-2 ring-[#d4af37]/40 ring-offset-4 ring-offset-theme-bg-primary" : "border border-theme-border-primary/10"}`}>
                                    <img
                                        src={user?.photoUrl?.url}
                                        alt="Profile"
                                        className="h-full w-full object-cover"
                                    />
                                </div>
                            </div>

                            <button
                                onClick={toggleTheme}
                                className="p-2.5 rounded-full hover:bg-theme-bg-secondary text-theme-text-muted hover:text-theme-text-primary transition-all duration-300"
                                aria-label="Toggle theme"
                            >
                                {theme === "light" ? <Moon size={20} /> : <Sun size={20} />}
                            </button>
                        </div>

                        <div className="flex flex-col gap-1.5">
                            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-theme-text-primary">
                                {user.firstName} {user.lastName}
                            </h1>
                            <div className="flex items-center gap-3">
                                <span className="text-sm font-medium text-theme-text-muted">{user.gmail}</span>
                                {user.tier === "Saarthi Pro" && (
                                    <>

                                        <span className="w-1 h-1 rounded-full bg-theme-border-primary/20"></span>
                                        <span className="text-[10px] font-bold tracking-widest uppercase text-[#d4af37]">Saarthi Pro</span>
                                    </>
                                )}
                            </div>
                        </div>
                    </div>

                    {/* Profile Information Blocks */}
                    {(user.college || user.profession || user.about) && (
                        <div className="flex flex-col gap-8">
                            {(user.college || user.profession) && (
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-8">
                                    {user.college && (
                                        <div className="flex flex-col gap-1.5">
                                            <span className="text-[10px] font-bold text-theme-text-muted tracking-[0.2em] uppercase flex items-center gap-2">
                                                <Building2 size={14} className="opacity-60" /> Institution
                                            </span>
                                            <span className="text-sm font-medium text-theme-text-primary">{user.college}</span>
                                        </div>
                                    )}
                                    {user.profession && (
                                        <div className="flex flex-col gap-1.5">
                                            <span className="text-[10px] font-bold text-theme-text-muted tracking-[0.2em] uppercase flex items-center gap-2">
                                                <Briefcase size={14} className="opacity-60" /> Profession
                                            </span>
                                            <span className="text-sm font-medium text-theme-text-primary">{user.profession}</span>
                                        </div>
                                    )}
                                </div>
                            )}

                            {user.about && (
                                <div className="flex flex-col gap-1.5">
                                    <span className="text-[10px] font-bold text-theme-text-muted tracking-[0.2em] uppercase flex items-center gap-2">
                                        <FileText size={14} className="opacity-60" /> Bio
                                    </span>
                                    <div className="max-w-md rounded-2xl bg-[#0b0c0f] px-4 py-3">
                                        <ExpandableMistBlock collapsedHeight={140} mistColor="#0b0c0f">
                                            <WritingBenchContent
                                                value={user.about}
                                                fallbackMode="markdown"
                                                className="wb-inline-compact"
                                            />
                                        </ExpandableMistBlock>
                                    </div>
                                </div>
                            )}
                        </div>
                    )}

                    {/* Tech Stack */}
                    {user.skills && user.skills.length > 0 && (
                        <div className="flex flex-col gap-4">
                            <span className="text-[10px] font-bold text-theme-text-muted tracking-[0.2em] uppercase flex items-center gap-2">
                                <Code2 size={14} className="opacity-60" /> Tech Stack
                            </span>
                            <div className="flex flex-wrap gap-2">
                                {user.skills.map((skill, idx) => {
                                    const sName = skill?.name || skill;
                                    const sCat = skill?.category && skill.category !== "uncategorized" ? skill.category : null;
                                    if (sName === "No skills added yet") return null;
                                    return (
                                        <div key={idx} className="flex items-center gap-2 px-2.5 py-1.5 rounded-md bg-theme-bg-secondary hover:bg-theme-bg-tertiary transition-all duration-200 hover:-translate-y-[1px] cursor-default border border-transparent hover:border-theme-border-primary/5">
                                            <span className="text-[13px] font-semibold text-theme-text-primary">{sName}</span>
                                            {sCat && (
                                                <span className="text-[9px] font-semibold text-theme-text-muted uppercase tracking-wider">
                                                    {sCat}
                                                </span>
                                            )}
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    )}
                </div>

                {/* RIGHT COLUMN: Navigation */}
                <div className="w-full lg:w-[55%] flex flex-col h-full lg:pt-4">
                    <div className="flex flex-col gap-10">
                        {navGroups.map((group, gIdx) => (
                            <div key={gIdx} className="flex flex-col gap-3">
                                <span className="text-[10px] font-bold text-theme-text-muted tracking-[0.2em] uppercase px-3">
                                    {group.title}
                                </span>
                                <div className="flex flex-col">
                                    {group.items.map((item, iIdx) => (
                                        <button
                                            key={iIdx}
                                            onClick={() => navigate(item.path)}
                                            className="group flex items-center justify-between p-3 px-3 rounded-xl hover:bg-theme-bg-secondary transition-colors duration-200 text-left"
                                        >
                                            <div className="flex items-center gap-4">
                                                <div className="text-theme-text-muted group-hover:text-theme-text-primary transition-colors">
                                                    {item.icon}
                                                </div>
                                                <div className="flex flex-col">
                                                    <span className="text-sm font-semibold text-theme-text-primary group-hover:translate-x-0.5 transition-transform duration-200">
                                                        {item.name}
                                                    </span>
                                                    {item.desc && (
                                                        <span className="text-xs font-medium text-theme-text-muted mt-0.5">
                                                            {item.desc}
                                                        </span>
                                                    )}
                                                </div>
                                            </div>
                                            <div className="opacity-0 group-hover:opacity-100 -translate-x-2 group-hover:translate-x-0 transition-all duration-200 text-theme-text-muted">
                                                <ChevronRight size={16} />
                                            </div>
                                        </button>
                                    ))}
                                </div>
                            </div>
                        ))}

                        {/* Sign Out Action */}
                        <div className="flex flex-col pt-6 border-t border-theme-border-primary/5 mt-auto mb-10">
                            <button
                                onClick={handleLogout}
                                className="group flex items-center gap-3 p-3 px-4 rounded-xl hover:bg-red-500/10 text-theme-text-muted hover:text-red-500 transition-colors duration-200 w-fit"
                            >
                                <LogOut size={16} className="group-hover:scale-110 transition-transform duration-200" />
                                <span className="text-sm font-semibold">Sign out</span>
                            </button>
                        </div>
                    </div>
                </div>

            </div>
        </div>
    );
};

export default Account;
