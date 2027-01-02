import { useState } from 'react';
import axios from 'axios';
import BASE_URL from '../../../Pages/auth/baseURL';
import CommitDiffDrawer from './CommitDiffDrawer';
import { GitCommit, X, Info, Check, ExternalLink, Loader2 } from 'lucide-react';

const CommitReviewModal = ({ isOpen, onClose, selectedCommits, issueId, projectId, contractVersion, onSubmissionComplete }) => {
    const [note, setNote] = useState('');
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState('');
    const [diffCommitSha, setDiffCommitSha] = useState(null);

    const handleSubmit = async () => {
        setSubmitting(true);
        setError('');
        try {
            const artifacts = selectedCommits.map(c => ({
                type: 'commit',
                sha: c.sha,
                repositoryId: c.repositoryId // ensure the backend uses the project's repo ID if not passed
            }));

            await axios.post(`${BASE_URL}/issues/${issueId}/evidence`, {
                contractVersion,
                artifacts,
                note
            }, { withCredentials: true });

            onSubmissionComplete();
        } catch (err) {
            console.error("Submission failed", err);
            setError(err.response?.data?.error || "Failed to submit evidence");
            setSubmitting(false);
        }
    };

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-[110] flex items-center justify-center bg-theme-bg-primary/60 backdrop-blur-sm p-4 font-sans">
            <div className="bg-[#0a0a0a] border border-white/[0.08] w-full max-w-2xl rounded-2xl shadow-2xl flex flex-col max-h-[90vh]">
                <div className="flex items-center justify-between p-5 border-b border-white/[0.06]">
                    <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-lg bg-theme-border-primary/5 border border-theme-border-primary/10 flex items-center justify-center text-theme-text-primary shrink-0">
                            <GitCommit className="w-4 h-4 text-zinc-200" />
                        </div>
                        <div>
                            <h2 className="text-lg font-bold text-theme-text-primary">Review Engineering Evidence</h2>
                            <p className="text-xs text-theme-text-muted">Final check before queuing verification</p>
                        </div>
                    </div>
                    <button onClick={onClose} className="text-theme-text-disabled hover:text-theme-text-primary p-1.5 rounded-lg hover:bg-theme-border-primary/5 transition-colors">
                        <X className="w-5 h-5" />
                    </button>
                </div>

                <div className="p-5 overflow-y-auto scrollbar-none space-y-6 custom-scrollbar">
                    {/* Contract Info */}
                    <div className="bg-blue-500/10 border border-blue-500/20 rounded-xl p-4 flex gap-3">
                        <div className="mt-0.5 shrink-0">
                            <Info className="w-5 h-5 text-blue-400" />
                        </div>
                        <div>
                            <h4 className="text-sm font-bold text-blue-400 mb-1">Contract Version Snapshot</h4>
                            <p className="text-xs text-theme-text-secondary">
                                This evidence will be historically linked to <span className="font-bold text-theme-text-primary">Contract v{contractVersion}</span>. 
                                CodeSarthi will verify the changes exactly as requested in this version.
                            </p>
                        </div>
                    </div>

                    {/* Selected Commits */}
                    <div>
                        <h4 className="text-xs font-semibold text-theme-text-muted uppercase tracking-wider mb-3">Selected Commits ({selectedCommits.length})</h4>
                        <div className="space-y-2">
                            {selectedCommits.map(commit => (
                                <div 
                                    key={commit.sha} 
                                    onClick={() => projectId && setDiffCommitSha(commit.sha)}
                                    className="bg-[#000000] border border-white/[0.05] hover:border-theme-border-primary/10 rounded-xl p-3 flex items-center justify-between gap-3 cursor-pointer group transition-colors"
                                >
                                    <div className="flex items-center gap-3 min-w-0">
                                        <div className="w-5 h-5 rounded-full bg-[#0070F3]/10 border border-[#0070F3]/20 flex items-center justify-center text-[#3291FF] shrink-0">
                                            <Check className="w-3 h-3" />
                                        </div>
                                        <div className="flex-1 min-w-0">
                                            <div className="text-sm font-bold text-theme-text-primary truncate">{commit.message}</div>
                                            <div className="text-[10px] text-theme-text-disabled font-mono mt-0.5">{commit.sha}</div>
                                        </div>
                                    </div>
                                    <div className="text-xs text-theme-text-muted group-hover:text-theme-text-primary font-medium flex items-center gap-1 shrink-0">
                                        <span>Diff</span>
                                        <ExternalLink className="w-3 h-3" />
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>

                    {/* Optional Note */}
                    <div>
                        <h4 className="text-xs font-semibold text-theme-text-muted uppercase tracking-wider mb-2">Human Context (Optional)</h4>
                        <textarea 
                            value={note}
                            onChange={(e) => setNote(e.target.value)}
                            placeholder="Why are you submitting these commits? (e.g. 'These implement the JWT expiration logic')"
                            rows={3}
                            className="w-full bg-[#000000] border border-white/[0.08] rounded-xl px-4 py-3 text-sm text-theme-text-primary focus:outline-none focus:border-white/[0.2] transition-colors resize-none"
                        />
                    </div>

                    {error && (
                        <div className="text-red-400 text-sm bg-red-400/10 p-3 rounded-xl border border-red-400/20">
                            {error}
                        </div>
                    )}
                </div>

                <div className="p-5 border-t border-white/[0.06] flex items-center justify-end gap-3 bg-[#000000] rounded-b-2xl">
                    <button 
                        onClick={onClose}
                        disabled={submitting}
                        className="px-5 py-2.5 rounded-xl text-sm font-semibold text-theme-text-secondary hover:text-theme-text-primary hover:bg-theme-border-primary/5 transition-colors disabled:opacity-50"
                    >
                        Cancel
                    </button>
                    <button 
                        onClick={handleSubmit}
                        disabled={submitting}
                        className="bg-white hover:bg-zinc-200 text-black font-bold px-6 py-2.5 rounded-xl text-sm transition-all shadow-[0_0_15px_rgba(255,255,255,0.15)] active:scale-95 disabled:opacity-50 disabled:pointer-events-none flex items-center gap-2"
                    >
                        {submitting ? (
                            <>
                                <Loader2 className="w-4 h-4 animate-spin" />
                                <span>Submitting...</span>
                            </>
                        ) : (
                            'Submit for Verification'
                        )}
                    </button>
                </div>
            </div>

            {diffCommitSha && projectId && (
                <CommitDiffDrawer 
                    sha={diffCommitSha} 
                    projectId={projectId}
                    onClose={() => setDiffCommitSha(null)} 
                />
            )}
        </div>
    );
};

export default CommitReviewModal;
