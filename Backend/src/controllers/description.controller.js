const crypto = require("crypto");
const { generateDescriptionDraft } = require("../services/description.service");
const { handleRouteError } = require("../utils/handleRouteError");

const WEAK_TITLES = new Set(["fix", "bug", "problem", "update", "test", "asdf", "hello", "issue"]);
const MAX_TITLE_LENGTH = 200;

async function generateDescription(req, res) {
  try {
    const { title, forceGenerate, projectContext } = req.body;

    // Validate title presence
    if (!title || typeof title !== 'string' || title.trim().length === 0) {
      return res.status(400).json({
        success: false,
        error: "A title is required before CodeSarthi can generate a description."
      });
    }

    const trimmedTitle = title.trim();

    if (trimmedTitle.length > MAX_TITLE_LENGTH) {
      return res.status(400).json({
        success: false,
        error: `Title is too long to generate a description. Maximum ${MAX_TITLE_LENGTH} characters allowed.`
      });
    }

    // Check for obviously unusable titles
    const isWeak = WEAK_TITLES.has(trimmedTitle.toLowerCase()) || trimmedTitle.length < 5;

    // We still allow generation if the frontend sends `forceGenerate: true`,
    // but the frontend should ideally warn the user first.
    if (isWeak && !forceGenerate) {
      return res.status(400).json({
        success: false,
        isWeakTitle: true,
        error: "This title is too broad to generate a reliable engineering description. Try something more specific."
      });
    }

    const safeContext =
      projectContext && typeof projectContext === "object" && !Array.isArray(projectContext)
        ? {
            name: typeof projectContext.name === "string" ? projectContext.name.trim() : "",
            description:
              typeof projectContext.description === "string"
                ? projectContext.description.trim()
                : "",
            type: typeof projectContext.type === "string" ? projectContext.type.trim() : "",
          }
        : {};

    // Call the Groq AI service
    const description = await generateDescriptionDraft(trimmedTitle, safeContext);

    // Return the response following CodeSarthi API conventions
    res.status(200).json({
      success: true,
      data: {
        generationId: `gen_${Date.now()}_${crypto.randomUUID().slice(0, 8)}`,
        description
      }
    });

  } catch (err) {
    // Overload / admission rejection
    if (err.code === "AI_OVERLOADED") {
      if (err.retryAfterMs) {
        res.setHeader("Retry-After", String(Math.ceil(err.retryAfterMs / 1000)));
      }
      return res.status(429).json({
        success: false,
        error: "Description generation is temporarily busy. Please retry shortly."
      });
    }

    if (err.code === "AI_DEADLINE_EXCEEDED") {
      return res.status(504).json({
        success: false,
        error: "Description generation timed out. Please try again."
      });
    }

    // Check if no healthy AI keys are configured / available
    if (
      err.code === "NO_HEALTHY_AI_KEYS" ||
      err.code === "AI_DRAINING" ||
      (err.message && err.message.includes("No healthy AI API keys"))
    ) {
      return res.status(503).json({
        success: false,
        error: "Description generation is temporarily unavailable because no AI providers are available."
      });
    }

    // Pass other errors to standard route error handler
    return handleRouteError(err, res);
  }
}

module.exports = {
  generateDescription
};
