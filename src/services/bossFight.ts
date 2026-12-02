// Domain Boss Fights (Phase G5): one boss per CLF-C02 domain. Pure logic lives here so it can be tested;
// the UI is src/components/BossFight.tsx.
//
// Honesty rules: a boss is damaged only by a correct answer to a real question (the answer is also recorded in
// the learner's quiz history, so readiness moves only through genuine evidence), and the rewards are fixed and
// shown before the fight. There is no randomness in damage or loot.
import type { TrickQuestion } from "../types";

export const BOSS_KEY = "cm_boss_v1";
export const BOSS_MAX_HP = 100;
export const PLAYER_HEARTS = 3;
export const BASE_DAMAGE = 20;
export const MAX_STREAK_BONUS = 15;
export const FIRST_DEFEAT_XP = 150;

export interface BossDef {
  domainId: string;
  name: string;
  title: string;
  blurb: string;
  accent: string; // tailwind text colour class for the emblem
}

export const BOSSES: BossDef[] = [
  { domainId: "cloud-concepts", name: "The Legacy Monolith", title: "Cloud Concepts", blurb: "Guards the basics: value of the cloud, shared responsibility, the Well-Architected pillars.", accent: "text-sky-500" },
  { domainId: "security-compliance", name: "The Permission Phantom", title: "Security & Compliance", blurb: "Hides behind over-broad IAM policies and shared-responsibility confusion.", accent: "text-rose-500" },
  { domainId: "cloud-technology", name: "The Service Sprawl", title: "Technology & Services", blurb: "A hydra of look-alike services. Pick the right one for the job.", accent: "text-violet-500" },
  { domainId: "billing-pricing", name: "The Bill Shock Dragon", title: "Billing & Pricing", blurb: "Breathes surprise invoices. Beat it with pricing models and support plans.", accent: "text-amber-500" },
];

export const bossFor = (domainId: string) => BOSSES.find((b) => b.domainId === domainId);

/** Damage for a correct answer: base plus a capped bonus for each correct answer already chained. */
export function damageFor(streakBefore: number): number {
  return BASE_DAMAGE + Math.min(MAX_STREAK_BONUS, Math.max(0, streakBefore) * 5);
}

export interface FightState {
  bossHp: number;
  hearts: number;
  streak: number;
  correct: number;
  asked: number;
}

export const newFight = (): FightState => ({ bossHp: BOSS_MAX_HP, hearts: PLAYER_HEARTS, streak: 0, correct: 0, asked: 0 });

/** Applies one answer. A correct answer damages the boss; a wrong one costs a heart and breaks the streak. */
export function applyAnswer(s: FightState, correct: boolean): { state: FightState; damage: number } {
  if (correct) {
    const damage = damageFor(s.streak);
    return {
      damage,
      state: { ...s, bossHp: Math.max(0, s.bossHp - damage), streak: s.streak + 1, correct: s.correct + 1, asked: s.asked + 1 },
    };
  }
  return { damage: 0, state: { ...s, hearts: Math.max(0, s.hearts - 1), streak: 0, asked: s.asked + 1 } };
}

export type FightOutcome = "ongoing" | "victory" | "defeat" | "retreat";

/** `questionsLeft` is how many unasked questions remain; with none left and the boss alive the learner retreats. */
export function outcomeOf(s: FightState, questionsLeft: number): FightOutcome {
  if (s.bossHp <= 0) return "victory";
  if (s.hearts <= 0) return "defeat";
  if (questionsLeft <= 0) return "retreat";
  return "ongoing";
}

/** Questions of the boss's domain: previously missed first, then unanswered, then answered correctly. */
export function buildBossQueue(
  domainId: string,
  questions: TrickQuestion[],
  quizHistory: Record<string, boolean>,
  seed: number = Date.now()
): TrickQuestion[] {
  let s = seed >>> 0 || 1;
  const rand = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const shuffle = <T,>(a: T[]) => {
    const r = a.slice();
    for (let i = r.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [r[i], r[j]] = [r[j], r[i]];
    }
    return r;
  };
  const pool = questions.filter((q) => q.domainId === domainId);
  const rank = (q: TrickQuestion) => (quizHistory[q.id] === false ? 0 : quizHistory[q.id] === undefined ? 1 : 2);
  return [0, 1, 2].flatMap((r) => shuffle(pool.filter((q) => rank(q) === r)));
}

/** Minimum number of correct answers needed to win from full health (shown to the learner up front). */
export function answersToWin(): number {
  let hp = BOSS_MAX_HP;
  let streak = 0;
  let n = 0;
  while (hp > 0) {
    hp -= damageFor(streak);
    streak++;
    n++;
  }
  return n;
}

export interface BossRecord {
  fights: number;
  defeats: number;
  bestHpLeft: number; // lowest boss HP at the end of any fight (0 once beaten)
  firstDefeatAt?: string;
}
export type BossProgress = Record<string, BossRecord>;

export function readBossProgress(): BossProgress {
  try {
    const parsed = JSON.parse(localStorage.getItem(BOSS_KEY) || "{}");
    return parsed && typeof parsed === "object" ? (parsed as BossProgress) : {};
  } catch {
    return {};
  }
}

/** Records a finished fight. `firstDefeat` is true exactly once per boss, which is when the one-time reward is due. */
export function recordFight(domainId: string, bossHpLeft: number): { progress: BossProgress; firstDefeat: boolean } {
  const all = readBossProgress();
  const prev: BossRecord = all[domainId] || { fights: 0, defeats: 0, bestHpLeft: BOSS_MAX_HP };
  const won = bossHpLeft <= 0;
  const firstDefeat = won && prev.defeats === 0;
  all[domainId] = {
    fights: prev.fights + 1,
    defeats: prev.defeats + (won ? 1 : 0),
    bestHpLeft: Math.min(prev.bestHpLeft, Math.max(0, bossHpLeft)),
    firstDefeatAt: prev.firstDefeatAt || (firstDefeat ? new Date().toISOString() : undefined),
  };
  try {
    localStorage.setItem(BOSS_KEY, JSON.stringify(all));
  } catch {
    // storage unavailable: the fight still counted for this session
  }
  return { progress: all, firstDefeat };
}
