const crypto = require("crypto");

const SCHEMA_VERSION = "1.0";

const RESPONSE_TYPES = Object.freeze([
    "simple_answer",
    "research_report",
    "roadmap",
    "comparison",
    "architecture",
    "timeline",
    "checklist",
    "tutorial",
    "data_table",
    "code_explanation",
    "document_analysis",
    "literature_review",
    "source_collection",
]);

const RESPONSE_TYPE_SET = new Set(RESPONSE_TYPES);

const SOURCE_TYPES = Object.freeze([
    "primary_legislation",
    "current_consolidated_regulation",
    "final_regulatory_rule",
    "proposed_regulatory_rule",
    "petition_notice",
    "official_government_guidance",
    "official_regulatory_database",
    "technical_standard",
    "draft_regulation",
    "historical_regulation",
    "secondary_government_research",
    "scientific_publication",
    "industry_publication",
    "official_database",
    "official_notice",
    "official_standard",
    "official_document",
    "government",
    "government_report",
    "igo",
    "peer_reviewed",
    "official_lab_guidance",
    "industry_report",
    "technical_publication",
    "technical_blog",
    "news",
    "blog_or_forum",
    "forum",
    "blog",
    "marketing_page",
    "user_document",
    "web_page",
]);

const SOURCE_TYPE_SET = new Set(SOURCE_TYPES);

const RESEARCH_STATUS_VALUES = new Set([
    "not_started", "searching", "sources_retrieved", "extracting", "evaluating",
    "synthesizing", "verifying", "completed", "partially_completed", "failed",
    "NOT_STARTED", "SEARCHING", "SOURCES_RETRIEVED", "EXTRACTING", "EVALUATING",
    "SYNTHESIZING", "VERIFYING", "COMPLETED", "PARTIALLY_COMPLETED", "FAILED",
]);

const REGULATORY_STATUS_VALUES = new Set(["operative", "draft", "repealed", "amended_or_superseded", "unknown"]);

const ALLOWED_PROTOCOLS = new Set(["http:", "https:"]);
const NESTED_PHASE_PATTERN = /\b(?:phase|stage)\s*0?\d+\b/i;
const UNSAFE_HTML_PATTERN = /<\s*(?:script|iframe|object|embed|style)\b|on(?:click|load|error|mouseover)\s*=/i;

function isPlainObject(value) {
    return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function isNonEmptyString(value) {
    return typeof value === "string" && value.trim().length > 0;
}

function isSafeHttpUrl(rawUrl) {
    if (!isNonEmptyString(rawUrl)) return false;
    try {
        const parsed = new URL(rawUrl.trim());
        return ALLOWED_PROTOCOLS.has(parsed.protocol);
    } catch {
        return false;
    }
}

function generateResponseId(prefix = "resp") {
    return `${prefix}_${Date.now().toString(36)}_${crypto.randomBytes(4).toString("hex")}`;
}

function pushError(errors, path, message, code = "SCHEMA_ERROR") {
    errors.push({ path, code, message });
}

function checkUnsafeMarkup(value, path, errors) {
    if (typeof value === "string") {
        if (UNSAFE_HTML_PATTERN.test(value)) {
            pushError(errors, path, "Contains disallowed HTML/script markup.", "UNSAFE_MARKUP");
        }
        return;
    }
    if (Array.isArray(value)) {
        value.forEach((item, idx) => checkUnsafeMarkup(item, `${path}[${idx}]`, errors));
        return;
    }
    if (isPlainObject(value)) {
        for (const [k, v] of Object.entries(value)) {
            checkUnsafeMarkup(v, `${path}.${k}`, errors);
        }
    }
}

function validateSourcesArray(sources, errors) {
    if (!Array.isArray(sources)) {
        pushError(errors, "sources", "sources must be an array.", "INVALID_TYPE");
        return new Set();
    }
    const ids = new Set();
    sources.forEach((src, i) => {
        const p = `sources[${i}]`;
        if (!isPlainObject(src)) {
            pushError(errors, p, "Source entry must be an object.", "INVALID_TYPE");
            return;
        }
        if (!isNonEmptyString(src.id)) {
            pushError(errors, `${p}.id`, "Source id is required.", "MISSING_FIELD");
        } else if (ids.has(src.id)) {
            pushError(errors, `${p}.id`, `Duplicate source id "${src.id}".`, "DUPLICATE_ID");
        } else {
            ids.add(src.id);
        }
        if (!isNonEmptyString(src.title)) {
            pushError(errors, `${p}.title`, "Source title is required.", "MISSING_FIELD");
        }
        if (src.sourceType !== "user_document" && !isSafeHttpUrl(src.url)) {
            pushError(errors, `${p}.url`, "External source must have a valid http/https URL.", "INVALID_URL");
        }
        if (src.sourceType && !SOURCE_TYPE_SET.has(src.sourceType)) {
            pushError(errors, `${p}.sourceType`, `Unsupported sourceType "${src.sourceType}".`, "INVALID_ENUM");
        }
    });
    return ids;
}

const PRODUCTION_READINESS_AREAS = Object.freeze([
    { key: "unit_testing", label: "Unit testing", pattern: /\bunit\s+test/i },
    { key: "integration_testing", label: "Integration testing", pattern: /\bintegration\s+test/i },
    { key: "e2e_testing", label: "End-to-end testing", pattern: /\b(?:e2e|end[\s-]to[\s-]end)\s+test|playwright|cypress/i },
    { key: "auth", label: "Authentication & authorization", pattern: /\b(?:auth(?:entication|orization)?|rbac|oauth|jwt|session)\b/i },
    { key: "secrets_management", label: "Secure secrets management", pattern: /\b(?:secret|vault|kms|env(?:ironment)?\s+variable\s+secur|credential\s+rotation)/i },
    { key: "api_docs", label: "API documentation", pattern: /\b(?:openapi|swagger|api\s+doc)/i },
    { key: "logging_monitoring", label: "Logging & monitoring", pattern: /\b(?:logging|monitoring|observability|metrics|cloudwatch|prometheus|grafana)\b/i },
    { key: "error_tracking", label: "Error tracking", pattern: /\b(?:error\s+track|sentry|bugsnag|rollbar|exception\s+monitor)/i },
    { key: "db_backups", label: "Database backups & recovery", pattern: /\b(?:backup|restore|point[\s-]in[\s-]time\s+recovery|disaster\s+recovery)/i },
    { key: "performance_testing", label: "Performance & load testing", pattern: /\b(?:load\s+test|performance\s+test|stress\s+test|k6|artillery|autocannon|benchmark)/i },
    { key: "ci_cd", label: "CI/CD automation", pattern: /\b(?:ci\/cd|github\s+actions|gitlab\s+ci|pipeline|continuous\s+(?:integration|deployment))/i },
    { key: "deployment_rollback", label: "Deployment & rollback", pattern: /\b(?:rollback|blue[\s-]?green|canary\s+deploy|zero[\s-]downtime)/i },
]);

function getPhaseModules(phase) {
    if (Array.isArray(phase?.modules) && phase.modules.length > 0) return phase.modules;
    if (Array.isArray(phase?.topics) && phase.topics.length > 0) return phase.topics;
    return [];
}

function getModuleTopics(mod) {
    if (Array.isArray(mod?.topics) && mod.topics.length > 0) return mod.topics;
    if (Array.isArray(mod?.subtopics) && mod.subtopics.length > 0) {
        return mod.subtopics.map((s, idx) =>
            typeof s === "string"
                ? { id: `${mod.id || "mod"}-t-${idx + 1}`, title: s, description: "" }
                : s,
        );
    }
    return [];
}

function computeRoadmapMetrics(data) {
    const phases = Array.isArray(data?.phases) ? data.phases : [];
    const phaseCount = phases.length;
    let moduleCount = 0;
    let topicCount = 0;
    let milestoneCount = 0;
    let totalWeeks = 0;
    let allWeeksPresent = phases.length > 0;

    for (const phase of phases) {
        const mods = getPhaseModules(phase);
        moduleCount += mods.length;
        for (const mod of mods) {
            const topics = getModuleTopics(mod);
            // If a module has nested topics/subtopics, count those detailed learning topics; else count the module itself as 1 topic
            topicCount += topics.length > 0 ? topics.length : 1;
        }
        const m = phase?.milestone;
        if ((typeof m === "string" && m.trim()) || (isPlainObject(m) && isNonEmptyString(m.title || m.deliverable))) {
            milestoneCount += 1;
        }
        if (typeof phase?.durationWeeks === "number" && Number.isFinite(phase.durationWeeks) && phase.durationWeeks > 0) {
            totalWeeks += phase.durationWeeks;
        } else {
            allWeeksPresent = false;
        }
    }

    const weeklyHours =
        typeof data?.overview?.weeklyCommitmentHours === "number" && data.overview.weeklyCommitmentHours > 0
            ? data.overview.weeklyCommitmentHours
            : null;
    const totalDurationWeeks = allWeeksPresent ? Number(totalWeeks.toFixed(1)) : null;
    const totalEstimatedHours =
        totalDurationWeeks !== null && weeklyHours !== null
            ? Math.round(totalDurationWeeks * weeklyHours)
            : null;

    return {
        phaseCount,
        moduleCount,
        topicCount,
        milestoneCount,
        totalDurationWeeks,
        weeklyCommitmentHours: weeklyHours,
        totalEstimatedHours,
    };
}

const KNOWN_TECHNOLOGIES = Object.freeze([
    { name: "JavaScript", pattern: /\b(?:javascript|js)\b/i },
    { name: "TypeScript", pattern: /\b(?:typescript|ts)\b/i },
    { name: "React", pattern: /\breact(?:\.js|js)?\b/i },
    { name: "Next.js", pattern: /\bnext\.?js\b/i },
    { name: "Vue", pattern: /\bvue(?:\.js|js)?\b/i },
    { name: "Angular", pattern: /\bangular\b/i },
    { name: "Node.js", pattern: /\bnode(?:\.js|js)?\b/i },
    { name: "Express", pattern: /\bexpress(?:\.js|js)?\b/i },
    { name: "PostgreSQL", pattern: /\b(?:postgresql|postgres)\b/i },
    { name: "MongoDB", pattern: /\bmongodb\b/i },
    { name: "MySQL", pattern: /\bmysql\b/i },
    { name: "Redis", pattern: /\bredis\b/i },
    { name: "Docker", pattern: /\bdocker\b/i },
    { name: "Kubernetes", pattern: /\b(?:kubernetes|k8s)\b/i },
    { name: "AWS", pattern: /\b(?:aws|amazon\s+web\s+services)\b/i },
    { name: "GCP", pattern: /\b(?:gcp|google\s+cloud)\b/i },
    { name: "Azure", pattern: /\bazure\b/i },
    { name: "GraphQL", pattern: /\bgraphql\b/i },
    { name: "Python", pattern: /\bpython\b/i },
    { name: "FastAPI", pattern: /\bfastapi\b/i },
    { name: "Django", pattern: /\bdjango\b/i },
    { name: "Go", pattern: /\bgolang\b|\bgo\s+(?:backend|api|programming)\b/i },
    { name: "Rust", pattern: /\brust\b/i },
    { name: "GitHub Actions", pattern: /\bgithub\s+actions\b/i },
]);

/**
 * Extracts explicit constraints from a user prompt (never inventing values the user didn't give).
 */
function extractRoadmapConstraints(userMessage = "") {
    const text = String(userMessage || "");
    const monthMatch = text.match(/\b(\d+)\s*[-\s]?months?\b/i);
    const weekMatch = text.match(/\b(\d+)\s*[-\s]?weeks?\b/i);
    const weeklyHoursMatch = text.match(/\b(\d+)\s*(?:hours?|hrs?)\s*(?:\/|per|a)\s*week\b/i);
    const levelMatch = text.match(/\b(beginner|intermediate|advanced)\b/i);
    const mentionsPrerequisites = /\b(?:prerequisite|prior\s+knowledge|already\s+know|experience\s+with)\b/i.test(text);
    const requiresProductionReadiness = /\b(?:production[\s-]ready|production[\s-]grade|production[\s-]oriented)\b/i.test(text);

    // Calendar date range check (e.g. "2027-01-01 to 2027-07-01")
    let calendarDurationDays = null;
    const dateRange = text.match(/(\d{4}-\d{2}-\d{2})\s+(?:to|until|through|-)\s+(\d{4}-\d{2}-\d{2})/i);
    if (dateRange) {
        const start = Date.parse(dateRange[1]);
        const end = Date.parse(dateRange[2]);
        if (!Number.isNaN(start) && !Number.isNaN(end) && end > start) {
            calendarDurationDays = Math.round((end - start) / 86_400_000);
        }
    }

    const requestedMonths = monthMatch ? parseInt(monthMatch[1], 10) : null;
    const requestedWeeks = calendarDurationDays !== null
        ? Math.round(calendarDurationDays / 7)
        : weekMatch
          ? parseInt(weekMatch[1], 10)
          : requestedMonths
            ? requestedMonths * 4 // 4 instructional weeks per instructional month convention
            : null;

    const requiredTechnologies = KNOWN_TECHNOLOGIES
        .filter((t) => t.pattern.test(text))
        .map((t) => t.name);

    return {
        requestedMonths,
        requestedWeeks,
        calendarDurationDays,
        durationConvention: calendarDurationDays !== null ? "calendar_dates" : requestedMonths ? "instructional_month_4_weeks" : "explicit_weeks",
        requiredTechnologies,
        requiresProductionReadiness,
        userProvidedWeeklyHours: weeklyHoursMatch ? parseInt(weeklyHoursMatch[1], 10) : null,
        userProvidedLevel: levelMatch ? levelMatch[1].toLowerCase() : null,
        userProvidedPrerequisites: mentionsPrerequisites,
    };
}

function validateRoadmap(data, errors, warnings, userConstraints = null) {
    if (!isPlainObject(data.overview)) {
        pushError(errors, "overview", "Roadmap requires an overview object.", "MISSING_FIELD");
    } else if (!isNonEmptyString(data.overview.goal)) {
        pushError(errors, "overview.goal", "Roadmap overview.goal is required.", "MISSING_FIELD");
    }

    if (!Array.isArray(data.phases) || data.phases.length === 0) {
        pushError(errors, "phases", "Roadmap requires a non-empty phases array.", "MISSING_FIELD");
        return;
    }

    const phaseIds = new Set();
    const moduleIds = new Set();
    const topicIds = new Set();
    const seenPhaseNumbers = new Set();
    const seenPhaseTitles = new Set();
    const seenModuleTitles = new Set();
    const seenTopicTitles = new Set();

    data.phases.forEach((phase, idx) => {
        const p = `phases[${idx}]`;
        if (!isPlainObject(phase)) {
            pushError(errors, p, "Phase must be an object.", "INVALID_TYPE");
            return;
        }
        if (!isNonEmptyString(phase.id)) {
            pushError(errors, `${p}.id`, "Phase id is required.", "MISSING_FIELD");
        } else if (phaseIds.has(phase.id)) {
            pushError(errors, `${p}.id`, `Duplicate phase id "${phase.id}".`, "DUPLICATE_ID");
        } else {
            phaseIds.add(phase.id);
        }

        const expectedNumber = idx + 1;
        if (!Number.isInteger(phase.number) || phase.number < 1) {
            pushError(errors, `${p}.number`, "Phase number must be a positive integer.", "INVALID_SEQUENCE");
        } else {
            if (seenPhaseNumbers.has(phase.number)) {
                pushError(errors, `${p}.number`, `Duplicate phase number ${phase.number}.`, "DUPLICATE_NUMBER");
            }
            if (phase.number !== expectedNumber) {
                pushError(
                    errors,
                    `${p}.number`,
                    `Phase numbering must be globally sequential starting at 1 (expected ${expectedNumber}, got ${phase.number}).`,
                    "INVALID_SEQUENCE",
                );
            }
            seenPhaseNumbers.add(phase.number);
        }

        if (!isNonEmptyString(phase.title)) {
            pushError(errors, `${p}.title`, "Phase title is required.", "MISSING_FIELD");
        } else {
            const normTitle = phase.title.trim().toLowerCase();
            if (seenPhaseTitles.has(normTitle)) {
                pushError(errors, `${p}.title`, `Duplicate phase title "${phase.title}".`, "DUPLICATE_SECTION");
            }
            seenPhaseTitles.add(normTitle);
        }

        if (!isNonEmptyString(phase.objective)) {
            pushError(errors, `${p}.objective`, "Each phase must have a meaningful objective.", "MISSING_FIELD");
        }

        if (phase.durationWeeks !== undefined && phase.durationWeeks !== null) {
            if (typeof phase.durationWeeks !== "number" || !Number.isFinite(phase.durationWeeks) || phase.durationWeeks <= 0) {
                pushError(errors, `${p}.durationWeeks`, "durationWeeks must be a positive number when provided.", "INVALID_DURATION");
            }
        }

        // Validate milestone is present & references a real deliverable
        const mText = typeof phase.milestone === "string"
            ? phase.milestone.trim()
            : isPlainObject(phase.milestone)
              ? String(phase.milestone.deliverable || phase.milestone.title || "").trim()
              : "";
        if (!mText) {
            warnings.push({ path: `${p}.milestone`, message: "Phase milestone is missing or empty." });
        } else if (mText.split(/\s+/).length < 3) {
            warnings.push({ path: `${p}.milestone`, message: `Milestone "${mText}" is too vague.` });
        }

        const modules = getPhaseModules(phase);
        if (modules.length === 0) {
            pushError(errors, `${p}.modules`, "Each phase must contain a non-empty modules (or topics) array.", "MISSING_FIELD");
            return;
        }

        modules.forEach((mod, mIdx) => {
            const mp = `${p}.modules[${mIdx}]`;
            if (!isPlainObject(mod)) {
                pushError(errors, mp, "Module must be an object.", "INVALID_TYPE");
                return;
            }
            if (!isNonEmptyString(mod.id)) {
                pushError(errors, `${mp}.id`, "Module id is required.", "MISSING_FIELD");
            } else if (moduleIds.has(mod.id)) {
                pushError(errors, `${mp}.id`, `Duplicate module id "${mod.id}".`, "DUPLICATE_ID");
            } else {
                moduleIds.add(mod.id);
            }
            if (!isNonEmptyString(mod.title)) {
                pushError(errors, `${mp}.title`, "Module title is required.", "MISSING_FIELD");
            } else {
                if (NESTED_PHASE_PATTERN.test(mod.title)) {
                    pushError(
                        errors,
                        `${mp}.title`,
                        `Nested section "${mod.title}" must not be labeled as a Phase or Stage. Use Module or Topic names.`,
                        "NESTED_PHASE",
                    );
                }
                const normMod = mod.title.trim().toLowerCase();
                if (seenModuleTitles.has(normMod)) {
                    pushError(errors, `${mp}.title`, `Duplicate module title "${mod.title}".`, "DUPLICATE_TOPIC");
                }
                seenModuleTitles.add(normMod);
            }
            if (!isNonEmptyString(mod.description)) {
                warnings.push({ path: `${mp}.description`, message: "Module description is empty." });
            }
            if (Array.isArray(mod.phases) || isPlainObject(mod.phase)) {
                pushError(errors, mp, "A module may not contain nested phases.", "NESTED_PHASE");
            }

            const nestedTopics = getModuleTopics(mod);
            nestedTopics.forEach((t, tIdx) => {
                const tp = `${mp}.topics[${tIdx}]`;
                const tTitle = typeof t === "string" ? t.trim() : String(t?.title || "").trim();
                const tId = typeof t === "object" && t?.id ? String(t.id).trim() : null;
                if (tId) {
                    if (topicIds.has(tId)) {
                        pushError(errors, `${tp}.id`, `Duplicate topic id "${tId}".`, "DUPLICATE_ID");
                    } else {
                        topicIds.add(tId);
                    }
                }
                if (!tTitle) {
                    pushError(errors, tp, "Topic title must not be empty.", "EMPTY_DESCRIPTION");
                    return;
                }
                if (NESTED_PHASE_PATTERN.test(tTitle)) {
                    pushError(
                        errors,
                        `${tp}.title`,
                        `Nested topic "${tTitle}" must not be labeled as a Phase or Stage.`,
                        "NESTED_PHASE",
                    );
                }
                const normTopic = tTitle.toLowerCase();
                if (seenTopicTitles.has(normTopic)) {
                    pushError(errors, tp, `Duplicate learning topic "${tTitle}".`, "DUPLICATE_TOPIC");
                }
                seenTopicTitles.add(normTopic);
            });
        });
    });

    // Check dependency references
    data.phases.forEach((phase, idx) => {
        if (Array.isArray(phase.dependsOn)) {
            phase.dependsOn.forEach((depId, dIdx) => {
                if (!phaseIds.has(depId)) {
                    pushError(errors, `phases[${idx}].dependsOn[${dIdx}]`, `Unknown dependency phase id "${depId}".`, "BROKEN_REF");
                } else if (depId === phase.id) {
                    pushError(errors, `phases[${idx}].dependsOn[${dIdx}]`, "A phase cannot depend on itself.", "CIRCULAR_REF");
                }
            });
        }
    });

    // Arithmetic & metadata count consistency
    const computed = computeRoadmapMetrics(data);
    if (isPlainObject(data.metrics)) {
        for (const field of ["phaseCount", "moduleCount", "topicCount", "milestoneCount"]) {
            if (typeof data.metrics[field] === "number" && data.metrics[field] !== computed[field]) {
                pushError(
                    errors,
                    `metrics.${field}`,
                    `Declared ${field} (${data.metrics[field]}) does not match actual count (${computed[field]}).`,
                    "COUNT_MISMATCH",
                );
            }
        }
        if (
            typeof data.metrics.totalEstimatedHours === "number" &&
            computed.totalEstimatedHours !== null &&
            Math.abs(data.metrics.totalEstimatedHours - computed.totalEstimatedHours) > 1
        ) {
            pushError(
                errors,
                "metrics.totalEstimatedHours",
                `Declared totalEstimatedHours (${data.metrics.totalEstimatedHours}) conflicts with duration × weekly hours (${computed.totalEstimatedHours}).`,
                "DURATION_MISMATCH",
            );
        }
    }

    if (isPlainObject(data.overview) && isPlainObject(data.overview.estimatedDuration)) {
        const est = data.overview.estimatedDuration;
        const hasParallel = data.phases.some(
            (ph) => ph.parallelGroup || (Array.isArray(ph.dependsOn) && ph.dependsOn.length > 0),
        );
        if (computed.totalDurationWeeks !== null && !hasParallel && est.unit === "weeks" && typeof est.value === "number") {
            if (Math.abs(est.value - computed.totalDurationWeeks) > 0.01) {
                pushError(
                    errors,
                    "overview.estimatedDuration.value",
                    `Estimated duration (${est.value} weeks) conflicts with sum of sequential phase durations (${computed.totalDurationWeeks} weeks).`,
                    "DURATION_MISMATCH",
                );
            }
        }
    }

    // Validate derived/declared summary table consistency if provided
    if (isPlainObject(data.derivedMilestoneTable) && Array.isArray(data.derivedMilestoneTable.rows)) {
        if (data.derivedMilestoneTable.rows.length !== data.phases.length) {
            pushError(
                errors,
                "derivedMilestoneTable.rows",
                `Summary table row count (${data.derivedMilestoneTable.rows.length}) does not match phase count (${data.phases.length}).`,
                "TABLE_MISMATCH",
            );
        }
    }

    // Strict user-constraint enforcement (timeline & explicitly requested technologies)
    if (userConstraints && isPlainObject(userConstraints)) {
        if (
            typeof userConstraints.requestedWeeks === "number" &&
            userConstraints.requestedWeeks > 0 &&
            computed.totalDurationWeeks !== null
        ) {
            if (Math.abs(computed.totalDurationWeeks - userConstraints.requestedWeeks) > 0.01) {
                pushError(
                    errors,
                    "phases",
                    `Timeline constraint violated: requested ${userConstraints.requestedMonths ? `${userConstraints.requestedMonths} months (${userConstraints.requestedWeeks} instructional weeks)` : `${userConstraints.requestedWeeks} weeks`}, but phase durations total ${computed.totalDurationWeeks} weeks.`,
                    "TIMELINE_CONSTRAINT_MISMATCH",
                );
            }
        }

        if (Array.isArray(userConstraints.requiredTechnologies) && userConstraints.requiredTechnologies.length > 0) {
            // Check ONLY actual curriculum phases/modules/topics/exercises/milestones — NOT intro/summary!
            const curriculumCorpus = data.phases
                .flatMap((ph) => {
                    const mods = getPhaseModules(ph);
                    return [
                        ph.title,
                        ph.objective,
                        typeof ph.milestone === "string" ? ph.milestone : ph.milestone?.deliverable || ph.milestone?.title || "",
                        ...mods.flatMap((m) => [
                            m.title,
                            m.description,
                            ...getModuleTopics(m).map((t) => (typeof t === "string" ? t : `${t.title || ""} ${t.description || ""}`)),
                            ...(Array.isArray(m.practicalExercises) ? m.practicalExercises : []),
                        ]),
                    ];
                })
                .filter(Boolean)
                .join(" ");

            for (const techName of userConstraints.requiredTechnologies) {
                const entry = KNOWN_TECHNOLOGIES.find((t) => t.name === techName);
                if (entry && !entry.pattern.test(curriculumCorpus)) {
                    pushError(
                        errors,
                        "phases",
                        `Required technology "${techName}" from user request is missing from the actual roadmap curriculum phases.`,
                        "MISSING_REQUIRED_TECH",
                    );
                }
            }
        }

        // Validate module detail coverage per phase
        data.phases.forEach((ph, idx) => {
            const mods = getPhaseModules(ph);
            const topicTotal = mods.reduce((sum, m) => sum + getModuleTopics(m).length, 0);
            if (topicTotal === 0) {
                warnings.push({
                    path: `phases[${idx}].modules`,
                    message: `Phase ${ph.number || idx + 1} modules lack detailed learning topics.`,
                });
            }
        });
    }
}

function validateArchitecture(data, errors, warnings) {
    if (!Array.isArray(data.components) || data.components.length === 0) {
        pushError(errors, "components", "Architecture requires a non-empty components array.", "MISSING_FIELD");
        return;
    }

    const compIds = new Set();
    data.components.forEach((comp, idx) => {
        const p = `components[${idx}]`;
        if (!isPlainObject(comp)) {
            pushError(errors, p, "Component must be an object.", "INVALID_TYPE");
            return;
        }
        if (!isNonEmptyString(comp.id)) {
            pushError(errors, `${p}.id`, "Component id is required.", "MISSING_FIELD");
        } else if (compIds.has(comp.id)) {
            pushError(errors, `${p}.id`, `Duplicate component id "${comp.id}".`, "DUPLICATE_ID");
        } else {
            compIds.add(comp.id);
        }
        if (!isNonEmptyString(comp.name)) {
            pushError(errors, `${p}.name`, "Component name is required.", "MISSING_FIELD");
        }
        if (!isNonEmptyString(comp.description)) {
            pushError(errors, `${p}.description`, "Component description is required.", "MISSING_FIELD");
        }
    });

    if (Array.isArray(data.connections)) {
        const connected = new Set();
        data.connections.forEach((conn, idx) => {
            const p = `connections[${idx}]`;
            if (!isPlainObject(conn)) {
                pushError(errors, p, "Connection must be an object.", "INVALID_TYPE");
                return;
            }
            if (!compIds.has(conn.from)) {
                pushError(errors, `${p}.from`, `Connection references unknown component "${conn.from}".`, "BROKEN_REF");
            } else {
                connected.add(conn.from);
            }
            if (!compIds.has(conn.to)) {
                pushError(errors, `${p}.to`, `Connection references unknown component "${conn.to}".`, "BROKEN_REF");
            } else {
                connected.add(conn.to);
            }
        });
        if (data.components.length > 1 && warnings) {
            for (const cId of compIds) {
                if (!connected.has(cId)) {
                    warnings.push({ path: "components", message: `Component "${cId}" has no declared connections.` });
                }
            }
        }
    } else if (data.components.length > 1) {
        pushError(errors, "connections", "Multi-component architectures must define connections.", "MISSING_FIELD");
    }

    if (Array.isArray(data.flowSteps)) {
        data.flowSteps.forEach((step, idx) => {
            if (!isPlainObject(step) || !isNonEmptyString(step.title) || !isNonEmptyString(step.description)) {
                pushError(errors, `flowSteps[${idx}]`, "Each flow step requires title and description.", "MISSING_FIELD");
            }
        });
    }

    // Validate Little's Law capacity math when provided
    const calc = data.workloadAssumptions?.calculation;
    if (
        isPlainObject(calc) &&
        typeof calc.concurrentRequests === "number" &&
        typeof calc.avgDurationSec === "number" &&
        calc.avgDurationSec > 0 &&
        typeof calc.arrivalRateRps === "number"
    ) {
        const expected = calc.concurrentRequests / calc.avgDurationSec;
        if (Math.abs(calc.arrivalRateRps - expected) > Math.max(0.15, expected * 0.05)) {
            pushError(
                errors,
                "workloadAssumptions.calculation.arrivalRateRps",
                `Little's Law mismatch: ${calc.concurrentRequests} / ${calc.avgDurationSec}s = ${expected.toFixed(2)} req/s, got ${calc.arrivalRateRps}.`,
                "CAPACITY_MATH_MISMATCH",
            );
        }
    }

    if (Array.isArray(data.failureModes)) {
        data.failureModes.forEach((fm, idx) => {
            if (!isPlainObject(fm) || !isNonEmptyString(fm.scenario) || !isNonEmptyString(fm.mitigation)) {
                pushError(errors, `failureModes[${idx}]`, "Each failure mode requires scenario and mitigation.", "MISSING_FIELD");
            }
        });
    }

    if (Array.isArray(data.componentResponsibilities)) {
        data.componentResponsibilities.forEach((cr, idx) => {
            if (!isPlainObject(cr) || !isNonEmptyString(cr.component) || !isNonEmptyString(cr.responsibility)) {
                pushError(errors, `componentResponsibilities[${idx}]`, "Each component responsibility requires component and responsibility.", "MISSING_FIELD");
            }
        });
    }
}

function validateComparison(data, errors) {
    if (!Array.isArray(data.items) || data.items.length < 2) {
        pushError(errors, "items", "Comparison requires at least 2 items.", "MISSING_FIELD");
        return;
    }
    const itemIds = new Set();
    data.items.forEach((item, idx) => {
        if (!isPlainObject(item) || !isNonEmptyString(item.id) || !isNonEmptyString(item.name)) {
            pushError(errors, `items[${idx}]`, "Each comparison item requires id and name.", "MISSING_FIELD");
            return;
        }
        if (itemIds.has(item.id)) {
            pushError(errors, `items[${idx}].id`, `Duplicate item id "${item.id}".`, "DUPLICATE_ID");
        }
        itemIds.add(item.id);
    });

    if (!Array.isArray(data.attributes) || data.attributes.length === 0) {
        pushError(errors, "attributes", "Comparison requires a non-empty attributes array.", "MISSING_FIELD");
        return;
    }
    data.attributes.forEach((attr, idx) => {
        const p = `attributes[${idx}]`;
        if (!isPlainObject(attr) || !isNonEmptyString(attr.name) || !isPlainObject(attr.values)) {
            pushError(errors, p, "Each comparison attribute requires name and values map.", "INVALID_TYPE");
        }
    });
}

function validateTimeline(data, errors) {
    if (!Array.isArray(data.events) || data.events.length === 0) {
        pushError(errors, "events", "Timeline requires a non-empty events array.", "MISSING_FIELD");
        return;
    }
    const ids = new Set();
    data.events.forEach((ev, idx) => {
        const p = `events[${idx}]`;
        if (!isPlainObject(ev) || !isNonEmptyString(ev.title) || !isNonEmptyString(ev.period)) {
            pushError(errors, p, "Each timeline event requires period and title.", "MISSING_FIELD");
            return;
        }
        if (ev.id) {
            if (ids.has(ev.id)) pushError(errors, `${p}.id`, `Duplicate timeline event id "${ev.id}".`, "DUPLICATE_ID");
            ids.add(ev.id);
        }
    });
}

function validateChecklist(data, errors) {
    if (!Array.isArray(data.groups) || data.groups.length === 0) {
        pushError(errors, "groups", "Checklist requires a non-empty groups array.", "MISSING_FIELD");
        return;
    }
    data.groups.forEach((group, idx) => {
        if (!isPlainObject(group) || !isNonEmptyString(group.title) || !Array.isArray(group.items) || group.items.length === 0) {
            pushError(errors, `groups[${idx}]`, "Each checklist group requires title and non-empty items array.", "MISSING_FIELD");
        }
    });
}

function validateTutorial(data, errors) {
    if (!Array.isArray(data.steps) || data.steps.length === 0) {
        pushError(errors, "steps", "Tutorial requires a non-empty steps array.", "MISSING_FIELD");
        return;
    }
    data.steps.forEach((step, idx) => {
        if (!isPlainObject(step) || !isNonEmptyString(step.title) || !isNonEmptyString(step.explanation)) {
            pushError(errors, `steps[${idx}]`, "Each tutorial step requires title and explanation.", "MISSING_FIELD");
        }
    });
}

function validateDataTable(data, errors) {
    if (!isPlainObject(data.table)) {
        pushError(errors, "table", "data_table requires a table object.", "MISSING_FIELD");
        return;
    }
    const { columns, rows } = data.table;
    if (!Array.isArray(columns) || columns.length === 0) {
        pushError(errors, "table.columns", "table.columns must be a non-empty array.", "MISSING_FIELD");
        return;
    }
    if (!Array.isArray(rows) || rows.length === 0) {
        pushError(errors, "table.rows", "table.rows must be a non-empty array.", "MISSING_FIELD");
        return;
    }
    rows.forEach((row, rIdx) => {
        if (!Array.isArray(row) || row.length !== columns.length) {
            pushError(errors, `table.rows[${rIdx}]`, `Row length must match columns count (${columns.length}).`, "ROW_LENGTH_MISMATCH");
        }
    });
}

function validateSectionsResponse(data, errors, sourceIds) {
    if (!Array.isArray(data.sections) || data.sections.length === 0) {
        pushError(errors, "sections", `${data.type} requires a non-empty sections array.`, "MISSING_FIELD");
        return;
    }
    data.sections.forEach((sec, idx) => {
        if (!isPlainObject(sec) || !isNonEmptyString(sec.heading) || !isNonEmptyString(sec.content)) {
            pushError(errors, `sections[${idx}]`, "Each section requires heading and content.", "MISSING_FIELD");
            return;
        }
        if (Array.isArray(sec.citationIds)) {
            sec.citationIds.forEach((cid, cIdx) => {
                if (!sourceIds.has(cid)) {
                    pushError(errors, `sections[${idx}].citationIds[${cIdx}]`, `Citation id "${cid}" does not exist in sources.`, "BROKEN_CITATION");
                }
            });
        }
    });
}

function extractNumericalTokens(text = "") {
    const matches = String(text).match(/\b\d+(?:\.\d+)?\s*(?:mg\/kg|ppm|ppb|ug\/kg|μg\/kg|%)/gi) || [];
    return matches.map((m) => m.replace(/\s+/g, "").toLowerCase());
}

const { validateClaimEvidence } = require("./sourceIntelligence");

function validateResearchReport(data, errors, warnings, sourceIds, sources, researchContext = null) {
    // Allow summary OR executiveSummary
    if (Array.isArray(data.sections) && data.sections.length > 0) {
        validateSectionsResponse(data, errors, sourceIds);
    } else if (!isNonEmptyString(data.executiveSummary) && !isNonEmptyString(data.summary)) {
        pushError(errors, "sections", "research_report requires sections or executiveSummary.", "MISSING_FIELD");
    }

    const sourceById = new Map();
    for (const s of Array.isArray(sources) ? sources : []) {
        if (s?.id) sourceById.set(s.id, s);
    }

    // Strict researchStatus honesty check
    if (data.researchStatus !== undefined && !RESEARCH_STATUS_VALUES.has(data.researchStatus)) {
        pushError(errors, "researchStatus", `Invalid researchStatus "${data.researchStatus}".`, "INVALID_ENUM");
    }
    const declaredStatus = String(data.researchStatus || "").toLowerCase();
    const actualStatus = String(researchContext?.researchStatus || "").toLowerCase();
    if (declaredStatus === "completed" && (sources.length === 0 || actualStatus === "failed" || actualStatus === "partially_completed")) {
        warnings.push({
            path: "researchStatus",
            message: `Declared "completed" overridden: actual retrieval status is "${researchContext?.researchStatus || "NO_SOURCES"}".`,
        });
    }

    // Validate claim-to-source evidence[] mappings & unsupported numerical claims
    if (Array.isArray(data.evidence)) {
        data.evidence.forEach((ev, idx) => {
            const p = `evidence[${idx}]`;
            if (!isPlainObject(ev) || !isNonEmptyString(ev.claim)) {
                pushError(errors, p, "Each evidence item must be an object with a non-empty claim.", "MISSING_FIELD");
                return;
            }
            const cIds = Array.isArray(ev.sourceIds) ? ev.sourceIds : [];
            cIds.forEach((cid, cIdx) => {
                if (!sourceIds.has(cid)) {
                    pushError(errors, `${p}.sourceIds[${cIdx}]`, `Evidence sourceId "${cid}" does not exist in sources.`, "BROKEN_CITATION");
                }
            });
            const verStatus = String(ev.verificationStatus || "").toLowerCase();
            if (verStatus.startsWith("verified") && cIds.length === 0) {
                pushError(errors, `${p}.verificationStatus`, `Claim "${ev.claim.slice(0, 60)}" cannot be marked verified without sourceIds.`, "UNVERIFIED_CLAIM");
            }
            // Deep claim-to-evidence validation (legal status, commodity, pesticide, unit, effective date)
            if (cIds.length > 0 && (ev.pesticide || ev.commodity || ev.value != null || ev.legalStatus)) {
                const check = validateClaimEvidence(
                    {
                        claim: ev.claim,
                        jurisdiction: ev.jurisdiction,
                        pesticide: ev.pesticide,
                        commodity: ev.commodity,
                        value: ev.value,
                        unit: ev.unit,
                        residueDefinition: ev.residueDefinition,
                        sourceId: cIds[0],
                        legalStatus: ev.legalStatus,
                        effectiveDate: ev.effectiveDate,
                        verificationStatus: ev.verificationStatus,
                    },
                    sourceById,
                );
                if (!check.passed) {
                    if (check.verificationStatus === "proposed_not_operative" || check.verificationStatus === "rejected_irrelevant_source" || check.verificationStatus === "rejected_outdated_source") {
                        pushError(errors, `${p}.sourceIds[0]`, check.issues.join(" "), check.verificationStatus.toUpperCase());
                    } else {
                        warnings.push({ path: p, code: check.verificationStatus.toUpperCase(), message: check.issues.join(" ") });
                    }
                }
            }
            // Check numerical measurements (e.g., 0.01 mg/kg, 5 ppm) appear in cited source text
            if (verStatus.startsWith("verified") && cIds.length > 0) {
                const nums = extractNumericalTokens(ev.claim);
                if (nums.length > 0) {
                    const citedCorpus = cIds
                        .map((id) => sourceById.get(id))
                        .filter(Boolean)
                        .map((s) => `${s.title || ""} ${s.snippet || ""} ${(s.relevantExtracts || []).join(" ")}`)
                        .join(" ")
                        .replace(/\s+/g, "")
                        .toLowerCase();
                    const unsupported = nums.filter((n) => !citedCorpus.includes(n));
                    if (unsupported.length > 0) {
                        warnings.push({
                            path: `${p}.claim`,
                            code: "UNSUPPORTED_NUMERICAL_CLAIM",
                            message: `Numerical value(s) [${unsupported.join(", ")}] were not found verbatim in retrieved extracts of cited source(s) [${cIds.join(", ")}].`,
                        });
                    }
                }
            }
        });
    }

    // Validate regulatory entries: limit/unit, publication vs effective dates, draft vs operative, outdated law warnings
    if (Array.isArray(data.regulatoryEntries)) {
        data.regulatoryEntries.forEach((entry, idx) => {
            const p = `regulatoryEntries[${idx}]`;
            if (!isPlainObject(entry)) {
                pushError(errors, p, "Regulatory entry must be an object.", "INVALID_TYPE");
                return;
            }
            if (!isNonEmptyString(entry.authority) && !isNonEmptyString(entry.regulationNumber)) {
                pushError(errors, p, "Regulatory entry requires authority or regulationNumber.", "MISSING_FIELD");
            }
            if (entry.status && !REGULATORY_STATUS_VALUES.has(entry.status)) {
                pushError(errors, `${p}.status`, `Invalid regulatory status "${entry.status}".`, "INVALID_ENUM");
            }
            if (entry.status === "repealed") {
                warnings.push({ path: `${p}.status`, message: `Regulation "${entry.regulationNumber || entry.authority}" is marked repealed — must not be presented as current law.` });
            }
            if (Array.isArray(entry.sourceIds)) {
                entry.sourceIds.forEach((cid, cIdx) => {
                    if (!sourceIds.has(cid)) {
                        pushError(errors, `${p}.sourceIds[${cIdx}]`, `Regulatory entry sourceId "${cid}" does not exist in sources.`, "BROKEN_CITATION");
                    }
                });
            }
            if (entry.limit != null && String(entry.limit).trim() && !isNonEmptyString(entry.unit)) {
                warnings.push({ path: `${p}.unit`, message: `Regulatory limit "${entry.limit}" is missing an explicit measurement unit (e.g., mg/kg).` });
            }
            // Warn if numerical limit claims verified status without source support
            if (entry.limit != null && String(entry.limit).trim() && entry.verificationStatus === "verified_primary") {
                const cIds = Array.isArray(entry.sourceIds) ? entry.sourceIds : [];
                if (cIds.length === 0) {
                    pushError(errors, `${p}.limit`, `Verified limit "${entry.limit}" requires at least one primary sourceId.`, "UNVERIFIED_NUMERICAL_CLAIM");
                }
            }
        });
    }

    // Validate comparisonTables[] inside research_report
    if (Array.isArray(data.comparisonTables)) {
        data.comparisonTables.forEach((tbl, tIdx) => {
            const tp = `comparisonTables[${tIdx}]`;
            if (!isPlainObject(tbl) || !Array.isArray(tbl.columns) || !Array.isArray(tbl.rows)) {
                pushError(errors, tp, "Comparison table requires columns and rows arrays.", "INVALID_TYPE");
                return;
            }
            tbl.rows.forEach((row, rIdx) => {
                if (!Array.isArray(row) || row.length !== tbl.columns.length) {
                    pushError(errors, `${tp}.rows[${rIdx}]`, `Row length must match columns count (${tbl.columns.length}).`, "ROW_LENGTH_MISMATCH");
                }
            });
            if (Array.isArray(tbl.rowEvidence)) {
                tbl.rowEvidence.forEach((re, rIdx) => {
                    if (Array.isArray(re?.sourceIds)) {
                        re.sourceIds.forEach((cid) => {
                            if (!sourceIds.has(cid)) {
                                pushError(errors, `${tp}.rowEvidence[${rIdx}]`, `Comparison row citation "${cid}" does not exist in sources.`, "BROKEN_CITATION");
                            }
                        });
                    }
                });
            }
        });
    }
}

/**
 * Validates any structured ShastraAI response envelope against SCHEMA_VERSION "1.0".
 * Never trusts arbitrary LLM JSON.
 */
function validateStructuredResponse(payload, { allowedSourceIds = null, userConstraints = null, researchContext = null } = {}) {
    const errors = [];
    const warnings = [];

    if (!isPlainObject(payload)) {
        return {
            valid: false,
            errors: [{ path: "$", code: "INVALID_TYPE", message: "Response payload must be a JSON object." }],
            warnings,
        };
    }

    checkUnsafeMarkup(payload, "$", errors);

    if (payload.schemaVersion !== undefined && payload.schemaVersion !== SCHEMA_VERSION) {
        pushError(errors, "schemaVersion", `Unsupported schemaVersion "${payload.schemaVersion}". Expected "${SCHEMA_VERSION}".`, "INVALID_VERSION");
    }

    if (!isNonEmptyString(payload.type) || !RESPONSE_TYPE_SET.has(payload.type)) {
        pushError(errors, "type", `Unsupported response type "${payload.type}".`, "INVALID_TYPE");
        return { valid: false, errors, warnings };
    }

    if (!isNonEmptyString(payload.title)) {
        pushError(errors, "title", "Response title is required.", "MISSING_FIELD");
    }
    if (!isNonEmptyString(payload.summary) && !isNonEmptyString(payload.executiveSummary)) {
        pushError(errors, "summary", "Response summary is required.", "MISSING_FIELD");
    }

    const sources = payload.sources ?? [];
    const sourceIds = validateSourcesArray(sources, errors);

    if (allowedSourceIds instanceof Set) {
        sources.forEach((src, idx) => {
            if (src?.sourceType !== "user_document" && src?.url && !allowedSourceIds.has(src.id) && !allowedSourceIds.has(src.url)) {
                pushError(
                    errors,
                    `sources[${idx}]`,
                    `Source "${src.url || src.id}" was not retrieved by the research engine.`,
                    "UNVERIFIED_SOURCE",
                );
            }
        });
    }

    switch (payload.type) {
        case "roadmap":
            validateRoadmap(payload, errors, warnings, userConstraints);
            break;
        case "architecture":
            validateArchitecture(payload, errors, warnings);
            break;
        case "comparison":
            validateComparison(payload, errors);
            break;
        case "timeline":
            validateTimeline(payload, errors);
            break;
        case "checklist":
            validateChecklist(payload, errors);
            break;
        case "tutorial":
            validateTutorial(payload, errors);
            break;
        case "data_table":
            validateDataTable(payload, errors);
            break;
        case "source_collection":
            if (!Array.isArray(payload.sources) || payload.sources.length === 0) {
                pushError(errors, "sources", "source_collection requires at least one verified source.", "MISSING_FIELD");
            }
            break;
        case "research_report":
            validateResearchReport(payload, errors, warnings, sourceIds, sources, researchContext);
            break;
        case "literature_review":
        case "document_analysis":
            validateSectionsResponse(payload, errors, sourceIds);
            break;
        case "code_explanation":
        case "simple_answer":
        default:
            if (!isNonEmptyString(payload.body) && (!Array.isArray(payload.sections) || payload.sections.length === 0)) {
                pushError(errors, "body", `${payload.type} requires body or non-empty sections.`, "MISSING_FIELD");
            }
            break;
    }

    return {
        valid: errors.length === 0,
        errors,
        warnings,
    };
}

module.exports = {
    SCHEMA_VERSION,
    RESPONSE_TYPES,
    RESPONSE_TYPE_SET,
    SOURCE_TYPES,
    PRODUCTION_READINESS_AREAS,
    KNOWN_TECHNOLOGIES,
    extractRoadmapConstraints,
    isSafeHttpUrl,
    generateResponseId,
    computeRoadmapMetrics,
    validateStructuredResponse,
};
