import { beforeEach, describe, expect, it } from "vitest";
import {
  addXP,
  calculateLevel,
  freshGamificationProfile,
  getGamificationProfile,
  getXPForNextLevel,
  stripSeededDefaults,
} from "../../src/services/gamificationService";
import { isCalibrating } from "../../src/services/dailyRun";
import { FORECAST_MIN_EVIDENCE } from "../../src/services/readinessService";

const KEY = "aws_gamification_v2";
const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  (globalThis as any).localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, String(v)),
    removeItem: (k: string) => void store.delete(k),
  };
});

/** The profile earlier builds handed to every new learner. */
const seededSession = (id: string) => ({ id, mode: "blitz_rush", title: "seed", timestamp: "2026-01-01T00:00:00Z", score: 1800, accuracy: 88, questionsAttempted: 8, questionsCorrect: 7, maxStreak: 6, avgResponseTimeMs: 2800, hintsUsed: 1, lifelinesUsed: 1, xpEarned: 350 });
const seeded = () => ({
  ...freshGamificationProfile(),
  xp: 350,
  streakDays: 3,
  totalCheckpointsAnswered: 4,
  totalCheckpointsCorrect: 3,
  unlockedBadges: ["Cloud Initiate", "First Socratic Drill"],
  cratesInventory: [{ id: "crate-starter", title: "Novice Practitioner Chest", rarity: "rare", tier: "Tier 1", source: "Welcome Pack", isOpened: false }],
  gameMetrics: {
    ...freshGamificationProfile().gameMetrics!,
    totalGamesPlayed: 6, totalQuestionsAnswered: 48, totalQuestionsCorrect: 41, overallAccuracy: 85, allTimeHighStreak: 8,
    allTimeHighScore: 2450, fastestAnswerTimeMs: 1420, avgAnswerTimeMs: 3200, totalHintsUsed: 5, totalLifelinesUsed: 3,
    domainStats: {
      "cloud-concepts": { correct: 12, total: 14, name: "c" },
      "security-compliance": { correct: 11, total: 13, name: "s" },
      "cloud-technology": { correct: 10, total: 12, name: "t" },
      "billing-pricing": { correct: 8, total: 9, name: "b" },
    },
    recentSessions: [seededSession("sess-init-1"), seededSession("sess-init-2")],
    ratingTier: "Specialist" as const,
  },
});

describe("a new learner starts with nothing", () => {
  it("has 0 XP, level 1, no streak, no chests and no history", () => {
    const p = getGamificationProfile();
    expect(p.xp).toBe(0);
    expect(p.level).toBe(1);
    expect(p.streakDays).toBe(0);
    expect(p.cratesInventory).toEqual([]);
    expect(p.totalCheckpointsAnswered).toBe(0);
    expect(p.gameMetrics!.totalGamesPlayed).toBe(0);
    expect(p.gameMetrics!.overallAccuracy).toBe(0);
    expect(p.gameMetrics!.allTimeHighScore).toBe(0);
    expect(p.gameMetrics!.recentSessions).toEqual([]);
    expect(p.gameMetrics!.ratingTier).toBe("Novice");
  });

  it("earning XP does not change what the next new learner gets", () => {
    addXP(40, "test");
    expect(getGamificationProfile().xp).toBe(40);
    store.clear();
    expect(getGamificationProfile().xp).toBe(0);
    expect(freshGamificationProfile().xp).toBe(0);
  });
});

describe("levels", () => {
  it("is 500 XP per level, starting at 1", () => {
    expect([0, 499, 500, 999, 1000].map(calculateLevel)).toEqual([1, 1, 2, 2, 3]);
  });
  it("reports progress inside the current level", () => {
    expect(getXPForNextLevel(0)).toEqual({ currentLevelXP: 0, maxLevelXP: 500, percentage: 0 });
    expect(getXPForNextLevel(750)).toEqual({ currentLevelXP: 250, maxLevelXP: 500, percentage: 50 });
  });
});

describe("removing the old invented starting data", () => {
  it("turns an untouched seeded profile into a fresh one, and saves it", () => {
    store.set(KEY, JSON.stringify(seeded()));
    const p = getGamificationProfile();
    expect(p.xp).toBe(0);
    expect(p.cratesInventory).toEqual([]);
    expect(p.gameMetrics!.totalGamesPlayed).toBe(0);
    expect(JSON.parse(store.get(KEY)!).xp).toBe(0);
  });

  it("never takes XP from a learner with real activity, but removes the invented statistics", () => {
    const mine = seeded();
    mine.xp = 920;
    mine.totalCheckpointsAnswered = 6;
    mine.totalCheckpointsCorrect = 5;
    mine.gameMetrics.totalGamesPlayed = 7;
    mine.gameMetrics.totalQuestionsAnswered = 58;
    mine.gameMetrics.totalQuestionsCorrect = 47;
    mine.gameMetrics.domainStats["cloud-concepts"] = { correct: 15, total: 19, name: "c" };
    mine.gameMetrics.recentSessions = [{ ...seededSession("sess-real"), score: 900, maxStreak: 3, avgResponseTimeMs: 5000, questionsAttempted: 10, questionsCorrect: 6 }, ...mine.gameMetrics.recentSessions];
    const out = stripSeededDefaults(mine);
    expect(out.xp).toBe(920);
    expect(out.cratesInventory).toHaveLength(1);
    expect(out.totalCheckpointsAnswered).toBe(2);
    expect(out.totalCheckpointsCorrect).toBe(2);
    expect(out.gameMetrics.totalGamesPlayed).toBe(1);
    expect(out.gameMetrics.totalQuestionsAnswered).toBe(10);
    expect(out.gameMetrics.totalQuestionsCorrect).toBe(6);
    expect(out.gameMetrics.overallAccuracy).toBe(60);
    expect(out.gameMetrics.allTimeHighScore).toBe(900);
    expect(out.gameMetrics.allTimeHighStreak).toBe(3);
    expect(out.gameMetrics.fastestAnswerTimeMs).toBe(5000);
    expect(out.gameMetrics.domainStats["cloud-concepts"]).toMatchObject({ correct: 3, total: 5 });
    expect(out.gameMetrics.recentSessions.map((s: any) => s.id)).toEqual(["sess-real"]);
  });

  it("does nothing the second time, or to a profile that was never seeded", () => {
    const once = stripSeededDefaults(seeded());
    expect(stripSeededDefaults(once)).toBe(once);
    const clean = { ...freshGamificationProfile(), xp: 350 };
    expect(stripSeededDefaults(clean)).toBe(clean);
  });
});

describe("forecast unlock threshold", () => {
  const answers = (n: number) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`q${i}`, true]));
  it(`calibrates below ${FORECAST_MIN_EVIDENCE} distinct answers and unlocks at it`, () => {
    expect(isCalibrating({}, answers(FORECAST_MIN_EVIDENCE - 1))).toBe(true);
    expect(isCalibrating({}, answers(FORECAST_MIN_EVIDENCE))).toBe(false);
  });
  it("counts flashcards and questions together", () => {
    expect(isCalibrating({ c1: "known", c2: "review" }, answers(FORECAST_MIN_EVIDENCE - 2))).toBe(false);
  });
});
