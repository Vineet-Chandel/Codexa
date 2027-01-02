import { useState } from "react";
import axios from "axios";
import { AlertCircle, CheckCircle2, Loader2 } from "lucide-react";
import BASE_URL from "./baseURL";

export const GITHUB_ERROR_MESSAGES = {
  invalid_state: "Your GitHub verification link was invalid. Please try again.",
  expired_state: "Your GitHub verification session expired. Please try again.",
  missing_installation: "GitHub did not return an installation ID. Please retry.",
  missing_oauth_code: "GitHub user authorization code was missing. Please retry and approve access.",
  installation_unauthorized: "We could not confirm that you own or have access to that GitHub installation.",
  oauth_not_configured: "GitHub OAuth verification is not configured on the server yet.",
  installation_invalid: "The selected GitHub installation could not be verified.",
  already_linked: "That GitHub account is already linked to another CodeSarthi profile.",
  user_missing: "Your account session could not be found. Please sign in again.",
  setup_failed: "Unable to complete GitHub authorization. Please try again.",
};

export const GithubIcon = ({ className = "h-4 w-4" }) => (
  <svg
    viewBox="0 0 24 24"
    fill="currentColor"
    aria-hidden="true"
    className={className}
  >
    <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" />
  </svg>
);

const BENEFITS = [
  {
    title: "Code reviews & repo mapping",
    description: "Map architecture, data models, and commit history automatically",
  },
  {
    title: "Automate issues",
    description: "Verify completed tasks and update status from PR and commit evidence",
  },
  {
    title: "Code context for Shastra AI",
    description: "Get accurate answers grounded in your connected repositories",
  },
];

const ConnectGithubPanel = ({
  source = "login",
  returnTo = "/app/dashboard",
  onSkip,
  externalNotice = null,
  className = "",
}) => {
  const [connecting, setConnecting] = useState(false);
  const [errorMsg, setErrorMsg] = useState(null);

  const eyebrowLabel =
    source === "signup"
      ? "Account created · Optional step"
      : source === "login"
        ? "One quick step before your workspace"
        : "GitHub Integration";

  const activeNotice = errorMsg
    ? { type: "error", text: errorMsg }
    : externalNotice;

  const handleAuthenticate = async () => {
    setConnecting(true);
    setErrorMsg(null);
    try {
      const res = await axios.get(`${BASE_URL}/github/connect`, {
        params: { returnTo },
        withCredentials: true,
      });
      if (res.data?.url) {
        window.location.href = res.data.url;
        return;
      }
      setErrorMsg("Could not start GitHub authorization. Please try again.");
    } catch (err) {
      setErrorMsg(
        err.response?.data?.message || "Unable to reach GitHub authorization service."
      );
    } finally {
      setConnecting(false);
    }
  };

  return (
    <div className={`w-full max-w-[560px] mx-auto ${className}`}>
      <p className="text-xs font-medium tracking-[0.08em] uppercase text-white/40 mb-5">
        {eyebrowLabel}
      </p>

      <h1 className="font-display text-[32px] sm:text-[38px] font-semibold tracking-[-0.025em] leading-[1.12] text-white">
        Connect GitHub
      </h1>
      <p className="mt-2.5 text-[15px] sm:text-[16px] leading-relaxed text-white/50">
        Automate your pull request and commit workflows
      </p>

      {activeNotice && (
        <div
          role={activeNotice.type === "error" ? "alert" : "status"}
          className={`mt-6 flex items-start gap-2.5 rounded-xl border px-4 py-3 text-sm ${
            activeNotice.type === "error"
              ? "border-red-400/25 bg-red-500/[0.08] text-red-200"
              : activeNotice.type === "success"
                ? "border-white/[0.18] bg-white/[0.06] text-white"
                : "border-white/[0.10] bg-white/[0.03] text-white/70"
          }`}
        >
          {activeNotice.type === "error" ? (
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-red-300" />
          ) : activeNotice.type === "success" ? (
            <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-white" />
          ) : null}
          <span>{activeNotice.text}</span>
        </div>
      )}

      <ul className="mt-10 border-t border-white/[0.10] divide-y divide-white/[0.10]">
        {BENEFITS.map((item) => (
          <li key={item.title} className="py-6">
            <h2 className="text-[16px] font-semibold tracking-[-0.01em] text-white">
              {item.title}
            </h2>
            <p className="mt-1.5 text-[14px] leading-relaxed text-white/45">
              {item.description}
            </p>
          </li>
        ))}
      </ul>

      <div className="mt-10 flex flex-wrap items-center justify-end gap-5">
        <button
          type="button"
          onClick={onSkip}
          disabled={connecting}
          className="text-[14px] font-medium text-white/50 hover:text-white transition-colors motion-reduce:transition-none disabled:opacity-40 cursor-pointer px-2 py-2"
        >
          Skip
        </button>

        <button
          type="button"
          onClick={handleAuthenticate}
          disabled={connecting}
          className="inline-flex items-center justify-center gap-2.5 rounded-full border border-white/[0.14] bg-[#1a1b1f] hover:bg-[#25272d] hover:border-white/[0.26] px-6 py-3 text-[14px] font-medium text-white transition-colors motion-reduce:transition-none disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
        >
          {connecting ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <GithubIcon className="h-[18px] w-[18px]" />
          )}
          <span>{connecting ? "Redirecting to GitHub…" : "Authenticate with GitHub"}</span>
        </button>
      </div>

      <p className="mt-6 text-right text-xs text-white/35">
        You can also connect or disconnect anytime in Profile Settings.
      </p>
    </div>
  );
};

export default ConnectGithubPanel;
