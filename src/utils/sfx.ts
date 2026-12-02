// Sound grammar (Phase G3): one short, consistent cue per game event, plus a master mute.
// Cues are synthesized with Web Audio (no asset downloads). Each cue also fires the matching
// haptic (Capacitor Haptics on iOS, Vibration API elsewhere) without a second tone.
import { triggerHaptic, HapticStyle } from "./haptics";

export type Cue = "correct" | "wrong" | "combo" | "levelUp" | "star" | "finish" | "tap";

const KEY = "cm_sfx_v1";
type Prefs = { on: boolean; volume: number };

let prefs: Prefs | null = null;
const listeners = new Set<(p: Prefs) => void>();
let ctx: AudioContext | null = null;

function load(): Prefs {
  if (prefs) return prefs;
  try {
    const raw = typeof localStorage !== "undefined" ? localStorage.getItem(KEY) : null;
    const p = raw ? JSON.parse(raw) : null;
    prefs = { on: p?.on !== false, volume: typeof p?.volume === "number" ? Math.min(1, Math.max(0, p.volume)) : 0.7 };
  } catch {
    prefs = { on: true, volume: 0.7 };
  }
  return prefs;
}

function save(next: Prefs) {
  prefs = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // storage unavailable: the choice holds for this session
  }
  listeners.forEach((fn) => fn(next));
}

export const getSfxEnabled = () => load().on;
export const getSfxVolume = () => load().volume;
export const setSfxEnabled = (on: boolean) => save({ ...load(), on });
export const setSfxVolume = (volume: number) => save({ ...load(), volume: Math.min(1, Math.max(0, volume)) });
export const subscribeSfx = (fn: (p: Prefs) => void) => {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
};

function audio(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!ctx) {
    const C = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (C) ctx = new C();
  }
  if (ctx && ctx.state === "suspended") ctx.resume().catch(() => {});
  return ctx;
}

/** One enveloped note. `at` is seconds from now. */
function note(c: AudioContext, freq: number, at: number, dur: number, peak: number, type: OscillatorType = "sine") {
  const t = c.currentTime + at;
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(gain);
  gain.connect(c.destination);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

// Pentatonic ladder so a rising combo always sounds consonant.
const LADDER = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51];

const HAPTIC: Record<Cue, HapticStyle> = {
  correct: "success",
  wrong: "error",
  combo: "medium",
  levelUp: "success",
  star: "light",
  finish: "success",
  tap: "light",
};

/**
 * Play a cue. `step` raises the pitch for `combo` and `star` (combo count or star number).
 * Sound respects the mute and volume; the haptic respects the separate haptics setting.
 */
export function playCue(cue: Cue, step = 0): void {
  triggerHaptic(HAPTIC[cue], false);
  const p = load();
  if (!p.on || p.volume <= 0) return;
  const reduce = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  const c = audio();
  if (!c) return;
  const v = p.volume * (reduce ? 0.6 : 1);
  try {
    switch (cue) {
      case "correct":
        note(c, 659.25, 0, 0.16, 0.12 * v);
        note(c, 987.77, 0.07, 0.2, 0.1 * v);
        break;
      case "wrong":
        note(c, 220, 0, 0.22, 0.12 * v, "triangle");
        note(c, 164.81, 0.09, 0.26, 0.1 * v, "triangle");
        break;
      case "combo": {
        const i = Math.min(LADDER.length - 1, Math.max(0, step - 3));
        note(c, LADDER[i], 0, 0.14, 0.11 * v);
        note(c, LADDER[i] * 1.5, 0.05, 0.18, 0.08 * v);
        break;
      }
      case "levelUp":
        [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => note(c, f, i * 0.09, 0.28, 0.12 * v));
        break;
      case "star": {
        const f = LADDER[Math.min(LADDER.length - 1, 2 + step)];
        note(c, f, 0, 0.3, 0.12 * v);
        note(c, f * 2, 0.04, 0.22, 0.05 * v);
        break;
      }
      case "finish":
        [392, 523.25, 659.25, 783.99, 1046.5].forEach((f, i) => note(c, f, i * 0.07, 0.34, 0.1 * v));
        break;
      case "tap":
        note(c, 760, 0, 0.05, 0.05 * v);
        break;
    }
  } catch {
    // autoplay restrictions or a closed context: silently skip the sound
  }
}
