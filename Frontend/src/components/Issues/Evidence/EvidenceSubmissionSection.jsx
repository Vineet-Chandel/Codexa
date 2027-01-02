import React, { useState, useEffect } from 'react';
import axios from 'axios';
import BASE_URL from '../../../Pages/auth/baseURL';
import CommitExplorerModal from './CommitExplorerModal';
import CommitDiffDrawer from './CommitDiffDrawer';
import VerificationReportView from './VerificationReportView';
import { 
    ShieldCheck, 
    GitCommit, 
    ExternalLink, 
    Sparkles, 
    FolderGit2, 
    FileCheck2, 
    CheckCircle2, 
    AlertTriangle, 
    Clock, 
    RefreshCw,
    X,
    FileText,
    Layers
} from 'lucide-react';

const EvidenceSubmissionSection = ({ 
    teamId, 
    issueId, 
    contractVersion, 
    projectId, 
    hasActiveContract, 
    isAssigned,
    onCreateContract 
}) => {
    const [submissions, setSubmissions] = useState([]);
    const [loading, setLoading] = useState(true);
    const [isExplorerOpen, setIsExplorerOpen] = useState(false);
    const [diffCommitSha, setDiffCommitSha] = useState(null);
    const [selectedSubmissionId, setSelectedSubmissionId] = useState(null);
    const [showMissingContractModal, setShowMissingContractModal] = useState(false);
    const [isLedgerModalOpen, setIsLedgerModalOpen] = useState(false);

    const isReadyToSubmit = Boolean(hasActiveContract && isAssigned);

    useEffect(() => {
        fetchSubmissions();
    }, [issueId]);

    // Auto-poll if any submission is actively processing
    useEffect(() => {
        const hasProcessing = submissions.some(s => 
            s.status === 'QUEUED' || s.status === 'COLLECTING_EVIDENCE' || s.status === 'ANALYZING'
        );

        if (hasProcessing) {
            const timer = setInterval(() => {
                fetchSubmissions();
            }, 5000);
            return () => clearInterval(timer);
        }
    }, [submissions]);

    const fetchSubmissions = async () => {
        try {
            const res = await axios.get(`${BASE_URL}/issues/${issueId}/evidence`, { withCredentials: true });
            setSubmissions(res.data.submissions || []);
        } catch (error) {
            console.error("Failed to fetch evidence submissions", error);
        } finally {
            setLoading(false);
        }
    };

    const handleOpenSubmit = () => {
        if (!hasActiveContract) {
            setShowMissingContractModal(true);
            return;
        }
        if (!isAssigned) {
            return;
        }
        setIsExplorerOpen(true);
    };

    const getStatusDisplay = (status) => {
        switch (status) {
            case 'QUEUED':
                return (
                    <span className="text-blue-400 bg-blue-400/10 border border-blue-400/20 px-2.5 py-1 rounded-md text-[11px] font-bold uppercase tracking-wider flex items-center gap-1.5 animate-pulse">
                        <RefreshCw className="w-3 h-3 animate-spin" />
                        <span>Queued</span>
                    </span>
                );
            case 'COLLECTING_EVIDENCE':
                return (
                    <span className="text-zinc-300 bg-white/10 border border-white/20 px-2.5 py-1 rounded-md text-[11px] font-bold uppercase tracking-wider flex items-center gap-1.5 animate-pulse">
                        <RefreshCw className="w-3 h-3 animate-spin" />
                        <span>Collecting Evidence</span>
                    </span>
                );
            case 'ANALYZING':
                return (
                    <span className="text-zinc-300 bg-white/10 border border-white/20 px-2.5 py-1 rounded-md text-[11px] font-bold uppercase tracking-wider flex items-center gap-1.5 animate-pulse">
                        <Sparkles className="w-3 h-3 animate-spin" />
                        <span>Analyzing Checkpoints...</span>
                    </span>
                );
            case 'VERIFIED':
                return (
                    <span className="text-[#3291FF] bg-[#0070F3]/10 border border-[#0070F3]/20 px-2.5 py-1 rounded-md text-[11px] font-bold uppercase tracking-wider flex items-center gap-1.5">
                        <CheckCircle2 className="w-3 h-3" />
                        <span>Verified</span>
                    </span>
                );
            case 'PARTIALLY_VERIFIED':
                return (
                    <span className="text-[#3291FF] bg-[#0070F3]/10 border border-[#0070F3]/20 px-2.5 py-1 rounded-md text-[11px] font-bold uppercase tracking-wider flex items-center gap-1.5">
                        <AlertTriangle className="w-3 h-3" />
                        <span>Partially Verified</span>
                    </span>
                );
            case 'NEEDS_HUMAN_REVIEW':
            case 'NEEDS_REVIEW':
                return (
                    <span className="text-zinc-300 bg-white/10 border border-white/20 px-2.5 py-1 rounded-md text-[11px] font-bold uppercase tracking-wider flex items-center gap-1.5">
                        <span>Needs Review</span>
                    </span>
                );
            case 'NOT_VERIFIED':
            case 'FAILED':
                return (
                    <span className="text-rose-400 bg-rose-400/10 border border-rose-400/20 px-2.5 py-1 rounded-md text-[11px] font-bold uppercase tracking-wider">
                        Not Verified
                    </span>
                );
            default:
                return (
                    <span className="text-theme-text-muted bg-theme-border-primary/5 border border-theme-border-primary/10 px-2.5 py-1 rounded-md text-[11px] font-bold uppercase tracking-wider">
                        {status || 'Unknown'}
                    </span>
                );
        }
    };

    return (
        <div className="mt-12">
            <h3 className="text-xs font-semibold text-theme-text-muted uppercase tracking-wider mb-4 flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-theme-text-muted" />
                <span>Engineering Evidence</span>
            </h3>
            
            <div className="bg-[#000000] border border-white/[0.05] rounded-xl p-6">
                {submissions.length === 0 ? (
                    <div className="text-center py-6">
                        <div className="w-12 h-12 rounded-full bg-theme-border-primary/5 border border-theme-border-primary/10 flex items-center justify-center mx-auto mb-3 text-theme-text-muted">
                            <FolderGit2 className="w-6 h-6" />
                        </div>
                        <h4 className="text-theme-text-primary font-bold mb-1">Claim your implementation</h4>
                        <p className="text-sm text-theme-text-muted max-w-md mx-auto mb-5">
                            Select the Git changes that represent your solution. 
                            CodeSarthi will verify them against the active contract.
                        </p>
                        <button 
                            onClick={handleOpenSubmit}
                            className={`font-bold px-5 py-2.5 rounded-xl text-sm transition-all shadow-[0_0_15px_rgba(255,255,255,0.15)] ${
                                isReadyToSubmit
                                    ? "bg-white hover:bg-zinc-200 text-black active:scale-95 cursor-pointer"
                                    : !hasActiveContract 
                                        ? "bg-white/10 hover:bg-white/20 text-theme-text-primary cursor-pointer"
                                        : "bg-white/10 text-theme-text-disabled cursor-not-allowed shadow-none"
                            }`}
                        >
                            {!hasActiveContract 
                                ? "Verification Contract Required" 
                                : !isAssigned 
                                    ? "Awaiting Issue Assignment" 
                                    : "Submit for Verification"}
                        </button>
                    </div>
                ) : (
                    <div>
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6 border-b border-white/[0.06] pb-4">
                            <div>
                                <h4 className="text-sm font-bold text-theme-text-primary">Truth Ledger & Verification History</h4>
                                <p className="text-xs text-theme-text-muted mt-0.5">
                                    Immutable historical claims evaluated against contract specifications
                                </p>
                            </div>
                            <button 
                                onClick={handleOpenSubmit}
                                className="bg-white/10 hover:bg-white text-theme-text-primary hover:text-black font-bold px-4 py-2 rounded-xl text-xs transition-all border border-white/20 active:scale-95 cursor-pointer shrink-0 w-full sm:w-auto"
                            >
                                Submit Additional Evidence
                            </button>
                        </div>

                        <div className="space-y-4">
                            {submissions.slice(0, 3).map((sub, sIdx) => {
                                const isLatest = sIdx === 0;
                                const summary = sub.verdictSummary || {};
                                return (
                                    <div 
                                        key={sub._id} 
                                        className="bg-[#0a0a0a] border border-white/[0.06] hover:border-white/[0.12] rounded-xl p-6 transition-all space-y-3"
                                    >
                                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                            <div className="flex items-center gap-3 flex-wrap">
                                                {getStatusDisplay(sub.status)}
                                                <span className="text-xs text-theme-text-muted font-mono font-bold bg-theme-border-primary/5 px-2 py-0.5 rounded">
                                                    Contract v{sub.contractVersion}
                                                </span>
                                                {summary.totalCheckpoints > 0 && (
                                                    <span className="text-xs font-mono font-bold text-theme-text-primary bg-theme-border-primary/5 border border-theme-border-primary/10 px-2 py-0.5 rounded">
                                                        {summary.verifiedCount} / {summary.totalCheckpoints} Checkpoints Verified
                                                    </span>
                                                )}
                                            </div>

                                            <div className="flex items-center gap-2">
                                                <button
                                                    onClick={() => setSelectedSubmissionId(sub._id)}
                                                    className="px-3 py-1.5 rounded-lg text-xs font-bold bg-white text-black hover:bg-zinc-200 transition-colors inline-flex items-center gap-1.5 shadow-sm"
                                                >
                                                    <FileText className="w-3.5 h-3.5" />
                                                    <span>View Report</span>
                                                </button>
                                            </div>
                                        </div>

                                        {/* Summary Narrative or Note */}
                                        {summary.summary ? (
                                            <p className="text-xs text-theme-text-secondary leading-relaxed bg-white/[0.02] p-2.5 rounded-lg border border-white/[0.04]">
                                                {summary.summary}
                                            </p>
                                        ) : sub.notes ? (
                                            <p className="text-xs text-theme-text-muted italic">
                                                "{sub.notes}"
                                            </p>
                                        ) : null}

                                        {/* Artifact Commits list */}
                                        <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-white/[0.03]">
                                            <div className="flex flex-wrap items-center gap-2">
                                                <span className="text-[11px] text-theme-text-disabled font-semibold">Commits:</span>
                                                {(sub.artifacts || []).map((art, aIdx) => (
                                                    <button
                                                        key={aIdx}
                                                        onClick={() => setDiffCommitSha(art.sha)}
                                                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-mono bg-theme-border-primary/5 hover:bg-white/10 border border-theme-border-primary/10 text-theme-text-secondary hover:text-theme-text-primary transition-colors"
                                                        title="Inspect full commit diff"
                                                    >
                                                        <GitCommit className="w-3.5 h-3.5 text-theme-text-muted" />
                                                        <span>{art.sha.substring(0, 7)}</span>
                                                        <ExternalLink className="w-2.5 h-2.5 text-theme-text-disabled" />
                                                    </button>
                                                ))}
                                            </div>

                                            <div className="text-right text-[11px] text-theme-text-disabled flex items-center gap-2">
                                                <span>{sub.submittedBy?.firstName} {sub.submittedBy?.lastName}</span>
                                                <span>•</span>
                                                <span>{new Date(sub.createdAt).toLocaleString()}</span>
                                            </div>
                                        </div>
                                    </div>
                                );
                            })}

                            {submissions.length > 3 && (
                                <button 
                                    onClick={() => setIsLedgerModalOpen(true)}
                                    className="w-full mt-4 py-3 bg-theme-border-primary/5 hover:bg-white/10 border border-theme-border-primary/10 rounded-xl text-xs font-bold text-theme-text-secondary hover:text-theme-text-primary transition-all flex items-center justify-center gap-2"
                                >
                                    <Layers className="w-4 h-4" />
                                    <span>Read More History ({submissions.length - 3} older records)</span>
                                </button>
                            )}
                        </div>
                    </div>
                )}
            </div>

            {/* Commit Explorer Modal */}
            {isExplorerOpen && (
                <CommitExplorerModal 
                    isOpen={isExplorerOpen}
                    onClose={() => setIsExplorerOpen(false)}
                    issueId={issueId}
                    projectId={projectId}
                    contractVersion={contractVersion}
                    onSubmissionComplete={() => {
                        setIsExplorerOpen(false);
                        fetchSubmissions();
                    }}
                />
            )}

            {/* Commit Diff Drawer */}
            {diffCommitSha && projectId && (
                <CommitDiffDrawer 
                    sha={diffCommitSha} 
                    projectId={projectId}
                    onClose={() => setDiffCommitSha(null)} 
                />
            )}

            {/* Verification Report View Modal */}
            {selectedSubmissionId && (
                <VerificationReportView 
                    submissionId={selectedSubmissionId}
                    issueId={issueId}
                    projectId={projectId}
                    onClose={() => setSelectedSubmissionId(null)}
                    onResubmit={() => {
                        setSelectedSubmissionId(null);
                        setIsExplorerOpen(true);
                    }}
                />
            )}

            {/* Missing Verification Contract Modal */}
            {showMissingContractModal && (
                <div className="fixed inset-0 z-[120] flex items-center justify-center bg-theme-bg-primary/70 backdrop-blur-sm p-4 font-sans" onClick={() => setShowMissingContractModal(false)}>
                    <div className="bg-[#09090b] border border-white/[0.1] w-full max-w-md rounded-2xl shadow-2xl p-6 space-y-4" onClick={e => e.stopPropagation()}>
                        <div className="w-12 h-12 rounded-xl bg-[#0070F3]/10 border border-[#0070F3]/20 text-[#3291FF] flex items-center justify-center">
                            <AlertTriangle className="w-6 h-6" />
                        </div>
                        <div>
                            <h3 className="text-base font-bold text-theme-text-primary mb-1">Verification Contract Required</h3>
                            <p className="text-xs text-theme-text-muted leading-relaxed">
                                This issue does not have an active contract. CodeSarthi needs a formal definition of what "done" means before it can verify your submitted code.
                            </p>
                        </div>
                        <div className="flex items-center justify-end gap-2.5 pt-2">
                            <button
                                onClick={() => setShowMissingContractModal(false)}
                                className="px-4 py-2 rounded-xl text-xs font-semibold text-theme-text-muted hover:text-theme-text-primary hover:bg-theme-border-primary/5 transition-colors"
                            >
                                Cancel
                            </button>
                            {onCreateContract ? (
                                <button
                                    onClick={() => {
                                        setShowMissingContractModal(false);
                                        onCreateContract();
                                    }}
                                    className="bg-white hover:bg-zinc-200 text-black font-bold px-4 py-2 rounded-xl text-xs transition-colors"
                                >
                                    Create Contract
                                </button>
                            ) : (
                                <button
                                    onClick={() => setShowMissingContractModal(false)}
                                    className="bg-white hover:bg-zinc-200 text-black font-bold px-4 py-2 rounded-xl text-xs transition-colors"
                                >
                                    Understood
                                </button>
                            )}
                        </div>
                    </div>
                </div>
            )}

            {/* Truth Ledger History Modal */}
            {isLedgerModalOpen && (
                <div className="fixed inset-0 z-[110] flex items-center justify-center bg-theme-bg-primary/70 backdrop-blur-sm p-4 font-sans" onClick={() => setIsLedgerModalOpen(false)}>
                    <div className="bg-[#09090b] border border-white/[0.1] w-full max-w-3xl rounded-2xl shadow-2xl p-6 flex flex-col max-h-[85vh]" onClick={e => e.stopPropagation()}>
                        <div className="flex items-center justify-between mb-6 pb-4 border-b border-white/5 shrink-0">
                            <div>
                                <h3 className="text-lg font-bold text-theme-text-primary tracking-tight">Full Truth Ledger History</h3>
                                <p className="text-xs text-theme-text-muted mt-1">Immutable historical claims for this issue</p>
                            </div>
                            <button 
                                onClick={() => setIsLedgerModalOpen(false)}
                                className="w-8 h-8 rounded-full bg-theme-border-primary/5 hover:bg-white/10 flex items-center justify-center text-theme-text-muted hover:text-theme-text-primary transition-colors"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>
                        
                        <div className="overflow-y-auto scrollbar-none pr-2 space-y-4">
                            {submissions.map((sub, sIdx) => {
                                const summary = sub.verdictSummary || {};
                                return (
                                    <div 
                                        key={sub._id} 
                                        className="bg-[#0a0a0a] border border-white/[0.06] hover:border-white/[0.12] rounded-xl p-4.5 transition-all space-y-3"
                                    >
                                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                            <div className="flex items-center gap-3 flex-wrap">
                                                {getStatusDisplay(sub.status)}
                                                <span className="text-xs text-theme-text-muted font-mono font-bold bg-theme-border-primary/5 px-2 py-0.5 rounded">
                                                    Contract v{sub.contractVersion}
                                                </span>
                                                {summary.totalCheckpoints > 0 && (
                                                    <span className="text-xs font-mono font-bold text-theme-text-primary bg-theme-border-primary/5 border border-theme-border-primary/10 px-2 py-0.5 rounded">
                                                        {summary.verifiedCount} / {summary.totalCheckpoints} Checkpoints Verified
                                                    </span>
                                                )}
                                            </div>

                                            <div className="flex items-center gap-2">
                                                <button
                                                    onClick={() => setSelectedSubmissionId(sub._id)}
                                                    className="px-3 py-1.5 rounded-lg text-xs font-bold bg-white text-black hover:bg-zinc-200 transition-colors inline-flex items-center gap-1.5 shadow-sm"
                                                >
                                                    <FileText className="w-3.5 h-3.5" />
                                                    <span>View Report</span>
                                                </button>
                                            </div>
                                        </div>

                                        {summary.summary ? (
                                            <p className="text-xs text-theme-text-secondary leading-relaxed bg-white/[0.02] p-2.5 rounded-lg border border-white/[0.04]">
                                                {summary.summary}
                                            </p>
                                        ) : sub.notes ? (
                                            <p className="text-xs text-theme-text-muted italic">
                                                "{sub.notes}"
                                            </p>
                                        ) : null}

                                        <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-white/[0.03]">
                                            <div className="flex flex-wrap items-center gap-2">
                                                <span className="text-[11px] text-theme-text-disabled font-semibold">Commits:</span>
                                                {(sub.artifacts || []).map((art, aIdx) => (
                                                    <button
                                                        key={aIdx}
                                                        onClick={() => {
                                                            setIsLedgerModalOpen(false);
                                                            setDiffCommitSha(art.sha);
                                                        }}
                                                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-mono bg-theme-border-primary/5 hover:bg-white/10 border border-theme-border-primary/10 text-theme-text-secondary hover:text-theme-text-primary transition-colors"
                                                    >
                                                        <GitCommit className="w-3.5 h-3.5 text-theme-text-muted" />
                                                        <span>{art.sha.substring(0, 7)}</span>
                                                        <ExternalLink className="w-2.5 h-2.5 text-theme-text-disabled" />
                                                    </button>
                                                ))}
                                            </div>

                                            <div className="text-right text-[11px] text-theme-text-disabled flex items-center gap-2">
                                                <span>{sub.submittedBy?.firstName} {sub.submittedBy?.lastName}</span>
                                                <span>•</span>
                                                <span>{new Date(sub.createdAt).toLocaleString()}</span>
                                            </div>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default EvidenceSubmissionSection;
