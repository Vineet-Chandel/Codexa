const express = require("express");
const authRouter = express.Router();
const validator = require("validator");
const axios = require("axios");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const crypto = require("crypto");
const { OAuth2Client } = require("google-auth-library");
const { Resend } = require("resend");

const User = require("../models/user");
const NewsletterSubscriber = require("../models/newsLetter");
const { userAuth, JWT_VERIFY_OPTIONS } = require("../middlewares/userAuth");
const redis = require("../configs/redis");
const {
    validateSignUpData,
    assertStrongPassword,
    evaluatePasswordStrength,
} = require("../utils/validation");
const {
    sanitizeGithubForSelf,
    buildSafeFrontendRedirect,
    validateInternalReturnTo,
    isOAuthVerificationConfigured,
    encryptGithubToken,
    decryptGithubToken,
} = require("../utils/githubConnection");
const {
    getAuthCookieOptions,
    getTransientOAuthCookieOptions,
    clearAuthCookie,
    setCachedAuthUser,
    invalidateAuthUser,
    revokeJwt,
    createOAuthState,
    consumeOAuthState,
    createOAuthSignupSession,
    getOAuthSignupSession,
    consumeOAuthSignupSession,
    authRateLimiter,
    checkRateLimit,
    recordOtpFailure,
    clearOtpFailures,
    generatePkcePair,
    getClientIp,
} = require("../services/authCacheService");

const resend = process.env.RESEND_API_KEY
    ? new Resend(String(process.env.RESEND_API_KEY))
    : null;

const BCRYPT_PASSWORD_ROUNDS = 12;
// Pre-computed dummy hash for constant-time signin rejection when user is not found
const DUMMY_PASSWORD_HASH =
    "$2b$12$C6UzMDM.H6dfI/f/IKxGhu6S3B8y4x6a4mU2x3qJ9wM8mQ2P3R1S6";

const DEFAULT_AVATARS = [
    "https://res.cloudinary.com/dggoaxqxl/image/upload/q_auto/f_auto/v1778848890/robo6_qerfgw.jpg",
    "https://res.cloudinary.com/dggoaxqxl/image/upload/q_auto/f_auto/v1778848891/robo2_th69at.jpg",
    "https://res.cloudinary.com/dggoaxqxl/image/upload/q_auto/f_auto/v1778848890/robo7_ixkipt.jpg",
    "https://res.cloudinary.com/dggoaxqxl/image/upload/q_auto/f_auto/v1778848889/robo4_v1qyln.jpg",
    "https://res.cloudinary.com/dggoaxqxl/image/upload/q_auto/f_auto/v1778848889/robo5_p3bwre.jpg",
    "https://res.cloudinary.com/dggoaxqxl/image/upload/q_auto/f_auto/v1778848888/robo3_uqaqzv.jpg",
    "https://res.cloudinary.com/dggoaxqxl/image/upload/q_auto/f_auto/v1778848889/robo1_fyviei.jpg",
    "https://res.cloudinary.com/dggoaxqxl/image/upload/q_auto/f_auto/v1778848888/robo8_jhm1p8.jpg",
];

function pickDefaultAvatar() {
    return DEFAULT_AVATARS[crypto.randomInt(0, DEFAULT_AVATARS.length)];
}

function escapeHtml(value) {
    return String(value ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

function getGithubLoginRedirectUri() {
    if (process.env.GITHUB_LOGIN_REDIRECT_URI) {
        return process.env.GITHUB_LOGIN_REDIRECT_URI.trim();
    }
    const backendBase = (process.env.AT_BACK || "http://localhost:3000").replace(/\/+$/, "");
    return `${backendBase}/login/github/callback`;
}

function sanitizeSuggestedUsername(raw) {
    const cleaned = String(raw || "builder")
        .toLowerCase()
        .replace(/[^a-z0-9._]/g, "_")
        .replace(/_{2,}/g, "_")
        .replace(/^[._]+|[._]+$/g, "")
        .slice(0, 20);
    if (cleaned.length >= 3) return cleaned;
    return `dev_${crypto.randomInt(100, 999)}`;
}

function splitDisplayName(fullName, fallbackLogin) {
    const cleaned = String(fullName || "").trim();
    if (!cleaned) {
        const base = String(fallbackLogin || "CodeSarthi").trim() || "CodeSarthi";
        return { firstName: base.slice(0, 50), lastName: "Builder" };
    }
    const parts = cleaned.split(/\s+/).filter(Boolean);
    const firstName = (parts[0] || "Builder").slice(0, 50);
    const lastName = (parts.slice(1).join(" ") || "Builder").slice(0, 50);
    return { firstName, lastName };
}

function buildAuthUserResponse(user, extra = {}) {
    return {
        id: user._id,
        firstName: user.firstName,
        username: user.username,
        gmail: user.gmail,
        tier: user.tier,
        authProvider: user.authProvider || "local",
        isVerified: Boolean(user.isVerified),
        github: sanitizeGithubForSelf(user),
        ...extra,
    };
}

async function upsertNewsletterSubscription(email) {
    const normalizedEmail = String(email || "").trim().toLowerCase();
    if (!normalizedEmail) return;
    const unsubscribeToken = crypto.randomBytes(32).toString("hex");
    await NewsletterSubscriber.findOneAndUpdate(
        { email: normalizedEmail },
        {
            $set: {
                isActive: true,
                unsubscribeToken,
            },
            $setOnInsert: {
                email: normalizedEmail,
                subscribedAt: Date.now(),
            },
        },
        { upsert: true }
    );
}

async function issueSessionCookie(res, user) {
    const token = await user.getJWT();
    res.cookie("token", token, getAuthCookieOptions());
    await setCachedAuthUser(user);
    return token;
}

const usernameCheckLimiter = authRateLimiter({
    scope: "check-username",
    max: 30,
    windowSeconds: 60,
    message: "Too many username checks. Please wait a moment.",
});

const authAttemptLimiter = authRateLimiter({
    scope: "auth-attempt",
    max: 20,
    windowSeconds: 15 * 60,
    message: "Too many authentication attempts. Please try again later.",
});

const oauthStartLimiter = authRateLimiter({
    scope: "oauth-start",
    max: 25,
    windowSeconds: 15 * 60,
    message: "Too many sign-in attempts. Please try again later.",
});

// Check username uniqueness
authRouter.post("/auth/check-username", usernameCheckLimiter, async (req, res) => {
    try {
        const rawUsername = req.body?.username;
        if (typeof rawUsername !== "string" || !rawUsername.trim()) {
            return res.status(400).json({ message: "Username is required" });
        }
        const username = rawUsername.trim().toLowerCase();

        if (!validator.matches(username, /^[a-z0-9._]{3,20}$/)) {
            return res.status(400).json({
                message:
                    "Please enter a valid username with lowercase letters, numbers, underscores, or dots (3-20 characters).",
            });
        }

        const existingUser = await User.findOne({ username }).select("_id").lean();
        if (existingUser) {
            return res.status(409).json({ message: "Username already exists" });
        }

        return res.status(200).json({ message: "Username is available" });
    } catch {
        return res.status(500).json({ message: "Internal server error" });
    }
});

// Read-only pending OAuth signup context (Google or GitHub) so CompleteProfile can pre-fill & run personal-info password checks
authRouter.get("/auth/signup-session", async (req, res) => {
    try {
        const signupToken = req.cookies?.oauth_signup;
        const session = await getOAuthSignupSession(signupToken);
        if (!session) {
            return res.status(401).json({
                success: false,
                message: "Signup session expired. Please sign in again.",
            });
        }

        return res.status(200).json({
            success: true,
            data: {
                provider: session.provider,
                firstName: session.firstName || "",
                lastName: session.lastName || "",
                gmail: session.gmail || "",
                suggestedUsername: session.suggestedUsername || "",
            },
        });
    } catch {
        return res.status(500).json({
            success: false,
            message: "Unable to load signup session.",
        });
    }
});

// Complete profile for new Google or GitHub OAuth users
authRouter.post("/auth/complete-profile", authAttemptLimiter, async (req, res) => {
    try {
        const rawUsername = req.body?.username;
        const password = req.body?.password;
        const signupToken = req.cookies?.oauth_signup;

        if (!signupToken) {
            return res.status(401).json({
                success: false,
                message: "OAuth signup session expired. Please sign in again.",
            });
        }

        const oauthSession = await getOAuthSignupSession(signupToken);
        if (!oauthSession || !["google", "github"].includes(oauthSession.provider)) {
            clearAuthCookie(res, "oauth_signup", true);
            return res.status(401).json({
                success: false,
                message: "OAuth signup session expired. Please sign in again.",
            });
        }

        if (typeof rawUsername !== "string" || !rawUsername.trim()) {
            return res.status(400).json({
                success: false,
                message: "Username is required.",
            });
        }
        const username = rawUsername.trim().toLowerCase();
        if (!validator.matches(username, /^[a-z0-9._]{3,20}$/)) {
            return res.status(400).json({
                success: false,
                message:
                    "Please enter a valid username with lowercase letters, numbers, underscores, or dots (3-20 characters).",
            });
        }

        // Enforce strong personalized password policy BEFORE consuming session so user can retry on weak password
        const passwordCheck = evaluatePasswordStrength(password, {
            firstName: oauthSession.firstName,
            lastName: oauthSession.lastName,
            username,
            gmail: oauthSession.gmail,
        });
        if (!passwordCheck.valid) {
            return res.status(400).json({
                success: false,
                message: passwordCheck.errors[0] || "Please choose a stronger password.",
                errors: passwordCheck.errors,
            });
        }

        const existingUsername = await User.findOne({ username }).select("_id").lean();
        if (existingUsername) {
            return res.status(409).json({
                success: false,
                message: "Username already exists",
            });
        }

        const existingEmail = await User.findOne({ gmail: oauthSession.gmail }).select("_id").lean();
        if (existingEmail) {
            await consumeOAuthSignupSession(signupToken);
            clearAuthCookie(res, "oauth_signup", true);
            return res.status(409).json({
                success: false,
                message: "An account with this email already exists. Please sign in instead.",
            });
        }

        // Atomically consume pending signup session so concurrent double-submits cannot create duplicates
        const consumedSession = await consumeOAuthSignupSession(signupToken);
        if (!consumedSession) {
            return res.status(401).json({
                success: false,
                message: "Signup session was already used or expired. Please sign in again.",
            });
        }

        const passwordHash = await bcrypt.hash(password, BCRYPT_PASSWORD_ROUNDS);
        const userId = new User()._id;

        const userDoc = {
            _id: userId,
            gmail: consumedSession.gmail,
            firstName: (consumedSession.firstName || "Builder").slice(0, 50),
            lastName: (consumedSession.lastName || "Member").slice(0, 50),
            photoUrl: {
                url: consumedSession.avatarUrl || pickDefaultAvatar(),
            },
            username,
            password: passwordHash,
            termsAccepted: true,
            isVerified: true,
            authProvider: consumedSession.provider,
        };

        if (consumedSession.provider === "google") {
            userDoc.googleId = consumedSession.googleId;
        }

        if (consumedSession.provider === "github" && consumedSession.github) {
            let reEncryptedToken = null;
            if (consumedSession.github.pendingTokenEncrypted) {
                const rawToken = decryptGithubToken(
                    consumedSession.github.pendingTokenEncrypted,
                    "pending-signup"
                );
                if (rawToken) {
                    reEncryptedToken = encryptGithubToken(rawToken, userId);
                }
            }
            userDoc.github = {
                connected: true,
                status: "connected",
                githubId: String(consumedSession.github.githubId),
                username: consumedSession.github.username || null,
                displayName: consumedSession.github.displayName || null,
                avatarUrl: consumedSession.github.avatarUrl || null,
                profileUrl: consumedSession.github.profileUrl || null,
                installationId: null,
                accountType: "User",
                repoSelection: null,
                connectedAt: new Date(),
                lastSyncedAt: new Date(),
                accessTokenEncrypted: reEncryptedToken,
            };
        }

        const user = await User.create(userDoc);
        upsertNewsletterSubscription(user.gmail).catch(() => {});

        await issueSessionCookie(res, user);
        clearAuthCookie(res, "oauth_signup", true);

        return res.status(201).json({
            success: true,
            message: "Account created successfully",
            data: buildAuthUserResponse(user),
        });
    } catch (error) {
        if (error?.code === 11000) {
            return res.status(409).json({
                success: false,
                message: "An account with this email, username, or linked provider already exists.",
            });
        }
        return res.status(400).json({
            success: false,
            message: "Unable to complete profile",
        });
    }
});

// ─── Google OAuth Login (Redis single-use state + PKCE S256 + cookie binding) ──
authRouter.get("/login/google", oauthStartLimiter, async (req, res) => {
    try {
        if (!process.env.OAUTH_CLIENT || !process.env.OAUTH_SECRET_KEY || !process.env.GOOGLE_REDIRECT_URI) {
            return res.redirect(buildSafeFrontendRedirect("/login", { error: "google_not_configured" }));
        }

        const returnTo = validateInternalReturnTo(req.query?.returnTo, "/app/dashboard");
        const { codeVerifier, codeChallenge } = generatePkcePair();
        const { state, cookieBinding } = await createOAuthState({
            provider: "google",
            returnTo,
            codeVerifier,
        });

        res.cookie("oauth_state_google", cookieBinding, getTransientOAuthCookieOptions());

        const params = new URLSearchParams({
            client_id: process.env.OAUTH_CLIENT,
            redirect_uri: process.env.GOOGLE_REDIRECT_URI,
            response_type: "code",
            scope: "openid profile email",
            state,
            code_challenge: codeChallenge,
            code_challenge_method: "S256",
        });

        return res.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`);
    } catch {
        return res.redirect(buildSafeFrontendRedirect("/login", { error: "google_failed" }));
    }
});

authRouter.get("/login/google/callback", oauthStartLimiter, async (req, res) => {
    const cookieBinding = req.cookies?.oauth_state_google;
    clearAuthCookie(res, "oauth_state_google", true);

    try {
        if (req.query?.error === "access_denied") {
            return res.redirect(buildSafeFrontendRedirect("/login", { error: "google_cancelled" }));
        }

        const { code, state } = req.query;
        if (!code || typeof code !== "string") {
            return res.redirect(buildSafeFrontendRedirect("/login", { error: "google_failed" }));
        }

        const stateCheck = await consumeOAuthState({
            state,
            provider: "google",
            cookieBinding,
        });
        if (!stateCheck.ok) {
            return res.redirect(buildSafeFrontendRedirect("/login", { error: "oauth_state_invalid" }));
        }

        const tokenParams = new URLSearchParams({
            code,
            client_id: process.env.OAUTH_CLIENT,
            client_secret: process.env.OAUTH_SECRET_KEY,
            redirect_uri: process.env.GOOGLE_REDIRECT_URI,
            grant_type: "authorization_code",
        });
        if (stateCheck.data.codeVerifier) {
            tokenParams.set("code_verifier", stateCheck.data.codeVerifier);
        }

        const tokenResponse = await axios.post(
            "https://oauth2.googleapis.com/token",
            tokenParams.toString(),
            {
                headers: { "Content-Type": "application/x-www-form-urlencoded" },
                timeout: 10000,
            }
        );

        const { id_token } = tokenResponse.data || {};
        if (!id_token) {
            return res.redirect(buildSafeFrontendRedirect("/login", { error: "google_failed" }));
        }

        const googleClient = new OAuth2Client(process.env.OAUTH_CLIENT);
        const ticket = await googleClient.verifyIdToken({
            idToken: id_token,
            audience: process.env.OAUTH_CLIENT,
        });

        const googleUser = ticket.getPayload();
        if (!googleUser?.email || !googleUser.email_verified || !googleUser.sub) {
            return res.redirect(buildSafeFrontendRedirect("/login", { error: "google_email_unverified" }));
        }

        const gmail = googleUser.email.trim().toLowerCase();
        const googleId = String(googleUser.sub);

        let user = await User.findOne({ googleId });
        if (!user) {
            user = await User.findOne({ gmail });
            if (user) {
                if (user.googleId && user.googleId !== googleId) {
                    return res.redirect(
                        buildSafeFrontendRedirect("/login", { error: "google_account_mismatch" })
                    );
                }
                if (!user.isVerified) {
                    return res.redirect(
                        buildSafeFrontendRedirect("/login", { error: "account_exists_unverified" })
                    );
                }
                user.googleId = googleId;
                await user.save();
                await invalidateAuthUser(user._id);
            }
        }

        if (!user) {
            const { firstName, lastName } = splitDisplayName(
                `${googleUser.given_name || ""} ${googleUser.family_name || ""}`,
                gmail.split("@")[0]
            );
            const signupToken = await createOAuthSignupSession({
                provider: "google",
                googleId,
                gmail,
                firstName: (googleUser.given_name || firstName).slice(0, 50),
                lastName: (googleUser.family_name || lastName).slice(0, 50),
                suggestedUsername: sanitizeSuggestedUsername(gmail.split("@")[0]),
                avatarUrl: null,
            });
            res.cookie("oauth_signup", signupToken, getTransientOAuthCookieOptions());
            return res.redirect(buildSafeFrontendRedirect("/complete-profile", { provider: "google" }));
        }

        await issueSessionCookie(res, user);

        const nextPath = validateInternalReturnTo(stateCheck.data.returnTo, "/app/dashboard");
        if (!user.github?.connected || user.github?.status !== "connected") {
            return res.redirect(
                buildSafeFrontendRedirect("/login", {
                    step: "connect-github",
                    source: "login",
                    next: nextPath,
                })
            );
        }

        return res.redirect(buildSafeFrontendRedirect(nextPath));
    } catch (err) {
        console.error("[Google OAuth] Callback failed:", err.message);
        return res.redirect(buildSafeFrontendRedirect("/login", { error: "google_failed" }));
    }
});

// ─── GitHub OAuth Login (Redis single-use state + PKCE S256 + cookie binding) ──
authRouter.get("/login/github", oauthStartLimiter, async (req, res) => {
    try {
        if (!isOAuthVerificationConfigured()) {
            return res.redirect(buildSafeFrontendRedirect("/login", { error: "github_not_configured" }));
        }

        const returnTo = validateInternalReturnTo(req.query?.returnTo, "/app/dashboard");
        const { codeVerifier, codeChallenge } = generatePkcePair();
        const { state, cookieBinding } = await createOAuthState({
            provider: "github",
            returnTo,
            codeVerifier,
        });

        res.cookie("oauth_state_github", cookieBinding, getTransientOAuthCookieOptions());

        const params = new URLSearchParams({
            client_id: process.env.GITHUB_CLIENT_ID.trim(),
            redirect_uri: getGithubLoginRedirectUri(),
            scope: "read:user user:email",
            state,
            code_challenge: codeChallenge,
            code_challenge_method: "S256",
        });

        return res.redirect(`https://github.com/login/oauth/authorize?${params.toString()}`);
    } catch (err) {
        console.error("[GitHub OAuth] Start failed:", err.message);
        return res.redirect(buildSafeFrontendRedirect("/login", { error: "github_failed" }));
    }
});

authRouter.get("/login/github/callback", oauthStartLimiter, async (req, res) => {
    const cookieBinding = req.cookies?.oauth_state_github;
    clearAuthCookie(res, "oauth_state_github", true);

    try {
        if (req.query?.error === "access_denied") {
            return res.redirect(buildSafeFrontendRedirect("/login", { error: "github_cancelled" }));
        }

        const { code, state } = req.query;
        if (!code || typeof code !== "string") {
            return res.redirect(buildSafeFrontendRedirect("/login", { error: "github_failed" }));
        }

        const stateCheck = await consumeOAuthState({
            state,
            provider: "github",
            cookieBinding,
        });
        if (!stateCheck.ok) {
            return res.redirect(buildSafeFrontendRedirect("/login", { error: "oauth_state_invalid" }));
        }

        if (!isOAuthVerificationConfigured()) {
            return res.redirect(buildSafeFrontendRedirect("/login", { error: "github_not_configured" }));
        }

        // 1. Exchange authorization code (+ PKCE verifier) for user OAuth access token
        const tokenPayload = {
            client_id: process.env.GITHUB_CLIENT_ID.trim(),
            client_secret: process.env.GITHUB_CLIENT_SECRET.trim(),
            code,
            redirect_uri: getGithubLoginRedirectUri(),
        };
        if (stateCheck.data.codeVerifier) {
            tokenPayload.code_verifier = stateCheck.data.codeVerifier;
        }

        const tokenRes = await axios.post(
            "https://github.com/login/oauth/access_token",
            tokenPayload,
            {
                headers: {
                    Accept: "application/json",
                    "Content-Type": "application/json",
                    "User-Agent": "Codexa-App",
                },
                timeout: 10000,
            }
        );

        const accessToken = tokenRes.data?.access_token;
        if (!accessToken) {
            return res.redirect(buildSafeFrontendRedirect("/login", { error: "github_failed" }));
        }

        const ghHeaders = {
            Authorization: `Bearer ${accessToken}`,
            Accept: "application/vnd.github+json",
            "User-Agent": "Codexa-App",
            "X-GitHub-Api-Version": "2022-11-28",
        };

        // 2. Fetch authenticated GitHub profile and verified email list
        const [profileRes, emailsRes] = await Promise.all([
            axios.get("https://api.github.com/user", { headers: ghHeaders, timeout: 10000 }),
            axios.get("https://api.github.com/user/emails", { headers: ghHeaders, timeout: 10000 }),
        ]);

        const ghUser = profileRes.data;
        if (!ghUser?.id || !ghUser?.login) {
            return res.redirect(buildSafeFrontendRedirect("/login", { error: "github_failed" }));
        }

        const emails = Array.isArray(emailsRes.data) ? emailsRes.data : [];
        const primaryVerified = emails.find((e) => e.primary && e.verified && typeof e.email === "string");
        const anyVerified = emails.find((e) => e.verified && typeof e.email === "string");
        const chosenEmail = (primaryVerified || anyVerified)?.email?.trim().toLowerCase();

        if (!chosenEmail || !validator.isEmail(chosenEmail)) {
            return res.redirect(buildSafeFrontendRedirect("/login", { error: "github_email_unverified" }));
        }

        const githubId = String(ghUser.id);
        const profileUrl =
            typeof ghUser.html_url === "string" && ghUser.html_url.startsWith("https://github.com/")
                ? ghUser.html_url
                : `https://github.com/${encodeURIComponent(ghUser.login)}`;
        const avatarUrl =
            typeof ghUser.avatar_url === "string" && ghUser.avatar_url.startsWith("https://")
                ? ghUser.avatar_url
                : null;

        // 3. Match existing user safely: first by immutable githubId, else by verified email (only if local account is verified)
        let user = await User.findOne({ "github.githubId": githubId });
        if (!user) {
            user = await User.findOne({ gmail: chosenEmail });
            if (user) {
                if (user.github?.githubId && user.github.githubId !== githubId) {
                    return res.redirect(
                        buildSafeFrontendRedirect("/login", { error: "github_already_linked" })
                    );
                }
                if (!user.isVerified) {
                    return res.redirect(
                        buildSafeFrontendRedirect("/login", { error: "account_exists_unverified" })
                    );
                }
            }
        }

        // 4. Existing user -> update encrypted GitHub OAuth credentials, preserve any existing installationId, and sign in
        if (user) {
            const encryptedToken = encryptGithubToken(accessToken, user._id);
            user.github = {
                connected: true,
                status: "connected",
                githubId,
                username: String(ghUser.login).trim(),
                displayName: ghUser.name ? String(ghUser.name).trim() : null,
                avatarUrl,
                profileUrl,
                installationId: user.github?.installationId || null,
                accountType: user.github?.accountType || "User",
                repoSelection: user.github?.repoSelection || null,
                connectedAt: user.github?.connectedAt || new Date(),
                lastSyncedAt: new Date(),
                accessTokenEncrypted: encryptedToken,
                refreshTokenEncrypted: user.github?.refreshTokenEncrypted || null,
                tokenExpiresAt: user.github?.tokenExpiresAt || null,
            };
            await user.save();
            await invalidateAuthUser(user._id);
            await issueSessionCookie(res, user);

            const nextPath = validateInternalReturnTo(stateCheck.data.returnTo, "/app/dashboard");
            return res.redirect(buildSafeFrontendRedirect(nextPath));
        }

        // 5. New GitHub user -> store encrypted-token opaque session in Redis and send to Complete Profile
        const { firstName, lastName } = splitDisplayName(ghUser.name, ghUser.login);
        const pendingTokenEncrypted = encryptGithubToken(accessToken, "pending-signup");
        const signupToken = await createOAuthSignupSession({
            provider: "github",
            gmail: chosenEmail,
            firstName,
            lastName,
            suggestedUsername: sanitizeSuggestedUsername(ghUser.login),
            avatarUrl: null,
            github: {
                githubId,
                username: String(ghUser.login).trim(),
                displayName: ghUser.name ? String(ghUser.name).trim() : null,
                avatarUrl,
                profileUrl,
                pendingTokenEncrypted,
            },
        });

        res.cookie("oauth_signup", signupToken, getTransientOAuthCookieOptions());
        return res.redirect(buildSafeFrontendRedirect("/complete-profile", { provider: "github" }));
    } catch (err) {
        console.error("[GitHub OAuth] Callback failed:", err.message);
        return res.redirect(buildSafeFrontendRedirect("/login", { error: "github_failed" }));
    }
});

// ─── Local JWT Signup ─────────────────────────────────────────────────────────
authRouter.post("/auth/signup", authAttemptLimiter, async (req, res) => {
    try {
        const raw = req.body || {};
        const firstName = typeof raw.firstName === "string" ? raw.firstName.trim() : "";
        const middleName = typeof raw.middleName === "string" ? raw.middleName.trim() : "";
        const lastName = typeof raw.lastName === "string" ? raw.lastName.trim() : "";
        const gmail = typeof raw.gmail === "string" ? raw.gmail.trim().toLowerCase() : "";
        const username = typeof raw.username === "string" ? raw.username.trim().toLowerCase() : "";
        const password = raw.password;
        const termsAccepted = Boolean(raw.termsAccepted);

        validateSignUpData({
            firstName,
            middleName,
            lastName,
            gmail,
            username,
            password,
            termsAccepted,
        });

        const existingGmailUser = await User.findOne({ gmail }).select("_id").lean();
        if (existingGmailUser) {
            return res.status(409).json({
                success: false,
                message: "Email already exists",
            });
        }
        const existingUsernameUser = await User.findOne({ username }).select("_id").lean();
        if (existingUsernameUser) {
            return res.status(409).json({
                success: false,
                message: "Username already exists",
            });
        }

        const passwordHash = await bcrypt.hash(password, BCRYPT_PASSWORD_ROUNDS);

        const user = new User({
            gmail,
            password: passwordHash,
            termsAccepted,
            firstName,
            middleName,
            lastName,
            username,
            authProvider: "local",
            photoUrl: { url: pickDefaultAvatar() },
        });

        const savedUser = await user.save();
        upsertNewsletterSubscription(savedUser.gmail).catch(() => {});
        await issueSessionCookie(res, savedUser);

        if (resend) {
            resend.emails
                .send({
                    from: "CodeSarthi <astra@codexa.in>",
                    to: [savedUser.gmail],
                    subject: "Welcome to CodeSarthi",
                    html: `<body style="margin:0;padding:32px;background:#0a0a0c;color:#f4f4f5;font-family:Arial,Helvetica,sans-serif;">
                        <div style="max-width:520px;margin:0 auto;background:#111114;border:1px solid #27272a;border-radius:16px;padding:32px;">
                            <h1 style="margin:0 0 12px;font-size:24px;color:#fff;">Welcome to CodeSarthi, ${escapeHtml(savedUser.firstName)}</h1>
                            <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#a1a1aa;">
                                Your developer workspace is ready. Connect GitHub, map your repositories, manage sprint issues, and collaborate with Shastra AI in one place.
                            </p>
                            <a href="https://www.codexa.in/app/dashboard" style="display:inline-block;background:#ffffff;color:#09090b;text-decoration:none;font-weight:600;font-size:14px;padding:12px 24px;border-radius:8px;">Open Dashboard</a>
                        </div>
                    </body>`,
                })
                .catch((mailErr) => {
                    console.warn("[Auth] Welcome email dispatch failed:", mailErr?.message || mailErr);
                });
        }

        return res.status(201).json({
            success: true,
            message: "User registered successfully",
            data: buildAuthUserResponse(savedUser),
        });
    } catch (err) {
        if (err?.code === 11000) {
            return res.status(409).json({
                success: false,
                message: "Email or username already exists",
            });
        }
        return res.status(400).json({
            success: false,
            message: err.message || "Unable to register account",
            ...(err.passwordErrors ? { errors: err.passwordErrors } : {}),
        });
    }
});

// ─── Local JWT Signin (rate-limited, timing-safe, password policy audit) ─────
authRouter.post("/auth/signin", async (req, res) => {
    try {
        const rawGmail = req.body?.gmail;
        const password = req.body?.password;

        if (typeof rawGmail !== "string" || typeof password !== "string" || !rawGmail.trim() || !password) {
            return res.status(400).json({
                success: false,
                message: "Credentials are required",
            });
        }

        const gmail = rawGmail.trim().toLowerCase();
        const ip = getClientIp(req);

        const [ipLimit, accountLimit] = await Promise.all([
            checkRateLimit("signin-ip", ip, 25, 15 * 60),
            checkRateLimit("signin-acct", `${ip}:${gmail}`, 8, 15 * 60),
        ]);
        if (!ipLimit.allowed || !accountLimit.allowed) {
            return res.status(429).json({
                success: false,
                message: "Too many sign-in attempts. Please wait 15 minutes and try again.",
            });
        }

        const user = await User.findOne({ gmail }).select("+password");
        if (!user) {
            // Timing equalization so response latency does not enumerate valid emails
            await bcrypt.compare(password, DUMMY_PASSWORD_HASH);
            return res.status(401).json({
                success: false,
                message: "Invalid Credentials",
            });
        }

        const isPasswordValid = await user.validatePassword(password);
        if (!isPasswordValid) {
            return res.status(401).json({
                success: false,
                message: "Invalid Credentials",
            });
        }

        // Audit password against the upgraded personalized policy without locking out legacy users
        const passwordAudit = evaluatePasswordStrength(password, {
            firstName: user.firstName,
            middleName: user.middleName,
            lastName: user.lastName,
            username: user.username,
            gmail: user.gmail,
        });

        await issueSessionCookie(res, user);

        return res.status(200).json({
            success: true,
            message: "User logged in successfully",
            data: buildAuthUserResponse(user, {
                passwordNeedsUpgrade: !passwordAudit.valid,
                passwordWarnings: passwordAudit.valid ? [] : passwordAudit.errors,
            }),
        });
    } catch {
        return res.status(400).json({
            success: false,
            message: "Login Failed",
        });
    }
});

// ─── Signout (revokes JWT jti in Redis + clears cookie with matching attrs) ──
authRouter.post("/auth/signout", async (req, res) => {
    try {
        const token = req.cookies?.token;
        if (token) {
            try {
                const decoded = jwt.verify(token, process.env.JWT_SECRET, JWT_VERIFY_OPTIONS);
                if (decoded?.jti) {
                    await revokeJwt(decoded.jti, decoded.exp);
                }
                if (req.body?.allDevices === true && decoded?._id) {
                    await User.findByIdAndUpdate(decoded._id, { $inc: { tokenVersion: 1 } });
                    await invalidateAuthUser(decoded._id);
                }
            } catch {
                // Token already invalid/expired; proceed to clear cookie
            }
        }
    } finally {
        clearAuthCookie(res, "token", false);
    }

    return res.status(200).json({
        success: true,
        message: "Logout Successful!!",
    });
});

// ─── Email Verification OTP Send (rate-limit BEFORE storing OTP) ──────────────
authRouter.get("/auth/verify-email", userAuth, async (req, res) => {
    try {
        const { gmail: userGmail, isVerified, firstName, lastName } = req.user;

        if (isVerified) {
            return res.status(400).json({
                success: false,
                message: "User is already verified",
            });
        }
        if (!userGmail) {
            return res.status(400).json({
                success: false,
                message: "Something went wrong",
            });
        }

        const rateResult = await checkRateLimit("verify-email-send", userGmail, 3, 300);
        if (!rateResult.allowed) {
            return res.status(429).json({
                success: false,
                message: "Too many OTP requests. Try again later.",
            });
        }

        const otp = crypto.randomInt(100000, 1000000).toString();
        const otpHash = await bcrypt.hash(otp, 10);

        const otpKey = `otp:hash:${userGmail.toLowerCase()}`;
        await redis.set(otpKey, otpHash, { EX: 300 });
        await clearOtpFailures("verify-email", userGmail.toLowerCase());

        if (!resend) {
            return res.status(503).json({
                success: false,
                message: "Email service is not configured.",
            });
        }

        const { error } = await resend.emails.send({
            from: "CodeSarthi <astra@codexa.in>",
            to: [userGmail],
            subject: "Your Verification Code",
            html: `<body style="margin:0;padding:32px;background:#f0f2ff;font-family:Arial,Helvetica,sans-serif;">
                <div style="max-width:520px;margin:0 auto;background:#ffffff;border:1px solid #dde0f5;border-radius:16px;padding:32px;">
                    <h1 style="margin:0 0 8px;font-size:22px;color:#1a1a2e;">Verify your email address</h1>
                    <p style="margin:0 0 20px;font-size:14px;color:#52525b;">Hello ${escapeHtml(firstName)} ${escapeHtml(lastName)}, use the code below to verify your CodeSarthi account.</p>
                    <div style="background:#1a1a2e;border-radius:12px;padding:20px;text-align:center;font-size:28px;font-weight:700;letter-spacing:8px;color:#ffffff;">${otp}</div>
                    <p style="margin:16px 0 0;font-size:13px;color:#ef4444;font-weight:600;text-align:center;">This code expires in 5 minutes.</p>
                </div>
            </body>`,
        });

        if (error) {
            console.error("[Auth] Verification email error:", error);
            return res.status(502).json({
                success: false,
                message: "Failed to send verification email",
            });
        }

        return res.status(200).json({
            success: true,
            message: "Verification sent to email",
        });
    } catch {
        return res.status(500).json({
            success: false,
            message: "Failed to send verification email",
        });
    }
});

// ─── Email Verification OTP Match (attempt-limited + cache invalidation) ──────
authRouter.post("/auth/verify-email", userAuth, async (req, res) => {
    try {
        const targetUser = req.user;
        const toVerifyotp = req.body?.toVerifyotp;
        const userGmail = targetUser.gmail?.toLowerCase();

        if (!userGmail) {
            return res.status(400).json({
                success: false,
                message: "Something went wrong",
            });
        }

        if (typeof toVerifyotp !== "string" || !/^\d{6}$/.test(toVerifyotp.trim())) {
            return res.status(400).json({
                success: false,
                message: "Please enter a valid 6-digit OTP.",
            });
        }

        const otpKey = `otp:hash:${userGmail}`;
        const storedOtpHash = await redis.get(otpKey);
        if (!storedOtpHash) {
            return res.status(400).json({
                success: false,
                message: "Please resend the OTP!",
            });
        }

        const isOtpValid = await bcrypt.compare(toVerifyotp.trim(), storedOtpHash);
        if (!isOtpValid) {
            const failure = await recordOtpFailure("verify-email", userGmail, 300);
            if (failure.locked) {
                await redis.del(otpKey);
                await clearOtpFailures("verify-email", userGmail);
                return res.status(429).json({
                    success: false,
                    message: "Too many incorrect attempts. Please request a new OTP.",
                });
            }
            return res.status(400).json({
                success: false,
                message: "Invalid OTP",
            });
        }

        await redis.del(otpKey);
        await clearOtpFailures("verify-email", userGmail);

        if (!targetUser.isVerified) {
            await User.findByIdAndUpdate(targetUser._id, { $set: { isVerified: true } });
            await invalidateAuthUser(targetUser._id);
        }

        if (resend) {
            resend.emails
                .send({
                    from: "CodeSarthi <astra@codexa.in>",
                    to: [userGmail],
                    subject: "Your Email Verification Status",
                    html: `<body style="margin:0;padding:32px;background:#f0f2ff;font-family:Arial,Helvetica,sans-serif;">
                        <div style="max-width:520px;margin:0 auto;background:#ffffff;border:1px solid #dde0f5;border-radius:16px;padding:32px;">
                            <h1 style="margin:0 0 8px;font-size:22px;color:#0f6e56;">Email verified successfully</h1>
                            <p style="margin:0;font-size:14px;color:#3f3f46;">Hi ${escapeHtml(targetUser.firstName)}, your CodeSarthi account (@${escapeHtml(targetUser.username)}) is now verified.</p>
                        </div>
                    </body>`,
                })
                .catch(() => {});
        }

        return res.status(200).json({
            success: true,
            message: "Email verified",
        });
    } catch {
        return res.status(500).json({
            success: false,
            message: "Failed to verify email",
        });
    }
});

module.exports = authRouter;
