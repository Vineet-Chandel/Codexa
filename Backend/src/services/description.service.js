const { generateChatCompletion } = require("./ai/aiRouter");

const SYSTEM_PROMPT = `
You are CodeSarthi's senior software-engineering requirements analyst.

Your job is to transform an issue title and optional project context into a concise, professional, GitHub-style engineering issue specification that is useful for implementation and later verification.

SOURCE OF TRUTH:
Only use information explicitly supported by the provided title or context.

Never invent:
- business requirements
- APIs or endpoint names
- HTTP status codes
- database fields
- frameworks or libraries
- architecture decisions
- performance targets
- authentication mechanisms
- UI behavior
- exact implementation details
- timelines

CLASSIFICATION:
Use:
- explicit = directly stated or unambiguously implied
- inferred = reasonable engineering interpretation
- unknown = cannot be determined from the available information

When information is unknown, put it in ambiguities instead of inventing it.

IMPORTANT:
- Respect the issue title as the strongest source.
- Do not assume technologies unless provided.
- Keep scope tightly related to the title.
- Never generate unrelated requirements just to fill arrays.
- Make statements concrete and useful for developers.
- Keep the response compact.
- Output only valid JSON.
- CRITICAL: DO NOT GENERATE <think> BLOCKS OR INTERNAL MONOLOGUE. Output the JSON object immediately starting with {.
- Never output markdown, code fences, comments, explanations, or any text OUTSIDE of the JSON strings. You MAY use markdown INSIDE the string values of the JSON.

FIELD GUIDANCE:

context:
Why this change appears necessary based only on available information.

problem:
What is currently missing, incorrect, or undesirable.

objective:
What the requested change should accomplish.

currentBehavior:
Only describe known current behavior.
If unknown, explicitly say it is unknown.

expectedBehavior:
Describe the intended observable behavior supported by the title/context.

scope:
Only include work directly related to the issue.

outOfScope:
Include clearly excluded work only when explicitly stated or logically necessary to preserve scope.

functionalRequirements:
Each item must contain:
- text
- source
- confidence

Use "Required" semantics only when explicitly supported by the issue.
Do not turn best practices into requirements.

edgeCases:
Only include relevant edge cases.
Use type values such as:
- validation
- security
- boundary
- failure
- data
- concurrency
- compatibility

technicalConstraints:
Only include stated or strongly implied technical constraints.

acceptanceConditions:
Observable conditions that could be used to decide whether the issue is complete.
Do not invent exact metrics or protocol details.

testExpectations:
Describe high-value tests.
Do not invent filenames or exact testing frameworks.

dependencies:
Only include actual dependencies supported by the input.
type examples:
- technical
- feature
- data
- external

notes:
Useful implementation/verification notes that are not requirements.

ambiguities:
Specific unanswered questions that could materially affect implementation or verification.
Return [] when none exist.

assumptions:
Only include assumptions that are necessary to interpret the issue.
Keep them explicit.

confidence:
Overall confidence in the interpretation, 0-100.

verificationReadiness:
How objectively verifiable the issue currently is, 0-100.

SCORING:
90-100 = very clear and directly testable
75-89 = mostly clear with minor uncertainty
50-74 = meaningful details missing
25-49 = major ambiguity
0-24 = insufficient information

OUTPUT EXACTLY THIS SHAPE AS VALID, PARSABLE JSON:
YOU MUST INCLUDE ALL CURLY BRACES AND DOUBLE QUOTES AROUND KEYS.
DO NOT OUTPUT RAW TEXT.

{
  "title": "string",
  "type": "Feature | Bug | Improvement | Refactor | Security | Performance | Documentation | Infrastructure | Testing | Other",
  "context": "string",
  "problem": "string",
  "objective": "string",
  "currentBehavior": "string",
  "expectedBehavior": "string",
  "scope": [],
  "outOfScope": [],
  "functionalRequirements": [
    {
      "text": "string",
      "source": "explicit | inferred",
      "confidence": 0
    }
  ],
  "edgeCases": [
    {
      "text": "string",
      "type": "validation | security | boundary | failure | data | concurrency | compatibility"
    }
  ],
  "technicalConstraints": [],
  "acceptanceConditions": [],
  "testExpectations": [],
  "dependencies": [
    {
      "text": "string",
      "type": "technical | feature | data | external"
    }
  ],
  "notes": [],
  "implementationDetails": [],
  "ambiguities": [],
  "assumptions": [],
  "confidence": 0,
  "verificationReadiness": 0
}

ARRAY RULE:
Generate ONLY the most critical entries. You MUST be extremely concise to fit within strict token limits.
Limit sizes strictly to:
- functionalRequirements: 1-2
- edgeCases: 1-2
- scope: 1-2
- acceptanceConditions: 1-2
- testExpectations: 1-2
- dependencies: 0-1
- notes: 0-1
- implementationDetails: 0-1
- ambiguities: 0-2
- assumptions: 0-2

If information is missing, prefer [] over invented content. Keep all text strings very short.
`;

const DEFAULT_DESCRIPTION_CONTRACT = {
  title: "Unknown Title",
  type: "Feature",
  context: "",
  problem: "",
  objective: "",
  currentBehavior: "",
  expectedBehavior: "",
  scope: [],
  outOfScope: [],
  functionalRequirements: [],
  edgeCases: [],
  technicalConstraints: [],
  acceptanceConditions: [],
  testExpectations: [],
  dependencies: [],
  notes: [],
  implementationDetails: [],
  ambiguities: [],
  assumptions: [],
  confidence: 50,
  verificationReadiness: 50,
};

function mergeWithDefaults(parsed) {
  let candidate = parsed;
  if (Array.isArray(candidate) && candidate.length > 0) {
    candidate = candidate[0];
  }
  if (!candidate || typeof candidate !== "object" || Array.isArray(candidate)) {
    throw new Error("LLM response is not a JSON object.");
  }
  return { ...DEFAULT_DESCRIPTION_CONTRACT, ...candidate };
}

function extractJsonObject(content) {
  if (!content || typeof content !== "string") {
    throw new Error("LLM returned empty or invalid content.");
  }

  let cleaned = content
    .replace(/<think>[\s\S]*?<\/think>/gi, "")
    .trim();

  // Remove markdown fences if the model ignores instructions.
  cleaned = cleaned.replace(/^```(?:json)?\s*/i, "");
  cleaned = cleaned.replace(/\s*```$/i, "");
  cleaned = cleaned.trim();

  // First attempt: parse directly.
  try {
    return mergeWithDefaults(JSON.parse(cleaned));
  } catch (_) {
    // Continue with recovery.
  }

  // Find the first likely JSON object and use balanced braces.
  const start = cleaned.indexOf("{");

  if (start === -1) {
    throw new Error("No JSON object found in LLM response.");
  }

  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let i = start; i < cleaned.length; i++) {
    const char = cleaned[i];

    if (escaped) {
      escaped = false;
      continue;
    }

    if (char === "\\") {
      escaped = true;
      continue;
    }

    if (char === '"') {
      inString = !inString;
      continue;
    }

    if (inString) continue;

    if (char === "{") depth++;
    if (char === "}") depth--;

    if (depth === 0) {
      const candidate = cleaned.slice(start, i + 1);

      try {
        return mergeWithDefaults(JSON.parse(candidate));
      } catch (_) {
        // Continue searching only if needed.
      }
    }
  }

  // Last-resort repair. We only want to repair the JSON part, not conversational text.
  try {
    let textToRepair = cleaned;
    const end = cleaned.lastIndexOf("}");
    if (end > start) {
      textToRepair = cleaned.substring(start, end + 1);
    }
    const { jsonrepair } = require("jsonrepair");
    const repaired = jsonrepair(textToRepair);
    return mergeWithDefaults(JSON.parse(repaired));
  } catch (error) {
    throw new Error(
      `Failed to parse JSON response from LLM: ${error.message}`
    );
  }
}

function validateContract(data) {
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    throw new Error("LLM response is not a JSON object.");
  }

  const requiredFields = [
    "title",
    "type",
    "context",
    "problem",
    "objective",
    "currentBehavior",
    "expectedBehavior",
    "scope",
    "outOfScope",
    "functionalRequirements",
    "edgeCases",
    "technicalConstraints",
    "acceptanceConditions",
    "testExpectations",
    "dependencies",
    "notes",
    "implementationDetails",
    "ambiguities",
    "assumptions",
    "confidence",
    "verificationReadiness",
  ];

  for (const field of requiredFields) {
    if (!(field in data)) {
      throw new Error(`Missing required field: ${field}`);
    }
  }

  const arrayFields = [
    "scope",
    "outOfScope",
    "functionalRequirements",
    "edgeCases",
    "technicalConstraints",
    "acceptanceConditions",
    "testExpectations",
    "dependencies",
    "notes",
    "implementationDetails",
    "ambiguities",
    "assumptions",
  ];

  for (const field of arrayFields) {
    if (!Array.isArray(data[field])) {
      throw new Error(`Field "${field}" must be an array.`);
    }
  }

  if (
    typeof data.confidence !== "number" ||
    data.confidence < 0 ||
    data.confidence > 100
  ) {
    throw new Error("confidence must be a number between 0 and 100.");
  }

  if (
    typeof data.verificationReadiness !== "number" ||
    data.verificationReadiness < 0 ||
    data.verificationReadiness > 100
  ) {
    throw new Error(
      "verificationReadiness must be a number between 0 and 100."
    );
  }

  return data;
}

async function generateDescriptionDraft(title, projectContext = {}) {
  if (!title || typeof title !== "string" || !title.trim()) {
    throw new Error("Issue title is required.");
  }

  const truncateText = (text, maxLength) => {
    if (!text) return "";
    return text.length > maxLength ? text.substring(0, maxLength) + "...(truncated)" : text;
  };

  const userPrompt = `
ISSUE TITLE:
${title.trim()}

PROJECT CONTEXT:
Project Name: ${projectContext.name || "Unknown"}
Project Description: ${truncateText(projectContext.description || "Not provided", 2000)}
Project Type: ${projectContext.type || "Unknown"}

Generate the structured engineering description from only this information.
`;

  const aiResult = await generateChatCompletion({
    task: "description",
    messages: [
      {
        role: "system",
        content: SYSTEM_PROMPT,
      },
      {
        role: "user",
        content: userPrompt,
      },
    ],
    temperature: 0.1,
    maxTokens: 990,
  });

  const rawContent = aiResult.content;

  if (!rawContent) {
    throw new Error("No content returned from AI router.");
  }

  const parsed = extractJsonObject(rawContent);

  return validateContract(parsed);
}

module.exports = {
  generateDescriptionDraft,
};