import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import axios from "axios";
import { ArrowRight, CheckCircle2, Loader2 } from "lucide-react";
import BASE_URL from "./baseURL";
import { addUser } from "../../utils/userSlice";
import CodexaWordmark from "../../components/CodexaBrand";
import ConnectGithubPanel, {
  GITHUB_ERROR_MESSAGES,
  GithubIcon,
} from "./ConnectGithubPanel";

const ALLOWED_NEXT_PREFIXES = [
  "/app/dashboard",
  "/app/editProfile",
  "/app/editprofile",
  "/app/account",
  "/app/projects",
  "/app",
];

function getSafeNextPath(raw) {
  if (typeof raw !== "string") return "/app/dashboard";
  const trimmed = raw.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.includes("\\")) {
    return "/app/dashboard";
  }
  try {
    const parsed = new URL(trimmed, "https://codexa.local");
    if (parsed.origin !== "https://codexa.local") return "/app/dashboard";
    const allowed = ALLOWED_NEXT_PREFIXES.some(
      (prefix) => parsed.pathname === prefix || parsed.pathname.startsWith(`${prefix}/`)
    );
    if (!allowed) return "/app/dashboard";
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return "/app/dashboard";
  }
}

const ConnectGithub = () => {
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const [searchParams] = useSearchParams();
  const reduxUser = useSelector((store) => store.user?.user?.DATA || store.user?.user);

  const source = searchParams.get("source") || "onboarding";
  const isReconnect = searchParams.get("reconnect") === "1";
  const nextPath = getSafeNextPath(searchParams.get("next"));
  const githubStatusParam = searchParams.get("github");
  const githubReasonParam = searchParams.get("reason");

  const [checkingSession, setCheckingSession] = useState(true);
  const [currentUser, setCurrentUser] = useState(reduxUser || null);
  const [notice, setNotice] = useState(null);

  useEffect(() => {
    if (githubStatusParam === "error") {
      setNotice({
        type: "error",
        text: GITHUB_ERROR_MESSAGES[githubReasonParam] || "Unable to connect GitHub. Please try again.",
      });
    } else if (githubStatusParam === "cancelled") {
      setNotice({
        type: "muted",
        text: "GitHub connection was cancelled. You can try again anytime or skip for now.",
      });
    } else if (githubStatusParam === "requested") {
      setNotice({
        type: "muted",
        text: "Installation approval has been requested from your GitHub organization admin.",
      });
    } else if (githubStatusParam === "connected") {
      setNotice({
        type: "success",
        text: "Your GitHub account is connected.",
      });
    }
  }, [githubStatusParam, githubReasonParam]);

  useEffect(() => {
    let active = true;
    const hydrate = async () => {
      try {
        const res = await axios.get(`${BASE_URL}/profile/me`, {
          withCredentials: true,
          headers: { "Cache-Control": "no-cache" },
        });
        if (!active) return;
        dispatch(addUser(res.data));
        setCurrentUser(res.data?.DATA || null);
      } catch (err) {
        if (!active) return;
        if (err.response?.status === 401) {
          navigate("/login", { replace: true });
          return;
        }
      } finally {
        if (active) setCheckingSession(false);
      }
    };
    hydrate();
    return () => {
      active = false;
    };
  }, [dispatch, navigate]);

  const isConnected = Boolean(
    currentUser?.github?.connected && currentUser?.github?.status === "connected"
  );

  useEffect(() => {
    if (isConnected && githubStatusParam === "connected") {
      const timer = setTimeout(() => {
        navigate(nextPath, { replace: true });
      }, 1500);
      return () => clearTimeout(timer);
    }
  }, [isConnected, githubStatusParam, navigate, nextPath]);

  const handleSkip = () => {
    navigate(nextPath, { replace: true });
  };

  if (checkingSession) {
    return (
      <div className="min-h-screen w-full bg-[#08080a] text-white flex items-center justify-center px-6">
        <div className="flex items-center gap-3 text-sm text-white/60">
          <Loader2 className="h-4 w-4 animate-spin" />
          <span>Checking account status…</span>
        </div>
      </div>
    );
  }

  return (
    <div className="relative min-h-screen w-full bg-[#08080a] text-white flex flex-col justify-between overflow-x-clip">
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 bg-[linear-gradient(rgba(255,255,255,0.045)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.045)_1px,transparent_1px)] bg-[size:90px_90px]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 bg-[radial-gradient(circle_at_50%_40%,rgba(255,255,255,0.04),transparent_58%)]"
      />

      <header className="relative z-10 w-full px-6 sm:px-10 pt-7 sm:pt-9 flex items-center justify-between">
        <button
          type="button"
          onClick={() => navigate("/")}
          className="group text-white/90 hover:text-white transition-colors motion-reduce:transition-none"
          aria-label="CodeSarthi Home"
        >
          <CodexaWordmark
            markClassName="h-[22px] sm:h-[24px]"
            textClassName="text-[24px] sm:text-[26px]"
          />
        </button>
        {currentUser?.username && (
          <span className="text-xs text-white/40 font-mono">@{currentUser.username}</span>
        )}
      </header>

      <main className="relative z-10 flex-1 flex items-center justify-center px-6 py-14 sm:py-20">
        {isConnected && !isReconnect ? (
          <div className="w-full max-w-[540px]">
            <p className="text-xs font-medium tracking-[0.08em] uppercase text-white/40 mb-5">
              GitHub Integration
            </p>
            <h1 className="font-display text-[32px] sm:text-[38px] font-semibold tracking-[-0.025em] leading-[1.12] text-white">
              GitHub Connected
            </h1>
            <p className="mt-2.5 text-[15px] sm:text-[16px] leading-relaxed text-white/50">
              Your repositories are ready to link inside any project.
            </p>

            <div className="mt-10 border-t border-white/[0.10] pt-8">
              <div className="flex items-center justify-between gap-4 rounded-2xl border border-white/[0.10] bg-[#0c0d10] px-5 py-4">
                <div className="flex items-center gap-3.5 min-w-0">
                  {currentUser.github.avatarUrl ? (
                    <img
                      src={currentUser.github.avatarUrl}
                      alt={`${currentUser.github.username} GitHub avatar`}
                      className="h-10 w-10 rounded-full border border-white/[0.14] object-cover shrink-0"
                    />
                  ) : (
                    <div className="h-10 w-10 rounded-full border border-white/[0.14] bg-white/[0.06] flex items-center justify-center shrink-0">
                      <GithubIcon className="h-5 w-5 text-white" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-white truncate">
                      @{currentUser.github.username}
                    </p>
                    <p className="text-xs text-white/45 mt-0.5">
                      Authorized via GitHub App
                    </p>
                  </div>
                </div>
                <span className="shrink-0 inline-flex items-center gap-1.5 rounded-full border border-white/[0.14] bg-white/[0.06] px-3 py-1 text-[11px] font-medium text-white">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Connected
                </span>
              </div>

              <div className="mt-10 flex flex-wrap items-center justify-end gap-4">
                <button
                  type="button"
                  onClick={() => navigate("/app/editProfile")}
                  className="text-sm font-medium text-white/50 hover:text-white transition-colors motion-reduce:transition-none px-2 py-2"
                >
                  Manage in Profile
                </button>
                <button
                  type="button"
                  onClick={() => navigate(nextPath, { replace: true })}
                  className="inline-flex items-center gap-2 rounded-full bg-white text-black px-6 py-3 text-sm font-semibold hover:bg-white/90 transition-colors motion-reduce:transition-none cursor-pointer"
                >
                  <span>Continue to Workspace</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>
        ) : (
          <ConnectGithubPanel
            source={source}
            returnTo={nextPath}
            onSkip={handleSkip}
            externalNotice={notice}
          />
        )}
      </main>

      <footer className="relative z-10 h-8" aria-hidden="true" />
    </div>
  );
};

export default ConnectGithub;
