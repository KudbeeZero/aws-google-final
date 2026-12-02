// Daily Run (Phase G2): a ~5 minute mixed run of trap questions and flashcards with a combo multiplier.
// Pure logic lives here so it can be unit tested; the UI is src/components/DailyRun.tsx.
import type { Flashcard, TrickQuestion } from "../types";

export const RUN_SIZE = 10;
export const DAILY_RUN_KEY = "cm_daily_run_v1";

export type RunItem =
  | { kind: "trap"; id: string; question: TrickQuestion }
  | { kind: "card"; id: string; card: Flashcard };

export interface DailyRunRecord {
  date: string; // local YYYY-MM-DD
  runsToday: number;
  bestCorrect: number;
  lastCorrect: number;
  lastTotal: number;
}

const localDate = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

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
  size: number = RUN_SIZE
): RunItem[] {
  const rand = rng(seed);
  const trapTarget = Math.ceil(size / 2);
  const cardTarget = size - trapTarget;

  const bucket = <T,>(items: T[], rank: (t: T) => number) =>
    [0, 1, 2].flatMap((r) => shuffle(items.filter((i) => rank(i) === r), rand));

  const traps = bucket(trapQuestions, (q) => (quizHistory[q.id] === false ? 0 : quizHistory[q.id] === undefined ? 1 : 2)).slice(0, trapTarget);
  const cards = bucket(flashcards, (c) => (studyHistory[c.id] === "review" ? 0 : !studyHistory[c.id] ? 1 : 2)).slice(0, cardTarget);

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

export function recordDailyRun(correct: number, total: number): DailyRunRecord {
  const prev = readDailyRun();
  const next: DailyRunRecord = {
    date: prev.date,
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
