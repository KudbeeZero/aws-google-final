// Shared motion presets (Phase G1). Springs animate transform/opacity only, so they stay on the GPU.
import { useReducedMotion } from "motion/react";

export const SPRING_SOFT = { type: "spring", stiffness: 220, damping: 26, mass: 0.9 } as const;
export const SPRING_SNAPPY = { type: "spring", stiffness: 420, damping: 30, mass: 0.7 } as const;
export const SPRING_REWARD = { type: "spring", stiffness: 300, damping: 14, mass: 0.8 } as const;

/** Enter/exit variants for stacked cards; collapses to a plain fade when the user prefers reduced motion. */
export function useCardMotion() {
  const reduce = useReducedMotion();
  return reduce
    ? { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 }, transition: { duration: 0.01 } }
    : {
        initial: { opacity: 0, y: 18, scale: 0.98 },
        animate: { opacity: 1, y: 0, scale: 1 },
        exit: { opacity: 0, y: -12, scale: 0.98 },
        transition: SPRING_SOFT,
      };
}
