import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import OpenCodexaButton from "./OpenCodexaButton";
import { CodexaWordmark } from "@/components/CodexaBrand";

const socials = [
    {
        icon: (<svg xmlns="http://www.w3.org/2000/svg" width="1.7em" height="1.7em" viewBox="0 0 24 24">
            <g fill="none" stroke="#b5b3b3ff" strokeWidth={2}>
                <rect width={14} height={14} x={5} y={5} rx={4}></rect>
                <path strokeLinecap="round" d="M15.9 8.1v.01"></path>
                <circle cx={12} cy={12} r={3}></circle>
            </g>
        </svg>), label: "Instagram", href: "https://www.instagram.com/codexak06/"
    },
    {
        icon: (<svg xmlns="http://www.w3.org/2000/svg" width="1.7em" height="1.7em" viewBox="0 0 24 24">
            <g fill="none">
                <path fill="#b5b3b3ff" fillOpacity={0.16} fillRule="evenodd" d="M22.54 6.42a2.77 2.77 0 0 0-1.945-1.957C18.88 4 12 4 12 4s-6.88 0-8.595.463A2.77 2.77 0 0 0 1.46 6.42C1 8.148 1 11.75 1 11.75s0 3.602.46 5.33a2.77 2.77 0 0 0 1.945 1.958C5.121 19.5 12 19.5 12 19.5s6.88 0 8.595-.462a2.77 2.77 0 0 0 1.945-1.958c.46-1.726.46-5.33.46-5.33s0-3.602-.46-5.33M9.75 8.479v6.542l5.75-3.271z" clipRule="evenodd"></path>
                <path stroke="#b5b3b3ff" strokeLinejoin="round" strokeMiterlimit={10} strokeWidth={1.5} d="M20.595 4.463A2.77 2.77 0 0 1 22.54 6.42c.46 1.728.46 5.33.46 5.33s0 3.604-.46 5.33a2.77 2.77 0 0 1-1.945 1.958C18.88 19.5 12 19.5 12 19.5s-6.879 0-8.595-.462A2.77 2.77 0 0 1 1.46 17.08C1 15.353 1 11.75 1 11.75s0-3.602.46-5.33a2.77 2.77 0 0 1 1.945-1.957C5.12 4 12 4 12 4s6.88 0 8.595.463Z"></path>
                <path stroke="#b5b3b3ff" strokeLinejoin="round" strokeMiterlimit={10} strokeWidth={1.5} d="M9.75 15.021V8.48l5.75 3.271z"></path>
            </g>
        </svg>), label: "YouTube", href: "https://www.youtube.com/@Codexa-ZENITH"
    },
    {
        icon: (<svg xmlns="http://www.w3.org/2000/svg" width="1.7em" height="1.7em" viewBox="0 0 24 24">
            <path fill="#b5b3b3ff" d="M7.125 3.75h9.75c.813 0 1.468 0 2 .043c.546.045 1.026.14 1.47.366a3.75 3.75 0 0 1 1.64 1.639c.226.444.32.924.365 1.47q.01.12.016.247a.75.75 0 0 1 .014.336c.013.41.013.879.013 1.417v5.464c0 .813 0 1.469-.043 2c-.045.546-.14 1.026-.366 1.47a3.75 3.75 0 0 1-1.639 1.64c-.444.226-.924.32-1.47.365c-.532.043-1.187.043-2 .043h-9.75c-.813 0-1.468 0-2-.043c-.546-.045-1.026-.14-1.47-.366a3.75 3.75 0 0 1-1.639-1.639c-.226-.444-.32-.924-.365-1.47c-.044-.531-.044-1.187-.044-2V9.268c0-.538 0-1.007.013-1.417a.75.75 0 0 1 .014-.336q.007-.128.017-.246c.044-.547.139-1.027.365-1.471a3.75 3.75 0 0 1 1.639-1.64c.444-.226.924-.32 1.47-.365c.532-.043 1.187-.043 2-.043M20.85 7.341c-.038-.423-.105-.672-.202-.862a2.25 2.25 0 0 0-.983-.984c-.198-.1-.459-.17-.913-.207c-.462-.037-1.057-.038-1.909-.038H7.157c-.852 0-1.446 0-1.91.038c-.453.037-.714.107-.911.207a2.25 2.25 0 0 0-.984.984c-.096.19-.164.439-.202.862l6.604 4.403c1.01.674 1.363.895 1.722.981a2.25 2.25 0 0 0 1.048 0c.36-.086.711-.307 1.723-.981z"></path>
        </svg>), label: "Email", href: "mailto:codexa.headmail@gmail.com"
    },
    {
        icon: (<svg xmlns="http://www.w3.org/2000/svg" width="1.7em" height="1.7em" viewBox="0 0 24 24">
            <path fill="#b5b3b3ff" d="M12 2A10 10 0 0 0 2 12c0 4.42 2.87 8.17 6.84 9.5c.5.08.66-.23.66-.5v-1.69c-2.77.6-3.36-1.34-3.36-1.34c-.46-1.16-1.11-1.47-1.11-1.47c-.91-.62.07-.6.07-.6c1 .07 1.53 1.03 1.53 1.03c.87 1.52 2.34 1.07 2.91.83c.09-.65.35-1.09.63-1.34c-2.22-.25-4.55-1.11-4.55-4.92c0-1.11.38-2 1.03-2.71c-.1-.25-.45-1.29.1-2.64c0 0 .84-.27 2.75 1.02c.79-.22 1.65-.33 2.5-.33s1.71.11 2.5.33c1.91-1.29 2.75-1.02 2.75-1.02c.55 1.35.2 2.39.1 2.64c.65.71 1.03 1.6 1.03 2.71c0 3.82-2.34 4.66-4.57 4.91c.36.31.69.92.69 1.85V21c0 .27.16.59.67.5C19.14 20.16 22 16.42 22 12A10 10 0 0 0 12 2"></path>
        </svg>), label: "GitHub", href: "https://github.com/Vineet-Chandel/Codexa"
    },
];

const platformCategories = [
    [
        {
            title: "AI IMPACT",
            items: [
                { name: "AI Code Reviews", desc: "Catch security risks, bugs, and spec mismatches", icon: <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><circle cx="10" cy="13" r="2"></circle><path d="m14 17-2.5-2.5"></path></svg>, path: "/ai-code-reviews" },
                { name: "Environments Vault", desc: "100% Free, End-to-End Encrypted Secret Sharing", icon: <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect><path d="M7 11V7a5 5 0 0110 0v4"></path></svg>, path: "/environments-vault" },
                { name: "Measure AI Impact", desc: "Track AI adoption and tie it to delivery outcomes", icon: <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><circle cx="12" cy="12" r="10"></circle><path d="m12 8 4 4"></path><path d="M12 16h.01"></path></svg>, path: "/measure-ai" },
                { name: "MCP Server", desc: "Chat with your data to spot patterns and boost output", icon: <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><rect x="2" y="2" width="20" height="8" rx="2" ry="2"></rect><rect x="2" y="14" width="20" height="8" rx="2" ry="2"></rect><line x1="6" y1="6" x2="6.01" y2="6"></line><line x1="6" y1="18" x2="6.01" y2="18"></line></svg>, path: "/mcp-server" }
            ]
        },
        {
            title: "EFFICIENCY",
            items: [
                { name: "DevOps Workflow Automation", desc: "Policy-based PR routing, approvals, and tests", icon: <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"></path><polyline points="3.27 6.96 12 12.01 20.73 6.96"></polyline><line x1="12" y1="22.08" x2="12" y2="12"></line></svg>, path: "/devops-automation" },
                { name: "AI Powered Support", desc: "Unify AI and human code delivery in one clear view", icon: <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"></path></svg>, path: "/ai-support" }
            ]
        }
    ],
    [
        {
            title: "PREDICTABLE DELIVERY",
            items: [
                { name: "Resource Allocation", desc: "Cost initiatives and shape your investment strategy", icon: <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M4 22h14a2 2 0 0 0 2-2V7.5L14.5 2H6a2 2 0 0 0-2 2v4"></path><polyline points="14 2 14 8 20 8"></polyline><path d="M2 15h10"></path><path d="M2 18h10"></path></svg>, path: "/resource-allocation" },
                { name: "Cost Capitalization", desc: "Capitalize engineering costs with audit-ready reports", icon: <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><circle cx="12" cy="12" r="10"></circle><path d="M12 8v8"></path><path d="M8 12h8"></path></svg>, path: "/cost-capitalization" },
                { name: "Dev Team Management", desc: "Set targets and tie throughput to business outcomes", icon: <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle><path d="M23 21v-2a4 4 0 0 0-3-3.87"></path><path d="M16 3.13a4 4 0 0 1 0 7.75"></path></svg>, path: "/team-management" }
            ]
        },
        {
            title: "DEVELOPER EXPERIENCE",
            items: [
                { name: "Optimization", desc: "Surface friction with feedback and MCP insights", icon: <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><circle cx="12" cy="12" r="3"></circle><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"></path></svg>, path: "/optimization" },
                { name: "Reporting", desc: "Spot what's working and what needs attention", icon: <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="16" y1="13" x2="8" y2="13"></line><line x1="16" y1="17" x2="8" y2="17"></line><polyline points="10 9 9 9 8 9"></polyline></svg>, path: "/reporting" },
                { name: "Surveys", desc: "Turn developer feedback into actionable signals", icon: <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"></path></svg>, path: "/surveys" }
            ]
        }
    ]
];

const blogsCategories = [
    [
        {
            title: "BLOG DOCUMENTATION",
            items: [
                { name: "Terms and Conditions", desc: "Read our terms and conditions", icon: <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path></svg>, path: "/terms-and-conditions" },
                { name: "Privacy & Policy Hub", desc: "Understand how we handle your data", icon: <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path></svg>, path: "/privacy-&-policy-hub" },
                { name: "New Updates", desc: "Check out the latest features", icon: <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"></polygon></svg>, path: "/new-updates" }
            ]
        }
    ],
    [
        {
            title: "RESOURCES",
            items: [
                { name: "Engineering and Developers", desc: "Deep dives into our engineering", icon: <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M16 18l6-6-6-6"></path><path d="M8 6l-6 6 6 6"></path></svg>, path: "/engineering-and-developers" },
                { name: "How to use CodeSarthi", desc: "Guides and tutorials", icon: <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><circle cx="12" cy="12" r="10"></circle><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"></path><line x1="12" y1="17" x2="12.01" y2="17"></line></svg>, path: "/how-to-use-codexa" }
            ]
        }
    ]
];

const featuresCategories = [
    [
        {
            title: "FEATURED",
            items: [
                { name: "Developer Toolkit", desc: "Essential tools for everyday coding", icon: <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"></path></svg>, path: "/developer-toolkit" }
            ]
        }
    ],
    [
        {
            title: "TOOLS & COMMUNITY",
            items: [
                { name: "Global Developers Community", desc: "Connect with developers worldwide", icon: <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><circle cx="12" cy="12" r="10"></circle><line x1="2" y1="12" x2="22" y2="12"></line><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"></path></svg>, path: "/global-developers-community" }
            ]
        }
    ]
];

const supportCategories = [
    [
        {
            title: "RESOURCES",
            items: [
                { name: "Submit a Request", desc: "Get help from our support team", icon: <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path></svg>, path: "/submit-a-request" },
                { name: "Feedback", desc: "Help us improve our platform", icon: <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M14 9V5a3 3 0 0 0-3-3l-4 9v11h11.28a2 2 0 0 0 2-1.7l1.38-9a2 2 0 0 0-2-2.3zM7 22H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h3"></path></svg>, path: "/feedback" }
            ]
        }
    ],
    [
        {
            title: "MORE",
            items: [
                { name: "Review", desc: "Read and write user reviews", icon: <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon></svg>, path: "/review" }
            ]
        }
    ]
];

const findScrollContainer = (el) => {
    let node = el?.parentElement;
    while (node && node !== document.body && node !== document.documentElement) {
        const style = window.getComputedStyle(node);
        const overflowY = style.overflowY;
        if (
            (overflowY === "auto" || overflowY === "scroll" || overflowY === "overlay") &&
            node.scrollHeight > node.clientHeight + 2
        ) {
            return node;
        }
        node = node.parentElement;
    }
    return window;
};

const Nav = ({ ctaData, user, withSpacer = false }) => {
    const navigate = useNavigate();
    const rootRef = useRef(null);
    const [hoveredItem, setHoveredItem] = useState(null);
    const [isScrolled, setIsScrolled] = useState(false);

    const hoverTimeout = useRef(null);
    const dropdownRef = useRef(null);
    const [openHam, setOpenHam] = useState(false);
    const [openDropdownId, setOpenDropdownId] = useState(null);

    const handleClickHamburger = () => {
        setOpenHam((prev) => !prev);
    };

    /* ================= SCROLL CONTRACTING PILL ================= */
    useEffect(() => {
        const scrollTarget = findScrollContainer(rootRef.current);
        let rafId = 0;

        const readScrollTop = () => {
            if (scrollTarget === window) {
                return window.scrollY || document.documentElement.scrollTop || 0;
            }
            return scrollTarget.scrollTop || 0;
        };

        const update = () => {
            rafId = 0;
            const y = Math.max(
                readScrollTop(),
                window.scrollY || document.documentElement.scrollTop || 0
            );
            setIsScrolled((prev) => (prev ? y > 16 : y > 48));
        };

        const onScroll = () => {
            if (!rafId) rafId = window.requestAnimationFrame(update);
        };

        update();
        scrollTarget.addEventListener("scroll", onScroll, { passive: true });
        if (scrollTarget !== window) {
            window.addEventListener("scroll", onScroll, { passive: true });
        }

        return () => {
            if (rafId) window.cancelAnimationFrame(rafId);
            scrollTarget.removeEventListener("scroll", onScroll);
            if (scrollTarget !== window) {
                window.removeEventListener("scroll", onScroll);
            }
        };
    }, []);

    useEffect(() => {
        const onKeyDown = (e) => {
            if (e.key === "Escape") {
                setHoveredItem(null);
                setOpenHam(false);
            }
        };
        document.addEventListener("keydown", onKeyDown);
        return () => document.removeEventListener("keydown", onKeyDown);
    }, []);

    useEffect(() => {
        if (!openHam) return;
        const prev = document.body.style.overflow;
        document.body.style.overflow = "hidden";
        return () => {
            document.body.style.overflow = prev;
        };
    }, [openHam]);

    const navItems = [
        {
            id: "platform",
            label: "Platform",
            path: "/platform",
            hasDropdown: true,
            dropdown: <MegaMenuDropdown categories={platformCategories} />,
        },
        {
            id: "blogs",
            label: "Blogs",
            path: "/terms-and-conditions",
            hasDropdown: true,
            dropdown: <MegaMenuDropdown categories={blogsCategories} />,
        },
        {
            id: "features",
            label: "Features",
            path: "/features",
            hasDropdown: true,
            dropdown: <MegaMenuDropdown categories={featuresCategories} />,
        },
        {
            id: "support",
            label: "Support",
            path: "/support",
            hasDropdown: true,
            dropdown: <MegaMenuDropdown categories={supportCategories} />,
        },
    ];

    /* ================= HOVER INTENT ================= */
    const onEnter = (id) => {
        clearTimeout(hoverTimeout.current);
        setHoveredItem(id);
    };

    const onLeave = () => {
        hoverTimeout.current = setTimeout(() => {
            setHoveredItem(null);
        }, 120);
    };

    /* ================= GSAP ================= */
    useGSAP(() => {
        if (!dropdownRef.current) return;
        gsap.set(dropdownRef.current, {
            opacity: 0,
            y: 10,
            scale: 0.97,
            pointerEvents: "none",
        });
    }, []);

    useEffect(() => {
        const el = dropdownRef.current;
        if (!el) return;
        if (hoveredItem) {
            gsap.to(el, {
                opacity: 1,
                y: 0,
                scale: 1,
                pointerEvents: "auto",
                duration: 0.28,
                ease: "power3.out",
            });
        } else {
            gsap.to(el, {
                opacity: 0,
                y: 10,
                scale: 0.97,
                pointerEvents: "none",
                duration: 0.2,
                ease: "power2.in",
            });
        }
    }, [hoveredItem]);

    const hamRef = useRef(null);

    useEffect(() => {
        if (!hamRef.current) return;
        if (openHam) {
            gsap.fromTo(
                hamRef.current,
                { x: 400, opacity: 0.8 },
                { x: 0, opacity: 1, duration: 0.35, ease: "power3.out" }
            );
        }
    }, [openHam]);

    const activeNavItem = navItems.find((item) => item.id === hoveredItem);

    return (
        <div ref={rootRef} className="w-full relative">
            {withSpacer && (
                <div aria-hidden="true" className="h-[54px] sm:h-[60px] w-full shrink-0" />
            )}

            {/* STICKY / FLOATING CONTRACTING NAVBAR */}
            <header
                className={`fixed top-0 inset-x-0 z-40 pointer-events-none flex justify-center transition-[padding] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
                    isScrolled
                        ? "pt-3 sm:pt-4 px-3 sm:px-6"
                        : "pt-5 sm:pt-7 px-4 sm:px-8 lg:px-12"
                }`}
            >
                <nav
                    aria-label="Primary"
                    onMouseLeave={onLeave}
                    onBlur={(e) => {
                        if (!e.currentTarget.contains(e.relatedTarget)) {
                            setHoveredItem(null);
                        }
                    }}
                    className={`pointer-events-auto relative w-full flex items-center justify-between text-white rounded-full transition-[max-width,padding,background-color,border-color,box-shadow] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
                        isScrolled
                            ? "max-w-[900px] lg:max-w-[980px] pl-4 sm:pl-5 pr-2 sm:pr-2.5 py-1.5 sm:py-2 bg-[#0c0d10]/85 backdrop-blur-xl backdrop-saturate-150 border border-white/[0.12] shadow-[0_14px_40px_-10px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.08)]"
                            : "max-w-[1560px] px-1 sm:px-2 py-1.5 bg-transparent border border-transparent shadow-none"
                    }`}
                >
                    {/* LOGO */}
                    <button
                        type="button"
                        onClick={() => {
                            setHoveredItem(null);
                            navigate("/");
                        }}
                        aria-label="CodeSarthi Home"
                        className="flex items-center relative z-30 text-white cursor-pointer group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 rounded-full py-0.5 pr-1"
                    >
                        <CodexaWordmark
                            markClassName={`transition-[height] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
                                isScrolled
                                    ? "h-[20px] sm:h-[22px]"
                                    : "h-[24px] sm:h-[26px] md:h-[28px]"
                            }`}
                            textClassName={`transition-[font-size] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
                                isScrolled
                                    ? "text-[23px] sm:text-[25px]"
                                    : "text-[27px] sm:text-[30px] md:text-[33px]"
                            }`}
                        />
                    </button>

                    {/* MENU */}
                    <div
                        className={`relative z-30 lg:flex hidden items-center font-display font-medium transition-[gap,font-size] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
                            isScrolled
                                ? "gap-1 lg:gap-1.5 text-[14px]"
                                : "gap-2 lg:gap-4 2xl:gap-6 text-[15px]"
                        }`}
                    >
                        {navItems.map((item) => {
                            const isActive = hoveredItem === item.id;
                            return (
                                <button
                                    key={item.id}
                                    type="button"
                                    onMouseEnter={() => onEnter(item.id)}
                                    onFocus={() => onEnter(item.id)}
                                    onClick={() => {
                                        setHoveredItem(null);
                                        navigate(item.path);
                                    }}
                                    aria-expanded={item.hasDropdown ? isActive : undefined}
                                    className={`flex items-center gap-1 rounded-full cursor-pointer transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
                                        isScrolled ? "px-3.5 py-1.5" : "px-3.5 py-1.5"
                                    } ${
                                        isActive
                                            ? "bg-white/[0.12] text-white"
                                            : isScrolled
                                              ? "text-zinc-300 hover:text-white hover:bg-white/[0.08]"
                                              : "text-white/90 hover:text-white hover:bg-white/10"
                                    } focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/50`}
                                >
                                    <span>{item.label}</span>
                                    {item.hasDropdown && <Arrow active={isActive} />}
                                </button>
                            );
                        })}
                    </div>

                    {/* CTA */}
                    <div className="relative z-30 flex justify-center items-center gap-2.5">
                        <div className="hidden lg:flex">
                            <OpenCodexaButton
                                ctaData={ctaData}
                                user={user}
                                pill={isScrolled}
                            />
                        </div>

                        <button
                            type="button"
                            aria-label="Open navigation menu"
                            aria-expanded={openHam}
                            onClick={handleClickHamburger}
                            className={`lg:hidden flex items-center justify-center rounded-full cursor-pointer transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 ${
                                isScrolled
                                    ? "h-9 w-9 bg-white/[0.10] hover:bg-white/[0.18] text-white"
                                    : "h-10 w-10 bg-white/15 hover:bg-white/25 text-white"
                            }`}
                        >
                            <svg xmlns="http://www.w3.org/2000/svg" width={20} height={20} viewBox="0 0 24 24" aria-hidden="true">
                                <path fill="currentColor" d="M3 6.75A.75.75 0 0 1 3.75 6h16.5a.75.75 0 0 1 0 1.5H3.75A.75.75 0 0 1 3 6.75Zm0 5.25a.75.75 0 0 1 .75-.75h16.5a.75.75 0 0 1 0 1.5H3.75A.75.75 0 0 1 3 12Zm.75 4.5a.75.75 0 0 0 0 1.5h11.5a.75.75 0 0 0 0-1.5H3.75Z" />
                            </svg>
                        </button>
                    </div>

                    {/* CENTERED MEGA MENU DROPDOWN (desktop) */}
                    <div
                        className="hidden lg:block absolute left-1/2 top-full -translate-x-1/2 z-40 pt-3"
                        style={{ pointerEvents: hoveredItem ? "auto" : "none" }}
                        onMouseEnter={() => {
                            if (hoveredItem) onEnter(hoveredItem);
                        }}
                        onMouseLeave={onLeave}
                    >
                        <div ref={dropdownRef}>
                            {activeNavItem?.dropdown}
                        </div>
                    </div>
                </nav>
            </header>

            {/* MOBILE DRAWER (portaled above stacking context) */}
            {openHam &&
                createPortal(
                    <div
                        ref={hamRef}
                        role="dialog"
                        aria-modal="true"
                        aria-label="Navigation Menu"
                        className="fixed inset-0 z-[120] w-full px-4 sm:px-6 text-white bg-black min-h-screen overflow-y-auto"
                    >
                        <div className="flex items-center justify-between pt-6 pb-2">
                            <button
                                type="button"
                                aria-label="CodeSarthi Home"
                                className="flex items-center text-white cursor-pointer group focus-visible:outline-none"
                                onClick={() => {
                                    setOpenHam(false);
                                    navigate("/");
                                }}
                            >
                                <CodexaWordmark
                                    markClassName="h-[22px] sm:h-[24px]"
                                    textClassName="text-[26px] sm:text-[28px]"
                                />
                            </button>

                            <div className="flex items-center justify-center gap-2.5">
                                <OpenCodexaButton ctaData={ctaData} user={user} pill />
                                <button
                                    type="button"
                                    aria-label="Close navigation menu"
                                    onClick={handleClickHamburger}
                                    className="bg-white/10 hover:bg-white/20 rounded-full flex justify-center items-center h-10 w-10 text-white transition-colors cursor-pointer"
                                >
                                    <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
                                        <path fill="currentColor" d="m12 10.587l4.95-4.95l1.414 1.414l-4.95 4.95l4.95 4.95l-1.415 1.414l-4.95-4.95l-4.949 4.95l-1.414-1.415l4.95-4.95l-4.95-4.95L7.05 5.638z" />
                                    </svg>
                                </button>
                            </div>
                        </div>

                        <div className="mt-8">
                            {navItems.map((items) => (
                                <ul key={items.id}>
                                    <div>
                                        <div
                                            className="flex justify-between flex-col items-center"
                                            onClick={() =>
                                                items.hasDropdown
                                                    ? setOpenDropdownId(
                                                          openDropdownId === items.id ? null : items.id
                                                      )
                                                    : (setOpenHam(false), navigate(items.path))
                                            }
                                        >
                                            <div className="flex items-center justify-between w-full gap-2 cursor-pointer py-2">
                                                <li className="text-white font-display text-2xl font-medium">
                                                    {items.label}
                                                </li>
                                                {items.hasDropdown && (
                                                    <span>
                                                        <svg
                                                            className={`transition-transform duration-200 ${
                                                                openDropdownId === items.id ? "rotate-180" : ""
                                                            }`}
                                                            width={24}
                                                            height={24}
                                                            viewBox="0 0 24 24"
                                                        >
                                                            <path fill="#fff" d="m7 10l5 5l5-5z" />
                                                        </svg>
                                                    </span>
                                                )}
                                            </div>

                                            {items.hasDropdown && openDropdownId === items.id && (
                                                <div className="w-full flex flex-col justify-center items-center mb-3 text-black">
                                                    {items.dropdown}
                                                </div>
                                            )}
                                        </div>

                                        <hr className="border w-full border-white/15" />
                                    </div>
                                </ul>
                            ))}
                        </div>

                        <div className="flex justify-around items-center w-full gap-2 my-10">
                            {socials.map((s, i) => (
                                <a
                                    key={i}
                                    href={s.href}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="bg-white/10 hover:bg-white/20 transition-colors p-3 rounded-full"
                                    title={s.label}
                                >
                                    {s.icon}
                                </a>
                            ))}
                        </div>
                    </div>,
                    document.body
                )}

            {/* OVERLAY */}
            <div
                onClick={() => setHoveredItem(null)}
                className={`hidden lg:block fixed inset-0 z-30 bg-black/60 backdrop-blur-[2px] transition-opacity duration-300 ${
                    hoveredItem ? "opacity-100 pointer-events-auto" : "opacity-0 pointer-events-none"
                }`}
            />
        </div>
    );
};
/* ================= SUB COMPONENTS ================= */
const Arrow = ({ active }) => (
    <svg
        className={`w-4 h-4 transition-transform duration-300 ease-out
        ${active ? "rotate-180 scale-110" : ""}`}
        viewBox="0 0 1024 1024"
        fill="currentColor"
    >
        <path d="M831.872 340.864L512 652.672L192.128 340.864a30.59 30.59 0 0 0-42.752 0a29.12 29.12 0 0 0 0 41.6L489.664 714.24a32 32 0 0 0 44.672 0l340.288-331.712a29.12 29.12 0 0 0 0-41.728a30.59 30.59 0 0 0-42.752 0z" />
    </svg>
);
const MegaMenuDropdown = ({ categories }) => {
    const navigate = useNavigate();
    return (
        <div className="flex flex-col md:flex-row w-[90vw] md:w-max md:max-w-[1200px] md:min-w-[1050px] bg-white rounded-2xl shadow-xl overflow-hidden text-left cursor-default max-h-[80vh] md:max-h-none overflow-y-auto scrollbar-none">
            {/* Left Side: Categories */}
            <div className="flex-1 p-6 md:p-8 grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-10">
                {categories.map((col, colIdx) => (
                    <div key={colIdx} className="flex flex-col gap-10">
                        {col.map((cat, catIdx) => (
                            <div key={catIdx}>
                                <div className="bg-zinc-100 text-zinc-900 text-[10px] font-bold px-3 py-1 rounded-full w-fit mb-5 uppercase tracking-wider">
                                    {cat.title}
                                </div>
                                <div className="flex flex-col gap-5">
                                    {cat.items.map((item, idx) => (
                                        <div 
                                            key={idx} 
                                            onClick={() => navigate(item.path)}
                                            className="flex items-start gap-3 cursor-pointer group"
                                        >
                                            <div className="mt-0.5 text-gray-400 group-hover:text-zinc-700 transition-colors">
                                                {item.icon}
                                            </div>
                                            <div>
                                                <h3 className="text-sm font-bold text-gray-900 group-hover:text-zinc-700 transition-colors duration-300">{item.name}</h3>
                                                {item.desc && (
                                                    <p className="text-xs text-gray-500 mt-1 leading-snug">
                                                        <span className="bg-gradient-to-r from-gray-400 to-gray-400 bg-[length:0%_1px] bg-left-bottom bg-no-repeat transition-[background-size] duration-300 ease-out group-hover:bg-[length:100%_1px] pb-[1px]">
                                                            {item.desc}
                                                        </span>
                                                    </p>
                                                )}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        ))}
                    </div>
                ))}
            </div>

            {/* Right Side */}
            <div className="w-full md:w-[320px] p-6 flex flex-col gap-4 bg-white/30 border-t md:border-t-0 md:border-l border-gray-100">
                <div 
                    onClick={() => navigate("/platform-overview")}
                    className="bg-zinc-100 hover:bg-zinc-200 transition-colors rounded-2xl p-6 flex items-center justify-between cursor-pointer group"
                >
                    <h3 className="text-lg font-bold text-gray-900">Platform overview</h3>
                    <div className="w-10 h-10 rounded-full border border-gray-900 flex items-center justify-center group-hover:bg-gray-900 group-hover:text-white transition-colors">
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14M12 5l7 7-7 7"/></svg>
                    </div>
                </div>

                <div 
                    className="flex-1 bg-[#a8eedb] rounded-2xl p-6 relative overflow-hidden flex flex-col justify-between"
                >
                    <div className="relative z-10">
                        <h3 className="text-[22px] font-bold text-gray-900 leading-tight">What your software factory is doing to your engineers</h3>
                        <div 
                            onClick={() => navigate("/register")}
                            className="mt-6 flex items-center gap-1 text-[15px] font-bold text-gray-900 cursor-pointer hover:underline"
                        >
                            Register now 
                            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M7 17l9.2-9.2M17 16.8V7H7.2"/></svg>
                        </div>
                        <div className="mt-8 text-[9px] font-bold bg-gray-800 text-white px-3 py-1.5 rounded-full w-fit">
                            UPCOMING: October 8 | 10am PT
                        </div>
                    </div>
                    {/* Decorative Background Graphics */}
                    <div className="absolute -bottom-10 -right-6 w-56 h-56 opacity-80 pointer-events-none">
                        <svg viewBox="0 0 100 100" className="w-full h-full text-[#048c66]">
                           <path d="M50 30 L80 45 L50 60 L20 45 Z" fill="currentColor" fillOpacity="0.2" stroke="currentColor" strokeWidth="0.5"/>
                           <path d="M50 45 L80 60 L50 75 L20 60 Z" fill="currentColor" fillOpacity="0.5" stroke="currentColor" strokeWidth="0.5"/>
                           <path d="M50 60 L80 75 L50 90 L20 75 Z" fill="currentColor" fillOpacity="1" stroke="currentColor" strokeWidth="0.5"/>
                        </svg>
                    </div>
                </div>
            </div>
        </div>
    );
};


export default Nav;
