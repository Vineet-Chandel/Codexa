const crypto = require("crypto");

const ALLOWED_RETURN_PREFIXES = [
  "/app/dashboard",
  "/app/editProfile",
  "/app/editprofile",
  "/app/account",
  "/app/projects",
  "/app",
  "/connect-github",
  "/complete-profile",
  "/login",
];

const GITHUB_OWNER_REPO_REGEX = /^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/;
const GITHUB_SHA_REGEX = /^[0-9a-f]{7,40}$/i;
const GITHUB_SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/i;

let warnedDerivedKey = false;

function getFrontendBaseUrl() {
  const raw =
    process.env.AT_SYSTEM_API ||
    process.env.AT_FRONT ||
    "http://localhost:5173";
  return raw.replace(/\/+$/, "");
}

function validateInternalReturnTo(value, fallback = "/app/dashboard") {
  if (typeof value !== "string") return fallback;
  const trimmed = value.trim();
  if (!trimmed.startsWith("/")) return fallback;
  if (trimmed.startsWith("//") || trimmed.includes("\\")) return fallback;
  if (/[\r\n\0]/.test(trimmed)) return fallback;

  let parsed;
  try {
    parsed = new URL(trimmed, "https://codexa.local");
  } catch {
    return fallback;
  }

  if (parsed.origin !== "https://codexa.local") return fallback;

  const pathname = parsed.pathname;
  const isAllowed = ALLOWED_RETURN_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
  if (!isAllowed) return fallback;

  return `${parsed.pathname}${parsed.search}${parsed.hash}`;
}

function buildSafeFrontendRedirect(pathname, params = {}) {
  const baseUrl = getFrontendBaseUrl();
  const safePath = validateInternalReturnTo(pathname, "/app/dashboard");
  const target = new URL(safePath, `${baseUrl}/`);
  for (const [key, val] of Object.entries(params)) {
    if (val !== undefined && val !== null && val !== "") {
      target.searchParams.set(key, String(val));
    }
  }
  return target.toString();
}

function isOAuthVerificationConfigured() {
  const clientId = (process.env.GITHUB_CLIENT_ID || "").trim();
  const clientSecret = (process.env.GITHUB_CLIENT_SECRET || "").trim();
  return (
    Boolean(clientId) &&
    Boolean(clientSecret) &&
    clientId !== "GITHUB_CLIENT_ID" &&
    clientSecret !== "GITHUB_CLIENT_SECRET"
  );
}

function buildGithubInstallUrl(state) {
  const slug = (process.env.GITHUB_APP_SLUG || "").trim();
  if (!slug || slug === "GITHUB_APP_SLUG" || !GITHUB_SLUG_REGEX.test(slug)) {
    throw new Error("GITHUB_APP_SLUG is not properly configured.");
  }
  const url = new URL(`https://github.com/apps/${encodeURIComponent(slug)}/installations/new`);
  url.searchParams.set("state", state);
  return url.toString();
}

function validateOwnerRepo(owner, repo) {
  if (
    typeof owner !== "string" ||
    typeof repo !== "string" ||
    !GITHUB_OWNER_REPO_REGEX.test(owner) ||
    !GITHUB_OWNER_REPO_REGEX.test(repo)
  ) {
    return false;
  }
  return !owner.includes("..") && !repo.includes("..");
}

function validateCommitSha(sha) {
  return typeof sha === "string" && GITHUB_SHA_REGEX.test(sha);
}

function parseGithubRepoUrl(rawUrl) {
  if (typeof rawUrl !== "string") return null;
  let parsed;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return null;
  }
  if (parsed.protocol !== "https:" || parsed.hostname !== "github.com") {
    return null;
  }
  const segments = parsed.pathname.replace(/\.git$/i, "").split("/").filter(Boolean);
  if (segments.length < 2) return null;
  const [owner, name] = segments;
  if (!validateOwnerRepo(owner, name)) return null;
  return {
    owner,
    name,
    htmlUrl: `https://github.com/${owner}/${name}`,
  };
}

function getTokenEncryptionKey() {
  const raw = (process.env.GITHUB_TOKEN_ENCRYPTION_KEY || "").trim();
  if (raw) {
    if (/^[0-9a-f]{64}$/i.test(raw)) {
      return Buffer.from(raw, "hex");
    }
    const asBase64 = Buffer.from(raw, "base64");
    if (asBase64.length === 32) {
      return asBase64;
    }
    throw new Error(
      "GITHUB_TOKEN_ENCRYPTION_KEY must be a 32-byte key encoded as 64 hex characters or base64."
    );
  }

  if (process.env.NODE_ENV === "production") {
    throw new Error("GITHUB_TOKEN_ENCRYPTION_KEY is required in production.");
  }

  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error("Cannot derive development encryption key without JWT_SECRET.");
  }
  if (!warnedDerivedKey) {
    warnedDerivedKey = true;
    console.warn(
      "[GitHub] GITHUB_TOKEN_ENCRYPTION_KEY is not set; using HMAC-derived dev key from JWT_SECRET. Set a dedicated 32-byte key before production."
    );
  }
  return crypto
    .createHmac("sha256", secret)
    .update("codesarthi:dev:github-oauth-token-key:v1")
    .digest();
}

function encryptGithubToken(plaintext, userId) {
  if (!plaintext) return null;
  const key = getTokenEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(Buffer.from(`codesarthi:github-oauth:${String(userId)}`, "utf8"));
  const ciphertext = Buffer.concat([
    cipher.update(String(plaintext), "utf8"),
    cipher.final(),
  ]);
  const authTag = cipher.getAuthTag();
  return {
    ciphertext: ciphertext.toString("base64"),
    iv: iv.toString("base64"),
    authTag: authTag.toString("base64"),
    keyVersion: 1,
  };
}

function decryptGithubToken(encrypted, userId) {
  if (!encrypted || !encrypted.ciphertext || !encrypted.iv || !encrypted.authTag) {
    return null;
  }
  const key = getTokenEncryptionKey();
  const decipher = crypto.createDecipheriv(
    "aes-256-gcm",
    key,
    Buffer.from(encrypted.iv, "base64")
  );
  decipher.setAAD(Buffer.from(`codesarthi:github-oauth:${String(userId)}`, "utf8"));
  decipher.setAuthTag(Buffer.from(encrypted.authTag, "base64"));
  const plaintext = Buffer.concat([
    decipher.update(Buffer.from(encrypted.ciphertext, "base64")),
    decipher.final(),
  ]);
  return plaintext.toString("utf8");
}

function sanitizeGithubForSelf(user) {
  const gh = user?.github || {};
  const isConnected = Boolean(gh.connected && gh.status === "connected");
  return {
    connected: isConnected,
    status: gh.status || (isConnected ? "connected" : "disconnected"),
    githubId: gh.githubId || null,
    username: gh.username || null,
    displayName: gh.displayName || null,
    avatarUrl: gh.avatarUrl || null,
    profileUrl: gh.profileUrl || null,
    installationId: gh.installationId || null,
    accountType: gh.accountType || null,
    repoSelection: gh.repoSelection || null,
    connectedAt: gh.connectedAt || null,
    lastSyncedAt: gh.lastSyncedAt || null,
  };
}

function sanitizeGithubForPublic(user) {
  const gh = user?.github || {};
  if (!gh.connected || gh.status !== "connected" || !gh.username) {
    return { connected: false, username: null, profileUrl: null };
  }
  const profileUrl =
    typeof gh.profileUrl === "string" && gh.profileUrl.startsWith("https://github.com/")
      ? gh.profileUrl
      : `https://github.com/${encodeURIComponent(gh.username)}`;
  return {
    connected: true,
    username: gh.username,
    profileUrl,
  };
}

module.exports = {
  getFrontendBaseUrl,
  validateInternalReturnTo,
  buildSafeFrontendRedirect,
  isOAuthVerificationConfigured,
  buildGithubInstallUrl,
  validateOwnerRepo,
  validateCommitSha,
  parseGithubRepoUrl,
  getTokenEncryptionKey,
  encryptGithubToken,
  decryptGithubToken,
  sanitizeGithubForSelf,
  sanitizeGithubForPublic,
};
