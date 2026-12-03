import { describe, expect, it } from "vitest";
import { buildWarRoom, weakTopicsOf, whyQuery, SEEDED_HANDOFF_ID } from "../../src/lib/warRoom";
import { MISSIONS } from "../../src/data/missions";
import type { AwsPillarId, StudyMemoryEvent } from "../../src/types/workforce";

const stat = (attempts: number, correct: number, score = 99) => ({ attempts, correct, score });
const scores = (over: Partial<Record<AwsPillarId, ReturnType<typeof stat>>> = {}) =>
  ({
    operational_excellence: stat(0, 0, 58),
    security: stat(0, 0, 62),
    reliability: stat(0, 0, 60),
    performance_efficiency: stat(0, 0, 59),
    cost_optimization: stat(0, 0, 61),
    sustainability: stat(0, 0, 52),
    ...over,
  }) as any;
const event = (pillar: AwsPillarId, topic: string, outcome: StudyMemoryEvent["outcome"], n = 0): StudyMemoryEvent => ({
  id: `${topic}-${outcome}-${n}`,
  timestamp: new Date(2026, 0, 1, 0, 0, 100 - n).toISOString(),
  sourceTab: "test",
  certTrack: "CLF-C02",
  pillar,
  topic,
  outcome,
});
const room = (over: Parameters<typeof scores>[0] = {}, cleared: string[] = [], extra: object = {}) => buildWarRoom({ memory: { pillarScores: scores(over), ...extra }, cleared });
const pillar = (r: ReturnType<typeof room>, id: AwsPillarId) => r.pillars.find((p) => p.id === id)!;
const labsOf = (id: AwsPillarId) => MISSIONS.filter((m) => m.pillar === id).map((m) => m.id);

describe("buildWarRoom", () => {
  it("judges nothing without evidence, whatever the seeded starting scores say", () => {
    const r = room();
    expect(r.pillars.map((p) => p.status)).toEqual(Array(6).fill("not_assessed"));
    expect(r.pillars.every((p) => p.accuracy === null)).toBe(true);
    expect([r.assessed, r.proven, r.focus.id]).toEqual([0, 0, "security"]);
  });

  it("needs five results before judging", () => {
    expect(pillar(room({ security: stat(4, 0) }), "security").status).toBe("early");
    expect(pillar(room({ security: stat(5, 3) }), "security").status).toBe("needs_work");
    expect(pillar(room({ security: stat(10, 7) }), "security").status).toBe("building");
  });

  it("calls a pillar proven only with 80% and every lab cleared", () => {
    expect(pillar(room({ security: stat(5, 4) }, labsOf("security")), "security").status).toBe("proven");
    expect(pillar(room({ security: stat(5, 4) }, labsOf("security").slice(1)), "security").status).toBe("building");
    expect(pillar(room({ security: stat(10, 7) }, labsOf("security")), "security").status).toBe("building");
  });

  it("counts a cleared lab as evidence", () => {
    expect(pillar(room({}, [labsOf("security")[0]]), "security").status).toBe("early");
  });

  it("opens the incident first, then the template challenge, then the mission", () => {
    const next = (cleared: string[]) => pillar(room({}, cleared), "security").next.missionId;
    expect(next([])).toBe("i-open-bucket");
    expect(next(["i-open-bucket"])).toBe("d-open-website");
    expect(next(["i-open-bucket", "d-open-website"])).toBe("m-least-reader");
    expect(pillar(room({}, labsOf("security")), "security").next.kind).toBe("drill");
  });

  it("sends a weak pillar to questions and says there is no lab where there is none", () => {
    expect(pillar(room({ security: stat(6, 2) }), "security").next.kind).toBe("drill");
    expect(pillar(room(), "sustainability").next).toMatchObject({ kind: "drill", reason: expect.stringContaining("no lab") });
  });

  it("focuses the weakest judged pillar first, then unassessed labs, then the lowest unfinished one", () => {
    expect(room({ security: stat(10, 6), reliability: stat(10, 3) }).focus.id).toBe("reliability");
    expect(room({ security: stat(10, 9) }).focus.id).toBe("operational_excellence");
    const all = { security: stat(10, 9), reliability: stat(10, 8), cost_optimization: stat(10, 7), operational_excellence: stat(10, 10) };
    expect(room(all).focus.id).toBe("cost_optimization");
  });

  it("hides the placeholder handoff older versions stored", () => {
    const handoff = (id: string, resolved = false) => ({ id, resolved, pillar: "security", summary: id });
    const r = room({}, [], { handoffs: [handoff(SEEDED_HANDOFF_ID), handoff("real"), handoff("done", true)] });
    expect(pillar(r, "security").handoffs.map((h) => h.id)).toEqual(["real"]);
  });

  it("never reports more correct answers than results from a damaged store", () => {
    expect(pillar(room({ security: stat(3, 9) }), "security")).toMatchObject({ results: 3, correct: 3, accuracy: 1 });
  });
});

describe("weakTopicsOf", () => {
  it("keeps a topic only when its newest scored result was a miss", () => {
    const events = [
      event("security", "KMS", "correct", 0),
      event("security", "IAM", "explored", 1),
      event("security", "IAM", "incorrect", 2),
      event("security", "KMS", "incorrect", 3),
      event("reliability", "Multi-AZ", "incorrect", 4),
    ];
    expect(weakTopicsOf(events, "security")).toEqual(["IAM"]);
  });
});

describe("whyQuery", () => {
  it("carries the counts and topics, fits the server's limit and invents nothing", () => {
    const events = Array.from({ length: 8 }, (_, i) => event("security", `Topic ${i} ${"x".repeat(200)}`, "incorrect", i));
    const full = whyQuery(pillar(room({ security: stat(8, 0) }, [], { recentEvents: events }), "security"), "CLF-C02");
    expect(full).toContain("0 correct of 8");
    expect(full).toContain("Hands-on labs cleared: 0 of 3");
    expect(full.length).toBeLessThanOrEqual(1500);
    expect(whyQuery(pillar(room(), "sustainability"), "CLF-C02")).toContain("no scored results yet");
  });
});
