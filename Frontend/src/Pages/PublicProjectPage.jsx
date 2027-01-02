import React, { useState, useEffect } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import axios from 'axios';
import BASE_URL from './auth/baseURL';
import { Helmet } from 'react-helmet';
import { LayoutDashboard, FileText, Loader2, ChevronLeft } from 'lucide-react';
import PublicProjectDashboard from './PublicProjectDashboard';
import PublicIssueListView from './PublicIssueListView';
import DynamicBanner from '../components/DynamicBanner';
import { WritingBenchContent, ExpandableMistBlock, writingToPlainText } from '../components/WritingBench';
import { CodexaWordmark } from '../components/CodexaBrand';

const PublicProjectPage = () => {
    const { slug } = useParams();
    const navigate = useNavigate();
    const [projectData, setProjectData] = useState(null);
    const [issues, setIssues] = useState([]);
    const [commits, setCommits] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [activeTab, setActiveTab] = useState('dashboard');

    useEffect(() => {
        const fetchProjectData = async () => {
            try {
                // Fetch basic project details
                const resProject = await axios.get(`${BASE_URL}/public/projects/${slug}`);
                setProjectData(resProject.data);

                // Fetch public issues
                const resIssues = await axios.get(`${BASE_URL}/public/projects/${slug}/issues`);
                if (resIssues.data.success) {
                    setIssues(resIssues.data.issues || []);
                }

                // Fetch public commits
                const resCommits = await axios.get(`${BASE_URL}/public/projects/${slug}/commits`);
                if (resCommits.data.success) {
                    setCommits(resCommits.data.data.commits || []);
                }

            } catch (err) {
                setError(err.response?.data?.error || 'Project not found or is private.');
            } finally {
                setLoading(false);
            }
        };
        fetchProjectData();
    }, [slug]);

    if (loading) {
        return (
            <div className="min-h-screen bg-theme-bg-primary flex items-center justify-center">
                <div className="flex flex-col items-center gap-4">
                    <Loader2 className="w-12 h-12 text-[#0070F3] animate-spin" />
                    <span className="text-theme-text-muted font-medium animate-pulse">Loading project details...</span>
                </div>
            </div>
        );
    }

    if (error || !projectData) {
        return (
            <div className="min-h-screen bg-theme-bg-primary flex flex-col items-center justify-center text-center px-4">
                <h1 className="text-4xl font-black text-theme-text-primary mb-4">404</h1>
                <p className="text-theme-text-muted max-w-md">{error}</p>
                <Link to="/" className="mt-8 px-6 py-2.5 bg-theme-text-primary text-theme-bg-primary font-bold rounded-xl hover:opacity-90 transition-colors">
                    Return Home
                </Link>
            </div>
        );
    }

    const { project } = projectData;

    const getStatusColor = (status) => {
        switch (status) {
            case 'completed': return 'bg-[#0070F3]/10 text-[#0070F3] border-[#0070F3]/20';
            case 'active': return 'bg-blue-500/10 text-blue-500 border-blue-500/20';
            case 'on_hold': return 'bg-[#0070F3]/10 text-[#0070F3] border-[#0070F3]/20';
            default: return 'bg-zinc-500/10 text-theme-text-muted border-zinc-500/20';
        }
    };

    const getPriorityColor = (priority) => {
        switch (priority) {
            case 'urgent': return 'bg-rose-500/10 text-rose-500 border-rose-500/20';
            case 'high': return 'bg-[#0070F3]/10 text-[#0070F3] border-[#0070F3]/20';
            case 'medium': return 'bg-blue-500/10 text-blue-500 border-blue-500/20';
            default: return 'bg-zinc-500/10 text-theme-text-muted border-zinc-500/20';
        }
    };

    const renderTabNavigation = () => (
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar border-b border-white/[0.08] pb-4">
            <button
                onClick={() => setActiveTab('dashboard')}
                className={`flex items-center gap-2 px-4 py-2 rounded-xl transition-all duration-300 font-bold text-sm whitespace-nowrap ${
                    activeTab === 'dashboard' 
                    ? 'bg-theme-text-primary text-theme-bg-primary shadow-lg shadow-white/10' 
                    : 'text-theme-text-muted hover:bg-white/[0.05] hover:text-theme-text-primary'
                }`}
            >
                <LayoutDashboard className="w-4 h-4" />
                Dashboard
            </button>
            <button
                onClick={() => setActiveTab('issues')}
                className={`flex items-center gap-2 px-4 py-2 rounded-xl transition-all duration-300 font-bold text-sm whitespace-nowrap ${
                    activeTab === 'issues' 
                    ? 'bg-theme-text-primary text-theme-bg-primary shadow-lg shadow-white/10' 
                    : 'text-theme-text-muted hover:bg-white/[0.05] hover:text-theme-text-primary'
                }`}
            >
                <FileText className="w-4 h-4" />
                Issues
            </button>
        </div>
    );

    return (
        <div className="min-h-screen bg-theme-bg-primary text-theme-text-primary selection:bg-[#0070F3]/30">
            <Helmet>
                <title>{project.title} | CodeSarthi Public Project</title>
                <meta name="description" content={writingToPlainText(project.description) || 'A public project on CodeSarthi'} />
                {project.banner?.url && <meta property="og:image" content={project.banner.url} />}
            </Helmet>

            {/* Navigation Bar */}
            <nav className="border-b border-white/5 bg-theme-bg-primary/50 backdrop-blur-md sticky top-0 z-50">
                <div className="w-full mx-auto px-4 md:px-8 h-16 flex items-center justify-between">
                    <div className="flex items-center gap-4 md:gap-6">
                        <button onClick={() => navigate(-1)} className="flex items-center gap-1 text-sm text-theme-text-muted hover:text-theme-text-primary transition-colors bg-theme-border-primary/5 hover:bg-white/10 px-3 py-1.5 rounded-lg border border-white/5 hover:border-white/20 shadow-sm">
                            <ChevronLeft className="w-4 h-4" />
                            <span className="font-semibold hidden sm:inline">Back</span>
                        </button>
                        <a href="https://codexa.in" target="_blank" rel="noopener noreferrer" aria-label="CodeSarthi" className="flex items-center relative z-30 text-theme-text-primary cursor-pointer group">
                            <CodexaWordmark
                                markClassName="h-[21px] sm:h-[23px]"
                                textClassName="text-[24px] sm:text-[26px]"
                            />
                        </a>
                    </div>
                    <div className="flex items-center gap-4">
                        <span className="px-3 py-1 rounded-full bg-[#0070F3]/10 border border-[#0070F3]/20 text-[#3291FF] text-xs font-bold uppercase tracking-widest">
                            Public Project
                        </span>
                    </div>
                </div>
            </nav>

            <main className="w-full mx-auto px-4 md:px-8 py-8 space-y-8">
                
                {/* Header Section */}
                <header className="space-y-6">
                    <div className="w-full max-w-[1280px] mx-auto aspect-[2/1] md:max-h-[640px] rounded-3xl overflow-hidden border border-theme-border-primary/10 relative group">
                        {project.banner?.url ? (
                            <img 
                                src={project.banner.url} 
                                alt={`${project.title} Banner`} 
                                className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
                            />
                        ) : (
                            <div className="w-full h-full group-hover:scale-105 transition-transform duration-700">
                                <DynamicBanner project={project} />
                            </div>
                        )}
                        <div className="absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-black to-transparent" />
                    </div>
                    
                    <div className="space-y-4">
                        <h1 className="text-4xl md:text-5xl font-black tracking-tight">{project.title}</h1>
                        <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs uppercase tracking-wider font-extrabold px-3 py-1.5 rounded-xl border bg-white/[0.03] text-theme-text-secondary border-white/[0.08]">
                                {project.teamName || 'Independent'}
                            </span>
                            <span className={`text-xs uppercase tracking-wider font-extrabold px-3 py-1.5 rounded-xl border ${getStatusColor(project.status)}`}>
                                {project.status.replace('_', ' ')}
                            </span>
                            <span className={`text-xs uppercase tracking-wider font-extrabold px-3 py-1.5 rounded-xl border ${getPriorityColor(project.priority)}`}>
                                {project.priority}
                            </span>
                        </div>
                        <div className="max-w-3xl rounded-2xl bg-[#0b0c0f] px-5 py-4">
                            <ExpandableMistBlock collapsedHeight={180} mistColor="#0b0c0f">
                                <WritingBenchContent
                                    value={project.description}
                                    fallbackMode="markdown"
                                    emptyText="No description provided for this project."
                                />
                            </ExpandableMistBlock>
                        </div>
                    </div>
                </header>

                <div className="pt-8">
                    {renderTabNavigation()}
                    
                    {activeTab === 'dashboard' && (
                        <PublicProjectDashboard 
                            commits={commits} 
                            activeIssues={issues.filter(i => ['open', 'in_progress', 'todo', 'planning'].includes(i.status))}
                        />
                    )}

                    {activeTab === 'issues' && (
                        <PublicIssueListView allIssues={issues} />
                    )}
                </div>

            </main>
        </div>
    );
};

export default PublicProjectPage;
