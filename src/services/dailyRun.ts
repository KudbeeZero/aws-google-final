// Daily Run (Phase G2): a ~5 minute mixed run of trap questions and flashcards with a combo multiplier.
// Pure logic lives here so it can be unit tested; the UI is src/components/DailyRun.tsx.
import type { Flashcard, TrickQuestion } from "../types";
import { FORECAST_MIN_EVIDENCE } from "./readinessService";

export const RUN_SIZE = 10;
export const DAILY_RUN_KEY = "cm_daily_run_v1";

export type RunItem =
  | { kind: "trap"; id: string; question: TrickQuestion }
  | { kind: "card"; id: string; card: Flashcard };

export interface DailyRunRecord {
  date: string; // local YYYY-MM-DD
  themeBonusPaid?: boolean; // the once-a-day theme bonus has been paid
  runsToday: number;
  bestCorrect: number;
  lastCorrect: number;
  lastTotal: number;
}

const localDate = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/**
 * A theme per calendar day so the run is never the same two days in a row. The rotation is deterministic (the day number
 * modulo the theme count): nothing is random and tomorrow's theme can be shown today.
 */
export interface DailyTheme {
  id: string;
  title: string;
  blurb: string;
  domainId?: string; // focus one exam domain
  mix: "mixed" | "traps" | "cards";
}

export const DAILY_THEMES: DailyTheme[] = [
  { id: "mixed", title: "Mixed Review", blurb: "A bit of everything, your weak spots first.", mix: "mixed" },
  { id: "security", title: "Security Day", blurb: "Shared responsibility, IAM and compliance.", domainId: "security-compliance", mix: "mixed" },
  { id: "traps", title: "Trap Hunt", blurb: "Ten look-alike scenarios. Spot the distractor.", mix: "traps" },
  { id: "services", title: "Services Day", blurb: "Pick the right AWS service for the job.", domainId: "cloud-technology", mix: "mixed" },
  { id: "cards", title: "Flashcard Sprint", blurb: "Fast recall, ten cards.", mix: "cards" },
  { id: "billing", title: "Billing Day", blurb: "Pricing models, support plans and cost tools.", domainId: "billing-pricing", mix: "mixed" },
  { id: "concepts", title: "Cloud Concepts Day", blurb: "Cloud value, the pillars and global infrastructure.", domainId: "cloud-concepts", mix: "mixed" },
];

/** Whole local calendar days since 1970-01-01 for the given date. */
export function dayNumber(d = new Date()): number {
  return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000);
}

export function themeFor(d = new Date()): DailyTheme {
  return DAILY_THEMES[dayNumber(d) % DAILY_THEMES.length];
}

export function tomorrowsTheme(d = new Date()): DailyTheme {
  const next = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1);
  return themeFor(next);
}

/** Fixed, shown before the run: score at least this many out of ten on the theme run for the bonus (once per day). */
export const THEME_BONUS_XP = 25;
export const THEME_BONUS_MIN_CORRECT = 7;

/** The forecast counts distinct answered questions and cards, so repeats add nothing toward it. */
export function isCalibrating(studyHistory: Record<string, unknown>, quizHistory: Record<string, boolean>): boolean {
  return Object.values(studyHistory).filter(Boolean).length + Object.keys(quizHistory).length < FORECAST_MIN_EVIDENCE;
}

/** Small seeded PRNG so a run is stable while it is open but differs run to run. */
function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function shuffle<T>(arr: T[], rand: () => number): T[] {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * Half trap questions (missed first, then unanswered, then mastered) and half flashcards
 * (marked for review first, then unseen, then known), interleaved so the pace keeps changing.
 */
export function buildRunQueue(
  flashcards: Flashcard[],
  studyHistory: Record<string, "known" | "review" | null>,
  quizHistory: Record<string, boolean>,
  trapQuestions: TrickQuestion[],
  seed: number = Date.now(),
  size: number = RUN_SIZE,
  options: { calibrating?: boolean; theme?: DailyTheme } = {}
): RunItem[] {
  const rand = rng(seed);
  const theme = options.theme;
  const trapTarget = theme?.mix === "traps" ? size : theme?.mix === "cards" ? 0 : Math.ceil(size / 2);
  const cardTarget = size - trapTarget;
  // While the forecast is calibrating, unseen items come before missed ones: repeating the same misses adds no evidence.
  const calibrating = !!options.calibrating;

  const bucket = <T,>(items: T[], rank: (t: T) => number) =>
    [0, 1, 2].flatMap((r) => shuffle(items.filter((i) => rank(i) === r), rand));
  // Themed days put the focus domain first and top up from the rest so a run is always full.
  const focus = <T extends { domainId: string }>(items: T[], rank: (t: T) => number) => {
    if (!theme?.domainId) return bucket(items, rank);
    return [...bucket(items.filter((i) => i.domainId === theme.domainId), rank), ...bucket(items.filter((i) => i.domainId !== theme.domainId), rank)];
  };

  const trapRank = (q: TrickQuestion) => {
    const missed = quizHistory[q.id] === false;
    const unseen = quizHistory[q.id] === undefined;
    return calibrating ? (unseen ? 0 : missed ? 1 : 2) : missed ? 0 : unseen ? 1 : 2;
  };
  const cardRank = (c: Flashcard) => {
    const review = studyHistory[c.id] === "review";
    const unseen = !studyHistory[c.id];
    return calibrating ? (unseen ? 0 : review ? 1 : 2) : review ? 0 : unseen ? 1 : 2;
  };
  const traps = focus(trapQuestions, trapRank).slice(0, trapTarget);
  const cards = focus(flashcards, cardRank).slice(0, cardTarget);

  const out: RunItem[] = [];
  const max = Math.max(traps.length, cards.length);
  for (let i = 0; i < max; i++) {
    if (traps[i]) out.push({ kind: "trap", id: traps[i].id, question: traps[i] });
    if (cards[i]) out.push({ kind: "card", id: cards[i].id, card: cards[i] });
  }
  return out;
}

/** 1x until a 3-streak, then 1.5x, 2x at 5 and 3x at 8. */
export function comboMultiplier(combo: number): number {
  if (combo >= 8) return 3;
  if (combo >= 5) return 2;
  if (combo >= 3) return 1.5;
  return 1;
}

export const BASE_XP = 10;

/** XP for a correct answer given the combo reached by that answer; 0 for a miss. */
export function xpForAnswer(correct: boolean, comboAfter: number): number {
  return correct ? Math.round(BASE_XP * comboMultiplier(comboAfter)) : 0;
}

export function starsFor(correct: number, total: number): 0 | 1 | 2 | 3 {
  if (total === 0 || correct === 0) return 0;
  const pct = correct / total;
  if (pct >= 0.9) return 3;
  if (pct >= 0.7) return 2;
  return 1;
}

export function readDailyRun(): DailyRunRecord {
  const empty: DailyRunRecord = { date: localDate(), runsToday: 0, bestCorrect: 0, lastCorrect: 0, lastTotal: 0 };
  try {
    const raw = localStorage.getItem(DAILY_RUN_KEY);
    if (!raw) return empty;
    const parsed = JSON.parse(raw) as DailyRunRecord;
    return parsed.date === empty.date ? parsed : empty;
  } catch {
    return empty;
  }
}

export function recordDailyRun(correct: number, total: number, themeBonusPaid = false): DailyRunRecord {
  const prev = readDailyRun();
  const next: DailyRunRecord = {
    date: prev.date,
    themeBonusPaid: prev.themeBonusPaid || themeBonusPaid,
    runsToday: prev.runsToday + 1,
    bestCorrect: Math.max(prev.bestCorrect, correct),
    lastCorrect: correct,
    lastTotal: total,
  };
  try {
    localStorage.setItem(DAILY_RUN_KEY, JSON.stringify(next));
  } catch {
    // storage unavailable: the run still counts for this session
  }
  return next;
}
