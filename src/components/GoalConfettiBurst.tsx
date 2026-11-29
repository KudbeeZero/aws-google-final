import React, { useMemo } from "react";

interface GoalConfettiBurstProps {
  active: boolean;
  burstKey: number;
}

interface ConfettiSpec {
  id: number;
  leftPct: number;
  width: number;
  height: number;
  color: string;
  driftPx: number;
  dropPx: number;
  rotDeg: number;
  delaySec: number;
  durationSec: number;
  isCircle: boolean;
}

const CONFETTI_COLORS = [
  "#FF9900", // AWS Amber
  "#FBBF24", // Warm Gold
  "#10B981", // Emerald Success
  "#3B82F6", // Cloud Sky Blue
  "#F43F5E", // Celebratory Coral
  "#34D399", // Mint Highlight
];

/**
 * Lightweight GPU-composited CSS-keyframe confetti burst.
 * Animates strictly transform + opacity and respects prefers-reduced-motion.
 */
export const GoalConfettiBurst: React.FC<GoalConfettiBurstProps> = ({ active, burstKey }) => {
  const pieces = useMemo<ConfettiSpec[]>(() => {
    // Deterministic pseudo-random distribution so particles fan cleanly across mobile & desktop widths
    return Array.from({ length: 34 }, (_, i) => {
      const seed = (i * 37 + burstKey * 17) % 100;
      const spread = (i / 33) * 92 + 4;
      const jitter = ((seed % 7) - 3) * 1.1;
      const leftPct = Math.max(2, Math.min(98, spread + jitter));
      const isCircle = i % 5 === 0;
      const width = isCircle ? 7 : 6 + (seed % 5);
      const height = isCircle ? 7 : 10 + (seed % 7);
      const driftPx = ((seed % 11) - 5) * 16;
      const dropPx = 260 + (seed % 9) * 32;
      const rotDeg = (i % 2 === 0 ? 1 : -1) * (320 + (seed % 7) * 65);
      const delaySec = ((i * 7 + burstKey * 3) % 14) * 0.032;
      const durationSec = 1.75 + (seed % 7) * 0.14;

      return {
        id: i,
        leftPct,
        width,
        height,
        color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
        driftPx,
        dropPx,
        rotDeg,
        delaySec,
        durationSec,
        isCircle,
      };
    });
  }, [burstKey]);

  if (!active) return null;

  return (
    <div
      key={burstKey}
      aria-hidden="true"
      className="fixed inset-x-0 top-0 h-[72dvh] pointer-events-none z-50 overflow-hidden select-none"
    >
      {pieces.map((p) => (
        <span
          key={p.id}
          className="confetti-piece"
          style={
            {
              left: `${p.leftPct}%`,
              width: `${p.width}px`,
              height: `${p.height}px`,
              backgroundColor: p.color,
              borderRadius: p.isCircle ? "9999px" : "2px",
              "--confetti-drift": `${p.driftPx}px`,
              "--confetti-drop": `${p.dropPx}px`,
              "--confetti-rot": `${p.rotDeg}deg`,
              "--confetti-delay": `${p.delaySec.toFixed(2)}s`,
              "--confetti-duration": `${p.durationSec.toFixed(2)}s`,
            } as React.CSSProperties
          }
        />
      ))}
    </div>
  );
};
