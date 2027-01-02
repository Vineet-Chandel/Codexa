
import React, { useId, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ChevronDown } from "lucide-react";

const FAQ_CATEGORIES = [
    {
        id: "overview-access",
        label: "Overview & Access",
        items: [
            {
                question: "What is CodeSarthi?",
                answer: "CodeSarthi is an all-in-one developer ecosystem that brings TeamOS (teams, projects, issues, and AI verification), DevConnect (real-time developer networking and chat), Dev Diary (goals, block-editor notes, and scheduling), and the Developer Toolkit (docs, flashcards, and blogs) into one workspace.",
            },
            {
                question: "Who is CodeSarthi built for?",
                answer: "CodeSarthi is built for students, indie builders, open-source contributors, and engineering teams who want to plan projects, collaborate in real time, verify shipped work, and track personal focus without juggling scattered tools.",
            },
            {
                question: "How much does CodeSarthi cost to get started?",
                answer: "You can create an account and access the platform for free with no credit card required.",
            },
            {
                question: "Do I need to install anything locally?",
                answer: "No. CodeSarthi runs directly in modern web browsers across desktop and mobile devices, with no local client installation needed to manage projects, chat, or write notes.",
            },
            {
                question: "What is the difference between a personal workspace and a team?",
                answer: "Personal workspaces hold your private goals, notes, schedules, and solo projects. Teams group multiple developers together with shared repositories, role-based access, team chat, announcements, and analytics.",
            },
            {
                question: "Can I use CodeSarthi on both mobile and desktop?",
                answer: "Yes. The interface adapts cleanly to mobile, tablet, and desktop screens, so you can check issues, reply in DevConnect, or update daily goals from anywhere.",
            },
        ],
    },
    {
        id: "teamos-projects",
        label: "TeamOS & Projects",
        items: [
            {
                question: "How are teams, projects, and issues organized in TeamOS?",
                answer: "Work follows a clear hierarchy: Teams own Projects, and each Project holds tracked Issues, milestones, environments, documentation, and verification contracts — all accessible from a single dashboard.",
            },
            {
                question: "What are self-claiming workflows?",
                answer: "Instead of waiting for a dedicated project manager to assign every ticket, teammates can browse open issues, claim what fits their skills, submit evidence when done, and keep delivery moving autonomously.",
            },
            {
                question: "How does GitHub integration sync with my projects?",
                answer: "Connect a GitHub repository to pull commits, pull requests, and issue activity straight into your project workspace. Background sync keeps engineering telemetry and architecture snapshots up to date.",
            },
            {
                question: "What is the Architecture & Data Models view?",
                answer: "CodeSarthi analyzes connected repositories to map apps, APIs, queues, storage, and external services alongside your Mongoose, Prisma, or SQL schema relations — helping you spot unresolved refs, drift, and stale snapshots.",
            },
            {
                question: "Can I track sprint velocity and team contributions?",
                answer: "Yes. Team and project analytics dashboards show commit activity, PR merge rate, review coverage, completion ratios, assignment splits, and idle gaps so bottlenecks surface early.",
            },
            {
                question: "Can I share a public view of a project?",
                answer: "Yes. Projects support shareable public project pages (for example, /p/your-project), making it easy to showcase project progress, milestones, and structure outside your private workspace.",
            },
        ],
    },
    {
        id: "ai-verification",
        label: "AI Verification",
        items: [
            {
                question: "How does 3-agent adversarial verification work?",
                answer: "Before an issue is verified as complete, a multi-agent pipeline reviews submitted proof against the issue's requirements — challenging weak evidence, cross-checking commits and diffs, and producing a structured verdict with a confidence score.",
            },
            {
                question: "What is a verification contract?",
                answer: "A verification contract defines clear, AI-generated acceptance criteria tied directly to an issue and its expected evidence, so every contributor knows exactly what counts as done before opening a PR.",
            },
            {
                question: "What types of evidence can I submit for an issue?",
                answer: "You can submit PR links, commit references, diffs, and supporting artifacts directly on the issue. CodeSarthi collects and evaluates them against the active verification contract.",
            },
            {
                question: "What happens when verification confidence is low?",
                answer: "Rather than blindly closing or rejecting work, low-confidence checks escalate for human review so a team lead or peer can inspect the evidence and make the final call.",
            },
            {
                question: "Does AI verification replace human code reviews?",
                answer: "No. It automates repetitive proof-checking and catches missing evidence or spec drift early, letting engineers spend human review time on architecture, edge cases, and code quality.",
            },
        ],
    },
    {
        id: "shastra-ai",
        label: "Shastra AI",
        items: [
            {
                question: "What is Shastra AI?",
                answer: "Shastra AI is CodeSarthi's built-in AI assistant designed for software engineering workflows — helping you explore codebases, debug problems, structure goals, draft descriptions, and reason through technical decisions.",
            },
            {
                question: "What can I generate or explore inside Shastra AI?",
                answer: "Shastra AI renders rich structured outputs including syntax-highlighted code blocks, diffs, file trees, terminal commands, Mermaid diagrams, tables, charts, roadmaps, and cited research responses.",
            },
            {
                question: "Can I share a Shastra AI conversation?",
                answer: "Yes. Conversations can be shared via dedicated public links so teammates can review technical breakdowns, diagrams, or debugging sessions without copying screenshots.",
            },
            {
                question: "Does Shastra AI support streaming responses and custom preferences?",
                answer: "Yes. Responses stream in real time over WebSocket, and you can tailor behavior, model options, and workspace preferences directly from Shastra Settings.",
            },
            {
                question: "Can I use voice input or read responses aloud?",
                answer: "Yes. Shastra AI includes built-in speech-to-text input and text-to-speech playback controls so you can dictate prompts or listen to longer explanations hands-free.",
            },
        ],
    },
    {
        id: "devconnect-chat",
        label: "DevConnect & Chat",
        items: [
            {
                question: "How does DevConnect help me meet other developers?",
                answer: "Use the Explore feed and developer profiles to discover builders by stack and interests, send or accept connection requests, and collaborate directly without leaving CodeSarthi.",
            },
            {
                question: "Is messaging real time?",
                answer: "Yes. Direct chats and team discussion rooms run over live WebSockets with presence indicators so you can see who is online and collaborate with zero refresh delay.",
            },
            {
                question: "What kinds of attachments can I share in chat?",
                answer: "You can send code snippets, documents, images (with built-in cropping and text annotation), videos, and generic files directly inside conversations with live upload progress and previews.",
            },
            {
                question: "How do team announcements and polls work?",
                answer: "Dedicated announcement feeds let teams post important updates, filter messages, and run quick inline polls to gather decisions without getting buried in regular chat threads.",
            },
            {
                question: "Can I save important messages for later?",
                answer: "Yes. DevConnect includes a Saved Messages space so you can bookmark commands, links, decisions, and references from any conversation and find them quickly later.",
            },
        ],
    },
    {
        id: "dev-diary-toolkit",
        label: "Dev Diary & Toolkit",
        items: [
            {
                question: "What tools are included in Dev Diary?",
                answer: "Dev Diary combines a block-editor Notes workspace (with folders, code blocks, and tables), a Goal tracker with progress targets, and a daily Scheduler so deep work and learning stay organized.",
            },
            {
                question: "Can I turn a Dev Diary note straight into an issue?",
                answer: "Yes. You can convert notes directly into tracked issues inside a project, keeping raw ideas and actionable engineering tasks connected in one flow.",
            },
            {
                question: "How do goal tracking and scheduling work?",
                answer: "Create personal or engineering goals with priorities, target dates, and completion percentages, view them alongside your daily schedule, and monitor streaks and analytics over time.",
            },
            {
                question: "What is inside the Developer Toolkit?",
                answer: "The Toolkit offers curated technical documentation across modern languages and frameworks, interactive flashcards for revision, and categorized engineering blogs inside the app.",
            },
            {
                question: "How do quick search and quick capture work?",
                answer: "Press ⌘K (or Ctrl+K) anywhere to open the global search palette across docs and content. Press ⌘J or ⌘⇧K (Ctrl+J / Ctrl+⇧K) to open Quick Capture without leaving your current screen.",
            },
            {
                question: "Can I study with flashcards directly from docs?",
                answer: "Yes. Every supported technology doc section pairs with an interactive flashcards view so you can review key concepts right after reading.",
            },
        ],
    },
    {
        id: "security-vault",
        label: "Security & Vault",
        items: [
            {
                question: "How are secrets and environment variables protected?",
                answer: "CodeSarthi's Environments Vault keeps project environment variables separated by environment and protected with server-side encryption and key management so sensitive values stay controlled.",
            },
            {
                question: "How is my account authenticated and secured?",
                answer: "Passwords are hashed with bcrypt, one-time verification codes are stored temporarily in Redis with short expiration windows, and protected app routes verify authenticated sessions.",
            },
            {
                question: "Can I control who joins my team or views a project?",
                answer: "Yes. Teams use role-based access controls and invite codes, and you can manage team members, revoke access, and keep projects private unless you explicitly publish a public link.",
            },
            {
                question: "Does CodeSarthi provide blocking and privacy controls?",
                answer: "Yes. Account settings include dedicated privacy, activity privacy, content and social preferences, data controls, and user blocking tools so you stay in charge of your workspace.",
            },
            {
                question: "How is my data handled?",
                answer: "We collect only what is needed to run your workspace, collaboration, and analytics features. You can review full details anytime in the Privacy & Policy Hub and Terms and Conditions.",
            },
        ],
    },
    {
        id: "account-support",
        label: "Account & Support",
        items: [
            {
                question: "How do I customize my CodeSarthi profile?",
                answer: "Open Edit Profile or Settings to update your photo, bio, username, skills, links, and appearance preferences, including switching between dark and light app themes.",
            },
            {
                question: "Can I join an existing team with an invite code?",
                answer: "Yes. Open the team invite link shared by a teammate and accept it after signing in to join their workspace immediately.",
            },
            {
                question: "What if I run into a bug or need help?",
                answer: "Visit the Help Center or Submit a Request page, or email our support team directly at codexa.help@gmail.com with details about the issue you encountered.",
            },
            {
                question: "Can I request a feature or share product feedback?",
                answer: "Yes. You can send suggestions through the Feedback and Review pages from the Support menu — active user input directly guides what ships next.",
            },
            {
                question: "Where can I check new platform updates and docs?",
                answer: "Follow platform releases on the Update Notes page and explore setup guides, system architecture, and API references in the CodeSarthi documentation.",
            },
        ],
    },
];
const cards = [
    {
        unit: "UNIT-01",
        title: "ASTRA",
        role: "Verification Guardian",
        quote: "Trust is verified in silence",
        img: "https://res.cloudinary.com/dggoaxqxl/image/upload/q_auto/f_auto/v1778989004/CS_Verification_Manager_uohza5.webp",
        color: "#00e5ff",
        glow: "rgba(0,229,255,0.22)",
        dimGlow: "rgba(0,229,255,0.07)",
        status: "ACTIVE",
        tag: "VERIFICATION",
    },
    {
        unit: "UNIT-02",
        title: "NOVA",
        role: "Identity Guardian",
        quote: "Your digital identity, reconstructed",
        img: "https://res.cloudinary.com/dggoaxqxl/image/upload/q_auto/f_auto/v1778989004/CS_Identity_Manager_amyjyi.webp",
        color: "#ffb830",
        glow: "rgba(255,184,48,0.22)",
        dimGlow: "rgba(255,184,48,0.07)",
        status: "ACTIVE",
        tag: "IDENTITY",
    },
    {
        unit: "UNIT-03",
        title: "ORION",
        role: "Community & AI Guardian",
        quote: "Every developer is a signal",
        img: "https://res.cloudinary.com/dggoaxqxl/image/upload/q_auto/f_auto/v1778989003/CS_Community_AI_Manager_z664dg.webp",
        color: "#bf7fff",
        glow: "rgba(191,127,255,0.22)",
        dimGlow: "rgba(191,127,255,0.07)",
        status: "ACTIVE",
        tag: "COMMUNITY",
    },
    {
        unit: "UNIT-04",
        title: "ZENITH",
        role: "Help & Support Guardian",
        quote: "No noise. Only solutions",
        img: "https://res.cloudinary.com/dggoaxqxl/image/upload/q_auto/f_auto/v1778989005/CS_Help_Support_onbjoi.webp",
        color: "#00ff87",
        glow: "rgba(0,255,135,0.22)",
        dimGlow: "rgba(0,255,135,0.07)",
        status: "ACTIVE",
        tag: "SUPPORT",
    },
];




const ContentSecond2 = () => {
    const uid = useId().replace(/:/g, "");
    const prefersReduced = useReducedMotion();
    const [activeCategoryId, setActiveCategoryId] = useState(FAQ_CATEGORIES[0].id);
    const [openIndex, setOpenIndex] = useState(null);

    const activeCategory =
        FAQ_CATEGORIES.find((cat) => cat.id === activeCategoryId) || FAQ_CATEGORIES[0];

    const handleSelectCategory = (categoryId) => {
        setActiveCategoryId(categoryId);
        setOpenIndex(null);
    };

    const toggleFaq = (idx) => {
        setOpenIndex((prev) => (prev === idx ? null : idx));
    };

    return (
        <div

            className="w-full bg-transparent flex flex-col items-center py-20 px-4 md:px-8 font-display h-auto">
            {/* --- GUARDIANS DISPLAY SECTION --- */}
            <div className="w-full max-w-[1500px] border-t border-white/10 pt-20">
                <div className="text-center md:text-start mb-12">
                    <img className='mb-10 sm:mr-5 w-15 h-15' src="https://neon.com/_next/static/media/features.0m~9f17vyqjh5.svg?dpl=dpl_2krqjZKb71veXn3xx7f5ScK8b3Aj" alt="" />
                    <h2 className="font-display font-bold tracking-[-0.035em] leading-[1.06] text-3xl sm:text-4xl lg:text-5xl text-white mb-3">
                        Platform{" "}
                        <span className="font-editorial italic font-normal tracking-[-0.01em] text-zinc-300">
                            Guardians.
                        </span>
                    </h2>
                    <p className="text-gray-400 text-base">Meet the CodeSarthi Guardians driving the core integrity of CodeSarthi.</p>
                </div>

                <div className="w-full grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                    {cards.map((card, idx) => (
                        <div
                            key={idx}
                            style={{ '--glow-color': card.glow, '--dim-glow': card.dimGlow }}
                            className="group relative rounded-2xl bg-white/[0.02] border border-white/10 p-5 overflow-hidden flex flex-col justify-between  transition-all duration-300 hover:border-white/20 hover:shadow-[0_0_30px_var(--dim-glow)]"
                        >
                            {/* Decorative Colored Top Glow Accent */}
                            <div
                                className="absolute top-0 left-0 right-0 h-[2px] opacity-40 group-hover:opacity-100 transition-opacity duration-300"
                                style={{ backgroundColor: card.color }}
                            />

                            <div>
                                <div className="flex justify-between items-center text-xs tracking-widest text-gray-500 font-mono mb-4">
                                    <span>{card.unit}</span>
                                    <span
                                        className="px-2 py-0.5 rounded border text-[10px] font-semibold"
                                        style={{ color: card.color, borderColor: `${card.color}33` }}
                                    >
                                        {card.tag}
                                    </span>
                                </div>

                                <div className="w-full  rounded-xl  mb-4 bg-white/5 relative">
                                    <img
                                        src={card.img}
                                        alt={card.title}
                                        className="w-full h-full object-cover grayscale opacity-80 group-hover:grayscale-0 group-hover:opacity-100  transition-all duration-500 rounded-2xl"
                                    />
                                </div>

                                <h3 className="text-xl font-bold text-white leading-tight">{card.title}</h3>
                                <p className="text-xs font-medium text-gray-400 mt-0.5">{card.role}</p>
                            </div>

                            <div className="mt-4 pt-3 border-t border-white/5">
                                <p className="text-sm italic text-gray-400 font-light group-hover:text-white transition-colors duration-200">
                                    "{card.quote}"
                                </p>
                            </div>
                        </div>
                    ))}
                </div>
            </div>

            {/* FAQ Section */}
            <section
                id="faqs"
                aria-labelledby={`${uid}-faq-heading`}
                className="w-full max-w-[1500px] mt-24 mb-24 scroll-mt-24"
            >
                <div className="mb-10 lg:mb-12 text-left">
                    <h2
                        id={`${uid}-faq-heading`}
                        className="font-display font-bold tracking-[-0.035em] leading-[1.06] text-3xl sm:text-4xl lg:text-5xl text-white"
                    >
                        Frequently Asked{" "}
                        <span className="font-editorial italic font-normal tracking-[-0.01em] text-zinc-300">
                            Questions.
                        </span>
                    </h2>
                    <p className="mt-4 text-zinc-400 text-sm sm:text-base max-w-xl leading-relaxed">
                        Clear answers about CodeSarthi&apos;s workspace, verification pipeline, AI assistant, and security. Can&apos;t find what you need? Reach out at{" "}
                        <a
                            href="mailto:codexa.help@gmail.com"
                            className="text-zinc-200 underline underline-offset-4 hover:text-white transition-colors"
                        >
                            codexa.help@gmail.com
                        </a>
                        .
                    </p>
                </div>

                <div className="flex flex-col lg:flex-row gap-6 lg:gap-10 items-start">
                    {/* Left Category Navigation Pills */}
                    <div
                        role="tablist"
                        aria-label="FAQ categories"
                        aria-orientation="vertical"
                        className="w-full lg:w-[290px] xl:w-[310px] shrink-0 flex flex-row lg:flex-col gap-2.5 overflow-x-auto pb-2 lg:pb-0 scrollbar-none"
                    >
                        {FAQ_CATEGORIES.map((category) => {
                            const isActive = category.id === activeCategory.id;
                            return (
                                <button
                                    key={category.id}
                                    id={`${uid}-tab-${category.id}`}
                                    type="button"
                                    role="tab"
                                    aria-selected={isActive}
                                    aria-controls={`${uid}-panel-${category.id}`}
                                    onClick={() => handleSelectCategory(category.id)}
                                    className={`shrink-0 lg:w-full rounded-full border px-5 py-3 text-left text-[13.5px] sm:text-sm font-medium tracking-[-0.01em] whitespace-nowrap lg:whitespace-normal transition-colors duration-200 motion-reduce:transition-none cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40 ${
                                        isActive
                                            ? "bg-[#25262b] border-white/[0.34] text-white"
                                            : "bg-[#070709] border-white/[0.11] text-zinc-400 hover:text-zinc-100 hover:border-white/[0.24] hover:bg-white/[0.04]"
                                    }`}
                                >
                                    {category.label}
                                </button>
                            );
                        })}
                    </div>

                    {/* Right Accordion Panel */}
                    <div
                        role="tabpanel"
                        id={`${uid}-panel-${activeCategory.id}`}
                        aria-labelledby={`${uid}-tab-${activeCategory.id}`}
                        className="flex-1 min-w-0 w-full rounded-2xl border border-white/[0.12] bg-[#070709] overflow-hidden lg:min-h-[454px]"
                    >
                        <AnimatePresence mode="wait" initial={false}>
                            <motion.div
                                key={activeCategory.id}
                                initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: 6 }}
                                animate={{ opacity: 1, y: 0 }}
                                exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -4 }}
                                transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                                className="divide-y divide-white/[0.08]"
                            >
                                {activeCategory.items.map((faq, index) => {
                                    const isOpen = openIndex === index;
                                    const triggerId = `${uid}-q-${activeCategory.id}-${index}`;
                                    const answerId = `${uid}-a-${activeCategory.id}-${index}`;
                                    return (
                                        <div
                                            key={triggerId}
                                            className={`transition-colors duration-200 motion-reduce:transition-none ${
                                                isOpen ? "bg-white/[0.055]" : "hover:bg-white/[0.025]"
                                            }`}
                                        >
                                            <h3>
                                                <button
                                                    id={triggerId}
                                                    type="button"
                                                    aria-expanded={isOpen}
                                                    aria-controls={answerId}
                                                    onClick={() => toggleFaq(index)}
                                                    className="w-full px-5 sm:px-7 py-5 sm:py-[22px] flex items-center justify-between gap-5 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white/35"
                                                >
                                                    <span
                                                        className={`text-[15px] sm:text-base font-medium leading-snug tracking-[-0.01em] transition-colors duration-200 ${
                                                            isOpen ? "text-white" : "text-zinc-100"
                                                        }`}
                                                    >
                                                        {faq.question}
                                                    </span>
                                                    <ChevronDown
                                                        aria-hidden="true"
                                                        className={`w-4 h-4 shrink-0 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
                                                            isOpen ? "rotate-180 text-white" : "text-zinc-500"
                                                        }`}
                                                        strokeWidth={1.9}
                                                    />
                                                </button>
                                            </h3>

                                            <div
                                                id={answerId}
                                                role="region"
                                                aria-labelledby={triggerId}
                                                className={`grid transition-[grid-template-rows,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
                                                    isOpen ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
                                                }`}
                                            >
                                                <div className="overflow-hidden">
                                                    <p className="px-5 sm:px-7 pb-6 max-w-[72ch] text-sm sm:text-[15px] leading-relaxed text-zinc-400">
                                                        {faq.answer}
                                                    </p>
                                                </div>
                                            </div>
                                        </div>
                                    );
                                })}
                            </motion.div>
                        </AnimatePresence>
                    </div>
                </div>
            </section>


        </div>
    );
};

export default ContentSecond2;