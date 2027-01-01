import React from "react";
import { AlertTriangle, Lightbulb, CheckCircle2, XCircle, Info } from "lucide-react";

export default function AlertBlock({ type = "info", title, children }) {
    const config = {
        warning: {
            icon: AlertTriangle,
            borderColor: "border-[#0070F3]/35",
            bgColor: "bg-[#0070F3]/[0.08]",
            textColor: "text-[#3291FF]",
            iconColor: "text-[#3291FF]",
            defaultTitle: "Important / Security Consideration",
        },
        tip: {
            icon: Lightbulb,
            borderColor: "border-white/35",
            bgColor: "bg-white/[0.08]",
            textColor: "text-zinc-100",
            iconColor: "text-zinc-300",
            defaultTitle: "Performance & Architecture Tip",
        },
        success: {
            icon: CheckCircle2,
            borderColor: "border-[#0070F3]/35",
            bgColor: "bg-[#0070F3]/[0.08]",
            textColor: "text-[#3291FF]",
            iconColor: "text-[#3291FF]",
            defaultTitle: "Recommended Best Practice",
        },
        error: {
            icon: XCircle,
            borderColor: "border-rose-500/35",
            bgColor: "bg-rose-500/[0.08]",
            textColor: "text-rose-200",
            iconColor: "text-rose-400",
            defaultTitle: "Common Pitfall / Anti-Pattern",
        },
        info: {
            icon: Info,
            borderColor: "border-blue-500/35",
            bgColor: "bg-blue-500/[0.08]",
            textColor: "text-blue-200",
            iconColor: "text-blue-400",
            defaultTitle: "Engineering Note",
        },
    };

    const current = config[type] || config.info;
    const Icon = current.icon;

    return (
        <div className={`my-4 p-5 sm:p-6 rounded-2xl ${current.bgColor} backdrop-blur-md shadow-lg transition-all`}>
            <div className="flex items-start gap-3">
                <div className={`p-1.5 rounded-lg ${current.iconColor} flex-shrink-0 mt-0.5`}>
                    <Icon className="w-5 h-5" />
                </div>
                <div className="flex-1 min-w-0 space-y-1.5">
                    <h4 className={`text-[18px] sm:text-[19.5px] font-bold tracking-wide ${current.textColor}`}>
                        {title || current.defaultTitle}
                    </h4>
                    <div className="text-[18px] sm:text-[20px] leading-relaxed text-theme-text-secondary">
                        {children}
                    </div>
                </div>
            </div>
        </div>
    );
}
