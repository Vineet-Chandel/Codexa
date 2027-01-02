import React, { useEffect, useState } from "react";
import axios from "axios";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { motion, AnimatePresence, MotionConfig } from "framer-motion";
import { ChevronLeft, Eye, EyeOff, Lock, User } from "lucide-react";
import Toast from "@/components/ui/Toast";
import { CodexaWordmark } from "@/components/CodexaBrand";
import { evaluatePasswordStrength } from "../../utils/passwordPolicy";
import CrediRight from "./CrediRight";
import BASE_URL from "./baseURL";
import ConnectGithubPanel from "./ConnectGithubPanel";

const CompleteProfile = () => {
    const [searchParams] = useSearchParams();
    const navigate = useNavigate();

    const [username, setUsername] = useState("");
    const [password, setPassword] = useState("");
    const [showPassword, setShowPassword] = useState(false);
    const [isLoading, setIsLoading] = useState(false);
    const [sessionLoading, setSessionLoading] = useState(true);
    const [sessionExpired, setSessionExpired] = useState(false);
    const [oauthContext, setOauthContext] = useState({
        provider: searchParams.get("provider") || "google",
        firstName: "",
        lastName: "",
        gmail: "",
    });
    const [showConnectGithub, setShowConnectGithub] = useState(false);
    const [toasts, setToasts] = useState([]);

    const passwordEval = evaluatePasswordStrength(password, {
        firstName: oauthContext.firstName,
        lastName: oauthContext.lastName,
        username,
        gmail: oauthContext.gmail,
    });

    useEffect(() => {
        let active = true;
        axios
            .get(`${BASE_URL}/auth/signup-session`, { withCredentials: true })
            .then((res) => {
                if (!active) return;
                const d = res.data?.data;
                if (d) {
                    setOauthContext({
                        provider: d.provider || searchParams.get("provider") || "google",
                        firstName: d.firstName || "",
                        lastName: d.lastName || "",
                        gmail: d.gmail || "",
                    });
                    if (d.suggestedUsername) {
                        setUsername((prev) => prev || d.suggestedUsername);
                    }
                }
            })
            .catch(() => {
                if (!active) return;
                setSessionExpired(true);
            })
            .finally(() => {
                if (active) setSessionLoading(false);
            });

        return () => {
            active = false;
        };
    }, [searchParams]);

    const addToast = ({ type = "success", title, message }) => {
        const id = Date.now();
        setToasts((prev) => [...prev, { id, type, title, message }]);
    };

    const removeToast = (id) => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
    };

    const handleSubmit = async (e) => {
        e.preventDefault();

        const normalizedUsername = username.trim().toLowerCase();
        if (!/^[a-z0-9._]{3,20}$/.test(normalizedUsername)) {
            addToast({
                type: "error",
                title: "Invalid Username",
                message: "Use 3–20 lowercase letters, numbers, underscores, or dots.",
            });
            return;
        }

        if (!passwordEval.valid) {
            addToast({
                type: "error",
                title: "Stronger Password Required",
                message: passwordEval.errors[0] || "Please enter a stronger password.",
            });
            return;
        }

        try {
            setIsLoading(true);
            const checkResponse = await axios.post(
                `${BASE_URL}/auth/check-username`,
                { username: normalizedUsername },
                { withCredentials: true }
            );
            if (checkResponse.data.message !== "Username is available") {
                addToast({
                    type: "error",
                    title: "Username Taken",
                    message: "This username is already taken.",
                });
                return;
            }

            const response = await axios.post(
                `${BASE_URL}/auth/complete-profile`,
                {
                    username: normalizedUsername,
                    password,
                },
                { withCredentials: true }
            );

            if (response.data.success) {
                const isGithubConnected = Boolean(
                    response.data?.data?.github?.connected &&
                    response.data?.data?.github?.status === "connected"
                );
                if (oauthContext.provider === "github" || isGithubConnected) {
                    navigate("/app/dashboard", { replace: true });
                    return;
                }
                setShowConnectGithub(true);
            }
        } catch (error) {
            addToast({
                type: "error",
                title: "Error",
                message: error.response?.data?.message || "Something went wrong",
            });
        } finally {
            setIsLoading(false);
        }
    };

    const providerLabel = oauthContext.provider === "github" ? "GitHub" : "Google";

    return (
        <MotionConfig reducedMotion="user">
            <div className="min-h-screen w-full grid grid-cols-1 lg:grid-cols-2 bg-[#060608] text-white">
                <div className="fixed top-4 left-4 right-4 md:top-auto md:left-auto md:bottom-5 md:right-5 flex flex-col gap-3 w-auto md:w-[440px] max-w-full z-[9999] pointer-events-none">
                    <AnimatePresence mode="popLayout">
                        {toasts.map((toast) => (
                            <Toast key={toast.id} {...toast} onClose={() => removeToast(toast.id)} />
                        ))}
                    </AnimatePresence>
                </div>

                {/* LEFT — Architectural Sweeping-Lines Brand Panel */}
                <div className="hidden lg:block lg:border-r lg:border-white/[0.08]">
                    <CrediRight />
                </div>

                {/* RIGHT — Minimal Focused Complete Profile Column */}
                <div className="relative min-h-screen flex flex-col px-6 py-6 sm:px-10 sm:py-8 lg:px-14 bg-[#060608] overflow-x-clip">
                    <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_60%_50%_at_75%_15%,rgba(255,255,255,0.03),transparent_70%)]"
                    />

                    <header className="relative z-10 flex items-center justify-between">
                        <Link
                            to="/"
                            className="inline-flex items-center gap-1.5 text-[15px] font-medium text-zinc-300 hover:text-white transition-colors motion-reduce:transition-none rounded-md px-1 py-1 -ml-1 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white/70"
                        >
                            <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                            <span>Home</span>
                        </Link>
                        <Link
                            to="/"
                            aria-label="CodeSarthi Home"
                            className="lg:hidden text-white hover:opacity-90 transition-opacity"
                        >
                            <CodexaWordmark markClassName="h-[20px]" textClassName="text-[22px]" />
                        </Link>
                    </header>

                    <main className="relative z-10 flex-1 flex items-center justify-center py-10">
                        <AnimatePresence mode="wait">
                            {sessionLoading ? (
                                <motion.div
                                    key="loading-session"
                                    initial={{ opacity: 0 }}
                                    animate={{ opacity: 1 }}
                                    exit={{ opacity: 0 }}
                                    className="text-zinc-400 text-sm"
                                >
                                    Loading signup session…
                                </motion.div>
                            ) : sessionExpired ? (
                                <motion.div
                                    key="expired-session"
                                    initial={{ opacity: 0, y: 10 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    className="w-full max-w-[460px] mx-auto"
                                >
                                    <h1 className="font-display text-[32px] font-bold tracking-[-0.03em] text-white">
                                        Session Expired
                                    </h1>
                                    <p className="mt-2 text-[15px] text-zinc-400">
                                        Your {providerLabel} signup session has expired. Please start again from Sign In.
                                    </p>
                                    <Link
                                        to="/login"
                                        className="mt-6 inline-flex h-12 w-full items-center justify-center rounded-lg bg-[#e8e8ea] hover:bg-white text-[#0b0b0d] text-[15px] font-semibold transition-colors"
                                    >
                                        Back to Sign In
                                    </Link>
                                </motion.div>
                            ) : showConnectGithub ? (
                                <motion.div
                                    key="connect-github-step"
                                    initial={{ opacity: 0, y: 12 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    exit={{ opacity: 0, y: -12 }}
                                    transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                                    className="w-full max-w-[460px] mx-auto"
                                >
                                    <ConnectGithubPanel
                                        source="signup"
                                        returnTo="/app/dashboard"
                                        onSkip={() => {
                                            navigate("/app/dashboard", { replace: true });
                                        }}
                                    />
                                </motion.div>
                            ) : (
                                <motion.div
                                    key="complete-profile-form-step"
                                    initial={{ opacity: 0, y: 10 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    exit={{ opacity: 0, y: -10 }}
                                    transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                                    className="w-full max-w-[460px] mx-auto"
                                >
                                    <div className="mb-7">
                                        <p className="text-xs font-medium uppercase tracking-[0.08em] text-zinc-500 mb-3">
                                            Signed in with {providerLabel}
                                        </p>
                                        <h1 className="font-display text-[32px] sm:text-[40px] font-bold tracking-[-0.03em] leading-[1.1] text-white">
                                            Complete Profile
                                        </h1>
                                        <p className="mt-2 text-[15px] sm:text-[16px] text-zinc-400">
                                            Pick a unique username and a strong password to finish setting up your account.
                                        </p>
                                    </div>

                                    <form className="space-y-4" onSubmit={handleSubmit}>
                                        <div className="space-y-2">
                                            <label htmlFor="username" className="text-sm font-medium text-zinc-200 block">
                                                Username <span aria-hidden="true" className="text-zinc-500">*</span>
                                            </label>
                                            <div className="flex items-center h-12 rounded-lg px-3.5 border border-white/[0.12] bg-[#0e0f12] focus-within:border-white/40 transition-colors motion-reduce:transition-none">
                                                <User className="w-[18px] h-[18px] text-zinc-500 mr-3 shrink-0" aria-hidden="true" />
                                                <input
                                                    id="username"
                                                    name="username"
                                                    type="text"
                                                    autoComplete="username"
                                                    autoCapitalize="none"
                                                    autoCorrect="off"
                                                    spellCheck={false}
                                                    enterKeyHint="next"
                                                    placeholder="codexa_user"
                                                    className="w-full outline-none text-white bg-transparent placeholder:text-zinc-500 text-[15px]"
                                                    required
                                                    value={username}
                                                    onChange={(e) => setUsername(e.target.value)}
                                                />
                                            </div>
                                            <p className="text-[12.5px] text-zinc-500">
                                                3–20 characters. Lowercase letters, numbers, underscores, or dots.
                                            </p>
                                        </div>

                                        <div className="space-y-2.5">
                                            <div className="space-y-2">
                                                <label htmlFor="password" className="text-sm font-medium text-zinc-200 block">
                                                    Password <span aria-hidden="true" className="text-zinc-500">*</span>
                                                </label>
                                                <div className="flex items-center h-12 rounded-lg px-3.5 border border-white/[0.12] bg-[#0e0f12] focus-within:border-white/40 transition-colors motion-reduce:transition-none">
                                                    <Lock className="w-[18px] h-[18px] text-zinc-500 mr-3 shrink-0" aria-hidden="true" />
                                                    <input
                                                        id="password"
                                                        name="new-password"
                                                        type={showPassword ? "text" : "password"}
                                                        autoComplete="new-password"
                                                        enterKeyHint="done"
                                                        placeholder="••••••••"
                                                        className="w-full outline-none text-white bg-transparent placeholder:text-zinc-500 text-[15px]"
                                                        value={password}
                                                        onChange={(e) => setPassword(e.target.value)}
                                                        required
                                                    />
                                                    <button
                                                        type="button"
                                                        onClick={() => setShowPassword(!showPassword)}
                                                        aria-label={showPassword ? "Hide password" : "Show password"}
                                                        aria-pressed={showPassword}
                                                        className="ml-2 p-1 rounded text-zinc-400 hover:text-white transition-colors motion-reduce:transition-none cursor-pointer"
                                                    >
                                                        {showPassword ? (
                                                            <EyeOff className="w-[18px] h-[18px]" aria-hidden="true" />
                                                        ) : (
                                                            <Eye className="w-[18px] h-[18px]" aria-hidden="true" />
                                                        )}
                                                    </button>
                                                </div>
                                            </div>

                                            <div className="space-y-2">
                                                <div className="flex items-center justify-between text-[13px]" aria-live="polite">
                                                    <span className="text-zinc-400">Password strength</span>
                                                    <span className={`font-medium ${passwordEval.score <= 2 ? "text-zinc-300" : "text-white"}`}>
                                                        {passwordEval.label}
                                                    </span>
                                                </div>
                                                <div className="h-1.5 bg-white/[0.10] rounded-full overflow-hidden">
                                                    <div
                                                        className={`h-full transition-all duration-300 motion-reduce:transition-none ${
                                                            passwordEval.score === 0
                                                                ? "bg-zinc-700"
                                                                : passwordEval.score <= 2
                                                                    ? "bg-red-400"
                                                                    : passwordEval.score === 3
                                                                        ? "bg-zinc-300"
                                                                        : "bg-white"
                                                        }`}
                                                        style={{ width: `${passwordEval.score * 20}%` }}
                                                    />
                                                </div>
                                                <div className="flex flex-wrap gap-x-3.5 gap-y-1 text-[12.5px] text-zinc-500 pt-0.5">
                                                    <span className={passwordEval.checks.minLength ? "text-zinc-200" : ""}>
                                                        {passwordEval.checks.minLength ? "✓" : "○"} 10+ chars
                                                    </span>
                                                    <span className={passwordEval.checks.uppercase && passwordEval.checks.lowercase ? "text-zinc-200" : ""}>
                                                        {passwordEval.checks.uppercase && passwordEval.checks.lowercase ? "✓" : "○"} Upper &amp; lower
                                                    </span>
                                                    <span className={passwordEval.checks.number ? "text-zinc-200" : ""}>
                                                        {passwordEval.checks.number ? "✓" : "○"} Number
                                                    </span>
                                                    <span className={passwordEval.checks.symbol ? "text-zinc-200" : ""}>
                                                        {passwordEval.checks.symbol ? "✓" : "○"} Symbol
                                                    </span>
                                                    <span className={passwordEval.checks.noPersonalInfo ? "text-zinc-200" : "text-red-400"}>
                                                        {passwordEval.checks.noPersonalInfo ? "✓" : "✗"} No name/email
                                                    </span>
                                                    {passwordEval.matchedPersonalLabels.length > 0 && (
                                                        <span className="text-red-400">
                                                            ✗ Cannot contain your {passwordEval.matchedPersonalLabels.join(", ")}
                                                        </span>
                                                    )}
                                                </div>
                                            </div>
                                        </div>

                                        <button
                                            type="submit"
                                            disabled={isLoading}
                                            className={`w-full h-12 mt-2 rounded-lg bg-[#e8e8ea] text-[#0b0b0d] text-[15px] sm:text-base font-semibold transition-colors motion-reduce:transition-none active:scale-[0.99] cursor-pointer ${
                                                isLoading ? "opacity-70 cursor-not-allowed" : "hover:bg-white"
                                            }`}
                                        >
                                            {isLoading ? "Creating account…" : "Create Account & Continue"}
                                        </button>
                                    </form>
                                </motion.div>
                            )}
                        </AnimatePresence>
                    </main>
                </div>
            </div>
        </MotionConfig>
    );
};

export default CompleteProfile;
