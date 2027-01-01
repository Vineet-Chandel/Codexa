/**
 * Parse Markdown or JSON roadmap blocks (from Shastra AI) into clean structured stages.
 * Strips raw inline markdown (backticks, bold, links) from diagram node labels so cards stay crisp,
 * and separates short card titles from longer descriptions shown in the detail panel / list view.
 */

export function stripInlineMarkdown(text) {
    if (!text) return '';
    return String(text)
        .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1') // [label](url) -> label
        .replace(/`([^`]+)`/g, '$1')               // `code` -> code
        .replace(/\*\*([^*]+)\*\*/g, '$1')         // **bold** -> bold
        .replace(/__([^_]+)__/g, '$1')             // __bold__ -> bold
        .replace(/\*([^*]+)\*/g, '$1')             // *italic* -> italic
        .replace(/~~([^~]+)~~/g, '$1')             // ~~strike~~ -> strike
        .replace(/\s+/g, ' ')
        .trim();
}

export function splitTopicTitleAndDescription(raw) {
    const cleaned = stripInlineMarkdown(raw);
    if (!cleaned) return { title: 'Untitled Topic', description: '' };

    // Prefer splitting on "Title: Description" or "Title — Description" or "Title - Description"
    const colonIdx = cleaned.indexOf(': ');
    if (colonIdx > 2 && colonIdx <= 60) {
        return {
            title: cleaned.slice(0, colonIdx).trim(),
            description: cleaned.slice(colonIdx + 2).trim(),
        };
    }

    const dashMatch = cleaned.match(/^(.{3,58}?)\s+[—–-]\s+(.+)$/);
    if (dashMatch) {
        return {
            title: dashMatch[1].trim(),
            description: dashMatch[2].trim(),
        };
    }

    // If still very long (sentence style), pull a crisp headline and preserve full text as description
    if (cleaned.length > 56) {
        const sentenceEnd = cleaned.search(/[.;!?]\s/);
        if (sentenceEnd > 8 && sentenceEnd <= 56) {
            return {
                title: cleaned.slice(0, sentenceEnd).trim(),
                description: cleaned.slice(sentenceEnd + 1).trim(),
            };
        }
        const words = cleaned.split(' ');
        let short = '';
        for (const w of words) {
            if ((short + ' ' + w).trim().length > 46) break;
            short = (short + ' ' + w).trim();
        }
        return {
            title: short ? `${short}…` : cleaned.slice(0, 46),
            description: cleaned,
        };
    }

    return { title: cleaned, description: '' };
}

function detectFlags(raw) {
    const lower = String(raw || '').toLowerCase();
    return {
        isRecommended: lower.includes('recommend') || lower.includes('⭐') || lower.includes('✅'),
        isAlternative: lower.includes('alternative') || lower.includes('or choose') || lower.includes('option:'),
        isOptional: lower.includes('optional') || lower.includes('bonus'),
    };
}

function extractTimeHint(text) {
    const m = String(text || '').match(/\b(\d+\s*(?:[-–]\s*\d+\s*)?(?:min|mins|hr|hrs|hour|hours|day|days|week|weeks|month|months))\b/i);
    return m ? m[1] : '';
}

function groupFlatTopicsIntoStages(topics, fallbackTitle) {
    if (topics.length <= 5) {
        return [{ title: fallbackTitle || 'Core Path', description: '', topics, status: 'not-started' }];
    }

    const stageLabels = ['Foundations', 'Core Stack', 'Applied Engineering', 'Production & Scale'];
    const chunkSize = Math.ceil(topics.length / Math.min(4, Math.ceil(topics.length / 3)));
    const grouped = [];

    for (let i = 0; i < topics.length; i += chunkSize) {
        const slice = topics.slice(i, i + chunkSize);
        const label = stageLabels[grouped.length] || `Phase ${grouped.length + 1}`;
        grouped.push({
            title: label,
            description: `${slice.length} focused topics`,
            topics: slice,
            status: 'not-started',
        });
    }
    return grouped;
}

/**
 * Parse a JSON or Markdown roadmap string into structured stages.
 */
export function parseMarkdownToRoadmap(input) {
    if (!input || typeof input !== 'string') {
        return { title: 'Roadmap', subtitle: '', stages: [] };
    }

    const trimmed = input.trim();

    // Support structured JSON inside ```roadmap fenced blocks
    if (trimmed.startsWith('{')) {
        try {
            const obj = JSON.parse(trimmed);
            if (Array.isArray(obj?.stages)) {
                return {
                    title: stripInlineMarkdown(obj.title || 'Roadmap'),
                    subtitle: stripInlineMarkdown(obj.subtitle || obj.description || ''),
                    stages: obj.stages.map((s) => ({
                        title: stripInlineMarkdown(s.title || 'Stage'),
                        description: stripInlineMarkdown(s.description || ''),
                        status: s.status || 'not-started',
                        isRecommended: Boolean(s.isRecommended),
                        topics: (s.topics || []).map((t) => {
                            if (typeof t === 'string') {
                                const parsed = splitTopicTitleAndDescription(t);
                                return {
                                    ...parsed,
                                    subtopics: [],
                                    status: 'not-started',
                                    ...detectFlags(t),
                                    estimatedTime: extractTimeHint(t),
                                    priority: '',
                                };
                            }
                            const rawTitle = t.title || t.label || 'Topic';
                            const split = t.description ? { title: stripInlineMarkdown(rawTitle), description: stripInlineMarkdown(t.description) } : splitTopicTitleAndDescription(rawTitle);
                            return {
                                title: split.title,
                                description: split.description,
                                subtopics: (t.subtopics || []).map((sub) => ({
                                    title: stripInlineMarkdown(typeof sub === 'string' ? sub : sub.title || sub.label || ''),
                                    status: sub.status || 'not-started',
                                    isRecommended: Boolean(sub.isRecommended),
                                })),
                                status: t.status || 'not-started',
                                isRecommended: Boolean(t.isRecommended),
                                isAlternative: Boolean(t.isAlternative),
                                isOptional: Boolean(t.isOptional),
                                category: t.category || '',
                                estimatedTime: t.estimatedTime || extractTimeHint(rawTitle + ' ' + (t.description || '')),
                                priority: t.priority || '',
                                resource: t.resource || null,
                                successMetric: stripInlineMarkdown(t.successMetric || ''),
                            };
                        }),
                    })),
                };
            }
        } catch {
            // Fall through to markdown parser
        }
    }

    const lines = trimmed.split('\n');
    let title = 'Roadmap';
    let subtitle = '';
    const stages = [];
    let currentStage = null;
    let currentTopic = null;

    const flushTopic = () => {
        if (currentTopic && currentStage) {
            currentStage.topics.push(currentTopic);
        }
        currentTopic = null;
    };

    const flushStage = () => {
        flushTopic();
        if (currentStage) {
            stages.push(currentStage);
        }
        currentStage = null;
    };

    for (let i = 0; i < lines.length; i += 1) {
        const line = lines[i].trim();
        if (!line || line === '---' || line === '***') continue;

        // H1 = Overall roadmap title
        if (/^#\s+/.test(line)) {
            title = stripInlineMarkdown(line.replace(/^#\s+/, ''));
            continue;
        }

        // H2 = Stage/Phase
        if (/^##\s+/.test(line)) {
            flushStage();
            currentStage = {
                title: stripInlineMarkdown(line.replace(/^##\s+/, '')),
                description: '',
                topics: [],
                status: 'not-started',
            };
            continue;
        }

        // H3 = Topic
        if (/^###\s+/.test(line)) {
            if (!currentStage) {
                currentStage = {
                    title: 'Learning Path',
                    description: '',
                    topics: [],
                    status: 'not-started',
                };
            }
            flushTopic();
            const rawHeading = line.replace(/^###\s+/, '');
            const { title: topicTitle, description } = splitTopicTitleAndDescription(rawHeading);
            currentTopic = {
                title: topicTitle,
                description,
                subtopics: [],
                status: 'not-started',
                ...detectFlags(rawHeading),
                estimatedTime: extractTimeHint(rawHeading),
                priority: '',
            };
            continue;
        }

        // H4 = Subtopic
        if (/^####\s+/.test(line)) {
            const subTitle = stripInlineMarkdown(line.replace(/^####\s+/, ''));
            if (currentTopic) {
                currentTopic.subtopics.push({ title: subTitle, status: 'not-started' });
            }
            continue;
        }

        // List items (-, *, 1., 1))
        const rawLine = lines[i];
        const indent = rawLine.length - rawLine.trimStart().length;
        const listMatch = line.match(/^[-*]\s+(?:\[[ xX]\]\s+)?(.+)/) || line.match(/^\d+[.)]\s+(.+)/);

        if (listMatch) {
            const rawItem = listMatch[1].trim();
            const isChecked = /^[-*]\s+\[[xX]\]/.test(line);
            const flags = detectFlags(rawItem);
            const { title: itemTitle, description: itemDesc } = splitTopicTitleAndDescription(rawItem);

            // Indented bullet inside an existing topic = subtopic
            if (indent >= 2 && currentTopic) {
                currentTopic.subtopics.push({
                    title: itemTitle,
                    description: itemDesc,
                    status: isChecked ? 'completed' : 'not-started',
                    ...flags,
                });
                continue;
            }

            if (currentTopic) {
                currentTopic.subtopics.push({
                    title: itemTitle,
                    description: itemDesc,
                    status: isChecked ? 'completed' : 'not-started',
                    ...flags,
                });
            } else {
                if (!currentStage) {
                    currentStage = {
                        title,
                        description: '',
                        topics: [],
                        status: 'not-started',
                    };
                }
                currentStage.topics.push({
                    title: itemTitle,
                    description: itemDesc,
                    subtopics: [],
                    status: isChecked ? 'completed' : 'not-started',
                    ...flags,
                    estimatedTime: extractTimeHint(rawItem),
                    priority: '',
                });
            }
            continue;
        }

        // Plain description line
        const cleanedText = stripInlineMarkdown(line);
        if (currentTopic) {
            currentTopic.description = currentTopic.description
                ? `${currentTopic.description} ${cleanedText}`
                : cleanedText;
        } else if (currentStage) {
            currentStage.description = currentStage.description
                ? `${currentStage.description} ${cleanedText}`
                : cleanedText;
        } else if (!subtitle && cleanedText.length < 180) {
            subtitle = cleanedText;
        }
    }

    flushStage();

    // Auto-balance single flat stage with too many items into clean logical phases
    if (stages.length === 1 && stages[0].topics.length > 5) {
        const balanced = groupFlatTopicsIntoStages(stages[0].topics, stages[0].title);
        return { title: title === 'Roadmap' ? stages[0].title : title, subtitle, stages: balanced };
    }

    return { title, subtitle, stages };
}

/**
 * Serializes structured stages back into clean, copyable Markdown.
 */
export function roadmapToMarkdown(parsed) {
    if (!parsed || !parsed.stages?.length) return '';
    const lines = [`# ${parsed.title || 'Roadmap'}`];
    if (parsed.subtitle) lines.push('', parsed.subtitle);

    for (const stage of parsed.stages) {
        lines.push('', `## ${stage.title}`);
        if (stage.description) lines.push(stage.description);
        for (const topic of stage.topics || []) {
            const desc = topic.description ? `: ${topic.description}` : '';
            lines.push(`- ${topic.title}${desc}`);
            for (const sub of topic.subtopics || []) {
                const subTitle = typeof sub === 'string' ? sub : sub.title;
                lines.push(`  - ${subTitle}`);
            }
        }
    }
    return lines.join('\n');
}

/**
 * Splits a Shastra AI response into ordered prose/markdown and embedded roadmap segments.
 * 1) Explicit ```roadmap ... ``` fenced blocks become interactive inline roadmap cards while
 *    preserving all surrounding explanations, tables, code blocks, and alerts!
 * 2) Legacy saved roadmap messages (no explicit fence) keep intro/outro/tables/code as prose
 *    and render only the structured milestone list as a clean interactive roadmap.
 */
export function extractMessageSegments(text, isStreaming = false) {
    if (!text || typeof text !== 'string') return [{ type: 'markdown', content: text || '' }];

    const fenceRegex = /```roadmap\s*\n([\s\S]*?)```/gi;
    const segments = [];
    let lastIndex = 0;
    let foundExplicit = false;
    let match;

    while ((match = fenceRegex.exec(text)) !== null) {
        foundExplicit = true;
        const before = text.slice(lastIndex, match.index).trim();
        if (before) segments.push({ type: 'markdown', content: before });
        segments.push({ type: 'roadmap', content: match[1].trim() });
        lastIndex = match.index + match[0].length;
    }

    if (foundExplicit) {
        const after = text.slice(lastIndex).trim();
        if (after) segments.push({ type: 'markdown', content: after });
        return segments;
    }

    // Legacy fallback: only convert complete (non-streaming) messages that look like roadmaps
    // AND preserve prose before/after the list/phase block instead of swallowing the whole reply.
    if (isStreaming) return [{ type: 'markdown', content: text }];

    const lower = text.toLowerCase();
    const looksLikeLegacyRoadmap =
        lower.includes('roadmap') &&
        (lower.includes('milestone') || lower.includes('phase') || lower.includes('step'));

    if (!looksLikeLegacyRoadmap) {
        return [{ type: 'markdown', content: text }];
    }

    // Find the list/phase portion while leaving tables, code blocks, and intro/outro intact as Markdown
    const parsedCheck = parseMarkdownToRoadmap(text);
    const totalTopics = parsedCheck.stages.reduce((acc, s) => acc + (s.topics?.length || 0), 0);
    if (totalTopics < 3) {
        return [{ type: 'markdown', content: text }];
    }

    const lines = text.split('\n');
    let firstStructIdx = -1;
    let lastStructIdx = -1;
    let inCode = false;

    for (let i = 0; i < lines.length; i += 1) {
        const trimmed = lines[i].trim();
        if (trimmed.startsWith('```')) {
            inCode = !inCode;
            continue;
        }
        if (inCode) continue;
        // Stop structured extraction if a markdown table appears before/after
        const isStructLine =
            /^##+\s+/.test(trimmed) ||
            /^[-*]\s+/.test(trimmed) ||
            /^\d+[.)]\s+/.test(trimmed);
        if (isStructLine) {
            if (firstStructIdx === -1) firstStructIdx = i;
            lastStructIdx = i;
        }
    }

    if (firstStructIdx === -1 || lastStructIdx === -1) {
        return [{ type: 'markdown', content: text }];
    }

    // If the extracted block itself contains fenced code or tables, keep full Markdown alongside a roadmap preview
    const sliceText = lines.slice(firstStructIdx, lastStructIdx + 1).join('\n');
    const containsRichBlocks = sliceText.includes('```') || /^\|.+\|/m.test(sliceText);
    if (containsRichBlocks) {
        return [
            { type: 'roadmap', content: text, isOverviewOnly: true },
            { type: 'markdown', content: text },
        ];
    }

    const intro = lines.slice(0, firstStructIdx).join('\n').trim();
    const outro = lines.slice(lastStructIdx + 1).join('\n').trim();

    const result = [];
    if (intro) result.push({ type: 'markdown', content: intro });
    result.push({ type: 'roadmap', content: sliceText });
    if (outro) result.push({ type: 'markdown', content: outro });
    return result;
}
