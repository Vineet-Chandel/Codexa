const jwt = require("jsonwebtoken");
const axios = require("axios");
const redis = require("../configs/redis");
const { validateOwnerRepo, validateCommitSha } = require("../utils/githubConnection");

const GITHUB_API_TIMEOUT_MS = 10_000;
const GITHUB_TREE_TIMEOUT_MS = 15_000;
const TOKEN_CACHE_TTL_SEC = 50 * 60; // GitHub installation tokens live 60m; cache 50m safely
const TOKEN_CACHE_PREFIX = "codexa:github:inst_token:";
const inMemoryTokenCache = new Map();

function githubHeaders(authValue, accept = "application/vnd.github+json") {
  const headers = {
    Accept: accept,
    "User-Agent": "Codexa-App",
    "X-GitHub-Api-Version": "2022-11-28",
  };
  if (authValue) {
    headers.Authorization = authValue;
  }
  return headers;
}

function isProductionEnv() {
  return process.env.NODE_ENV === "production";
}

function encodeRepoPath(filePath) {
  if (typeof filePath !== "string" || !filePath.trim()) {
    throw new Error("Invalid file path");
  }
  const normalized = filePath.replace(/^\/+/, "");
  const segments = normalized.split("/");
  if (segments.some((seg) => seg === "" || seg === "." || seg === ".." || seg.includes("\0"))) {
    throw new Error("Invalid file path segment");
  }
  return segments.map((seg) => encodeURIComponent(seg)).join("/");
}

function formatGithubError(error, fallbackMessage) {
  const status = error?.response?.status;
  const remaining = error?.response?.headers?.["x-ratelimit-remaining"];
  if (status === 403 && remaining === "0") {
    const err = new Error("GitHub API rate limit exceeded. Please try again shortly.");
    err.status = 429;
    return err;
  }
  if (status === 404) {
    const err = new Error("GitHub resource or installation was not found.");
    err.status = 404;
    return err;
  }
  if (status === 401) {
    const err = new Error("GitHub authentication failed. Please reconnect GitHub.");
    err.status = 401;
    return err;
  }
  if (status === 403) {
    const err = new Error("GitHub denied access to this resource or installation is suspended.");
    err.status = 403;
    return err;
  }
  const err = new Error(fallbackMessage || error?.message || "GitHub request failed");
  err.status = status || 502;
  return err;
}

async function getCachedInstallationToken(installationId) {
  const cacheKey = `${TOKEN_CACHE_PREFIX}${installationId}`;
  const memEntry = inMemoryTokenCache.get(String(installationId));
  if (memEntry && memEntry.expiresAt > Date.now()) {
    return memEntry.token;
  }
  if (memEntry) {
    inMemoryTokenCache.delete(String(installationId));
  }

  try {
    if (redis && redis.isOpen) {
      const cached = await redis.get(cacheKey);
      if (cached) {
        inMemoryTokenCache.set(String(installationId), {
          token: cached,
          expiresAt: Date.now() + 5 * 60 * 1000,
        });
        return cached;
      }
    }
  } catch {
    // Best-effort cache read
  }
  return null;
}

async function setCachedInstallationToken(installationId, token, expiresAtIso) {
  const now = Date.now();
  const parsedExpiry = expiresAtIso ? Date.parse(expiresAtIso) : now + 60 * 60 * 1000;
  const safeExpiry = Math.max(now + 60_000, parsedExpiry - 5 * 60 * 1000);
  const ttlSec = Math.max(60, Math.min(TOKEN_CACHE_TTL_SEC, Math.floor((safeExpiry - now) / 1000)));

  inMemoryTokenCache.set(String(installationId), {
    token,
    expiresAt: safeExpiry,
  });

  // Bound in-memory cache size
  if (inMemoryTokenCache.size > 500) {
    const firstKey = inMemoryTokenCache.keys().next().value;
    if (firstKey !== undefined) inMemoryTokenCache.delete(firstKey);
  }

  try {
    if (redis && redis.isOpen) {
      await redis.set(`${TOKEN_CACHE_PREFIX}${installationId}`, token, { EX: ttlSec });
    }
  } catch {
    // Best-effort cache write
  }
}

async function invalidateInstallationTokenCache(installationId) {
  if (!installationId) return;
  inMemoryTokenCache.delete(String(installationId));
  try {
    if (redis && redis.isOpen) {
      await redis.del(`${TOKEN_CACHE_PREFIX}${installationId}`);
    }
  } catch {
    // Best-effort cache clear
  }
}

function getPrivateKey() {
  const key = process.env.GITHUB_APP_PRIVATE_KEY;
  if (!key) return null;
  if (key.startsWith("SHA256:") || key === "GITHUB_APP_PRIVATE_KEY" || !key.includes("PRIVATE KEY")) {
    return null;
  }
  return key.replace(/\\n/g, "\n");
}

function generateAppJwt() {
  const privateKey = getPrivateKey();
  if (!privateKey) {
    throw new Error("GitHub App private key is not configured or is a placeholder");
  }

  const appId = process.env.GITHUB_APP_ID;
  if (!appId || appId === "GITHUB_APP_ID") {
    throw new Error("GITHUB_APP_ID is not configured in .env. Please add your GitHub App ID.");
  }

  const payload = {
    iat: Math.floor(Date.now() / 1000) - 60,
    exp: Math.floor(Date.now() / 1000) + (10 * 60),
    iss: appId,
  };

  return jwt.sign(payload, privateKey, { algorithm: "RS256" });
}

async function getInstallationAccessToken(installationId) {
  const parsedId = Number(installationId);
  if (!Number.isInteger(parsedId) || parsedId <= 0 || parsedId === 99999) {
    throw new Error("Invalid GitHub installation ID");
  }

  const cached = await getCachedInstallationToken(parsedId);
  if (cached) {
    return cached;
  }

  try {
    const appJwt = generateAppJwt();
    const response = await axios.post(
      `https://api.github.com/app/installations/${parsedId}/access_tokens`,
      {},
      {
        timeout: GITHUB_API_TIMEOUT_MS,
        headers: githubHeaders(`Bearer ${appJwt}`),
      }
    );
    const token = response.data.token;
    await setCachedInstallationToken(parsedId, token, response.data.expires_at);
    return token;
  } catch (error) {
    console.error("Failed to get installation access token:", error.message);
    if (error.response && error.response.status === 401) {
      throw new Error("GitHub rejected the request (401 Unauthorized). Please verify that your GITHUB_APP_ID and GITHUB_APP_PRIVATE_KEY in .env are correct and match each other.");
    }
    throw formatGithubError(error, "Unable to mint GitHub installation token");
  }
}

async function getInstallationDetails(installationId) {
  const parsedId = Number(installationId);
  if (!Number.isInteger(parsedId) || parsedId <= 0) {
    throw new Error("Invalid GitHub installation ID");
  }
  try {
    const appJwt = generateAppJwt();
    const response = await axios.get(
      `https://api.github.com/app/installations/${parsedId}`,
      {
        timeout: GITHUB_API_TIMEOUT_MS,
        headers: githubHeaders(`Bearer ${appJwt}`),
      }
    );
    return response.data;
  } catch (error) {
    console.error("Failed to fetch installation details:", error.message);
    throw formatGithubError(error, "Unable to retrieve GitHub App installation details");
  }
}

async function exchangeOAuthCode(code) {
  if (!code || typeof code !== "string") {
    throw new Error("GitHub authorization code is missing");
  }
  const clientId = (process.env.GITHUB_CLIENT_ID || "").trim();
  const clientSecret = (process.env.GITHUB_CLIENT_SECRET || "").trim();
  if (!clientId || !clientSecret) {
    throw new Error("GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET must be configured.");
  }

  const response = await axios.post(
    "https://github.com/login/oauth/access_token",
    {
      client_id: clientId,
      client_secret: clientSecret,
      code,
    },
    {
      timeout: GITHUB_API_TIMEOUT_MS,
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        "User-Agent": "Codexa-App",
      },
    }
  );

  if (response.data?.error) {
    throw new Error(response.data.error_description || response.data.error || "GitHub OAuth token exchange failed");
  }
  if (!response.data?.access_token) {
    throw new Error("GitHub OAuth did not return an access token");
  }
  return response.data;
}

async function getOAuthUser(accessToken) {
  try {
    const response = await axios.get("https://api.github.com/user", {
      timeout: GITHUB_API_TIMEOUT_MS,
      headers: githubHeaders(`Bearer ${accessToken}`),
    });
    return response.data;
  } catch (error) {
    throw formatGithubError(error, "Unable to fetch authenticated GitHub user profile");
  }
}

async function getUserInstallations(accessToken) {
  try {
    const installations = [];
    for (let page = 1; page <= 5; page += 1) {
      const response = await axios.get("https://api.github.com/user/installations", {
        params: { per_page: 100, page },
        timeout: GITHUB_API_TIMEOUT_MS,
        headers: githubHeaders(`Bearer ${accessToken}`),
      });
      const batch = response.data?.installations || [];
      installations.push(...batch);
      if (batch.length < 100) break;
    }
    return installations;
  } catch (error) {
    throw formatGithubError(error, "Unable to verify GitHub App installations for this user");
  }
}

async function revokeOAuthToken(accessToken) {
  const clientId = (process.env.GITHUB_CLIENT_ID || "").trim();
  const clientSecret = (process.env.GITHUB_CLIENT_SECRET || "").trim();
  if (!accessToken || !clientId || !clientSecret) return false;
  try {
    await axios.delete(`https://api.github.com/applications/${encodeURIComponent(clientId)}/token`, {
      timeout: GITHUB_API_TIMEOUT_MS,
      headers: {
        ...githubHeaders(null),
        Authorization: `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString("base64")}`,
      },
      data: { access_token: accessToken },
    });
    return true;
  } catch (error) {
    console.warn("Best-effort GitHub OAuth token revocation failed:", error.message);
    return false;
  }
}

async function getInstallationRepositories(installationId) {
  const privateKey = getPrivateKey();
  if (!privateKey) {
    throw new Error("GITHUB_APP_PRIVATE_KEY is not configured in .env. Please add your GitHub App Private Key to see your actual repositories.");
  }

  try {
    const token = await getInstallationAccessToken(installationId);
    const repositories = [];
    const maxPages = 10;

    for (let page = 1; page <= maxPages; page += 1) {
      const response = await axios.get(
        "https://api.github.com/installation/repositories",
        {
          params: { per_page: 100, page },
          timeout: GITHUB_API_TIMEOUT_MS,
          headers: githubHeaders(`token ${token}`),
        }
      );
      const batch = response.data?.repositories || [];
      repositories.push(...batch);
      const linkHeader = response.headers?.link || "";
      if (batch.length < 100 || !linkHeader.includes('rel="next"')) {
        break;
      }
    }

    return repositories;
  } catch (error) {
    if (error?.response?.status === 401) {
      await invalidateInstallationTokenCache(installationId);
    }
    console.error("Failed to fetch installation repositories:", error.message);
    throw formatGithubError(error, "Failed to fetch GitHub repositories");
  }
}

const MOCK_DATA = {
  "auth-service": {
    branches: [
      { name: "main", commit: { sha: "authmainsha123" }, protected: true },
      { name: "develop", commit: { sha: "authdevsha456" }, protected: false },
      { name: "feature/argon2-hash", commit: { sha: "authhashsha789" }, protected: false }
    ],
    commits: [
      {
        sha: "authmainsha123",
        commit: {
          author: { name: "Vineet Chandel", email: "vineet@codexa.in", date: new Date().toISOString() },
          committer: { name: "Vineet Chandel", email: "vineet@codexa.in", date: new Date().toISOString() },
          message: "feat: add argon2 password hashing (#112)",
          tree: { sha: "authtree1" }
        },
        parents: [],
        html_url: "https://github.com/codexa-projects/auth-service/commit/authmainsha123"
      },
      {
        sha: "authdevsha456",
        commit: {
          author: { name: "Jane Smith", email: "jane@example.com", date: new Date(Date.now() - 3600000).toISOString() },
          committer: { name: "Jane Smith", email: "jane@example.com", date: new Date(Date.now() - 3600000).toISOString() },
          message: "fix: update token expiration to 24h",
          tree: { sha: "authtree2" }
        },
        parents: [{ sha: "authmainsha123" }],
        html_url: "https://github.com/codexa-projects/auth-service/commit/authdevsha456"
      }
    ],
    prs: [
      {
        id: 881201,
        number: 112,
        title: "Implement argon2 password hashing",
        body: "Closes #112. Replaces basic bcrypt with argon2id hashing strategy.",
        state: "open",
        html_url: "https://github.com/codexa-projects/auth-service/pull/112",
        head: { ref: "feature/argon2-hash", sha: "authhashsha789" },
        base: { ref: "main", sha: "authmainsha123" },
        user: { id: 112201, login: "vineetchandel" },
        merged_at: null,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      }
    ],
    workflowRuns: [
      {
        id: 7728001,
        name: "Security Audits & Auth Tests",
        head_branch: "main",
        head_sha: "authmainsha123",
        status: "completed",
        conclusion: "success",
        html_url: "https://github.com/codexa-projects/auth-service/actions/runs/7728001",
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      }
    ]
  },
  "frontend": {
    branches: [
      { name: "main", commit: { sha: "frmainsha123" }, protected: true },
      { name: "develop", commit: { sha: "frdevsha456" }, protected: false },
      { name: "feature/dashboard-widgets", commit: { sha: "frwidgetsha789" }, protected: false }
    ],
    commits: [
      {
        sha: "frmainsha123",
        commit: {
          author: { name: "Vineet Chandel", email: "vineet@codexa.in", date: new Date().toISOString() },
          committer: { name: "Vineet Chandel", email: "vineet@codexa.in", date: new Date().toISOString() },
          message: "feat: implement interactive dashboard widgets (#142)",
          tree: { sha: "frtree1" }
        },
        parents: [],
        html_url: "https://github.com/codexa-projects/frontend/commit/frmainsha123"
      },
      {
        sha: "frdevsha456",
        commit: {
          author: { name: "Alex Green", email: "alex@example.com", date: new Date(Date.now() - 3600000).toISOString() },
          committer: { name: "Alex Green", email: "alex@example.com", date: new Date(Date.now() - 3600000).toISOString() },
          message: "style: fix alignment on project details panel",
          tree: { sha: "frtree2" }
        },
        parents: [{ sha: "frmainsha123" }],
        html_url: "https://github.com/codexa-projects/frontend/commit/frdevsha456"
      }
    ],
    prs: [
      {
        id: 881202,
        number: 142,
        title: "Design glassmorphism sidebar widgets",
        body: "Closes #142 and resolves responsive layout issues.",
        state: "open",
        html_url: "https://github.com/codexa-projects/frontend/pull/142",
        head: { ref: "feature/dashboard-widgets", sha: "frwidgetsha789" },
        base: { ref: "main", sha: "frmainsha123" },
        user: { id: 112202, login: "vineetchandel" },
        merged_at: null,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      }
    ],
    workflowRuns: [
      {
        id: 7728002,
        name: "Vite Lint & Production Build",
        head_branch: "main",
        head_sha: "frmainsha123",
        status: "completed",
        conclusion: "success",
        html_url: "https://github.com/codexa-projects/frontend/actions/runs/7728002",
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      }
    ]
  },
  "notification-service": {
    branches: [
      { name: "main", commit: { sha: "ntmainsha123" }, protected: true },
      { name: "develop", commit: { sha: "ntdevsha456" }, protected: false },
      { name: "feature/resend-outbox", commit: { sha: "ntresendsha789" }, protected: false }
    ],
    commits: [
      {
        sha: "ntmainsha123",
        commit: {
          author: { name: "Vineet Chandel", email: "vineet@codexa.in", date: new Date().toISOString() },
          committer: { name: "Vineet Chandel", email: "vineet@codexa.in", date: new Date().toISOString() },
          message: "feat: integrate Resend API client (#105)",
          tree: { sha: "nttree1" }
        },
        parents: [],
        html_url: "https://github.com/codexa-projects/notification-service/commit/ntmainsha123"
      },
      {
        sha: "ntdevsha456",
        commit: {
          author: { name: "Sarah Connor", email: "sarah@example.com", date: new Date(Date.now() - 3600000).toISOString() },
          committer: { name: "Sarah Connor", email: "sarah@example.com", date: new Date(Date.now() - 3600000).toISOString() },
          message: "fix: handle retry loop on network failure",
          tree: { sha: "nttree2" }
        },
        parents: [{ sha: "ntmainsha123" }],
        html_url: "https://github.com/codexa-projects/notification-service/commit/ntdevsha456"
      }
    ],
    prs: [
      {
        id: 881203,
        number: 105,
        title: "Add email outbox templates",
        body: "Closes #105. Incorporates responsive HTML outbox template mappings.",
        state: "open",
        html_url: "https://github.com/codexa-projects/notification-service/pull/105",
        head: { ref: "feature/resend-outbox", sha: "ntresendsha789" },
        base: { ref: "main", sha: "ntmainsha123" },
        user: { id: 112203, login: "vineetchandel" },
        merged_at: null,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      }
    ],
    workflowRuns: [
      {
        id: 7728003,
        name: "Outbox Queue Integration Checks",
        head_branch: "main",
        head_sha: "ntmainsha123",
        status: "completed",
        conclusion: "success",
        html_url: "https://github.com/codexa-projects/notification-service/actions/runs/7728003",
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      }
    ]
  }
};

function getMockDataForRepo(repo) {
  if (MOCK_DATA[repo]) {
    return MOCK_DATA[repo];
  }
  const cleanName = repo.replace(/[^a-zA-Z0-9]/g, ' ').trim();
  return {
    branches: [
      { name: "main", commit: { sha: `${repo}sha123` }, protected: true },
      { name: "develop", commit: { sha: `${repo}sha456` }, protected: false },
      { name: `feature/${repo}-init`, commit: { sha: `${repo}sha789` }, protected: false }
    ],
    commits: [
      {
        sha: `${repo}sha123`,
        commit: {
          author: { name: "Developer", email: "dev@codexa.in", date: new Date().toISOString() },
          committer: { name: "Developer", email: "dev@codexa.in", date: new Date().toISOString() },
          message: `feat: initialize ${cleanName} configuration (#101)`,
          tree: { sha: `${repo}tree1` }
        },
        parents: [],
        html_url: `https://github.com/codexa-projects/${repo}/commit/${repo}sha123`
      }
    ],
    prs: [
      {
        id: Math.floor(Math.random() * 100000) + 100000,
        number: 101,
        title: `Configure base setup for ${cleanName}`,
        body: `Closes #101. Integrates starting workspace config files for ${repo}.`,
        state: "open",
        html_url: `https://github.com/codexa-projects/${repo}/pull/101`,
        head: { ref: `feature/${repo}-init`, sha: `${repo}sha789` },
        base: { ref: "main", sha: `${repo}sha123` },
        user: { id: 99999, login: "developer" },
        merged_at: null,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      }
    ],
    workflowRuns: [
      {
        id: Math.floor(Math.random() * 1000000) + 7000000,
        name: `${cleanName} Checks`,
        head_branch: "main",
        head_sha: `${repo}sha123`,
        status: "completed",
        conclusion: "success",
        html_url: `https://github.com/codexa-projects/${repo}/actions/runs/7000000`,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      }
    ]
  };
}

async function getInstallationBranches(installationId, owner, repo) {
  if (!validateOwnerRepo(owner, repo)) {
    throw new Error("Invalid repository owner or name");
  }
  const privateKey = getPrivateKey();
  if (!privateKey) {
    if (isProductionEnv()) {
      throw new Error("GITHUB_APP_PRIVATE_KEY is not configured in production.");
    }
    console.warn("Using mock branches because GITHUB_APP_PRIVATE_KEY is not configured.");
    return getMockDataForRepo(repo).branches;
  }

  try {
    const token = await getInstallationAccessToken(installationId);
    const response = await axios.get(
      `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/branches`,
      {
        timeout: GITHUB_API_TIMEOUT_MS,
        headers: githubHeaders(`token ${token}`),
      }
    );
    return response.data || [];
  } catch (error) {
    console.error(`Failed to fetch branches for ${owner}/${repo}:`, error.message);
    throw formatGithubError(error, `Failed to fetch branches for ${owner}/${repo}`);
  }
}

async function getInstallationCommits(installationId, owner, repo, sha, page = 1, perPage = 30) {
  if (!validateOwnerRepo(owner, repo)) {
    throw new Error("Invalid repository owner or name");
  }
  const privateKey = getPrivateKey();
  const pageNum = Math.max(1, Number(page) || 1);
  const pageSize = Math.min(100, Math.max(1, Number(perPage) || 30));

  // 1. Try with GitHub App installation token if available
  if (privateKey && installationId && Number(installationId) > 0 && Number(installationId) !== 99999) {
    try {
      const token = await getInstallationAccessToken(installationId);
      const params = { page: pageNum, per_page: pageSize };
      if (sha && sha !== 'All' && sha !== 'main') {
        params.sha = sha;
      }
      const response = await axios.get(
        `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/commits`,
        {
          params,
          timeout: GITHUB_API_TIMEOUT_MS,
          headers: githubHeaders(`token ${token}`),
        }
      );
      if (Array.isArray(response.data) && response.data.length > 0) {
        return { commits: response.data, linkHeader: response.headers?.link || null };
      }
    } catch (authErr) {
      console.warn(`Authenticated GitHub commit fetch failed for ${owner}/${repo}: ${authErr.message}. Trying public API...`);
    }
  }

  // 2. Try public GitHub API
  try {
    const params = { page: pageNum, per_page: pageSize };
    if (sha && sha !== 'All' && sha !== 'main') {
      params.sha = sha;
    }
    const response = await axios.get(
      `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/commits`,
      {
        params,
        timeout: GITHUB_API_TIMEOUT_MS,
        headers: githubHeaders(null),
      }
    );
    if (Array.isArray(response.data) && response.data.length > 0) {
      return { commits: response.data, linkHeader: response.headers?.link || null };
    }
  } catch (publicErr) {
    console.error(`Public GitHub API fetch error for ${owner}/${repo}:`, publicErr.message);
  }

  return { commits: [], linkHeader: null };
}

async function getInstallationPullRequests(installationId, owner, repo, state = "open", perPage = 30) {
  if (!validateOwnerRepo(owner, repo)) {
    throw new Error("Invalid repository owner or name");
  }
  const privateKey = getPrivateKey();
  if (!privateKey) {
    if (isProductionEnv()) {
      throw new Error("GITHUB_APP_PRIVATE_KEY is not configured in production.");
    }
    console.warn("Using mock PRs because GITHUB_APP_PRIVATE_KEY is not configured.");
    const mockData = getMockDataForRepo(repo);
    return mockData.prs.filter(pr => pr.state === state);
  }

  try {
    const token = await getInstallationAccessToken(installationId);
    const response = await axios.get(
      `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/pulls`,
      {
        params: { state, per_page: Math.min(100, Number(perPage) || 30) },
        timeout: GITHUB_API_TIMEOUT_MS,
        headers: githubHeaders(`token ${token}`),
      }
    );
    return response.data || [];
  } catch (error) {
    console.error(`Failed to fetch PRs for ${owner}/${repo}:`, error.message);
    throw formatGithubError(error, `Failed to fetch PRs for ${owner}/${repo}`);
  }
}

async function getInstallationWorkflowRuns(installationId, owner, repo, perPage = 10) {
  if (!validateOwnerRepo(owner, repo)) {
    throw new Error("Invalid repository owner or name");
  }
  const privateKey = getPrivateKey();
  if (!privateKey) {
    if (isProductionEnv()) {
      throw new Error("GITHUB_APP_PRIVATE_KEY is not configured in production.");
    }
    console.warn("Using mock workflow runs because GITHUB_APP_PRIVATE_KEY is not configured.");
    return getMockDataForRepo(repo).workflowRuns;
  }

  try {
    const token = await getInstallationAccessToken(installationId);
    const response = await axios.get(
      `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/actions/runs`,
      {
        params: { per_page: Math.min(100, Number(perPage) || 10) },
        timeout: GITHUB_API_TIMEOUT_MS,
        headers: githubHeaders(`token ${token}`),
      }
    );
    return response.data?.workflow_runs || [];
  } catch (error) {
    console.error(`Failed to fetch workflow runs for ${owner}/${repo}:`, error.message);
    throw formatGithubError(error, `Failed to fetch workflow runs for ${owner}/${repo}`);
  }
}

async function getCommitDetails(installationId, owner, repo, sha) {
  if (!validateOwnerRepo(owner, repo) || !validateCommitSha(sha)) {
    throw new Error("Invalid repository identifier or commit SHA");
  }
  const privateKey = getPrivateKey();

  // 1. Try with GitHub App installation token
  if (privateKey && installationId && Number(installationId) > 0 && Number(installationId) !== 99999) {
    try {
      const token = await getInstallationAccessToken(installationId);
      const response = await axios.get(
        `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/commits/${encodeURIComponent(sha)}`,
        {
          timeout: GITHUB_API_TIMEOUT_MS,
          headers: githubHeaders(`token ${token}`),
        }
      );
      if (response.data && response.data.sha) {
        return response.data;
      }
    } catch (authErr) {
      console.warn(`Authenticated commit fetch failed for ${owner}/${repo} (${sha}): ${authErr.message}. Trying public API...`);
    }
  }

  // 2. Try public GitHub API
  try {
    const response = await axios.get(
      `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/commits/${encodeURIComponent(sha)}`,
      {
        timeout: GITHUB_API_TIMEOUT_MS,
        headers: githubHeaders(null),
      }
    );
    if (response.data && response.data.sha) {
      return response.data;
    }
  } catch (publicErr) {
    console.warn(`Public GitHub API fetch error for commit ${owner}/${repo} (${sha}):`, publicErr.message);
  }

  return null;
}

async function getPullRequestReviews(installationId, owner, repo, pullNumber) {
  const privateKey = getPrivateKey();
  if (!privateKey) {
    // Mock data for Phase 2 tests
    return [
      { id: 1, user: { login: 'reviewer1' }, state: 'CHANGES_REQUESTED', body: 'Missing tests for edge cases.' }
    ];
  }

  try {
    const token = await getInstallationAccessToken(installationId);
    const response = await axios.get(
      `https://api.github.com/repos/${owner}/${repo}/pulls/${pullNumber}/reviews`,
      {
        headers: {
          Authorization: `token ${token}`,
          Accept: "application/vnd.github+json",
          "User-Agent": "Codexa-App",
        },
      }
    );
    return response.data || [];
  } catch (error) {
    console.error(`Failed to fetch PR reviews for ${owner}/${repo} PR #${pullNumber}:`, error.message);
    return [];
  }
}

async function getPullRequestComments(installationId, owner, repo, pullNumber) {
  const privateKey = getPrivateKey();
  if (!privateKey) {
    return [
      { id: 1, user: { login: 'reviewer1' }, body: 'This implementation seems fragile when the input is null.' }
    ];
  }

  try {
    const token = await getInstallationAccessToken(installationId);
    const response = await axios.get(
      `https://api.github.com/repos/${owner}/${repo}/issues/${pullNumber}/comments`,
      {
        headers: {
          Authorization: `token ${token}`,
          Accept: "application/vnd.github+json",
          "User-Agent": "Codexa-App",
        },
      }
    );
    return response.data || [];
  } catch (error) {
    console.error(`Failed to fetch PR comments for ${owner}/${repo} PR #${pullNumber}:`, error.message);
    return [];
  }
}

async function getWorkflowRunJobs(installationId, owner, repo, runId) {
  const privateKey = getPrivateKey();
  if (!privateKey) {
    return [
      { id: 1, name: 'build', status: 'completed', conclusion: 'failure', steps: [{ name: 'test', conclusion: 'failure' }] }
    ];
  }

  try {
    const token = await getInstallationAccessToken(installationId);
    const response = await axios.get(
      `https://api.github.com/repos/${owner}/${repo}/actions/runs/${runId}/jobs`,
      {
        headers: {
          Authorization: `token ${token}`,
          Accept: "application/vnd.github+json",
          "User-Agent": "Codexa-App",
        },
      }
    );
    return response.data?.jobs || [];
  } catch (error) {
    console.error(`Failed to fetch jobs for ${owner}/${repo} run ${runId}:`, error.message);
    return [];
  }
}

// ─── Architecture Analysis Methods ───

async function getRepositoryInfo(installationId, owner, repo) {
  if (!validateOwnerRepo(owner, repo)) {
    throw new Error("Invalid repository owner or name");
  }
  const privateKey = getPrivateKey();

  // Try authenticated
  if (privateKey && installationId && Number(installationId) > 0 && Number(installationId) !== 99999) {
    try {
      const token = await getInstallationAccessToken(installationId);
      const response = await axios.get(
        `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`,
        {
          timeout: GITHUB_API_TIMEOUT_MS,
          headers: githubHeaders(`token ${token}`),
        }
      );
      return response.data;
    } catch (err) {
      console.warn(`Authenticated repo info fetch failed for ${owner}/${repo}: ${err.message}. Trying public API...`);
    }
  }

  // Try public
  try {
    const response = await axios.get(
      `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`,
      {
        timeout: GITHUB_API_TIMEOUT_MS,
        headers: githubHeaders(null),
      }
    );
    return response.data;
  } catch (err) {
    console.error(`Public repo info fetch failed for ${owner}/${repo}:`, err.message);
    throw formatGithubError(err, `Failed to load repository ${owner}/${repo}`);
  }
}

async function getRepositoryTree(installationId, owner, repo, sha = 'HEAD', recursive = true) {
  if (!validateOwnerRepo(owner, repo)) {
    throw new Error("Invalid repository owner or name");
  }
  const privateKey = getPrivateKey();
  const queryParams = recursive ? '?recursive=1' : '';

  // Try authenticated
  if (privateKey && installationId && Number(installationId) > 0 && Number(installationId) !== 99999) {
    try {
      const token = await getInstallationAccessToken(installationId);
      const response = await axios.get(
        `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/git/trees/${encodeURIComponent(sha)}${queryParams}`,
        {
          timeout: GITHUB_TREE_TIMEOUT_MS,
          headers: githubHeaders(`token ${token}`),
        }
      );
      return response.data;
    } catch (err) {
      console.warn(`Authenticated tree fetch failed for ${owner}/${repo}: ${err.message}. Trying public API...`);
    }
  }

  // Try public
  try {
    const response = await axios.get(
      `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/git/trees/${encodeURIComponent(sha)}${queryParams}`,
      {
        timeout: GITHUB_TREE_TIMEOUT_MS,
        headers: githubHeaders(null),
      }
    );
    return response.data;
  } catch (err) {
    console.error(`Public tree fetch failed for ${owner}/${repo}:`, err.message);
    throw formatGithubError(err, `Failed to load repository tree for ${owner}/${repo}`);
  }
}

async function getFileContent(installationId, owner, repo, path, ref) {
  if (!validateOwnerRepo(owner, repo)) {
    throw new Error("Invalid repository owner or name");
  }
  const encodedPath = encodeRepoPath(path);
  const privateKey = getPrivateKey();
  const params = ref ? { ref } : {};

  // Try authenticated
  if (privateKey && installationId && Number(installationId) > 0 && Number(installationId) !== 99999) {
    try {
      const token = await getInstallationAccessToken(installationId);
      const response = await axios.get(
        `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${encodedPath}`,
        {
          params,
          timeout: GITHUB_API_TIMEOUT_MS,
          headers: githubHeaders(`token ${token}`, "application/vnd.github.v3.raw"),
        }
      );
      return response.data;
    } catch (err) {
      console.warn(`Authenticated file fetch failed for ${owner}/${repo}/${path}: ${err.message}`);
    }
  }

  // Try public
  try {
    const response = await axios.get(
      `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${encodedPath}`,
      {
        params,
        timeout: GITHUB_API_TIMEOUT_MS,
        headers: githubHeaders(null, "application/vnd.github.v3.raw"),
      }
    );
    return response.data;
  } catch (err) {
    console.warn(`Public file fetch failed for ${owner}/${repo}/${path}:`, err.message);
    return null;
  }
}

async function getRepositoryLanguages(installationId, owner, repo) {
  if (!validateOwnerRepo(owner, repo)) {
    throw new Error("Invalid repository owner or name");
  }
  const privateKey = getPrivateKey();

  // Try authenticated
  if (privateKey && installationId && Number(installationId) > 0 && Number(installationId) !== 99999) {
    try {
      const token = await getInstallationAccessToken(installationId);
      const response = await axios.get(
        `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/languages`,
        {
          timeout: GITHUB_API_TIMEOUT_MS,
          headers: githubHeaders(`token ${token}`),
        }
      );
      return response.data;
    } catch (err) {
      console.warn(`Authenticated languages fetch failed for ${owner}/${repo}: ${err.message}`);
    }
  }

  // Try public
  try {
    const response = await axios.get(
      `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/languages`,
      {
        timeout: GITHUB_API_TIMEOUT_MS,
        headers: githubHeaders(null),
      }
    );
    return response.data;
  } catch (err) {
    console.error(`Public languages fetch failed for ${owner}/${repo}:`, err.message);
    return {};
  }
}

module.exports = {
  generateAppJwt,
  getInstallationAccessToken,
  getInstallationDetails,
  exchangeOAuthCode,
  getOAuthUser,
  getUserInstallations,
  revokeOAuthToken,
  invalidateInstallationTokenCache,
  getInstallationRepositories,
  getPrivateKey,
  getInstallationBranches,
  getInstallationCommits,
  getInstallationPullRequests,
  getInstallationWorkflowRuns,
  getCommitDetails,
  getPullRequestReviews,
  getPullRequestComments,
  getWorkflowRunJobs,
  getRepositoryInfo,
  getRepositoryTree,
  getFileContent,
  getRepositoryLanguages
};

