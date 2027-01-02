import React, { useState, useEffect } from 'react';
import axios from 'axios';
import BASE_URL from './auth/baseURL';
import { useSelector, useDispatch } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { useRef } from 'react';
import { 
    Search, Users, FolderRoot, Globe, Activity, TrendingUp, 
    ChevronRight, Star, Code, Loader2, UserPlus, 
    UserCheck, Clock, Medal, Info, X, Github
} from 'lucide-react';
import { writingToPlainText } from '../components/WritingBench';
import { getVanityProjectUrl } from '../utils/vanityUrls';
import DynamicBanner from '../components/DynamicBanner';

const pastelCards = [
    { topBg: 'bg-[#FDECE0]', text: 'text-[#1f1611]', tagBorder: 'border-[#1f1611]/20', tagText: 'text-[#1f1611]' }, // Soft Orange
    { topBg: 'bg-[#E0F8EC]', text: 'text-[#111f18]', tagBorder: 'border-[#111f18]/20', tagText: 'text-[#111f18]' }, // Soft Green
    { topBg: 'bg-[#F0F0F2]', text: 'text-[#18111f]', tagBorder: 'border-[#18111f]/20', tagText: 'text-[#18111f]' }, // Soft Purple
    { topBg: 'bg-[#E0F2FD]', text: 'text-[#11181f]', tagBorder: 'border-[#11181f]/20', tagText: 'text-[#11181f]' }, // Soft Blue
    { topBg: 'bg-[#FDE0EA]', text: 'text-[#1f1116]', tagBorder: 'border-[#1f1116]/20', tagText: 'text-[#1f1116]' }, // Soft Pink
    { topBg: 'bg-[#F0F2F5]', text: 'text-[#1a1a1a]', tagBorder: 'border-[#1a1a1a]/20', tagText: 'text-[#1a1a1a]' }  // Soft Gray
];

const getColorTheme = (str) => {
    if (!str) return pastelCards[0];
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
        hash = str.charCodeAt(i) + ((hash << 5) - hash);
    }
    return pastelCards[Math.abs(hash) % pastelCards.length];
};

// Components
const MetricCard = ({ title, value, icon: Icon, colorClass }) => (
    <div className="bg-[#0b0c0f] hover:bg-[#101217] rounded-2xl p-5 shadow-[0_4px_24px_rgba(0,0,0,0.45)] transition-colors">
        <div className="flex justify-between items-start mb-2">
            <p className="text-theme-text-muted text-sm font-medium">{title}</p>
            <div className={`p-2 rounded-lg bg-theme-border-primary/5 ${colorClass}`}>
                <Icon size={18} />
            </div>
        </div>
        <h3 className="text-3xl font-black text-theme-text-primary">{value}</h3>
    </div>
);

const ProjectCard = ({ project, navigate }) => {
    const theme = getColorTheme(project._id);
    const creatorPhoto = project.createdBy?.photoUrl?.url;
    const hasPhoto = creatorPhoto && creatorPhoto !== "https://geographyandyou.com/images/user-profile.png";
    const creatorInitials = `${project.createdBy?.firstName ? project.createdBy.firstName[0].toUpperCase() : 'U'}${project.createdBy?.lastName ? project.createdBy.lastName[0].toUpperCase() : ''}`;
    const creatorName = `${project.createdBy?.firstName || 'Unknown'} ${project.createdBy?.lastName || ''}`.trim();

    return (
        <div
            onClick={() => navigate(`/p/${project.publicSlug || project._id}`)}
            className="flex flex-col bg-theme-text-primary rounded-[32px] cursor-pointer transition-all duration-300 hover:-translate-y-1 hover:shadow-2xl border border-gray-200 p-2 group"
        >
            {/* Inner Colored Top Section */}
            <div className={`${theme.topBg} p-6 flex-1 flex flex-col rounded-[24px] relative overflow-hidden`}>
                {/* Banner overlay with low opacity if exists */}
                {project.banner?.url && (
                    <div className="absolute inset-0 z-0 opacity-20">
                        <img src={project.banner.url} alt="banner" className="w-full h-full object-cover" />
                    </div>
                )}
                
                <div className="relative z-10 flex flex-col h-full">
                    {/* Team Name & Github */}
                    <div className="flex justify-between items-start mb-8">
                        <div className="bg-theme-text-primary text-theme-bg-primary text-[14px] font-bold px-4 py-2 rounded-full shadow-sm flex items-center gap-2">
                            <Globe size={14} className="text-blue-500" />
                            PUBLIC
                        </div>
                        {project.githubRepo ? (
                            <a 
                                href={project.githubRepo.startsWith('http') ? project.githubRepo : `https://github.com/${project.githubRepo}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={(e) => e.stopPropagation()}
                                className="w-10 h-10 rounded-full bg-theme-text-primary flex items-center justify-center text-theme-bg-primary hover:bg-gray-50 transition-colors shadow-sm shrink-0"
                                title="View on GitHub"
                            >
                                <Github size={18} />
                            </a>
                        ) : (
                            <button className="w-10 h-10 rounded-full bg-theme-text-primary flex items-center justify-center text-theme-bg-primary hover:bg-gray-50 transition-colors shadow-sm shrink-0">
                                <svg className="w-4 h-4 transform group-hover:translate-x-0.5 transition-transform" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M9 5l7 7-7 7" /></svg>
                            </button>
                        )}
                    </div>

                    {/* Role, Title & Logo */}
                    <div className="flex justify-between items-start gap-4 mb-8 mt-auto">
                        <div className="flex-1 min-w-0 pt-1">
                            <p className={`${theme.text} text-[15px] font-semibold mb-2 uppercase tracking-wide`}>Community Project</p>
                            <h3 className={`${theme.text} text-[26px] font-bold leading-[1.2] line-clamp-3 pr-2`}>{project.title}</h3>
                        </div>
                        <div className="w-14 h-14 rounded-full shrink-0 flex items-center justify-center overflow-hidden bg-theme-text-primary shadow-sm border border-black/5 mt-1 relative">
                            {hasPhoto ? (
                                <img src={creatorPhoto} alt={creatorName} className="w-full h-full object-cover" />
                            ) : (
                                <span className="text-lg font-bold text-theme-bg-primary">{creatorInitials}</span>
                            )}
                            <div className="absolute inset-0 bg-theme-bg-primary opacity-10"></div>
                        </div>
                    </div>

                    {/* Tags */}
                    <div className="flex flex-wrap gap-2 mt-auto">
                        <span className={`border ${theme.tagBorder} ${theme.tagText} px-4 py-1.5 rounded-full text-[13px] font-medium tracking-wide bg-theme-text-primary/50 uppercase`}>
                            {project.status ? project.status.replace('_', ' ') : 'PLANNING'}
                        </span>
                        <span className={`border ${theme.tagBorder} ${theme.tagText} px-4 py-1.5 rounded-full text-[13px] font-medium tracking-wide bg-theme-text-primary/50 uppercase`}>
                            {project.priority || 'MEDIUM'}
                        </span>
                    </div>
                </div>
            </div>

            {/* Bottom Section */}
            <div className="bg-theme-text-primary px-5 py-4 pt-5 pb-5 flex justify-between items-center rounded-b-[24px]">
                <div className="flex flex-col min-w-0">
                    <span className="text-[#1a1a1a] font-bold text-[20px] mb-1 truncate max-w-[150px]">
                        @{project.createdBy?.username || "unknown"}
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5 text-theme-text-muted text-[14px] font-medium">
                        <span>Created</span>
                        <span>{project.createdAt ? new Date(project.createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : 'Recently'}</span>
                    </div>
                </div>
                
                <button className="bg-theme-bg-primary text-theme-text-primary font-bold px-7 py-3 rounded-full text-[15px] hover:bg-theme-bg-primary transition-colors shrink-0">
                    Explore
                </button>
            </div>
        </div>
    );
};

const DeveloperCard = ({ dev, onConnect, pendingAction, isSent, isRemoving }) => (
    <div className={`bg-[#0b0c0f] hover:bg-[#101217] rounded-2xl p-6 shadow-[0_4px_24px_rgba(0,0,0,0.45)] transition-all duration-300 flex flex-col items-center text-center relative overflow-hidden group ${
        isRemoving ? 'opacity-0 scale-90 translate-y-4 pointer-events-none' : ''
    }`}>
        <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-white/10 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
        
        {/* Avatar */}
        <div className="relative mb-4">
            <div className="w-20 h-20 rounded-2xl overflow-hidden border border-theme-border-primary/10 bg-theme-bg-elevated mx-auto group-hover:scale-105 transition-transform">
                <img src={dev.photoUrl?.url || "https://geographyandyou.com/images/user-profile.png"} className="w-full h-full object-cover" alt="dev avatar" />
            </div>
            <div className="absolute -bottom-2 -right-2 bg-theme-bg-secondary border border-theme-border-primary/10 text-theme-text-primary text-[10px] font-black px-2 py-0.5 rounded-lg flex items-center gap-1 shadow-lg" title="Builder Score">
                <Activity size={10} className="text-blue-400"/> {dev.builderScore}
            </div>
        </div>

        <h3 className="text-theme-text-primary font-bold text-lg mb-0.5">{dev.firstName} {dev.lastName}</h3>
        <p className="text-theme-text-disabled text-xs mb-3">@{dev.username}</p>
        
        <p className="text-theme-text-muted text-sm mb-4 line-clamp-2 min-h-[40px]">{dev.profession || writingToPlainText(dev.about) || "Developer at CodeSarthi"}</p>

        {/* Project Counts */}
        <div className="flex items-center gap-4 mb-6 w-full justify-center bg-theme-bg-tertiary py-2 rounded-xl border border-theme-border-primary/10">
            <div className="text-center">
                <div className="text-theme-text-primary font-black text-lg">{dev.totalProjectsCount || 0}</div>
                <div className="text-[9px] text-theme-text-disabled uppercase font-bold tracking-widest">Projects</div>
            </div>
            <div className="w-px h-6 bg-theme-text-primary/10" />
            <div className="text-center">
                <div className="text-theme-text-primary font-black text-lg">{dev.publicProjectsCount || 0}</div>
                <div className="text-[9px] text-theme-text-disabled uppercase font-bold tracking-widest">Public</div>
            </div>
        </div>

        <button 
            onClick={() => onConnect(dev)}
            disabled={pendingAction === dev._id || isSent}
            className={`w-full mt-auto font-semibold py-2.5 rounded-xl transition-all duration-300 text-sm flex items-center justify-center gap-2 border disabled:opacity-100 ${
                isSent
                ? 'bg-theme-text-primary text-theme-bg-primary border-white'
                : pendingAction === dev._id
                ? 'bg-theme-border-primary/5 text-theme-text-primary border-theme-border-primary/10 opacity-50 cursor-not-allowed'
                : 'bg-theme-border-primary/5 hover:bg-theme-text-primary text-theme-text-primary hover:text-theme-bg-primary border-theme-border-primary/10 hover:border-white'
            }`}
        >
            {pendingAction === dev._id ? (
                <><Loader2 size={16} className="animate-spin" /> Sending...</>
            ) : isSent ? (
                <>
                    <UserCheck size={16} /> Sent
                </>
            ) : (
                <>
                    <UserPlus size={16} /> Connect
                </>
            )}
        </button>
    </div>
);

const LeaderboardRow = ({ dev, index }) => (
    <div className="flex items-center gap-4 p-4 hover:bg-theme-bg-tertiary border-b border-theme-border-primary/10 transition-colors group">
        <div className="w-8 text-center">
            {index === 0 ? <Medal size={24} className="text-[#0070F3] mx-auto" /> : 
             index === 1 ? <Medal size={24} className="text-theme-text-secondary mx-auto" /> : 
             index === 2 ? <Medal size={24} className="text-[#0060DF] mx-auto" /> : 
             <span className="text-theme-text-disabled font-bold text-lg">{index + 1}</span>}
        </div>
        
        <img src={dev.photoUrl?.url || "https://geographyandyou.com/images/user-profile.png"} className="w-12 h-12 rounded-xl object-cover border border-theme-border-primary/10" alt="avatar" />
        
        <div className="flex-1 min-w-0">
            <h4 className="text-theme-text-primary font-bold text-base truncate">{dev.firstName} {dev.lastName}</h4>
            <p className="text-theme-text-disabled text-xs truncate">@{dev.username}</p>
        </div>

        <div className="hidden md:block text-right px-4 border-r border-theme-border-primary/10">
            <div className="text-theme-text-primary font-bold">{dev.totalProjectsCount}</div>
            <div className="text-[10px] text-theme-text-disabled uppercase font-bold tracking-wider">Projects</div>
        </div>

        <div className="text-right px-4">
            <div className="text-blue-400 font-black text-lg">{dev.builderScore}</div>
            <div className="text-[10px] text-theme-text-disabled uppercase font-bold tracking-wider">Score</div>
        </div>
    </div>
);

// Main Component
export default function Explore() {
    const navigate = useNavigate();
    const currentUser = useSelector(store => store.user?.user?.DATA);
    
    const [metrics, setMetrics] = useState({ totalDevelopers: 0, totalProjects: 0, publicProjects: 0, activeDevelopers: 0 });
    const [projects, setProjects] = useState([]);
    const [developers, setDevelopers] = useState([]);
    const [leaderboard, setLeaderboard] = useState([]);
    
    const [searchQuery, setSearchQuery] = useState("");
    const [isExpanded, setIsExpanded] = useState(false);
    const searchInputRef = useRef(null);

    const buttonVariants = {
        collapse: { width: "300px" },
        expand: { width: "100%", paddingLeft: "70px" }
    };

    const iconBubbleVariant = {
        collapse: { scale: 0, opacity: 0, x: 20 },
        expand: { scale: 1, opacity: 1, x: 0 }
    };

    const TRANSITION = { duration: 0.4, type: "spring", bounce: 0.25 };

    const [searchResults, setSearchResults] = useState(null);
    const [isSearching, setIsSearching] = useState(false);
    
    const [loading, setLoading] = useState(true);
    const [pendingConnect, setPendingConnect] = useState(null);
    const [sentRequests, setSentRequests] = useState([]);
    const [removingDevs, setRemovingDevs] = useState([]);
    const [showRules, setShowRules] = useState(false);
    
    const [devPage, setDevPage] = useState(1);
    const [hasMoreDevs, setHasMoreDevs] = useState(true);
    const [loadingMoreDevs, setLoadingMoreDevs] = useState(false);

    // Fetch initial data
    useEffect(() => {
        const fetchExploreData = async () => {
            try {
                setLoading(true);
                const [metricsRes, projectsRes, devsRes, leaderRes] = await Promise.all([
                    axios.get(`${BASE_URL}/explore/metrics`, { withCredentials: true }),
                    axios.get(`${BASE_URL}/explore/projects?limit=8`, { withCredentials: true }),
                    axios.get(`${BASE_URL}/explore/developers?limit=12`, { withCredentials: true }),
                    axios.get(`${BASE_URL}/explore/leaderboard?limit=10`, { withCredentials: true })
                ]);
                
                setMetrics(metricsRes.data.data);
                setProjects(projectsRes.data.data);
                
                const newDevs = devsRes.data.data.filter(d => d._id !== currentUser?._id);
                setDevelopers(newDevs);
                if (devsRes.data.data.length < 12) {
                    setHasMoreDevs(false);
                }
                
                setLeaderboard(leaderRes.data.data);
            } catch (error) {
                console.error("Failed to fetch explore data:", error);
            } finally {
                setLoading(false);
            }
        };
        fetchExploreData();
    }, [currentUser?._id]);

    const loadMoreDevelopers = async () => {
        if (loadingMoreDevs || !hasMoreDevs) return;
        
        try {
            setLoadingMoreDevs(true);
            const nextPage = devPage + 1;
            const res = await axios.get(`${BASE_URL}/explore/developers?limit=12&page=${nextPage}`, { withCredentials: true });
            
            const newDevs = res.data.data.filter(d => d._id !== currentUser?._id);
            
            if (res.data.data.length < 12) {
                setHasMoreDevs(false);
            }
            
            setDevelopers(prev => [...prev, ...newDevs]);
            setDevPage(nextPage);
        } catch (error) {
            console.error("Failed to load more developers:", error);
        } finally {
            setLoadingMoreDevs(false);
        }
    };

    // Debounced Search
    useEffect(() => {
        if (!searchQuery.trim()) {
            setSearchResults(null);
            setIsSearching(false);
            return;
        }

        const timer = setTimeout(async () => {
            setIsSearching(true);
            try {
                const res = await axios.get(`${BASE_URL}/explore/search?q=${encodeURIComponent(searchQuery)}`, { withCredentials: true });
                setSearchResults(res.data.data);
            } catch (error) {
                console.error("Search failed:", error);
            } finally {
                setIsSearching(false);
            }
        }, 500);

        return () => clearTimeout(timer);
    }, [searchQuery]);

    // Connect action
    const handleConnect = async (dev) => {
        try {
            setPendingConnect(dev._id);
            await axios.post(`${BASE_URL}/request/send/${dev.username}`, {}, { withCredentials: true });
            
            // Mark as sent
            setSentRequests(prev => [...prev, dev._id]);
            
            // Animate away after showing success state briefly
            setTimeout(() => {
                setRemovingDevs(prev => [...prev, dev._id]);
                
                // Remove from lists after animation completes
                setTimeout(() => {
                    setDevelopers(prev => prev.filter(d => d._id !== dev._id));
                    setSearchResults(prev => prev ? {
                        ...prev,
                        developers: prev.developers.filter(d => d._id !== dev._id)
                    } : null);
                }, 500);
            }, 1000);
            
        } catch (error) {
            console.error("Connect failed:", error);
        } finally {
            setPendingConnect(null);
        }
    };

    if (loading) {
        return (
            <div className="w-full min-h-screen bg-transparent flex items-center justify-center flex-col gap-4">
                <Loader2 className="w-10 h-10 text-theme-text-primary animate-spin" />
                <p className="text-theme-text-disabled font-medium">Loading Community Data...</p>
            </div>
        );
    }

    return (
        <div className="w-full min-h-screen bg-transparent text-theme-text-primary p-4 md:p-10 font-sans selection:bg-theme-text-primary/20 pb-32">
            <div className="max-w-[1600px] mx-auto space-y-16">
                
                {/* EXPLORE HEADER & SEARCH */}
                <div className="text-center max-w-4xl mx-auto pt-8">
                    <h1 className="text-5xl md:text-7xl font-black tracking-tight mb-4 bg-gradient-to-r from-theme-text-primary via-theme-text-primary to-theme-text-muted bg-clip-text text-transparent">
                        Explore CodeSarthi
                    </h1>
                    <p className="text-lg md:text-xl text-theme-text-muted mb-10">
                        Discover developers, projects, and ideas shaping the CodeSarthi community.
                    </p>
                    
                    <div className='relative flex items-center justify-center w-full h-[60px] mx-auto' style={{ maxWidth: '672px' }}>
                        <motion.div
                            variants={iconBubbleVariant}
                            initial="collapse"
                            animate={isExpanded ? "expand" : "collapse"}
                            transition={TRANSITION}
                            className='absolute left-0 flex items-center justify-center h-[60px] w-[60px] z-10' 
                        >
                            <span className='h-[50px] w-[50px] flex items-center justify-center bg-theme-bg-tertiary border border-theme-border-primary/20 rounded-full shadow-lg'>
                                <Search className="w-5 h-5 text-theme-text-primary" />
                            </span>
                        </motion.div>
                        
                        <motion.div
                            variants={buttonVariants}
                            initial="collapse"
                            animate={isExpanded ? "expand" : "collapse"}
                            transition={TRANSITION}
                            className='relative flex items-center justify-center outline-none border-none h-[60px] z-20 origin-center'
                        >
                            <button 
                                onClick={() => { setIsExpanded(true); setTimeout(() => searchInputRef.current?.focus(), 100); }} 
                                className='h-[55px] w-full cursor-pointer flex items-center rounded-full bg-[#0b0c0f] hover:bg-[#0e1015] text-theme-text-primary font-medium shadow-[0_6px_24px_rgba(0,0,0,0.45)] px-4 overflow-hidden transition-colors'
                            >
                                <AnimatePresence>
                                    {!isExpanded && (
                                        <motion.span 
                                            initial={{ opacity: 0, scale: 0 }}
                                            animate={{ opacity: 1, scale: 1 }}
                                            exit={{ opacity: 0, scale: 0, width: 0, marginRight: 0 }}
                                            transition={{ duration: 0.2 }}
                                            className='flex items-center justify-center mr-3 text-theme-text-disabled shrink-0'
                                        >
                                            <Search className="w-5 h-5" />
                                        </motion.span>
                                    )}
                                </AnimatePresence>
                                <motion.input
                                    layout
                                    ref={searchInputRef}
                                    value={searchQuery}
                                    type="text"
                                    placeholder={isExpanded ? "Search developers, projects, skills..." : "Search..."}
                                    onChange={(e) => setSearchQuery(e.target.value)}
                                    onBlur={() => { if (!searchQuery) { setIsExpanded(false) } }}
                                    className='h-full w-full bg-transparent text-lg placeholder-zinc-500 outline-none text-theme-text-primary'
                                />
                                {isSearching && (
                                    <span className="pl-3 flex items-center shrink-0">
                                        <Loader2 className="h-5 w-5 text-theme-text-disabled animate-spin" />
                                    </span>
                                )}
                            </button>
                        </motion.div>
                    </div>
                </div>

                {/* SEARCH RESULTS OVERRIDE */}
                {searchResults && (
                    <div className="space-y-12 animate-in fade-in slide-in-from-bottom-4 duration-500">
                        <div className="flex items-center justify-between border-b border-theme-border-primary/10 pb-4">
                            <h2 className="text-2xl font-bold">Search Results</h2>
                            <button onClick={() => setSearchQuery("")} className="text-sm text-theme-text-muted hover:text-theme-text-primary">Clear</button>
                        </div>
                        
                        {searchResults.projects.length > 0 && (
                            <div>
                                <h3 className="text-xl font-bold mb-6 flex items-center gap-2"><FolderRoot className="text-blue-400"/> Projects</h3>
                                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                                    {searchResults.projects.map(p => <ProjectCard key={p._id} project={p} navigate={navigate} />)}
                                </div>
                            </div>
                        )}
                        
                        {searchResults.developers.length > 0 && (
                            <div>
                                <h3 className="text-xl font-bold mb-6 flex items-center gap-2 mt-10"><Users className="text-blue-400"/> Developers</h3>
                                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-6 gap-6">
                                    {searchResults.developers.map(d => (
                                        <DeveloperCard 
                                            key={d._id} 
                                            dev={d} 
                                            onConnect={handleConnect} 
                                            pendingAction={pendingConnect}
                                            isSent={sentRequests.includes(d._id)}
                                            isRemoving={removingDevs.includes(d._id)}
                                        />
                                    ))}
                                </div>
                            </div>
                        )}

                        {searchResults.projects.length === 0 && searchResults.developers.length === 0 && !isSearching && (
                            <div className="text-center py-20 bg-theme-bg-primary border border-theme-border-primary/10 rounded-3xl">
                                <Search className="w-12 h-12 text-zinc-600 mx-auto mb-4" />
                                <h3 className="text-xl font-bold text-theme-text-primary mb-2">No results found</h3>
                                <p className="text-theme-text-disabled">Try adjusting your search terms.</p>
                            </div>
                        )}
                    </div>
                )}

                {/* NORMAL EXPLORE VIEW (HIDDEN WHEN SEARCHING) */}
                {!searchResults && (
                    <>
                        {/* COMMUNITY OVERVIEW METRICS */}
                        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 md:gap-6">
                            <MetricCard title="Developers" value={metrics.totalDevelopers.toLocaleString()} icon={Users} colorClass="text-blue-400" />
                            <MetricCard title="Total Projects" value={metrics.totalProjects.toLocaleString()} icon={FolderRoot} colorClass="text-[#3291FF]" />
                            <MetricCard title="Public Projects" value={metrics.publicProjects.toLocaleString()} icon={Globe} colorClass="text-zinc-300" />
                            <MetricCard title="Active This Month" value={metrics.activeDevelopers.toLocaleString()} icon={Activity} colorClass="text-[#3291FF]" />
                        </div>

                        <div className="grid grid-cols-1 xl:grid-cols-3 gap-10 lg:gap-16">
                            {/* LEFT COLUMN: PROJECTS & DISCOVERY */}
                            <div className="xl:col-span-2 space-y-16">
                                {/* FEATURED / TRENDING PROJECTS */}
                                <section>
                                    <div className="flex items-center justify-between mb-8">
                                        <h2 className="text-3xl font-bold text-theme-text-primary flex items-center gap-3">
                                            <TrendingUp className="text-blue-500" /> Projects Worth Exploring
                                        </h2>
                                        <button className="text-sm font-bold text-theme-text-muted hover:text-theme-text-primary flex items-center gap-1 transition-colors">
                                            View All <ChevronRight size={16} />
                                        </button>
                                    </div>
                                    
                                    {projects.length > 0 ? (
                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                            {projects.map(project => (
                                                <ProjectCard key={project._id} project={project} navigate={navigate} />
                                            ))}
                                        </div>
                                    ) : (
                                        <div className="bg-theme-bg-primary border border-theme-border-primary/10 rounded-3xl p-12 text-center">
                                            <FolderRoot className="w-12 h-12 text-zinc-600 mx-auto mb-4" />
                                            <h3 className="text-xl font-bold text-theme-text-primary mb-2">No public projects yet.</h3>
                                            <p className="text-theme-text-disabled mb-6">Be the first developer to showcase a project.</p>
                                            <button onClick={() => navigate('/app/projects')} className="bg-theme-text-primary text-theme-bg-primary font-bold px-6 py-2.5 rounded-xl hover:opacity-90 transition-colors">Go to Projects</button>
                                        </div>
                                    )}
                                </section>

                                {/* DEVELOPERS TO DISCOVER */}
                                <section>
                                    <div className="flex items-center justify-between mb-8">
                                        <h2 className="text-3xl font-bold text-theme-text-primary flex items-center gap-3">
                                            <Code className="text-[#0070F3]" /> Developers to Discover
                                        </h2>
                                    </div>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                                        {developers.map(dev => (
                                            <DeveloperCard 
                                                key={dev._id} 
                                                dev={dev} 
                                                onConnect={handleConnect} 
                                                pendingAction={pendingConnect}
                                                isSent={sentRequests.includes(dev._id)}
                                                isRemoving={removingDevs.includes(dev._id)}
                                            />
                                        ))}
                                    </div>
                                    {hasMoreDevs && (
                                        <div className="mt-10 flex justify-center">
                                            <button 
                                                onClick={loadMoreDevelopers}
                                                disabled={loadingMoreDevs}
                                                className="bg-theme-bg-primary hover:bg-theme-border-primary/5 border border-theme-border-primary/10 text-theme-text-primary font-semibold py-3 px-8 rounded-xl transition-all duration-300 flex items-center gap-2 disabled:opacity-50"
                                            >
                                                {loadingMoreDevs ? <Loader2 size={18} className="animate-spin" /> : null}
                                                {loadingMoreDevs ? "Loading..." : "Load More Profiles"}
                                            </button>
                                        </div>
                                    )}
                                </section>
                            </div>

                            {/* RIGHT COLUMN: LEADERBOARD */}
                            <div className="xl:col-span-1">
                                <div className="bg-[#0b0c0f] rounded-3xl overflow-hidden sticky top-24 shadow-[0_6px_28px_rgba(0,0,0,0.45)]">
                                    <div className="p-6 border-b border-theme-border-primary/10 relative">
                                        <div className="flex items-center justify-between">
                                            <h2 className="text-2xl font-bold text-theme-text-primary flex items-center gap-2">
                                                <Star className="text-[#0070F3] fill-[#0070F3]/20" /> CodeSarthi Builders
                                            </h2>
                                            <button 
                                                onClick={() => setShowRules(!showRules)}
                                                className={`p-1.5 rounded-lg border transition-colors ${showRules ? 'bg-theme-text-primary/10 border-theme-border-primary/20 text-theme-text-primary' : 'bg-transparent border-transparent text-theme-text-disabled hover:text-theme-text-primary hover:bg-theme-border-primary/5'}`}
                                            >
                                                <Info size={18} />
                                            </button>
                                        </div>
                                        <p className="text-sm text-theme-text-disabled mt-2">Community leaderboard ranked by Builder Score.</p>
                                        
                                        {/* Rules Dropdown */}
                                        {showRules && (
                                            <div className="absolute top-6 right-6 w-full max-w-[calc(100%-3rem)] sm:w-[350px] z-50 bg-theme-bg-primary border border-theme-border-primary/10 rounded-xl p-4 shadow-2xl shadow-black animate-in fade-in zoom-in-95 origin-top-right">
                                                <div className="flex items-center justify-between mb-3 border-b border-theme-border-primary/10 pb-2">
                                                    <h4 className="font-bold text-theme-text-primary text-sm">Builder Score Rules</h4>
                                                    <button onClick={() => setShowRules(false)} className="text-theme-text-disabled hover:text-theme-text-primary"><X size={14}/></button>
                                                </div>
                                                <ul className="space-y-2.5 text-xs text-theme-text-muted">
                                                    <li className="flex gap-2 items-start">
                                                        <span className="text-blue-400 font-bold mt-0.5">•</span>
                                                        <span><strong>Quantity & Quality:</strong> Project count adds to your score with diminishing returns (up to 20 projects) so quality prevails.</span>
                                                    </li>
                                                    <li className="flex gap-2 items-start">
                                                        <span className="text-[#3291FF] font-bold mt-0.5">•</span>
                                                        <span><strong>Completion:</strong> Finished projects carry significantly more weight than abandoned ones.</span>
                                                    </li>
                                                    <li className="flex gap-2 items-start">
                                                        <span className="text-zinc-300 font-bold mt-0.5">•</span>
                                                        <span><strong>Public Showcase:</strong> Publicly visible projects give a bonus over private ones.</span>
                                                    </li>
                                                    <li className="flex gap-2 items-start">
                                                        <span className="text-[#3291FF] font-bold mt-0.5">•</span>
                                                        <span><strong>Recent Activity:</strong> Recent updates decay over time, rewarding consistent builders.</span>
                                                    </li>
                                                    <li className="flex gap-2 items-start">
                                                        <span className="text-[#3291FF] font-bold mt-0.5">•</span>
                                                        <span><strong>Contributions:</strong> Active participation in team projects increases your rank.</span>
                                                    </li>
                                                </ul>
                                            </div>
                                        )}
                                    </div>
                                    <div className="flex flex-col">
                                        {leaderboard.map((dev, idx) => (
                                            <LeaderboardRow 
                                                key={dev._id} 
                                                dev={dev} 
                                                index={idx} 
                                            />
                                        ))}
                                    </div>
                                    <div className="p-4 bg-theme-bg-tertiary border-t border-theme-border-primary/10 text-center text-xs text-theme-text-disabled">
                                        Score calculated from project creation, public visibility, and community activity.
                                    </div>
                                </div>
                            </div>
                        </div>
                    </>
                )}
            </div>
        </div>
    );
}
