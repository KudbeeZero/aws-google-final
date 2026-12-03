import { afterEach, describe, expect, it } from "vitest";
import {
  MAX_EVENTS,
  MAX_LINE_CHARS,
  MAX_OUTPUT_LINES,
  cleanLine,
  emitMissionEvent,
  memoryStore,
  outputLines,
  readMissionEvents,
  setEventStoreForTests,
  stepEventsFor,
  waitForMissionEvents,
} from "../../src/services/missionEvents";

afterEach(() => setEventStoreForTests(null));

describe("cleanLine", () => {
  it("strips ANSI codes and control characters", () => {
    expect(cleanLine("\u001b[31mred\u001b[0m\u0007 ok")).toBe("red ok");
  });
  it("caps long lines", () => {
    const out = cleanLine("x".repeat(500));
    expect(out.length).toBe(MAX_LINE_CHARS);
    expect(out.endsWith("…")).toBe(true);
  });
  it("keeps markup as plain text (rendered as text, never HTML)", () => {
    expect(cleanLine("<img src=x onerror=alert(1)>")).toBe("<img src=x onerror=alert(1)>");
  });
});

describe("outputLines", () => {
  it("drops blank lines and caps the count with a marker", () => {
    const raw = Array.from({ length: 20 }, (_, i) => `line ${i}`).join("\n\n");
    const out = outputLines(raw);
    expect(out).toHaveLength(MAX_OUTPUT_LINES + 1);
    expect(out.at(-1)).toBe(`… ${20 - MAX_OUTPUT_LINES} more lines`);
  });
});

describe("event list", () => {
  it("keeps order, numbers events and reads from ?after", async () => {
    setEventStoreForTests(memoryStore());
    await emitMissionEvent("a1", { type: "queued", text: "q" });
    await emitMissionEvent("a1", { type: "box_ready", text: "b" });
    await emitMissionEvent("a1", { type: "check", id: "versioning", text: "Versioning on", ok: true });
    const all = await readMissionEvents("a1", 0);
    expect(all.map((e) => [e.seq, e.type])).toEqual([
      [0, "queued"],
      [1, "box_ready"],
      [2, "check"],
    ]);
    expect((await readMissionEvents("a1", 2)).map((e) => e.seq)).toEqual([2]);
    expect(await readMissionEvents("other", 0)).toEqual([]);
  });

  it("caps the list", async () => {
    setEventStoreForTests(memoryStore());
    for (let i = 0; i < MAX_EVENTS + 25; i++) await emitMissionEvent("a2", { type: "step", text: String(i) });
    expect(await readMissionEvents("a2", 0)).toHaveLength(MAX_EVENTS);
  });

  it("expires old lists", async () => {
    let t = 0;
    setEventStoreForTests(memoryStore(() => t));
    await emitMissionEvent("a3", { type: "queued" });
    t = 11 * 60_000;
    expect(await readMissionEvents("a3", 0)).toEqual([]);
  });

  it("never throws when the store fails", async () => {
    setEventStoreForTests({
      append: async () => {
        throw new Error("down");
      },
      read: async () => {
        throw new Error("down");
      },
    });
    await expect(emitMissionEvent("a4", { type: "queued" })).resolves.toBeUndefined();
  });

  it("long-poll returns as soon as an event arrives", async () => {
    setEventStoreForTests(memoryStore());
    setTimeout(() => void emitMissionEvent("a5", { type: "done", ok: true }), 50);
    const started = Date.now();
    const events = await waitForMissionEvents("a5", 0, 5_000, 20);
    expect(events.map((e) => e.type)).toEqual(["done"]);
    expect(Date.now() - started).toBeLessThan(2_000);
  });

  it("long-poll gives up after the wait and when the client left", async () => {
    setEventStoreForTests(memoryStore());
    expect(await waitForMissionEvents("a6", 0, 60, 20)).toEqual([]);
    expect(await waitForMissionEvents("a6", 0, 5_000, 20, () => true)).toEqual([]);
  });
});

describe("stepEventsFor", () => {
  it("says a silent command produced no output, so a finished command never looks stalled", () => {
    const events = stepEventsFor("s3", { steps: [{ command: "aws s3api get-bucket-versioning --bucket b", ok: true, output: "" }] });
    expect(events.map((e) => e.text)).toEqual(["$ aws s3api get-bucket-versioning --bucket b", "(no output)"]);
  });
  it("shows S3 commands with capped output", () => {
    const events = stepEventsFor("s3", { steps: [{ command: "aws s3api create-bucket --bucket b", ok: true, output: "a\nb" }] });
    expect(events[0]).toEqual({ type: "step", text: "$ aws s3api create-bucket --bucket b", ok: true });
    expect(events.slice(1).map((e) => e.text)).toEqual(["a", "b"]);
  });
  it("summarises linter results", () => {
    const events = stepEventsFor("iam", { counts: { errors: 1, warnings: 2, informational: 0 }, findings: [{ level: "Error", ruleId: "FULL_ADMIN", message: "too broad" }] });
    expect(events[0]).toMatchObject({ text: "$ parliament policy.json", ok: false });
    expect(events[1].text).toBe("1 errors, 2 warnings, 0 notes");
    expect(events[2].text).toBe("Error FULL_ADMIN: too broad");
  });
});
