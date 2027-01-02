const express = require("express");
const passRoute = express.Router();
const bcrypt = require("bcryptjs");
const crypto = require("crypto");
const { Resend } = require("resend");

const { userAuth } = require("../middlewares/userAuth");
const User = require("../models/user");
const redis = require("../configs/redis");
const { assertStrongPassword } = require("../utils/passwordPolicy");
const {
    getAuthCookieOptions,
    clearAuthCookie,
    setCachedAuthUser,
    invalidateAuthUser,
    atomicGetDel,
    checkRateLimit,
    recordOtpFailure,
    clearOtpFailures,
    getClientIp,
} = require("../services/authCacheService");

const resend = process.env.RESEND_API_KEY
    ? new Resend(String(process.env.RESEND_API_KEY))
    : null;

const BCRYPT_PASSWORD_ROUNDS = 12;

function escapeHtml(value) {
    return String(value ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

function sendPasswordChangedAlert(user) {
    if (!resend || !user?.gmail) return;
    resend.emails
        .send({
            from: "CodeSarthi <astra@codexa.in>",
            to: [user.gmail],
            subject: "Security Alert: Password Changed",
            html: `<body style="margin:0;padding:32px;background:#f0f2ff;font-family:Arial,Helvetica,sans-serif;">
                <div style="max-width:520px;margin:0 auto;background:#ffffff;border:1px solid #dde0f5;border-radius:16px;padding:32px;">
                    <h1 style="margin:0 0 8px;font-size:22px;color:#991b1b;">Your password was changed</h1>
                    <p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#3f3f46;">
                        Hello ${escapeHtml(user.firstName)} ${escapeHtml(user.lastName)}, your CodeSarthi password was just updated and all other active sessions have been revoked.
                    </p>
                    <p style="margin:0;font-size:13px;color:#52525b;">
                        If you did not make this change, reset your password immediately or contact <a href="mailto:codexa.help@gmail.com" style="color:#4f46e5;">codexa.help@gmail.com</a>.
                    </p>
                </div>
            </body>`,
        })
        .catch((err) => {
            console.warn("[Password] Alert email dispatch failed:", err?.message || err);
        });
}

// Change password when user is logged in and remembers the current password
passRoute.patch("/auth/reset-password", userAuth, async (req, res) => {
    try {
        const oldPassword = req.body?.oldPassword;
        const newPassword = req.body?.newPassword;
        const gmail = req.user?.gmail?.toLowerCase();

        if (typeof oldPassword !== "string" || typeof newPassword !== "string" || !oldPassword || !newPassword) {
            return res.status(400).json({
                success: false,
                message: "Enter all the entries properly",
            });
        }

        const rate = await checkRateLimit("reset-password", String(req.user._id), 8, 15 * 60);
        if (!rate.allowed) {
            return res.status(429).json({
                success: false,
                message: "Too many password change attempts. Please try again later.",
            });
        }

        if (oldPassword === newPassword) {
            return res.status(400).json({
                success: false,
                message: "New password cannot be the same as the old password",
            });
        }

        const targetUser = await User.findOne({ gmail }).select("+password");
        if (!targetUser) {
            return res.status(401).json({
                success: false,
                message: "Something went wrong please re-login",
            });
        }

        if (!targetUser.isVerified) {
            return res.status(403).json({
                success: false,
                message: "Please verify your email first",
            });
        }

        const isOldPasswordCorrect = await targetUser.validatePassword(oldPassword);
        if (!isOldPasswordCorrect) {
            return res.status(401).json({
                success: false,
                message: "Old password is incorrect",
            });
        }

        assertStrongPassword(newPassword, {
            firstName: targetUser.firstName,
            middleName: targetUser.middleName,
            lastName: targetUser.lastName,
            username: targetUser.username,
            gmail: targetUser.gmail,
        });

        targetUser.password = await bcrypt.hash(newPassword, BCRYPT_PASSWORD_ROUNDS);
        targetUser.dateOfPasswordChange = new Date();
        targetUser.tokenVersion = Number(targetUser.tokenVersion || 0) + 1;
        await targetUser.save();

        // Invalidate old cached sessions & rotate cookie for current session
        await invalidateAuthUser(targetUser._id);
        const freshToken = await targetUser.getJWT();
        res.cookie("token", freshToken, getAuthCookieOptions());
        await setCachedAuthUser(targetUser);

        sendPasswordChangedAlert(targetUser);

        return res.status(200).json({
            success: true,
            message: "Password changed successfully",
        });
    } catch (err) {
        return res.status(err.statusCode || 400).json({
            success: false,
            message: err.message || "Unable to change password",
            ...(err.passwordErrors ? { errors: err.passwordErrors } : {}),
        });
    }
});

// Request forgot-password OTP via email or username (uniform non-enumerating response)
passRoute.post("/auth/forgot-password", async (req, res) => {
    try {
        const rawInput =
            typeof req.body?.gmail === "string" && req.body.gmail.trim()
                ? req.body.gmail
                : typeof req.body?.username === "string"
                    ? req.body.username
                    : "";
        const identifier = rawInput.trim().toLowerCase();

        if (!identifier) {
            return res.status(400).json({
                success: false,
                message: "Please enter email or username",
            });
        }

        const ip = getClientIp(req);
        const ipRate = await checkRateLimit("forgot-pass-ip", ip, 10, 15 * 60);
        if (!ipRate.allowed) {
            return res.status(429).json({
                success: false,
                message: "Too many verification requests. Try again later.",
            });
        }

        // Always return an opaque token shape so callers cannot enumerate valid accounts
        const publicToken = crypto.randomBytes(32).toString("hex");
        const user = await User.findOne({
            $or: [{ gmail: identifier }, { username: identifier }],
        });

        if (!user) {
            return res.status(200).json({
                success: true,
                message: "If an account exists, a verification code has been sent.",
                token: publicToken,
            });
        }

        const acctRate = await checkRateLimit("forgot-pass-acct", String(user._id), 3, 300);
        if (!acctRate.allowed) {
            return res.status(429).json({
                success: false,
                message: "Too many verification requests. Try again later.",
            });
        }

        const passOtp = crypto.randomInt(100000, 1000000).toString();
        const passOtpHash = await bcrypt.hash(passOtp, 10);

        await redis.set(`forgotPassOtp:hash:${user._id}`, passOtpHash, { EX: 300 });
        await redis.set(`forgotPassOtp:session:${publicToken}`, user._id.toString(), { EX: 300 });
        await clearOtpFailures("forgot-pass", publicToken);

        if (resend) {
            resend.emails
                .send({
                    from: "CodeSarthi <astra@codexa.in>",
                    to: [user.gmail],
                    subject: "Your Verification Code",
                    html: `<body style="margin:0;padding:32px;background:#f0f2ff;font-family:Arial,Helvetica,sans-serif;">
                        <div style="max-width:520px;margin:0 auto;background:#ffffff;border:1px solid #dde0f5;border-radius:16px;padding:32px;">
                            <h1 style="margin:0 0 8px;font-size:22px;color:#1a1a2e;">Password reset requested</h1>
                            <p style="margin:0 0 20px;font-size:14px;color:#52525b;">Hello ${escapeHtml(user.firstName)} ${escapeHtml(user.lastName)}, enter the code below to reset your CodeSarthi password.</p>
                            <div style="background:#1a1a2e;border-radius:12px;padding:20px;text-align:center;font-size:28px;font-weight:700;letter-spacing:8px;color:#ffffff;">${passOtp}</div>
                            <p style="margin:16px 0 0;font-size:13px;color:#ef4444;font-weight:600;text-align:center;">This code expires in 5 minutes.</p>
                        </div>
                    </body>`,
                })
                .catch((err) => {
                    console.warn("[Password] Forgot-password email failed:", err?.message || err);
                });
        }

        return res.status(200).json({
            success: true,
            message: "If an account exists, a verification code has been sent.",
            token: publicToken,
        });
    } catch {
        return res.status(400).json({
            success: false,
            message: "Unable to process password reset request",
        });
    }
});

// Verify forgot-password OTP (attempt-limited + atomic GETDEL on success)
passRoute.post("/auth/forgot-password/:token", async (req, res) => {
    try {
        const { token } = req.params;
        const enteredOtpByUser = req.body?.enteredOtpByUser;

        if (typeof token !== "string" || !/^[0-9a-f]{64}$/i.test(token)) {
            return res.status(400).json({
                success: false,
                message: "Session Expired",
            });
        }
        if (typeof enteredOtpByUser !== "string" || !/^\d{6}$/.test(enteredOtpByUser.trim())) {
            return res.status(400).json({
                success: false,
                message: "Please enter a valid 6-digit OTP.",
            });
        }

        const sessionKey = `forgotPassOtp:session:${token}`;
        const userID = await redis.get(sessionKey);
        if (!userID) {
            return res.status(400).json({
                success: false,
                message: "Invalid or expired OTP",
            });
        }

        const otpKey = `forgotPassOtp:hash:${userID}`;
        const storedHash = await redis.get(otpKey);
        if (!storedHash) {
            return res.status(400).json({
                success: false,
                message: "OTP expired",
            });
        }

        const isPassOtpValid = await bcrypt.compare(enteredOtpByUser.trim(), storedHash);
        if (!isPassOtpValid) {
            const failure = await recordOtpFailure("forgot-pass", token, 300);
            if (failure.locked) {
                await Promise.all([
                    redis.del(sessionKey),
                    redis.del(otpKey),
                    clearOtpFailures("forgot-pass", token),
                ]);
                return res.status(429).json({
                    success: false,
                    message: "Too many incorrect attempts. Please request a new code.",
                });
            }
            return res.status(400).json({
                success: false,
                message: "OTP is not valid",
            });
        }

        // Atomically consume session & OTP so concurrent replays fail
        const consumedUserID = await atomicGetDel(sessionKey);
        await Promise.all([redis.del(otpKey), clearOtpFailures("forgot-pass", token)]);
        if (!consumedUserID) {
            return res.status(400).json({
                success: false,
                message: "Session Expired",
            });
        }

        const resetToken = crypto.randomBytes(32).toString("hex");
        await redis.set(`forgotPassOtp:passChangeSession:${resetToken}`, consumedUserID, {
            EX: 300,
        });

        return res.status(200).json({
            success: true,
            message: "OTP verified successfully",
            resetToken,
        });
    } catch {
        return res.status(400).json({
            success: false,
            message: "Unable to verify OTP",
        });
    }
});

// Set new password with verified single-use reset token (enforces personalized strong policy + revokes all sessions)
passRoute.patch("/auth/forgot-password/:token1", async (req, res) => {
    try {
        const { token1 } = req.params;
        const newPassword = req.body?.newPassword;

        if (typeof token1 !== "string" || !/^[0-9a-f]{64}$/i.test(token1)) {
            return res.status(400).json({
                success: false,
                message: "Session Expired",
            });
        }
        if (typeof newPassword !== "string" || !newPassword) {
            return res.status(400).json({
                success: false,
                message: "New Password required",
            });
        }

        const passChangeSessionKey = `forgotPassOtp:passChangeSession:${token1}`;
        const userID = await redis.get(passChangeSessionKey);
        if (!userID) {
            return res.status(400).json({
                success: false,
                message: "Session Expired",
            });
        }

        const user = await User.findById(userID).select("+password");
        if (!user) {
            await redis.del(passChangeSessionKey);
            return res.status(400).json({
                success: false,
                message: "Invalid Credentials",
            });
        }

        // Validate personalized strong policy BEFORE consuming resetToken so user can fix a weak password
        assertStrongPassword(newPassword, {
            firstName: user.firstName,
            middleName: user.middleName,
            lastName: user.lastName,
            username: user.username,
            gmail: user.gmail,
        });

        const isNewPassSame = await user.validatePassword(newPassword);
        if (isNewPassSame) {
            return res.status(400).json({
                success: false,
                message: "Entered password is same as the old password",
            });
        }

        // Atomically consume reset token before saving new password
        const consumedId = await atomicGetDel(passChangeSessionKey);
        if (!consumedId || consumedId !== userID) {
            return res.status(400).json({
                success: false,
                message: "Session Expired",
            });
        }

        user.password = await bcrypt.hash(newPassword, BCRYPT_PASSWORD_ROUNDS);
        user.dateOfPasswordChange = new Date();
        user.tokenVersion = Number(user.tokenVersion || 0) + 1;
        await user.save();

        await invalidateAuthUser(user._id);
        clearAuthCookie(res, "token", false);
        sendPasswordChangedAlert(user);

        return res.status(200).json({
            success: true,
            message: "Password changed successfully",
        });
    } catch (err) {
        return res.status(err.statusCode || 400).json({
            success: false,
            message: err.message || "Unable to reset password",
            ...(err.passwordErrors ? { errors: err.passwordErrors } : {}),
        });
    }
});

module.exports = passRoute;
