import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import {
  Activity,
  ArrowUpRight,
  Asterisk,
  BarChart3,
  Blocks,
  BookOpen,
  Boxes,
  Brain,
  Bug,
  Cloud,
  Cpu,
  CreditCard,
  Database,
  GitBranch,
  Globe,
  HardDrive,
  Hexagon,
  KeyRound,
  Layers,
  LayoutDashboard,
  Leaf,
  LineChart,
  Lock,
  MessageSquare,
  Network,
  Pause,
  Play,
  RefreshCw,
  Search,
  Send,
  Server,
  Settings,
  Share2,
  Shield,
  ShieldCheck,
  Smartphone,
  TrendingUp,
  Workflow,
  Zap,
} from "lucide-react";

const CANVAS_W = 760;
const CX = CANVAS_W / 2;
const ROOT_W = 224;
const ROOT_H = 56;
const ROOT_Y = 24;
const HUB_W = 212;
const HUB_H = 52;
const LEAF_W = 188;
const LEAF_H = 48;
const BRANCH_GAP = 62;
const ROW_STEP = 58;
const SECTION_GAP = 64;

const LEFT_LEAF_EDGE = CX - HUB_W / 2 - BRANCH_GAP; // 212
const RIGHT_LEAF_EDGE = CX + HUB_W / 2 + BRANCH_GAP; // 548

const CYCLE_MS = 2800;

const ARCHITECTURE_DATA = {
  projectName: "ScaleForge Enterprise",
  sections: [
    {
      key: "frontend",
      label: "Frontend & Edge",
      shortLabel: "Frontend",
      icon: Globe,
      count: 4,
      left: [
        { id: "web-dashboard", label: "web-dashboard", subLabel: "Next.js", icon: LayoutDashboard },
        { id: "mobile-app", label: "mobile-app", subLabel: "React Native", icon: Smartphone },
      ],
      right: [
        { id: "docs-portal", label: "docs-portal", subLabel: "Astro", icon: BookOpen },
        { id: "edge-gateway", label: "edge-gateway", subLabel: "Cloudflare Workers", icon: Globe },
      ],
    },
    {
      key: "core",
      label: "Core Services & APIs",
      shortLabel: "Core APIs",
      icon: Layers,
      count: 6,
      left: [
        { id: "gateway-api", label: "gateway-api", subLabel: "Go / gRPC", icon: Network },
        { id: "auth-service", label: "auth-service", subLabel: "Node.js", icon: Lock },
        { id: "ingestion-worker", label: "ingestion-worker", subLabel: "Go", icon: Activity },
      ],
      right: [
        { id: "analytics-engine", label: "analytics-engine", subLabel: "Python", icon: TrendingUp },
        { id: "billing-service", label: "billing-service", subLabel: "NestJS", icon: CreditCard },
        { id: "search-api", label: "search-api", subLabel: "Rust", icon: Search },
      ],
    },
    {
      key: "events",
      label: "Event Mesh & Queue",
      shortLabel: "Events",
      icon: Zap,
      count: 4,
      left: [
        { id: "kafka", label: "Kafka", subLabel: "event_streaming", icon: Share2 },
        { id: "rabbitmq", label: "RabbitMQ", subLabel: "task_queue", icon: Workflow },
      ],
      right: [
        { id: "redis-pubsub", label: "Redis PubSub", subLabel: "real_time", icon: RefreshCw },
        { id: "celery", label: "Celery", subLabel: "async_workers", icon: Settings },
      ],
    },
    {
      key: "databases",
      label: "Databases & Storage",
      shortLabel: "Storage",
      icon: Database,
      count: 6,
      left: [
        { id: "postgresql", label: "PostgreSQL", subLabel: "relational", icon: Database },
        { id: "redis", label: "Redis", subLabel: "cache_cluster", icon: Layers },
        { id: "pinecone", label: "Pinecone", subLabel: "vector_db", icon: Hexagon },
      ],
      right: [
        { id: "mongodb", label: "MongoDB", subLabel: "document_store", icon: Leaf },
        { id: "clickhouse", label: "ClickHouse", subLabel: "olap_analytics", icon: BarChart3 },
        { id: "aws-s3", label: "AWS S3", subLabel: "object_storage", icon: HardDrive },
      ],
    },
    {
      key: "external",
      label: "External & AI Services",
      shortLabel: "AI & Ext",
      icon: Cloud,
      count: 10,
      left: [
        { id: "openai", label: "OpenAI", subLabel: "llm_inference", icon: Cpu },
        { id: "anthropic", label: "Anthropic", subLabel: "claude_api", icon: Asterisk },
        { id: "stripe", label: "Stripe", subLabel: "payment_gateway", icon: CreditCard },
        { id: "twilio", label: "Twilio", subLabel: "sms_notifications", icon: MessageSquare },
        { id: "sendgrid", label: "SendGrid", subLabel: "transactional_email", icon: Send },
      ],
      right: [
        { id: "gcp-ai", label: "Google Cloud AI", subLabel: "vertex_ml", icon: Brain },
        { id: "auth0", label: "Auth0", subLabel: "identity_provider", icon: Shield },
        { id: "datadog", label: "Datadog", subLabel: "observability", icon: Activity },
        { id: "sentry", label: "Sentry", subLabel: "error_tracking", icon: Bug },
        { id: "github-api", label: "GitHub API", subLabel: "webhook_sync", icon: GitBranch },
      ],
    },
    {
      key: "platform",
      label: "Platform & Infrastructure",
      shortLabel: "Platform",
      icon: Server,
      count: 5,
      left: [
        { id: "eks", label: "Kubernetes (EKS)", subLabel: "orchestration", icon: Boxes },
        { id: "terraform", label: "Terraform", subLabel: "iac_provisioning", icon: Blocks },
        { id: "aws-iam", label: "AWS IAM", subLabel: "access_control", icon: KeyRound },
      ],
      right: [
        { id: "prometheus", label: "Prometheus & Grafana", subLabel: "monitoring", icon: LineChart },
        { id: "cloudflare-waf", label: "Cloudflare WAF", subLabel: "edge_security", icon: ShieldCheck },
      ],
    },
  ],
};

function buildBezierPath(sx, sy, tx, ty) {
  const dx = tx - sx;
  return `M ${sx} ${sy} C ${sx + dx * 0.54} ${sy}, ${tx - dx * 0.46} ${ty}, ${tx} ${ty}`;
}

function computeLayout() {
  const layoutSections = [];
  const spineSegments = [];
  let cursorY = ROOT_Y + ROOT_H + 48;
  let prevSpineY = ROOT_Y + ROOT_H;

  ARCHITECTURE_DATA.sections.forEach((section, sIdx) => {
    const maxCount = Math.max(section.left.length, section.right.length, 1);
    const sectionHeight = (maxCount - 1) * ROW_STEP + LEAF_H;
    const hubCenterY = cursorY + sectionHeight / 2;
    const hubTopY = hubCenterY - HUB_H / 2;
    const hubBottomY = hubCenterY + HUB_H / 2;

    spineSegments.push({
      id: `spine-${sIdx}`,
      sectionIndex: sIdx,
      y1: prevSpineY,
      y2: hubTopY,
    });
    prevSpineY = hubBottomY;

    const placeSide = (items, side) => {
      const totalH = (items.length - 1) * ROW_STEP + LEAF_H;
      const startY = hubCenterY - totalH / 2;
      return items.map((item, idx) => {
        const y = startY + idx * ROW_STEP;
        const centerY = y + LEAF_H / 2;
        const x = side === "left" ? LEFT_LEAF_EDGE - LEAF_W : RIGHT_LEAF_EDGE;
        const sx = side === "left" ? CX - HUB_W / 2 : CX + HUB_W / 2;
        const tx = side === "left" ? LEFT_LEAF_EDGE + 2 : RIGHT_LEAF_EDGE - 2;
        return {
          ...item,
          side,
          x,
          y,
          centerY,
          edgeIndex: idx,
          path: buildBezierPath(sx, hubCenterY, tx, centerY),
        };
      });
    };

    layoutSections.push({
      ...section,
      index: sIdx,
      hubX: CX - HUB_W / 2,
      hubY: hubTopY,
      hubCenterY,
      leftNodes: placeSide(section.left, "left"),
      rightNodes: placeSide(section.right, "right"),
    });

    cursorY += sectionHeight + SECTION_GAP;
  });

  return {
    sections: layoutSections,
    spineSegments,
    canvasHeight: cursorY - SECTION_GAP + 44,
  };
}

const ArchitectureGraphPreview = () => {
  const uid = useId().replace(/:/g, "");
  const viewportRef = useRef(null);
  const [viewport, setViewport] = useState({ width: 640, height: 500 });
  const [activeIndex, setActiveIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const [isInView, setIsInView] = useState(true);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(() => {
    if (typeof window === "undefined" || !window.matchMedia) return false;
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  });

  const { sections, spineSegments, canvasHeight } = useMemo(() => computeLayout(), []);

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return undefined;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onChange = (event) => setPrefersReducedMotion(event.matches);
    setPrefersReducedMotion(mq.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return undefined;

    const updateSize = (width, height) => {
      if (width > 0 && height > 0) {
        setViewport((prev) =>
          Math.abs(prev.width - width) < 1 && Math.abs(prev.height - height) < 1
            ? prev
            : { width, height }
        );
      }
    };

    const rect = el.getBoundingClientRect();
    updateSize(rect.width, rect.height);

    let ro;
    if (typeof ResizeObserver !== "undefined") {
      ro = new ResizeObserver((entries) => {
        const box = entries[0]?.contentRect;
        if (box) updateSize(box.width, box.height);
      });
      ro.observe(el);
    }

    let io;
    if (typeof IntersectionObserver !== "undefined") {
      io = new IntersectionObserver(
        (entries) => setIsInView(Boolean(entries[0]?.isIntersecting)),
        { threshold: 0.1 }
      );
      io.observe(el);
    }

    return () => {
      ro?.disconnect();
      io?.disconnect();
    };
  }, []);

  const shouldCycle = !prefersReducedMotion && !isPaused && !isHovered && isInView;

  useEffect(() => {
    if (!shouldCycle) return undefined;
    const id = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % sections.length);
    }, CYCLE_MS);
    return () => window.clearInterval(id);
  }, [shouldCycle, sections.length]);

  const activeSection = sections[activeIndex];
  const scale = Math.max(0.42, Math.min(0.95, (viewport.width - 12) / CANVAS_W));
  const scaledHeight = canvasHeight * scale;
  const maxNegativePan = Math.min(0, viewport.height - scaledHeight - 36);
  const targetPanY =
    activeIndex === 0
      ? 24
      : Math.max(maxNegativePan, Math.min(24, viewport.height * 0.46 - activeSection.hubCenterY * scale));

  const markerInactiveId = `${uid}-arrow-dim`;
  const markerActiveId = `${uid}-arrow-bright`;

  return (
    <div
      ref={viewportRef}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      className={`ag-viewport ${isPaused ? "ag-paused " : ""}relative w-full h-full min-h-[400px] sm:min-h-[460px] lg:min-h-[500px] bg-[#070709] rounded-[1.35rem] overflow-hidden select-none`}
      role="region"
      aria-label="Interactive repository architecture graph preview"
    >
      {/* Subtle architectural grid (flat, zero blur) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[linear-gradient(rgba(255,255,255,0.036)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.036)_1px,transparent_1px)] bg-[size:32px_32px]"
      />

      {/* Top flat sheen hairline matching analytics preview */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-8 top-0 z-20 h-px bg-[linear-gradient(90deg,transparent,rgba(255,255,255,0.22),transparent)]"
      />

      {/* Top/Bottom/Side black vignette fades so graph dissolves cleanly into flat frame */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-10 bg-[linear-gradient(to_bottom,#070709_0%,transparent_12%,transparent_80%,#070709_100%)]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-10 bg-[linear-gradient(to_right,rgba(7,7,9,0.68)_0%,transparent_7%,transparent_93%,rgba(7,7,9,0.68)_100%)]"
      />

      {/* Minimal flat monochrome top HUD */}
      <div className="absolute top-3.5 left-3.5 right-3.5 z-20 flex items-center justify-between gap-2 pointer-events-none">
        <div className="pointer-events-auto inline-flex items-center gap-2 rounded-full bg-[#111216] border border-white/[0.1] px-3 py-1 min-w-0">
          <span
            aria-hidden="true"
            className={`w-1.5 h-1.5 rounded-full bg-white shrink-0 ${
              shouldCycle ? "ag-live-dot" : "opacity-55"
            }`}
          />
          <span className="text-[11px] font-medium tracking-tight text-white font-display shrink-0">
            Architecture Graph
          </span>
          <span className="hidden sm:inline-block h-3 w-px bg-white/[0.12] shrink-0" aria-hidden="true" />
          <span className="hidden sm:inline text-[10px] font-mono text-zinc-400 truncate">
            {activeSection.label}
          </span>
        </div>

        <div className="pointer-events-auto inline-flex items-center gap-1.5 rounded-full bg-[#111216] border border-white/[0.1] pl-2.5 pr-1 py-1 shrink-0">
          <span className="text-[10px] font-mono tabular-nums text-white">
            {String(activeIndex + 1).padStart(2, "0")}
            <span className="text-zinc-500"> / {String(sections.length).padStart(2, "0")}</span>
          </span>
          {!prefersReducedMotion && (
            <button
              type="button"
              onClick={() => setIsPaused((p) => !p)}
              aria-pressed={isPaused}
              aria-label={isPaused ? "Resume architecture flow animation" : "Pause architecture flow animation"}
              className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-white/[0.08] text-zinc-200 hover:bg-white/[0.16] hover:text-white transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white/60"
            >
              {isPaused ? <Play className="w-2.5 h-2.5 ml-0.5" /> : <Pause className="w-2.5 h-2.5" />}
            </button>
          )}
        </div>
      </div>

      {/* Smoothly panning & scaling architecture canvas */}
      <div
        className="ag-camera absolute left-1/2 top-0"
        style={{
          width: CANVAS_W,
          height: canvasHeight,
          transformOrigin: "top center",
          transform: `translate3d(-50%, ${targetPanY}px, 0) scale(${scale})`,
        }}
      >
        {/* SVG Edges Layer (vertical spine + curved dashed Bezier arrows + traveling packets) */}
        <svg
          width={CANVAS_W}
          height={canvasHeight}
          viewBox={`0 0 ${CANVAS_W} ${canvasHeight}`}
          className="absolute inset-0 pointer-events-none overflow-visible"
          aria-hidden="true"
        >
          <defs>
            <marker
              id={markerInactiveId}
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="6.5"
              markerHeight="6.5"
              orient="auto"
            >
              <path d="M 1 1.5 L 8.5 5 L 1 8.5 z" fill="rgba(255,255,255,0.42)" />
            </marker>
            <marker
              id={markerActiveId}
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="7"
              markerHeight="7"
              orient="auto"
            >
              <path d="M 1 1.5 L 8.5 5 L 1 8.5 z" fill="#ffffff" />
            </marker>
          </defs>

          {/* Vertical central spine */}
          {spineSegments.map((seg) => {
            const isLit = seg.sectionIndex <= activeIndex;
            const isCurrent = seg.sectionIndex === activeIndex;
            return (
              <g key={seg.id}>
                <line
                  x1={CX}
                  y1={seg.y1}
                  x2={CX}
                  y2={seg.y2}
                  stroke={isLit ? "rgba(255,255,255,0.52)" : "rgba(255,255,255,0.16)"}
                  strokeWidth={isLit ? 1.8 : 1.4}
                  className="ag-edge-transition"
                />
                {isLit && (
                  <path
                    d={`M ${CX} ${seg.y1} L ${CX} ${seg.y2}`}
                    fill="none"
                    stroke="#ffffff"
                    strokeWidth={isCurrent ? 2.4 : 1.8}
                    strokeLinecap="round"
                    pathLength={100}
                    strokeDasharray="24 120"
                    className={isCurrent ? "ag-spine-pulse-fast" : "ag-spine-pulse"}
                    style={{ animationDelay: `${seg.sectionIndex * 0.14}s` }}
                  />
                )}
              </g>
            );
          })}

          {/* Curved dashed branching edges */}
          {sections.map((section) => {
            const isActive = section.index === activeIndex;
            const allNodes = [...section.leftNodes, ...section.rightNodes];
            return (
              <g key={`edges-${section.key}`}>
                {allNodes.map((node) => {
                  const delay = `${(node.edgeIndex * 0.16 + (node.side === "right" ? 0.08 : 0)).toFixed(2)}s`;
                  return (
                    <g key={`edge-${node.id}`}>
                      <path
                        d={node.path}
                        fill="none"
                        stroke={isActive ? "rgba(255,255,255,0.78)" : "rgba(255,255,255,0.2)"}
                        strokeWidth={isActive ? 1.7 : 1.25}
                        strokeDasharray="4.5 4.5"
                        strokeLinecap="round"
                        markerEnd={`url(#${isActive ? markerActiveId : markerInactiveId})`}
                        className={`ag-edge-transition ${isActive ? "ag-dash-flow" : ""}`}
                      />
                      {isActive && (
                        <path
                          d={node.path}
                          fill="none"
                          stroke="#ffffff"
                          strokeWidth={2.2}
                          strokeLinecap="round"
                          pathLength={100}
                          strokeDasharray="16 120"
                          className="ag-packet-trace"
                          style={{ animationDelay: delay }}
                        />
                      )}
                    </g>
                  );
                })}
              </g>
            );
          })}
        </svg>

        {/* Root Node (crisp flat solid white badge) */}
        <div
          style={{
            left: CX - ROOT_W / 2,
            top: ROOT_Y,
            width: ROOT_W,
            height: ROOT_H,
          }}
          className="absolute rounded-2xl bg-white text-[#09090b] flex flex-col items-center justify-center px-4 text-center"
        >
          <span className="text-[9.5px] font-mono font-semibold uppercase tracking-[0.2em] text-zinc-500 leading-none">
            Architecture
          </span>
          <span className="mt-1 inline-flex items-center gap-1.5 text-[14.5px] font-bold tracking-tight text-[#09090b] leading-none whitespace-nowrap">
            <GitBranch className="w-3.5 h-3.5 text-[#09090b] shrink-0" strokeWidth={2.2} />
            {ARCHITECTURE_DATA.projectName}
          </span>
        </div>

        {/* Hubs & Leaf Nodes */}
        {sections.map((section) => {
          const HubIcon = section.icon;
          const isActive = section.index === activeIndex;
          const isNear = Math.abs(section.index - activeIndex) === 1;
          const leafNodes = [...section.leftNodes, ...section.rightNodes];

          return (
            <React.Fragment key={section.key}>
              {/* Center Hub Pill */}
              <button
                type="button"
                onClick={() => setActiveIndex(section.index)}
                onMouseEnter={() => setActiveIndex(section.index)}
                onFocus={() => setActiveIndex(section.index)}
                style={{
                  left: section.hubX,
                  top: section.hubY,
                  width: HUB_W,
                  height: HUB_H,
                }}
                className={`ag-node absolute rounded-2xl px-3.5 flex items-center justify-between gap-2 cursor-pointer text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70 ${
                  isActive
                    ? "bg-white text-[#09090b] scale-[1.02]"
                    : isNear
                    ? "bg-[#111216] text-zinc-100 border border-white/[0.11] opacity-85"
                    : "bg-[#0b0c10] text-zinc-300 border border-white/[0.06] opacity-45"
                }`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <span
                    className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 transition-colors duration-300 ${
                      isActive ? "bg-[#09090b]/[0.08] text-[#09090b]" : "bg-white/[0.07] text-zinc-300"
                    }`}
                  >
                    <HubIcon className="w-3.5 h-3.5" strokeWidth={1.9} />
                  </span>
                  <span className="text-[12px] font-semibold tracking-tight truncate">
                    {section.label}
                  </span>
                </span>
                <span
                  className={`text-[10.5px] font-mono font-semibold tabular-nums px-1.5 py-0.5 rounded-md shrink-0 transition-colors duration-300 ${
                    isActive ? "bg-[#09090b] text-white" : "bg-white/[0.07] text-zinc-400"
                  }`}
                >
                  {section.count}
                </span>
              </button>

              {/* Left & Right Leaf Cards */}
              {leafNodes.map((node) => {
                const LeafIcon = node.icon;
                return (
                  <div
                    key={node.id}
                    onClick={() => setActiveIndex(section.index)}
                    style={{
                      left: node.x,
                      top: node.y,
                      width: LEAF_W,
                      height: LEAF_H,
                      transitionDelay: isActive ? `${node.edgeIndex * 30}ms` : "0ms",
                    }}
                    className={`ag-node absolute rounded-xl px-2.5 flex items-center justify-between gap-2 cursor-pointer ${
                      isActive
                        ? "bg-[#111216] text-white border border-white/[0.24] hover:border-white/50 hover:bg-[#171920] opacity-100"
                        : isNear
                        ? "bg-[#0a0b0e] text-zinc-200 border border-white/[0.08] hover:border-white/[0.18] opacity-65"
                        : "bg-[#090a0d] text-zinc-400 border border-white/[0.05] opacity-35"
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`w-6 h-6 rounded-md flex items-center justify-center shrink-0 transition-colors duration-300 ${
                          isActive ? "bg-white text-[#09090b]" : "bg-white/[0.05] text-zinc-500"
                        }`}
                      >
                        <LeafIcon className="w-3.5 h-3.5" strokeWidth={1.85} />
                      </span>
                      <div className="min-w-0">
                        <div className="text-[11.5px] font-medium text-white truncate leading-tight">
                          {node.label}
                        </div>
                        <div className="text-[9.5px] text-zinc-500 truncate leading-tight mt-0.5 font-mono">
                          {node.subLabel}
                        </div>
                      </div>
                    </div>
                    <ArrowUpRight
                      className={`w-3 h-3 shrink-0 transition-colors duration-300 ${
                        isActive ? "text-white" : "text-zinc-700"
                      }`}
                    />
                  </div>
                );
              })}
            </React.Fragment>
          );
        })}
      </div>

      {/* Bottom interactive layer selector rail + crisp flat step progress */}
      <div className="absolute bottom-3 left-3 right-3 z-20 flex flex-col items-center gap-1.5 pointer-events-none">
        <div className="flex items-center gap-1 w-[180px]" aria-hidden="true">
          {sections.map((section) => {
            const reached = section.index <= activeIndex;
            const current = section.index === activeIndex;
            return (
              <span
                key={`prog-${section.key}`}
                className={`h-[2px] flex-1 rounded-full transition-colors duration-300 ${
                  current ? "bg-white" : reached ? "bg-white/40" : "bg-white/[0.12]"
                }`}
              />
            );
          })}
        </div>
        <div
          className="pointer-events-auto flex items-center gap-1 rounded-full bg-[#111216] border border-white/[0.1] p-1 max-w-full overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          role="tablist"
          aria-label="Architecture layers"
        >
          {sections.map((section) => {
            const selected = section.index === activeIndex;
            return (
              <button
                key={`tab-${section.key}`}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setActiveIndex(section.index)}
                className={`shrink-0 rounded-full px-2.5 py-1 text-[10.5px] font-medium tracking-tight transition-colors duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white/60 ${
                  selected
                    ? "bg-white text-[#09090b] font-semibold"
                    : "text-zinc-400 hover:text-white hover:bg-white/[0.06]"
                }`}
              >
                {section.shortLabel}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export default ArchitectureGraphPreview;
