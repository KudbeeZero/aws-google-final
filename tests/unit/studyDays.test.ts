import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { currentStreak, dayKey, daysAgo, minutesOn, withMinutes } from "../../src/lib/studyDays";

const evening = new Date(2026, 2, 10, 23, 30); // 11:30 pm local, already "tomorrow" in UTC west of Greenwich
const morning = new Date(2026, 2, 11, 0, 15);

describe("calendar days", () => {
  it("keys by the learner's own date, whatever the time zone", () => {
    expect(dayKey(evening)).toBe("2026-03-10");
    expect(dayKey(morning)).toBe("2026-03-11");
  });

  it("steps back across month and daylight-saving boundaries one day at a time", () => {
    const keys = Array.from({ length: 40 }, (_, i) => dayKey(daysAgo(i, new Date(2026, 3, 5, 0, 30))));
    expect(new Set(keys).size).toBe(40);
  });
});

describe("minutes", () => {
  it("starts a new day at zero instead of carrying yesterday over", () => {
    const log = withMinutes({}, 20, { date: evening });
    expect(minutesOn(log, evening)).toBe(20);
    expect(minutesOn(log, morning)).toBe(0);
    expect(withMinutes(log, 5, { date: morning })).toEqual({ "2026-03-10": 20, "2026-03-11": 5 });
  });

  it("adds, resets, and never goes negative", () => {
    const log = withMinutes(withMinutes({}, 10, { date: evening }), 15, { date: evening });
    expect(minutesOn(log, evening)).toBe(25);
    expect(minutesOn(withMinutes(log, 0, { set: true, date: evening }), evening)).toBe(0);
    expect(minutesOn(withMinutes(log, -99, { date: evening }), evening)).toBe(0);
  });
});

describe("streak", () => {
  const log = { "2026-03-08": 10, "2026-03-09": 10, "2026-03-10": 10 };
  it("counts evening study on the day it happened", () => {
    expect(currentStreak(log, evening)).toBe(3);
  });
  it("survives into the next day until that day is missed", () => {
    expect(currentStreak(log, morning)).toBe(3);
    expect(currentStreak(log, new Date(2026, 2, 12, 9))).toBe(0);
  });
  it("ignores empty days, zeros and gaps", () => {
    expect(currentStreak({}, evening)).toBe(0);
    expect(currentStreak(undefined, evening)).toBe(0);
    expect(currentStreak({ "2026-03-10": 0 }, evening)).toBe(0);
    expect(currentStreak({ "2026-03-07": 10, "2026-03-09": 10, "2026-03-10": 10 }, evening)).toBe(2);
  });
});

describe("charts", () => {
  it("never invent study time or key days by UTC", () => {
    for (const file of ["WeeklyStudyChart", "DashboardAnalyticsCharts", "MonthlyHeatmap", "DashboardView"]) {
      const source = readFileSync(`src/components/${file}.tsx`, "utf8");
      expect(source, file).not.toContain("aws_weekly_study_minutes");
      expect(source, file).not.toMatch(/toISOString\(\)\.split\("T"\)\[0\]/);
    }
  });
});
