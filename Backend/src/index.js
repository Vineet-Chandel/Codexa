require("dotenv").config();
const express = require("express");
const Codexa = require("./configs/Database");
const app = express();
app.disable("x-powered-by");
app.set("trust proxy", 1);
const cors = require("cors");
const cookieParser = require("cookie-parser");

const http = require("http");
const server = http.createServer(app);
require("./Socket/dualChat")(server);

// Baseline HTTP security headers (no external dependency required)
app.use((req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    res.setHeader("X-XSS-Protection", "0");
    if (process.env.NODE_ENV === "production") {
        res.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
    }
    next();
});

app.use(express.json({
    verify: (req, res, buf) => {
        req.rawBody = buf;
    }
}));
app.use(cookieParser());

const allowedOrigins = Array.from(
    new Set(
        [process.env.AT_FRONT, process.env.AT_SYSTEM_API]
            .filter(Boolean)
            .map((origin) => origin.replace(/\/+$/, ""))
    )
);

app.use(
    cors({
        origin: (origin, callback) => {
            if (!origin) return callback(null, true);
            const normalized = origin.replace(/\/+$/, "");
            if (allowedOrigins.includes(normalized)) {
                return callback(null, true);
            }
            return callback(new Error("Origin not allowed by CORS"));
        },
        credentials: true
    })
);


const feedbackRouter = require("./routes/feedbackRoute");
const authRouter = require("./routes/authentication");
const profileRouter = require("./routes/profRouter");
const requestRouter = require("./routes/request");
const userPreference = require("./routes/userPreferennce");
const passwordManagment = require("./routes/passwordManagment");
const chatRouter = require("./routes/chatController");
const { startOutboxProcessor } = require("./workers/outboxProcessor");
const fileUpload = require("./routes/profilePic")
const redis = require("./configs/redis")
const cloudinary = require("cloudinary").v2;
const reviewRouter = require("./routes/review");
const newsletterRouter = require("./routes/newsLetterAPI");
const botRouter = require("./routes/bot.routes");
const goalsRouter = require("./routes/goalsRoute");
const schedulesRouter = require("./routes/schedulesRoute");
const teamRoutes = require("./routes/teamRoutes");
const noteRoutes = require("./routes/noteRoutes");
const folderRoutes = require("./routes/folderRoutes");
const descriptionRoutes = require("./routes/description.routes");
const personalProjectRoutes = require("./routes/personalProjectRoutes");
const githubRouter = require("./routes/githubRoutes");
const ttsRouter = require("./routes/tts.routes");
const evidenceSubmissionRoutes = require("./routes/evidenceSubmissionRoutes");
const webhookRouter = require("./routes/webhookRoutes");
const attachmentRoutes = require("./routes/attachmentRoutes");
const publicRoutes = require("./routes/publicRoutes");
const exploreRoutes = require("./routes/exploreRoutes");
const environmentRoutes = require("./routes/environmentRoutes");
const repoAnalyzerRoutes = require("./routes/repoAnalyzerRoutes");
require("./workers/evidenceCollectorWorker"); // Register worker
require("./workers/verificationContractWorker"); // Register VC generation worker
require("./workers/secrets/expirationWorker"); // Register secret expiration worker
require("./workers/secrets/rotationWorker"); // Register secret rotation worker
require("./workers/projectTasksWorker"); // Register project tasks worker
require("./workers/repoScanWorker"); // Register repo scan worker
cloudinary.config({
    cloud_name: process.env.CLOUD_NAME,
    api_key: process.env.CLOUD_KEY,
    api_secret: process.env.CLOUD_SECRET
});

app.use("/api", authRouter);
app.use("/api", profileRouter);
app.use("/api", requestRouter);
app.use("/api", userPreference);
app.use("/api", passwordManagment);
app.use("/api", fileUpload);
app.use("/api", chatRouter);
app.use("/api", feedbackRouter);
app.use("/api", reviewRouter);
app.use("/api", newsletterRouter);
app.use("/api", botRouter);
app.use("/api", goalsRouter);
app.use("/api", schedulesRouter);
app.use("/api", noteRoutes);
app.use("/api", folderRoutes);
app.use("/api", githubRouter);
app.use("/api", ttsRouter);
app.use("/api/teams", teamRoutes);
app.use("/api/issues", descriptionRoutes);
app.use("/api/issues", evidenceSubmissionRoutes);
app.use("/api/personal-projects", personalProjectRoutes);
app.use("/api/github/webhook", webhookRouter);
app.use("/api/attachments", attachmentRoutes);
app.use("/api/public", publicRoutes);
app.use("/api/explore", exploreRoutes);
app.use("/api/projects", environmentRoutes);
app.use("/api/repo-analyzer", repoAnalyzerRoutes);
app.use("/api", require("./routes/ledgerRoutes"));

app.use("/", authRouter);
app.use("/", profileRouter);
app.use("/", requestRouter);
app.use("/", userPreference);
app.use("/", passwordManagment);
app.use("/", fileUpload);
app.use("/", chatRouter);
app.use("/", feedbackRouter);
app.use("/", reviewRouter);
app.use("/", newsletterRouter);
app.use("/", botRouter);
app.use("/", goalsRouter);
app.use("/", schedulesRouter);
app.use("/", noteRoutes);
app.use("/", folderRoutes);
app.use("/", githubRouter);
app.use("/", ttsRouter);
app.use("/teams", teamRoutes);
app.use("/issues", descriptionRoutes);
app.use("/issues", evidenceSubmissionRoutes);
app.use("/personal-projects", personalProjectRoutes);
app.use("/attachments", attachmentRoutes);
app.use("/public", publicRoutes);
app.use("/explore", exploreRoutes);
const PORT = process.env.PORT || 8000;

(async () => {
    try {
        await Codexa();
        console.log("✅ Database connected successfully");

        await redis.connect();
        console.log("✅ Redis connected successfully");

        const { attachRedisSync, keyPool, validateAIConfig, shutdownAI } = require("./services/ai/aiRouter");
        const aiConfigCheck = validateAIConfig();
        if (!aiConfigCheck.ok) {
            for (const errMsg of aiConfigCheck.errors) console.error(`[AIRouter] Config error: ${errMsg}`);
        }
        for (const warnMsg of aiConfigCheck.warnings) {
            console.warn(`[AIRouter] Config warning: ${warnMsg}`);
        }
        keyPool.ensureInitialized();
        if (await attachRedisSync(redis)) {
            console.log("✅ AI Router Redis authoritative cooldown sync enabled");
        }

        const handleShutdown = async (sig) => {
            console.log(`[Server] Received ${sig}, draining connections...`);
            await shutdownAI().catch(() => {});
            server.close(() => {
                if (redis.isOpen) {
                    redis.quit().finally(() => process.exit(0));
                } else {
                    process.exit(0);
                }
            });
            setTimeout(() => process.exit(0), 5_000).unref();
        };
        process.once("SIGTERM", () => handleShutdown("SIGTERM"));
        process.once("SIGINT", () => handleShutdown("SIGINT"));

        if (process.env.ELEVENLABS_API_KEY) {
            console.log("✅ ElevenLabs API key: configured");
        } else {
            console.log("⚠️ ElevenLabs API key: NOT configured");
        }

        ['HINGLISH', 'ENGLISH', 'HINDI'].forEach(lang => {
            if (process.env[`ELEVENLABS_${lang}_VOICE_ID`]) {
                console.log(`✅ ElevenLabs ${lang} voice ID: configured`);
            } else {
                console.log(`⚠️ ElevenLabs ${lang} voice ID: NOT configured`);
            }
        });

        console.log(`✅ ElevenLabs model: ${process.env.ELEVENLABS_MODEL_ID || 'eleven_flash_v2_5'}`);

        server.listen(PORT, () => {
            console.log(`🚀 Server running at http://localhost:${PORT}`);
            startOutboxProcessor(); // Start the outbox processor loop
        });

    } catch (error) {
        console.error("❌ Startup failed:", error.message);
        process.exit(1);
    }
})();