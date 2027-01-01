import { useMemo } from 'react';
import {
    GitBranch,
    ArrowDown,
    Clock,
    Target,
    CheckCircle2,
    ShieldCheck,
    Compass,
    AlertCircle,
} from 'lucide-react';
import CopyActionButton from './CopyActionButton';
import TechnicalTable from './TechnicalTable';
import { parseMarkdownToRoadmap, roadmapToMarkdown } from '../../Roadmap/utils/markdownToRoadmap';

const PRODUCTION_AREAS = [
    { label: 'Unit testing', pattern: /\bunit\s+test/i },
    { label: 'Integration testing', pattern: /\bintegration\s+test/i },
    { label: 'End-to-end testing', pattern: /\b(?:e2e|end[\s-]to[\s-]end)\s+test|playwright|cypress/i },
    { label: 'Authentication & authorization', pattern: /\b(?:auth(?:entication|orization)?|rbac|oauth|jwt|session)\b/i },
    { label: 'Secure secrets management', pattern: /\b(?:secret|vault|kms|credential\s+rotation)/i },
    { label: 'API documentation', pattern: /\b(?:openapi|swagger|api\s+doc)/i },
    { label: 'Logging & monitoring', pattern: /\b(?:logging|monitoring|observability|metrics|cloudwatch|prometheus|grafana)\b/i },
    { label: 'Error tracking', pattern: /\b(?:error\s+track|sentry|bugsnag|rollbar)/i },
    { label: 'Database backups & recovery', pattern: /\b(?:backup|restore|point[\s-]in[\s-]time\s+recovery|disaster\s+recovery)/i },
    { label: 'Performance & load testing', pattern: /\b(?:load\s+test|performance\s+test|stress\s+test|k6|artillery|benchmark)/i },
    { label: 'CI/CD automation', pattern: /\b(?:ci\/cd|github\s+actions|gitlab\s+ci|pipeline)/i },
    { label: 'Deployment & rollback', pattern: /\b(?:rollback|blue[\s-]?green|canary\s+deploy|zero[\s-]downtime)/i },
];

function upgradePhase(ph, idx) {
    const rawMods = Array.isArray(ph.modules) && ph.modules.length > 0
        ? ph.modules
        : (Array.isArray(ph.topics) ? ph.topics : []);

    const modules = rawMods.map((mod, mIdx) => {
        const rawTopics = Array.isArray(mod.topics) && mod.topics.length > 0
            ? mod.topics
            : (Array.isArray(mod.subtopics) ? mod.subtopics : []);
        const topics = rawTopics
            .map((t, tIdx) => {
                if (typeof t === 'string') return { id: `${mod.id || `m-${idx}-${mIdx}`}-t-${tIdx}`, title: t.trim(), description: '' };
                if (!t?.title) return null;
                return { id: t.id || `${mod.id || `m-${idx}-${mIdx}`}-t-${tIdx}`, title: String(t.title).trim(), description: t.description || '' };
            })
            .filter((t) => t && t.title);

        return {
            id: mod.id || `phase-${idx + 1}-mod-${mIdx + 1}`,
            title: mod.title || `Module ${mIdx + 1}`,
            description: mod.description || '',
            topics,
            practicalExercises: Array.isArray(mod.practicalExercises) ? mod.practicalExercises.filter(Boolean) : [],
            optional: Boolean(mod.optional),
        };
    });

    const rawOut = ph.learningOutcomes && typeof ph.learningOutcomes === 'object' ? ph.learningOutcomes : {};
    const milestoneText = typeof ph.milestone === 'string'
        ? ph.milestone.trim()
        : (ph.milestone?.deliverable || ph.milestone?.title || '').trim();

    return {
        id: ph.id || `phase-${idx + 1}`,
        number: Number.isInteger(ph.number) && ph.number > 0 ? ph.number : idx + 1,
        title: ph.title || `Phase ${idx + 1}`,
        durationWeeks: typeof ph.durationWeeks === 'number' && ph.durationWeeks > 0 ? ph.durationWeeks : null,
        objective: ph.objective || '',
        learningOutcomes: {
            understand: Array.isArray(rawOut.understand) ? rawOut.understand.filter(Boolean) : [],
            canBuild: Array.isArray(rawOut.canBuild) ? rawOut.canBuild.filter(Boolean) : [],
            practicalWork: Array.isArray(rawOut.practicalWork)
                ? rawOut.practicalWork.filter(Boolean)
                : modules.flatMap((m) => m.practicalExercises),
            evaluation: rawOut.evaluation || ph.completionCriteria || '',
        },
        modules,
        milestone: milestoneText,
        completionCriteria: ph.completionCriteria || rawOut.evaluation || '',
    };
}

function computeDynamicMetrics(phases, overview) {
    const phaseCount = phases.length;
    const moduleCount = phases.reduce((s, p) => s + p.modules.length, 0);
    const topicCount = phases.reduce(
        (s, p) => s + p.modules.reduce((ms, m) => ms + (m.topics.length > 0 ? m.topics.length : 1), 0),
        0,
    );
    const milestoneCount = phases.filter((p) => Boolean(p.milestone)).length;
    const allHaveWeeks = phases.length > 0 && phases.every((p) => typeof p.durationWeeks === 'number' && p.durationWeeks > 0);
    const totalDurationWeeks = allHaveWeeks
        ? Number(phases.reduce((s, p) => s + p.durationWeeks, 0).toFixed(1))
        : (overview?.estimatedDuration?.unit === 'weeks' && typeof overview?.estimatedDuration?.value === 'number'
            ? overview.estimatedDuration.value
            : null);
    const weekly = typeof overview?.weeklyCommitmentHours === 'number' && overview.weeklyCommitmentHours > 0
        ? overview.weeklyCommitmentHours
        : null;
    const totalEstimatedHours = totalDurationWeeks !== null && weekly !== null
        ? Math.round(totalDurationWeeks * weekly)
        : null;

    return { phaseCount, moduleCount, topicCount, milestoneCount, totalDurationWeeks, weeklyCommitmentHours: weekly, totalEstimatedHours };
}

function computeReadiness(title, summary, phases, supplied) {
    if (supplied && Array.isArray(supplied.covered) && Array.isArray(supplied.missing)) return supplied;
    const isProductionClaimed = /\b(?:production[\s-]ready|production[\s-]grade|production[\s-]oriented)\b/i.test(`${title} ${summary}`);
    if (!isProductionClaimed) return null;
    const corpus = [
        title,
        summary,
        ...phases.flatMap((p) => [
            p.title,
            p.objective,
            p.milestone,
            p.completionCriteria,
            ...p.modules.flatMap((m) => [m.title, m.description, ...m.topics.map((t) => t.title), ...m.practicalExercises]),
        ]),
    ].join(' ');
    const covered = [];
    const missing = [];
    for (const area of PRODUCTION_AREAS) {
        if (area.pattern.test(corpus)) covered.push(area.label);
        else missing.push(area.label);
    }
    return {
        isProductionClaimed: true,
        totalAreas: PRODUCTION_AREAS.length,
        covered,
        missing,
        coveragePercent: Math.round((covered.length / PRODUCTION_AREAS.length) * 100),
    };
}

function canonicalRoadmapToMarkdown(data) {
    const lines = [`# ${data.title}`];
    if (data.summary) lines.push('', data.summary);
    const m = data.metrics;
    const metaParts = [
        `${m.phaseCount} phases`,
        `${m.moduleCount} modules`,
        `${m.topicCount} topics`,
        `${m.milestoneCount} milestones`,
        m.totalDurationWeeks ? `${m.totalDurationWeeks} weeks` : null,
        m.totalEstimatedHours ? `${m.totalEstimatedHours} hrs` : null,
    ].filter(Boolean);
    lines.push('', `**Overview:** ${metaParts.join(' · ')}`);
    for (const ph of data.phases) {
        lines.push('', `## Phase ${ph.number}: ${ph.title}${ph.durationWeeks ? ` (${ph.durationWeeks} weeks)` : ''}`);
        if (ph.objective) lines.push(ph.objective);
        for (const mod of ph.modules) {
            lines.push(`- **${mod.title}:** ${mod.description}`);
            for (const t of mod.topics) lines.push(`  - ${t.title}`);
            for (const ex of mod.practicalExercises) lines.push(`  - Exercise: ${ex}`);
        }
        if (ph.milestone) lines.push(`**Milestone:** ${ph.milestone}`);
    }
    if (data.summaryTable?.rows?.length) {
        lines.push('', '## Schedule & Milestone Summary', '');
        lines.push(`| ${data.summaryTable.columns.join(' | ')} |`);
        lines.push(`| ${data.summaryTable.columns.map(() => '---').join(' | ')} |`);
        for (const row of data.summaryTable.rows) lines.push(`| ${row.join(' | ')} |`);
    }
    return lines.join('\n').trim();
}

/**
 * Clean, static, zero-zoom roadmap renderer for ShastraAI.
 * Single canonical source of truth for header counters, sequential phases,
 * modules & learning topics, learning outcomes, summary table, production-readiness
 * coverage audit, and final outcome section.
 * Automatically upgrades legacy saved { topics, subtopics } payloads accurately.
 */
export default function StaticRoadmapBlock({ roadmapData = null, markdownData = null }) {
    const viewModel = useMemo(() => {
        if (roadmapData && Array.isArray(roadmapData.phases) && roadmapData.phases.length > 0) {
            const title = roadmapData.title || 'Roadmap';
            const summary = roadmapData.summary || '';
            const overview = roadmapData.overview || null;
            const phases = roadmapData.phases.map(upgradePhase);
            const metrics = computeDynamicMetrics(phases, overview);
            const readiness = computeReadiness(title, summary, phases, roadmapData.productionReadiness);

            const summaryTable = {
                columns: ['Phase', 'Focus Area', 'Duration', 'Modules', 'Practical Deliverable'],
                rows: phases.map((ph) => [
                    `Phase ${ph.number}`,
                    ph.title,
                    ph.durationWeeks ? `${ph.durationWeeks} ${ph.durationWeeks === 1 ? 'wk' : 'wks'}` : 'Flexible',
                    ph.modules.map((m) => m.title).join(', ') || '—',
                    ph.milestone || '—',
                ]),
            };

            const rawOut = roadmapData.finalOutcome && typeof roadmapData.finalOutcome === 'object' ? roadmapData.finalOutcome : {};
            const remaining = Array.isArray(rawOut.remainingSkills) ? [...rawOut.remainingSkills] : [];
            if (readiness?.isProductionClaimed && readiness.missing?.length) {
                for (const area of readiness.missing) {
                    if (!remaining.some((r) => r.toLowerCase().includes(area.toLowerCase()))) remaining.push(area);
                }
            }
            const finalOutcome = {
                skillsAcquired: Array.isArray(rawOut.skillsAcquired) && rawOut.skillsAcquired.length
                    ? rawOut.skillsAcquired
                    : phases.map((p) => p.title),
                technologiesCovered: Array.isArray(rawOut.technologiesCovered) ? rawOut.technologiesCovered : [],
                projectsCompleted: Array.isArray(rawOut.projectsCompleted) && rawOut.projectsCompleted.length
                    ? rawOut.projectsCompleted
                    : phases.map((p) => p.milestone).filter(Boolean),
                deploymentExperience: Array.isArray(rawOut.deploymentExperience) ? rawOut.deploymentExperience : [],
                remainingSkills: remaining,
                nextDirection: Array.isArray(rawOut.nextDirection) ? rawOut.nextDirection : [],
            };

            const model = { title, summary, overview, metrics, phases, summaryTable, readiness, finalOutcome };
            model.markdown = canonicalRoadmapToMarkdown(model);
            return model;
        }

        if (markdownData) {
            const parsed = parseMarkdownToRoadmap(markdownData);
            const phases = (parsed.stages || []).map((s, i) =>
                upgradePhase(
                    {
                        id: `phase-${i + 1}`,
                        number: i + 1,
                        title: s.title,
                        objective: s.description || '',
                        modules: (s.topics || []).map((t, ti) => ({
                            id: `mod-${i + 1}-${ti + 1}`,
                            title: t.title,
                            description: t.description || '',
                            topics: (t.subtopics || []).map((sub) => (typeof sub === 'string' ? sub : sub.title)),
                        })),
                        milestone: '',
                    },
                    i,
                ),
            );
            const metrics = computeDynamicMetrics(phases, null);
            return {
                title: parsed.title || 'Roadmap',
                summary: parsed.subtitle || '',
                overview: null,
                metrics,
                phases,
                summaryTable: null,
                readiness: null,
                finalOutcome: null,
                markdown: roadmapToMarkdown(parsed),
            };
        }

        return null;
    }, [roadmapData, markdownData]);

    if (!viewModel || viewModel.phases.length === 0) {
        return (
            <div className="my-4 rounded-2xl bg-[#0b0c0f] border border-white/[0.08] px-5 py-6 text-center text-xs text-zinc-500">
                No roadmap steps detected yet.
            </div>
        );
    }

    const { title, summary, overview, metrics, phases, summaryTable, readiness, finalOutcome, markdown } = viewModel;
    const hideDupSingleTitle =
        phases.length === 1 && phases[0].title?.trim().toLowerCase() === title?.trim().toLowerCase();

    const hasOutcomeContent =
        finalOutcome &&
        (finalOutcome.skillsAcquired.length > 0 ||
            finalOutcome.technologiesCovered.length > 0 ||
            finalOutcome.projectsCompleted.length > 0 ||
            finalOutcome.remainingSkills.length > 0 ||
            finalOutcome.nextDirection.length > 0);

    return (
        <div className="my-4 space-y-5 font-sans">
            <section aria-label={title} className="rounded-2xl overflow-hidden bg-[#0b0c0f] border border-white/[0.08]">
                {/* Header with exact dynamic counters */}
                <header className="flex flex-wrap items-start justify-between gap-3 px-5 py-4 bg-[#0e1014] border-b border-white/[0.07]">
                    <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 mb-2">
                            <span className="inline-flex items-center gap-2 text-[16px] font-bold uppercase tracking-[0.14em] text-[#3291FF]">
                                <GitBranch className="w-4 h-4 shrink-0" aria-hidden="true" />
                                <span>Roadmap</span>
                            </span>
                            <span className="text-[16.5px] font-mono text-zinc-400 tabular-nums">
                                {metrics.phaseCount} {metrics.phaseCount === 1 ? 'phase' : 'phases'}
                                {' · '}
                                {metrics.moduleCount} {metrics.moduleCount === 1 ? 'module' : 'modules'}
                                {' · '}
                                {metrics.topicCount} {metrics.topicCount === 1 ? 'topic' : 'topics'}
                                {metrics.milestoneCount > 0 ? ` · ${metrics.milestoneCount} ${metrics.milestoneCount === 1 ? 'milestone' : 'milestones'}` : ''}
                            </span>
                        </div>

                        <h2 className="text-[28px] sm:text-[31.5px] font-semibold text-zinc-100 tracking-tight leading-snug">
                            {title}
                        </h2>

                        {summary && (
                            <p className="mt-2 text-[20px] text-zinc-300 leading-relaxed max-w-none">
                                {summary}
                            </p>
                        )}

                        {(metrics.totalDurationWeeks || metrics.weeklyCommitmentHours || metrics.totalEstimatedHours || overview?.level || overview?.prerequisites?.length > 0) && (
                            <div className="mt-3.5 flex flex-wrap items-center gap-x-5 gap-y-2 text-[18px] text-zinc-400">
                                {metrics.totalDurationWeeks && (
                                    <span className="inline-flex items-center gap-2 tabular-nums">
                                        <Clock className="w-[18px] h-[18px] text-[#3291FF]" aria-hidden="true" />
                                        <strong className="text-zinc-200 font-medium">{metrics.totalDurationWeeks} weeks</strong>
                                    </span>
                                )}
                                {metrics.weeklyCommitmentHours && (
                                    <span className="tabular-nums">
                                        <strong className="text-zinc-200 font-medium">{metrics.weeklyCommitmentHours} hrs</strong>/week
                                        {overview?.weeklyHoursIsAssumed && <span className="text-zinc-500"> (assumed)</span>}
                                    </span>
                                )}
                                {metrics.totalEstimatedHours && (
                                    <span className="tabular-nums">
                                        <strong className="text-zinc-200 font-medium">~{metrics.totalEstimatedHours} hrs</strong> total
                                    </span>
                                )}
                                {overview?.level && (
                                    <span className="capitalize">
                                        Level: <strong className="text-zinc-200 font-medium">{overview.level}</strong>
                                        {overview?.levelIsAssumed && <span className="text-zinc-500 normal-case"> (assumed)</span>}
                                    </span>
                                )}
                                {overview?.prerequisites?.length > 0 && (
                                    <span className="max-w-full">
                                        Prerequisites{overview?.prerequisitesAreAssumed ? ' (assumed)' : ''}: <span className="text-zinc-300">{overview.prerequisites.join(', ')}</span>
                                    </span>
                                )}
                            </div>
                        )}
                    </div>

                    {markdown && (
                        <CopyActionButton
                            text={markdown}
                            label="Copy"
                            copiedLabel="Copied"
                            ariaLabel="Copy roadmap as Markdown"
                        />
                    )}
                </header>

                {/* Sequential Phases Spine */}
                <ol className="px-4 sm:px-5 py-5 m-0 list-none flex flex-col">
                    {phases.map((phase, pIdx) => {
                        const isLast = pIdx === phases.length - 1;
                        const num = String(phase.number).padStart(2, '0');
                        const out = phase.learningOutcomes;
                        const hasOutcomes =
                            out.understand.length > 0 ||
                            out.canBuild.length > 0 ||
                            out.practicalWork.length > 0 ||
                            Boolean(out.evaluation);

                        return (
                            <li key={phase.id} className="flex gap-3.5 sm:gap-4 items-stretch">
                                <div className="flex flex-col items-center w-9 sm:w-10 shrink-0">
                                    <span
                                        aria-hidden="true"
                                        className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-[#0070F3]/10 border border-[#0070F3]/40 text-[#3291FF] text-[16.5px] font-bold tabular-nums flex items-center justify-center shrink-0"
                                    >
                                        {num}
                                    </span>
                                    {!isLast && (
                                        <div aria-hidden="true" className="flex-1 flex flex-col items-center py-1.5 min-h-[20px]">
                                            <span className="w-px flex-1 bg-white/[0.1]" />
                                            <ArrowDown className="w-4 h-4 text-zinc-600 -mt-0.5 shrink-0" />
                                        </div>
                                    )}
                                </div>

                                <div className={`flex-1 min-w-0 ${isLast ? '' : 'pb-7'}`}>
                                    {!hideDupSingleTitle && (
                                        <div className="pt-0.5 mb-3 flex flex-wrap items-baseline justify-between gap-2">
                                            <div className="min-w-0">
                                                <span className="block text-[15px] font-bold uppercase tracking-[0.14em] text-[#3291FF] leading-none mb-1.5">
                                                    Phase {phase.number}
                                                </span>
                                                <h3 className="text-[22.5px] font-semibold text-zinc-100 leading-snug">
                                                    {phase.title}
                                                </h3>
                                            </div>
                                            {phase.durationWeeks && (
                                                <span className="text-[16.5px] font-mono text-zinc-400 bg-white/[0.04] border border-white/[0.06] px-2.5 py-0.5 rounded tabular-nums shrink-0">
                                                    {phase.durationWeeks} {phase.durationWeeks === 1 ? 'week' : 'weeks'}
                                                </span>
                                            )}
                                        </div>
                                    )}

                                    {phase.objective && (
                                        <p className="mb-3.5 text-[19.5px] text-zinc-400 leading-relaxed max-w-none">
                                            {phase.objective}
                                        </p>
                                    )}

                                    {/* Modules inside this phase */}
                                    {phase.modules.length > 0 && (
                                        <div className={`grid gap-3 ${phase.modules.length === 1 ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2'}`}>
                                            {phase.modules.map((mod) => (
                                                <article
                                                    key={mod.id}
                                                    className="rounded-xl bg-[#101217] border border-white/[0.07] px-5 py-4"
                                                >
                                                    <div className="flex items-start justify-between gap-2">
                                                        <div className="min-w-0">
                                                            <span className="block text-[14px] font-semibold uppercase tracking-[0.12em] text-zinc-500 mb-1">
                                                                Module
                                                            </span>
                                                            <h4 className="text-[20px] font-semibold text-zinc-100 leading-snug">
                                                                {mod.title}
                                                            </h4>
                                                        </div>
                                                        {mod.topics.length > 0 && (
                                                            <span className="text-[15px] font-mono text-zinc-500 shrink-0 tabular-nums">
                                                                {mod.topics.length} {mod.topics.length === 1 ? 'topic' : 'topics'}
                                                            </span>
                                                        )}
                                                    </div>

                                                    {mod.description && (
                                                        <p className="mt-2 text-[19px] text-zinc-400 leading-relaxed">
                                                            {mod.description}
                                                        </p>
                                                    )}

                                                    {mod.topics.length > 0 && (
                                                        <ul className="mt-3 list-none p-0 flex flex-wrap gap-2">
                                                            {mod.topics.map((t) => (
                                                                <li
                                                                    key={t.id}
                                                                    className="text-[16.5px] text-zinc-300 bg-white/[0.03] border border-white/[0.06] px-2.5 py-1 rounded-md leading-snug"
                                                                >
                                                                    {t.title}
                                                                </li>
                                                            ))}
                                                        </ul>
                                                    )}

                                                    {mod.practicalExercises.length > 0 && (
                                                        <div className="mt-3 pt-2.5 border-t border-white/[0.05]">
                                                            <span className="text-[15px] font-semibold uppercase tracking-wider text-zinc-500">
                                                                Practical Work
                                                            </span>
                                                            <ul className="mt-1.5 space-y-1 list-disc pl-5 text-[18px] text-zinc-400">
                                                                {mod.practicalExercises.map((ex, eIdx) => (
                                                                    <li key={eIdx}>{ex}</li>
                                                                ))}
                                                            </ul>
                                                        </div>
                                                    )}
                                                </article>
                                            ))}
                                        </div>
                                    )}

                                    {/* Learning Outcomes (Understand / Build / Practical / Evaluation) */}
                                    {hasOutcomes && (
                                        <div className="mt-3 px-4 py-3.5 rounded-xl bg-white/[0.02] border border-white/[0.05] grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2.5 text-[18px] text-zinc-400">
                                            {out.understand.length > 0 && (
                                                <div>
                                                    <strong className="text-zinc-300 font-medium">Understand: </strong>
                                                    {out.understand.join('; ')}
                                                </div>
                                            )}
                                            {out.canBuild.length > 0 && (
                                                <div>
                                                    <strong className="text-zinc-300 font-medium">Can build: </strong>
                                                    {out.canBuild.join('; ')}
                                                </div>
                                            )}
                                            {out.practicalWork.length > 0 && (
                                                <div>
                                                    <strong className="text-zinc-300 font-medium">Practical work: </strong>
                                                    {out.practicalWork.join('; ')}
                                                </div>
                                            )}
                                            {out.evaluation && (
                                                <div>
                                                    <strong className="text-zinc-300 font-medium">Evaluation: </strong>
                                                    {out.evaluation}
                                                </div>
                                            )}
                                        </div>
                                    )}

                                    {/* Measurable Milestone */}
                                    {phase.milestone && (
                                        <div className="mt-3 flex items-start gap-2.5 text-[19px] text-zinc-300 px-4 py-3 rounded-lg bg-white/[0.025] border border-white/[0.06]">
                                            <Target className="w-5 h-5 text-[#3291FF] shrink-0 mt-1" aria-hidden="true" />
                                            <span>
                                                <strong className="text-zinc-200 font-medium">Milestone:</strong> {phase.milestone}
                                            </span>
                                        </div>
                                    )}
                                </div>
                            </li>
                        );
                    })}
                </ol>
            </section>

            {/* Derived Schedule & Milestone Summary Table — always 100% consistent with phases[] */}
            {summaryTable?.rows?.length > 0 && (
                <TechnicalTable
                    headers={summaryTable.columns}
                    rows={summaryTable.rows}
                    caption="Schedule & Milestone Summary"
                />
            )}

            {/* Honest Production-Readiness Coverage Audit */}
            {readiness && (
                <section
                    aria-label="Production-readiness coverage"
                    className="rounded-2xl bg-[#0b0c0f] border border-white/[0.08] px-5 py-4"
                >
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                        <div className="flex items-center gap-2.5">
                            {readiness.missing.length === 0 ? (
                                <ShieldCheck className="w-5 h-5 text-[#3291FF]" aria-hidden="true" />
                            ) : (
                                <AlertCircle className="w-5 h-5 text-[#3291FF]" aria-hidden="true" />
                            )}
                            <h3 className="text-[20px] font-semibold text-zinc-100">
                                Production-readiness coverage
                            </h3>
                        </div>
                        <span className="text-[16.5px] font-mono text-[#3291FF] tabular-nums">
                            {readiness.covered.length}/{readiness.totalAreas} covered
                            {readiness.partial?.length > 0 ? ` · ${readiness.partial.length} partial` : ''}
                            {` (${readiness.coveragePercent}%)`}
                        </span>
                    </div>
                    {readiness.covered.length > 0 && (
                        <p className="text-[19px] text-zinc-300 leading-relaxed">
                            <strong className="text-zinc-200 font-medium">Covered (taught &amp; practiced): </strong>
                            {readiness.covered.join(' · ')}
                        </p>
                    )}
                    {readiness.partial?.length > 0 && (
                        <p className="mt-2 text-[19px] text-zinc-300 leading-relaxed">
                            <strong className="text-zinc-200 font-medium">Partially covered (needs practice or assessment): </strong>
                            {readiness.partial.join(' · ')}
                        </p>
                    )}
                    {readiness.missing.length > 0 && (
                        <p className="mt-2 text-[19px] text-zinc-400 leading-relaxed">
                            <strong className="text-zinc-300 font-medium">Not covered: </strong>
                            {readiness.missing.join(' · ')}
                        </p>
                    )}
                </section>
            )}

            {/* Final Outcome Section */}
            {hasOutcomeContent && (
                <section
                    aria-label="Final outcome"
                    className="rounded-2xl bg-[#0b0c0f] border border-white/[0.08] px-6 py-5 space-y-4"
                >
                    <div className="flex items-center gap-2.5">
                        <Compass className="w-5 h-5 text-[#3291FF]" aria-hidden="true" />
                        <h3 className="text-[21px] font-semibold text-zinc-100">Final outcome</h3>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 text-[19px] text-zinc-300">
                        {finalOutcome.skillsAcquired.length > 0 && (
                            <div>
                                <div className="text-[16px] font-bold uppercase tracking-wider text-zinc-400 mb-2">
                                    Skills acquired
                                </div>
                                <ul className="space-y-1.5 list-none p-0 m-0">
                                    {finalOutcome.skillsAcquired.map((s, i) => (
                                        <li key={i} className="flex items-start gap-2">
                                            <CheckCircle2 className="w-[18px] h-[18px] text-[#3291FF] shrink-0 mt-1" aria-hidden="true" />
                                            <span>{s}</span>
                                        </li>
                                    ))}
                                </ul>
                            </div>
                        )}
                        {finalOutcome.projectsCompleted.length > 0 && (
                            <div>
                                <div className="text-[16px] font-bold uppercase tracking-wider text-zinc-400 mb-2">
                                    Projects completed ({finalOutcome.projectsCompleted.length})
                                </div>
                                <ul className="space-y-1.5 list-disc pl-5 text-zinc-300">
                                    {finalOutcome.projectsCompleted.map((p, i) => <li key={i}>{p}</li>)}
                                </ul>
                            </div>
                        )}
                        {finalOutcome.technologiesCovered.length > 0 && (
                            <div>
                                <div className="text-[16px] font-bold uppercase tracking-wider text-zinc-400 mb-2">
                                    Technologies covered
                                </div>
                                <div className="flex flex-wrap gap-2">
                                    {finalOutcome.technologiesCovered.map((tech, i) => (
                                        <span key={i} className="text-[16.5px] text-zinc-200 bg-white/[0.04] border border-white/[0.07] px-2.5 py-1 rounded-md">
                                            {tech}
                                        </span>
                                    ))}
                                </div>
                            </div>
                        )}
                        {finalOutcome.deploymentExperience.length > 0 && (
                            <div>
                                <div className="text-[16px] font-bold uppercase tracking-wider text-zinc-400 mb-2">
                                    Deployment experience
                                </div>
                                <p className="text-zinc-300 leading-relaxed">{finalOutcome.deploymentExperience.join(' · ')}</p>
                            </div>
                        )}
                        {finalOutcome.remainingSkills.length > 0 && (
                            <div>
                                <div className="text-[16px] font-bold uppercase tracking-wider text-zinc-400 mb-2">
                                    Remaining skills to develop
                                </div>
                                <p className="text-zinc-400 leading-relaxed">{finalOutcome.remainingSkills.join(' · ')}</p>
                            </div>
                        )}
                        {finalOutcome.nextDirection.length > 0 && (
                            <div>
                                <div className="text-[16px] font-bold uppercase tracking-wider text-zinc-400 mb-2">
                                    Suggested next direction
                                </div>
                                <p className="text-zinc-300 leading-relaxed">{finalOutcome.nextDirection.join(' · ')}</p>
                            </div>
                        )}
                    </div>
                </section>
            )}
        </div>
    );
}
