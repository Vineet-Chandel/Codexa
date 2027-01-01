const crypto = require("crypto");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");

// In-memory mock of Redis client for isolated unit tests
const store = new Map();
const mockRedis = {
    isOpen: true,
    isReady: true,
    async get(key) {
        return store.has(key) ? store.get(key) : null;
    },
    async set(key, value) {
        store.set(key, value);
        return "OK";
    },
    async del(key) {
        const existed = store.delete(key);
        return existed ? 1 : 0;
    },
    async getDel(key) {
        const val = store.has(key) ? store.get(key) : null;
        store.delete(key);
        return val;
    },
    async incr(key) {
        const next = (Number(store.get(key)) || 0) + 1;
        store.set(key, String(next));
        return next;
    },
    async expire() {
        return 1;
    },
    async exists(key) {
        return store.has(key) ? 1 : 0;
    },
};

jest.mock("../configs/redis", () => mockRedis);

const {
    evaluatePasswordStrength,
    assertStrongPassword,
} = require("../utils/passwordPolicy");
const { validateSignUpData } = require("../utils/validation");
const {
    sanitizeUserForCache,
    createOAuthState,
    consumeOAuthState,
    createOAuthSignupSession,
    getOAuthSignupSession,
    consumeOAuthSignupSession,
    revokeJwt,
    isJwtRevoked,
    recordOtpFailure,
    clearOtpFailures,
    checkRateLimit,
    generatePkcePair,
    getCachedAuthUser,
    setCachedAuthUser,
    invalidateAuthUser,
} = require("../services/authCacheService");
const User = require("../models/user");
const { verifySessionToken } = require("../middlewares/userAuth");

describe("Personalized Strong Password Policy", () => {
    const profileCtx = {
        firstName: "Vineet",
        middleName: "Singh",
        lastName: "Chandel",
        username: "vineet_dev",
        gmail: "vineetchandel99@gmail.com",
    };

    test("rejects passwords containing first name, last name, username, email prefix, or reversed name", () => {
        expect(evaluatePasswordStrength("Vineet!89#Qp", profileCtx).valid).toBe(false);
        expect(evaluatePasswordStrength("Chandel$47Km", profileCtx).valid).toBe(false);
        expect(evaluatePasswordStrength("V!n33t#89Kmz", profileCtx).valid).toBe(false);
        expect(evaluatePasswordStrength("Ch@nd3l!72Xz", profileCtx).valid).toBe(false);
        expect(evaluatePasswordStrength("Teeniv#89Kmq", profileCtx).valid).toBe(false);
        expect(evaluatePasswordStrength("Singh@92Kmqz", profileCtx).valid).toBe(false);
        expect(evaluatePasswordStrength("My_vineet_dev#9", profileCtx).valid).toBe(false);
        expect(() => assertStrongPassword("Vineet!89#Qp", profileCtx)).toThrow(/first name|full name/i);
    });

    test("rejects short, sequential, repeated, common, brand, whitespace-edge, and >72-byte passwords", () => {
        expect(evaluatePasswordStrength("Ab1!xy", profileCtx).valid).toBe(false);
        expect(evaluatePasswordStrength("K9#mP1234qZ", profileCtx).valid).toBe(false);
        expect(evaluatePasswordStrength("K9#mPabcdqZ", profileCtx).valid).toBe(false);
        expect(evaluatePasswordStrength("K9#mPaaaaqZ", profileCtx).valid).toBe(false);
        expect(evaluatePasswordStrength("P@ssw0rd!98z", profileCtx).valid).toBe(false);
        expect(evaluatePasswordStrength("Codexa!82#Km", profileCtx).valid).toBe(false);
        expect(evaluatePasswordStrength(" Shastra!92#Km", profileCtx).valid).toBe(false);
        expect(evaluatePasswordStrength("K9#mP".repeat(20), profileCtx).valid).toBe(false);
    });

    test("accepts strong unique passwords unrelated to identity", () => {
        const res = evaluatePasswordStrength("K9#mP!qR7@vX2z", profileCtx);
        expect(res.valid).toBe(true);
        expect(res.score).toBeGreaterThanOrEqual(4);
        expect(res.errors).toEqual([]);
    });

    test("validateSignUpData validates gmail (not data.email) and rejects name-in-password", () => {
        expect(() =>
            validateSignUpData({
                firstName: "Vineet",
                lastName: "Chandel",
                gmail: "not-an-email",
                username: "v_chandel",
                password: "K9#mP!qR7@vX2z",
                termsAccepted: true,
            })
        ).toThrow(/Email is not valid/i);

        expect(() =>
            validateSignUpData({
                firstName: "Vineet",
                lastName: "Chandel",
                gmail: "vineet@example.com",
                username: "v_chandel",
                password: "Vineet!98#KpQ",
                termsAccepted: true,
            })
        ).toThrow(/first name/i);
    });
});

describe("Redis Auth Cache, OAuth State, PKCE & Revocation", () => {
    const origSecret = process.env.JWT_SECRET;
    const origEncKey = process.env.GITHUB_TOKEN_ENCRYPTION_KEY;

    beforeEach(() => {
        store.clear();
        process.env.JWT_SECRET = "test-jwt-secret-key-0123456789abcdef";
        process.env.GITHUB_TOKEN_ENCRYPTION_KEY = crypto.randomBytes(32).toString("hex");
    });

    afterAll(() => {
        process.env.JWT_SECRET = origSecret;
        if (origEncKey === undefined) delete process.env.GITHUB_TOKEN_ENCRYPTION_KEY;
        else process.env.GITHUB_TOKEN_ENCRYPTION_KEY = origEncKey;
    });

    test("sanitizeUserForCache strips password and encrypted GitHub tokens", () => {
        const safe = sanitizeUserForCache({
            _id: "u1",
            gmail: "dev@example.com",
            password: "$2b$12$hashedpassword",
            github: {
                connected: true,
                status: "connected",
                username: "octocat",
                accessTokenEncrypted: { ciphertext: "secret" },
                refreshTokenEncrypted: { ciphertext: "refresh" },
                tokenExpiresAt: new Date(),
            },
        });
        expect(safe.password).toBeUndefined();
        expect(safe.github.accessTokenEncrypted).toBeUndefined();
        expect(safe.github.refreshTokenEncrypted).toBeUndefined();
        expect(safe.github.tokenExpiresAt).toBeUndefined();
        expect(safe.github.username).toBe("octocat");
    });

    test("OAuth state is single-use, provider-bound, and cookie-bound", async () => {
        const { codeVerifier, codeChallenge } = generatePkcePair();
        expect(codeChallenge).not.toBe(codeVerifier);
        expect(codeChallenge.length).toBeGreaterThanOrEqual(40);

        const { state, cookieBinding } = await createOAuthState({
            provider: "github",
            returnTo: "/app/dashboard",
            codeVerifier,
        });

        // Wrong provider must fail (and consume state)
        const badProvider = await consumeOAuthState({ state, provider: "google", cookieBinding });
        expect(badProvider.ok).toBe(false);

        // Replay must fail
        const replay = await consumeOAuthState({ state, provider: "github", cookieBinding });
        expect(replay.ok).toBe(false);

        // Wrong cookie binding must fail
        const s2 = await createOAuthState({ provider: "github", returnTo: "/app", codeVerifier });
        const badCookie = await consumeOAuthState({
            state: s2.state,
            provider: "github",
            cookieBinding: "wrong-binding",
        });
        expect(badCookie.ok).toBe(false);

        // Happy path succeeds exactly once
        const s3 = await createOAuthState({ provider: "github", returnTo: "/app", codeVerifier });
        const ok = await consumeOAuthState({
            state: s3.state,
            provider: "github",
            cookieBinding: s3.cookieBinding,
        });
        expect(ok.ok).toBe(true);
        expect(ok.data.codeVerifier).toBe(codeVerifier);

        const secondTry = await consumeOAuthState({
            state: s3.state,
            provider: "github",
            cookieBinding: s3.cookieBinding,
        });
        expect(secondTry.ok).toBe(false);
    });

    test("OAuth signup session supports read before atomic single-use consume", async () => {
        const token = await createOAuthSignupSession({
            provider: "github",
            gmail: "octo@example.com",
            suggestedUsername: "octocat",
        });
        const peek = await getOAuthSignupSession(token);
        expect(peek.provider).toBe("github");
        const consumed = await consumeOAuthSignupSession(token);
        expect(consumed.gmail).toBe("octo@example.com");
        expect(await consumeOAuthSignupSession(token)).toBeNull();
    });

    test("verifySessionToken enforces HS256, issuer/audience, revocation jti, tokenVersion, and pwd timestamp", async () => {
        const userId = new mongoose.Types.ObjectId();
        const userDoc = new User({
            _id: userId,
            gmail: "sec@example.com",
            firstName: "Asha",
            lastName: "Verma",
            username: "asha_v",
            password: "hashed-value",
            termsAccepted: true,
            isVerified: true,
            tokenVersion: 2,
        });

        await setCachedAuthUser(userDoc);
        expect((await getCachedAuthUser(userId)).gmail).toBe("sec@example.com");

        const validToken = await userDoc.getJWT();
        const verified = await verifySessionToken(validToken);
        expect(String(verified.user._id)).toBe(String(userId));

        // Revoked jti must fail immediately
        await revokeJwt(verified.decoded.jti, verified.decoded.exp);
        expect(await isJwtRevoked(verified.decoded.jti)).toBe(true);
        await expect(verifySessionToken(validToken)).rejects.toThrow(/revoked/i);

        // Wrong tokenVersion must fail
        const staleTvToken = jwt.sign(
            { _id: userId.toString(), jti: crypto.randomUUID(), tv: 1 },
            process.env.JWT_SECRET,
            { algorithm: "HS256", expiresIn: "1h", issuer: "codexa", audience: "codexa-app" }
        );
        await expect(verifySessionToken(staleTvToken)).rejects.toThrow(/invalidated/i);

        // Wrong issuer/audience must fail
        const wrongIss = jwt.sign(
            { _id: userId.toString(), jti: crypto.randomUUID(), tv: 2 },
            process.env.JWT_SECRET,
            { algorithm: "HS256", expiresIn: "1h", issuer: "other-app", audience: "codexa-app" }
        );
        await expect(verifySessionToken(wrongIss)).rejects.toThrow();

        await invalidateAuthUser(userId);
        expect(await getCachedAuthUser(userId)).toBeNull();
    });

    test("OTP failure counter locks out after 5 attempts and rate limiter caps bursts", async () => {
        for (let i = 1; i <= 4; i += 1) {
            const res = await recordOtpFailure("forgot-pass", "tok-1");
            expect(res.locked).toBe(false);
        }
        expect((await recordOtpFailure("forgot-pass", "tok-1")).locked).toBe(true);
        await clearOtpFailures("forgot-pass", "tok-1");

        expect((await checkRateLimit("signin-test", "1.2.3.4", 2, 60)).allowed).toBe(true);
        expect((await checkRateLimit("signin-test", "1.2.3.4", 2, 60)).allowed).toBe(true);
        expect((await checkRateLimit("signin-test", "1.2.3.4", 2, 60)).allowed).toBe(false);
    });
});
