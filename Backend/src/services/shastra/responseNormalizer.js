const {
    SCHEMA_VERSION,
    RESPONSE_TYPE_SET,
    PRODUCTION_READINESS_AREAS,
    isSafeHttpUrl,
    generateResponseId,
    computeRoadmapMetrics,
} = require("./responseSchemas");

function stripInlineFormatting(text) {
    if (text == null) return "";
    return String(text)
        .replace(/`([^`]+)`/g, "$1")
        .replace(/\*\*([^*]+)\*\*/g, "$1")
        .replace(/__([^_]+)__/g, "$1")
        .replace(/\s+/g, " ")
        .trim();
}

function canonicalizeUrl(rawUrl) {
    if (!isSafeHttpUrl(rawUrl)) return null;
    try {
        const u = new URL(rawUrl.trim());
        u.hash = "";
        for (const key of Array.from(u.searchParams.keys())) {
            if (/^(utm_|fbclid|gclid|ref|source)/i.test(key)) {
                u.searchParams.delete(key);
            }
        }
        if (u.pathname.length > 1 && u.pathname.endsWith("/")) {
            u.pathname = u.pathname.slice(0, -1);
        }
        return u.toString();
    } catch {
        return null;
    }
}

function extractDomain(rawUrl) {
    try {
        return new URL(rawUrl).hostname.replace(/^www\./, "").toLowerCase();
    } catch {
        return "";
    }
}

function deduplicateSources(sources = []) {
    const seenUrls = new Set();
    const out = [];
    let counter = 1;

    for (const src of Array.isArray(sources) ? sources : []) {
        if (!src || typeof src !== "object") continue;
        const isUserDoc = src.sourceType === "user_document";
        const canonUrl = isUserDoc ? null : canonicalizeUrl(src.url);
        if (!isUserDoc && !canonUrl) continue;
        if (canonUrl && seenUrls.has(canonUrl)) continue;
        if (canonUrl) seenUrls.add(canonUrl);

        out.push({
            id: typeof src.id === "string" && src.id.trim() ? src.id.trim() : `source-${counter}`,
            title: stripInlineFormatting(src.title || src.domain || "Source"),
            url: isUserDoc ? null : canonUrl,
            domain: isUserDoc ? "uploaded-document" : (src.domain || extractDomain(canonUrl)),
            snippet: typeof src.snippet === "string" ? src.snippet.trim().slice(0, 600) : "",
            relevantExtracts: Array.isArray(src.relevantExtracts)
                ? src.relevantExtracts.map((x) => String(x).trim().slice(0, 480)).filter(Boolean).slice(0, 4)
                : [],
            publishedAt: src.publishedAt || null,
            effectiveAt: src.effectiveAt || null,
            retrievedAt: src.retrievedAt || new Date().toISOString(),
            accessedAt: src.accessedAt || (src.retrievedAt ? String(src.retrievedAt).slice(0, 10) : new Date().toISOString().slice(0, 10)),
            retrievalStatus: src.retrievalStatus || (isUserDoc ? "success" : "success"),
            sourceType: src.sourceType || (isUserDoc ? "user_document" : "web_page"),
            authorityLevel: src.authorityLevel || (isUserDoc ? "tier_1" : "tier_4"),
            authorityLabel: src.authorityLabel || null,
            isPrimary: Boolean(src.isPrimary),
            authority: typeof src.authority === "number" ? src.authority : 0.5,
            claimsSupported: Array.isArray(src.claimsSupported) ? src.claimsSupported : [],
            regulationNumber: src.regulationNumber || null,
            documentStatus: src.documentStatus || "unknown",
            publisher: src.publisher || null,
            country: src.country || null,
            documentType: src.documentType || null,
            documentTypeLabel: src.documentTypeLabel || null,
            legalStatus: src.legalStatus || "unknown",
            isOperative: Boolean(src.isOperative),
            isFrameworkOnly: Boolean(src.isFrameworkOnly),
            relevanceLabel: src.relevanceLabel || null,
            relevanceScores: src.relevanceScores || null,
            commodityRelevance: src.commodityRelevance || null,
            docketIds: Array.isArray(src.docketIds) ? src.docketIds : [],
            docketCheck: src.docketCheck || null,
            extractedEntries: Array.isArray(src.extractedEntries) ? src.extractedEntries : [],
            frAnalysis: src.frAnalysis || null,
            isOutdated: Boolean(src.isOutdated),
            supersedesNote: src.supersedesNote || null,
        });
        counter += 1;
    }
    return out;
}

/**
 * Computes consistent duration for sequential or parallel roadmap phases.
 * Never invents a total when phase durations are incomplete.
 */
function computeRoadmapDuration(phases = []) {
    if (!Array.isArray(phases) || phases.length === 0) return null;
    const allHaveWeeks = phases.every(
        (ph) => typeof ph.durationWeeks === "number" && Number.isFinite(ph.durationWeeks) && ph.durationWeeks > 0,
    );
    if (!allHaveWeeks) return null;

    const hasDependencies = phases.some(
        (ph) => Array.isArray(ph.dependsOn) && ph.dependsOn.length > 0,
    );
    const hasParallelGroups = phases.some((ph) => Boolean(ph.parallelGroup));

    if (!hasDependencies && !hasParallelGroups) {
        const total = phases.reduce((sum, ph) => sum + ph.durationWeeks, 0);
        return { value: Number(total.toFixed(1)), unit: "weeks", mode: "sequential" };
    }

    if (hasParallelGroups) {
        const groupMax = new Map();
        let sequentialSum = 0;
        for (const ph of phases) {
            if (ph.parallelGroup) {
                const prev = groupMax.get(ph.parallelGroup) || 0;
                groupMax.set(ph.parallelGroup, Math.max(prev, ph.durationWeeks));
            } else {
                sequentialSum += ph.durationWeeks;
            }
        }
        const parallelSum = Array.from(groupMax.values()).reduce((a, b) => a + b, 0);
        return { value: Number((sequentialSum + parallelSum).toFixed(1)), unit: "weeks", mode: "parallel_grouped" };
    }

    // Critical-path calculation for DAG dependencies
    const byId = new Map(phases.map((p) => [p.id, p]));
    const memo = new Map();
    const visiting = new Set();

    function longestTo(id) {
        if (memo.has(id)) return memo.get(id);
        if (visiting.has(id)) return 0; // guard against cycle (caught by validator)
        visiting.add(id);
        const node = byId.get(id);
        if (!node) return 0;
        const deps = Array.isArray(node.dependsOn) ? node.dependsOn : [];
        const maxDep = deps.length > 0 ? Math.max(...deps.map(longestTo)) : 0;
        const dist = maxDep + node.durationWeeks;
        visiting.delete(id);
        memo.set(id, dist);
        return dist;
    }

    const critical = Math.max(...phases.map((p) => longestTo(p.id)));
    return { value: Number(critical.toFixed(1)), unit: "weeks", mode: "dependency_critical_path" };
}

/**
 * Evidence-backed production-readiness coverage registry.
 * ONLY inspects actual curriculum phases (modules, topics, practicalExercises, milestones, evaluation).
 * Intro text, summary, and finalOutcome checklists CANNOT inflate coverage.
 *
 * Status rules:
 * - "covered": explicitly taught in module/topic AND backed by practical work / milestone / assessment criteria.
 * - "partially_covered": taught OR exercised/assessed, but NOT both.
 * - "not_covered": absent from curriculum phases.
 */
function auditProductionReadiness(roadmapTitle, summary, phases) {
    const isProductionClaimed = /\b(?:production[\s-]ready|production[\s-]grade|production[\s-]oriented)\b/i.test(
        `${roadmapTitle} ${summary}`,
    );

    const registry = [];
    const covered = [];
    const partial = [];
    const missing = [];

    for (const area of PRODUCTION_READINESS_AREAS) {
        let taughtMatch = null;
        let practiceMatch = null;

        for (const ph of phases) {
            const milestoneText = typeof ph.milestone === "string" ? ph.milestone : "";
            const evalText = ph.learningOutcomes?.evaluation || ph.completionCriteria || "";
            const phasePracticeText = [
                milestoneText,
                evalText,
                ...(ph.learningOutcomes?.practicalWork || []),
                ...(ph.modules || []).flatMap((m) => m.practicalExercises || []),
            ]
                .filter(Boolean)
                .join(" ");

            if (!practiceMatch && area.pattern.test(phasePracticeText)) {
                practiceMatch = {
                    phaseId: ph.id,
                    phaseNumber: ph.number,
                    practicalAssignment: milestoneText || (ph.learningOutcomes?.practicalWork || [])[0] || "",
                    assessmentCriteria: evalText,
                };
            }

            for (const mod of ph.modules || []) {
                const matchedTopics = (mod.topics || [])
                    .filter((t) => area.pattern.test(`${t.title || ""} ${t.description || ""}`))
                    .map((t) => t.title);
                const modMatches = area.pattern.test(`${mod.title || ""} ${mod.description || ""}`);
                if (!taughtMatch && (matchedTopics.length > 0 || modMatches)) {
                    taughtMatch = {
                        phaseId: ph.id,
                        phaseNumber: ph.number,
                        moduleId: mod.id,
                        moduleTitle: mod.title,
                        topics: matchedTopics.length > 0 ? matchedTopics : [mod.title],
                        modExercises: (mod.practicalExercises || []).filter((ex) => area.pattern.test(ex)),
                    };
                }
            }
        }

        let status = "not_covered";
        if (taughtMatch && (practiceMatch || taughtMatch.modExercises.length > 0)) {
            status = "covered";
            covered.push(area.label);
        } else if (taughtMatch || practiceMatch) {
            status = "partially_covered";
            partial.push(area.label);
        } else {
            missing.push(area.label);
        }

        registry.push({
            key: area.key,
            label: area.label,
            status,
            phaseId: taughtMatch?.phaseId || practiceMatch?.phaseId || null,
            phaseNumber: taughtMatch?.phaseNumber || practiceMatch?.phaseNumber || null,
            moduleId: taughtMatch?.moduleId || null,
            moduleTitle: taughtMatch?.moduleTitle || null,
            topics: taughtMatch?.topics || [],
            practicalAssignment: taughtMatch?.modExercises?.[0] || practiceMatch?.practicalAssignment || null,
            assessmentCriteria: practiceMatch?.assessmentCriteria || null,
        });
    }

    const coveragePercent = Math.round((covered.length / PRODUCTION_READINESS_AREAS.length) * 100);
    return {
        isProductionClaimed,
        totalAreas: PRODUCTION_READINESS_AREAS.length,
        coveredCount: covered.length,
        partialCount: partial.length,
        notCoveredCount: missing.length,
        covered,
        partial,
        missing,
        coveragePercent,
        registry,
    };
}

function normalizeRoadmap(raw, warnings, userConstraints = null) {
    const phases = Array.isArray(raw.phases) ? raw.phases : [];
    const normalizedPhases = phases.map((ph, idx) => {
        const phaseId = typeof ph.id === "string" && ph.id.trim() ? ph.id.trim() : `phase-${idx + 1}`;
        const rawTitle = stripInlineFormatting(ph.title || `Phase ${idx + 1}`);
        const cleanTitle = rawTitle.replace(/^(?:phase|stage)\s*0?\d+\s*[:–—-]\s*/i, "").trim() || rawTitle;

        // Upgrade legacy phase.topics[] -> canonical phase.modules[] cleanly
        const rawModules = Array.isArray(ph.modules) && ph.modules.length > 0
            ? ph.modules
            : (Array.isArray(ph.topics) ? ph.topics : []);

        const modules = rawModules.map((mod, mIdx) => {
            const mId = typeof mod.id === "string" && mod.id.trim() ? mod.id.trim() : `${phaseId}-module-${mIdx + 1}`;
            const mTitle = stripInlineFormatting(mod.title || `Module ${mIdx + 1}`);
            const rawNested = Array.isArray(mod.topics) && mod.topics.length > 0
                ? mod.topics
                : (Array.isArray(mod.subtopics) ? mod.subtopics : []);
            const learningTopics = rawNested
                .map((t, tIdx) => {
                    if (typeof t === "string") {
                        const clean = stripInlineFormatting(t);
                        return clean ? { id: `${mId}-topic-${tIdx + 1}`, title: clean, description: "" } : null;
                    }
                    const clean = stripInlineFormatting(t?.title || "");
                    if (!clean) return null;
                    return {
                        id: typeof t.id === "string" && t.id.trim() ? t.id.trim() : `${mId}-topic-${tIdx + 1}`,
                        title: clean,
                        description: typeof t.description === "string" ? t.description.trim() : "",
                    };
                })
                .filter(Boolean);

            const practicalExercises = Array.isArray(mod.practicalExercises)
                ? mod.practicalExercises.map((ex) => stripInlineFormatting(ex)).filter(Boolean)
                : [];

            return {
                id: mId,
                title: mTitle,
                description: typeof mod.description === "string" ? mod.description.trim() : "",
                topics: learningTopics,
                practicalExercises,
                optional: Boolean(mod.optional),
            };
        });

        const rawOutcomes = ph.learningOutcomes && typeof ph.learningOutcomes === "object" ? ph.learningOutcomes : {};
        const understand = Array.isArray(rawOutcomes.understand)
            ? rawOutcomes.understand.map((x) => stripInlineFormatting(x)).filter(Boolean)
            : [];
        const canBuild = Array.isArray(rawOutcomes.canBuild)
            ? rawOutcomes.canBuild.map((x) => stripInlineFormatting(x)).filter(Boolean)
            : [];
        const practicalWork = Array.isArray(rawOutcomes.practicalWork)
            ? rawOutcomes.practicalWork.map((x) => stripInlineFormatting(x)).filter(Boolean)
            : modules.flatMap((m) => m.practicalExercises);
        const evaluation = typeof rawOutcomes.evaluation === "string" && rawOutcomes.evaluation.trim()
            ? rawOutcomes.evaluation.trim()
            : (typeof ph.completionCriteria === "string" ? ph.completionCriteria.trim() : "");

        const milestoneText = typeof ph.milestone === "string"
            ? ph.milestone.trim()
            : ph.milestone && typeof ph.milestone === "object"
              ? String(ph.milestone.deliverable || ph.milestone.title || "").trim()
              : "";

        return {
            id: phaseId,
            number: Number.isInteger(ph.number) && ph.number > 0 ? ph.number : idx + 1,
            title: cleanTitle,
            durationWeeks:
                typeof ph.durationWeeks === "number" && Number.isFinite(ph.durationWeeks) && ph.durationWeeks > 0
                    ? ph.durationWeeks
                    : null,
            objective: typeof ph.objective === "string" ? ph.objective.trim() : "",
            learningOutcomes: {
                understand,
                canBuild,
                practicalWork,
                evaluation,
            },
            modules,
            milestone: milestoneText,
            completionCriteria: typeof ph.completionCriteria === "string" ? ph.completionCriteria.trim() : evaluation,
            dependsOn: Array.isArray(ph.dependsOn) ? ph.dependsOn.filter((d) => typeof d === "string" && d.trim()) : [],
            parallelGroup: typeof ph.parallelGroup === "string" && ph.parallelGroup.trim() ? ph.parallelGroup.trim() : null,
        };
    });

    const computedDuration = computeRoadmapDuration(normalizedPhases);
    const weeklyCommitmentHours =
        typeof raw.overview?.weeklyCommitmentHours === "number" && raw.overview.weeklyCommitmentHours > 0
            ? raw.overview.weeklyCommitmentHours
            : null;

    if (computedDuration && raw.overview?.estimatedDuration?.unit === "weeks" && raw.overview?.estimatedDuration?.value !== computedDuration.value) {
        warnings.push({
            path: "overview.estimatedDuration",
            message: `Recomputed total duration from phases (${computedDuration.value} weeks).`,
        });
    }

    // Explicitly track model assumptions vs user-provided constraints
    const assumptions = [];
    if (weeklyCommitmentHours !== null && !userConstraints?.userProvidedWeeklyHours) {
        assumptions.push(`Weekly commitment (${weeklyCommitmentHours} hrs/week) was assumed because it was not specified.`);
    }
    if (typeof raw.overview?.level === "string" && raw.overview.level.trim() && !userConstraints?.userProvidedLevel) {
        assumptions.push(`Starting level ("${raw.overview.level.trim()}") was assumed because it was not specified.`);
    }
    if (
        Array.isArray(raw.overview?.prerequisites) &&
        raw.overview.prerequisites.length > 0 &&
        !userConstraints?.userProvidedPrerequisites
    ) {
        assumptions.push("Prerequisites were assumed based on the target stack.");
    }
    if (userConstraints?.requestedMonths && !userConstraints?.calendarDurationDays) {
        assumptions.push(`${userConstraints.requestedMonths} instructional months = ${userConstraints.requestedWeeks} instructional weeks (4 weeks/month convention).`);
    }

    const overview = {
        goal: typeof raw.overview?.goal === "string" ? raw.overview.goal.trim() : (typeof raw.summary === "string" ? raw.summary.trim() : ""),
        level: typeof raw.overview?.level === "string" ? raw.overview.level.trim() : null,
        levelIsAssumed: Boolean(raw.overview?.level && !userConstraints?.userProvidedLevel),
        prerequisites: Array.isArray(raw.overview?.prerequisites)
            ? raw.overview.prerequisites.map((p) => String(p).trim()).filter(Boolean)
            : [],
        prerequisitesAreAssumed: Boolean(raw.overview?.prerequisites?.length && !userConstraints?.userProvidedPrerequisites),
        weeklyCommitmentHours,
        weeklyHoursIsAssumed: Boolean(weeklyCommitmentHours !== null && !userConstraints?.userProvidedWeeklyHours),
        assumptions,
        estimatedDuration: computedDuration || (
            raw.overview?.estimatedDuration?.value
                ? {
                      value: raw.overview.estimatedDuration.value,
                      unit: raw.overview.estimatedDuration.unit || "weeks",
                      mode: "declared",
                  }
                : null
        ),
    };

    const metrics = computeRoadmapMetrics({ overview, phases: normalizedPhases });
    if (computedDuration && metrics.totalDurationWeeks === null) {
        metrics.totalDurationWeeks = computedDuration.value;
    } else if (computedDuration) {
        metrics.totalDurationWeeks = computedDuration.value;
    }
    metrics.totalEstimatedHours =
        metrics.totalDurationWeeks !== null && weeklyCommitmentHours !== null
            ? Math.round(metrics.totalDurationWeeks * weeklyCommitmentHours)
            : null;

    const productionReadiness = auditProductionReadiness(
        raw.title || "",
        raw.summary || "",
        normalizedPhases,
    );

    const rawOutcome = raw.finalOutcome && typeof raw.finalOutcome === "object" ? raw.finalOutcome : {};
    const derivedProjects = normalizedPhases.map((ph) => ph.milestone).filter(Boolean);
    const derivedRemaining = Array.isArray(rawOutcome.remainingSkills)
        ? rawOutcome.remainingSkills.map((s) => stripInlineFormatting(s)).filter(Boolean)
        : [];
    // Surface genuinely uncovered or partially covered production-readiness areas honestly
    if (productionReadiness.isProductionClaimed) {
        for (const area of [...productionReadiness.missing, ...productionReadiness.partial.map((p) => `${p} (needs hands-on practice/assessment)`)]) {
            if (!derivedRemaining.some((r) => r.toLowerCase().includes(area.split(" (")[0].toLowerCase()))) {
                derivedRemaining.push(area);
            }
        }
    }

    const finalOutcome = {
        skillsAcquired: Array.isArray(rawOutcome.skillsAcquired)
            ? rawOutcome.skillsAcquired.map((s) => stripInlineFormatting(s)).filter(Boolean)
            : normalizedPhases.map((ph) => ph.title),
        technologiesCovered: Array.isArray(rawOutcome.technologiesCovered)
            ? rawOutcome.technologiesCovered.map((s) => stripInlineFormatting(s)).filter(Boolean)
            : [],
        projectsCompleted: Array.isArray(rawOutcome.projectsCompleted) && rawOutcome.projectsCompleted.length > 0
            ? rawOutcome.projectsCompleted.map((s) => stripInlineFormatting(s)).filter(Boolean)
            : derivedProjects,
        deploymentExperience: Array.isArray(rawOutcome.deploymentExperience)
            ? rawOutcome.deploymentExperience.map((s) => stripInlineFormatting(s)).filter(Boolean)
            : [],
        remainingSkills: derivedRemaining,
        nextDirection: Array.isArray(rawOutcome.nextDirection)
            ? rawOutcome.nextDirection.map((s) => stripInlineFormatting(s)).filter(Boolean)
            : [],
    };

    return {
        overview,
        metrics,
        productionReadiness,
        phases: normalizedPhases,
        finalOutcome,
        // Canonical derived view — guarantees the table matches phases[], modules[], and milestones 100%
        derivedMilestoneTable: {
            columns: ["Phase", "Focus Area", "Duration", "Modules", "Practical Deliverable"],
            rows: normalizedPhases.map((ph) => [
                `Phase ${ph.number}`,
                ph.title,
                ph.durationWeeks ? `${ph.durationWeeks} ${ph.durationWeeks === 1 ? "wk" : "wks"}` : "Flexible",
                ph.modules.map((m) => m.title).join(", ") || "—",
                ph.milestone || "—",
            ]),
        },
    };
}

function normalizeComparison(raw) {
    const items = (Array.isArray(raw.items) ? raw.items : []).map((item, idx) => ({
        id: typeof item.id === "string" && item.id.trim() ? item.id.trim() : `item-${idx + 1}`,
        name: stripInlineFormatting(item.name || `Option ${idx + 1}`),
        summary: typeof item.summary === "string" ? item.summary.trim() : "",
        bestFor: typeof item.bestFor === "string" ? item.bestFor.trim() : "",
    }));

    const attributes = (Array.isArray(raw.attributes) ? raw.attributes : []).map((attr) => {
        const values = {};
        for (const item of items) {
            const rawVal = attr.values?.[item.id] ?? attr.values?.[item.name];
            values[item.id] =
                typeof rawVal === "string" && rawVal.trim()
                    ? rawVal.trim()
                    : rawVal != null && String(rawVal).trim()
                      ? String(rawVal).trim()
                      : "Not specified";
        }
        return {
            name: stripInlineFormatting(attr.name || "Attribute"),
            values,
            citationIds: Array.isArray(attr.citationIds) ? attr.citationIds : [],
        };
    });

    return {
        items,
        attributes,
        tradeOffs: Array.isArray(raw.tradeOffs) ? raw.tradeOffs.map((t) => String(t).trim()).filter(Boolean) : [],
        recommendation: typeof raw.recommendation === "string" ? raw.recommendation.trim() : "",
    };
}

function normalizeArchitecture(raw) {
    const components = (Array.isArray(raw.components) ? raw.components : []).map((c, idx) => ({
        id: typeof c.id === "string" && c.id.trim() ? c.id.trim() : `comp-${idx + 1}`,
        name: stripInlineFormatting(c.name || `Component ${idx + 1}`),
        role: stripInlineFormatting(c.role || c.category || ""),
        description: typeof c.description === "string" ? c.description.trim() : "",
        layer: stripInlineFormatting(c.layer || ""),
    }));

    const connections = (Array.isArray(raw.connections) ? raw.connections : []).map((conn) => ({
        from: String(conn.from || "").trim(),
        to: String(conn.to || "").trim(),
        label: stripInlineFormatting(conn.label || ""),
    }));

    const flowSteps = (Array.isArray(raw.flowSteps) ? raw.flowSteps : []).map((step, idx) => ({
        number: idx + 1,
        title: stripInlineFormatting(step.title || `Step ${idx + 1}`),
        description: typeof step.description === "string" ? step.description.trim() : "",
    }));

    const rawWorkload = raw.workloadAssumptions && typeof raw.workloadAssumptions === "object" ? raw.workloadAssumptions : null;
    const rawCalc = rawWorkload?.calculation && typeof rawWorkload.calculation === "object" ? rawWorkload.calculation : null;
    const computedRps =
        rawCalc &&
        typeof rawCalc.concurrentRequests === "number" &&
        typeof rawCalc.avgDurationSec === "number" &&
        rawCalc.avgDurationSec > 0
            ? Number((rawCalc.concurrentRequests / rawCalc.avgDurationSec).toFixed(2))
            : null;

    const workloadAssumptions = rawWorkload
        ? {
              ambiguityNote: typeof rawWorkload.ambiguityNote === "string" ? rawWorkload.ambiguityNote.trim() : "",
              illustrativeScenario: typeof rawWorkload.illustrativeScenario === "string" ? rawWorkload.illustrativeScenario.trim() : "",
              metrics: Array.isArray(rawWorkload.metrics)
                  ? rawWorkload.metrics
                        .map((m) => ({
                            label: stripInlineFormatting(m?.label || ""),
                            value: String(m?.value ?? "Not specified").trim(),
                            isAssumed: m?.isAssumed !== false,
                        }))
                        .filter((m) => m.label)
                  : [],
              calculation: rawCalc
                  ? {
                        formula: stripInlineFormatting(rawCalc.formula || "L = λW"),
                        concurrentRequests: typeof rawCalc.concurrentRequests === "number" ? rawCalc.concurrentRequests : null,
                        avgDurationSec: typeof rawCalc.avgDurationSec === "number" ? rawCalc.avgDurationSec : null,
                        arrivalRateRps: computedRps ?? (typeof rawCalc.arrivalRateRps === "number" ? rawCalc.arrivalRateRps : null),
                        explanation: typeof rawCalc.explanation === "string" ? rawCalc.explanation.trim() : "",
                    }
                  : null,
          }
        : null;

    const componentResponsibilities = Array.isArray(raw.componentResponsibilities)
        ? raw.componentResponsibilities
              .map((cr) => ({
                  component: stripInlineFormatting(cr?.component || ""),
                  responsibility: typeof cr?.responsibility === "string" ? cr.responsibility.trim() : "",
                  protocol: stripInlineFormatting(cr?.protocol || ""),
                  scalingStrategy: typeof cr?.scalingStrategy === "string" ? cr.scalingStrategy.trim() : "",
                  failureBehavior: typeof cr?.failureBehavior === "string" ? cr.failureBehavior.trim() : "",
              }))
              .filter((cr) => cr.component && cr.responsibility)
        : [];

    const rawDist = raw.distributedNotes && typeof raw.distributedNotes === "object" ? raw.distributedNotes : null;
    const distributedNotes = rawDist
        ? Object.entries(rawDist)
              .filter(([, v]) => typeof v === "string" && v.trim())
              .map(([key, value]) => ({ topic: stripInlineFormatting(key), detail: value.trim() }))
        : [];

    const failureModes = Array.isArray(raw.failureModes)
        ? raw.failureModes
              .map((fm) => ({
                  scenario: stripInlineFormatting(fm?.scenario || ""),
                  impact: typeof fm?.impact === "string" ? fm.impact.trim() : "",
                  mitigation: typeof fm?.mitigation === "string" ? fm.mitigation.trim() : "",
                  recovery: typeof fm?.recovery === "string" ? fm.recovery.trim() : "",
                  verification: typeof fm?.verification === "string" ? fm.verification.trim() : "",
              }))
              .filter((fm) => fm.scenario && fm.mitigation)
        : [];

    return {
        components,
        connections,
        flowSteps,
        mermaid: typeof raw.mermaid === "string" && raw.mermaid.trim() ? raw.mermaid.trim() : null,
        workloadAssumptions,
        componentResponsibilities,
        distributedNotes,
        failureModes,
        securityControls: Array.isArray(raw.securityControls) ? raw.securityControls.map((s) => String(s).trim()).filter(Boolean) : [],
        observability: Array.isArray(raw.observability) ? raw.observability.map((s) => String(s).trim()).filter(Boolean) : [],
        validationNeeded: Array.isArray(raw.validationNeeded) ? raw.validationNeeded.map((s) => String(s).trim()).filter(Boolean) : [],
        tradeOffs: Array.isArray(raw.tradeOffs) ? raw.tradeOffs.map((t) => String(t).trim()).filter(Boolean) : [],
    };
}

/**
 * Normalizes a structured response after schema validation, guaranteeing consistent metadata,
 * deduplicated safe sources, and strictly derived secondary views.
 * Also filters citationIds to only verified retrieved sources when `strictSources` is passed.
 */
function normalizeStructuredResponse(raw, { retrievedSources = null, researchMeta = null, warnings = [], userConstraints = null } = {}) {
    if (!raw || typeof raw !== "object") return null;
    const type = RESPONSE_TYPE_SET.has(raw.type) ? raw.type : "simple_answer";

    let sources;
    if (Array.isArray(retrievedSources)) {
        // Only trust sources that came from actual retrieval or uploaded user documents
        const userDocs = (Array.isArray(raw.sources) ? raw.sources : []).filter((s) => s?.sourceType === "user_document");
        sources = deduplicateSources([...retrievedSources, ...userDocs]);
    } else {
        sources = deduplicateSources(raw.sources || []);
    }

    const validSourceIds = new Set(sources.map((s) => s.id));
    const filterCitations = (arr) =>
        Array.isArray(arr) ? arr.filter((id) => typeof id === "string" && validSourceIds.has(id)) : [];

    const base = {
        schemaVersion: SCHEMA_VERSION,
        responseId: typeof raw.responseId === "string" && raw.responseId.trim() ? raw.responseId.trim() : generateResponseId(),
        type,
        title: stripInlineFormatting(raw.title || "Response"),
        summary: typeof raw.summary === "string" ? raw.summary.trim() : "",
        sections: Array.isArray(raw.sections)
            ? raw.sections.map((s) => ({
                  heading: stripInlineFormatting(s.heading || ""),
                  content: typeof s.content === "string" ? s.content.trim() : "",
                  keyPoints: Array.isArray(s.keyPoints) ? s.keyPoints.map((k) => String(k).trim()).filter(Boolean) : [],
                  citationIds: filterCitations(s.citationIds),
                  evidenceType: s.evidenceType || null, // "document" | "external" | "interpretation" | "assumption"
              })).filter((s) => s.heading || s.content)
            : [],
        visualizations: Array.isArray(raw.visualizations) ? raw.visualizations.slice(0, 3) : [],
        sources,
        limitations: Array.isArray(raw.limitations) ? raw.limitations.map((l) => String(l).trim()).filter(Boolean) : [],
        suggestedFollowUps: Array.isArray(raw.suggestedFollowUps)
            ? raw.suggestedFollowUps.map((q) => String(q).trim()).filter(Boolean).slice(0, 4)
            : [],
        researchMeta: researchMeta || raw.researchMeta || null,
    };

    if (type === "roadmap") {
        Object.assign(base, normalizeRoadmap(raw, warnings, userConstraints));
    } else if (type === "comparison") {
        const comp = normalizeComparison(raw);
        comp.attributes.forEach((a) => {
            a.citationIds = filterCitations(a.citationIds);
        });
        Object.assign(base, comp);
    } else if (type === "architecture") {
        Object.assign(base, normalizeArchitecture(raw));
    } else if (type === "timeline") {
        base.events = (Array.isArray(raw.events) ? raw.events : []).map((ev, idx) => ({
            id: typeof ev.id === "string" && ev.id.trim() ? ev.id.trim() : `event-${idx + 1}`,
            period: stripInlineFormatting(ev.period || `Step ${idx + 1}`),
            title: stripInlineFormatting(ev.title || ""),
            description: typeof ev.description === "string" ? ev.description.trim() : "",
            milestone: typeof ev.milestone === "string" ? ev.milestone.trim() : "",
        }));
    } else if (type === "checklist") {
        base.groups = (Array.isArray(raw.groups) ? raw.groups : []).map((g, idx) => ({
            id: typeof g.id === "string" && g.id.trim() ? g.id.trim() : `group-${idx + 1}`,
            title: stripInlineFormatting(g.title || `Group ${idx + 1}`),
            items: (Array.isArray(g.items) ? g.items : []).map((it, iIdx) => ({
                id: typeof it === "object" && it.id ? String(it.id) : `item-${idx + 1}-${iIdx + 1}`,
                label: stripInlineFormatting(typeof it === "string" ? it : it?.label || it?.title || ""),
                details: typeof it === "object" && typeof it?.details === "string" ? it.details.trim() : "",
                priority: typeof it === "object" && typeof it?.priority === "string" ? it.priority : null,
            })).filter((it) => it.label),
        }));
    } else if (type === "tutorial") {
        base.prerequisites = Array.isArray(raw.prerequisites) ? raw.prerequisites.map((p) => String(p).trim()).filter(Boolean) : [];
        base.steps = (Array.isArray(raw.steps) ? raw.steps : []).map((s, idx) => ({
            number: idx + 1,
            title: stripInlineFormatting(s.title || `Step ${idx + 1}`),
            explanation: typeof s.explanation === "string" ? s.explanation.trim() : "",
            example: typeof s.example === "string" ? s.example : "",
            language: typeof s.language === "string" ? s.language : "javascript",
            pitfall: typeof s.pitfall === "string" ? s.pitfall.trim() : "",
        }));
        base.knowledgeCheck = Array.isArray(raw.knowledgeCheck)
            ? raw.knowledgeCheck.map((q) => ({
                  question: typeof q.question === "string" ? q.question.trim() : "",
                  answer: typeof q.answer === "string" ? q.answer.trim() : "",
              })).filter((q) => q.question)
            : [];
    } else if (type === "data_table") {
        base.table = {
            caption: stripInlineFormatting(raw.table?.caption || raw.title || "Data Table"),
            columns: Array.isArray(raw.table?.columns) ? raw.table.columns.map(stripInlineFormatting) : [],
            rows: Array.isArray(raw.table?.rows) ? raw.table.rows.map((r) => r.map((c) => (c == null ? "Not specified" : String(c).trim()))) : [],
        };
    } else if (type === "research_report" || type === "literature_review" || type === "document_analysis") {
        base.executiveSummary = typeof raw.executiveSummary === "string" && raw.executiveSummary.trim()
            ? raw.executiveSummary.trim()
            : base.summary;
        if (!base.summary && base.executiveSummary) base.summary = base.executiveSummary;

        // Enforce honest researchStatus from real retrieval outcome — LLM can never fake "completed"
        const realMetaStatus = String(base.researchMeta?.researchStatus || "").toLowerCase();
        const declaredStatus = String(raw.researchStatus || "").toLowerCase();
        if (realMetaStatus === "failed") {
            base.researchStatus = "failed";
        } else if (realMetaStatus === "partially_completed") {
            base.researchStatus = "partially_completed";
        } else if (sources.length === 0 && (type === "research_report" || type === "literature_review")) {
            base.researchStatus = "failed";
        } else if (["completed", "partially_completed", "failed", "not_started"].includes(declaredStatus)) {
            base.researchStatus = declaredStatus;
        } else {
            base.researchStatus = realMetaStatus || (sources.length > 0 ? "completed" : "failed");
        }

        base.scope = raw.scope && typeof raw.scope === "object"
            ? {
                  question: String(raw.scope.question || base.researchMeta?.scope?.question || "").trim(),
                  cutOffDate: raw.scope.cutOffDate || base.researchMeta?.scope?.cutOffDate || new Date().toISOString().slice(0, 10),
                  jurisdictions: Array.isArray(raw.scope.jurisdictions) ? raw.scope.jurisdictions : (base.researchMeta?.scope?.jurisdictions || []),
                  commodities: Array.isArray(raw.scope.commodities) ? raw.scope.commodities : (base.researchMeta?.scope?.commodities || []),
                  methodology: String(raw.scope.methodology || base.researchMeta?.scope?.methodology || "").trim(),
                  isRegulatory: Boolean(raw.scope.isRegulatory ?? base.researchMeta?.scope?.isRegulatory),
              }
            : (base.researchMeta?.scope || null);

        base.keyFindings = Array.isArray(raw.keyFindings) ? raw.keyFindings.map((k) => String(k).trim()).filter(Boolean) : [];
        base.comparisonTables = Array.isArray(raw.comparisonTables)
            ? raw.comparisonTables
                  .filter((t) => t && Array.isArray(t.columns) && Array.isArray(t.rows))
                  .map((t) => ({
                      caption: stripInlineFormatting(t.caption || "Comparison Table"),
                      columns: t.columns.map(stripInlineFormatting),
                      rows: t.rows.map((r) => (Array.isArray(r) ? r.map((c) => (c == null ? "Not specified" : String(c).trim())) : [])),
                      rowEvidence: Array.isArray(t.rowEvidence)
                          ? t.rowEvidence.map((re) => ({
                                rowIndex: Number(re?.rowIndex) || 0,
                                status: ["verified", "partially_verified", "unverified"].includes(re?.status) ? re.status : "unverified",
                                sourceIds: filterCitations(re?.sourceIds),
                            }))
                          : [],
                  }))
            : [];

        base.evidence = Array.isArray(raw.evidence)
            ? raw.evidence
                  .filter((e) => e && typeof e.claim === "string" && e.claim.trim())
                  .map((e, idx) => {
                      const cIds = filterCitations(e.sourceIds || (e.sourceId ? [e.sourceId] : []));
                      const primarySrc = cIds.map((id) => sources.find((s) => s.id === id)).find(Boolean) || null;
                      const hasPrimary = cIds.some((id) => sources.find((s) => s.id === id)?.authorityLevel === "tier_1");
                      return {
                          id: typeof e.id === "string" && e.id.trim() ? e.id.trim() : `claim-${idx + 1}`,
                          claim: e.claim.trim(),
                          jurisdiction: e.jurisdiction || primarySrc?.country || null,
                          pesticide: e.pesticide || null,
                          commodity: e.commodity || null,
                          value: e.value ?? null,
                          unit: e.unit || null,
                          residueDefinition: e.residueDefinition || null,
                          documentType: e.documentType || primarySrc?.documentType || null,
                          legalStatus: e.legalStatus || primarySrc?.legalStatus || null,
                          effectiveDate: e.effectiveDate || null,
                          sourceIds: cIds,
                          confidence: ["high", "medium", "low", "unverified"].includes(e.confidence)
                              ? e.confidence
                              : (cIds.length === 0 ? "unverified" : hasPrimary ? "high" : "medium"),
                          verificationStatus: cIds.length === 0
                              ? "unverified"
                              : (typeof e.verificationStatus === "string" && e.verificationStatus.trim()
                                    ? e.verificationStatus.trim()
                                    : primarySrc?.legalStatus === "proposed"
                                      ? "proposed_not_operative"
                                      : hasPrimary ? "verified_primary" : "verified_secondary"),
                          note: typeof e.note === "string" ? e.note.trim() : null,
                      };
                  })
            : [];
        base.coverageMatrix = base.researchMeta?.coverageMatrix || null;
        base.researchDomain = base.researchMeta?.researchDomain || raw.researchDomain || null;
        base.researchRunId = base.researchMeta?.researchRunId || null;
        base.queryHash = base.researchMeta?.queryHash || null;
        base.schemaSelected = base.researchMeta?.schemaSelected || null;
        base.docketGroups = Array.isArray(base.researchMeta?.docketGroups) ? base.researchMeta.docketGroups : [];
        base.auditSummary = base.researchMeta?.auditSummary || null;

        // Populate reverse claim links onto normalized source objects
        const claimsBySource = new Map();
        for (const ev of base.evidence) {
            for (const sid of ev.sourceIds) {
                if (!claimsBySource.has(sid)) claimsBySource.set(sid, []);
                claimsBySource.get(sid).push(ev.claim.slice(0, 140));
            }
        }
        base.sources.forEach((src) => {
            const linked = claimsBySource.get(src.id);
            if (linked?.length) src.claimsSupported = linked;
        });

        base.regulatoryEntries = Array.isArray(raw.regulatoryEntries)
            ? raw.regulatoryEntries
                  .filter((re) => re && (re.authority || re.regulationNumber || re.article))
                  .map((re) => ({
                      jurisdiction: stripInlineFormatting(re.jurisdiction || ""),
                      authority: stripInlineFormatting(re.authority || ""),
                      regulationNumber: stripInlineFormatting(re.regulationNumber || ""),
                      article: stripInlineFormatting(re.article || ""),
                      applicableRoles: typeof re.applicableRoles === "string" ? re.applicableRoles.trim() : (Array.isArray(re.applicableRoles) ? re.applicableRoles.join(", ") : ""),
                      obligations: typeof re.obligations === "string" ? re.obligations.trim() : "",
                      applicationDate: re.applicationDate && !Number.isNaN(Date.parse(re.applicationDate)) ? String(re.applicationDate).slice(0, 10) : (typeof re.applicationDate === "string" && re.applicationDate.trim() ? re.applicationDate.trim() : null),
                      commodity: stripInlineFormatting(re.commodity || ""),
                      activeIngredient: stripInlineFormatting(re.activeIngredient || ""),
                      residueDefinition: typeof re.residueDefinition === "string" ? re.residueDefinition.trim() : "",
                      limit: re.limit != null && String(re.limit).trim() ? String(re.limit).trim() : null,
                      unit: typeof re.unit === "string" && re.unit.trim() ? re.unit.trim() : null,
                      publishedAt: re.publishedAt && !Number.isNaN(Date.parse(re.publishedAt)) ? String(re.publishedAt).slice(0, 10) : null,
                      effectiveAt: re.effectiveAt && !Number.isNaN(Date.parse(re.effectiveAt)) ? String(re.effectiveAt).slice(0, 10) : null, // NEVER copy publishedAt!
                      transitionPeriod: typeof re.transitionPeriod === "string" && re.transitionPeriod.trim() ? re.transitionPeriod.trim() : null,
                      exemptions: typeof re.exemptions === "string" && re.exemptions.trim() ? re.exemptions.trim() : null,
                      amendments: typeof re.amendments === "string" && re.amendments.trim() ? re.amendments.trim() : null,
                      status: ["operative", "draft", "repealed", "amended_or_superseded", "unknown"].includes(re.status) ? re.status : "unknown",
                      sourceIds: filterCitations(re.sourceIds),
                      verificationStatus: filterCitations(re.sourceIds).length > 0 ? (re.verificationStatus || "verified_secondary") : "unverified",
                  }))
            : [];

        // Rich analytical visual blocks for publication-grade research reports
        base.charts = Array.isArray(raw.charts)
            ? raw.charts.filter((c) => c && Array.isArray(c.data) && c.data.length > 0).slice(0, 4)
            : [];
        base.formulas = Array.isArray(raw.formulas)
            ? raw.formulas.filter((f) => f && typeof f.expression === "string" && f.expression.trim()).slice(0, 6)
            : [];
        base.timelineTitle = typeof raw.timelineTitle === "string" ? stripInlineFormatting(raw.timelineTitle) : null;
        base.timelineEvents = Array.isArray(raw.timelineEvents)
            ? raw.timelineEvents
                  .filter((ev) => ev && (ev.date || ev.period) && ev.title)
                  .map((ev, idx) => ({
                      id: ev.id || `tl-${idx + 1}`,
                      date: stripInlineFormatting(ev.date || ev.period || ""),
                      dateKind: typeof ev.dateKind === "string" ? ev.dateKind.trim() : null,
                      status: typeof ev.status === "string" ? ev.status.trim() : null,
                      title: stripInlineFormatting(ev.title || ""),
                      description: typeof ev.description === "string" ? ev.description.trim() : "",
                      citationIds: filterCitations(ev.citationIds),
                  }))
            : [];
        base.mermaidDiagram = typeof raw.mermaidDiagram === "string" && raw.mermaidDiagram.trim() ? raw.mermaidDiagram.trim() : null;
        base.caseStudies = Array.isArray(raw.caseStudies)
            ? raw.caseStudies.filter((cs) => cs && cs.title).slice(0, 3)
            : [];
        base.checklistGroups = Array.isArray(raw.checklistGroups)
            ? raw.checklistGroups
                  .filter((g) => g && g.title && Array.isArray(g.items) && g.items.length > 0)
                  .map((g, gIdx) => ({
                      id: g.id || `cg-${gIdx + 1}`,
                      title: stripInlineFormatting(g.title),
                      items: g.items
                          .map((it, iIdx) => ({
                              id: (typeof it === "object" && it.id) || `ci-${gIdx + 1}-${iIdx + 1}`,
                              label: stripInlineFormatting(typeof it === "string" ? it : it?.label || it?.title || ""),
                              details: typeof it === "object" && typeof it.details === "string" ? it.details.trim() : "",
                          }))
                          .filter((it) => it.label),
                  }))
            : [];

        base.recommendations = Array.isArray(raw.recommendations)
            ? raw.recommendations.map((r) => String(r).trim()).filter(Boolean)
            : [];
        base.conclusion = typeof raw.conclusion === "string" ? raw.conclusion.trim() : "";
        base.conflictingEvidence = Array.isArray(raw.conflictingEvidence)
            ? raw.conflictingEvidence.map((c) => String(c).trim()).filter(Boolean)
            : [];
        if (type === "document_analysis") {
            base.documentFacts = Array.isArray(raw.documentFacts) ? raw.documentFacts.map((c) => String(c).trim()).filter(Boolean) : [];
            base.externalFindings = Array.isArray(raw.externalFindings) ? raw.externalFindings.map((c) => String(c).trim()).filter(Boolean) : [];
            base.assumptions = Array.isArray(raw.assumptions) ? raw.assumptions.map((c) => String(c).trim()).filter(Boolean) : [];
        }
    } else if (type === "simple_answer" || type === "code_explanation") {
        base.body = typeof raw.body === "string" ? raw.body.trim() : "";
        base.codeExamples = Array.isArray(raw.codeExamples)
            ? raw.codeExamples.map((ex) => ({
                  title: stripInlineFormatting(ex.title || ""),
                  language: typeof ex.language === "string" ? ex.language : "javascript",
                  code: typeof ex.code === "string" ? ex.code : "",
              })).filter((ex) => ex.code)
            : [];
    }

    return base;
}

/**
 * Serializes any canonical structured response into clean, consistent Markdown
 * for Copy / Export / Safe Fallback rendering.
 */
function envelopeToMarkdown(env) {
    if (!env || typeof env !== "object") return "";
    const lines = [`# ${env.title || "Response"}`];
    if (env.summary) lines.push("", env.summary);

    if (env.type === "roadmap" && Array.isArray(env.phases)) {
        const dur = env.overview?.estimatedDuration;
        if (dur) lines.push("", `**Estimated Duration:** ${dur.value} ${dur.unit}`);
        if (env.overview?.weeklyCommitmentHours) {
            lines.push(`**Weekly Commitment:** ${env.overview.weeklyCommitmentHours} hrs/week`);
        }
        for (const ph of env.phases) {
            lines.push("", `## Phase ${ph.number}: ${ph.title}`);
            if (ph.durationWeeks) lines.push(`*Duration: ${ph.durationWeeks} weeks*`);
            if (ph.objective) lines.push("", ph.objective);
            for (const m of ph.modules || ph.topics || []) {
                lines.push(`- **${m.title}:** ${m.description || ""}`.trim());
                for (const t of m.topics || m.subtopics || []) {
                    lines.push(`  - ${typeof t === "string" ? t : t.title}`);
                }
            }
            if (ph.milestone) lines.push("", `**Milestone:** ${ph.milestone}`);
        }
        if (env.derivedMilestoneTable?.columns?.length) {
            lines.push("", "## Schedule Summary", "");
            lines.push(`| ${env.derivedMilestoneTable.columns.join(" | ")} |`);
            lines.push(`| ${env.derivedMilestoneTable.columns.map(() => "---").join(" | ")} |`);
            for (const row of env.derivedMilestoneTable.rows) {
                lines.push(`| ${row.join(" | ")} |`);
            }
        }
    } else if (env.type === "comparison" && Array.isArray(env.items)) {
        const headers = ["Attribute", ...env.items.map((i) => i.name)];
        lines.push("", `| ${headers.join(" | ")} |`);
        lines.push(`| ${headers.map(() => "---").join(" | ")} |`);
        for (const attr of env.attributes || []) {
            lines.push(`| ${attr.name} | ${env.items.map((i) => attr.values?.[i.id] || "Not specified").join(" | ")} |`);
        }
        if (env.recommendation) lines.push("", `**Recommendation:** ${env.recommendation}`);
    } else if (env.type === "architecture" && Array.isArray(env.components)) {
        if (env.workloadAssumptions?.ambiguityNote) {
            lines.push("", `## Workload Assumptions`, env.workloadAssumptions.ambiguityNote);
            if (env.workloadAssumptions.calculation?.arrivalRateRps != null) {
                const c = env.workloadAssumptions.calculation;
                lines.push(`- **Capacity formula:** \`${c.formula || "L = λW"}\` — ${c.concurrentRequests} concurrent / ${c.avgDurationSec}s = **${c.arrivalRateRps} req/s** (illustrative; verify via load testing).`);
            }
        }
        lines.push("", "## Components");
        for (const c of env.components) lines.push(`- **${c.name}:** ${c.description}`);
        if (env.componentResponsibilities?.length) {
            lines.push("", "## Component Responsibilities", "", "| Component | Responsibility | Protocol | Scaling | Failure Behavior |", "| --- | --- | --- | --- | --- |");
            for (const cr of env.componentResponsibilities) {
                lines.push(`| ${cr.component} | ${cr.responsibility} | ${cr.protocol || "—"} | ${cr.scalingStrategy || "—"} | ${cr.failureBehavior || "—"} |`);
            }
        }
        if (env.flowSteps?.length) {
            lines.push("", "## Request & Data Flow");
            env.flowSteps.forEach((s) => lines.push(`${s.number}. **${s.title}:** ${s.description}`));
        }
        if (env.mermaid) lines.push("", "```mermaid", env.mermaid, "```");
        if (env.distributedNotes?.length) {
            lines.push("", "## Distributed Systems & Scaling Details");
            env.distributedNotes.forEach((n) => lines.push(`- **${n.topic}:** ${n.detail}`));
        }
        if (env.failureModes?.length) {
            lines.push("", "## Failure Scenarios", "", "| Scenario | Impact | Mitigation | Recovery |", "| --- | --- | --- | --- |");
            for (const fm of env.failureModes) {
                lines.push(`| ${fm.scenario} | ${fm.impact || "—"} | ${fm.mitigation} | ${fm.recovery || "—"} |`);
            }
        }
        if (env.securityControls?.length) {
            lines.push("", "## Security Controls");
            env.securityControls.forEach((s) => lines.push(`- ${s}`));
        }
        if (env.observability?.length) {
            lines.push("", "## Observability");
            env.observability.forEach((o) => lines.push(`- ${o}`));
        }
        if (env.validationNeeded?.length) {
            lines.push("", "## Load Testing & Benchmarks Needed");
            env.validationNeeded.forEach((v) => lines.push(`- ${v}`));
        }
    } else if (env.type === "data_table" && env.table?.columns?.length) {
        lines.push("", `| ${env.table.columns.join(" | ")} |`);
        lines.push(`| ${env.table.columns.map(() => "---").join(" | ")} |`);
        for (const row of env.table.rows || []) lines.push(`| ${row.join(" | ")} |`);
    } else if (env.type === "timeline" && Array.isArray(env.events)) {
        for (const ev of env.events) lines.push("", `### ${ev.period} — ${ev.title}`, ev.description || "");
    } else if (env.type === "checklist" && Array.isArray(env.groups)) {
        for (const g of env.groups) {
            lines.push("", `## ${g.title}`);
            for (const item of g.items || []) lines.push(`- [ ] **${item.label}**${item.details ? `: ${item.details}` : ""}`);
        }
    } else if (env.type === "tutorial" && Array.isArray(env.steps)) {
        for (const s of env.steps) {
            lines.push("", `## Step ${s.number}: ${s.title}`, s.explanation);
            if (s.example) lines.push("", `\`\`\`${s.language || "javascript"}`, s.example, "```");
            if (s.pitfall) lines.push("", `> Avoid: ${s.pitfall}`);
        }
    } else {
    if (env.body && env.body.trim() !== String(env.summary || "").trim()) lines.push("", env.body);
        for (const sec of env.sections || []) {
            lines.push("", `## ${sec.heading}`, sec.content);
            for (const kp of sec.keyPoints || []) lines.push(`- ${kp}`);
        }
    }

    if (env.keyFindings?.length) {
        lines.push("", "## Key Findings");
        env.keyFindings.forEach((f) => lines.push(`- ${f}`));
    }
    if (env.comparisonTables?.length) {
        for (const tbl of env.comparisonTables) {
            lines.push("", `## ${tbl.caption || "Comparison"}`, "");
            lines.push(`| ${tbl.columns.join(" | ")} |`);
            lines.push(`| ${tbl.columns.map(() => "---").join(" | ")} |`);
            for (const row of tbl.rows) lines.push(`| ${row.join(" | ")} |`);
        }
    }
    if (env.regulatoryEntries?.length) {
        lines.push("", "## Regulatory Schedule", "", "| Jurisdiction | Authority | Regulation | Limit | Published | Effective | Status |", "| --- | --- | --- | --- | --- | --- | --- |");
        for (const r of env.regulatoryEntries) {
            const limitStr = r.limit ? `${r.limit}${r.unit ? ` ${r.unit}` : ""}` : "Not specified";
            lines.push(`| ${r.jurisdiction || "—"} | ${r.authority || "—"} | ${r.regulationNumber || "—"} | ${limitStr} | ${r.publishedAt || "null"} | ${r.effectiveAt || "null"} | ${r.status || "unknown"} |`);
        }
    }
    if (env.recommendations?.length) {
        lines.push("", "## Recommendations");
        env.recommendations.forEach((r) => lines.push(`- ${r}`));
    }
    if (env.limitations?.length) {
        lines.push("", "## Limitations");
        env.limitations.forEach((l) => lines.push(`- ${l}`));
    }
    if (env.conclusion) {
        lines.push("", "## Conclusion", env.conclusion);
    }
    if (env.sources?.length) {
        lines.push("", "## Sources");
        env.sources.forEach((s, idx) => {
            const dates = [
                s.publishedAt ? `published ${s.publishedAt}` : null,
                s.effectiveAt ? `effective ${s.effectiveAt}` : null,
                s.authorityLevel ? s.authorityLevel.toUpperCase() : null,
            ].filter(Boolean).join(", ");
            lines.push(`${idx + 1}. [${s.title}](${s.url || "#"}) — ${s.domain}${dates ? ` (${dates})` : ""}`);
        });
    }

    return lines.join("\n").trim();
}

module.exports = {
    stripInlineFormatting,
    canonicalizeUrl,
    extractDomain,
    deduplicateSources,
    computeRoadmapDuration,
    auditProductionReadiness,
    normalizeStructuredResponse,
    envelopeToMarkdown,
};
