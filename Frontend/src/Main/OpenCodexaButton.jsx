import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useSelector } from "react-redux";

const DEFAULT_PLACEHOLDER_AVATAR =
    "https://geographyandyou.com/images/user-profile.png";

export function extractProfileUser(raw) {
    if (!raw || typeof raw !== "object") return null;
    const candidate = raw.DATA || raw.user || raw.data || raw;
    if (!candidate || typeof candidate !== "object") return null;
    if (
        !candidate._id &&
        !candidate.firstName &&
        !candidate.username &&
        !candidate.gmail &&
        !candidate.photoUrl
    ) {
        return null;
    }
    return candidate;
}

function getAvatarUrl(user) {
    if (!user) return "";
    const url =
        typeof user.photoUrl === "string" ? user.photoUrl : user.photoUrl?.url;
    if (!url || typeof url !== "string") return "";
    const trimmed = url.trim();
    if (!trimmed || trimmed === DEFAULT_PLACEHOLDER_AVATAR) return "";
    return trimmed;
}

function getUserInitial(user) {
    const label = user?.firstName || user?.username || user?.gmail || "U";
    return String(label).trim().charAt(0).toUpperCase() || "U";
}

function getUserDisplayName(user) {
    const full = [user?.firstName, user?.lastName].filter(Boolean).join(" ").trim();
    return full || user?.username || "Profile";
}

const WING_PATH =
    "M0 .5h11A3.5 3.5 0 0 1 14.5 4v20.523a5.5 5.5 0 0 1-1.416 3.684l-8.547 9.477A5.5 5.5 0 0 1 .453 39.5H0";

const OpenCodexaButton = ({
    className = "",
    ctaData = "Log in",
    user,
    variant = "light",
    inverted = false,
    pill = false,
}) => {
    const navigate = useNavigate();
    const reduxRawUser = useSelector((state) => state.user?.user);
    const [imgFailed, setImgFailed] = useState(false);

    const isDark = variant === "dark";
    const label = ctaData || "Log in";
    const isOpenCodexa = label === "Open CodeSarthi";

    const resolvedUser =
        user !== undefined
            ? user
            : isOpenCodexa
              ? extractProfileUser(reduxRawUser)
              : null;

    const showUserAvatar = isOpenCodexa && Boolean(resolvedUser);
    const avatarUrl = showUserAvatar ? getAvatarUrl(resolvedUser) : "";
    const shouldRenderImg = Boolean(avatarUrl) && !imgFailed;

    useEffect(() => {
        setImgFailed(false);
    }, [avatarUrl]);

    const wingFill = isDark ? "#09090b" : "#ffffff";
    const centerBg = isDark
        ? "bg-zinc-950 text-white"
        : "bg-white text-black";
    const dividerColor = isDark ? "bg-white/25" : "bg-black/20";
    const avatarFallbackBg = isDark
        ? "bg-zinc-800 text-white ring-1 ring-white/20"
        : "bg-zinc-900 text-white ring-1 ring-black/10";
    const avatarImgRing = isDark
        ? "ring-1 ring-white/20"
        : "ring-1 ring-black/10";

    const handleClick = () => {
        navigate(isOpenCodexa && resolvedUser ? "/app/dashboard" : "/login");
    };

    const innerContent = (
        <>
            {showUserAvatar && (
                <>
                    {shouldRenderImg ? (
                        <img
                            src={avatarUrl}
                            alt={getUserDisplayName(resolvedUser)}
                            referrerPolicy="no-referrer"
                            onError={() => setImgFailed(true)}
                            className={`rounded-full object-cover shrink-0 ${
                                pill ? "w-[22px] h-[22px]" : "w-6 h-6"
                            } ${avatarImgRing}`}
                        />
                    ) : (
                        <span
                            aria-hidden="true"
                            className={`rounded-full shrink-0 flex items-center justify-center text-[11px] font-bold ${
                                pill ? "w-[22px] h-[22px]" : "w-6 h-6"
                            } ${avatarFallbackBg}`}
                        >
                            {getUserInitial(resolvedUser)}
                        </span>
                    )}
                    <span
                        aria-hidden="true"
                        className={`h-3.5 w-px shrink-0 ${dividerColor}`}
                    />
                </>
            )}
            <span>{label}</span>
        </>
    );

    if (pill) {
        return (
            <button
                type="button"
                onClick={handleClick}
                className={`inline-flex items-center justify-center rounded-full font-display font-semibold text-[13px] sm:text-[14px] leading-none whitespace-nowrap cursor-pointer h-[36px] sm:h-[38px] transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
                    isDark
                        ? "bg-zinc-950 text-white hover:bg-zinc-800 focus-visible:ring-zinc-900/40"
                        : "bg-white text-zinc-950 hover:bg-zinc-200 focus-visible:ring-white/60"
                } ${
                    showUserAvatar ? "pl-1.5 pr-3.5 gap-2" : "px-4"
                } focus-visible:outline-none focus-visible:ring-2 ${className}`}
            >
                {innerContent}
            </button>
        );
    }

    const leftWingSvg = inverted ? (
        <svg height="40" viewBox="0 0 15 40" width="15" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
            <path d={WING_PATH} fill={wingFill} />
        </svg>
    ) : (
        <svg
            height="40"
            viewBox="0 0 15 40"
            width="15"
            xmlns="http://www.w3.org/2000/svg"
            transform="matrix(-1,0,0,1,0,0)"
            aria-hidden="true"
        >
            <path d={WING_PATH} fill={wingFill} />
        </svg>
    );

    const rightWingSvg = inverted ? (
        <svg
            height="40"
            viewBox="0 0 15 40"
            width="15"
            xmlns="http://www.w3.org/2000/svg"
            transform="matrix(-1,0,0,1,0,0)"
            aria-hidden="true"
        >
            <path d={WING_PATH} fill={wingFill} />
        </svg>
    ) : (
        <svg height="40" viewBox="0 0 15 40" width="15" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
            <path d={WING_PATH} fill={wingFill} />
        </svg>
    );

    return (
        <button
            type="button"
            onClick={handleClick}
            className={`group inline-flex items-center justify-between cursor-pointer font-bold transition-[filter] duration-150 ${
                isDark
                    ? "hover:brightness-125 focus-visible:ring-zinc-900/40"
                    : "hover:brightness-95 focus-visible:ring-white/60"
            } focus-visible:outline-none focus-visible:ring-2 ${className}`}
        >
            <span
                className={`relative -right-[1px] shrink-0 ${inverted ? "rotate-180" : ""}`}
            >
                {leftWingSvg}
            </span>

            <span
                className={`h-[39px] flex items-center whitespace-nowrap leading-none ${centerBg} ${
                    showUserAvatar ? "pl-1 pr-2.5 gap-2.5" : "px-4"
                }`}
            >
                {innerContent}
            </span>

            <span
                className={`relative -left-[1px] shrink-0 ${inverted ? "rotate-180" : ""}`}
            >
                {rightWingSvg}
            </span>
        </button>
    );
};

export default OpenCodexaButton;
