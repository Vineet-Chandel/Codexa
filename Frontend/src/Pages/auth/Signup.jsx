import { useState } from "react";
import axios from "axios";
import { Link, useNavigate } from "react-router-dom";
import { useDispatch } from "react-redux";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import { AtSign, ChevronLeft, Eye, EyeOff, Lock, RefreshCw, User } from "lucide-react";
import SEO from "@/seo/SEO";
import seoConfig from "@/seo/seoConfig";
import Toast from "@/components/ui/Toast";
import { CodexaWordmark } from "@/components/CodexaBrand";
import { addUser } from "../../utils/userSlice";
import { evaluatePasswordStrength } from "../../utils/passwordPolicy";
import BASE_URL from "./baseURL";
import Welcome from "./Welcome";
import CrediRight from "./CrediRight";
import ConnectGithubPanel, { GithubIcon } from "./ConnectGithubPanel";

const GoogleMark = () => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" className="w-[18px] h-[18px] shrink-0" aria-hidden="true">
    <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#1f1f1f" />
    <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#1f1f1f" />
    <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#1f1f1f" />
    <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#1f1f1f" />
  </svg>
);

const Signup = () => {
  const navigate = useNavigate();
  const dispatch = useDispatch();

  const [showWelcome, setShowWelcome] = useState(false);
  const [showConnectGithub, setShowConnectGithub] = useState(false);

  const [formData, setFormData] = useState({
    firstName: "",
    middleName: "",
    lastName: "",
    username: "",
    gmail: "",
    password: "",
    termsAccepted: false,
  });

  const [errors, setErrors] = useState({});
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [toasts, setToasts] = useState([]);

  const passwordEval = evaluatePasswordStrength(formData.password, {
    firstName: formData.firstName,
    middleName: formData.middleName,
    lastName: formData.lastName,
    username: formData.username,
    gmail: formData.gmail,
  });

  const addToast = ({ type = "success", title, message }) => {
    const id = Date.now();
    setToasts((prev) => [...prev, { id, type, title, message }]);
  };

  const removeToast = (id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  const handleGoogleAuth = () => {
    window.location.href = `${BASE_URL}/login/google`;
  };

  const handleGithubAuth = () => {
    window.location.href = `${BASE_URL}/login/github`;
  };

  const handleUpdate = async (e) => {
    e.preventDefault();

    if (!formData.termsAccepted) {
      addToast({
        type: "error",
        title: "Error",
        message: "Please accept terms and conditions",
      });
      return;
    }
    for (const key in formData) {
      if (key !== "middleName" && !formData[key]) {
        addToast({
          type: "error",
          title: "Error",
          message: "Please fill all the required fields",
        });
        return;
      }
    }
    if (!passwordEval.valid) {
      addToast({
        type: "error",
        title: "Stronger Password Required",
        message: passwordEval.errors[0] || "Please choose a stronger password.",
      });
      return;
    }
    try {
      setIsSubmitting(true);
      const payload = {
        ...formData,
        gmail: formData.gmail.toLowerCase(),
        username: formData.username.trim().toLowerCase(),
      };

      const res = await axios.post(`${BASE_URL}/auth/signup`, payload, {
        withCredentials: true,
      });

      dispatch(addUser(res.data));
      setShowConnectGithub(true);
    } catch (err) {
      addToast({
        type: "error",
        title: "Error",
        message:
          err?.response?.data?.message || err?.message || "Something went wrong",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleChange = (e) => {
    const { id, value, type, checked } = e.target;

    setFormData((prev) => ({
      ...prev,
      [id]:
        type === "checkbox"
          ? checked
          : id === "gmail"
            ? value.toLowerCase().trim()
            : value,
    }));

    if (errors[id]) {
      setErrors((prev) => ({ ...prev, [id]: "" }));
    }
  };

  const generateUsername = () => {
    const firstName = formData.firstName.toLowerCase().replace(/[^a-z0-9]/g, "");
    const lastName = formData.lastName.toLowerCase().replace(/[^a-z0-9]/g, "");
    const randomNum = Math.floor(Math.random() * 1000);
    const username = `${firstName}_${lastName}${randomNum}`;

    setFormData((prev) => ({ ...prev, username }));
    setErrors((prev) => ({ ...prev, username: "" }));
  };

  const getPasswordStrengthColor = () => {
    if (passwordEval.score === 0) return "bg-zinc-700";
    if (passwordEval.score <= 2) return "bg-red-400";
    if (passwordEval.score === 3) return "bg-zinc-300";
    return "bg-white";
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
        <SEO {...seoConfig.signup} />

        <div className="fixed bottom-5 right-5 flex flex-col gap-3 z-[9999] pointer-events-none">
          <AnimatePresence>
            {toasts.map((t) => (
              <Toast key={t.id} {...t} onClose={() => removeToast(t.id)} />
            ))}
          </AnimatePresence>
        </div>

        {/* LEFT — Architectural Sweeping-Lines Brand Panel */}
        <div className="hidden lg:block lg:border-r lg:border-white/[0.08]">
          <CrediRight />
        </div>

        {/* RIGHT — Minimal Focused Signup Column */}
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
          <main className="relative z-10 flex-1 flex items-center justify-center py-8">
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
                    source="signup"
                    returnTo="/app/dashboard"
                    onSkip={() => navigate("/app/dashboard", { replace: true })}
                  />
                </motion.div>
              ) : (
                <motion.div
                  key="signup-form-step"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                  className="w-full max-w-[520px] mx-auto"
                >
                  <div className="mb-6">
                    <h1 className="font-display text-[32px] sm:text-[40px] font-bold tracking-[-0.03em] leading-[1.1] text-white">
                      Create Your Account
                    </h1>
                    <p className="mt-2 text-[15px] sm:text-[16px] text-zinc-400">
                      Join developers building and shipping on CodeSarthi.
                    </p>
                  </div>

                  {/* OAuth Signup Providers */}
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

                  <div className="flex items-center gap-3 my-5">
                    <div className="flex-1 h-px bg-white/[0.08]" />
                    <span className="text-xs font-medium uppercase tracking-[0.08em] text-zinc-500">
                      OR
                    </span>
                    <div className="flex-1 h-px bg-white/[0.08]" />
                  </div>

                  <form onSubmit={handleUpdate} className="space-y-4">
                    {/* Name Fields */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="space-y-1.5">
                        <label htmlFor="firstName" className="text-sm font-medium text-zinc-200 block">
                          First Name <span aria-hidden="true" className="text-zinc-500">*</span>
                        </label>
                        <div className="flex items-center h-12 rounded-lg px-3.5 border border-white/[0.12] bg-[#0e0f12] focus-within:border-white/40 transition-colors motion-reduce:transition-none">
                          <input
                            id="firstName"
                            name="given-name"
                            type="text"
                            autoComplete="given-name"
                            enterKeyHint="next"
                            placeholder="Alex"
                            className="codexa-auth-input w-full outline-none text-white bg-transparent placeholder:text-zinc-500 text-[15px] rounded"
                            value={formData.firstName}
                            onChange={handleChange}
                            required
                          />
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <label htmlFor="middleName" className="text-sm font-medium text-zinc-200 block">
                          Middle
                        </label>
                        <div className="flex items-center h-12 rounded-lg px-3.5 border border-white/[0.12] bg-[#0e0f12] focus-within:border-white/40 transition-colors motion-reduce:transition-none">
                          <input
                            id="middleName"
                            name="additional-name"
                            type="text"
                            autoComplete="additional-name"
                            enterKeyHint="next"
                            placeholder="Optional"
                            className="codexa-auth-input w-full outline-none text-white bg-transparent placeholder:text-zinc-500 text-[15px] rounded"
                            value={formData.middleName}
                            onChange={handleChange}
                          />
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <label htmlFor="lastName" className="text-sm font-medium text-zinc-200 block">
                          Last Name <span aria-hidden="true" className="text-zinc-500">*</span>
                        </label>
                        <div className="flex items-center h-12 rounded-lg px-3.5 border border-white/[0.12] bg-[#0e0f12] focus-within:border-white/40 transition-colors motion-reduce:transition-none">
                          <input
                            id="lastName"
                            name="family-name"
                            type="text"
                            autoComplete="family-name"
                            enterKeyHint="next"
                            placeholder="Morgan"
                            className="codexa-auth-input w-full outline-none text-white bg-transparent placeholder:text-zinc-500 text-[15px] rounded"
                            value={formData.lastName}
                            onChange={handleChange}
                            required
                          />
                        </div>
                      </div>
                    </div>

                    {/* Username */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <label htmlFor="username" className="text-sm font-medium text-zinc-200">
                          Username <span aria-hidden="true" className="text-zinc-500">*</span>
                        </label>
                        <button
                          type="button"
                          onClick={generateUsername}
                          disabled={!formData.firstName || !formData.lastName}
                          className="inline-flex items-center gap-1.5 text-[13px] text-zinc-400 hover:text-white disabled:opacity-40 transition-colors motion-reduce:transition-none cursor-pointer disabled:cursor-not-allowed"
                        >
                          <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Generate</span>
                        </button>
                      </div>
                      <div className="flex items-center h-12 rounded-lg px-3.5 border border-white/[0.12] bg-[#0e0f12] focus-within:border-white/40 transition-colors motion-reduce:transition-none">
                        <User className="w-[18px] h-[18px] text-zinc-500 mr-3 shrink-0" aria-hidden="true" />
                        <input
                          id="username"
                          name="username"
                          autoComplete="username"
                          autoCapitalize="none"
                          autoCorrect="off"
                          spellCheck={false}
                          enterKeyHint="next"
                          type="text"
                          placeholder="alex_morgan"
                          className="codexa-auth-input w-full outline-none text-white bg-transparent placeholder:text-zinc-500 text-[15px] rounded"
                          value={formData.username}
                          onChange={handleChange}
                          required
                        />
                      </div>
                    </div>

                    {/* Email */}
                    <div className="space-y-1.5">
                      <label htmlFor="gmail" className="text-sm font-medium text-zinc-200 block">
                        Email <span aria-hidden="true" className="text-zinc-500">*</span>
                      </label>
                      <div className="flex items-center h-12 rounded-lg px-3.5 border border-white/[0.12] bg-[#0e0f12] focus-within:border-white/40 transition-colors motion-reduce:transition-none">
                        <AtSign className="w-[18px] h-[18px] text-zinc-500 mr-3 shrink-0" aria-hidden="true" />
                        <input
                          id="gmail"
                          name="email"
                          type="email"
                          autoComplete="email"
                          spellCheck={false}
                          enterKeyHint="next"
                          placeholder="your.email@example.com"
                          className="codexa-auth-input w-full outline-none text-white bg-transparent placeholder:text-zinc-500 text-[15px] rounded"
                          value={formData.gmail}
                          onChange={handleChange}
                          required
                        />
                      </div>
                    </div>

                    {/* Password */}
                    <div className="space-y-2.5">
                      <div className="space-y-1.5">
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
                            aria-describedby="password-requirements"
                            placeholder="••••••••"
                            className="codexa-auth-input w-full outline-none text-white bg-transparent placeholder:text-zinc-500 text-[15px] rounded"
                            value={formData.password}
                            onChange={handleChange}
                            required
                          />
                          <button
                            type="button"
                            onClick={() => setShowPassword(!showPassword)}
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

                      {/* Personalized Password Strength Meter */}
                      <div className="space-y-2" id="password-requirements">
                        <div className="flex items-center justify-between text-[13px]" aria-live="polite">
                          <span className="text-zinc-400">Password strength</span>
                          <span className={`font-medium ${passwordEval.score <= 2 ? "text-zinc-300" : "text-white"}`}>
                            {passwordEval.label}
                          </span>
                        </div>
                        <div className="h-1.5 bg-white/[0.10] rounded-full overflow-hidden">
                          <div
                            className={`h-full transition-all duration-300 motion-reduce:transition-none ${getPasswordStrengthColor()}`}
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
                          {!passwordEval.checks.noCommonPattern && (
                            <span className="text-red-400">✗ Avoid common words</span>
                          )}
                          {!passwordEval.checks.noSequenceOrRepeat && (
                            <span className="text-red-400">✗ Avoid sequences/repeats</span>
                          )}
                          {passwordEval.matchedPersonalLabels.length > 0 && (
                            <span className="text-red-400">
                              ✗ Cannot contain your {passwordEval.matchedPersonalLabels.join(", ")}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Terms acceptance */}
                    <div className="flex items-start gap-2.5 pt-1">
                      <input
                        id="termsAccepted"
                        type="checkbox"
                        checked={formData.termsAccepted}
                        onChange={handleChange}
                        className="mt-0.5 h-[18px] w-[18px] rounded border-white/20 bg-[#0e0f12] accent-white cursor-pointer shrink-0"
                      />
                      <label htmlFor="termsAccepted" className="text-sm text-zinc-400 leading-snug cursor-pointer">
                        I agree to the{" "}
                        <Link
                          to="/terms-and-conditions"
                          className="text-zinc-200 underline underline-offset-2 hover:text-white transition-colors"
                        >
                          Terms of Service
                        </Link>{" "}
                        and{" "}
                        <Link
                          to="/privacy-&-policy-hub"
                          className="text-zinc-200 underline underline-offset-2 hover:text-white transition-colors"
                        >
                          Privacy Policy
                        </Link>
                        .
                      </label>
                    </div>

                    {/* Submit */}
                    <button
                      type="submit"
                      disabled={isSubmitting}
                      className={`w-full h-12 mt-1 rounded-lg bg-[#e8e8ea] text-[#0b0b0d] text-[15px] sm:text-base font-semibold transition-colors motion-reduce:transition-none active:scale-[0.99] cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/80 ${
                        isSubmitting ? "opacity-70 cursor-not-allowed" : "hover:bg-white"
                      }`}
                    >
                      {isSubmitting ? (
                        <span className="inline-flex items-center justify-center gap-1.5" aria-label="Creating account">
                          <span className="w-2 h-2 rounded-full bg-black/75 motion-safe:animate-bounce [animation-delay:0ms]" />
                          <span className="w-2 h-2 rounded-full bg-black/75 motion-safe:animate-bounce [animation-delay:150ms]" />
                          <span className="w-2 h-2 rounded-full bg-black/75 motion-safe:animate-bounce [animation-delay:300ms]" />
                        </span>
                      ) : (
                        "Create Account"
                      )}
                    </button>
                  </form>

                  <p className="mt-5 text-sm text-zinc-400">
                    Already have an account?{" "}
                    <Link
                      to="/login"
                      className="text-zinc-200 font-medium underline underline-offset-4 hover:text-white transition-colors"
                    >
                      Sign In
                    </Link>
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

export default Signup;
