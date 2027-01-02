/**
 * Scan Pipeline — Orchestrator
 * 
 * Manages the full scanning lifecycle:
 *   1. PREPARING  — Fetch repo content from GitHub
 *   2. DETECTING  — Detect languages and frameworks
 *   3. SCANNING   — Run deterministic scanner adapters in parallel
 *   4. NORMALIZING — Normalize, fingerprint, deduplicate findings
 *   5. TRIAGING   — Optional AI-assisted explanation / triage
 *   6. FINALIZING — Save results, compute summary
 * 
 * Security: Never executes arbitrary repo scripts. Applies resource limits.
 */

const fs = require("fs");
const path = require("path");
const os = require("os");
const crypto = require("crypto");
const { execFile } = require("child_process");

const RepoScan = require("../../models/repoScan");
const ScanFinding = require("../../models/scanFinding");
const { getInstallationAccessToken } = require("../githubService");
const { deduplicateFindings, rankFindings, computeSummary } = require("./findingNormalizer");
const { runSemgrep } = require("./scannerAdapters/semgrepAdapter");
const { runGitleaks } = require("./scannerAdapters/gitleaksAdapter");
const { runEslint } = require("./scannerAdapters/eslintAdapter");
const { runOsvScanner } = require("./scannerAdapters/osvAdapter");
const { triageFindings } = require("./aiTriageService");

// Stage definitions
const STAGES = ["preparing", "detecting", "scanning", "normalizing", "triaging", "finalizing"];

// Size and time limits
const MAX_REPO_SIZE_MB = 500;
const CLONE_TIMEOUT_MS = 5 * 60 * 1000;

/**
 * Initialize stage objects for a new scan.
 */
function initializeStages() {
  return STAGES.map(name => ({
    name,
    status: "pending",
    startedAt: null,
    completedAt: null,
    message: null
  }));
}

/**
 * Update a scan's stage status and persist it.
 */
async function updateStage(scan, stageName, status, message = null) {
  const stage = scan.stages.find(s => s.name === stageName);
  if (stage) {
    stage.status = status;
    if (status === "running" && !stage.startedAt) stage.startedAt = new Date();
    if (status === "completed" || status === "failed") stage.completedAt = new Date();
    if (message) stage.message = message;
  }
  await scan.save();
}

/**
 * Update a tool result entry on the scan.
 */
async function updateToolResult(scan, toolName, updates) {
  const tool = scan.toolResults.find(t => t.tool === toolName);
  if (tool) {
    Object.assign(tool, updates);
  }
  await scan.save();
}

/**
 * Run the full scan pipeline.
 * 
 * @param {string} scanId - The RepoScan document ID
 * @returns {Promise<void>}
 */
async function executeScanPipeline(scanId) {
  const scan = await RepoScan.findById(scanId);
  if (!scan) throw new Error(`Scan ${scanId} not found`);

  // Prevent duplicate execution
  if (scan.status !== "queued") {
    console.warn(`[ScanPipeline] Scan ${scanId} is already ${scan.status}, skipping`);
    return;
  }

  scan.status = "running";
  scan.startedAt = new Date();
  await scan.save();

  let targetDir = null;

  try {
    // ─── STAGE 1: PREPARING ───
    await updateStage(scan, "preparing", "running", "Fetching repository content...");
    targetDir = await fetchRepository(scan);
    await updateStage(scan, "preparing", "completed", "Repository fetched");

    // ─── STAGE 2: DETECTING ───
    await updateStage(scan, "detecting", "running", "Detecting languages and frameworks...");
    const { languages, frameworks } = detectLanguages(targetDir);
    scan.languages = languages;
    scan.frameworks = frameworks;
    await scan.save();
    await updateStage(scan, "detecting", "completed", `Found: ${languages.join(", ") || "none"}`);

    // ─── STAGE 3: SCANNING ───
    await updateStage(scan, "scanning", "running", "Running security and quality scanners...");
    const allFindings = await runScanners(scan, targetDir);
    await updateStage(scan, "scanning", "completed", `Scanners complete`);

    // ─── STAGE 4: NORMALIZING ───
    await updateStage(scan, "normalizing", "running", "Normalizing and deduplicating findings...");
    const deduplicated = deduplicateFindings(allFindings);
    const ranked = rankFindings(deduplicated);
    await updateStage(scan, "normalizing", "completed", `${ranked.length} unique findings`);

    // ─── STAGE 5: TRIAGING ───
    let finalFindings = ranked;
    if (scan.aiTriageEnabled && ranked.length > 0) {
      await updateStage(scan, "triaging", "running", "AI reviewing findings...");
      try {
        finalFindings = await triageFindings(ranked);
        await updateStage(scan, "triaging", "completed", "AI review complete");
      } catch (triageErr) {
        console.error("[ScanPipeline] AI triage failed:", triageErr.message);
        await updateStage(scan, "triaging", "failed", triageErr.message);
        // Continue with un-triaged findings — never block on AI failure
      }
    } else {
      await updateStage(scan, "triaging", "skipped", scan.aiTriageEnabled ? "No findings to triage" : "AI triage disabled");
    }

    // ─── STAGE 6: FINALIZING ───
    await updateStage(scan, "finalizing", "running", "Saving results...");

    // Persist findings
    const findingDocs = finalFindings.map(f => ({
      ...f,
      scanId: scan._id,
      userId: scan.userId
    }));

    if (findingDocs.length > 0) {
      await ScanFinding.insertMany(findingDocs, { ordered: false }).catch(err => {
        // Handle duplicate fingerprints gracefully
        if (err.code !== 11000) throw err;
        console.warn("[ScanPipeline] Some duplicate findings skipped");
      });
    }

    // Compute and save summary
    scan.summary = computeSummary(finalFindings);
    scan.status = "completed";
    scan.completedAt = new Date();
    scan.duration = Date.now() - scan.startedAt.getTime();
    await scan.save();

    await updateStage(scan, "finalizing", "completed", "Report ready");
    console.log(`[ScanPipeline] Scan ${scanId} completed: ${scan.summary.total} findings`);

  } catch (error) {
    console.error(`[ScanPipeline] Scan ${scanId} failed:`, error.message);
    scan.status = "failed";
    scan.error = error.message;
    scan.completedAt = new Date();
    scan.duration = scan.startedAt ? Date.now() - scan.startedAt.getTime() : 0;

    // Mark current running stage as failed
    const runningStage = scan.stages.find(s => s.status === "running");
    if (runningStage) {
      runningStage.status = "failed";
      runningStage.completedAt = new Date();
      runningStage.message = error.message;
    }

    await scan.save();
  } finally {
    // Cleanup temporary directory
    if (targetDir) {
      try {
        fs.rmSync(targetDir, { recursive: true, force: true });
      } catch (cleanupErr) {
        console.warn("[ScanPipeline] Cleanup failed:", cleanupErr.message);
      }
    }
  }
}

/**
 * Fetch repository content from GitHub into a temporary directory.
 */
async function fetchRepository(scan) {
  const tmpDir = path.join(os.tmpdir(), `codesarthi-scan-${scan._id}-${Date.now()}`);
  fs.mkdirSync(tmpDir, { recursive: true });

  if (scan.installationId) {
    // Use GitHub API to download tarball
    const token = await getInstallationAccessToken(scan.installationId);
    const tarballUrl = `https://api.github.com/repos/${scan.repoOwner}/${scan.repoName}/tarball/${scan.branch || "HEAD"}`;

    await new Promise((resolve, reject) => {
      execFile("curl", [
        "-sL",
        "-H", `Authorization: token ${token}`,
        "-H", "Accept: application/vnd.github+json",
        "-H", "User-Agent: Codexa-App",
        tarballUrl,
        "-o", path.join(tmpDir, "repo.tar.gz")
      ], { timeout: CLONE_TIMEOUT_MS }, (err) => {
        if (err) return reject(new Error(`Failed to download repo: ${err.message}`));
        resolve();
      });
    });

    // Extract tarball
    await new Promise((resolve, reject) => {
      execFile("tar", [
        "xzf", path.join(tmpDir, "repo.tar.gz"),
        "-C", tmpDir,
        "--strip-components=1"
      ], { timeout: 60000 }, (err) => {
        if (err) return reject(new Error(`Failed to extract repo: ${err.message}`));
        resolve();
      });
    });

    // Remove the tarball
    try { fs.unlinkSync(path.join(tmpDir, "repo.tar.gz")); } catch {}

    // Verify size
    const sizeBytes = getDirSize(tmpDir);
    if (sizeBytes > MAX_REPO_SIZE_MB * 1024 * 1024) {
      throw new Error(`Repository exceeds ${MAX_REPO_SIZE_MB}MB size limit`);
    }

    // Try to get the actual commit SHA
    try {
      const axios = require("axios");
      const branchRes = await axios.get(
        `https://api.github.com/repos/${scan.repoOwner}/${scan.repoName}/branches/${scan.branch || "main"}`,
        {
          headers: {
            Authorization: `token ${token}`,
            Accept: "application/vnd.github+json",
            "User-Agent": "Codexa-App"
          }
        }
      );
      scan.commitSha = branchRes.data?.commit?.sha?.slice(0, 7) || null;
      await scan.save();
    } catch { /* non-critical */ }

  } else {
    throw new Error("No GitHub installation configured for this repository. Please connect your repository through the GitHub integration.");
  }

  return tmpDir;
}

/**
 * Detect languages and frameworks in a directory.
 */
function detectLanguages(targetDir) {
  const languages = new Set();
  const frameworks = new Set();
  const extensionMap = {
    ".js": "JavaScript", ".jsx": "JavaScript", ".mjs": "JavaScript", ".cjs": "JavaScript",
    ".ts": "TypeScript", ".tsx": "TypeScript",
    ".py": "Python",
    ".go": "Go",
    ".rs": "Rust",
    ".java": "Java",
    ".rb": "Ruby",
    ".php": "PHP",
    ".c": "C", ".h": "C",
    ".cpp": "C++", ".hpp": "C++", ".cc": "C++",
    ".cs": "C#",
    ".swift": "Swift",
    ".kt": "Kotlin",
    ".vue": "JavaScript",
    ".svelte": "JavaScript"
  };

  const frameworkIndicators = {
    "package.json": (content) => {
      try {
        const pkg = JSON.parse(content);
        const deps = { ...pkg.dependencies, ...pkg.devDependencies };
        if (deps.react) frameworks.add("React");
        if (deps.next) frameworks.add("Next.js");
        if (deps.vue) frameworks.add("Vue");
        if (deps.angular || deps["@angular/core"]) frameworks.add("Angular");
        if (deps.express) frameworks.add("Express");
        if (deps.fastify) frameworks.add("Fastify");
        if (deps.nestjs || deps["@nestjs/core"]) frameworks.add("NestJS");
        if (deps.vite) frameworks.add("Vite");
      } catch {}
    },
    "requirements.txt": () => frameworks.add("Python"),
    "Pipfile": () => frameworks.add("Python"),
    "manage.py": () => frameworks.add("Django"),
    "go.mod": () => frameworks.add("Go Modules"),
    "Cargo.toml": () => frameworks.add("Rust/Cargo"),
    "Gemfile": () => frameworks.add("Ruby/Bundler")
  };

  // Scan files (limited depth to avoid huge repos)
  function scanDir(dir, depth = 0) {
    if (depth > 4) return;
    try {
      const entries = fs.readdirSync(dir, { withFileTypes: true });
      for (const entry of entries) {
        if (entry.name.startsWith(".") || entry.name === "node_modules" || entry.name === "vendor" || entry.name === "__pycache__") continue;
        const fullPath = path.join(dir, entry.name);

        if (entry.isFile()) {
          const ext = path.extname(entry.name).toLowerCase();
          if (extensionMap[ext]) languages.add(extensionMap[ext]);

          if (frameworkIndicators[entry.name]) {
            try {
              const content = fs.readFileSync(fullPath, "utf8");
              frameworkIndicators[entry.name](content);
            } catch {}
          }
        } else if (entry.isDirectory()) {
          scanDir(fullPath, depth + 1);
        }
      }
    } catch {}
  }

  scanDir(targetDir);
  return {
    languages: Array.from(languages),
    frameworks: Array.from(frameworks)
  };
}

/**
 * Run all applicable scanners in parallel.
 */
async function runScanners(scan, targetDir) {
  // Initialize tool results
  scan.toolResults = [
    { tool: "semgrep", status: "pending" },
    { tool: "gitleaks", status: "pending" },
    { tool: "eslint", status: "pending" },
    { tool: "osv-scanner", status: "pending" }
  ];
  await scan.save();

  // Run all scanners concurrently
  const [semgrepResult, gitleaksResult, eslintResult, osvResult] = await Promise.allSettled([
    (async () => {
      await updateToolResult(scan, "semgrep", { status: "running" });
      const start = Date.now();
      const result = await runSemgrep(targetDir);
      await updateToolResult(scan, "semgrep", {
        status: result.status,
        findingsCount: result.findings.length,
        duration: Date.now() - start,
        error: result.error,
        version: result.version
      });
      return result;
    })(),
    (async () => {
      await updateToolResult(scan, "gitleaks", { status: "running" });
      const start = Date.now();
      const result = await runGitleaks(targetDir);
      await updateToolResult(scan, "gitleaks", {
        status: result.status,
        findingsCount: result.findings.length,
        duration: Date.now() - start,
        error: result.error,
        version: result.version
      });
      return result;
    })(),
    (async () => {
      await updateToolResult(scan, "eslint", { status: "running" });
      const start = Date.now();
      const result = await runEslint(targetDir);
      await updateToolResult(scan, "eslint", {
        status: result.status,
        findingsCount: result.findings.length,
        duration: Date.now() - start,
        error: result.error,
        version: result.version
      });
      return result;
    })(),
    (async () => {
      await updateToolResult(scan, "osv-scanner", { status: "running" });
      const start = Date.now();
      const result = await runOsvScanner(targetDir);
      await updateToolResult(scan, "osv-scanner", {
        status: result.status,
        findingsCount: result.findings.length,
        duration: Date.now() - start,
        error: result.error,
        version: result.version
      });
      return result;
    })()
  ]);

  // Collect all findings from successful scanners
  const allFindings = [];
  for (const result of [semgrepResult, gitleaksResult, eslintResult, osvResult]) {
    if (result.status === "fulfilled" && result.value.findings) {
      allFindings.push(...result.value.findings);
    }
  }

  return allFindings;
}

/**
 * Get total directory size in bytes (recursive, max depth 6).
 */
function getDirSize(dir, depth = 0) {
  if (depth > 6) return 0;
  let total = 0;
  try {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isFile()) {
        total += fs.statSync(fullPath).size;
      } else if (entry.isDirectory() && !entry.name.startsWith(".")) {
        total += getDirSize(fullPath, depth + 1);
      }
    }
  } catch {}
  return total;
}

module.exports = {
  executeScanPipeline,
  initializeStages,
  STAGES
};
