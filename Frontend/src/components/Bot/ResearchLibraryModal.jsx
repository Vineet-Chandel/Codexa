import { useEffect, useState } from 'react';
import { X, Bookmark, ArrowUpRight, FileText } from 'lucide-react';
import BASE_URL from '../../Pages/auth/baseURL';

export default function ResearchLibraryModal({ isOpen, onClose, onSelectConversation }) {
    const [items, setItems] = useState([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(null);

    useEffect(() => {
        if (!isOpen) return;
        let active = true;
        setLoading(true);
        setError(null);
        fetch(`${BASE_URL}/research-library`, { credentials: 'include' })
            .then((r) => r.json().then((d) => ({ ok: r.ok, d })))
            .then(({ ok, d }) => {
                if (!active) return;
                if (!ok) throw new Error(d?.error || 'Could not load saved research.');
                setItems(Array.isArray(d?.items) ? d.items : []);
            })
            .catch((err) => {
                if (active) setError(err.message);
            })
            .finally(() => {
                if (active) setLoading(false);
            });
        return () => { active = false; };
    }, [isOpen]);

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/75">
            <div className="w-full max-w-2xl max-h-[82vh] flex flex-col rounded-2xl bg-[#0b0c0f] border border-white/[0.1] overflow-hidden shadow-2xl">
                <header className="flex items-center justify-between px-5 py-4 bg-[#0e1014] border-b border-white/[0.08]">
                    <div className="flex items-center gap-2.5">
                        <Bookmark className="w-4 h-4 text-[#3291FF]" />
                        <h2 className="text-[15px] font-semibold text-zinc-100">Research Library</h2>
                        <span className="text-[11px] font-mono text-zinc-500">{items.length} saved</span>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.08] cursor-pointer"
                        aria-label="Close research library"
                    >
                        <X className="w-4 h-4" />
                    </button>
                </header>

                <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
                    {loading && (
                        <div className="py-12 text-center text-xs text-zinc-500">Loading saved research…</div>
                    )}
                    {!loading && error && (
                        <div className="py-8 text-center text-xs text-red-400">{error}</div>
                    )}
                    {!loading && !error && items.length === 0 && (
                        <div className="py-12 text-center space-y-2">
                            <FileText className="w-6 h-6 text-zinc-600 mx-auto" />
                            <p className="text-sm text-zinc-400">No saved research yet.</p>
                            <p className="text-xs text-zinc-500">Click Save on any ShastraAI answer to keep it here.</p>
                        </div>
                    )}
                    {!loading && !error && items.map((item) => {
                        const title = item.structuredData?.title || item.conversationTitle || 'Saved answer';
                        const summary = item.structuredData?.summary || String(item.content || '').slice(0, 180);
                        const sourceCount = Array.isArray(item.sources) ? item.sources.length : 0;
                        return (
                            <button
                                key={item._id}
                                type="button"
                                onClick={() => {
                                    onSelectConversation?.(item.conversationId);
                                    onClose();
                                }}
                                className="w-full text-left p-4 rounded-xl bg-[#101217] hover:bg-[#14171f] border border-white/[0.07] hover:border-[#0070F3]/40 transition-colors cursor-pointer group"
                            >
                                <div className="flex items-start justify-between gap-3">
                                    <div className="min-w-0 flex-1">
                                        <div className="flex flex-wrap items-center gap-2 mb-1">
                                            <span className="text-[10px] font-bold uppercase tracking-wider text-[#3291FF]">
                                                {(item.structuredData?.type || item.conversationTopic || 'note').replace(/_/g, ' ')}
                                            </span>
                                            {sourceCount > 0 && (
                                                <span className="text-[10.5px] font-mono text-zinc-500">
                                                    {sourceCount} {sourceCount === 1 ? 'source' : 'sources'}
                                                </span>
                                            )}
                                        </div>
                                        <h3 className="text-[14px] font-semibold text-zinc-100 truncate">{title}</h3>
                                        <p className="mt-1 text-[12.5px] text-zinc-400 line-clamp-2 leading-relaxed">{summary}</p>
                                    </div>
                                    <ArrowUpRight className="w-4 h-4 text-zinc-500 group-hover:text-[#3291FF] shrink-0 mt-1" />
                                </div>
                            </button>
                        );
                    })}
                </div>
            </div>
        </div>
    );
}
