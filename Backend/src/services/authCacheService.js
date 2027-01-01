const crypto = require("crypto");
const redis = require("../configs/redis");

const AUTH_CACHE_PREFIX = "auth:user:";
const REVOKED_JTI_PREFIX = "auth:revoked:";
const OAUTH_STATE_PREFIX = "auth:oauth:state:";
const OAUTH_SIGNUP_PREFIX = "auth:oauth:signup:";
const RATE_LIMIT_PREFIX = "auth:rate:";
const OTP_FAIL_PREFIX = "auth:otp:fail:";
const TOKEN_VERSION_PREFIX = "auth:tv:";

const USER_CACHE_TTL_SECONDS = 120;
const OAUTH_STATE_TTL_SECONDS = 600;
const OAUTH_SIGNUP_TTL_SECONDS = 600;
const MAX_OTP_VERIFY_ATTEMPTS = 5;

const memoryRateLimits = new Map();

function sha256(value) {
    return crypto.createHash("sha256").update(String(value)).digest("hex");
}

function isRedisReady() {
    return Boolean(redis && redis.isOpen && redis.isReady !== false);
}

function timingSafeEqualStrings(a, b) {
    if (typeof a !== "string" || typeof b !== "string") return false;
    const bufA = Buffer.from(a, "utf8");
    const bufB = Buffer.from(b, "utf8");
    if (bufA.length !== bufB.length) return false;
    return crypto.timingSafeEqual(bufA, bufB);
}

function isProduction() {
    return process.env.NODE_ENV === "production";
}

function getAuthCookieOptions(maxAgeMs = 8 * 60 * 60 * 1000) {
    return {
        httpOnly: true,
        secure: isProduction(),
        sameSite: isProduction() ? "none" : "lax",
        path: "/",
        maxAge: maxAgeMs,
    };
}

function getTransientOAuthCookieOptions(maxAgeMs = 10 * 60 * 1000) {
    return {
        httpOnly: true,
        secure: isProduction(),
        sameSite: "lax",
        path: "/",
        maxAge: maxAgeMs,
    };
}

function clearAuthCookie(res, name, transient = false) {
    const base = transient ? getTransientOAuthCookieOptions(0) : getAuthCookieOptions(0);
    const { maxAge, ...clearOpts } = base;
    res.clearCookie(name, clearOpts);
}

function sanitizeUserForCache(user) {
    if (!user) return null;
    const raw = typeof user.toObject === "function" ? user.toObject({ getters: false }) : { ...user };
    delete raw.password;
    if (raw.github) {
        const gh = { ...raw.github };
        delete gh.accessTokenEncrypted;
        delete gh.refreshTokenEncrypted;
        delete gh.tokenExpiresAt;
        raw.github = gh;
    }
    return raw;
}

async function getCachedAuthUser(userId) {
    if (!userId || !isRedisReady()) return null;
    try {
        const raw = await redis.get(`${AUTH_CACHE_PREFIX}${String(userId)}`);
        if (!raw) return null;
        return JSON.parse(raw);
    } catch {
        return null;
    }
}

async function setCachedAuthUser(user) {
    if (!user?._id || !isRedisReady()) return;
    try {
        const safe = sanitizeUserForCache(user);
        if (!safe) return;
        const userId = String(user._id);
        await redis.set(`${AUTH_CACHE_PREFIX}${userId}`, JSON.stringify(safe), {
            EX: USER_CACHE_TTL_SECONDS,
        });
        await redis.set(
            `${TOKEN_VERSION_PREFIX}${userId}`,
            JSON.stringify({
                tv: Number(user.tokenVersion || 0),
                pwdAt: user.dateOfPasswordChange ? new Date(user.dateOfPasswordChange).getTime() : 0,
            }),
            { EX: USER_CACHE_TTL_SECONDS * 3 }
        );
    } catch {
        // Cache write errors should never break auth flows
    }
}

async function invalidateAuthUser(userId) {
    if (!userId || !isRedisReady()) return;
    const id = String(userId);
    try {
        await Promise.all([
            redis.del(`${AUTH_CACHE_PREFIX}${id}`),
            redis.del(`${TOKEN_VERSION_PREFIX}${id}`),
        ]);
    } catch {
        // Best effort cache invalidation
    }
}

async function getCachedTokenMeta(userId) {
    if (!userId || !isRedisReady()) return null;
    try {
        const raw = await redis.get(`${TOKEN_VERSION_PREFIX}${String(userId)}`);
        if (!raw) return null;
        return JSON.parse(raw);
    } catch {
        return null;
    }
}

async function revokeJwt(jti, expUnixSeconds) {
    if (!jti || !isRedisReady()) return false;
    const nowSec = Math.floor(Date.now() / 1000);
    const ttl = Math.max(1, Math.min(24 * 60 * 60, (expUnixSeconds || nowSec + 8 * 60 * 60) - nowSec));
    try {
        await redis.set(`${REVOKED_JTI_PREFIX}${jti}`, "1", { EX: ttl });
        return true;
    } catch {
        return false;
    }
}

async function isJwtRevoked(jti) {
    if (!jti || !isRedisReady()) return false;
    try {
        const val = await redis.get(`${REVOKED_JTI_PREFIX}${jti}`);
        return val === "1";
    } catch {
        return false;
    }
}

async function atomicGetDel(key) {
    if (typeof redis.getDel === "function") {
        return redis.getDel(key);
    }
    const multi = redis.multi();
    multi.get(key);
    multi.del(key);
    const result = await multi.exec();
    return Array.isArray(result) ? result[0] : null;
}

async function createOAuthState({ provider, returnTo = "/app/dashboard", codeVerifier = null }) {
    if (!isRedisReady()) {
        throw new Error("Redis is required to initiate secure OAuth state.");
    }
    const state = crypto.randomBytes(32).toString("hex");
    const cookieBinding = crypto.randomBytes(32).toString("hex");
    const key = `${OAUTH_STATE_PREFIX}${sha256(state)}`;
    const payload = {
        provider,
        cookieBinding,
        codeVerifier,
        returnTo,
        createdAt: Date.now(),
    };
    await redis.set(key, JSON.stringify(payload), { EX: OAUTH_STATE_TTL_SECONDS });
    return { state, cookieBinding };
}

async function consumeOAuthState({ state, provider, cookieBinding }) {
    if (!state || typeof state !== "string" || state.length < 32) {
        return { ok: false, reason: "invalid_state" };
    }
    if (!isRedisReady()) {
        return { ok: false, reason: "state_store_unavailable" };
    }
    const key = `${OAUTH_STATE_PREFIX}${sha256(state)}`;
    let raw = null;
    try {
        raw = await atomicGetDel(key);
    } catch {
        return { ok: false, reason: "state_store_unavailable" };
    }
    if (!raw) {
        return { ok: false, reason: "expired_state" };
    }
    let parsed;
    try {
        parsed = JSON.parse(raw);
    } catch {
        return { ok: false, reason: "invalid_state" };
    }
    if (parsed.provider !== provider) {
        return { ok: false, reason: "invalid_state" };
    }
    if (!cookieBinding || !timingSafeEqualStrings(parsed.cookieBinding, cookieBinding)) {
        return { ok: false, reason: "invalid_state" };
    }
    return { ok: true, data: parsed };
}

async function createOAuthSignupSession(payload) {
    if (!isRedisReady()) {
        throw new Error("Redis is required to store OAuth signup sessions.");
    }
    const token = crypto.randomBytes(32).toString("hex");
    const key = `${OAUTH_SIGNUP_PREFIX}${sha256(token)}`;
    await redis.set(key, JSON.stringify({ ...payload, createdAt: Date.now() }), {
        EX: OAUTH_SIGNUP_TTL_SECONDS,
    });
    return token;
}

async function getOAuthSignupSession(token) {
    if (!token || typeof token !== "string" || token.length < 32 || !isRedisReady()) {
        return null;
    }
    try {
        const raw = await redis.get(`${OAUTH_SIGNUP_PREFIX}${sha256(token)}`);
        return raw ? JSON.parse(raw) : null;
    } catch {
        return null;
    }
}

async function consumeOAuthSignupSession(token) {
    if (!token || typeof token !== "string" || token.length < 32 || !isRedisReady()) {
        return null;
    }
    try {
        const raw = await atomicGetDel(`${OAUTH_SIGNUP_PREFIX}${sha256(token)}`);
        return raw ? JSON.parse(raw) : null;
    } catch {
        return null;
    }
}

async function checkRateLimit(scope, identifier, maxAttempts, windowSeconds) {
    const keyId = sha256(`${scope}:${String(identifier || "anon").toLowerCase()}`);
    const redisKey = `${RATE_LIMIT_PREFIX}${keyId}`;

    if (isRedisReady()) {
        try {
            const count = await redis.incr(redisKey);
            if (count === 1) {
                await redis.expire(redisKey, windowSeconds);
            }
            return {
                allowed: count <= maxAttempts,
                count,
                remaining: Math.max(0, maxAttempts - count),
                retryAfterSeconds: windowSeconds,
            };
        } catch {
            // Fall through to bounded in-memory limiter if Redis momentarily errors
        }
    }

    const now = Date.now();
    const entry = memoryRateLimits.get(redisKey);
    if (!entry || now > entry.expiresAt) {
        if (memoryRateLimits.size > 10000) {
            for (const [k, v] of memoryRateLimits) {
                if (now > v.expiresAt) memoryRateLimits.delete(k);
            }
        }
        memoryRateLimits.set(redisKey, { count: 1, expiresAt: now + windowSeconds * 1000 });
        return { allowed: true, count: 1, remaining: maxAttempts - 1, retryAfterSeconds: windowSeconds };
    }
    entry.count += 1;
    return {
        allowed: entry.count <= maxAttempts,
        count: entry.count,
        remaining: Math.max(0, maxAttempts - entry.count),
        retryAfterSeconds: Math.max(1, Math.ceil((entry.expiresAt - now) / 1000)),
    };
}

function authRateLimiter({ scope, max, windowSeconds, message, keyByBodyField = null }) {
    return async (req, res, next) => {
        try {
            const ip = req.ip || req.socket?.remoteAddress || "unknown";
            const extra =
                keyByBodyField && typeof req.body?.[keyByBodyField] === "string"
                    ? `:${req.body[keyByBodyField].trim().toLowerCase()}`
                    : "";
            const result = await checkRateLimit(scope, `${ip}${extra}`, max, windowSeconds);
            res.setHeader("X-RateLimit-Limit", String(max));
            res.setHeader("X-RateLimit-Remaining", String(result.remaining));
            if (!result.allowed) {
                res.setHeader("Retry-After", String(result.retryAfterSeconds));
                return res.status(429).json({
                    success: false,
                    message: message || "Too many requests. Please try again later.",
                });
            }
            return next();
        } catch {
            return next();
        }
    };
}

async function recordOtpFailure(scope, identifier, windowSeconds = 300) {
    const key = `${OTP_FAIL_PREFIX}${sha256(`${scope}:${String(identifier)}`)}`;
    if (!isRedisReady()) return { attempts: 1, locked: false };
    try {
        const attempts = await redis.incr(key);
        if (attempts === 1) {
            await redis.expire(key, windowSeconds);
        }
        return { attempts, locked: attempts >= MAX_OTP_VERIFY_ATTEMPTS };
    } catch {
        return { attempts: 1, locked: false };
    }
}

async function clearOtpFailures(scope, identifier) {
    const key = `${OTP_FAIL_PREFIX}${sha256(`${scope}:${String(identifier)}`)}`;
    if (!isRedisReady()) return;
    try {
        await redis.del(key);
    } catch {
        // Ignore cleanup failure
    }
}

function generatePkcePair() {
    const codeVerifier = crypto.randomBytes(32).toString("base64url");
    const codeChallenge = crypto
        .createHash("sha256")
        .update(codeVerifier)
        .digest("base64url");
    return { codeVerifier, codeChallenge };
}

function getClientIp(req) {
    return req.ip || req.socket?.remoteAddress || "unknown";
}

module.exports = {
    MAX_OTP_VERIFY_ATTEMPTS,
    sha256,
    isRedisReady,
    timingSafeEqualStrings,
    getAuthCookieOptions,
    getTransientOAuthCookieOptions,
    clearAuthCookie,
    sanitizeUserForCache,
    getCachedAuthUser,
    setCachedAuthUser,
    invalidateAuthUser,
    getCachedTokenMeta,
    revokeJwt,
    isJwtRevoked,
    atomicGetDel,
    createOAuthState,
    consumeOAuthState,
    createOAuthSignupSession,
    getOAuthSignupSession,
    consumeOAuthSignupSession,
    checkRateLimit,
    authRateLimiter,
    recordOtpFailure,
    clearOtpFailures,
    generatePkcePair,
    getClientIp,
};
