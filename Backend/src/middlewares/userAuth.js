const jwt = require("jsonwebtoken");
const User = require("../models/user");
const { touchUserFromHttp } = require("../Socket/Services/PresenceService");
const {
    isJwtRevoked,
    getCachedAuthUser,
    setCachedAuthUser,
    getCachedTokenMeta,
} = require("../services/authCacheService");

const JWT_VERIFY_OPTIONS = {
    algorithms: ["HS256"],
    issuer: "codexa",
    audience: "codexa-app",
};

async function verifySessionToken(token) {
    if (!token || typeof token !== "string") {
        throw new Error("Authentication required");
    }

    const decodedObj = jwt.verify(token, process.env.JWT_SECRET, JWT_VERIFY_OPTIONS);
    const { _id, jti, tv, iat } = decodedObj || {};

    if (!_id || typeof _id !== "string") {
        throw new Error("Invalid session token");
    }

    // Check Redis single-token revocation blocklist (instant logout)
    if (jti && (await isJwtRevoked(jti))) {
        throw new Error("Session has been revoked. Please sign in again.");
    }

    // Fast Redis check for tokenVersion / password-change invalidation
    const tokenMeta = await getCachedTokenMeta(_id);
    if (tokenMeta) {
        if (Number(tv || 0) !== Number(tokenMeta.tv || 0)) {
            throw new Error("Session invalidated. Please sign in again.");
        }
        if (tokenMeta.pwdAt && iat && iat * 1000 + 1000 < Number(tokenMeta.pwdAt)) {
            throw new Error("Password was recently changed. Please sign in again.");
        }
    }

    // Try cached safe user snapshot before hitting MongoDB
    let user = null;
    const cached = await getCachedAuthUser(_id);
    if (cached && cached._id) {
        user = User.hydrate(cached);
    } else {
        user = await User.findById(_id);
        if (!user) {
            throw new Error("User not found");
        }
        await setCachedAuthUser(user);
    }

    // Authoritative check against user's persisted tokenVersion & password change timestamp
    if (Number(tv || 0) !== Number(user.tokenVersion || 0)) {
        throw new Error("Session invalidated. Please sign in again.");
    }
    if (user.dateOfPasswordChange && iat) {
        const pwdChangedMs = new Date(user.dateOfPasswordChange).getTime();
        if (iat * 1000 + 1000 < pwdChangedMs) {
            throw new Error("Password was recently changed. Please sign in again.");
        }
    }

    return { user, decoded: decodedObj };
}

const userAuth = async (req, res, next) => {
    try {
        const token = req.cookies?.token;
        if (!token) {
            return res.status(401).json({
                success: false,
                message: "Please Login!",
            });
        }

        const { user, decoded } = await verifySessionToken(token);
        req.user = user;
        req.authTokenPayload = decoded;
        touchUserFromHttp(user._id);
        return next();
    } catch (err) {
        return res.status(401).json({
            success: false,
            error: "Unauthorized",
            message: err.message || "Invalid or expired session",
        });
    }
};

module.exports = {
    userAuth,
    verifySessionToken,
    JWT_VERIFY_OPTIONS,
};
