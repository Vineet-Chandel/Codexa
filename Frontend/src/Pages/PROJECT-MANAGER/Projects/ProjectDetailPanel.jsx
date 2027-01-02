import { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useSelector, useDispatch } from 'react-redux';
import { AnimatePresence, motion } from 'framer-motion';
import axios from 'axios';
import BASE_URL from '../../auth/baseURL';
import { setProjectDetail, updateProjectInTeam, removeProjectFromTeam } from '../../../utils/projectSlice';
import IssueListView from '../Issues/IssueListView';
import DeleteConfirmModal from '../DeleteConfirmModal';
import AlertModal from '../AlertModal';
import ProjectLinksModal from './ProjectLinksModal';
import ProjectDashboard from './ProjectDashboard';
import ProjectNotificationsPage from './Notifications/ProjectNotificationsPage';
import ProjectEnvironmentsPage from './Environments/ProjectEnvironmentsPage';
import ProjectEnvironmentSettings from './ProjectEnvironmentSettings';
import ProjectDocumentationPage from './Documentation/ProjectDocumentationPage';
import { useNavigate, useSearchParams, useParams, useLocation } from 'react-router-dom';
import { MessageCircle, Users } from 'lucide-react';
import { getVanityTeamUrl, getVanityProjectUrl } from '../../../utils/vanityUrls';
import CustomSelect from '@/components/ui/CustomSelect';
import ProjectArchitecture from '../Teams/ProjectArchitecture';
import GlowTabBar from '@/components/ui/GlowTabBar';
import TeamPresenceBadge from '@/components/TeamPresenceBadge';
import { WritingBenchField, WritingBenchContent, ExpandableMistBlock } from '../../../components/WritingBench';


const ProjectDetailPanel = ({ teamId, projectId, onBack, myRole, initialIssueId, backLabel = 'Back to Projects' }) => {
    const navigate = useNavigate();
    const location = useLocation();
    const dispatch = useDispatch();
    const cachedDetail = useSelector(store => store.projects?.projectDetails?.[projectId]);
    const currentUser = useSelector(store => store.user?.user?.DATA || store.user?.user);
    const hasAccountGithub = Boolean(currentUser?.github?.connected && currentUser?.github?.status === 'connected' && currentUser?.github?.installationId);
    const [project, setProject] = useState(cachedDetail?.project || null);
    const [loading, setLoading] = useState(!cachedDetail?.isFetched);
    const [error, setError] = useState(null);
    const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
    const [deleting, setDeleting] = useState(false);
    const [isArchiveModalOpen, setIsArchiveModalOpen] = useState(false);
    const [archiving, setArchiving] = useState(false);
    const [alertData, setAlertData] = useState(null);
    const [isLinkModalOpen, setIsLinkModalOpen] = useState(false);
    const [addingLink, setAddingLink] = useState(false);
    const [isMenuOpen, setIsMenuOpen] = useState(false);
    const menuRef = useRef(null);
    const fileInputRef = useRef(null);

    const params = useParams();
    const [searchParams] = useSearchParams();
    
    // Valid tabs for a project
    const validTabs = ['dashboard', 'issues', 'notifications', 'environments', 'settings', 'architecture', 'documentation'];
    // Because of route ambiguity with vanity URLs, React Router might map the tab to `projectId` or another param.
    // We search the parameter values directly to find if any of them is a valid tab.
    const urlTab = Object.values(params).find(val => val && validTabs.includes(val));
    
    // Settings tab states
    const [activeTab, setActiveTab] = useState(urlTab || searchParams.get('tab') || (initialIssueId ? 'issues' : 'dashboard'));
    
    // Sync tab when navigating to a specific issue from dashboard or search params change
    useEffect(() => {
        if (initialIssueId) {
            setActiveTab('issues');
        } else if (urlTab) {
            setActiveTab(urlTab);
        } else if (searchParams.get('tab')) {
            setActiveTab(searchParams.get('tab'));
        } else {
            setActiveTab('dashboard');
        }
    }, [initialIssueId, searchParams, urlTab]);

    const handleTabClick = (newTab) => {
        setActiveTab(newTab);
        if (project) {
            navigate(`${getVanityProjectUrl(project)}/${newTab}`, { state: location.state });
        }
    };

    const [githubUrl, setGithubUrl] = useState('');
    const [connecting, setConnecting] = useState(false);
    const [disconnecting, setDisconnecting] = useState(false);
    const [notifying, setNotifying] = useState(false);
    
    // Banner states
    const [uploadingBanner, setUploadingBanner] = useState(false);
    const [fetchingBanner, setFetchingBanner] = useState(false);
    const [removingBanner, setRemovingBanner] = useState(false);
    const [isRemoveBannerModalOpen, setIsRemoveBannerModalOpen] = useState(false);
    
    // Visibility states
    const [isVisibilityModalOpen, setIsVisibilityModalOpen] = useState(false);
    const [pendingVisibility, setPendingVisibility] = useState(null);
    const [changingVisibility, setChangingVisibility] = useState(false);
    const [regeneratingSlug, setRegeneratingSlug] = useState(false);

    // Repository selection states
    const [repositories, setRepositories] = useState([]);
    const [fetchingRepos, setFetchingRepos] = useState(false);
    const [selectedRepoId, setSelectedRepoId] = useState('');
    const [connectingRepo, setConnectingRepo] = useState(false);
    const [repository, setRepository] = useState(cachedDetail?.repository || null);
    const [syncing, setSyncing] = useState(false);
    const [manualRepoUrl, setManualRepoUrl] = useState('');

    useEffect(() => {
        const handleClickOutside = (event) => {
            if (menuRef.current && !menuRef.current.contains(event.target)) {
                setIsMenuOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    // Project settings form state (edited exclusively in the Settings tab)
    const [editData, setEditData] = useState({
        title: cachedDetail?.project?.title || '',
        description: cachedDetail?.project?.description || '',
        status: cachedDetail?.project?.status || 'planning',
        priority: cachedDetail?.project?.priority || 'medium',
        visibility: cachedDetail?.project?.visibility || 'private'
    });
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        if (!cachedDetail?.isFetched) {
            fetchProject();
        } else {
            setProject(cachedDetail.project);
            setRepository(cachedDetail.repository || null);
            setEditData({
                title: cachedDetail.project.title || '',
                description: cachedDetail.project.description || '',
                status: cachedDetail.project.status || 'planning',
                priority: cachedDetail.project.priority || 'medium',
                visibility: cachedDetail.project.visibility || 'private'
            });
            setLoading(false);
        }
    }, [projectId, cachedDetail?.isFetched]);

    // Keep settings draft synced whenever saved project metadata changes
    useEffect(() => {
        if (!project) return;
        setEditData({
            title: project.title || '',
            description: project.description || '',
            status: project.status || 'planning',
            priority: project.priority || 'medium',
            visibility: project.visibility || 'private'
        });
    }, [project?._id, project?.title, project?.description, project?.status, project?.priority, project?.visibility]);

    // Polling sync status
    useEffect(() => {
        let timer;
        if (repository && (repository.syncStatus === 'SYNCING' || repository.syncStatus === 'QUEUED')) {
            timer = setInterval(async () => {
                try {
                    const endpoint = teamId && teamId !== 'null' ? `${BASE_URL}/teams/${teamId}/projects/${projectId}` : `${BASE_URL}/personal-projects/${projectId}`;
                    const res = await axios.get(endpoint, { withCredentials: true });
                    if (res.data.repository) {
                        setRepository(res.data.repository);
                        dispatch(setProjectDetail({ projectId, project: res.data.project, repository: res.data.repository }));
                    }
                } catch (err) {
                    console.error("Polling repository sync status failed:", err);
                }
            }, 3000);
        }
        return () => clearInterval(timer);
    }, [repository?.syncStatus, projectId, teamId]);

    const fetchProject = async () => {
        setLoading(true);
        try {
            const endpoint = teamId && teamId !== 'null' ? `${BASE_URL}/teams/${teamId}/projects/${projectId}` : `${BASE_URL}/personal-projects/${projectId}`;
            const res = await axios.get(endpoint, { withCredentials: true });
            setProject(res.data.project);
            setRepository(res.data.repository || null);
            setEditData({
                title: res.data.project.title,
                description: res.data.project.description,
                status: res.data.project.status,
                priority: res.data.project.priority,
                visibility: res.data.project.visibility || 'private'
            });
            dispatch(setProjectDetail({ projectId, project: res.data.project, repository: res.data.repository }));
        } catch (err) {
            setError(err.response?.data?.error || "Failed to load project");
        } finally {
            setLoading(false);
        }
    };

    const handleSyncGitHub = async () => {
        setSyncing(true);
        try {
            const res = await axios.post(`${BASE_URL}/projects/${projectId}/github/sync`, {}, { withCredentials: true });
            setAlertData({
                type: 'success',
                title: 'Sync Enqueued',
                message: 'Initial repository synchronization has been enqueued.'
            });
            setRepository(prev => ({ ...prev, syncStatus: 'QUEUED' }));
        } catch (err) {
            setAlertData({
                type: 'error',
                title: 'Sync Failed',
                message: err.response?.data?.message || 'Failed to start synchronization.'
            });
        } finally {
            setSyncing(false);
        }
    };

    const savedTitle = project?.title || '';
    const savedDescription = project?.description || '';
    const savedStatus = project?.status || 'planning';
    const savedPriority = project?.priority || 'medium';

    const titleChanged = editData.title !== savedTitle;
    const descriptionChanged = editData.description !== savedDescription;
    const statusChanged = editData.status !== savedStatus;
    const priorityChanged = editData.priority !== savedPriority;
    const hasSettingsChanges = Boolean(
        activeTab === 'settings' && (titleChanged || descriptionChanged || statusChanged || priorityChanged)
    );
    const changedLabels = [
        titleChanged && 'Name',
        descriptionChanged && 'Description',
        statusChanged && 'Status',
        priorityChanged && 'Priority',
    ].filter(Boolean);

    const handleCancelSettings = () => {
        setEditData({
            title: savedTitle,
            description: savedDescription,
            status: savedStatus,
            priority: savedPriority,
            visibility: project?.visibility || 'private'
        });
    };

    const handleSave = async (e) => {
        if (e?.preventDefault) e.preventDefault();
        if (!hasSettingsChanges) return;
        setSaving(true);
        try {
            const payload = {
                title: editData.title,
                description: editData.description,
                status: editData.status,
                priority: editData.priority,
            };
            const endpoint = teamId && teamId !== 'null' ? `${BASE_URL}/teams/${teamId}/projects/${projectId}` : `${BASE_URL}/personal-projects/${projectId}`;
            const res = await axios.patch(endpoint, payload, { withCredentials: true });
            const updatedProject = res.data.project;
            setProject(updatedProject);
            dispatch(setProjectDetail({ projectId, project: updatedProject, repository }));
            dispatch(updateProjectInTeam({ teamId, project: updatedProject }));
            setAlertData({
                type: 'success',
                title: 'Changes Saved',
                message: 'Project settings saved successfully.'
            });
        } catch (err) {
            setAlertData({ type: 'error', message: err.response?.data?.error || "Failed to update project" });
        } finally {
            setSaving(false);
        }
    };

    const handleArchive = async () => {
        setArchiving(true);
        try {
            if (teamId && teamId !== 'null') {
                await axios.patch(`${BASE_URL}/teams/${teamId}/projects/${projectId}/archive`, {}, { withCredentials: true });
            } else {
                // Personal projects don't have archive currently, can just delete or ignore
            }
            if (teamId && teamId !== 'null') dispatch(removeProjectFromTeam({ teamId, projectId }));
            setIsArchiveModalOpen(false);
            onBack();
        } catch (err) {
            setAlertData({ type: 'error', message: err.response?.data?.error || "Failed to archive project" });
            setArchiving(false);
        }
    };

    const handleUploadBanner = async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;

        const img = new Image();
        img.onload = async () => {
            if (img.width < 640 || img.height < 320) {
                setAlertData({ type: 'error', message: 'Images should be at least 640×320px (1280×640px for best display). Other dimensions are strictly prohibited.' });
                if (fileInputRef.current) fileInputRef.current.value = '';
                return;
            }

            const formData = new FormData();
            formData.append('banner', file);

            setUploadingBanner(true);
            try {
                const endpoint = teamId && teamId !== 'null' ? `${BASE_URL}/teams/${teamId}/projects/${projectId}/banner/upload` : `${BASE_URL}/personal-projects/${projectId}/banner/upload`;
                const res = await axios.post(endpoint, formData, { 
                    withCredentials: true,
                    headers: { 'Content-Type': 'multipart/form-data' }
                });
                setProject(res.data.project);
                dispatch(setProjectDetail({ projectId, project: res.data.project }));
                if(teamId && teamId !== 'null') dispatch(updateProjectInTeam({ teamId, project: res.data.project }));
                setAlertData({ type: 'success', message: 'Project banner uploaded successfully!' });
            } catch (err) {
                setAlertData({ type: 'error', message: err.response?.data?.error || "Failed to upload banner" });
            } finally {
                setUploadingBanner(false);
                if (fileInputRef.current) fileInputRef.current.value = '';
            }
        };
        img.onerror = () => {
             setAlertData({ type: 'error', message: 'Invalid image file.' });
             if (fileInputRef.current) fileInputRef.current.value = '';
        };
        img.src = URL.createObjectURL(file);
    };

    const handleFetchGithubBanner = async () => {
        setFetchingBanner(true);
        try {
            const endpoint = teamId && teamId !== 'null' ? `${BASE_URL}/teams/${teamId}/projects/${projectId}/banner/github` : `${BASE_URL}/personal-projects/${projectId}/banner/github`;
            const res = await axios.post(endpoint, {}, { withCredentials: true });
            setProject(res.data.project);
            dispatch(setProjectDetail({ projectId, project: res.data.project }));
            if(teamId && teamId !== 'null') dispatch(updateProjectInTeam({ teamId, project: res.data.project }));
            setAlertData({ type: 'success', message: 'Project banner fetched from GitHub!' });
        } catch (err) {
            setAlertData({ type: 'error', message: err.response?.data?.error || "Failed to fetch banner from GitHub" });
        } finally {
            setFetchingBanner(false);
        }
    };

    const handleRemoveBanner = async () => {
        setRemovingBanner(true);
        try {
            const endpoint = teamId && teamId !== 'null' ? `${BASE_URL}/teams/${teamId}/projects/${projectId}/banner` : `${BASE_URL}/personal-projects/${projectId}/banner`;
            const res = await axios.delete(endpoint, { withCredentials: true });
            setProject(res.data.project);
            dispatch(setProjectDetail({ projectId, project: res.data.project }));
            if(teamId && teamId !== 'null') dispatch(updateProjectInTeam({ teamId, project: res.data.project }));
            setIsRemoveBannerModalOpen(false);
        } catch (err) {
            setAlertData({ type: 'error', message: err.response?.data?.error || "Failed to remove banner" });
        } finally {
            setRemovingBanner(false);
        }
    };

    const handleChangeVisibility = async () => {
        if (!pendingVisibility) return;
        setChangingVisibility(true);
        try {
            const endpoint = teamId && teamId !== 'null' ? `${BASE_URL}/teams/${teamId}/projects/${projectId}` : `${BASE_URL}/personal-projects/${projectId}`;
            const res = await axios.patch(endpoint, { visibility: pendingVisibility }, { withCredentials: true });
            setProject(res.data.project);
            dispatch(setProjectDetail({ projectId, project: res.data.project }));
            if(teamId && teamId !== 'null') dispatch(updateProjectInTeam({ teamId, project: res.data.project }));
            setIsVisibilityModalOpen(false);
            setAlertData({ type: 'success', message: `Project is now ${pendingVisibility}!` });
        } catch (err) {
            setAlertData({ type: 'error', message: err.response?.data?.error || "Failed to change visibility" });
        } finally {
            setChangingVisibility(false);
            setPendingVisibility(null);
        }
    };

    const handleRegenerateSlug = async () => {
        setRegeneratingSlug(true);
        try {
            const endpoint = teamId && teamId !== 'null' ? `${BASE_URL}/teams/${teamId}/projects/${projectId}/regenerate-slug` : `${BASE_URL}/personal-projects/${projectId}/regenerate-slug`;
            const res = await axios.post(endpoint, {}, { withCredentials: true });
            setProject(res.data.project);
            dispatch(setProjectDetail({ projectId, project: res.data.project }));
            if(teamId && teamId !== 'null') dispatch(updateProjectInTeam({ teamId, project: res.data.project }));
            setAlertData({ type: 'success', message: 'Public link regenerated successfully!' });
        } catch (err) {
            setAlertData({ type: 'error', message: err.response?.data?.error || "Failed to regenerate link" });
        } finally {
            setRegeneratingSlug(false);
        }
    };

    const handleDelete = async () => {
        setDeleting(true);
        try {
            const endpoint = teamId && teamId !== 'null' ? `${BASE_URL}/teams/${teamId}/projects/${projectId}` : `${BASE_URL}/personal-projects/${projectId}`;
            await axios.delete(endpoint, { withCredentials: true });
            if (teamId && teamId !== 'null') dispatch(removeProjectFromTeam({ teamId, projectId }));
            setIsDeleteModalOpen(false);
            onBack();
        } catch (err) {
            setAlertData({ type: 'error', message: err.response?.data?.error || "Failed to delete project" });
            setDeleting(false);
        }
    };

    const handleAddLink = async (linkData, callback) => {
        setAddingLink(true);
        try {
            const updatedLinks = [...(project.links || []), linkData];
            const endpoint = teamId && teamId !== 'null' ? `${BASE_URL}/teams/${teamId}/projects/${projectId}` : `${BASE_URL}/personal-projects/${projectId}`;
            const res = await axios.patch(endpoint, { links: updatedLinks }, { withCredentials: true });
            setProject(res.data.project);
            dispatch(setProjectDetail({ projectId, project: res.data.project }));
            dispatch(updateProjectInTeam({ teamId, project: res.data.project }));
            setAlertData({ type: 'success', message: 'Project link saved successfully!' });
            if (callback) callback(true);
        } catch (err) {
            setAlertData({ type: 'error', message: err.response?.data?.error || "Failed to add project link" });
            if (callback) callback(false);
        } finally {
            setAddingLink(false);
        }
    };

    const handleRemoveLink = async (indexToRemove) => {
        try {
            const updatedLinks = project.links.filter((_, i) => i !== indexToRemove);
            const endpoint = teamId && teamId !== 'null' ? `${BASE_URL}/teams/${teamId}/projects/${projectId}` : `${BASE_URL}/personal-projects/${projectId}`;
            const res = await axios.patch(endpoint, { links: updatedLinks }, { withCredentials: true });
            setProject(res.data.project);
            dispatch(setProjectDetail({ projectId, project: res.data.project }));
            dispatch(updateProjectInTeam({ teamId, project: res.data.project }));
            setAlertData({ type: 'info', message: 'Link removed.' });
        } catch (err) {
            setAlertData({ type: 'error', message: err.response?.data?.error || "Failed to remove project link" });
        }
    };

    const handleEditLink = async (indexToEdit, updatedLinkData, callback) => {
        setAddingLink(true);
        try {
            const updatedLinks = [...(project.links || [])];
            updatedLinks[indexToEdit] = updatedLinkData;
            const endpoint = teamId && teamId !== 'null' ? `${BASE_URL}/teams/${teamId}/projects/${projectId}` : `${BASE_URL}/personal-projects/${projectId}`;
            const res = await axios.patch(endpoint, { links: updatedLinks }, { withCredentials: true });
            setProject(res.data.project);
            dispatch(setProjectDetail({ projectId, project: res.data.project }));
            dispatch(updateProjectInTeam({ teamId, project: res.data.project }));
            setAlertData({ type: 'success', message: 'Project link updated successfully!' });
            if (callback) callback(true);
        } catch (err) {
            setAlertData({ type: 'error', message: err.response?.data?.error || "Failed to update project link" });
            if (callback) callback(false);
        } finally {
            setAddingLink(false);
        }
    };

    const handleConnectGitHub = async (e) => {
        if (e) e.preventDefault();
        setConnecting(true);

        try {
            const endpoint = teamId && teamId !== 'null' ? `${BASE_URL}/teams/${teamId}/projects/github/install?projectId=${projectId}` : `${BASE_URL}/github/install?projectId=${projectId}`;
            const res = await axios.get(endpoint, { withCredentials: true });

            if (res.data.url) {
                setAlertData({ type: 'github', message: 'Redirecting to GitHub installation...' });
                window.location.href = res.data.url;
            } else {
                setAlertData({ type: 'error', message: 'Failed to retrieve GitHub installation link' });
            }
        } catch (err) {
            setAlertData({ type: 'error', message: err.response?.data?.error || 'Failed to connect GitHub' });
        } finally {
            setConnecting(false);
        }
    };

    useEffect(() => {
        if (project && (project.githubInstallationId || hasAccountGithub) && !project.githubRepo) {
            fetchRepositories();
        }
    }, [project?.githubInstallationId, hasAccountGithub, project?.githubRepo]);

    const fetchRepositories = async () => {
        setFetchingRepos(true);
        try {
            const res = await axios.get(`${BASE_URL}/github/repositories?projectId=${projectId}`, { withCredentials: true });
            setRepositories(res.data.repositories || []);
            if (res.data.repositories?.length > 0) {
                setSelectedRepoId(res.data.repositories[0].id.toString());
            }
        } catch (err) {
            setAlertData({ type: 'error', message: err.response?.data?.message || 'Failed to load GitHub repositories' });
        } finally {
            setFetchingRepos(false);
        }
    };

    const handleConnectRepository = async (e) => {
        if (e) e.preventDefault();
        if (!selectedRepoId) return;
        setConnectingRepo(true);
        try {
            const res = await axios.post(
                `${BASE_URL}/projects/${projectId}/github/repository`,
                { repositoryId: selectedRepoId },
                { withCredentials: true }
            );
            setProject(res.data.project);
            setRepository(res.data.repository || null);
            dispatch(setProjectDetail({ projectId, project: res.data.project, repository: res.data.repository }));
            dispatch(updateProjectInTeam({ teamId, project: res.data.project }));
            setAlertData({ type: 'success', message: 'GitHub repository linked successfully!' });
        } catch (err) {
            setAlertData({ type: 'error', message: err.response?.data?.message || 'Failed to link repository' });
        } finally {
            setConnectingRepo(false);
        }
    };

    const handleConnectManualRepository = async (e) => {
        if (e) e.preventDefault();
        if (!manualRepoUrl) return;
        setConnectingRepo(true);
        try {
            const res = await axios.post(
                `${BASE_URL}/projects/${projectId}/github/repository`,
                { repositoryUrl: manualRepoUrl },
                { withCredentials: true }
            );
            setProject(res.data.project);
            setRepository(res.data.repository || null);
            dispatch(setProjectDetail({ projectId, project: res.data.project, repository: res.data.repository }));
            dispatch(updateProjectInTeam({ teamId, project: res.data.project }));
            setAlertData({ type: 'success', message: 'GitHub repository linked successfully!' });
            setManualRepoUrl('');
        } catch (err) {
            setAlertData({ type: 'error', message: err.response?.data?.message || 'Failed to link repository' });
        } finally {
            setConnectingRepo(false);
        }
    };

    const handleDisconnectGitHub = async () => {
        setDisconnecting(true);
        try {
            const endpoint = teamId && teamId !== 'null' ? `${BASE_URL}/teams/${teamId}/projects/${projectId}` : `${BASE_URL}/personal-projects/${projectId}`;
            const res = await axios.patch(endpoint, {
                githubRepo: null
            }, { withCredentials: true });

            setProject(res.data.project);
            setRepository(null);
            dispatch(setProjectDetail({ projectId, project: res.data.project, repository: null }));
            dispatch(updateProjectInTeam({ teamId, project: res.data.project }));
            setAlertData({ type: 'info', message: 'GitHub repository disconnected.' });
        } catch (err) {
            setAlertData({ type: 'error', message: err.response?.data?.error || 'Failed to disconnect GitHub' });
        } finally {
            setDisconnecting(false);
        }
    };

    const handleNotifyLeader = async () => {
        if (!teamId || teamId === 'null') return;
        setNotifying(true);
        try {
            await axios.post(`${BASE_URL}/teams/${teamId}/projects/${projectId}/notify-leader`, {}, { withCredentials: true });
            setAlertData({ type: 'success', message: 'Team leader has been notified in general chat!' });
        } catch (err) {
            setAlertData({ type: 'error', message: err.response?.data?.error || 'Failed to notify leader.' });
        } finally {
            setNotifying(false);
        }
    };

    if (loading) return <div className="text-theme-text-disabled animate-pulse">Loading project details...</div>;
    if (error) return <div className="text-red-400">{error}</div>;

    const getStatusColor = (status) => {
        switch (status) {
            case 'planning': return 'bg-theme-bg-secondary text-theme-text-secondary border-white/[0.08]';
            case 'active': return 'bg-[#0070F3]/10 text-[#3291FF] border-[#0070F3]/20';
            case 'on_hold': return 'bg-[#0070F3]/10 text-[#3291FF] border-[#0070F3]/20';
            case 'completed': return 'bg-white/[0.08] text-theme-text-primary border-white/[0.12]';
            default: return 'bg-theme-bg-secondary text-theme-text-muted border-theme-border-primary/10';
        }
    };

    const getPriorityColor = (priority) => {
        switch (priority) {
            case 'urgent': return 'bg-red-500/10 text-red-400 border-red-500/20';
            case 'high': return 'bg-[#0070F3]/10 text-[#3291FF] border-[#0070F3]/20';
            case 'medium': return 'bg-theme-bg-tertiary text-theme-text-secondary border-white/[0.08]';
            case 'low': return 'bg-theme-bg-secondary text-theme-text-muted border-theme-border-primary/10';
            default: return 'bg-theme-bg-secondary text-theme-text-muted border-theme-border-primary/10';
        }
    };

    if (activeTab === 'architecture') {
        return (
            <div className="flex flex-col h-[calc(100vh-40px)] -mx-2 sm:-mx-6 -my-2 sm:-my-6 bg-theme-bg-primary rounded-xl overflow-hidden shadow-2xl border border-theme-border-primary/10">
                <div className="shrink-0 px-6 py-4 border-b border-theme-border-primary/10 flex items-center justify-between bg-theme-bg-secondary/50">
                    <button 
                        onClick={() => handleTabClick('dashboard')} 
                        className="text-theme-text-muted hover:text-theme-text-primary flex items-center gap-2 text-sm font-bold transition-colors bg-theme-bg-primary px-3 py-1.5 rounded-lg border border-white/[0.05]"
                    >
                        <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24"><path fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="m15 18l-6-6l6-6" /></svg>
                        Back to Project Dashboard
                    </button>
                    <div className="flex items-center gap-3">
                        <span className="text-sm font-black text-theme-text-primary">{project?.title}</span>
                        <span className="text-xs font-bold text-theme-text-muted bg-theme-bg-primary border border-white/[0.05] px-2 py-1 rounded-md">Architecture Explorer</span>
                    </div>
                </div>
                <div className="flex-1 overflow-hidden relative p-4 bg-theme-bg-primary">
                    <ProjectArchitecture teamId={teamId} projectId={projectId} repository={repository} />
                </div>
                <TeamPresenceBadge teamId={teamId} floating />
            </div>
        );
    }

    if (activeTab === 'documentation') {
        return (
            <div className="flex flex-col h-[calc(100vh-40px)] -mx-2 sm:-mx-6 -my-2 sm:-my-6 bg-theme-bg-primary rounded-xl overflow-hidden shadow-2xl border border-theme-border-primary/10">
                <div className="shrink-0 px-6 py-4 border-b border-theme-border-primary/10 flex items-center justify-between bg-theme-bg-secondary/50">
                    <button 
                        onClick={() => handleTabClick('dashboard')} 
                        className="text-theme-text-muted hover:text-theme-text-primary flex items-center gap-2 text-sm font-bold transition-colors bg-theme-bg-primary px-3 py-1.5 rounded-lg border border-white/[0.05]"
                    >
                        <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24"><path fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="m15 18l-6-6l6-6" /></svg>
                        Back to Project Dashboard
                    </button>
                    <div className="flex items-center gap-3">
                        <span className="text-sm font-black text-theme-text-primary">{project?.title}</span>
                        <span className="text-xs font-bold text-theme-text-muted bg-theme-bg-primary border border-white/[0.05] px-2 py-1 rounded-md">Documentation</span>
                    </div>
                </div>
                <div className="flex-1 overflow-hidden relative bg-theme-bg-primary">
                    <ProjectDocumentationPage 
                        teamId={teamId}
                        projectId={projectId}
                        myRole={myRole}
                    />
                </div>
                <TeamPresenceBadge teamId={teamId} floating />
            </div>
        );
    }

    return (
        <div className="space-y-6 flex-1 flex flex-col">
            <button onClick={onBack} className="text-theme-text-muted hover:text-theme-text-primary flex items-center gap-2 text-sm font-semibold transition-colors">
                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24"><path fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="m15 18l-6-6l6-6" /></svg>
                {backLabel}
            </button>

            <div className="bg-theme-bg-primary border border-theme-border-primary/10 rounded-2xl p-4 md:p-6 relative shadow-lg">
                <div className="absolute top-6 right-6 z-20 flex gap-2 items-center">
                    {teamId && teamId !== 'null' && (
                        <>
                            <button 
                                onClick={() => navigate(getVanityTeamUrl({ _id: teamId, name: project?.teamName || 'team' }))} 
                                className="p-2 text-theme-text-muted hover:text-theme-text-primary bg-theme-bg-secondary hover:bg-theme-bg-tertiary rounded-xl transition-colors border border-theme-border-primary/10 flex items-center justify-center"
                                title="Go to Team"
                            >
                                <Users size={20} />
                            </button>
                            <button 
                                onClick={() => navigate('/app/discussions', { state: { openTeamId: teamId, openProjectId: project?._id } })} 
                                className="p-2 text-theme-text-muted hover:text-theme-text-primary bg-theme-bg-secondary hover:bg-theme-bg-tertiary rounded-xl transition-colors border border-theme-border-primary/10 flex items-center justify-center"
                                title="Project Discussion"
                            >
                                <MessageCircle size={20} />
                            </button>
                        </>
                    )}
                    <div ref={menuRef} className="relative">
                        <button
                            onClick={() => setIsMenuOpen(!isMenuOpen)}
                            title="Project Options"
                            className="p-2 text-theme-text-muted hover:text-theme-text-primary bg-theme-bg-secondary hover:bg-theme-bg-tertiary rounded-xl transition-colors border border-theme-border-primary/10 flex items-center justify-center"
                        >
                            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 5v.01M12 12v.01M12 19v.01M12 6a1 1 0 110-2 1 1 0 010 2zm0 7a1 1 0 110-2 1 1 0 010 2zm0 7a1 1 0 110-2 1 1 0 010 2z" />
                            </svg>
                        </button>

                    {isMenuOpen && (
                        <div className="absolute right-0 mt-2 w-52 bg-theme-bg-primary border border-white/[0.08] rounded-xl shadow-2xl py-2 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
                            <button
                                onClick={() => { setIsMenuOpen(false); setIsLinkModalOpen(true); }}
                                className="w-full text-left px-4 py-2.5 text-xs font-bold text-theme-text-primary hover:bg-theme-bg-tertiary flex items-center justify-between transition-colors"
                            >
                                <span className="flex items-center gap-2.5">
                                    <svg className="w-4 h-4 text-theme-text-primary shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1" /></svg>
                                    Project Links
                                </span>
                                <span className="text-[10px] bg-theme-bg-secondary border border-theme-border-primary/10 px-2 py-0.5 rounded-full font-semibold text-theme-text-secondary">
                                    {project.links?.length || 0}
                                </span>
                            </button>
                        </div>
                    )}
                    </div>
                </div>

                <div>
                    <div className="flex items-center gap-3 mb-2">
                        <h2 className="text-2xl font-black text-theme-text-primary tracking-tight">{project.title}</h2>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 mb-4">
                        <span className="text-[10px] uppercase tracking-wider font-extrabold px-2.5 py-1 rounded-lg border bg-theme-bg-tertiary text-theme-text-secondary border-white/[0.08]">
                            {project.teamName || (teamId && teamId !== 'null' ? 'Team Project' : 'Personal')}
                        </span>
                        <span className={`text-[10px] uppercase tracking-wider font-extrabold px-2.5 py-1 rounded-lg border ${getStatusColor(project.status)}`}>
                            {project.status.replace('_', ' ')}
                        </span>
                        <span className={`text-[10px] uppercase tracking-wider font-extrabold px-2.5 py-1 rounded-lg border ${getPriorityColor(project.priority)}`}>
                            {project.priority}
                        </span>
                        <span className="text-[10px] uppercase tracking-wider font-extrabold px-2.5 py-1 rounded-lg border bg-theme-bg-overlay/50 text-theme-text-secondary border-theme-border-primary/10/50 flex items-center gap-1.5">
                            {project.visibility === 'public' ? (
                                <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" /></svg>
                            ) : (
                                <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" /></svg>
                            )}
                            {project.visibility || 'private'}
                        </span>
                    </div>
                    <div className="max-w-3xl rounded-2xl bg-[#0b0c0f] px-5 py-4 mt-1">
                        <ExpandableMistBlock collapsedHeight={160} mistColor="#0b0c0f">
                            <WritingBenchContent
                                value={project.description}
                                fallbackMode="markdown"
                                emptyText="No description provided."
                            />
                        </ExpandableMistBlock>
                    </div>
                </div>
            </div>

            {/* Tab Navigation */}
            <GlowTabBar
                tabs={[
                    { id: 'dashboard', label: 'Dashboard' },
                    { id: 'issues', label: 'Issues' },
                    { id: 'notifications', label: 'Notifications' },
                    { id: 'environments', label: 'Environments' },
                    { id: 'architecture', label: 'Architecture' },
                    { id: 'documentation', label: 'Documentation' },
                    { id: 'settings', label: 'Settings' },
                ]}
                activeTab={activeTab}
                onChange={handleTabClick}
                layoutId="projectDetailActiveTab"
                className="mt-8 mb-6"
            />

            {/* Tab Contents */}
            {activeTab === 'dashboard' ? (
                <div className="bg-theme-bg-primary border border-theme-border-primary/10 rounded-3xl p-4 md:p-8 min-h-[500px] flex-1 flex flex-col">
                    <ProjectDashboard 
                        teamId={teamId}
                        projectId={projectId}
                        repository={repository}
                        setActiveTab={setActiveTab}
                        projectTitle={project?.title}
                        teamName={project?.teamName || (teamId && teamId !== 'null' ? 'Team Project' : 'Personal')}
                    />
                </div>
            ) : activeTab === 'issues' ? (
                <div className="bg-theme-bg-primary border border-theme-border-primary/10 rounded-3xl p-4 md:p-8 min-h-[500px] flex-1 flex flex-col">
                    <IssueListView
                        teamId={teamId}
                        projectId={projectId}
                        myRole={myRole}
                        initialIssueId={initialIssueId}
                        projectTitle={project?.title}
                        teamName={project?.teamName || 'Independent'}
                    />
                </div>
            ) : activeTab === 'notifications' ? (
                <div className="bg-theme-bg-primary border border-theme-border-primary/10 rounded-3xl overflow-hidden min-h-[500px] flex-1 flex flex-col">
                    <ProjectNotificationsPage 
                        teamId={teamId}
                        projectId={projectId}
                        myRole={myRole}
                    />
                </div>
            ) : activeTab === 'environments' ? (
                <div className="bg-theme-bg-primary border border-theme-border-primary/10 rounded-3xl overflow-hidden min-h-[500px] flex-1 flex flex-col">
                    <ProjectEnvironmentsPage 
                        teamId={teamId}
                        projectId={projectId}
                        myRole={myRole}
                    />
                </div>
            ) : (
                <div className={`grid grid-cols-1 xl:grid-cols-3 gap-6 transition-[padding] duration-300 ${hasSettingsChanges ? 'pb-24' : ''}`}>
                    <div className="xl:col-span-2 space-y-6">
                    {/* General Settings (Name, Description, Status & Priority) */}
                    <div className="bg-transparent rounded-2xl py-2 space-y-6">
                        <h3 className="text-lg font-bold text-theme-text-primary">General Settings</h3>

                        <form onSubmit={handleSave} className="space-y-5">
                            <div>
                                <label className="block text-xs font-medium text-theme-text-muted uppercase tracking-wider mb-1.5">Project Name</label>
                                <input
                                    type="text"
                                    value={editData.title}
                                    maxLength={100}
                                    onChange={(e) => setEditData({ ...editData, title: e.target.value })}
                                    className="w-full bg-[#0b0c0f] hover:bg-[#191b20] rounded-xl px-4 py-3 text-theme-text-primary focus:outline-none focus:ring-1 focus:ring-white/25 transition-all"
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-medium text-theme-text-muted uppercase tracking-wider mb-1.5">Description</label>
                                <WritingBenchField
                                    label="Project Description"
                                    value={editData.description}
                                    onChange={(text) => setEditData({ ...editData, description: text })}
                                    maxLength={1000}
                                    size="xs"
                                    placeholder="Describe what this project is building..."
                                />
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-xs font-medium text-theme-text-muted uppercase tracking-wider mb-1.5">Status</label>
                                    <CustomSelect
                                        value={editData.status}
                                        onChange={(e) => setEditData({ ...editData, status: e.target.value })}
                                        className="w-full bg-[#0b0c0f] hover:bg-[#191b20] rounded-xl px-4 py-3 text-sm font-semibold text-theme-text-primary transition-colors"
                                    >
                                        <option value="planning">Planning</option>
                                        <option value="active">Active</option>
                                        <option value="on_hold">On Hold</option>
                                        <option value="completed">Completed</option>
                                    </CustomSelect>
                                </div>
                                <div>
                                    <label className="block text-xs font-medium text-theme-text-muted uppercase tracking-wider mb-1.5">Priority</label>
                                    <CustomSelect
                                        value={editData.priority}
                                        onChange={(e) => setEditData({ ...editData, priority: e.target.value })}
                                        className="w-full bg-[#0b0c0f] hover:bg-[#191b20] rounded-xl px-4 py-3 text-sm font-semibold text-theme-text-primary transition-colors"
                                    >
                                        <option value="low">Low</option>
                                        <option value="medium">Medium</option>
                                        <option value="high">High</option>
                                        <option value="urgent">Urgent</option>
                                    </CustomSelect>
                                </div>
                            </div>
                        </form>
                    </div>

                    {/* GitHub Connection Settings */}
                    <div className="bg-theme-bg-primary border border-theme-border-primary/10 rounded-2xl p-4 md:p-6 space-y-4 shadow-lg relative">
                        <div className="absolute top-0 left-0 right-0 h-px bg-white/10" />
                        <div>
                            <h4 className="text-lg font-bold text-theme-text-primary mb-1 tracking-tight">GitHub Connection</h4>
                            <p className="text-xs text-theme-text-muted">Manage linking this project to a repository. A repository connection is required to log tasks and issues.</p>
                        </div>

                        {project.githubRepo ? (
                            <div className="space-y-4">
                                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 bg-[#0070F3]/5 border border-[#0070F3]/20 rounded-xl p-4">
                                    <div className="flex items-start gap-3">
                                        <div className="w-8 h-8 rounded-lg bg-[#0070F3]/10 flex items-center justify-center text-[#3291FF] mt-1">
                                            <svg className="w-4 h-4" viewBox="0 0 24 24" fill="currentColor">
                                                <path d="M12 2C6.477 2 2 6.477 2 12c0 4.42 2.865 8.166 6.839 9.489.5.092.682-.217.682-.482 0-.237-.008-.866-.013-1.7-2.782.603-3.369-1.34-3.369-1.34-.454-1.156-1.11-1.464-1.11-1.464-.908-.62.069-.608.069-.608 1.003.07 1.531 1.03 1.531 1.03.892 1.529 2.341 1.087 2.91.831.092-.646.35-1.086.636-1.336-2.22-.253-4.555-1.11-4.555-4.943 0-1.091.39-1.984 1.029-2.683-.103-.253-.446-1.27.098-2.647 0 0 .84-.269 2.75 1.025A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.294 2.747-1.025 2.747-1.025.546 1.377.203 2.394.1 2.647.64.699 1.028 1.592 1.028 2.683 0 3.842-2.339 4.687-4.566 4.935.359.309.678.919.678 1.852 0 1.336-.012 2.415-.012 2.743 0 .267.18.579.688.481C19.137 20.162 22 16.418 22 12c0-5.523-4.477-10-10-10z" />
                                            </svg>
                                        </div>
                                        <div className="space-y-1">
                                            <span className="text-[10px] uppercase tracking-wider font-extrabold text-theme-text-muted block">Linked GitHub Repository</span>
                                            <div className="flex items-center gap-1.5 text-sm font-semibold text-theme-text-primary">
                                                <span className="text-theme-text-muted">
                                                    {repository?.owner || (project.githubRepo.replace('https://github.com/', '').split('/')[0] || '')}
                                                </span>
                                                <span className="text-zinc-600">/</span>
                                                <a href={project.githubRepo} target="_blank" rel="noopener noreferrer" className="text-[#3291FF] hover:underline">
                                                    {repository?.name || (project.githubRepo.replace('https://github.com/', '').split('/')[1] || '')}
                                                </a>
                                            </div>
                                            {(repository?.description) && (
                                                <p className="text-xs text-theme-text-muted leading-relaxed font-normal mt-1 max-w-xl italic">
                                                    "{repository.description}"
                                                </p>
                                            )}
                                        </div>
                                    </div>
                                    {myRole === 'leader' && (
                                        <button
                                            onClick={handleDisconnectGitHub}
                                            disabled={disconnecting}
                                            className="bg-red-500/10 hover:bg-red-500/20 border border-red-500/20 text-red-400 font-bold px-4 py-2 rounded-xl text-xs transition-colors shrink-0"
                                        >
                                            {disconnecting ? 'Disconnecting...' : 'Disconnect'}
                                        </button>
                                    )}
                                </div>

                                <div className="bg-theme-bg-secondary border border-theme-border-primary/10 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                                    <div className="space-y-1">
                                        <span className="text-xs font-bold text-theme-text-muted block">Repository Synchronization</span>
                                        <div className="flex items-center gap-2">
                                            <span className="text-sm font-semibold text-theme-text-secondary">Status:</span>
                                            <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${repository?.syncStatus === 'COMPLETED' ? 'bg-[#0070F3]/10 text-[#3291FF] border border-[#0070F3]/20' :
                                                repository?.syncStatus === 'SYNCING' ? 'bg-[#0070F3]/10 text-[#3291FF] border border-[#0070F3]/20 animate-pulse' :
                                                    repository?.syncStatus === 'QUEUED' ? 'bg-blue-500/10 text-blue-400 border border-blue-500/20 animate-pulse' :
                                                        repository?.syncStatus === 'FAILED' ? 'bg-red-500/10 text-red-400 border border-red-500/20' :
                                                            'bg-zinc-500/10 text-theme-text-muted border border-zinc-500/20'
                                                }`}>
                                                {repository?.syncStatus || 'NOT_STARTED'}
                                            </span>
                                        </div>
                                        {repository?.lastSyncAt && (
                                            <span className="text-[10px] text-theme-text-disabled block">
                                                Last Synced: {new Date(repository.lastSyncAt).toLocaleString()}
                                            </span>
                                        )}
                                        {repository?.lastSyncError && (
                                            <span className="text-[10px] text-red-400 block">
                                                Error: {repository.lastSyncError}
                                            </span>
                                        )}
                                    </div>
                                    <button
                                        onClick={handleSyncGitHub}
                                        disabled={syncing || repository?.syncStatus === 'SYNCING' || repository?.syncStatus === 'QUEUED'}
                                        className="bg-white hover:opacity-90 disabled:opacity-50 text-black font-bold px-4 py-2 rounded-xl text-xs transition-opacity flex items-center gap-2 self-start sm:self-center"
                                    >
                                        {(repository?.syncStatus === 'SYNCING' || repository?.syncStatus === 'QUEUED') ? (
                                            <>
                                                <div className="animate-spin rounded-full h-3 w-3 border-2 border-black/20 border-t-black" />
                                                Syncing...
                                            </>
                                        ) : (
                                            'Sync Repository'
                                        )}
                                    </button>
                                </div>
                            </div>
                        ) : (project.githubInstallationId || hasAccountGithub) ? (
                            <div className="bg-theme-bg-secondary border border-theme-border-primary/10 rounded-xl p-4 space-y-4">
                                <div>
                                    <span className="text-xs font-bold text-theme-text-muted block">GitHub Authorized</span>
                                    <span className="text-sm font-semibold text-theme-text-secondary">Select a repository to link with this project.</span>
                                </div>
                                {fetchingRepos ? (
                                    <div className="flex items-center gap-2 text-xs text-theme-text-muted">
                                        <div className="animate-spin rounded-full h-4 w-4 border-2 border-theme-border-primary/20 border-t-white" />
                                        Fetching authorized repositories...
                                    </div>
                                ) : repositories.length === 0 ? (
                                    <div className="space-y-3">
                                        <p className="text-xs text-[#3291FF]/90 bg-[#0070F3]/5 border border-[#0070F3]/20 p-3 rounded-lg leading-normal">
                                            No repositories found. Ensure the GitHub App has been granted access to at least one repository.
                                        </p>
                                        {myRole === 'leader' && (
                                            <button
                                                onClick={handleConnectGitHub}
                                                className="bg-theme-text-primary hover:opacity-90 text-theme-bg-primary font-extrabold px-4 py-2 rounded-xl text-xs transition-all"
                                            >
                                                Configure App Access
                                            </button>
                                        )}
                                    </div>
                                ) : (
                                    <form onSubmit={handleConnectRepository} className="space-y-3">
                                        <div className="flex flex-col gap-2">
                                            <label className="text-xs font-bold text-theme-text-muted uppercase tracking-wider">Repository</label>
                                            <CustomSelect
                                                value={selectedRepoId}
                                                onChange={(e) => setSelectedRepoId(e.target.value)}
                                                className="bg-theme-bg-primary border border-theme-border-primary/10 rounded-xl px-3 py-2.5 text-sm text-theme-text-primary focus:outline-none focus:border-white/[0.2] transition-colors"
                                                disabled={connectingRepo}
                                            >
                                                {repositories.map(repo => (
                                                    <option key={repo.id} value={repo.id}>
                                                        {repo.full_name}
                                                    </option>
                                                ))}
                                            </CustomSelect>
                                        </div>
                                        {myRole === 'leader' && (
                                            <div className="flex gap-2">
                                                <button
                                                    type="submit"
                                                    disabled={connectingRepo}
                                                    className="bg-theme-text-primary hover:opacity-90 text-theme-bg-primary font-extrabold px-4 py-2 rounded-xl text-xs transition-all shadow-[0_0_10px_rgba(255,255,255,0.05)]"
                                                >
                                                    {connectingRepo ? 'Linking...' : 'Link Repository'}
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={handleConnectGitHub}
                                                    className="bg-theme-bg-overlay hover:bg-zinc-700 text-theme-text-primary font-bold px-4 py-2 rounded-xl text-xs transition-all"
                                                >
                                                    Configure/Update App
                                                </button>
                                            </div>
                                        )}
                                    </form>
                                )}
                            </div>
                        ) : (
                            <div className="space-y-4">
                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-zinc-500/5 border border-theme-border-primary/10 rounded-xl p-4">
                                    <div>
                                        <span className="text-xs font-bold text-theme-text-muted block">Connection Status</span>
                                        <span className="text-sm font-semibold text-theme-text-secondary">Not linked to GitHub</span>
                                    </div>
                                    {myRole !== 'leader' && (
                                        <button
                                            onClick={handleNotifyLeader}
                                            disabled={notifying}
                                            className="bg-theme-text-primary hover:opacity-90 text-theme-bg-primary font-bold px-4 py-2.5 rounded-xl text-xs transition-all active:scale-95 shadow-[0_0_15px_rgba(255,255,255,0.1)] flex items-center justify-center gap-1.5"
                                        >
                                            {notifying ? 'Notifying Leader...' : 'Notify Leader to Link'}
                                        </button>
                                    )}
                                </div>

                                {myRole === 'leader' && (
                                    <button
                                        onClick={handleConnectGitHub}
                                        disabled={connecting}
                                        className="bg-theme-text-primary hover:opacity-90 text-theme-bg-primary font-extrabold px-5 py-2.5 rounded-xl text-sm transition-all active:scale-95 shadow-[0_0_15px_rgba(255,255,255,0.1)]"
                                    >
                                        {connecting ? 'Connecting...' : 'Connect GitHub'}
                                    </button>
                                )}
                            </div>
                        )}


                    </div>

                    {/* Project Visibility */}
                    <div className="bg-theme-bg-primary border border-theme-border-primary/10 rounded-2xl p-4 md:p-6 space-y-4 shadow-lg relative overflow-hidden">
                        <div className="absolute top-0 left-0 right-0 h-px bg-white/10" />
                        <div>
                            <h4 className="text-lg font-bold text-theme-text-primary mb-1 tracking-tight">Project Visibility</h4>
                            <p className="text-xs text-theme-text-muted">Control who can view this project's progress and public information.</p>
                        </div>
                        
                        <div className="flex flex-col gap-3">
                            <label className={`relative flex items-start p-4 cursor-pointer rounded-xl border transition-all ${project.visibility === 'private' || !project.visibility ? 'bg-zinc-500/5 border-zinc-500/30' : 'bg-theme-bg-secondary border-theme-border-primary/10 hover:border-theme-border-primary/10'}`}>
                                <input 
                                    type="radio" 
                                    name="visibility" 
                                    className="hidden" 
                                    checked={project.visibility === 'private' || !project.visibility}
                                    onChange={() => {
                                        if (project.visibility !== 'private') {
                                            setPendingVisibility('private');
                                            setIsVisibilityModalOpen(true);
                                        }
                                    }}
                                />
                                <div className={`flex items-center justify-center w-5 h-5 rounded-full border-2 mr-3 mt-0.5 ${project.visibility === 'private' || !project.visibility ? 'border-zinc-400 bg-zinc-500' : 'border-zinc-600 bg-transparent'}`}>
                                    {(project.visibility === 'private' || !project.visibility) && <div className="w-2 h-2 rounded-full bg-theme-bg-primary" />}
                                </div>
                                <div>
                                    <span className={`block text-sm font-bold ${project.visibility === 'private' || !project.visibility ? 'text-theme-text-secondary' : 'text-theme-text-muted'}`}>Private</span>
                                    <span className="block text-xs text-theme-text-disabled mt-1">Only project members can access this project. Public sharing is disabled.</span>
                                </div>
                            </label>
                            
                            <label className={`relative flex items-start p-4 cursor-pointer rounded-xl border transition-all ${project.visibility === 'public' ? 'bg-[#0070F3]/10 border-[#0070F3]/30' : 'bg-theme-bg-secondary border-theme-border-primary/10 hover:border-theme-border-primary/10'}`}>
                                <input 
                                    type="radio" 
                                    name="visibility" 
                                    className="hidden" 
                                    checked={project.visibility === 'public'}
                                    onChange={() => {
                                        if (project.visibility !== 'public') {
                                            setPendingVisibility('public');
                                            setIsVisibilityModalOpen(true);
                                        }
                                    }}
                                />
                                <div className={`flex items-center justify-center w-5 h-5 rounded-full border-2 mr-3 mt-0.5 ${project.visibility === 'public' ? 'border-[#0070F3] bg-[#0070F3]' : 'border-zinc-600 bg-transparent'}`}>
                                    {project.visibility === 'public' && <div className="w-2 h-2 rounded-full bg-theme-bg-primary" />}
                                </div>
                                <div className="flex-1">
                                    <span className={`block text-sm font-bold ${project.visibility === 'public' ? 'text-[#3291FF]' : 'text-theme-text-secondary'}`}>Public</span>
                                    <span className="block text-xs text-theme-text-disabled mt-1">Other CodeSarthi developers can view the project's public dashboard.</span>
                                    
                                    {project.visibility === 'public' && project.publicSlug && (
                                        <div className="mt-4 p-3 bg-theme-bg-primary border border-[#0070F3]/20 rounded-lg">
                                            <span className="text-[10px] font-bold text-[#3291FF] uppercase tracking-wider block mb-2">Public Project Link</span>
                                            <div className="flex flex-col sm:flex-row gap-2">
                                                <input 
                                                    type="text" 
                                                    readOnly 
                                                    value={`${window.location.origin}/p/${project.publicSlug}`}
                                                    className="flex-1 bg-theme-bg-elevated border border-theme-border-primary/10 rounded-lg px-3 py-2 text-xs text-theme-text-secondary focus:outline-none focus:border-[#0070F3]/50"
                                                />
                                                <div className="flex gap-2">
                                                    <button 
                                                        type="button"
                                                        onClick={() => {
                                                            navigator.clipboard.writeText(`${window.location.origin}/p/${project.publicSlug}`);
                                                            setAlertData({ type: 'success', message: 'Link copied to clipboard!' });
                                                        }}
                                                        className="px-3 py-2 bg-theme-border-primary/5 hover:bg-white/10 border border-theme-border-primary/10 rounded-lg text-xs font-semibold text-theme-text-primary transition-colors"
                                                    >
                                                        Copy
                                                    </button>
                                                    <a 
                                                        href={`/p/${project.publicSlug}`} 
                                                        target="_blank"
                                                        rel="noopener noreferrer"
                                                        className="px-3 py-2 bg-[#0070F3]/20 hover:bg-[#0070F3]/30 border border-[#0070F3]/30 rounded-lg text-xs font-semibold text-[#3291FF] transition-colors whitespace-nowrap"
                                                    >
                                                        Open
                                                    </a>
                                                    {myRole === 'leader' && (
                                                        <button 
                                                            type="button"
                                                            onClick={handleRegenerateSlug}
                                                            disabled={regeneratingSlug}
                                                            className="px-3 py-2 bg-theme-bg-overlay hover:bg-zinc-700 border border-zinc-600 rounded-lg text-xs font-semibold text-theme-text-secondary transition-colors whitespace-nowrap"
                                                        >
                                                            {regeneratingSlug ? '...' : 'Regenerate'}
                                                        </button>
                                                    )}
                                                </div>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            </label>
                        </div>
                    </div>
                    
                    <ProjectEnvironmentSettings teamId={teamId} projectId={projectId} myRole={myRole} />

                    {/* Danger Zone (Leader Only) */}
                    {myRole === 'leader' && (
                        <div className="bg-theme-bg-primary border border-red-500/10 rounded-2xl p-4 md:p-6 space-y-4 shadow-lg relative">
                            <div className="absolute top-0 left-0 right-0 h-px bg-red-500/20" />
                            <div>
                                <h4 className="text-lg font-bold text-red-400 mb-1 tracking-tight">Danger Zone</h4>
                                <p className="text-xs text-theme-text-muted">Irreversible administrative actions for this project.</p>
                            </div>
                            <div className="flex flex-col sm:flex-row gap-4">
                                <button
                                    onClick={() => setIsArchiveModalOpen(true)}
                                    className="flex-1 border border-[#0070F3]/20 bg-[#0070F3]/5 hover:bg-[#0070F3]/10 text-[#3291FF] font-bold py-3 px-4 rounded-xl text-xs transition-colors flex items-center justify-center gap-2"
                                >
                                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 8h14M5 8a2 2 0 110-4h14a2 2 0 110 4M5 8v10a2 2 0 002 2h10a2 2 0 002-2V8m-9 4h4" /></svg>
                                    Archive Project
                                </button>
                                <button
                                    onClick={() => setIsDeleteModalOpen(true)}
                                    className="flex-1 border border-red-500/20 bg-red-500/5 hover:bg-red-500/10 text-red-400 font-bold py-3 px-4 rounded-xl text-xs transition-colors flex items-center justify-center gap-2"
                                >
                                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
                                    Delete Project
                                </button>
                            </div>
                        </div>
                    )}
                    </div>

                    <div className="xl:col-span-1 space-y-6">
                    {/* Project Identity (Banner) */}
                    <div className="bg-theme-bg-primary border border-theme-border-primary/10 rounded-2xl p-4 md:p-6 space-y-4 shadow-lg relative overflow-hidden">
                        <div className="absolute top-0 left-0 right-0 h-px bg-white/10" />
                        <div className="flex items-center justify-between relative group/info">
                            <div>
                                <h4 className="text-lg font-bold text-theme-text-primary mb-1 tracking-tight flex items-center gap-2">
                                    Project Banner
                                </h4>
                                <p className="text-xs text-theme-text-muted">Customize how this project appears across the platform.</p>
                            </div>
                            <div className="relative cursor-pointer text-theme-text-muted hover:text-theme-text-primary transition-colors">
                                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                                
                                {/* Tooltip */}
                                <div className="absolute right-0 top-full mt-2 w-64 p-3 bg-theme-bg-primary border border-theme-border-primary/10 rounded-lg shadow-xl opacity-0 invisible group-hover/info:opacity-100 group-hover/info:visible transition-all duration-200 z-50">
                                    <h5 className="text-sm font-semibold text-theme-text-primary mb-1">Banner Requirements</h5>
                                    <ul className="text-xs text-theme-text-muted space-y-1">
                                        <li className="flex items-start gap-1">
                                            <span className="text-red-400 mt-0.5">•</span>
                                            <span>Images must be at least <strong>640×320px</strong>.</span>
                                        </li>
                                        <li className="flex items-start gap-1">
                                            <span className="text-[#3291FF] mt-0.5">•</span>
                                            <span>Recommended size: <strong>1280×640px</strong> (2:1 ratio) for best display.</span>
                                        </li>
                                        <li className="flex items-start gap-1">
                                            <span className="text-red-400 mt-0.5">•</span>
                                            <span>Other dimensions are <strong>strictly prohibited</strong> and will be rejected.</span>
                                        </li>
                                    </ul>
                                </div>
                            </div>
                        </div>
                        
                        <div className="relative w-full aspect-[2/1] rounded-xl overflow-hidden border border-theme-border-primary/10 bg-theme-bg-primary group flex items-center justify-center">
                            {uploadingBanner || fetchingBanner || removingBanner ? (
                                <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-theme-bg-primary/60 backdrop-blur-sm text-theme-text-primary">
                                    <div className="animate-spin rounded-full h-8 w-8 border-2 border-theme-border-primary/20 border-t-white mb-2" />
                                    <span className="text-xs font-bold">{uploadingBanner ? 'Uploading...' : fetchingBanner ? 'Fetching from GitHub...' : 'Removing...'}</span>
                                </div>
                            ) : null}
                            
                            {project?.banner?.url ? (
                                <>
                                    <img src={project.banner.url} alt="Project Banner" className="w-full h-full object-cover transition-transform group-hover:scale-105" />
                                    <div className="absolute top-2 left-2 px-2 py-1 bg-theme-bg-primary/70 backdrop-blur-sm rounded text-[10px] font-bold text-theme-text-primary border border-theme-border-primary/10 uppercase tracking-wider">
                                        {project.banner.source}
                                    </div>
                                    {myRole === 'leader' && (
                                        <button 
                                            onClick={() => setIsRemoveBannerModalOpen(true)}
                                            className="absolute top-2 right-2 p-2 bg-red-500/20 hover:bg-red-500/40 text-red-400 rounded-lg backdrop-blur-sm transition-colors border border-red-500/30 opacity-0 group-hover:opacity-100"
                                            title="Remove Banner"
                                        >
                                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
                                        </button>
                                    )}
                                </>
                            ) : (
                                <div className="flex flex-col items-center text-zinc-600 gap-2">
                                    <svg className="w-10 h-10 opacity-50" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg>
                                    <span className="text-xs font-semibold">No Banner Set</span>
                                </div>
                            )}
                        </div>

                        {myRole === 'leader' && (
                            <div className="flex flex-col sm:flex-row gap-3">
                                <input 
                                    type="file" 
                                    ref={fileInputRef} 
                                    onChange={handleUploadBanner} 
                                    accept="image/jpeg,image/png,image/webp,image/jpg"
                                    className="hidden" 
                                />
                                <button 
                                    onClick={() => fileInputRef.current?.click()}
                                    disabled={uploadingBanner || fetchingBanner || removingBanner}
                                    className="bg-theme-text-primary hover:opacity-90 text-theme-bg-primary font-extrabold px-4 py-2.5 rounded-xl text-xs transition-all active:scale-95 flex items-center justify-center gap-2 flex-1"
                                >
                                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" /></svg>
                                    Upload Custom Banner
                                </button>
                                {project.githubRepo && (
                                    <button 
                                        onClick={handleFetchGithubBanner}
                                        disabled={uploadingBanner || fetchingBanner || removingBanner}
                                        className="bg-theme-bg-primary hover:bg-theme-bg-overlay text-theme-text-primary font-bold px-4 py-2.5 rounded-xl text-xs transition-all active:scale-95 border border-theme-border-primary/10 flex items-center justify-center gap-2 flex-1"
                                    >
                                        <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24"><path d="M12 2C6.477 2 2 6.477 2 12c0 4.42 2.865 8.166 6.839 9.489.5.092.682-.217.682-.482 0-.237-.008-.866-.013-1.7-2.782.603-3.369-1.34-3.369-1.34-.454-1.156-1.11-1.464-1.11-1.464-.908-.62.069-.608.069-.608 1.003.07 1.531 1.03 1.531 1.03.892 1.529 2.341 1.087 2.91.831.092-.646.35-1.086.636-1.336-2.22-.253-4.555-1.11-4.555-4.943 0-1.091.39-1.984 1.029-2.683-.103-.253-.446-1.27.098-2.647 0 0 .84-.269 2.75 1.025A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.294 2.747-1.025 2.747-1.025.546 1.377.203 2.394.1 2.647.64.699 1.028 1.592 1.028 2.683 0 3.842-2.339 4.687-4.566 4.935.359.309.678.919.678 1.852 0 1.336-.012 2.415-.012 2.743 0 .267.18.579.688.481C19.137 20.162 22 16.418 22 12c0-5.523-4.477-10-10-10z" /></svg>
                                        Use GitHub Banner
                                    </button>
                                )}
                            </div>
                        )}
                    </div>
                    </div>
                </div>
            )}

            <DeleteConfirmModal
                isOpen={isRemoveBannerModalOpen}
                onClose={() => setIsRemoveBannerModalOpen(false)}
                onConfirm={handleRemoveBanner}
                title="Remove Banner"
                itemType="Project Banner"
                itemName={project?.title}
                requiredText="REMOVE"
                description="Are you sure you want to remove this project banner? If it was uploaded, it will be deleted from our servers."
                warning="This will clear the current banner and fallback to a default styling."
                buttonText="Remove Banner"
                theme="amber"
                loading={removingBanner}
            />

            <DeleteConfirmModal
                isOpen={isDeleteModalOpen}
                onClose={() => setIsDeleteModalOpen(false)}
                onConfirm={handleDelete}
                itemType="Project"
                itemName={project?.title}
                loading={deleting}
            />
            <DeleteConfirmModal
                isOpen={isArchiveModalOpen}
                onClose={() => setIsArchiveModalOpen(false)}
                onConfirm={handleArchive}
                title="Archive Project"
                itemType="Project"
                itemName={project?.title}
                requiredText="ARCHIVE"
                description="You are about to archive this project. It will be soft-deleted and removed from active project listings."
                warning="Archived projects are removed from immediate team views."
                buttonText="Archive Project"
                theme="amber"
                loading={archiving}
            />
            <DeleteConfirmModal
                isOpen={isVisibilityModalOpen}
                onClose={() => setIsVisibilityModalOpen(false)}
                onConfirm={handleChangeVisibility}
                title={pendingVisibility === 'public' ? 'Make project public?' : 'Make project private?'}
                itemType="Project Visibility"
                itemName={project?.title}
                requiredText={pendingVisibility === 'public' ? 'PUBLIC' : 'PRIVATE'}
                description={
                    pendingVisibility === 'public' 
                    ? "Other CodeSarthi developers will be able to view: Project overview, Progress dashboard, Public charts, Milestones, and Public contributor information. Private team data, notifications, and project controls will remain hidden."
                    : "The public project page will immediately become unavailable. Anyone using the public sharing link will lose access. Team members will continue to have access."
                }
                warning={pendingVisibility === 'public' ? "Public sharing links will be generated." : "Existing public sharing links will stop working."}
                buttonText={pendingVisibility === 'public' ? 'Make Public' : 'Make Private'}
                theme={pendingVisibility === 'public' ? 'emerald' : 'indigo'}
                loading={changingVisibility}
            />
            
            <AlertModal
                isOpen={!!alertData}
                onClose={() => setAlertData(null)}
                {...alertData}
            />
            <ProjectLinksModal
                isOpen={isLinkModalOpen}
                onClose={() => setIsLinkModalOpen(false)}
                project={project}
                myRole={myRole}
                onAddLink={handleAddLink}
                onRemoveLink={handleRemoveLink}
                onEditLink={handleEditLink}
                loading={addingLink}
            />

            {typeof document !== 'undefined' && createPortal(
                <AnimatePresence>
                    {hasSettingsChanges && (
                        <motion.div
                            role="region"
                            aria-label="Unsaved project settings changes"
                            initial={{ opacity: 0, y: 36, scale: 0.94 }}
                            animate={{ opacity: 1, y: 0, scale: 1 }}
                            exit={{ opacity: 0, y: 24, scale: 0.95 }}
                            transition={{ type: 'spring', stiffness: 420, damping: 32, mass: 0.8 }}
                            className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[9000] w-[min(560px,calc(100vw-2rem))]"
                        >
                            <div className="bg-[#0e1015]/95 backdrop-blur-2xl rounded-2xl shadow-[0_24px_60px_rgba(0,0,0,0.85)] px-4 sm:px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
                                <div className="flex items-center gap-3 min-w-0">
                                    <span className="w-2 h-2 rounded-full bg-white shrink-0 animate-pulse" aria-hidden="true" />
                                    <div className="min-w-0">
                                        <p className="text-sm font-bold text-white leading-tight">Unsaved changes</p>
                                        <p className="text-[11px] text-zinc-400 truncate mt-0.5">
                                            Modified: {changedLabels.join(', ')}
                                        </p>
                                    </div>
                                </div>

                                <div className="flex items-center gap-2 shrink-0 ml-auto">
                                    <button
                                        type="button"
                                        onClick={handleCancelSettings}
                                        disabled={saving}
                                        className="px-4 py-2 rounded-xl bg-white/[0.07] hover:bg-white/[0.14] text-zinc-200 hover:text-white text-xs font-bold transition-colors disabled:opacity-40 cursor-pointer"
                                    >
                                        Cancel
                                    </button>
                                    <button
                                        type="button"
                                        onClick={handleSave}
                                        disabled={saving || !editData.title.trim()}
                                        className="px-5 py-2 rounded-xl bg-white hover:bg-zinc-200 text-black text-xs font-bold transition-colors shadow-md disabled:opacity-50 cursor-pointer flex items-center gap-2"
                                    >
                                        {saving && (
                                            <span className="w-3.5 h-3.5 border-2 border-black border-t-transparent rounded-full animate-spin" />
                                        )}
                                        <span>{saving ? 'Saving...' : 'Save Changes'}</span>
                                    </button>
                                </div>
                            </div>
                        </motion.div>
                    )}
                </AnimatePresence>,
                document.body
            )}
            <TeamPresenceBadge teamId={teamId} floating />
        </div>
    );
};

export default ProjectDetailPanel;
