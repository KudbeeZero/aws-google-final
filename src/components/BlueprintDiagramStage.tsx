import React, { useMemo, useState, useEffect } from "react";
import {
  Headphones,
  Lock,
  Unlock,
  Play,
  Compass,
  ChevronLeft,
  ChevronRight,
  Radio,
  ShieldCheck,
  Cpu,
  Database,
  Globe,
  Coins,
  Activity,
} from "lucide-react";
import {
  BlueprintChapter,
  BlueprintDiagramNode,
  BlueprintVisualCue,
} from "../data/blueprintChapters";
import { triggerHaptic } from "../utils/haptics";

interface BlueprintDiagramStageProps {
  chapter: BlueprintChapter;
  isChapterAudioActive: boolean;
  isChapterAudioPlaying: boolean;
  activeSegmentIndex: number;
  exploredNodeIds: string[];
  onExploreNode: (compositeNodeId: string) => void;
  onSeekToSegment: (segmentIndex: number) => void;
  onStartChapterAudioAtSegment: (segmentIndex: number) => void;
  externalHighlightedCueIndex?: number | null;
}

const NODE_WIDTH = 152;
const NODE_HEIGHT = 68;

function getCategoryMeta(category: BlueprintDiagramNode["category"]) {
  switch (category) {
    case "edge":
      return { tag: "EDGE / CDN", accent: "#0284C7", Icon: Globe };
    case "security":
      return { tag: "SECURITY", accent: "#059669", Icon: ShieldCheck };
    case "storage":
      return { tag: "STORAGE", accent: "#7C3AED", Icon: Database };
    case "governance":
      return { tag: "GOVERNANCE", accent: "#475569", Icon: Activity };
    case "economics":
      return { tag: "FINOPS", accent: "#D97706", Icon: Coins };
    case "compute":
    default:
      return { tag: "COMPUTE", accent: "#EA580C", Icon: Cpu };
  }
}

export const BlueprintDiagramStage: React.FC<BlueprintDiagramStageProps> = ({
  chapter,
  isChapterAudioActive,
  isChapterAudioPlaying,
  activeSegmentIndex,
  exploredNodeIds,
  onExploreNode,
  onSeekToSegment,
  onStartChapterAudioAtSegment,
  externalHighlightedCueIndex = null,
}) => {
  const [autoFollowAudio, setAutoFollowAudio] = useState<boolean>(true);
  const [manualCueIndex, setManualCueIndex] = useState<number>(0);
  const [selectedNodeId, setSelectedNodeId] = useState<string>(
    chapter.nodes[0]?.id || ""
  );

  // Reset stage focus when switching chapters
  useEffect(() => {
    setManualCueIndex(0);
    setSelectedNodeId(chapter.nodes[0]?.id || "");
  }, [chapter.id, chapter.nodes]);

  // Sync manual cue if chapter-specific interactive controls adjust stage
  useEffect(() => {
    if (
      typeof externalHighlightedCueIndex === "number" &&
      externalHighlightedCueIndex >= 0 &&
      externalHighlightedCueIndex < chapter.visualCues.length
    ) {
      setManualCueIndex(externalHighlightedCueIndex);
      const targetCue = chapter.visualCues[externalHighlightedCueIndex];
      if (targetCue?.nodeIds[0]) {
        setSelectedNodeId(targetCue.nodeIds[0]);
      }
    }
  }, [externalHighlightedCueIndex, chapter.visualCues]);

  // Compute cue driven by live audio playback segment
  const audioDrivenCueIndex = useMemo(() => {
    if (!isChapterAudioActive || activeSegmentIndex < 0) return -1;
    const matchIdx = chapter.visualCues.findIndex((cue) =>
      cue.segmentIndices.includes(activeSegmentIndex)
    );
    return matchIdx >= 0 ? matchIdx : 0;
  }, [isChapterAudioActive, activeSegmentIndex, chapter.visualCues]);

  const isAudioSynced =
    autoFollowAudio && isChapterAudioActive && audioDrivenCueIndex >= 0;

  const activeCueIndex = isAudioSynced ? audioDrivenCueIndex : manualCueIndex;
  const activeCue: BlueprintVisualCue | undefined =
    chapter.visualCues[activeCueIndex] || chapter.visualCues[0];

  const activeNodeIds = useMemo(() => {
    const ids = new Set<string>(activeCue?.nodeIds || []);
    if (!isAudioSynced && selectedNodeId) {
      ids.add(selectedNodeId);
    }
    return ids;
  }, [activeCue, isAudioSynced, selectedNodeId]);

  const activeEdgeIds = useMemo(
    () => new Set<string>(activeCue?.edgeIds || []),
    [activeCue]
  );

  // Keep inspected node synced when Auto-Follow Audio transitions cues
  const inspectedNode: BlueprintDiagramNode | undefined = useMemo(() => {
    if (isAudioSynced && activeCue?.nodeIds[0]) {
      const cueNode = chapter.nodes.find((n) => n.id === activeCue.nodeIds[0]);
      if (cueNode) return cueNode;
    }
    return (
      chapter.nodes.find((n) => n.id === selectedNodeId) || chapter.nodes[0]
    );
  }, [isAudioSynced, activeCue, chapter.nodes, selectedNodeId]);

  // Track explored nodes automatically when clicking or stepping
  const handleNodeClick = (node: BlueprintDiagramNode) => {
    triggerHaptic("light");
    setSelectedNodeId(node.id);
    onExploreNode(`${chapter.id}:${node.id}`);

    const cueIdxForNode = chapter.visualCues.findIndex((c) =>
      c.nodeIds.includes(node.id)
    );
    if (cueIdxForNode >= 0) {
      setManualCueIndex(cueIdxForNode);
    }

    if (isChapterAudioActive) {
      onSeekToSegment(node.segmentIndex);
    }
  };

  const handleStepCue = (delta: number) => {
    triggerHaptic("light");
    const nextIdx =
      (activeCueIndex + delta + chapter.visualCues.length) %
      chapter.visualCues.length;
    setManualCueIndex(nextIdx);
    const nextCue = chapter.visualCues[nextIdx];
    if (nextCue?.nodeIds[0]) {
      setSelectedNodeId(nextCue.nodeIds[0]);
      onExploreNode(`${chapter.id}:${nextCue.nodeIds[0]}`);
    }
    if (isChapterAudioActive && nextCue?.segmentIndices[0] !== undefined) {
      onSeekToSegment(nextCue.segmentIndices[0]);
    }
  };

  const nodeMap = useMemo(() => {
    const map = new Map<string, BlueprintDiagramNode>();
    chapter.nodes.forEach((n) => map.set(n.id, n));
    return map;
  }, [chapter.nodes]);

  const exploredInChapter = chapter.nodes.filter((n) =>
    exploredNodeIds.includes(`${chapter.id}:${n.id}`)
  ).length;

  return (
    <section
      aria-label={`${chapter.diagramTitle} interactive blueprint diagram`}
      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 overflow-hidden"
    >
      {/* Diagram Stage Header */}
      <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-wrap items-center justify-between gap-2.5">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            <span className="text-sky-600 dark:text-sky-400 font-bold uppercase tracking-wider">
              Interactive Visual Blueprint
            </span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">
              {exploredInChapter}/{chapter.nodes.length} Nodes Inspected
            </span>
            {isAudioSynced && isChapterAudioPlaying && (
              <>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400 font-bold">
                  <Radio className="w-3 h-3" />
                  Live Audio Sync
                </span>
              </>
            )}
          </div>
          <h4 className="text-sm font-bold text-slate-900 dark:text-white truncate mt-0.5">
            {chapter.diagramTitle}
          </h4>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              triggerHaptic("light");
              setAutoFollowAudio((v) => !v);
            }}
            className={`min-h-[36px] px-3 py-1.5 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
              autoFollowAudio
                ? "bg-amber-500/15 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300 border-amber-500/40"
                : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700"
            }`}
            title="Automatically highlight diagram nodes as chapter audio narrates"
          >
            {autoFollowAudio ? (
              <Unlock className="w-3.5 h-3.5 text-[#FF9900]" />
            ) : (
              <Lock className="w-3.5 h-3.5" />
            )}
            <span>{autoFollowAudio ? "Sync Lock: On" : "Sync Lock: Off"}</span>
          </button>
        </div>
      </div>

      {/* SVG Architectural Drafting Canvas */}
      <div className="relative bg-slate-50 dark:bg-slate-950 p-2 sm:p-3">
        <svg
          viewBox="0 0 760 305"
          className="w-full h-auto max-h-[300px] select-none"
          role="img"
          aria-label={chapter.diagramTitle}
        >
          <defs>
            <pattern
              id={`bp-grid-${chapter.id}`}
              width="24"
              height="24"
              patternUnits="userSpaceOnUse"
            >
              <path
                d="M 24 0 L 0 0 0 24"
                fill="none"
                stroke="currentColor"
                className="text-slate-200/70 dark:text-slate-800/70"
                strokeWidth="0.75"
              />
            </pattern>

            <marker
              id={`arrow-idle-${chapter.id}`}
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#64748B" />
            </marker>

            <marker
              id={`arrow-active-${chapter.id}`}
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="7"
              markerHeight="7"
              orient="auto-start-reverse"
            >
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#FF9900" />
            </marker>
          </defs>

          {/* Architectural Grid Surface */}
          <rect
            x="0"
            y="0"
            width="760"
            height="305"
            rx="10"
            fill={`url(#bp-grid-${chapter.id})`}
          />

          {/* Connecting Flow Edges */}
          {chapter.edges.map((edge) => {
            const fromNode = nodeMap.get(edge.from);
            const toNode = nodeMap.get(edge.to);
            if (!fromNode || !toNode) return null;

            const isEdgeActive = activeEdgeIds.has(edge.id);
            const dx = toNode.x - fromNode.x;
            const dy = toNode.y - fromNode.y;
            const len = Math.max(1, Math.hypot(dx, dy));
            const ux = dx / len;
            const uy = dy / len;

            const startX = fromNode.x + ux * (NODE_WIDTH * 0.44);
            const startY = fromNode.y + uy * (NODE_HEIGHT * 0.44);
            const endX = toNode.x - ux * (NODE_WIDTH * 0.48);
            const endY = toNode.y - uy * (NODE_HEIGHT * 0.48);

            const midX = (startX + endX) / 2;
            const midY = (startY + endY) / 2;

            return (
              <g key={edge.id}>
                <line
                  x1={startX}
                  y1={startY}
                  x2={endX}
                  y2={endY}
                  stroke={isEdgeActive ? "#FF9900" : "#94A3B8"}
                  strokeWidth={isEdgeActive ? 2.75 : 1.5}
                  strokeDasharray={isEdgeActive ? "6 4" : undefined}
                  strokeOpacity={isEdgeActive ? 1 : 0.6}
                  markerEnd={
                    isEdgeActive
                      ? `url(#arrow-active-${chapter.id})`
                      : `url(#arrow-idle-${chapter.id})`
                  }
                />
                {isEdgeActive && isChapterAudioPlaying && (
                  <circle r="4" fill="#FF9900">
                    <animateMotion
                      dur="1.6s"
                      repeatCount="indefinite"
                      path={`M ${startX} ${startY} L ${endX} ${endY}`}
                    />
                  </circle>
                )}
                <g transform={`translate(${midX}, ${midY - 9})`}>
                  <rect
                    x="-54"
                    y="-9"
                    width="108"
                    height="18"
                    rx="4"
                    className={
                      isEdgeActive
                        ? "fill-amber-50 dark:fill-amber-950 stroke-amber-400"
                        : "fill-white/95 dark:fill-slate-900/95 stroke-slate-200 dark:stroke-slate-700"
                    }
                    strokeWidth="1"
                  />
                  <text
                    textAnchor="middle"
                    dominantBaseline="central"
                    fontSize="9.5"
                    fontWeight="700"
                    className={
                      isEdgeActive
                        ? "fill-amber-800 dark:fill-amber-300"
                        : "fill-slate-600 dark:fill-slate-300"
                    }
                  >
                    {edge.label}
                  </text>
                </g>
              </g>
            );
          })}

          {/* Interactive Service Nodes */}
          {chapter.nodes.map((node) => {
            const isHighlighted = activeNodeIds.has(node.id);
            const isSelected = inspectedNode?.id === node.id;
            const isExplored = exploredNodeIds.includes(`${chapter.id}:${node.id}`);
            const meta = getCategoryMeta(node.category);

            const boxX = node.x - NODE_WIDTH / 2;
            const boxY = node.y - NODE_HEIGHT / 2;

            return (
              <g
                key={node.id}
                transform={`translate(${boxX}, ${boxY})`}
                onClick={() => handleNodeClick(node)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    handleNodeClick(node);
                  }
                }}
                role="button"
                tabIndex={0}
                aria-pressed={isSelected}
                aria-label={`${node.label}: ${node.shortRole}`}
                className="cursor-pointer focus:outline-none"
              >
                {/* Active Narration Halo */}
                {isHighlighted && (
                  <rect
                    x="-4"
                    y="-4"
                    width={NODE_WIDTH + 8}
                    height={NODE_HEIGHT + 8}
                    rx="13"
                    fill="none"
                    stroke="#FF9900"
                    strokeWidth="2"
                    strokeOpacity="0.85"
                  />
                )}

                <rect
                  x="0"
                  y="0"
                  width={NODE_WIDTH}
                  height={NODE_HEIGHT}
                  rx="10"
                  className={
                    isHighlighted
                      ? "fill-slate-900 dark:fill-slate-800"
                      : isSelected
                      ? "fill-white dark:fill-slate-900"
                      : "fill-white dark:fill-slate-900"
                  }
                  stroke={
                    isHighlighted
                      ? "#FF9900"
                      : isSelected
                      ? "#0284C7"
                      : "#CBD5E1"
                  }
                  strokeWidth={isHighlighted || isSelected ? 2 : 1.25}
                />

                {/* Top Category + State Strip */}
                <text
                  x="11"
                  y="17"
                  fontSize="8.5"
                  fontWeight="800"
                  letterSpacing="0.06em"
                  fill={isHighlighted ? "#FBBF24" : meta.accent}
                >
                  {isHighlighted && isChapterAudioPlaying
                    ? "● NARRATING"
                    : meta.tag}
                </text>

                {isExplored && (
                  <text
                    x={NODE_WIDTH - 10}
                    y="17"
                    textAnchor="end"
                    fontSize="8.5"
                    fontWeight="700"
                    fill={isHighlighted ? "#34D399" : "#059669"}
                  >
                    ✓
                  </text>
                )}

                {/* Node Title */}
                <text
                  x="11"
                  y="36"
                  fontSize="11.5"
                  fontWeight="800"
                  className={
                    isHighlighted
                      ? "fill-white"
                      : "fill-slate-900 dark:fill-slate-100"
                  }
                >
                  {node.label.length > 20
                    ? `${node.label.slice(0, 19)}…`
                    : node.label}
                </text>

                {/* Node Short Role */}
                <text
                  x="11"
                  y="54"
                  fontSize="9.8"
                  fontWeight="600"
                  className={
                    isHighlighted
                      ? "fill-slate-300"
                      : "fill-slate-500 dark:fill-slate-400"
                  }
                >
                  {node.shortRole}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Synced Visual Story Cue Bar */}
      {activeCue && (
        <div className="px-4 py-2.5 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
              <span className="text-amber-600 dark:text-amber-400 font-mono tabular-nums">
                Cue {activeCueIndex + 1}/{chapter.visualCues.length}
              </span>
              <span aria-hidden="true" className="text-slate-400">
                ·
              </span>
              <span className="text-slate-900 dark:text-white">
                {activeCue.label}
              </span>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 leading-snug">
              {activeCue.summary}
            </p>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => handleStepCue(-1)}
              className="min-h-[36px] px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold border border-slate-200 dark:border-slate-700 cursor-pointer flex items-center gap-1"
              aria-label="Previous diagram cue"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              <span>Prev</span>
            </button>
            <button
              type="button"
              onClick={() => handleStepCue(1)}
              className="min-h-[36px] px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold border border-slate-200 dark:border-slate-700 cursor-pointer flex items-center gap-1"
              aria-label="Next diagram cue"
            >
              <span>Next</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Selected Node Exam Rule Inspector */}
      {inspectedNode && (
        <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-950/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-white">
              <Compass className="w-3.5 h-3.5 text-sky-500 shrink-0" />
              <span>{inspectedNode.label}</span>
              <span aria-hidden="true" className="text-slate-400">
                ·
              </span>
              <span className="text-slate-500 dark:text-slate-400 font-medium">
                {inspectedNode.pillarNote}
              </span>
            </div>
            <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
              <strong className="font-bold text-slate-900 dark:text-white">
                Exam Rule:{" "}
              </strong>
              {inspectedNode.examRule}
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              triggerHaptic("light");
              onExploreNode(`${chapter.id}:${inspectedNode.id}`);
              if (isChapterAudioActive) {
                onSeekToSegment(inspectedNode.segmentIndex);
              } else {
                onStartChapterAudioAtSegment(inspectedNode.segmentIndex);
              }
            }}
            className="min-h-[40px] px-3.5 py-2 rounded-lg bg-slate-900 dark:bg-amber-500 hover:bg-slate-800 dark:hover:bg-amber-400 text-white dark:text-slate-950 text-xs font-bold flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors whitespace-nowrap"
          >
            {isChapterAudioActive ? (
              <>
                <Headphones className="w-3.5 h-3.5" />
                <span>Jump Audio Here</span>
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5" />
                <span>Play From Here</span>
              </>
            )}
          </button>
        </div>
      )}
    </section>
  );
};
