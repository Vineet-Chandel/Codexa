import { useEffect, useRef, useState } from 'react';
import { Check, Copy, AlertCircle } from 'lucide-react';

// Track last spoken message so VoiceOver re-announces repeated copies
let lastAnnouncedMessage = '';

function legacyCopy(text) {
    if (typeof document === 'undefined') return false;
    const prevFocus = document.activeElement;
    const field = document.createElement('textarea');
    field.value = text;
    field.setAttribute('readonly', '');
    field.style.cssText = 'position:fixed;inset-block-start:0;opacity:0;pointer-events:none';
    document.body.append(field);
    field.select();
    try {
        return document.execCommand('copy');
    } catch {
        return false;
    } finally {
        field.remove();
        prevFocus?.focus?.({ preventScroll: true });
    }
}

export async function writeClipboardText(text) {
    if (!text) return false;
    try {
        if (navigator?.clipboard?.writeText) {
            await navigator.clipboard.writeText(text);
            return true;
        }
    } catch {
        // Fall through to legacy execCommand when insecure context or denied
    }
    return legacyCopy(text);
}

/**
 * Accessible copy button following Modern Web Guidance:
 * - Never disables during feedback (preserves focus & retryability)
 * - Uses an external role="status" live region toggled via opacity only
 * - Swaps icon + text state (not color alone)
 */
export default function CopyActionButton({
    text = '',
    getText = null,
    label = 'Copy',
    copiedLabel = 'Copied',
    ariaLabel = 'Copy content',
    compact = false,
    className = '',
}) {
    const [status, setStatus] = useState('idle'); // 'idle' | 'copied' | 'failed'
    const [announcement, setAnnouncement] = useState('');
    const timerRef = useRef(null);

    useEffect(() => () => clearTimeout(timerRef.current), []);

    const handleClick = async (event) => {
        event.stopPropagation();
        const value = typeof getText === 'function' ? getText() : text;
        if (!value) return;

        clearTimeout(timerRef.current);
        const ok = await writeClipboardText(value);
        let msg = ok ? copiedLabel : 'Copy failed';
        if (msg === lastAnnouncedMessage) msg += '\u00A0';
        lastAnnouncedMessage = msg;

        setStatus(ok ? 'copied' : 'failed');
        setAnnouncement('');
        requestAnimationFrame(() => setAnnouncement(msg));

        timerRef.current = setTimeout(() => {
            setStatus('idle');
            setAnnouncement('');
        }, 2000);
    };

    const isCopied = status === 'copied';
    const isFailed = status === 'failed';

    return (
        <span className="relative inline-flex items-center shrink-0">
            <button
                type="button"
                onClick={handleClick}
                aria-label={compact ? ariaLabel : undefined}
                data-copied={isCopied ? '' : undefined}
                data-failed={isFailed ? '' : undefined}
                className={`inline-flex items-center justify-center gap-1.5 min-w-[24px] min-h-[24px] rounded-lg transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0070F3]/70 ${
                    isCopied
                        ? 'bg-[#0070F3]/15 text-[#3291FF]'
                        : isFailed
                          ? 'bg-red-500/15 text-red-400'
                          : 'bg-white/[0.05] hover:bg-white/[0.1] text-zinc-400 hover:text-zinc-100'
                } ${compact ? 'p-1.5' : 'px-3 py-1.5 text-[16.5px] font-semibold'} ${className}`}
                title={compact ? ariaLabel : label}
            >
                {isCopied ? (
                    <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
                ) : isFailed ? (
                    <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                ) : (
                    <Copy className="w-4 h-4 shrink-0" aria-hidden="true" />
                )}
                {!compact && <span>{isCopied ? copiedLabel : isFailed ? 'Failed' : label}</span>}
            </button>
            <span
                role="status"
                aria-live="polite"
                className={`sr-only ${announcement ? 'opacity-100' : 'opacity-0'}`}
            >
                {announcement}
            </span>
        </span>
    );
}
