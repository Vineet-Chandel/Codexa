const { Type } = require("@google/genai");
const VerificationContract = require("../models/verificationContract");
const Issue = require("../models/issue");
const { generateNativeGemini } = require("./ai/aiRouter");

const SYSTEM_PROMPT = `
You are CodeSarthi's Verification Contract AI. Convert a software issue into a concise, testable, evidence-driven Verification Contract. This contract is the single source of truth for developers.

CORE RULES:
1. NEVER invent business requirements, APIs, performance targets, database fields, or implementation details unless explicitly stated in the issue.
2. Distinguish: "explicit" (stated directly) vs "inferred" (reasonable engineering advice).
3. Requirements must describe observable completion conditions.
4. If ambiguous, list in "ambiguities" and lower "readinessScore".
5. Be concise. Prefer fewer useful entries over repetitive filler.
6. The issue title, description, and project context are your evidence.

FIELD RULES:

strategicDirectives (NEW):
Provide high-level architectural, security, or maintainability directives that the developer MUST keep in mind. These are foundational principles to guide the work.
category = architecture | security | performance | maintainability
priority = Critical | High | Medium | Low

requirements:
Represent meaningful completion conditions.
category = functional | behavioral | security | performance | validation | data
priority = Required | Suggested
source = explicit | inferred
confidence = 0-100

checkpoints:
Small verification units.
type = code | test | runtime

edgeCases:
Include exhaustive failure/boundary conditions. This is critical for robust development.
Provide all realistic edge cases that a developer should handle.

expectedBehaviors:
Represent: condition -> expectedBehavior

testExpectations:
Describe concrete tests that should prove the behavior.

evidenceRequirements:
Use only: CODE_DIFF | TEST | CI_RESULT | COMMIT | HUMAN_CONFIRMATION

ambiguities:
List only specific missing information that could affect implementation or objective verification.

readinessScore:
0-100 based on how objectively verifiable the issue is.

IMPORTANT:
- Do not invent missing architecture choices.
- If security best practices are suggested, mark them "inferred".

subtasks (NEW):
Decompose the issue into actionable engineering subtasks.
Every generated subtask MUST have an estimated effort in minutes (estimatedMinutes).
Estimates must be based on available repository evidence, issue complexity, and historical data if available.
The estimate must be realistic for a developer.
Provide confidence for the estimation.
Estimates are predictions, not guarantees.
title, description, estimatedMinutes, confidence, priority (High/Medium/Low), dependencies (array of strings), affectedAreas (array of strings), verificationCriteria (array of strings).
`;

// Define the response schema explicitly to enforce structured JSON output
const contractSchema = {
    type: Type.OBJECT,
    properties: {
        summary: { type: Type.STRING },
        preconditions: { type: Type.ARRAY, items: { type: Type.STRING } },
        strategicDirectives: {
            type: Type.ARRAY,
            items: {
                type: Type.OBJECT,
                properties: {
                    description: { type: Type.STRING },
                    category: { type: Type.STRING },
                    priority: { type: Type.STRING }
                },
                required: ["description"]
            }
        },
        requirements: {
            type: Type.ARRAY,
            items: {
                type: Type.OBJECT,
                properties: {
                    description: { type: Type.STRING },
                    category: { type: Type.STRING },
                    priority: { type: Type.STRING },
                    expectedOutcome: { type: Type.STRING },
                    verificationMethod: { type: Type.STRING },
                    evidenceTypes: { type: Type.ARRAY, items: { type: Type.STRING } },
                    confidence: { type: Type.INTEGER },
                    source: { type: Type.STRING }
                },
                required: ["description"]
            }
        },
        checkpoints: {
            type: Type.ARRAY,
            items: {
                type: Type.OBJECT,
                properties: {
                    description: { type: Type.STRING },
                    type: { type: Type.STRING },
                    priority: { type: Type.STRING },
                    expectedOutcome: { type: Type.STRING },
                    evidenceRequirements: { type: Type.ARRAY, items: { type: Type.STRING } },
                    verificationMethod: { type: Type.STRING },
                    dependencies: { type: Type.ARRAY, items: { type: Type.STRING } },
                    confidence: { type: Type.INTEGER },
                    source: { type: Type.STRING }
                },
                required: ["description"]
            }
        },
        edgeCases: {
            type: Type.ARRAY,
            items: {
                type: Type.OBJECT,
                properties: {
                    description: { type: Type.STRING },
                    required: { type: Type.BOOLEAN },
                    source: { type: Type.STRING }
                },
                required: ["description"]
            }
        },
        expectedBehaviors: {
            type: Type.ARRAY,
            items: {
                type: Type.OBJECT,
                properties: {
                    condition: { type: Type.STRING },
                    expectedBehavior: { type: Type.STRING },
                    source: { type: Type.STRING }
                },
                required: ["condition", "expectedBehavior"]
            }
        },
        testExpectations: {
            type: Type.ARRAY,
            items: {
                type: Type.OBJECT,
                properties: {
                    description: { type: Type.STRING },
                    expectedEvidence: { type: Type.ARRAY, items: { type: Type.STRING } },
                    source: { type: Type.STRING }
                },
                required: ["description"]
            }
        },
        evidenceRequirements: {
            type: Type.ARRAY,
            items: {
                type: Type.OBJECT,
                properties: {
                    type: { type: Type.STRING },
                    description: { type: Type.STRING },
                    required: { type: Type.BOOLEAN },
                    source: { type: Type.STRING }
                },
                required: ["type", "description"]
            }
        },
        subtasks: {
            type: Type.ARRAY,
            items: {
                type: Type.OBJECT,
                properties: {
                    title: { type: Type.STRING },
                    description: { type: Type.STRING },
                    estimatedMinutes: { type: Type.INTEGER },
                    confidence: { type: Type.INTEGER },
                    priority: { type: Type.STRING },
                    dependencies: { type: Type.ARRAY, items: { type: Type.STRING } },
                    affectedAreas: { type: Type.ARRAY, items: { type: Type.STRING } },
                    verificationCriteria: { type: Type.ARRAY, items: { type: Type.STRING } }
                },
                required: ["title", "estimatedMinutes"]
            }
        },
        ambiguities: { type: Type.ARRAY, items: { type: Type.STRING } },
        readinessScore: { type: Type.INTEGER }
    },
    required: ["summary", "readinessScore"]
};

async function generateContractForIssue(issueId) {
    try {
        const issue = await Issue.findById(issueId).populate('projectId');
        if (!issue) {
            throw new Error(`Issue ${issueId} not found`);
        }

        const truncateText = (text, maxLength) => {
            if (!text) return "Not provided";
            return text.length > maxLength ? text.substring(0, maxLength) + "... (truncated)" : text;
        };

        const projectDesc = truncateText(issue.projectId?.description, 1500);
        const issueDesc = truncateText(issue.description, 4000);

        console.log(`Generating contract for issue: ${issue.title} (ID: ${issue._id})`);

        const promptText = `
Project:
${issue.projectId?.title || "Unknown"}

Project Description:
${projectDesc}

Issue Type:
${issue.type}

Issue Priority:
${issue.priority}

Issue Title:
${issue.title}

Issue Description:
${issueDesc}
`;

        const fallbackJsonInstructions = `${SYSTEM_PROMPT}\n\nReturn ONLY a valid JSON object matching this top-level shape:\n{ "summary": string, "preconditions": string[], "strategicDirectives": [{ "description": string, "category": string, "priority": string }], "requirements": [{ "description": string, "category": string, "priority": string, "expectedOutcome": string, "verificationMethod": string, "evidenceTypes": string[], "confidence": number, "source": string }], "checkpoints": [{ "description": string, "type": string, "priority": string, "expectedOutcome": string, "evidenceRequirements": string[], "verificationMethod": string, "dependencies": string[], "confidence": number, "source": string }], "edgeCases": [{ "description": string, "required": boolean, "source": string }], "expectedBehaviors": [{ "condition": string, "expectedBehavior": string, "source": string }], "testExpectations": [{ "description": string, "expectedEvidence": string[], "source": string }], "evidenceRequirements": [{ "type": string, "description": string, "required": boolean, "source": string }], "subtasks": [{ "title": string, "description": string, "estimatedMinutes": number, "confidence": number, "priority": string, "dependencies": string[], "affectedAreas": string[], "verificationCriteria": string[] }], "ambiguities": string[], "readinessScore": number }`;

        const aiResult = await generateNativeGemini({
            task: "contract",
            contents: [{ role: 'user', parts: [{ text: promptText }] }],
            config: {
                systemInstruction: SYSTEM_PROMPT,
                temperature: 0.1,
                responseMimeType: "application/json",
                responseSchema: contractSchema,
            },
            fallbackMessages: [
                { role: "system", content: fallbackJsonInstructions },
                { role: "user", content: promptText },
            ],
            fallbackTemperature: 0.1,
            fallbackMaxTokens: 4096,
            fallbackResponseFormat: { type: "json_object" },
        });

        const response = { text: aiResult.text || "{}" };


        const defaults = {
            summary: "Automated verification contract generated from issue context.",
            preconditions: [],
            strategicDirectives: [],
            requirements: [],
            checkpoints: [],
            edgeCases: [],
            expectedBehaviors: [],
            testExpectations: [],
            evidenceRequirements: [],
            ambiguities: [],
            subtasks: [],
            readinessScore: 50
        };

        let rawResponse = response.text || "{}";
        let parsedContract = {};

        try {
            parsedContract = JSON.parse(rawResponse.trim());
            parsedContract = { ...defaults, ...parsedContract };
        } catch (err) {
            console.warn("JSON parse failed, attempting jsonrepair:", err.message);
            const { jsonrepair } = require('jsonrepair');
            try {
                parsedContract = JSON.parse(jsonrepair(rawResponse.trim()));
                parsedContract = { ...defaults, ...parsedContract };
            } catch (err2) {
                console.error("jsonrepair failed:", err2.message);
                parsedContract = defaults;
                console.warn("Falling back to default contract structure due to unparseable AI output.");
            }
        }

        // LLM Fallbacks if the model failed to generate required arrays
        if (!parsedContract.evidenceRequirements || parsedContract.evidenceRequirements.length === 0) {
            parsedContract.evidenceRequirements = [
                { type: 'CODE_DIFF', description: 'Source code changes implement the requested functionality', required: true, source: 'inferred' },
                { type: 'TEST', description: 'Automated tests cover the new logic', required: true, source: 'inferred' },
                { type: 'HUMAN_CONFIRMATION', description: 'Manual verification by QA or reviewer', required: true, source: 'inferred' }
            ];
        }
        if (!parsedContract.edgeCases || parsedContract.edgeCases.length === 0) {
            parsedContract.edgeCases = [
                { description: 'Handle unexpected null, undefined, or malformed inputs safely', required: true, source: 'inferred' },
                { description: 'Gracefully handle API rate limits or network failures', required: false, source: 'inferred' }
            ];
        }
        if (!parsedContract.testExpectations || parsedContract.testExpectations.length === 0) {
            parsedContract.testExpectations = [
                { description: 'Verify standard happy-path execution', expectedEvidence: ['Unit tests passing'], source: 'inferred' },
                { description: 'Verify error handling and failure modes', expectedEvidence: ['Integration tests'], source: 'inferred' }
            ];
        }

        const latestContract = await VerificationContract.findOne({ issueId: issue._id }).sort({ version: -1 });
        const nextVersion = latestContract ? latestContract.version + 1 : 1;

        if (latestContract && (latestContract.status === 'DRAFT' || latestContract.status === 'REVIEW_REQUIRED')) {
            latestContract.status = 'SUPERSEDED';
            await latestContract.save();
        }

        // Ensure subtasks have correct sources and calculate total server-side
        let totalMinutes = 0;
        const processedSubtasks = (parsedContract.subtasks || []).map(task => {
            const mins = parseInt(task.estimatedMinutes, 10) || 0;
            totalMinutes += mins;
            return {
                ...task,
                estimatedMinutes: mins,
                aiEstimatedMinutes: mins,
                source: 'ai',
                estimateSource: 'ai'
            };
        });

        // Map parsed JSON into the schema
        const contract = new VerificationContract({
            issueId: issue._id,
            version: nextVersion,
            status: 'DRAFT',
            source: 'ai',
            summary: parsedContract.summary,
            preconditions: parsedContract.preconditions || [],
            strategicDirectives: parsedContract.strategicDirectives || [],
            requirements: parsedContract.requirements || [],
            checkpoints: parsedContract.checkpoints || [],
            edgeCases: parsedContract.edgeCases || [],
            expectedBehaviors: parsedContract.expectedBehaviors || [],
            testExpectations: parsedContract.testExpectations || [],
            evidenceRequirements: parsedContract.evidenceRequirements || [],
            subtasks: processedSubtasks,
            totalEstimatedMinutes: totalMinutes,
            ambiguities: parsedContract.ambiguities || [],
            readinessScore: parsedContract.readinessScore || 0,
            confidence: 80 // Base AI confidence

        });

        await contract.save();
        return contract;
    } catch (error) {
        console.error("Error generating Verification Contract:", error);
        throw error;
    }
}

module.exports = {
    generateContractForIssue
};
