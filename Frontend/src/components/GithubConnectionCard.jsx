import { useEffect, useRef, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useSearchParams } from "react-router-dom";
import axios from "axios";
import {
  CheckCircle2,
  ExternalLink,
  FolderGit2,
  Loader2,
  RefreshCw,
  Unlink,
  AlertTriangle,
} from "lucide-react";
import BASE_URL from "../Pages/auth/baseURL";
import { addUser } from "../utils/userSlice";

const GithubMark = ({ className = "h-5 w-5" }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
    <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" />
  </svg>
);

const CALLBACK_MESSAGES = {
  invalid_state: "Invalid GitHub authorization state. Please try again.",
  expired_state: "Your GitHub authorization session expired. Please try again.",
  missing_installation: "GitHub did not return an installation ID.",
  missing_oauth_code: "GitHub OAuth approval code was missing. Please reconnect and approve.",
  installation_unauthorized: "You do not have verified access to that GitHub installation.",
  oauth_not_configured: "GitHub OAuth verification is not configured on the server yet.",
  installation_invalid: "The selected GitHub installation could not be verified.",
  already_linked: "That GitHub account is already connected to another CodeSarthi profile.",
  setup_failed: "Unable to complete GitHub connection.",
};

function safeGithubProfileUrl(github) {
  if (typeof github?.profileUrl === "string" && github.profileUrl.startsWith("https://github.com/")) {
    return github.profileUrl;
  }
  if (github?.username) {
    return `https://github.com/${encodeURIComponent(github.username)}`;
  }
  return null;
}

const GithubConnectionCard = ({ addToast }) => {
  const dispatch = useDispatch();
  const [searchParams, setSearchParams] = useSearchParams();
  const user = useSelector((store) => store.user?.user?.DATA || store.user?.user);
  const github = user?.github || {};

  const isConnected = Boolean(github.connected && github.status === "connected");
  const isSuspended = github.status === "suspended";
  const isRevoked = github.status === "revoked";
  const profileUrl = safeGithubProfileUrl(github);

  const [connecting, setConnecting] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);
  const [reposOpen, setReposOpen] = useState(false);
  const [loadingRepos, setLoadingRepos] = useState(false);
  const [repos, setRepos] = useState([]);
  const [reposError, setReposError] = useState(null);

  const disconnectDialogRef = useRef(null);
  const handledCallbackRef = useRef(false);

  const refreshProfile = async () => {
    const res = await axios.get(`${BASE_URL}/profile/me`, {
      withCredentials: true,
      headers: { "Cache-Control": "no-cache" },
    });
    dispatch(addUser(res.data));
  };

  useEffect(() => {
    const status = searchParams.get("github");
    if (!status || handledCallbackRef.current) return;
    handledCallbackRef.current = true;

    const reason = searchParams.get("reason");
    const run = async () => {
      if (status === "connected") {
        try {
          await refreshProfile();
        } catch {
          // Non-fatal
        }
        addToast?.({
          type: "success",
          title: "GitHub Connected",
          message: "Your GitHub account is now linked to your CodeSarthi profile.",
        });
      } else if (status === "cancelled") {
        addToast?.({
          type: "error",
          title: "Connection Cancelled",
          message: "You cancelled GitHub authorization.",
        });
      } else if (status === "requested") {
        addToast?.({
          type: "success",
          title: "Approval Requested",
          message: "Requested GitHub App access from your organization administrator.",
        });
      } else if (status === "error") {
        addToast?.({
          type: "error",
          title: "GitHub Error",
          message: CALLBACK_MESSAGES[reason] || "Unable to connect GitHub account.",
        });
      }

      const nextParams = new URLSearchParams(searchParams);
      nextParams.delete("github");
      nextParams.delete("reason");
      setSearchParams(nextParams, { replace: true });
    };

    run();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  const handleConnect = async () => {
    setConnecting(true);
    try {
      const res = await axios.get(`${BASE_URL}/github/connect`, {
        params: { returnTo: "/app/editProfile" },
        withCredentials: true,
      });
      if (res.data?.url) {
        window.location.href = res.data.url;
        return;
      }
      addToast?.({
        type: "error",
        title: "Connection Error",
        message: "Failed to retrieve GitHub authorization URL.",
      });
    } catch (err) {
      addToast?.({
        type: "error",
        title: "Connection Error",
        message: err.response?.data?.message || "Unable to start GitHub connection.",
      });
    } finally {
      setConnecting(false);
    }
  };

  const handleToggleRepos = async () => {
    if (reposOpen) {
      setReposOpen(false);
      return;
    }
    setReposOpen(true);
    setLoadingRepos(true);
    setReposError(null);
    try {
      const res = await axios.get(`${BASE_URL}/github/account/repositories`, {
        withCredentials: true,
      });
      setRepos(res.data?.repositories || []);
    } catch (err) {
      setReposError(err.response?.data?.message || "Could not load authorized repositories.");
    } finally {
      setLoadingRepos(false);
    }
  };

  const handleDisconnectConfirmed = async () => {
    setDisconnecting(true);
    try {
      await axios.delete(`${BASE_URL}/github/disconnect`, { withCredentials: true });
      await refreshProfile();
      setRepos([]);
      setReposOpen(false);
      addToast?.({
        type: "success",
        title: "GitHub Disconnected",
        message: "GitHub was unlinked from your profile. Existing team projects are preserved.",
      });
    } catch (err) {
      addToast?.({
        type: "error",
        title: "Disconnect Failed",
        message: err.response?.data?.message || "Unable to disconnect GitHub right now.",
      });
    } finally {
      setDisconnecting(false);
    }
  };

  const handleDialogClose = (e) => {
    const dialog = e.currentTarget;
    const action = dialog.returnValue;
    dialog.returnValue = "";
    if (action === "disconnect") {
      handleDisconnectConfirmed();
    }
  };

  return (
    <section className="pt-8 mt-8 border-t border-white/[0.08] space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-white uppercase tracking-wider flex items-center gap-2">
            <GithubMark className="w-4 h-4" />
            4. Connected GitHub Account
          </h3>
          <p className="text-xs text-gray-400 mt-1">
            Authorize once with the CodeSarthi GitHub App to analyze repositories, verify PRs, and give Shastra AI codebase context.
          </p>
        </div>

        {isConnected ? (
          <span className="self-start sm:self-center inline-flex items-center gap-1.5 rounded-full border border-white/[0.16] bg-white/[0.06] px-3 py-1 text-[11px] font-medium text-white">
            <CheckCircle2 className="w-3.5 h-3.5" />
            Connected
          </span>
        ) : isSuspended ? (
          <span className="self-start sm:self-center inline-flex items-center gap-1.5 rounded-full border border-amber-400/30 bg-amber-500/10 px-3 py-1 text-[11px] font-medium text-amber-200">
            <AlertTriangle className="w-3.5 h-3.5" />
            Suspended
          </span>
        ) : (
          <span className="self-start sm:self-center inline-flex items-center gap-1.5 rounded-full border border-white/[0.10] bg-white/[0.03] px-3 py-1 text-[11px] font-medium text-gray-400">
            {isRevoked ? "Access Removed" : "Not Connected"}
          </span>
        )}
      </div>

      <div className="rounded-2xl border border-white/[0.10] bg-[#070709] p-5 space-y-4">
        {isConnected || isSuspended ? (
          <>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3.5 min-w-0">
                {github.avatarUrl ? (
                  <img
                    src={github.avatarUrl}
                    alt={`${github.username || "GitHub"} avatar`}
                    className="h-11 w-11 rounded-full border border-white/[0.14] object-cover shrink-0"
                  />
                ) : (
                  <div className="h-11 w-11 rounded-full border border-white/[0.14] bg-white/[0.06] flex items-center justify-center shrink-0">
                    <GithubMark className="h-5 w-5 text-white" />
                  </div>
                )}

                <div className="min-w-0">
                  <div className="flex items-center gap-2 min-w-0">
                    {profileUrl ? (
                      <a
                        href={profileUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-sm font-semibold text-white hover:underline inline-flex items-center gap-1 truncate"
                      >
                        <span>@{github.username}</span>
                        <ExternalLink className="w-3 h-3 text-gray-400 shrink-0" />
                      </a>
                    ) : (
                      <span className="text-sm font-semibold text-white truncate">
                        @{github.username || "github-user"}
                      </span>
                    )}
                    {github.accountType && (
                      <span className="text-[10px] uppercase tracking-wider text-gray-400 border border-white/[0.10] rounded px-1.5 py-0.5 shrink-0">
                        {github.accountType}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-gray-400 mt-0.5">
                    {github.repoSelection === "all"
                      ? "Access to all repositories"
                      : github.repoSelection === "selected"
                        ? "Access to selected repositories"
                        : "Authorized via GitHub App"}
                    {github.connectedAt
                      ? ` · Linked ${new Date(github.connectedAt).toLocaleDateString()}`
                      : ""}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {isConnected && (
                  <button
                    type="button"
                    onClick={handleToggleRepos}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.12] bg-white/[0.04] hover:bg-white/[0.09] px-3.5 py-2 text-xs font-medium text-white transition-colors motion-reduce:transition-none cursor-pointer"
                  >
                    <FolderGit2 className="w-3.5 h-3.5" />
                    <span>{reposOpen ? "Hide Repos" : "View Repos"}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleConnect}
                  disabled={connecting}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.12] bg-white/[0.04] hover:bg-white/[0.09] px-3.5 py-2 text-xs font-medium text-white transition-colors motion-reduce:transition-none disabled:opacity-50 cursor-pointer"
                >
                  {connecting ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <RefreshCw className="w-3.5 h-3.5" />
                  )}
                  <span>{isSuspended ? "Reconnect" : "Manage Access"}</span>
                </button>

                <button
                  type="button"
                  onClick={() => disconnectDialogRef.current?.showModal()}
                  disabled={disconnecting}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-red-500/25 bg-red-500/[0.06] hover:bg-red-500/[0.14] px-3.5 py-2 text-xs font-medium text-red-300 transition-colors motion-reduce:transition-none disabled:opacity-50 cursor-pointer"
                >
                  <Unlink className="w-3.5 h-3.5" />
                  <span>Disconnect</span>
                </button>
              </div>
            </div>

            {reposOpen && (
              <div className="pt-4 border-t border-white/[0.08]">
                {loadingRepos ? (
                  <div className="flex items-center gap-2 text-xs text-gray-400">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Loading authorized repositories…</span>
                  </div>
                ) : reposError ? (
                  <p className="text-xs text-red-300">{reposError}</p>
                ) : repos.length === 0 ? (
                  <p className="text-xs text-gray-400">
                    No repositories granted yet. Use “Manage Access” to select repositories in GitHub.
                  </p>
                ) : (
                  <div className="space-y-2">
                    <p className="text-[11px] font-medium uppercase tracking-wider text-gray-400">
                      {repos.length} Authorized {repos.length === 1 ? "Repository" : "Repositories"}
                    </p>
                    <ul className="max-h-48 overflow-y-auto divide-y divide-white/[0.06] rounded-xl border border-white/[0.08] bg-[#0b0c0f]">
                      {repos.map((repo) => (
                        <li
                          key={repo.id}
                          className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs"
                        >
                          <a
                            href={repo.html_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="font-medium text-white/90 hover:text-white hover:underline truncate"
                          >
                            {repo.full_name}
                          </a>
                          <span className="shrink-0 text-[10px] uppercase tracking-wider text-gray-400">
                            {repo.private ? "Private" : "Public"}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </>
        ) : (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="text-sm font-medium text-white">
                {isRevoked ? "GitHub App access was removed" : "Link your GitHub account"}
              </p>
              <p className="text-xs text-gray-400 leading-relaxed max-w-md">
                {isRevoked
                  ? "Reconnect to restore repository analysis, commit tracking, and AI-verified workflows."
                  : "Connect with the same GitHub App authorization used in Projects so you can link repositories and run codebase analysis effortlessly."}
              </p>
            </div>

            <button
              type="button"
              onClick={handleConnect}
              disabled={connecting}
              className="shrink-0 inline-flex items-center justify-center gap-2 rounded-full border border-white/[0.16] bg-[#1a1b1f] hover:bg-[#25272d] hover:border-white/[0.28] px-5 py-2.5 text-xs sm:text-sm font-medium text-white transition-colors motion-reduce:transition-none disabled:opacity-50 cursor-pointer"
            >
              {connecting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <GithubMark className="w-4 h-4" />
              )}
              <span>{connecting ? "Redirecting…" : "Authenticate with GitHub"}</span>
            </button>
          </div>
        )}
      </div>

      {/* Native modal <dialog> for accessible disconnect confirmation */}
      <dialog
        ref={disconnectDialogRef}
        aria-labelledby="disconnect-github-title"
        onClose={handleDialogClose}
        className="w-full max-w-[420px] rounded-2xl border border-white/[0.14] bg-[#0c0d10] p-6 text-white overscroll-contain backdrop:bg-black/75 backdrop:backdrop-blur-sm backdrop:overflow-hidden backdrop:overscroll-contain m-auto"
      >
        <h1 id="disconnect-github-title" className="text-lg font-semibold text-white">
          Disconnect GitHub?
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-gray-400">
          This removes your linked GitHub profile and revokes stored OAuth tokens from your CodeSarthi account. Repositories already connected to team projects will not be deleted.
        </p>
        <form method="dialog" className="mt-6 flex items-center justify-end gap-3">
          <button
            type="submit"
            value="cancel"
            autoFocus
            className="rounded-xl border border-white/[0.12] bg-white/[0.04] hover:bg-white/[0.09] px-4 py-2 text-sm font-medium text-white transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            value="disconnect"
            className="rounded-xl border border-red-400/30 bg-red-500/15 hover:bg-red-500/25 px-4 py-2 text-sm font-medium text-red-200 transition-colors cursor-pointer"
          >
            Disconnect
          </button>
        </form>
      </dialog>
    </section>
  );
};

export default GithubConnectionCard;
