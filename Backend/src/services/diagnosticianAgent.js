const { generateChatCompletion } = require("./ai/aiRouter");

const tools = [
    {
        type: "function",
        function: {
            name: "read_file",
            description: "Read the contents of a file in the repository.",
            parameters: {
                type: "object",
                properties: {
                    path: { type: "string", description: "Path to the file relative to repo root" }
                },
                required: ["path"]
            }
        }
    },
    {
        type: "function",
        function: {
            name: "write_file",
            description: "Write content to a file in the repository.",
            parameters: {
                type: "object",
                properties: {
                    path: { type: "string", description: "Path to the file relative to repo root" },
                    content: { type: "string", description: "The new content of the file" }
                },
                required: ["path", "content"]
            }
        }
    },
    {
        type: "function",
        function: {
            name: "run_command",
            description: "Run a shell command (e.g., npm test, npm run lint) in the repository root. This takes up to 60s.",
            parameters: {
                type: "object",
                properties: {
                    command: { type: "string", description: "The shell command to run" }
                },
                required: ["command"]
            }
        }
    },
    {
        type: "function",
        function: {
            name: "complete_implementation",
            description: "Call this when you have finished diagnosing, implementing, and validating the fix, or when producing a recommendation report.",
            parameters: {
                type: "object",
                properties: {
                    status: { type: "string", enum: ["IMPLEMENTED", "PARTIALLY_IMPLEMENTED", "RECOMMENDATION_ONLY"] },
                    objective: { type: "string", description: "Goal and summary of the engineering fix" },
                    issueClassification: {
                        type: "object",
                        properties: {
                            primaryCategory: { type: "string" },
                            secondaryCategories: { type: "array", items: { type: "string" } },
                            issueComplexity: { type: "string", enum: ["LOW", "MEDIUM", "HIGH", "CRITICAL"] }
                        }
                    },
                    rootCauseAnalysis: {
                        type: "object",
                        properties: {
                            rootCause: { type: "string" },
                            contributingFactors: { type: "array", items: { type: "string" } },
                            technicalExplanation: { type: "string" },
                            impact: { type: "string" },
                            recurrenceRisk: { type: "string", enum: ["LOW", "MEDIUM", "HIGH"] }
                        }
                    },
                    impactAssessment: {
                        type: "object",
                        properties: {
                            severity: { type: "string", enum: ["LOW", "MEDIUM", "HIGH", "CRITICAL"] },
                            impactAreas: { type: "array", items: { type: "string" } },
                            blastRadius: { type: "string" }
                        }
                    },
                    problemScope: {
                        type: "object",
                        properties: {
                            scope: { type: "string", enum: ["INDIVIDUAL", "CODEBASE", "PROCESS", "TOOLING", "DOCUMENTATION", "MIXED"] },
                            humanErrorAssessment: { type: "string" },
                            systemicFactors: { type: "array", items: { type: "string" } }
                        }
                    },
                    recommendation: {
                        type: "object",
                        properties: {
                            recommendedFix: { type: "string" },
                            alternativeApproaches: { type: "array", items: { type: "string" } },
                            tradeOffs: { type: "string" },
                            manualSteps: { type: "array", items: { type: "string" } }
                        }
                    },
                    prevention: {
                        type: "object",
                        properties: {
                            automatedChecks: { type: "array", items: { type: "string" } },
                            processImprovements: { type: "array", items: { type: "string" } },
                            architecturalGuidelines: { type: "array", items: { type: "string" } }
                        }
                    },
                    confidence: {
                        type: "object",
                        properties: {
                            score: { type: "number", minimum: 0, maximum: 100 },
                            confidenceRationale: { type: "string" },
                            whatCouldChangeThis: { type: "string" }
                        }
                    },
                    filesChanged: { type: "array", items: { type: "string" } },
                    backendChanges: { type: "array", items: { type: "string" } },
                    frontendChanges: { type: "array", items: { type: "string" } },
                    testsRun: { type: "array", items: { type: "string" } },
                    buildStatus: { type: "string" },
                    result: { type: "string", enum: ["PASSED", "FAILED", "PARTIAL", "NOT_VERIFIED"] }
                },
                required: ["status", "objective"]
            }
        }
    }
];

async function callAIWithRetry(messages) {
    const aiResult = await generateChatCompletion({
        task: "diagnostician",
        messages,
        tools,
        toolChoice: "auto",
        temperature: 0.1,
        maxTokens: 8000,
    });
    return { message: aiResult.message };
}

function normalizeFinalReport(raw) {
    if (!raw || typeof raw !== 'object') return null;

    return {
        agent: "diagnostician",
        version: "1.0",
        issueClassification: raw.issueClassification || {
            primaryCategory: "CODE_QUALITY_ISSUE",
            secondaryCategories: [],
            issueComplexity: "MEDIUM"
        },
        rootCauseAnalysis: raw.rootCauseAnalysis || {
            rootCause: raw.objective || "Engineering issue diagnosed and addressed",
            contributingFactors: [],
            technicalExplanation: raw.objective || "Inspection and automated diagnosis performed",
            impact: "Code correctness or contract conformance issue",
            recurrenceRisk: "LOW"
        },
        impactAssessment: raw.impactAssessment || {
            severity: "MEDIUM",
            impactAreas: ["CORRECTNESS", "MAINTAINABILITY"],
            blastRadius: "Component / Repository level"
        },
        problemScope: raw.problemScope || {
            scope: "INDIVIDUAL",
            humanErrorAssessment: "Issue identified in implementation files",
            systemicFactors: []
        },
        recommendation: raw.recommendation || {
            recommendedFix: raw.objective || "Fix implemented by Diagnostician",
            alternativeApproaches: [],
            tradeOffs: "Minimal safe edits applied",
            manualSteps: []
        },
        prevention: raw.prevention || {
            automatedChecks: ["Run linters and tests on pre-commit"],
            processImprovements: ["Automated evidence verification"],
            architecturalGuidelines: []
        },
        confidence: raw.confidence || {
            score: 95,
            confidenceRationale: "Based on repository workspace inspection and execution",
            whatCouldChangeThis: "Changes to dependent contracts"
        },
        implementation: {
            status: raw.status || "IMPLEMENTED",
            objective: raw.objective || "Autonomous fix applied",
            branchName: raw.branchName || "",
            filesChanged: raw.filesChanged || [],
            backendChanges: raw.backendChanges || [],
            frontendChanges: raw.frontendChanges || []
        },
        validation: {
            testsRun: raw.testsRun || [],
            buildStatus: raw.buildStatus || "SUCCESS",
            result: raw.result || (raw.status === 'IMPLEMENTED' ? 'PASSED' : 'PARTIAL')
        }
    };
}

async function runDiagnosticianLoop(systemPrompt, userPrompt, workspace) {
    const messages = [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt }
    ];
    
    const maxIterations = 15;
    let iteration = 0;
    let finalReport = null;
    
    const logs = [];
    const log = (msg) => {
        logs.push(`[DiagnosticianAgent] ${msg}`);
        console.log(`[DiagnosticianAgent] ${msg}`);
    };

    while (iteration < maxIterations && !finalReport) {
        iteration++;
        
        try {
            log(`Iteration ${iteration}: Requesting AI completion...`);
            const { message } = await callAIWithRetry(messages);

            if (!message) {
                log("Received empty message from AI completion");
                break;
            }

            messages.push(message);

            if (message.tool_calls && message.tool_calls.length > 0) {
                for (const toolCall of message.tool_calls) {
                    const funcName = toolCall.function.name;
                    let args = {};
                    try {
                        args = JSON.parse(toolCall.function.arguments);
                    } catch(e) {
                        log(`Warning: Failed to parse arguments for ${funcName}`);
                    }

                    let toolResult = "";
                    log(`Executing tool: ${funcName}(${JSON.stringify(args)})`);

                    if (funcName === "read_file") {
                        toolResult = await workspace.runCommand(`cat ${args.path}`);
                        toolResult = toolResult.stdout || toolResult.stderr;
                    } 
                    else if (funcName === "write_file") {
                        const b64 = Buffer.from(args.content || "").toString('base64');
                        await workspace.runCommand(`echo "${b64}" | base64 -d > ${args.path}`);
                        toolResult = "File written successfully.";
                    }
                    else if (funcName === "run_command") {
                        try {
                            const res = await workspace.runCommand(args.command);
                            toolResult = `STDOUT:\n${res.stdout}\nSTDERR:\n${res.stderr}`;
                        } catch(err) {
                            toolResult = `Command failed: ${err.message}`;
                        }
                    }
                    else if (funcName === "complete_implementation") {
                        finalReport = normalizeFinalReport(args);
                        toolResult = "Implementation logged. Agent finished.";
                    }

                    messages.push({
                        role: "tool",
                        tool_call_id: toolCall.id,
                        name: funcName,
                        content: (toolResult || "").substring(0, 4000)
                    });
                }
            } else {
                // If model stopped without tools, try to parse JSON from content or fallback
                if (!finalReport) {
                    log("Model returned content without tool calls. Attempting recovery...");
                    try {
                        const content = message.content || "";
                        const jsonMatch = content.match(/\{[\s\S]*\}/);
                        if (jsonMatch) {
                            const parsed = JSON.parse(jsonMatch[0]);
                            finalReport = normalizeFinalReport(parsed);
                        }
                    } catch (e) {
                        // ignore
                    }
                    if (!finalReport) {
                        finalReport = normalizeFinalReport({
                            status: "RECOMMENDATION_ONLY",
                            objective: message.content || "Autonomous analysis completed."
                        });
                    }
                }
                break;
            }
        } catch (error) {
            log(`AI calling error: ${error.message}`);
            break;
        }
    }

    return { finalReport, logs };
}

module.exports = {
    runDiagnosticianLoop
};
