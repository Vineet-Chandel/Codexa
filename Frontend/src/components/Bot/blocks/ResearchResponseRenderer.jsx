import { useState } from 'react';
import {
    Layers,
    Server,
    Database,
    Globe,
    ArrowRight,
    CheckSquare,
    Square,
    BookOpen,
    AlertCircle,
    ChevronDown,
    ChevronUp,
    FileText,
    ListTree,
    Calendar,
} from 'lucide-react';
import StaticRoadmapBlock from './StaticRoadmapBlock';
import TechnicalTable from './TechnicalTable';
import CodeBlock from './CodeBlock';
import DiagramBlock from './DiagramBlock';
import ChartBlock from './ChartBlock';
import ResearchTimelineBlock, { FormulaBlock } from './ResearchTimelineBlock';
import CaseStudyCard from './CaseStudyCard';
import CitationPill from './CitationPill';
import SourcesFooter from './SourcesFooter';

const SUPPORTED_SCHEMA_VERSION = '1.0';

function pickArchIcon(layer = '', name = '') {
    const key = `${layer} ${name}`.toLowerCase();
    if (/db|database|sql|mongo|redis|cache|store|storage/.test(key)) return Database;
    if (/client|front|ui|web|mobile|browser|edge/.test(key)) return Globe;
    if (/api|server|back|service|worker|engine|gateway/.test(key)) return Server;
    return Layers;
}

function CitationBadges({ citationIds = [], sources = [] }) {
    if (!Array.isArray(citationIds) || citationIds.length === 0 || !Array.isArray(sources) || sources.length === 0) {
        return null;
    }
    const byId = new Map(sources.map((s) => [s.id, s]));
    const matched = citationIds.map((id) => byId.get(id)).filter(Boolean);
    if (matched.length === 0) return null;
    return <CitationPill sources={matched} />;
}

function EvidenceBadge({ type }) {
    if (!type) return null;
    const map = {
        document: 'From Document',
        external: 'External Source',
        interpretation: 'Interpretation',
        assumption: 'Assumption',
    };
    const label = map[type];
    if (!label) return null;
    return (
        <span className="text-[15px] font-semibold uppercase tracking-wider text-zinc-400 bg-white/[0.04] border border-white/[0.07] px-2.5 py-0.5 rounded">
            {label}
        </span>
    );
}

function ArchitectureView({ data }) {
    const components = data.components || [];
    const flowSteps = data.flowSteps || [];
    const connections = data.connections || [];
    const nameById = buildNameMap(components);
    const workload = data.workloadAssumptions || null;
    const calc = workload?.calculation || null;
    const respRows = (data.componentResponsibilities || []).map((cr) => [
        cr.component,
        cr.responsibility,
        cr.protocol || '—',
        cr.scalingStrategy || '—',
        cr.failureBehavior || '—',
    ]);
    const failureRows = (data.failureModes || []).map((fm) => [
        fm.scenario,
        fm.impact || '—',
        fm.mitigation,
        fm.recovery || '—',
        fm.verification || '—',
    ]);

    return (
        <div className="space-y-6">
            {/* Workload Clarification & Little's Law Capacity Strip */}
            {workload && (workload.ambiguityNote || workload.metrics?.length > 0 || calc) && (
                <section aria-label="Workload assumptions and capacity" className="rounded-2xl bg-[#0b0c0f] border border-white/[0.08] px-6 py-5 space-y-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="text-[16.5px] font-bold uppercase tracking-[0.14em] text-[#3291FF]">
                            Workload assumptions &amp; capacity model
                        </h3>
                        {workload.illustrativeScenario && (
                            <span className="text-[16.5px] text-zinc-500">{workload.illustrativeScenario}</span>
                        )}
                    </div>
                    {workload.ambiguityNote && (
                        <p className="text-[20px] text-zinc-300 leading-relaxed max-w-none">
                            {workload.ambiguityNote}
                        </p>
                    )}
                    {workload.metrics?.length > 0 && (
                        <div className="flex flex-wrap gap-2.5">
                            {workload.metrics.map((m, idx) => (
                                <span
                                    key={idx}
                                    className="inline-flex items-center gap-2 text-[18px] text-zinc-200 bg-[#101217] border border-white/[0.07] px-3.5 py-2 rounded-lg tabular-nums"
                                >
                                    <span className="text-zinc-400">{m.label}:</span>
                                    <strong className="font-semibold text-zinc-100">{m.value}</strong>
                                    {m.isAssumed && <span className="text-[16px] text-zinc-500">(assumed)</span>}
                                </span>
                            ))}
                        </div>
                    )}
                    {calc && (calc.concurrentRequests != null || calc.formula) && (
                        <div className="pt-3 border-t border-white/[0.06] text-[19.5px] text-zinc-300 leading-relaxed">
                            <span className="font-mono text-[#3291FF] font-semibold mr-2">{calc.formula || 'L = λW'}</span>
                            {calc.concurrentRequests != null && calc.avgDurationSec != null && calc.arrivalRateRps != null && (
                                <span className="tabular-nums">
                                    {calc.concurrentRequests} concurrent ÷ {calc.avgDurationSec}s ={' '}
                                    <strong className="text-zinc-100">{calc.arrivalRateRps} req/s</strong>.{' '}
                                </span>
                            )}
                            {calc.explanation}
                        </div>
                    )}
                </section>
            )}

            {/* Connected component grid */}
            {components.length > 0 && (
                <div className="rounded-2xl bg-[#0b0c0f] border border-white/[0.08] p-4 sm:p-5">
                    <div className={`grid grid-cols-1 ${components.length === 2 ? 'md:grid-cols-2' : 'md:grid-cols-3'} gap-3`}>
                        {components.map((comp, idx) => {
                            const Icon = pickArchIcon(comp.layer, comp.name);
                            const isLast = idx === components.length - 1;
                            return (
                                <div key={comp.id || idx} className="relative flex items-stretch gap-2">
                                    <article className="flex-1 rounded-xl bg-[#101217] border border-white/[0.08] p-4 flex flex-col justify-between min-w-0">
                                        <div>
                                            <div className="flex items-center justify-between gap-2 mb-3">
                                                <Icon className="w-5 h-5 text-[#3291FF]" aria-hidden="true" />
                                                {comp.layer && (
                                                    <span className="text-[15px] font-mono uppercase tracking-wider text-zinc-500">
                                                        {comp.layer}
                                                    </span>
                                                )}
                                            </div>
                                            <h3 className="text-[22px] font-semibold text-zinc-100 leading-snug">
                                                {comp.name}
                                            </h3>
                                            {comp.role && (
                                                <p className="mt-1 text-[18px] text-zinc-400">{comp.role}</p>
                                            )}
                                        </div>
                                        <p className="mt-3 text-[19px] text-zinc-300 leading-relaxed">
                                            {comp.description}
                                        </p>
                                    </article>
                                    {!isLast && components.length <= 3 && (
                                        <div aria-hidden="true" className="hidden md:flex items-center text-zinc-600 shrink-0 -mx-1">
                                            <ArrowRight className="w-3.5 h-3.5" />
                                        </div>
                                    )}
                                </div>
                            );
                        })}
                    </div>

                    {connections.length > 0 && (
                        <div className="mt-4 pt-3.5 border-t border-white/[0.06] flex flex-wrap gap-2">
                            {connections.map((conn, idx) => (
                                <span
                                    key={idx}
                                    className="inline-flex items-center gap-2 text-[17px] text-zinc-300 bg-white/[0.03] border border-white/[0.06] px-3 py-1.5 rounded-lg"
                                >
                                    <span className="font-medium text-zinc-100">{nameById.get(conn.from) || conn.from}</span>
                                    <ArrowRight className="w-3 h-3 text-[#3291FF]" aria-hidden="true" />
                                    <span className="font-medium text-zinc-100">{nameById.get(conn.to) || conn.to}</span>
                                    {conn.label && <span className="text-zinc-500">· {conn.label}</span>}
                                </span>
                            ))}
                        </div>
                    )}
                </div>
            )}

            {respRows.length > 0 && (
                <TechnicalTable
                    headers={['Component', 'Responsibility', 'Protocol', 'Scaling', 'Failure Behavior']}
                    rows={respRows}
                    caption="Component Responsibilities"
                />
            )}

            {flowSteps.length > 0 && (
                <div>
                    <h3 className="text-[22.5px] font-semibold text-zinc-100 mb-3.5">Request &amp; data flow</h3>
                    <ol className="space-y-3 list-none m-0 p-0">
                        {flowSteps.map((step, idx) => (
                            <li key={idx} className="flex items-start gap-3.5 text-[21px] leading-relaxed text-zinc-300">
                                <span className="text-[19.5px] font-semibold text-[#3291FF] tabular-nums shrink-0 w-7">
                                    {step.number || idx + 1}.
                                </span>
                                <span>
                                    <strong className="text-zinc-100 font-semibold">{step.title}:</strong> {step.description}
                                </span>
                            </li>
                        ))}
                    </ol>
                </div>
            )}

            {data.mermaid && <DiagramBlock rawCode={data.mermaid} />}

            {data.distributedNotes?.length > 0 && (
                <section aria-label="Distributed systems design details" className="rounded-2xl bg-[#0b0c0f] border border-white/[0.08] px-6 py-5 space-y-3.5">
                    <h3 className="text-[22px] font-semibold text-zinc-100">
                        Distributed systems &amp; provider constraints
                    </h3>
                    <dl className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-4 text-[19.5px] leading-relaxed">
                        {data.distributedNotes.map((note, idx) => (
                            <div key={idx} className="space-y-1">
                                <dt className="text-[16.5px] font-bold uppercase tracking-wider text-[#3291FF]">
                                    {note.topic}
                                </dt>
                                <dd className="text-zinc-300 m-0">{note.detail}</dd>
                            </div>
                        ))}
                    </dl>
                </section>
            )}

            {failureRows.length > 0 && (
                <TechnicalTable
                    headers={['Scenario', 'Impact', 'Mitigation', 'Recovery', 'Verification']}
                    rows={failureRows}
                    caption="Failure Scenarios & Recovery"
                />
            )}

            {(data.securityControls?.length > 0 || data.observability?.length > 0) && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {data.securityControls?.length > 0 && (
                        <div className="rounded-xl bg-[#0e1014] border border-white/[0.07] px-5 py-4">
                            <h3 className="text-[16.5px] font-bold uppercase tracking-[0.14em] text-[#3291FF] mb-2.5">
                                Security controls
                            </h3>
                            <ul className="space-y-1.5 list-disc pl-6 text-[19.5px] text-zinc-300 leading-relaxed">
                                {data.securityControls.map((s, i) => <li key={i}>{s}</li>)}
                            </ul>
                        </div>
                    )}
                    {data.observability?.length > 0 && (
                        <div className="rounded-xl bg-[#0e1014] border border-white/[0.07] px-5 py-4">
                            <h3 className="text-[16.5px] font-bold uppercase tracking-[0.14em] text-[#3291FF] mb-2.5">
                                Observability &amp; alerts
                            </h3>
                            <ul className="space-y-1.5 list-disc pl-6 text-[19.5px] text-zinc-300 leading-relaxed">
                                {data.observability.map((o, i) => <li key={i}>{o}</li>)}
                            </ul>
                        </div>
                    )}
                </div>
            )}

            {data.tradeOffs?.length > 0 && (
                <div className="pt-3 border-t border-white/[0.07]">
                    <h3 className="text-[21px] font-semibold text-zinc-100 mb-2.5">Bottlenecks &amp; trade-offs</h3>
                    <ul className="space-y-2 list-disc pl-6 text-[20px] text-zinc-300 leading-relaxed">
                        {data.tradeOffs.map((t, i) => <li key={i}>{t}</li>)}
                    </ul>
                </div>
            )}

            {data.validationNeeded?.length > 0 && (
                <div className="pt-3 border-t border-white/[0.07]">
                    <h3 className="text-[21px] font-semibold text-zinc-100 mb-2.5">Requires load testing / benchmarks</h3>
                    <ul className="space-y-1.5 list-disc pl-6 text-[19.5px] text-zinc-400 leading-relaxed">
                        {data.validationNeeded.map((v, i) => <li key={i}>{v}</li>)}
                    </ul>
                </div>
            )}
        </div>
    );
}

function buildNameMap(components) {
    const map = new Map();
    components.forEach((c) => map.set(c.id, c.name));
    return map;
}

function ComparisonView({ data }) {
    const items = data.items || [];
    const attributes = data.attributes || [];
    const columns = ['Attribute', ...items.map((it) => it.name)];
    const rows = attributes.map((attr) => [
        attr.name,
        ...items.map((it) => attr.values?.[it.id] || 'Not specified'),
    ]);

    return (
        <div className="space-y-4">
            {items.some((i) => i.bestFor) && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {items.map((item) => (
                        <div key={item.id} className="rounded-xl bg-[#0e1014] border border-white/[0.07] px-5 py-4">
                            <div className="text-[21px] font-semibold text-zinc-100">{item.name}</div>
                            {item.summary && <p className="mt-1.5 text-[19px] text-zinc-400 leading-relaxed">{item.summary}</p>}
                            {item.bestFor && (
                                <p className="mt-2 text-[18px] text-zinc-300">
                                    <span className="text-[#3291FF] font-medium">Best for:</span> {item.bestFor}
                                </p>
                            )}
                        </div>
                    ))}
                </div>
            )}

            <TechnicalTable headers={columns} rows={rows} caption="Comparison Matrix" />

            {data.tradeOffs?.length > 0 && (
                <div>
                    <h3 className="text-[22px] font-semibold text-zinc-100 mb-2.5">Trade-offs</h3>
                    <ul className="space-y-2 list-disc pl-6 text-[20px] text-zinc-300 leading-relaxed">
                        {data.tradeOffs.map((t, i) => <li key={i}>{t}</li>)}
                    </ul>
                </div>
            )}

            {data.recommendation && (
                <div className="rounded-xl bg-[#0070F3]/[0.07] border border-[#0070F3]/25 px-5 py-4 text-[20px] text-zinc-200 leading-relaxed">
                    <strong className="text-[#3291FF] font-semibold">Recommendation: </strong>
                    {data.recommendation}
                </div>
            )}
        </div>
    );
}

function TimelineView({ data }) {
    const events = data.events || [];
    return (
        <ol className="list-none m-0 p-0 space-y-0">
            {events.map((ev, idx) => {
                const isLast = idx === events.length - 1;
                return (
                    <li key={ev.id || idx} className="flex gap-3.5 items-stretch">
                        <div className="flex flex-col items-center w-4 shrink-0">
                            <span className="mt-2 w-2.5 h-2.5 rounded-full bg-[#3291FF] shrink-0" />
                            {!isLast && <span className="w-px flex-1 bg-white/[0.1] mt-1.5" />}
                        </div>
                        <div className={`flex-1 min-w-0 ${isLast ? '' : 'pb-5'}`}>
                            <span className="inline-flex items-center gap-1.5 text-[16.5px] font-mono text-[#3291FF] uppercase tracking-wider">
                                <Calendar className="w-4 h-4" aria-hidden="true" />
                                {ev.period}
                            </span>
                            <h3 className="mt-1 text-[22px] font-semibold text-zinc-100">{ev.title}</h3>
                            {ev.description && <p className="mt-1.5 text-[20px] text-zinc-300 leading-relaxed">{ev.description}</p>}
                            {ev.milestone && <p className="mt-1.5 text-[18px] text-zinc-400">Milestone: {ev.milestone}</p>}
                        </div>
                    </li>
                );
            })}
        </ol>
    );
}

function ChecklistView({ data }) {
    const [checked, setChecked] = useState(() => new Set());
    const toggle = (id) => {
        setChecked((prev) => {
            const next = new Set(prev);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
        });
    };

    return (
        <div className="space-y-4">
            {(data.groups || []).map((group, gIdx) => (
                <div key={group.id || gIdx} className="rounded-xl bg-[#0e1014] border border-white/[0.07] p-5">
                    <h3 className="text-[21px] font-semibold text-zinc-100 mb-3.5">{group.title}</h3>
                    <ul className="space-y-3 list-none m-0 p-0">
                        {(group.items || []).map((item, iIdx) => {
                            const key = item.id || `${gIdx}-${iIdx}`;
                            const isDone = checked.has(key);
                            return (
                                <li key={key}>
                                    <button
                                        type="button"
                                        onClick={() => toggle(key)}
                                        className="w-full flex items-start gap-3 text-left group cursor-pointer"
                                    >
                                        {isDone ? (
                                            <CheckSquare className="w-5 h-5 text-[#3291FF] shrink-0 mt-1" />
                                        ) : (
                                            <Square className="w-5 h-5 text-zinc-500 group-hover:text-zinc-300 shrink-0 mt-1" />
                                        )}
                                        <span className="min-w-0 flex-1">
                                            <span className={`block text-[20px] font-medium ${isDone ? 'text-zinc-500 line-through' : 'text-zinc-100'}`}>
                                                {item.label}
                                            </span>
                                            {item.details && (
                                                <span className="block text-[19px] text-zinc-400 mt-1 leading-relaxed">
                                                    {item.details}
                                                </span>
                                            )}
                                        </span>
                                    </button>
                                </li>
                            );
                        })}
                    </ul>
                </div>
            ))}
        </div>
    );
}

function TutorialView({ data }) {
    const [openQuiz, setOpenQuiz] = useState(null);
    return (
        <div className="space-y-5">
            {data.prerequisites?.length > 0 && (
                <div className="text-[19.5px] text-zinc-400">
                    <strong className="text-zinc-200 font-medium">Prerequisites:</strong> {data.prerequisites.join(' · ')}
                </div>
            )}

            <ol className="space-y-6 list-none m-0 p-0">
                {(data.steps || []).map((step, idx) => (
                    <li key={idx} className="space-y-3">
                        <h3 className="text-[22.5px] font-semibold text-zinc-100 flex items-center gap-3">
                            <span className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-[#0070F3]/12 text-[#3291FF] text-[16.5px] font-bold tabular-nums">
                                {step.number || idx + 1}
                            </span>
                            <span>{step.title}</span>
                        </h3>
                        <p className="text-[22px] text-zinc-300 leading-relaxed pl-11">{step.explanation}</p>
                        {step.example && (
                            <div className="pl-11">
                                <CodeBlock rawCode={step.example} language={step.language || 'javascript'} />
                            </div>
                        )}
                        {step.pitfall && (
                            <p className="pl-11 text-[19px] text-zinc-400 leading-relaxed">
                                <strong className="text-zinc-200 font-medium">Avoid:</strong> {step.pitfall}
                            </p>
                        )}
                    </li>
                ))}
            </ol>

            {data.knowledgeCheck?.length > 0 && (
                <div className="pt-5 border-t border-white/[0.08] space-y-2.5">
                    <h3 className="text-[21px] font-semibold text-zinc-100 flex items-center gap-2.5">
                        <BookOpen className="w-5 h-5 text-[#3291FF]" aria-hidden="true" />
                        Quick knowledge check
                    </h3>
                    {data.knowledgeCheck.map((item, idx) => (
                        <div key={idx} className="rounded-xl bg-[#0e1014] border border-white/[0.07] px-5 py-4">
                            <button
                                type="button"
                                onClick={() => setOpenQuiz(openQuiz === idx ? null : idx)}
                                className="w-full flex items-center justify-between gap-2 text-left text-[20px] font-medium text-zinc-100 cursor-pointer"
                            >
                                <span>{item.question}</span>
                                {openQuiz === idx ? <ChevronUp className="w-5 h-5 text-zinc-500" /> : <ChevronDown className="w-5 h-5 text-zinc-500" />}
                            </button>
                            {openQuiz === idx && item.answer && (
                                <p className="mt-2.5 text-[19.5px] text-zinc-300 leading-relaxed">{item.answer}</p>
                            )}
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}

function SectionsReportView({ data }) {
    const [showToc, setShowToc] = useState(false);
    const [showEvidence, setShowEvidence] = useState(false);
    const sections = data.sections || [];
    const sources = data.sources || [];
    const evidence = data.evidence || [];
    const comparisonTables = data.comparisonTables || [];
    const regEntries = data.regulatoryEntries || [];
    const coverage = data.researchMeta?.jurisdictionCoverage || [];
    const coverageMatrix = data.coverageMatrix || data.researchMeta?.coverageMatrix || [];
    const docketGroups = data.docketGroups || data.researchMeta?.docketGroups || [];
    const pipelineStatus = data.pipelineStatus || data.researchMeta?.pipelineStatus || null;
    const sectionCoverage = data.sectionCoverage || data.researchMeta?.sectionCoverage || [];
    const statusKey = String(pipelineStatus?.overallStatus || data.researchStatus || data.researchMeta?.researchStatus || '').toLowerCase();
    const statusLabel = {
        completed: 'Completed',
        partially_completed: 'Partially Completed',
        failed: 'Retrieval Failed',
        not_started: 'Not Started',
    }[statusKey];

    return (
        <div className="space-y-5">
            {/* Scope, methodology & jurisdiction coverage strip */}
            {(data.scope || coverage.length > 0 || statusLabel) && (
                <section aria-label="Research scope and coverage" className="rounded-xl bg-[#0b0c0f] border border-white/[0.08] px-5 py-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2.5 text-[16.5px] font-mono text-zinc-400">
                            {statusLabel && (
                                <span
                                    className={`px-3 py-0.5 rounded-full font-sans font-semibold text-[16px] border ${
                                        statusKey === 'completed'
                                            ? 'text-[#3291FF] bg-[#0070F3]/10 border-[#0070F3]/25'
                                            : 'text-zinc-300 bg-white/[0.04] border-white/[0.12]'
                                    }`}
                                >
                                    {statusLabel}
                                </span>
                            )}
                            {data.scope?.cutOffDate && <span>Cut-off {data.scope.cutOffDate}</span>}
                            {data.researchMeta?.queriesRun?.length > 0 && (
                                <span>· {data.researchMeta.queriesRun.length} queries</span>
                            )}
                            <span>· {sources.length} {sources.length === 1 ? 'source' : 'sources'}</span>
                        </div>
                    </div>
                    {data.scope?.methodology && (
                        <p className="text-[18px] text-zinc-400 leading-relaxed">{data.scope.methodology}</p>
                    )}
                    {pipelineStatus && (
                        <div className="flex flex-wrap gap-2 pt-1 text-[16px] font-mono">
                            {['retrieval', 'evidence', 'synthesis', 'rendering'].map((stageKey) => {
                                const val = String(pipelineStatus[stageKey] || 'NOT_STARTED');
                                const isDone = val === 'SOURCES_RETRIEVED' || val === 'EVIDENCE_COMPLETE' || val === 'COMPLETED' || val === 'FINALIZED';
                                return (
                                    <span
                                        key={stageKey}
                                        className={`px-3 py-0.5 rounded border ${
                                            isDone
                                                ? 'text-[#3291FF] bg-[#0070F3]/10 border-[#0070F3]/25'
                                                : 'text-zinc-400 bg-white/[0.03] border-white/[0.08]'
                                        }`}
                                    >
                                        {stageKey}: {val.toLowerCase().replace(/_/g, ' ')}
                                    </span>
                                );
                            })}
                        </div>
                    )}
                    {sectionCoverage.length > 0 && (
                        <div className="pt-2 border-t border-white/[0.06] space-y-1.5">
                            <div className="text-[16.5px] font-mono text-zinc-400">
                                Deliverable sections: {sectionCoverage.filter((s) => s.status === 'completed').length}/{sectionCoverage.length} completed
                            </div>
                            <div className="flex flex-wrap gap-2">
                                {sectionCoverage.map((sec) => (
                                    <span
                                        key={sec.key}
                                        title={sec.gap || 'Completed with citation'}
                                        className={`text-[15px] px-2.5 py-0.5 rounded border ${
                                            sec.status === 'completed'
                                                ? 'text-zinc-200 bg-[#0070F3]/10 border-[#0070F3]/25'
                                                : 'text-zinc-500 bg-white/[0.02] border-white/[0.06]'
                                        }`}
                                    >
                                        {sec.label}: {sec.status}
                                    </span>
                                ))}
                            </div>
                        </div>
                    )}
                    {coverage.length > 0 && (
                        <div className="flex flex-wrap gap-2 pt-1">
                            {coverage.map((item) => (
                                <span
                                    key={item.code}
                                    className={`text-[16px] px-2.5 py-0.5 rounded border ${
                                        item.status === 'verified_primary'
                                            ? 'text-[#3291FF] bg-[#0070F3]/10 border-[#0070F3]/25'
                                            : item.status === 'verified_secondary'
                                              ? 'text-zinc-200 bg-white/[0.04] border-white/[0.1]'
                                              : 'text-zinc-500 bg-white/[0.02] border-white/[0.06]'
                                    }`}
                                >
                                    {item.label}: {item.status.replace(/_/g, ' ')}
                                </span>
                            ))}
                        </div>
                    )}
                </section>
            )}

            {sections.length >= 4 && (
                <div className="rounded-xl bg-[#0e1014] border border-white/[0.07] px-5 py-3.5">
                    <button
                        type="button"
                        onClick={() => setShowToc((prev) => !prev)}
                        className="w-full flex items-center justify-between text-[19px] font-medium text-zinc-300 cursor-pointer"
                    >
                        <span className="inline-flex items-center gap-2.5">
                            <ListTree className="w-5 h-5 text-[#3291FF]" aria-hidden="true" />
                            Contents ({sections.length} sections)
                        </span>
                        {showToc ? <ChevronUp className="w-5 h-5 text-zinc-500" /> : <ChevronDown className="w-5 h-5 text-zinc-500" />}
                    </button>
                    {showToc && (
                        <ol className="mt-3 pl-6 list-decimal space-y-1.5 text-[19px] text-zinc-400">
                            {sections.map((sec, idx) => (
                                <li key={idx}>
                                    <a href={`#sec-${data.responseId}-${idx}`} className="hover:text-zinc-100 transition-colors">
                                        {sec.heading}
                                    </a>
                                </li>
                            ))}
                        </ol>
                    )}
                </div>
            )}

            {data.keyFindings?.length > 0 && (
                <div className="rounded-xl bg-[#0e1014] border border-white/[0.07] px-5 py-4">
                    <h3 className="text-[16.5px] font-bold uppercase tracking-[0.14em] text-[#3291FF] mb-2.5">
                        Key findings
                    </h3>
                    <ul className="space-y-2 list-disc pl-6 text-[20px] text-zinc-200 leading-relaxed">
                        {data.keyFindings.map((finding, idx) => <li key={idx}>{finding}</li>)}
                    </ul>
                </div>
            )}

            {data.type === 'document_analysis' && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    {data.documentFacts?.length > 0 && (
                        <div className="rounded-xl bg-[#0e1014] border border-white/[0.07] p-5">
                            <div className="text-[16px] font-bold uppercase tracking-wider text-[#3291FF] mb-2.5 flex items-center gap-2">
                                <FileText className="w-4 h-4" /> From document
                            </div>
                            <ul className="space-y-2 text-[19px] text-zinc-300 list-disc pl-5">
                                {data.documentFacts.map((f, i) => <li key={i}>{f}</li>)}
                            </ul>
                        </div>
                    )}
                    {data.externalFindings?.length > 0 && (
                        <div className="rounded-xl bg-[#0e1014] border border-white/[0.07] p-5">
                            <div className="text-[16px] font-bold uppercase tracking-wider text-zinc-200 mb-2.5">
                                External research
                            </div>
                            <ul className="space-y-2 text-[19px] text-zinc-300 list-disc pl-5">
                                {data.externalFindings.map((f, i) => <li key={i}>{f}</li>)}
                            </ul>
                        </div>
                    )}
                    {data.assumptions?.length > 0 && (
                        <div className="rounded-xl bg-[#0e1014] border border-white/[0.07] p-5">
                            <div className="text-[16px] font-bold uppercase tracking-wider text-zinc-400 mb-2.5">
                                Interpretations &amp; assumptions
                            </div>
                            <ul className="space-y-2 text-[19px] text-zinc-400 list-disc pl-5">
                                {data.assumptions.map((f, i) => <li key={i}>{f}</li>)}
                            </ul>
                        </div>
                    )}
                </div>
            )}

            <div className="space-y-7">
                {sections.map((sec, idx) => (
                    <section key={idx} id={`sec-${data.responseId}-${idx}`} className="space-y-3">
                        <div className="flex flex-wrap items-center gap-2.5">
                            <h3 className="text-[26px] sm:text-[30px] font-semibold text-zinc-100 leading-snug tracking-tight">
                                {sec.heading}
                            </h3>
                            <EvidenceBadge type={sec.evidenceType} />
                        </div>
                        {String(sec.content || '')
                            .split(/\n{2,}/)
                            .filter((p) => p.trim())
                            .map((para, pIdx, arr) => (
                                <p key={pIdx} className="text-[20px] sm:text-[24px] text-zinc-300 leading-[1.7] max-w-none">
                                    {para.trim()}
                                    {pIdx === arr.length - 1 && (
                                        <CitationBadges citationIds={sec.citationIds} sources={sources} />
                                    )}
                                </p>
                            ))}
                        {sec.keyPoints?.length > 0 && (
                            <ul className="space-y-2 list-disc pl-7 text-[19.5px] sm:text-[23px] text-zinc-300 leading-[1.65]">
                                {sec.keyPoints.map((kp, kIdx) => <li key={kIdx}>{kp}</li>)}
                            </ul>
                        )}
                    </section>
                ))}
            </div>

            {Array.isArray(data.formulas) && data.formulas.map((f, idx) => (
                <FormulaBlock key={`fm-${idx}`} formula={f} />
            ))}

            {Array.isArray(data.timelineEvents) && data.timelineEvents.length > 0 && (
                <ResearchTimelineBlock
                    title={data.timelineTitle || 'Regulatory & Implementation Timeline'}
                    events={data.timelineEvents}
                    sources={sources}
                />
            )}

            {Array.isArray(data.charts) && data.charts.map((c, idx) => (
                <ChartBlock key={`ch-${idx}`} chart={c} />
            ))}

            {data.mermaidDiagram && <DiagramBlock rawCode={data.mermaidDiagram} />}

            {Array.isArray(data.caseStudies) && data.caseStudies.map((cs, idx) => (
                <CaseStudyCard key={`cs-${idx}`} card={cs} />
            ))}

            {Array.isArray(data.checklistGroups) && data.checklistGroups.length > 0 && (
                <div className="space-y-3.5">
                    <h3 className="text-[27px] font-semibold text-zinc-100">Actionable Compliance Checklist</h3>
                    <ChecklistView data={{ groups: data.checklistGroups }} />
                </div>
            )}

            {(() => {
                // Support dynamic { headers, rows } matrix (never hardcode Rice/MRL columns!)
                if (coverageMatrix && !Array.isArray(coverageMatrix) && Array.isArray(coverageMatrix.headers) && Array.isArray(coverageMatrix.rows) && coverageMatrix.rows.length > 0) {
                    return (
                        <TechnicalTable
                            headers={coverageMatrix.headers}
                            rows={coverageMatrix.rows}
                            caption="Research Evidence Coverage Matrix"
                        />
                    );
                }
                if (Array.isArray(coverageMatrix) && coverageMatrix.length > 0) {
                    const isMrlLegacy = coverageMatrix.some((c) => 'individualRiceMRLs' in c);
                    const headers = isMrlLegacy
                        ? ['Country', 'Framework', 'Individual Rice MRLs', 'Enforcement', 'Official Source', 'Gaps']
                        : ['Jurisdiction', 'Framework', 'Official Source', 'Gaps'];
                    const rows = coverageMatrix.map((c) =>
                        isMrlLegacy
                            ? [
                                  c.country,
                                  (c.framework || 'missing').replace(/_/g, ' '),
                                  (c.individualRiceMRLs || 'missing').replace(/_/g, ' '),
                                  (c.enforcement || 'missing').replace(/_/g, ' '),
                                  (c.officialSource || 'missing').replace(/_/g, ' '),
                                  c.gaps?.length ? c.gaps.join('; ') : 'None',
                              ]
                            : [
                                  c.country,
                                  (c.framework || 'missing').replace(/_/g, ' '),
                                  (c.officialSource || 'missing').replace(/_/g, ' '),
                                  c.gaps?.length ? c.gaps.join('; ') : 'None',
                              ],
                    );
                    return <TechnicalTable headers={headers} rows={rows} caption="Research Evidence Coverage Matrix" />;
                }
                return null;
            })()}

            {docketGroups.length > 0 && (
                <section aria-label="Docket version reconciliation" className="rounded-xl bg-[#0e1014] border border-white/[0.08] px-5 py-4 space-y-2.5">
                    <h3 className="text-[16.5px] font-bold uppercase tracking-[0.14em] text-[#3291FF]">
                        Proposed dockets &amp; version history (not operative law)
                    </h3>
                    <ul className="space-y-2.5 list-none m-0 p-0 text-[19px] text-zinc-300">
                        {docketGroups.map((g) => (
                            <li key={g.docketId} className="space-y-1">
                                <div>
                                    <span className="font-mono text-zinc-100">{g.docketId}</span>
                                    {g.pesticide ? ` · ${g.pesticide}` : ''}
                                    {g.commodity ? ` (${g.commodity})` : ''}{' '}
                                    <span className="text-zinc-500">· {g.statusSummary.replace(/_/g, ' ')}</span>
                                </div>
                                <div className="text-[17px] text-zinc-400">
                                    {g.versions.map((v, i) => (
                                        <span key={i} className="mr-3 inline-block">
                                            {v.publishedAt || 'Undated'}: <strong className="text-zinc-200">{v.value ?? 'N/A'} {v.unit || ''}</strong> ({v.legalStatus})
                                        </span>
                                    ))}
                                </div>
                            </li>
                        ))}
                    </ul>
                </section>
            )}

            {comparisonTables.map((tbl, idx) => {
                const hasRowStatus = Array.isArray(tbl.rowEvidence) && tbl.rowEvidence.length > 0;
                const statusByRow = new Map((tbl.rowEvidence || []).map((r) => [r.rowIndex, r.status]));
                const headers = hasRowStatus ? [...tbl.columns, 'Evidence'] : tbl.columns;
                const rows = tbl.rows.map((r, rIdx) =>
                    hasRowStatus ? [...r, (statusByRow.get(rIdx) || 'unverified').replace(/_/g, ' ')] : r,
                );
                return <TechnicalTable key={`cmp-${idx}`} headers={headers} rows={rows} caption={tbl.caption || 'Comparison'} />;
            })}

            {regEntries.length > 0 && (() => {
                const isAiLaw = regEntries.some((r) => r.article || r.applicableRoles || r.obligations || r.applicationDate);
                return isAiLaw ? (
                    <TechnicalTable
                        headers={['Jurisdiction', 'Legislation', 'Article / Provision', 'Applicable Roles', 'Application Date', 'Status']}
                        rows={regEntries.map((r) => [
                            r.jurisdiction || 'EU',
                            r.regulationNumber || '—',
                            r.article || '—',
                            r.applicableRoles || '—',
                            r.applicationDate || r.effectiveAt || 'Not specified',
                            (r.status || 'unknown').replace(/_/g, ' '),
                        ])}
                        caption="Legal Provisions & Implementation Schedule"
                    />
                ) : (
                    <TechnicalTable
                        headers={['Jurisdiction', 'Authority', 'Regulation', 'Limit / Unit', 'Published', 'Effective', 'Status']}
                        rows={regEntries.map((r) => [
                            r.jurisdiction || '—',
                            r.authority || '—',
                            r.regulationNumber || '—',
                            r.limit ? `${r.limit}${r.unit ? ` ${r.unit}` : ''}` : 'Not specified',
                            r.publishedAt || 'Not specified',
                            r.effectiveAt || 'Not specified',
                            (r.status || 'unknown').replace(/_/g, ' '),
                        ])}
                        caption="Regulatory Reference Schedule"
                    />
                );
            })()}

            {evidence.length > 0 && (
                <div className="rounded-xl bg-[#0e1014] border border-white/[0.07] px-5 py-3.5">
                    <button
                        type="button"
                        onClick={() => setShowEvidence((prev) => !prev)}
                        className="w-full flex items-center justify-between text-[19px] font-medium text-zinc-300 cursor-pointer"
                        aria-expanded={showEvidence}
                    >
                        <span>Claim-to-source evidence map ({evidence.length})</span>
                        {showEvidence ? <ChevronUp className="w-5 h-5 text-zinc-500" /> : <ChevronDown className="w-5 h-5 text-zinc-500" />}
                    </button>
                    {showEvidence && (
                        <ul className="mt-3.5 space-y-2.5 list-none m-0 p-0">
                            {evidence.map((ev, idx) => (
                                <li key={ev.id || idx} className="text-[19px] text-zinc-300 border-t border-white/[0.05] pt-2.5 first:border-t-0 first:pt-0">
                                    <div className="leading-relaxed">
                                        {ev.claim}
                                        <CitationBadges citationIds={ev.sourceIds} sources={sources} />
                                    </div>
                                    <div className="mt-1 text-[16.5px] font-mono text-zinc-500">
                                        {(ev.verificationStatus || 'unverified').replace(/_/g, ' ')}
                                        {ev.confidence ? ` · confidence: ${ev.confidence}` : ''}
                                        {ev.note ? ` · ${ev.note}` : ''}
                                    </div>
                                </li>
                            ))}
                        </ul>
                    )}
                </div>
            )}

            {data.recommendations?.length > 0 && (
                <div className="rounded-xl bg-[#0070F3]/[0.06] border border-[#0070F3]/25 px-5 py-4">
                    <h3 className="text-[16.5px] font-bold uppercase tracking-[0.14em] text-[#3291FF] mb-2">
                        Recommendations (separate from verified legal facts)
                    </h3>
                    <ul className="space-y-1.5 list-disc pl-6 text-[20px] text-zinc-200 leading-relaxed">
                        {data.recommendations.map((rec, i) => <li key={i}>{rec}</li>)}
                    </ul>
                </div>
            )}

            {data.conflictingEvidence?.length > 0 && (
                <div className="rounded-xl bg-[#101217] border border-white/[0.1] px-5 py-4 text-[19.5px] text-zinc-300">
                    <div className="font-semibold text-zinc-100 mb-1.5 flex items-center gap-2">
                        <AlertCircle className="w-5 h-5 text-[#3291FF]" /> Conflicting evidence
                    </div>
                    <ul className="list-disc pl-6 space-y-1.5">
                        {data.conflictingEvidence.map((c, i) => <li key={i}>{c}</li>)}
                    </ul>
                </div>
            )}

            {data.conclusion && (
                <div className="pt-4 border-t border-white/[0.07]">
                    <h3 className="text-[21px] font-semibold text-zinc-100 mb-1.5">Conclusion</h3>
                    <p className="text-[21px] text-zinc-300 leading-relaxed max-w-none">{data.conclusion}</p>
                </div>
            )}
        </div>
    );
}

const EYEBROW_LABELS = {
    research_report: 'Research Report',
    literature_review: 'Literature Review',
    document_analysis: 'Document Analysis',
    architecture: 'Architecture',
    comparison: 'Comparison',
    timeline: 'Timeline',
    checklist: 'Checklist',
    tutorial: 'Tutorial',
    data_table: 'Data Table',
    source_collection: 'Sources',
    roadmap: 'Roadmap',
    code_explanation: 'Explanation',
    simple_answer: 'Answer',
};

/**
 * Centralized frontend component registry for validated ShastraAI canonical envelopes.
 * Rejects unsupported schema versions gracefully without breaking the chat UI.
 */
export default function ResearchResponseRenderer({ data, onFollowUpClick = null }) {
    if (!data || typeof data !== 'object' || data.schemaVersion !== SUPPORTED_SCHEMA_VERSION) {
        return null;
    }

    const type = data.type;
    const isRoadmap = type === 'roadmap';
    const eyebrow = EYEBROW_LABELS[type] || 'Answer';

    let body = null;
    switch (type) {
        case 'roadmap':
            body = <StaticRoadmapBlock roadmapData={data} />;
            break;
        case 'architecture':
            body = <ArchitectureView data={data} />;
            break;
        case 'comparison':
            body = <ComparisonView data={data} />;
            break;
        case 'timeline':
            body = <TimelineView data={data} />;
            break;
        case 'checklist':
            body = <ChecklistView data={data} />;
            break;
        case 'tutorial':
            body = <TutorialView data={data} />;
            break;
        case 'data_table':
            body = data.table?.columns?.length ? (
                <TechnicalTable
                    headers={data.table.columns}
                    rows={data.table.rows || []}
                    caption={data.table.caption || data.title}
                />
            ) : null;
            break;
        case 'source_collection':
            body = (
                <div className="space-y-4">
                    {(data.sections || []).map((sec, idx) => (
                        <p key={idx} className="text-[22px] text-zinc-300 leading-relaxed max-w-none">
                            {sec.content}
                        </p>
                    ))}
                </div>
            );
            break;
        case 'research_report':
        case 'literature_review':
        case 'document_analysis':
            body = <SectionsReportView data={data} />;
            break;
        default:
            body = null;
    }

    return (
        <article className="space-y-5 font-sans text-zinc-200 w-full max-w-none">
            {/* Roadmap renders its own single unified header to prevent duplicated titles */}
            {!isRoadmap && (
                <header className="space-y-2.5">
                    <div className="flex items-center gap-2.5">
                        <span className="text-[16px] font-bold uppercase tracking-[0.14em] text-[#3291FF]">
                            {eyebrow}
                        </span>
                        {data.researchMeta?.mode === 'deep' && (
                            <span className="text-[15px] font-semibold uppercase tracking-wider text-zinc-400 bg-white/[0.04] px-2.5 py-0.5 rounded">
                                Deep Research
                            </span>
                        )}
                    </div>
                    <h2 className="text-[30px] sm:text-[39px] font-bold text-zinc-100 tracking-tight leading-snug">
                        {data.title}
                    </h2>
                    {data.summary && (
                        <p className="text-[20px] sm:text-[25px] text-zinc-300 leading-[1.7] max-w-none">
                            {data.summary}
                        </p>
                    )}
                </header>
            )}

            {body}

            {data.limitations?.length > 0 && (
                <div className="pt-4 border-t border-white/[0.06] text-[19px] text-zinc-400 leading-relaxed">
                    <strong className="text-zinc-300 font-medium">Limitations: </strong>
                    {data.limitations.join(' · ')}
                </div>
            )}

            <SourcesFooter
                sources={data.sources || []}
                defaultExpanded={type === 'source_collection'}
                researchMeta={data.researchMeta}
            />

            {onFollowUpClick && data.suggestedFollowUps?.length > 0 && (
                <div className="pt-3 flex flex-wrap gap-2.5">
                    {data.suggestedFollowUps.map((q, idx) => (
                        <button
                            key={idx}
                            type="button"
                            onClick={() => onFollowUpClick(q)}
                            className="text-left text-[18px] text-zinc-300 hover:text-zinc-100 bg-[#101217] hover:bg-white/[0.06] border border-white/[0.08] hover:border-white/[0.16] px-4 py-2 rounded-full transition-colors cursor-pointer"
                        >
                            {q}
                        </button>
                    ))}
                </div>
            )}
        </article>
    );
}
