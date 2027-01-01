import { useState, useMemo } from 'react';
import { ExternalLink, ChevronDown, ChevronUp, FileText, AlertTriangle, ShieldCheck } from 'lucide-react';

const DOC_TYPE_LABELS = {
    primary_legislation: 'Primary Legislation',
    current_consolidated_regulation: 'Consolidated Regulation',
    final_regulatory_rule: 'Final Rule',
    proposed_regulatory_rule: 'Proposed Rule',
    petition_notice: 'Petition Notice',
    official_government_guidance: 'Official Guidance',
    official_regulatory_database: 'Regulatory Database',
    technical_standard: 'Technical Standard',
    draft_regulation: 'Draft Regulation',
    historical_regulation: 'Historical Regulation',
    secondary_government_research: 'Government Research',
    scientific_publication: 'Scientific Publication',
    industry_publication: 'Industry Publication',
    official_document: 'Official Docs',
    peer_reviewed: 'Peer Reviewed',
    government: 'Government',
    igo: 'IGO / Codex',
    official_notice: 'Official Notice',
    official_lab_guidance: 'Lab Guidance',
    user_document: 'Uploaded Doc',
};

const COUNTRY_NAMES = {
    EU: 'European Union',
    US: 'United States',
    JP: 'Japan',
    UAE: 'United Arab Emirates',
    IN: 'India',
    CODEX: 'Codex Alimentarius',
    UK: 'United Kingdom',
    GLOBAL: 'International / Global',
};

const LEGAL_STATUS_LABELS = {
    effective: 'Effective',
    adopted: 'Adopted',
    published: 'Published',
    proposed: 'Proposed (not operative)',
    superseded: 'Superseded',
    repealed: 'Repealed',
    expired: 'Expired',
    unknown: 'Status unconfirmed',
};

const RELEVANCE_LABELS = {
    high: 'High relevance',
    medium: 'Moderate relevance',
    framework_only: 'Framework only',
    proposed_context: 'Proposed context',
    low: 'Low relevance',
    irrelevant: 'Filtered irrelevant',
};

const STATUS_BADGE_MAP = {
    completed: 'Completed',
    partially_completed: 'Partially Completed',
    failed: 'Retrieval Failed',
    not_started: 'Not Started',
};

export function isSafeExternalUrl(rawUrl) {
    if (!rawUrl || typeof rawUrl !== 'string') return false;
    try {
        const u = new URL(rawUrl.trim());
        return u.protocol === 'https:' || u.protocol === 'http:';
    } catch {
        return false;
    }
}

function SourceRow({ src, idx, globalIndex }) {
    const [showDetails, setShowDetails] = useState(false);
    const safe = isSafeExternalUrl(src.url);
    const docLabel = src.documentTypeLabel || DOC_TYPE_LABELS[src.documentType] || DOC_TYPE_LABELS[src.sourceType] || 'Source';
    const statusKey = String(src.legalStatus || 'unknown').toLowerCase();
    const statusLabel = LEGAL_STATUS_LABELS[statusKey] || statusKey;
    const relLabel = src.relevanceLabel ? (RELEVANCE_LABELS[src.relevanceLabel] || src.relevanceLabel) : null;
    const hasExpandable = Boolean(
        src.relevantExtracts?.length ||
            src.extractedEntries?.length ||
            src.frAnalysis?.proposedEntries?.length ||
            src.snippet,
    );

    return (
        <li
            id={`cite-${src.id || globalIndex}`}
            className="px-4 py-3.5 rounded-xl bg-[#0e1014] border border-white/[0.07] space-y-2"
        >
            <div className="flex items-start gap-3.5">
                <span className="w-7 h-7 rounded-md bg-[#0070F3]/12 text-[#3291FF] text-[16.5px] font-bold tabular-nums flex items-center justify-center shrink-0 mt-0.5">
                    {globalIndex}
                </span>
                <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                        {safe ? (
                            <a
                                href={src.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-[19.5px] font-medium text-zinc-100 hover:text-[#3291FF] transition-colors inline-flex items-center gap-1.5"
                            >
                                <span>{src.title}</span>
                                <ExternalLink className="w-4 h-4 shrink-0 opacity-70" aria-hidden="true" />
                            </a>
                        ) : (
                            <span className="text-[19.5px] font-medium text-zinc-100 inline-flex items-center gap-1.5">
                                <FileText className="w-4 h-4 text-[#3291FF] shrink-0" aria-hidden="true" />
                                {src.title}
                            </span>
                        )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-[16px]">
                        <span className="font-medium text-zinc-300 bg-white/[0.05] px-2 py-0.5 rounded">
                            {docLabel}
                        </span>
                        <span
                            className={`font-medium px-2 py-0.5 rounded border ${
                                statusKey === 'effective'
                                    ? 'text-[#3291FF] bg-[#0070F3]/10 border-[#0070F3]/25'
                                    : 'text-zinc-400 bg-white/[0.03] border-white/[0.08]'
                            }`}
                        >
                            {statusLabel}
                        </span>
                        {relLabel && (
                            <span className="text-zinc-400 bg-white/[0.03] px-2 py-0.5 rounded">
                                {relLabel}
                            </span>
                        )}
                        {src.publishedAt && (
                            <span className="font-mono text-zinc-500">Published {src.publishedAt}</span>
                        )}
                        {src.effectiveAt && (
                            <span className="font-mono text-[#3291FF]">Effective {src.effectiveAt}</span>
                        )}
                    </div>

                    <div className="text-[17px] text-zinc-500 truncate">
                        {src.publisher || src.domain || 'Unknown publisher'}
                        {src.country ? ` · ${COUNTRY_NAMES[src.country] || src.country}` : ''}
                        {src.regulationNumber ? ` · ${src.regulationNumber}` : ''}
                        {src.retrievalStatus && src.retrievalStatus !== 'success' ? ` · ${src.retrievalStatus.replace(/_/g, ' ')}` : ''}
                    </div>

                    {src.isOutdated && src.supersedesNote && (
                        <p className="text-[17px] text-zinc-300 border-l-2 border-white/25 pl-2.5">
                            Historical warning: {src.supersedesNote}
                        </p>
                    )}

                    {Array.isArray(src.claimsSupported) && src.claimsSupported.length > 0 && (
                        <p className="text-[16.5px] text-zinc-400">
                            <span className="text-zinc-500">Supports:</span> {src.claimsSupported[0]}
                            {src.claimsSupported.length > 1 ? ` (+${src.claimsSupported.length - 1} more)` : ''}
                        </p>
                    )}

                    {hasExpandable && (
                        <button
                            type="button"
                            onClick={() => setShowDetails((v) => !v)}
                            className="inline-flex items-center gap-1.5 text-[16.5px] font-medium text-[#3291FF] hover:text-white transition-colors cursor-pointer pt-0.5"
                            aria-expanded={showDetails}
                        >
                            {showDetails ? 'Hide extracted evidence' : 'Show extracted evidence'}
                            {showDetails ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                        </button>
                    )}

                    {showDetails && (
                        <div className="mt-2 pt-2.5 border-t border-white/[0.06] space-y-2 text-[18px] text-zinc-300">
                            {src.commodityRelevance?.reason && (
                                <p className="text-[17px] text-zinc-400">
                                    <strong className="text-zinc-200 font-medium">Relevance check:</strong> {src.commodityRelevance.reason}
                                </p>
                            )}
                            {Array.isArray(src.extractedEntries) && src.extractedEntries.length > 0 && (
                                <ul className="space-y-1.5 list-disc pl-5 text-[17px]">
                                    {src.extractedEntries.slice(0, 6).map((e, i) => (
                                        <li key={i}>
                                            <strong>{e.pesticide || 'Chemical'}</strong> — {e.commodity}:{' '}
                                            <span className="font-mono text-zinc-100">{e.value} {e.unit}</span>{' '}
                                            <span className="text-zinc-400">
                                                ({e.entryKind?.replace(/_/g, ' ')}, {e.legalStatus}
                                                {e.expirationDate ? `, expires ${e.expirationDate}` : ''})
                                            </span>
                                        </li>
                                    ))}
                                </ul>
                            )}
                            {Array.isArray(src.frAnalysis?.proposedEntries) && src.frAnalysis.proposedEntries.length > 0 && (
                                <ul className="space-y-1.5 list-disc pl-5 text-[17px]">
                                    {src.frAnalysis.proposedEntries.slice(0, 4).map((e, i) => (
                                        <li key={i}>
                                            <span className="font-mono text-zinc-400">[{e.docketId}]</span>{' '}
                                            <strong>{e.pesticide || 'Chemical'}</strong> — {e.commodity}:{' '}
                                            <span className="font-mono text-zinc-200">{e.value ?? 'N/A'} {e.unit || ''}</span>{' '}
                                            <span className="text-zinc-500">(proposed petition, NOT operative)</span>
                                        </li>
                                    ))}
                                </ul>
                            )}
                            {src.relevantExtracts?.length > 0 ? (
                                src.relevantExtracts.map((ex, i) => (
                                    <p key={i} className="text-zinc-400 leading-relaxed">{ex}</p>
                                ))
                            ) : src.snippet ? (
                                <p className="text-zinc-400 leading-relaxed">{src.snippet}</p>
                            ) : null}
                        </div>
                    )}
                </div>
            </div>
        </li>
    );
}

/**
 * Jurisdiction-grouped, legal-status-aware sources directory for ShastraAI.
 * Never shows a misleading "Verified" badge just because a URL opened.
 */
export default function SourcesFooter({ sources = [], defaultExpanded = false, researchMeta = null }) {
    const [expanded, setExpanded] = useState(defaultExpanded);
    const [viewMode, setViewMode] = useState('table'); // 'table' | 'cards'
    const validSources = Array.isArray(sources) ? sources : [];

    const grouped = useMemo(() => {
        const groups = new Map();
        validSources.forEach((src, i) => {
            const key = src.country || 'GLOBAL';
            if (!groups.has(key)) groups.set(key, []);
            groups.get(key).push({ src, globalIndex: i + 1 });
        });
        // Sort primary sources before secondary commentary inside each jurisdiction group
        for (const list of groups.values()) {
            list.sort((a, b) => {
                if (Boolean(a.src.isPrimary) !== Boolean(b.src.isPrimary)) return a.src.isPrimary ? -1 : 1;
                return (b.src.relevanceScores?.compositeScore || 0) - (a.src.relevanceScores?.compositeScore || 0);
            });
        }
        return Array.from(groups.entries());
    }, [validSources]);

    if (validSources.length === 0 && !researchMeta?.note) return null;

    const statusKey = String(researchMeta?.researchStatus || '').toLowerCase();
    const statusLabel = STATUS_BADGE_MAP[statusKey] || null;
    const filteredCount = Number(researchMeta?.filteredOutCount || 0);

    return (
        <section
            aria-label="Sources and references"
            className="mt-5 pt-4 border-t border-white/[0.08] font-sans"
        >
            <button
                type="button"
                onClick={() => setExpanded((prev) => !prev)}
                className="w-full flex items-center justify-between gap-3 text-left py-1 group cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0070F3]/60 rounded-lg"
                aria-expanded={expanded}
            >
                <div className="flex flex-wrap items-center gap-2.5 min-w-0">
                    <span className="text-[21px] font-semibold text-zinc-100 group-hover:text-white transition-colors">
                        Sources &amp; references
                    </span>
                    {validSources.length > 0 && (
                        <span className="text-[16.5px] font-mono text-zinc-400 tabular-nums">
                            {validSources.length} relevant
                            {filteredCount > 0 ? ` · ${filteredCount} filtered irrelevant` : ''}
                        </span>
                    )}
                    {statusLabel && (
                        <span
                            className={`hidden sm:inline-flex items-center gap-1.5 text-[16px] font-medium px-3 py-0.5 rounded-full border ${
                                statusKey === 'completed'
                                    ? 'text-[#3291FF] bg-[#0070F3]/10 border-[#0070F3]/25'
                                    : 'text-zinc-300 bg-white/[0.04] border-white/[0.12]'
                            }`}
                        >
                            {statusKey === 'completed' ? (
                                <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                            ) : (
                                <AlertTriangle className="w-4 h-4 text-zinc-400" aria-hidden="true" />
                            )}
                            {statusLabel}
                        </span>
                    )}
                </div>

                {validSources.length > 0 && (
                    <span className="text-zinc-500 group-hover:text-zinc-300 transition-colors shrink-0">
                        {expanded ? <ChevronUp className="w-5 h-5" /> : <ChevronDown className="w-5 h-5" />}
                    </span>
                )}
            </button>

            {validSources.length === 0 && researchMeta?.note && (
                <p className="mt-2 text-[19px] text-zinc-400 leading-relaxed">
                    {researchMeta.note}
                </p>
            )}

            {!expanded && validSources.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-2.5">
                    {validSources.slice(0, 6).map((src, idx) => {
                        const safe = isSafeExternalUrl(src.url);
                        const label = `${idx + 1}. ${src.domain || src.title}`;
                        const statusShort = src.legalStatus === 'proposed' ? ' · Proposed' : src.isFrameworkOnly ? ' · Framework' : '';
                        if (safe) {
                            return (
                                <a
                                    key={src.id || idx}
                                    href={src.url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#101217] border border-white/[0.08] hover:border-[#0070F3]/45 text-[17px] text-zinc-300 hover:text-zinc-100 transition-colors max-w-[380px]"
                                >
                                    <span className="truncate">{label}{statusShort}</span>
                                    <ExternalLink className="w-4 h-4 text-zinc-500 shrink-0" aria-hidden="true" />
                                </a>
                            );
                        }
                        return (
                            <span
                                key={src.id || idx}
                                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#101217] border border-white/[0.08] text-[17px] text-zinc-300 max-w-[340px]"
                            >
                                <FileText className="w-4 h-4 text-[#3291FF] shrink-0" aria-hidden="true" />
                                <span className="truncate">{src.title}</span>
                            </span>
                        );
                    })}
                </div>
            )}

            {expanded && validSources.length > 0 && (
                <div className="mt-4 space-y-5">
                    <div className="flex items-center justify-end gap-1.5 text-[17px]">
                        <button
                            type="button"
                            onClick={() => setViewMode('table')}
                            className={`px-3 py-1.5 rounded-lg border transition-colors cursor-pointer ${
                                viewMode === 'table'
                                    ? 'text-[#3291FF] bg-[#0070F3]/12 border-[#0070F3]/35'
                                    : 'text-zinc-400 bg-transparent border-white/[0.08] hover:text-zinc-200'
                            }`}
                        >
                            Table
                        </button>
                        <button
                            type="button"
                            onClick={() => setViewMode('cards')}
                            className={`px-3 py-1.5 rounded-lg border transition-colors cursor-pointer ${
                                viewMode === 'cards'
                                    ? 'text-[#3291FF] bg-[#0070F3]/12 border-[#0070F3]/35'
                                    : 'text-zinc-400 bg-transparent border-white/[0.08] hover:text-zinc-200'
                            }`}
                        >
                            Evidence Cards
                        </button>
                    </div>

                    {grouped.map(([countryCode, items], gIdx) => (
                        <div key={countryCode} className="space-y-2.5">
                            <h4 className="text-[19px] font-semibold text-zinc-200 tracking-wide">
                                {String.fromCharCode(65 + (gIdx % 26))}. {COUNTRY_NAMES[countryCode] || countryCode} ({items.length})
                            </h4>
                            {viewMode === 'table' ? (
                                <div className="overflow-x-auto rounded-xl border border-white/[0.08] bg-[#0b0c0f]">
                                    <table className="w-full text-left border-collapse">
                                        <thead>
                                            <tr className="bg-[#101217]">
                                                <th className="px-5 py-3.5 text-[18px] font-semibold text-zinc-300 border-b border-white/[0.08]">Source</th>
                                                <th className="px-5 py-3.5 text-[18px] font-semibold text-zinc-300 border-b border-white/[0.08]">Date / Status</th>
                                                <th className="px-5 py-3.5 text-[18px] font-semibold text-zinc-300 border-b border-white/[0.08]">Type</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {items.map(({ src, globalIndex }, idx) => {
                                                const safe = isSafeExternalUrl(src.url);
                                                const docLabel = src.documentTypeLabel || DOC_TYPE_LABELS[src.documentType] || DOC_TYPE_LABELS[src.sourceType] || 'Source';
                                                const stLabel = LEGAL_STATUS_LABELS[String(src.legalStatus || 'unknown').toLowerCase()] || 'Status unconfirmed';
                                                const dateBits = [
                                                    src.publishedAt ? `Published ${src.publishedAt}` : null,
                                                    src.effectiveAt ? `Effective ${src.effectiveAt}` : null,
                                                    stLabel,
                                                ].filter(Boolean).join(' · ');
                                                return (
                                                    <tr key={src.id || idx} id={`cite-${src.id || globalIndex}`} className="border-b border-white/[0.05] last:border-b-0 hover:bg-white/[0.02]">
                                                        <td className="px-5 py-3.5 text-[21px] align-top">
                                                            {safe ? (
                                                                <a
                                                                    href={src.url}
                                                                    target="_blank"
                                                                    rel="noopener noreferrer"
                                                                    className="font-medium text-zinc-100 underline decoration-white/30 hover:decoration-[#3291FF] hover:text-[#3291FF] transition-colors inline-flex items-center gap-2"
                                                                >
                                                                    <span>{src.title}</span>
                                                                    <ExternalLink className="w-4 h-4 shrink-0 opacity-70" aria-hidden="true" />
                                                                </a>
                                                            ) : (
                                                                <span className="font-medium text-zinc-100">{src.title}</span>
                                                            )}
                                                            <div className="mt-1 text-[18px] text-zinc-500">
                                                                {src.publisher || src.domain}
                                                                {src.regulationNumber ? ` · ${src.regulationNumber}` : ''}
                                                            </div>
                                                        </td>
                                                        <td className="px-5 py-3.5 text-[20px] text-zinc-300 align-top">
                                                            {dateBits}
                                                        </td>
                                                        <td className="px-5 py-3.5 text-[20px] text-zinc-300 align-top whitespace-nowrap">
                                                            {docLabel}
                                                        </td>
                                                    </tr>
                                                );
                                            })}
                                        </tbody>
                                    </table>
                                </div>
                            ) : (
                                <ol className="list-none m-0 p-0 space-y-2">
                                    {items.map(({ src, globalIndex }, idx) => (
                                        <SourceRow key={src.id || idx} src={src} idx={idx} globalIndex={globalIndex} />
                                    ))}
                                </ol>
                            )}
                        </div>
                    ))}
                </div>
            )}
        </section>
    );
}
