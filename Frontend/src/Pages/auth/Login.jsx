import { useEffect, useState } from "react";
import axios from "axios";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { useDispatch } from "react-redux";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import { AtSign, ChevronLeft, Eye, EyeOff, Lock } from "lucide-react";
import SEO from "@/seo/SEO";
import seoConfig from "@/seo/seoConfig";
import Toast from "@/components/ui/Toast";
import { CodexaWordmark } from "@/components/CodexaBrand";
import { addUser } from "../../utils/userSlice";
import BASE_URL from "./baseURL";
import Welcome from "./Welcome";
import CrediRight from "./CrediRight";
import ForgotPassword from "./ForgotPassword";
import ConnectGithubPanel, { GITHUB_ERROR_MESSAGES, GithubIcon } from "./ConnectGithubPanel";

const OAUTH_LOGIN_ERRORS = {
    github_not_configured: "GitHub sign-in is not configured on the server yet.",
    github_cancelled: "GitHub sign-in was cancelled.",
    github_email_unverified: "Your GitHub account needs a verified email address to sign in.",
    github_already_linked: "That GitHub account is already linked to a different CodeSarthi account.",
    github_failed: "GitHub sign-in failed. Please try again.",
    google_not_configured: "Google sign-in is not configured on the server yet.",
    google_cancelled: "Google sign-in was cancelled.",
    google_email_unverified: "Your Google email address must be verified to sign in.",
    google_account_mismatch: "This email is already linked to a different Google account.",
    google_failed: "Google sign-in failed. Please try again.",
    account_exists_unverified: "An unverified account with this email already exists. Sign in with email and verify it first.",
    oauth_state_invalid: "Your sign-in session expired or could not be verified. Please try again.",
};

const ALLOWED_NEXT_PREFIXES = [
    "/app/dashboard",
    "/app/editProfile",
    "/app/editprofile",
    "/app/account",
    "/app/projects",
    "/app",
];

const GoogleMark = () => (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" className="w-[18px] h-[18px] shrink-0" aria-hidden="true">
        <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#1f1f1f" />
        <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#1f1f1f" />
        <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#1f1f1f" />
        <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#1f1f1f" />
    </svg>
);

const Login = () => {
    const [gmail, setGmailId] = useState("");
    const [password, setPassword] = useState("");
    const [showPassword, setShowPassword] = useState(false);

    // redux & routing
    const dispatch = useDispatch();
    const navigate = useNavigate();
    const location = useLocation();
    const [searchParams, setSearchParams] = useSearchParams();
    const returnTo = location.state?.returnTo || searchParams.get("next");

    const [isLoginStart, setIsLoginStart] = useState(false);
    const [showWelcome, setShowWelcome] = useState(false);
    const [showConnectGithub, setShowConnectGithub] = useState(false);
    const [isForgotModalOpen, setIsForgotModalOpen] = useState(false);

    // Handle Google/GitHub OAuth errors and login pause returning to /login?step=connect-github
    const stepParam = searchParams.get("step");
    const oauthErrorParam = searchParams.get("error");
    const githubParam = searchParams.get("github");
    const githubReasonParam = searchParams.get("reason");
    const [oauthNotice, setOauthNotice] = useState(null);
    const oauthErrorMessage = oauthErrorParam
        ? OAUTH_LOGIN_ERRORS[oauthErrorParam] || "Unable to complete sign-in. Please try again."
        : null;

    const safeNextPath = (() => {
        if (typeof returnTo !== "string") return "/app/dashboard";
        const trimmed = returnTo.trim();
        if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.includes("\\")) {
            return "/app/dashboard";
        }
        try {
            const parsed = new URL(trimmed, "https://codexa.local");
            if (parsed.origin !== "https://codexa.local") return "/app/dashboard";
            const allowed = ALLOWED_NEXT_PREFIXES.some(
                (prefix) => parsed.pathname === prefix || parsed.pathname.startsWith(`${prefix}/`)
            );
            return allowed ? `${parsed.pathname}${parsed.search}${parsed.hash}` : "/app/dashboard";
        } catch {
            return "/app/dashboard";
        }
    })();

    useEffect(() => {
        if (stepParam !== "connect-github") return;

        if (githubParam === "error") {
            setOauthNotice({
                type: "error",
                text: GITHUB_ERROR_MESSAGES[githubReasonParam] || "Unable to connect GitHub. Please try again.",
            });
        } else if (githubParam === "cancelled") {
            setOauthNotice({
                type: "muted",
                text: "GitHub connection was cancelled. You can try again anytime or skip for now.",
            });
        } else if (githubParam === "requested") {
            setOauthNotice({
                type: "muted",
                text: "Installation approval has been requested from your GitHub organization admin.",
            });
        }

        let active = true;
        axios
            .get(`${BASE_URL}/profile/me`, {
                withCredentials: true,
                headers: { "Cache-Control": "no-cache" },
            })
            .then((res) => {
                if (!active) return;
                dispatch(addUser(res.data));
                const gh = res.data?.DATA?.github;
                if (gh?.connected && gh?.status === "connected") {
                    navigate(safeNextPath, { replace: true });
                    return;
                }
                setShowConnectGithub(true);
            })
            .catch((err) => {
                if (!active) return;
                if (err.response?.status === 401) {
                    setShowConnectGithub(false);
                    setSearchParams({}, { replace: true });
                } else {
                    setShowConnectGithub(true);
                }
            });

        return () => {
            active = false;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [stepParam, githubParam, githubReasonParam]);

    const togglePassword = () => {
        setShowPassword((prev) => !prev);
    };

    const handleGoogleAuth = () => {
        window.location.href = `${BASE_URL}/login/google?returnTo=${encodeURIComponent(safeNextPath)}`;
    };

    const handleGithubAuth = () => {
        window.location.href = `${BASE_URL}/login/github?returnTo=${encodeURIComponent(safeNextPath)}`;
    };

    const handleLogin = async (e) => {
        e.preventDefault();

        try {
            setIsLoginStart(true);

            const res = await axios.post(
                `${BASE_URL}/auth/signin`,
                { gmail, password },
                { withCredentials: true }
            );

            const user = res.data;
            localStorage.setItem("user", JSON.stringify(res.data));
            dispatch(addUser(user));

            if (user?.data?.passwordNeedsUpgrade) {
                addToast({
                    type: "error",
                    title: "Update Your Password",
                    message:
                        user?.data?.passwordWarnings?.[0] ||
                        "Your current password does not meet our new security rules. Please update it in Settings.",
                });
            }

            setIsLoginStart(false);
            const isGithubConnected = Boolean(
                user?.data?.github?.connected && user?.data?.github?.status === "connected"
            );

            if (!isGithubConnected) {
                setShowConnectGithub(true);
                return;
            }

            setShowWelcome(true);
            setTimeout(() => {
                setIsLoginStart(false);
                setShowWelcome(false);
                navigate(returnTo || "/app");
            }, 4500);
        } catch (error) {
            setIsLoginStart(false);
            addToast({
                type: "error",
                title: "Error",
                message:
                    error?.response?.data?.message ||
                    error?.message ||
                    "Something went wrong",
            });
        }
    };

    const [toasts, setToasts] = useState([]);

    const addToast = ({ type = "success", title, message }) => {
        const id = Date.now();
        setToasts((prev) => [...prev, { id, type, title, message }]);
    };

    const removeToast = (id) => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
    };

    if (showWelcome) {
        return <Welcome />;
    }

    return (
        <MotionConfig reducedMotion="user">
            <div className="min-h-screen w-full grid grid-cols-1 lg:grid-cols-2 bg-[#020203] text-white">
                <style>{`
                    .codexa-auth-input:is(:autofill, :-webkit-autofill) {
                        box-shadow:
                            inset 0 0 0 1px rgba(255, 255, 255, 0.22),
                            inset 0 0 0 100vmax #0e0f12;
                        -webkit-text-fill-color: #f4f4f5;
                        caret-color: #f4f4f5;
                    }
                    .codexa-auth-input:is(:autofill, :-webkit-autofill):focus-visible {
                        box-shadow:
                            inset 0 0 0 2px rgba(255, 255, 255, 0.55),
                            inset 0 0 0 100vmax #0e0f12;
                    }
                `}</style>
                <SEO {...seoConfig.login} />

                <div className="fixed top-4 left-4 right-4 md:top-auto md:left-auto md:bottom-5 md:right-5 flex flex-col gap-3 w-auto md:w-[440px] max-w-full z-[9999] pointer-events-none">
                    <AnimatePresence mode="popLayout">
                        {toasts.map((toast) => (
                            <Toast key={toast.id} {...toast} onClose={() => removeToast(toast.id)} />
                        ))}
                    </AnimatePresence>
                </div>

                {isForgotModalOpen && (
                    <ForgotPassword onClose={() => setIsForgotModalOpen(false)} addToast={addToast} />
                )}

                {/* LEFT — Architectural Sweeping-Lines Brand Panel */}
                <div className="hidden lg:block lg:border-r lg:border-white/[0.08]">
                    <CrediRight />
                </div>

                {/* RIGHT — Minimal Focused Auth Column */}
                <div className="relative min-h-screen flex flex-col px-6 py-6 sm:px-10 sm:py-8 lg:px-14 bg-[#020203] overflow-x-clip">
                    <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_60%_50%_at_75%_15%,rgba(255,255,255,0.012),transparent_70%)]"
                    />

                    {/* Top bar */}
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

                    {/* Centered Form / Inline Connect GitHub Step */}
                    <main className="relative z-10 flex-1 flex items-center justify-center py-10">
                        <AnimatePresence mode="wait">
                            {showConnectGithub ? (
                                <motion.div
                                    key="connect-github-step"
                                    initial={{ opacity: 0, y: 12 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    exit={{ opacity: 0, y: -12 }}
                                    transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                                    className="w-full max-w-[460px] mx-auto"
                                >
                                    <ConnectGithubPanel
                                        source="login"
                                        returnTo={safeNextPath}
                                        externalNotice={oauthNotice}
                                        onSkip={() => navigate(safeNextPath, { replace: true })}
                                    />
                                </motion.div>
                            ) : (
                                <motion.div
                                    key="login-form-step"
                                    initial={{ opacity: 0, y: 10 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    exit={{ opacity: 0, y: -10 }}
                                    transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                                    className="w-full max-w-[460px] mx-auto"
                                >
                                    <div className="mb-7">
                                        <h1 className="font-display text-[32px] sm:text-[40px] font-bold tracking-[-0.03em] leading-[1.1] text-white">
                                            Sign In to CodeSarthi
                                        </h1>
                                        <p className="mt-2 text-[15px] sm:text-[16px] text-zinc-400">
                                            Sign in to continue to your workspace.
                                        </p>
                                    </div>

                                    {oauthErrorMessage && (
                                        <div
                                            role="alert"
                                            className="mb-5 rounded-lg border border-red-400/25 bg-red-500/[0.08] px-4 py-3 text-sm text-red-200"
                                        >
                                            {oauthErrorMessage}
                                        </div>
                                    )}

                                    {/* OAuth Login Providers */}
                                    <div className="space-y-3">
                                        <button
                                            type="button"
                                            onClick={handleGoogleAuth}
                                            className="w-full h-12 flex items-center justify-center gap-3 rounded-lg bg-[#e8e8ea] hover:bg-white text-[#0b0b0d] text-[15px] font-semibold transition-colors motion-reduce:transition-none active:scale-[0.99] cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/80"
                                        >
                                            <GoogleMark />
                                            <span>Continue with Google</span>
                                        </button>

                                        <button
                                            type="button"
                                            onClick={handleGithubAuth}
                                            className="w-full h-12 flex items-center justify-center gap-3 rounded-lg border border-white/[0.14] bg-[#121318] hover:bg-[#1a1c23] hover:border-white/[0.24] text-white text-[15px] font-semibold transition-colors motion-reduce:transition-none active:scale-[0.99] cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/80"
                                        >
                                            <GithubIcon className="w-[18px] h-[18px] shrink-0" />
                                            <span>Continue with GitHub</span>
                                        </button>
                                    </div>

                                    <div className="flex items-center gap-3 my-6">
                                        <div className="flex-1 h-px bg-white/[0.08]" />
                                        <span className="text-xs font-medium uppercase tracking-[0.08em] text-zinc-500">
                                            OR
                                        </span>
                                        <div className="flex-1 h-px bg-white/[0.08]" />
                                    </div>

                                    <form className="space-y-4" onSubmit={handleLogin}>
                                        {/* Email Field */}
                                        <div className="space-y-2">
                                            <label htmlFor="email" className="text-sm font-medium text-zinc-200 block">
                                                Email address
                                            </label>
                                            <div className="flex items-center h-12 rounded-lg px-3.5 border border-white/[0.12] bg-[#0e0f12] focus-within:border-white/40 transition-colors motion-reduce:transition-none">
                                                <AtSign className="w-[18px] h-[18px] text-zinc-500 mr-3 shrink-0" aria-hidden="true" />
                                                <input
                                                    id="email"
                                                    name="email"
                                                    type="email"
                                                    autoComplete="username"
                                                    spellCheck={false}
                                                    enterKeyHint="next"
                                                    placeholder="your.email@example.com"
                                                    className="codexa-auth-input w-full outline-none text-white bg-transparent placeholder:text-zinc-500 text-[15px] rounded"
                                                    required
                                                    value={gmail}
                                                    onChange={(e) => setGmailId(e.target.value)}
                                                />
                                            </div>
                                        </div>

                                        {/* Password Field */}
                                        <div className="space-y-2">
                                            <div className="flex items-center justify-between gap-2">
                                                <label htmlFor="password" className="text-sm font-medium text-zinc-200">
                                                    Password
                                                </label>
                                                <button
                                                    type="button"
                                                    onClick={() => setIsForgotModalOpen(true)}
                                                    className="text-sm text-zinc-400 hover:text-white hover:underline underline-offset-4 transition-colors motion-reduce:transition-none cursor-pointer"
                                                >
                                                    Forgot password?
                                                </button>
                                            </div>
                                            <div className="flex items-center h-12 rounded-lg px-3.5 border border-white/[0.12] bg-[#0e0f12] focus-within:border-white/40 transition-colors motion-reduce:transition-none">
                                                <Lock className="w-[18px] h-[18px] text-zinc-500 mr-3 shrink-0" aria-hidden="true" />
                                                <input
                                                    id="password"
                                                    name="password"
                                                    type={showPassword ? "text" : "password"}
                                                    autoComplete="current-password"
                                                    enterKeyHint="done"
                                                    placeholder="••••••••"
                                                    className="codexa-auth-input w-full outline-none text-white bg-transparent placeholder:text-zinc-500 text-[15px] rounded"
                                                    required
                                                    value={password}
                                                    onChange={(e) => setPassword(e.target.value)}
                                                />
                                                <button
                                                    type="button"
                                                    onClick={togglePassword}
                                                    aria-label={showPassword ? "Hide password" : "Show password"}
                                                    aria-pressed={showPassword}
                                                    className="ml-2 p-1 rounded text-zinc-400 hover:text-white transition-colors motion-reduce:transition-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-white/70 cursor-pointer"
                                                >
                                                    {showPassword ? (
                                                        <EyeOff className="w-[18px] h-[18px]" aria-hidden="true" />
                                                    ) : (
                                                        <Eye className="w-[18px] h-[18px]" aria-hidden="true" />
                                                    )}
                                                </button>
                                            </div>
                                        </div>

                                        {/* Submit Button */}
                                        <button
                                            type="submit"
                                            disabled={isLoginStart}
                                            className={`w-full h-12 mt-2 rounded-lg bg-[#e8e8ea] text-[#0b0b0d] text-[15px] sm:text-base font-semibold transition-colors motion-reduce:transition-none active:scale-[0.99] cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/80 ${
                                                isLoginStart ? "opacity-70 cursor-not-allowed" : "hover:bg-white"
                                            }`}
                                        >
                                            {isLoginStart ? (
                                                <span className="inline-flex items-center justify-center gap-1.5" aria-label="Signing in">
                                                    <span className="w-2 h-2 rounded-full bg-black/75 motion-safe:animate-bounce [animation-delay:0ms]" />
                                                    <span className="w-2 h-2 rounded-full bg-black/75 motion-safe:animate-bounce [animation-delay:150ms]" />
                                                    <span className="w-2 h-2 rounded-full bg-black/75 motion-safe:animate-bounce [animation-delay:300ms]" />
                                                </span>
                                            ) : (
                                                "Enter Workspace"
                                            )}
                                        </button>
                                    </form>

                                    <p className="mt-6 text-sm text-zinc-400">
                                        New to CodeSarthi?{" "}
                                        <Link
                                            to="/signup"
                                            className="text-zinc-200 font-medium underline underline-offset-4 hover:text-white transition-colors"
                                        >
                                            Create an account
                                        </Link>
                                    </p>

                                    <p className="mt-5 text-[13px] text-zinc-500 leading-relaxed">
                                        By clicking continue, you agree to our{" "}
                                        <Link
                                            to="/terms-and-conditions"
                                            className="text-zinc-400 underline underline-offset-2 hover:text-white transition-colors"
                                        >
                                            Terms of Service
                                        </Link>{" "}
                                        and{" "}
                                        <Link
                                            to="/privacy-&-policy-hub"
                                            className="text-zinc-400 underline underline-offset-2 hover:text-white transition-colors"
                                        >
                                            Privacy Policy
                                        </Link>
                                        .
                                    </p>
                                </motion.div>
                            )}
                        </AnimatePresence>
                    </main>
                </div>
            </div>
        </MotionConfig>
    );
};

export default Login;
