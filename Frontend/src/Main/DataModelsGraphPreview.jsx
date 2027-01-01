import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import { ArrowLeft, ArrowUpRight, Pause, Play, Table } from "lucide-react";

const CANVAS_W = 656;
const CANVAS_H = 400;
const CY = CANVAS_H / 2;

const LEFT_X = 12;
const SIDE_W = 166;
const SIDE_H = 48;
const GAP = 42;
const CENTER_W = 216;
const CENTER_H = 216;
const ROW_STEP = 58;

const LEFT_OUT_X = LEFT_X + SIDE_W; // 178
const CENTER_X = LEFT_OUT_X + GAP; // 220
const CENTER_OUT_X = CENTER_X + CENTER_W; // 436
const RIGHT_X = CENTER_OUT_X + GAP; // 478

const EDGE_STEP_MS = 1250;

const MODELS = {
  EvidenceSubmission: {
    name: "EvidenceSubmission",
    shortLabel: "EvidenceSubmission",
    fieldCount: 22,
    inCount: 2,
    outCount: 6,
    fields: [
      { name: "issueId", type: "→ Issue", targetIdx: 0 },
      { name: "contractId", type: "→ VerificationCo…", targetIdx: 1 },
      { name: "contractVersion", type: "Number", targetIdx: null },
      { name: "submittedBy", type: "→ Users", targetIdx: 2 },
      { name: "repositoryId", type: "→ Repository", targetIdx: 3 },
      { name: "artifacts", type: "Array", targetIdx: 4 },
    ],
    incoming: [
      { id: "in-issue-activity", name: "IssueActivity", subLabel: "metadata.submissionId →", targetModel: null },
      { id: "in-verif-result", name: "VerificationResult", subLabel: "submissionId →", targetModel: "VerificationResult" },
    ],
    outgoing: [
      { id: "out-issue", name: "Issue", subLabel: "via issueId", targetModel: "Issue" },
      { id: "out-contract", name: "VerificationContract", subLabel: "via contractId", targetModel: null },
      { id: "out-users", name: "Users", subLabel: "via submittedBy", targetModel: null },
      { id: "out-repo-1", name: "Repository", subLabel: "via repositoryId", targetModel: "Repository" },
      { id: "out-repo-2", name: "Repository", subLabel: "via artifacts.repositoryId", targetModel: "Repository" },
      { id: "out-verif-result", name: "VerificationResult", subLabel: "via verificationResultId", targetModel: "VerificationResult" },
    ],
  },
  Issue: {
    name: "Issue",
    shortLabel: "Issue",
    fieldCount: 18,
    inCount: 4,
    outCount: 3,
    fields: [
      { name: "projectId", type: "→ Project", targetIdx: 0 },
      { name: "assigneeId", type: "→ Users", targetIdx: 1 },
      { name: "repositoryId", type: "→ Repository", targetIdx: 2 },
      { name: "title", type: "String", targetIdx: null },
      { name: "status", type: "String", targetIdx: null },
      { name: "priority", type: "Number", targetIdx: null },
    ],
    incoming: [
      { id: "i-in-evidence", name: "EvidenceSubmission", subLabel: "issueId →", targetModel: "EvidenceSubmission" },
      { id: "i-in-activity", name: "IssueActivity", subLabel: "issueId →", targetModel: null },
      { id: "i-in-contract", name: "VerificationContract", subLabel: "issueId →", targetModel: null },
      { id: "i-in-result", name: "VerificationResult", subLabel: "issueId →", targetModel: "VerificationResult" },
    ],
    outgoing: [
      { id: "i-out-project", name: "Project", subLabel: "via projectId", targetModel: null },
      { id: "i-out-users", name: "Users", subLabel: "via assigneeId", targetModel: null },
      { id: "i-out-repo", name: "Repository", subLabel: "via repositoryId", targetModel: "Repository" },
    ],
  },
  VerificationResult: {
    name: "VerificationResult",
    shortLabel: "VerificationResult",
    fieldCount: 14,
    inCount: 1,
    outCount: 3,
    fields: [
      { name: "submissionId", type: "→ EvidenceSub…", targetIdx: 0 },
      { name: "issueId", type: "→ Issue", targetIdx: 1 },
      { name: "contractId", type: "→ VerificationCo…", targetIdx: 2 },
      { name: "verdict", type: "String", targetIdx: null },
      { name: "confidence", type: "Number", targetIdx: null },
      { name: "checkedAt", type: "Date", targetIdx: null },
    ],
    incoming: [
      { id: "v-in-evidence", name: "EvidenceSubmission", subLabel: "verificationResultId →", targetModel: "EvidenceSubmission" },
    ],
    outgoing: [
      { id: "v-out-evidence", name: "EvidenceSubmission", subLabel: "via submissionId", targetModel: "EvidenceSubmission" },
      { id: "v-out-issue", name: "Issue", subLabel: "via issueId", targetModel: "Issue" },
      { id: "v-out-contract", name: "VerificationContract", subLabel: "via contractId", targetModel: null },
    ],
  },
  Repository: {
    name: "Repository",
    shortLabel: "Repository",
    fieldCount: 16,
    inCount: 3,
    outCount: 2,
    fields: [
      { name: "ownerId", type: "→ Users", targetIdx: 0 },
      { name: "projectId", type: "→ Project", targetIdx: 1 },
      { name: "fullName", type: "String", targetIdx: null },
      { name: "defaultBranch", type: "String", targetIdx: null },
      { name: "visibility", type: "String", targetIdx: null },
      { name: "lastSyncedAt", type: "Date", targetIdx: null },
    ],
    incoming: [
      { id: "r-in-evidence-1", name: "EvidenceSubmission", subLabel: "repositoryId →", targetModel: "EvidenceSubmission" },
      { id: "r-in-evidence-2", name: "EvidenceSubmission", subLabel: "artifacts.repositoryId →", targetModel: "EvidenceSubmission" },
      { id: "r-in-issue", name: "Issue", subLabel: "repositoryId →", targetModel: "Issue" },
    ],
    outgoing: [
      { id: "r-out-users", name: "Users", subLabel: "via ownerId", targetModel: null },
      { id: "r-out-project", name: "Project", subLabel: "via projectId", targetModel: null },
    ],
  },
};

const MODEL_ORDER = ["EvidenceSubmission", "Issue", "VerificationResult", "Repository"];

function buildBezier(sx, sy, tx, ty) {
  const dx = tx - sx;
  return `M ${sx} ${sy} C ${sx + dx * 0.52} ${sy}, ${tx - dx * 0.48} ${ty}, ${tx} ${ty}`;
}

function layoutModel(model) {
  const inTotalH = (model.incoming.length - 1) * ROW_STEP + SIDE_H;
  const inStartY = CY - inTotalH / 2;
  const incomingNodes = model.incoming.map((item, idx) => {
    const y = inStartY + idx * ROW_STEP;
    const midY = y + SIDE_H / 2;
    return {
      ...item,
      x: LEFT_X,
      y,
      idx,
      path: buildBezier(LEFT_OUT_X, midY, CENTER_X - 2, CY),
    };
  });

  const outTotalH = (model.outgoing.length - 1) * ROW_STEP + SIDE_H;
  const outStartY = CY - outTotalH / 2;
  const outgoingNodes = model.outgoing.map((item, idx) => {
    const y = outStartY + idx * ROW_STEP;
    const midY = y + SIDE_H / 2;
    return {
      ...item,
      x: RIGHT_X,
      y,
      idx,
      path: buildBezier(CENTER_OUT_X, CY, RIGHT_X - 2, midY),
    };
  });

  return { incomingNodes, outgoingNodes };
}

const DataModelsGraphPreview = () => {
  const uid = useId().replace(/:/g, "");
  const viewportRef = useRef(null);
  const [viewport, setViewport] = useState({ width: 640, height: 500 });
  const [activeModelKey, setActiveModelKey] = useState("EvidenceSubmission");
  const [activeEdgeIdx, setActiveEdgeIdx] = useState(0);
  const [hoveredEdgeIdx, setHoveredEdgeIdx] = useState(null);
  const [isPaused, setIsPaused] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const [isInView, setIsInView] = useState(true);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(() => {
    if (typeof window === "undefined" || !window.matchMedia) return false;
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  });

  const model = MODELS[activeModelKey];
  const { incomingNodes, outgoingNodes } = useMemo(() => layoutModel(model), [model]);
  const highlightedIdx = hoveredEdgeIdx !== null ? hoveredEdgeIdx : activeEdgeIdx;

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
    const id = window.setTimeout(() => {
      if (activeEdgeIdx + 1 < model.outgoing.length) {
        setActiveEdgeIdx(activeEdgeIdx + 1);
      } else {
        const nextModelIdx = (MODEL_ORDER.indexOf(activeModelKey) + 1) % MODEL_ORDER.length;
        setActiveModelKey(MODEL_ORDER[nextModelIdx]);
        setActiveEdgeIdx(0);
      }
    }, EDGE_STEP_MS);
    return () => window.clearTimeout(id);
  }, [shouldCycle, activeModelKey, activeEdgeIdx, model.outgoing.length]);

  const selectModel = (key) => {
    if (!MODELS[key]) return;
    setActiveModelKey(key);
    setActiveEdgeIdx(0);
    setHoveredEdgeIdx(null);
  };

  const scale = Math.max(
    0.45,
    Math.min(1.02, Math.min((viewport.width - 12) / CANVAS_W, (viewport.height - 92) / CANVAS_H))
  );

  const arrowInId = `${uid}-dm-in`;
  const arrowDimId = `${uid}-dm-dim`;
  const arrowBrightId = `${uid}-dm-bright`;
  const hiddenFieldCount = Math.max(0, model.fieldCount - model.fields.length);
  const activeOutgoing = outgoingNodes[highlightedIdx] || outgoingNodes[0];

  return (
    <div
      ref={viewportRef}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => {
        setIsHovered(false);
        setHoveredEdgeIdx(null);
      }}
      className={`dm-viewport ${isPaused ? "dm-paused " : ""}relative w-full h-full min-h-[400px] sm:min-h-[460px] lg:min-h-[500px] bg-[#070709] rounded-[1.35rem] overflow-hidden select-none flex items-center justify-center`}
      role="region"
      aria-label="Interactive data models relation graph preview"
    >
      {/* Subtle monochrome dot grid matching analytics preview (zero blur) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(rgba(255,255,255,0.065)_1px,transparent_1px)] bg-[size:22px_22px]"
      />

      {/* Top flat sheen hairline matching analytics preview */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-8 top-0 z-20 h-px bg-[linear-gradient(90deg,transparent,rgba(255,255,255,0.22),transparent)]"
      />

      {/* Edge vignettes so graph dissolves cleanly into flat frame */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-10 bg-[linear-gradient(to_bottom,#070709_0%,transparent_12%,transparent_84%,#070709_100%)]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-10 bg-[linear-gradient(to_right,rgba(7,7,9,0.52)_0%,transparent_4%,transparent_96%,rgba(7,7,9,0.52)_100%)]"
      />

      {/* Flat monochrome top HUD with live relation readout */}
      <div className="absolute top-3.5 left-3.5 right-3.5 z-20 flex items-center justify-between gap-2 pointer-events-none">
        <div className="pointer-events-auto inline-flex items-center gap-1.5 rounded-full bg-[#111216] border border-white/[0.1] px-1.5 py-1 max-w-[74%]">
          <button
            type="button"
            onClick={() => selectModel("EvidenceSubmission")}
            disabled={activeModelKey === "EvidenceSubmission"}
            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-medium transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white/60 ${
              activeModelKey === "EvidenceSubmission"
                ? "text-zinc-500 cursor-default"
                : "bg-white/[0.08] text-zinc-200 hover:bg-white hover:text-[#09090b] cursor-pointer"
            }`}
          >
            <ArrowLeft className="w-3 h-3" />
            <span className="hidden sm:inline">All Models</span>
          </button>
          <span className="text-[11px] font-semibold tracking-tight text-white truncate px-0.5">
            {model.name}
          </span>
          {activeOutgoing && (
            <span className="hidden md:inline-flex items-center gap-1 rounded-full bg-white/[0.07] px-2 py-0.5 text-[9.5px] font-mono text-zinc-300 truncate shrink-0">
              {activeOutgoing.subLabel} → <span className="text-white">{activeOutgoing.name}</span>
            </span>
          )}
        </div>

        <div className="pointer-events-auto inline-flex items-center gap-1.5 rounded-full bg-[#111216] border border-white/[0.1] pl-2.5 pr-1 py-1 shrink-0">
          <span
            aria-hidden="true"
            className={`w-1.5 h-1.5 rounded-full bg-white ${shouldCycle ? "dm-live-dot" : "opacity-55"}`}
          />
          <span className="text-[10px] font-mono tabular-nums text-zinc-400 hidden sm:inline">
            {model.inCount} in · {model.outCount} out
          </span>
          {!prefersReducedMotion && (
            <button
              type="button"
              onClick={() => setIsPaused((p) => !p)}
              aria-pressed={isPaused}
              aria-label={isPaused ? "Resume data models graph animation" : "Pause data models graph animation"}
              className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-white/[0.08] text-zinc-200 hover:bg-white/[0.16] hover:text-white transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white/60"
            >
              {isPaused ? <Play className="w-2.5 h-2.5 ml-0.5" /> : <Pause className="w-2.5 h-2.5" />}
            </button>
          )}
        </div>
      </div>

      {/* Responsive Ego-Graph Stage */}
      <motion.div
        key={activeModelKey}
        initial={prefersReducedMotion ? false : { opacity: 0.72, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.34, ease: [0.22, 1, 0.36, 1] }}
        className="dm-stage relative shrink-0"
        style={{
          width: CANVAS_W,
          height: CANVAS_H,
          scale,
          transformOrigin: "center center",
        }}
      >
        {/* SVG Edges Layer */}
        <svg
          width={CANVAS_W}
          height={CANVAS_H}
          viewBox={`0 0 ${CANVAS_W} ${CANVAS_H}`}
          className="absolute inset-0 pointer-events-none overflow-visible"
          aria-hidden="true"
        >
          <defs>
            <marker
              id={arrowInId}
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto"
            >
              <path d="M 1 1.5 L 8.5 5 L 1 8.5 z" fill="rgba(255,255,255,0.42)" />
            </marker>
            <marker
              id={arrowDimId}
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto"
            >
              <path d="M 1 1.5 L 8.5 5 L 1 8.5 z" fill="rgba(255,255,255,0.48)" />
            </marker>
            <marker
              id={arrowBrightId}
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="6.8"
              markerHeight="6.8"
              orient="auto"
            >
              <path d="M 1 1.5 L 8.5 5 L 1 8.5 z" fill="#ffffff" />
            </marker>
          </defs>

          {/* Incoming edges (Left -> Center) */}
          {incomingNodes.map((node) => (
            <g key={`e-${node.id}`}>
              <path
                d={node.path}
                fill="none"
                stroke="rgba(255,255,255,0.28)"
                strokeWidth={1.35}
                strokeDasharray="4.5 4.5"
                strokeLinecap="round"
                markerEnd={`url(#${arrowInId})`}
                className="dm-dash-in"
              />
              <path
                d={node.path}
                fill="none"
                stroke="rgba(255,255,255,0.68)"
                strokeWidth={1.7}
                strokeLinecap="round"
                pathLength={100}
                strokeDasharray="16 120"
                className="dm-packet-in"
                style={{ animationDelay: `${(node.idx * 0.55).toFixed(2)}s` }}
              />
            </g>
          ))}

          {/* Outgoing edges (Center -> Right) */}
          {outgoingNodes.map((node) => {
            const isActive = node.idx === highlightedIdx;
            return (
              <g key={`e-${node.id}`}>
                <path
                  d={node.path}
                  fill="none"
                  stroke={isActive ? "#ffffff" : "rgba(255,255,255,0.34)"}
                  strokeWidth={isActive ? 1.85 : 1.35}
                  strokeDasharray="4.5 4.5"
                  strokeLinecap="round"
                  markerEnd={`url(#${isActive ? arrowBrightId : arrowDimId})`}
                  className={`dm-edge-transition ${isActive ? "dm-dash-out-active" : "dm-dash-out-idle"}`}
                />
                {isActive && (
                  <path
                    d={node.path}
                    fill="none"
                    stroke="#ffffff"
                    strokeWidth={2.35}
                    strokeLinecap="round"
                    pathLength={100}
                    strokeDasharray="18 120"
                    className="dm-packet-out"
                  />
                )}
              </g>
            );
          })}
        </svg>

        {/* Left Incoming Entity Nodes */}
        {incomingNodes.map((node) => {
          const clickable = Boolean(node.targetModel);
          const Tag = clickable ? "button" : "div";
          return (
            <Tag
              key={node.id}
              type={clickable ? "button" : undefined}
              onClick={clickable ? () => selectModel(node.targetModel) : undefined}
              style={{ left: node.x, top: node.y, width: SIDE_W, height: SIDE_H }}
              className={`dm-node absolute rounded-xl px-2.5 flex items-center justify-between gap-1.5 text-left bg-[#0c0d11] border border-white/[0.08] ${
                clickable
                  ? "cursor-pointer hover:bg-[#15171d] hover:border-white/25 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white/60"
                  : "cursor-default"
              }`}
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 min-w-0">
                  <Table className="w-3 h-3 text-zinc-500 shrink-0" strokeWidth={1.75} />
                  <span className="text-[11px] font-semibold text-zinc-200 truncate leading-tight">
                    {node.name}
                  </span>
                </div>
                <div className="text-[8.5px] font-mono text-zinc-500 truncate leading-tight mt-0.5">
                  {node.subLabel}
                </div>
              </div>
              <ArrowUpRight className="w-3 h-3 text-zinc-600 shrink-0" />
            </Tag>
          );
        })}

        {/* Center Focused Entity Card (flat crisp white accent header matching analytics preview) */}
        <div
          style={{
            left: CENTER_X,
            top: CY - CENTER_H / 2,
            width: CENTER_W,
            minHeight: CENTER_H,
          }}
          className="absolute rounded-xl bg-[#0e1015] text-white border border-white/[0.28] px-3 py-2.5 flex flex-col overflow-hidden"
        >
          <div className="flex items-center justify-between gap-1.5 min-w-0">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="w-5 h-5 rounded-md bg-white text-[#09090b] flex items-center justify-center shrink-0">
                <Table className="w-3 h-3" strokeWidth={2.1} />
              </span>
              <span className="text-[11.5px] font-semibold text-white truncate tracking-tight">
                {model.name}
              </span>
            </div>
            <span className="text-[8.5px] font-mono tabular-nums rounded bg-white/[0.08] px-1.5 py-0.5 text-zinc-300 shrink-0">
              {model.fieldCount}
            </span>
          </div>
          <div className="text-[9px] font-mono tabular-nums text-zinc-500 mt-1">
            {model.outCount}→ out · ←{model.inCount} in
          </div>

          <div className="mt-2 pt-2 border-t border-white/[0.08] space-y-0.5">
            {model.fields.map((field) => {
              const isFieldLit = field.targetIdx !== null && field.targetIdx === highlightedIdx;
              return (
                <div
                  key={field.name}
                  onMouseEnter={
                    field.targetIdx !== null ? () => setHoveredEdgeIdx(field.targetIdx) : undefined
                  }
                  onMouseLeave={
                    field.targetIdx !== null ? () => setHoveredEdgeIdx(null) : undefined
                  }
                  className={`dm-field-row flex items-center justify-between gap-2 rounded-md px-1.5 py-[3px] text-[9.5px] font-mono transition-colors duration-200 ${
                    isFieldLit
                      ? "bg-white text-[#09090b] font-semibold"
                      : field.targetIdx !== null
                      ? "bg-transparent text-zinc-200 cursor-pointer hover:bg-white/[0.06]"
                      : "bg-transparent text-zinc-400"
                  }`}
                >
                  <span className="truncate">{field.name}</span>
                  <span
                    className={`truncate shrink-0 max-w-[92px] ${
                      isFieldLit ? "text-[#09090b]/80" : "text-zinc-500"
                    }`}
                  >
                    {field.type}
                  </span>
                </div>
              );
            })}
            {hiddenFieldCount > 0 && (
              <div className="px-1.5 pt-1 text-[8.5px] text-zinc-500 font-mono">
                +{hiddenFieldCount} more fields
              </div>
            )}
          </div>
        </div>

        {/* Right Outgoing Entity Nodes */}
        {outgoingNodes.map((node) => {
          const isActive = node.idx === highlightedIdx;
          const clickable = Boolean(node.targetModel);
          const Tag = clickable ? "button" : "div";
          return (
            <Tag
              key={node.id}
              type={clickable ? "button" : undefined}
              onClick={clickable ? () => selectModel(node.targetModel) : undefined}
              onMouseEnter={() => setHoveredEdgeIdx(node.idx)}
              onMouseLeave={() => setHoveredEdgeIdx(null)}
              style={{ left: node.x, top: node.y, width: SIDE_W, height: SIDE_H }}
              className={`dm-node absolute rounded-xl px-2.5 flex items-center justify-between gap-1.5 text-left transition-colors duration-200 ${
                isActive
                  ? "bg-white text-[#09090b] border border-white"
                  : "bg-[#0c0d11] text-zinc-200 border border-white/[0.08] opacity-75"
              } ${
                clickable
                  ? "cursor-pointer hover:border-white/50 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white/60"
                  : "cursor-default"
              }`}
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 min-w-0">
                  <Table
                    className={`w-3 h-3 shrink-0 transition-colors duration-200 ${
                      isActive ? "text-[#09090b]" : "text-zinc-500"
                    }`}
                    strokeWidth={isActive ? 2.1 : 1.75}
                  />
                  <span
                    className={`text-[11px] font-semibold truncate leading-tight ${
                      isActive ? "text-[#09090b]" : "text-white"
                    }`}
                  >
                    {node.name}
                  </span>
                </div>
                <div
                  className={`text-[8.5px] font-mono truncate leading-tight mt-0.5 ${
                    isActive ? "text-[#09090b]/70" : "text-zinc-400"
                  }`}
                >
                  {node.subLabel}
                </div>
              </div>
              <ArrowUpRight
                className={`w-3 h-3 shrink-0 transition-colors duration-200 ${
                  isActive ? "text-[#09090b]" : "text-zinc-600"
                }`}
              />
            </Tag>
          );
        })}
      </motion.div>

      {/* Bottom model selector rail matching analytics preview */}
      <div className="absolute bottom-3 left-3 right-3 z-20 flex flex-col items-center gap-1.5 pointer-events-none">
        <div className="flex items-center gap-1 w-[140px]" aria-hidden="true">
          {MODEL_ORDER.map((key) => {
            const current = key === activeModelKey;
            return (
              <span
                key={`dm-prog-${key}`}
                className={`h-[2px] flex-1 rounded-full transition-colors duration-300 ${
                  current ? "bg-white" : "bg-white/[0.14]"
                }`}
              />
            );
          })}
        </div>
        <div
          className="pointer-events-auto flex items-center gap-1 rounded-full bg-[#111216] border border-white/[0.1] p-1 max-w-full overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          role="tablist"
          aria-label="Focused data model"
        >
          {MODEL_ORDER.map((key) => {
            const selected = key === activeModelKey;
            return (
              <button
                key={`dm-tab-${key}`}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => selectModel(key)}
                className={`shrink-0 rounded-full px-2.5 py-1 text-[10.5px] font-medium tracking-tight transition-colors duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white/60 ${
                  selected
                    ? "bg-white text-[#09090b] font-semibold"
                    : "text-zinc-400 hover:text-white hover:bg-white/[0.06]"
                }`}
              >
                {MODELS[key].shortLabel}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export default DataModelsGraphPreview;
