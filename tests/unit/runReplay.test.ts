import { LAB_EXAMPLE } from "../../src/data/labExample";
import { findS3LabChallenge } from "../../src/data/s3Labs";
import { describe, expect, it } from "vitest";
import { firstTurn, replayFromEvents, replayFromResult } from "../../src/lib/runReplay";
import { stepEventsFor } from "../../src/services/missionEvents";

const long = `aws s3api put-bucket-tagging --bucket cm-incident-logs --tagging 'TagSet=[{Key=cost-center,Value=analytics}]' ${"#".repeat(120)}`;
const result = {
  baseline: ["data"],
  steps: [
    { command: "aws s3 ls", ok: true, output: "a\nb", passing: ["data"] },
    { command: long, ok: true, output: "", passing: ["data", "tag"] },
    { command: "aws s3 rm s3://cm-incident-logs/logs/current.log", ok: true, output: "delete: x", passing: ["tag"] },
  ],
};

describe("run replay", () => {
  it("says which command turned a check green or broke it", () => {
    const r = replayFromResult(result)!;
    expect(r.steps.map((s) => [s.turnedGreen, s.turnedRed])).toEqual([[[], []], [["tag"], []], [[], ["data"]]]);
    expect(firstTurn(r)).toBe(1);
  });

  it("rebuilds the same replay from Live Box events, with whole commands", () => {
    const events = stepEventsFor("s3", result).map((e, seq) => ({ ...e, seq, at: 0 }));
    // The event store cuts long lines short.
    const cut = events.map((e) => (e.text && e.text.length > 160 ? { ...e, text: `${e.text.slice(0, 159)}…` } : e));
    const r = replayFromEvents([...cut, { seq: 99, at: 0, type: "check", text: "x", ok: true }], `# note\n${result.steps.map((s) => s.command).join("\n")}\n`)!;
    expect(r.before).toEqual(["data"]);
    expect(r.steps.map((s) => s.command)).toEqual(result.steps.map((s) => s.command));
    expect(r.steps[0].output).toEqual(["a", "b"]);
    expect(r.steps[1].output).toEqual(["(no output)"]);
    expect(r.steps[2].turnedRed).toEqual(["data"]);
  });

  it("shows no replay when the sandbox did not record the states", () => {
    expect(replayFromResult({ steps: [{ command: "aws s3 ls", ok: true, output: "" }] })).toBeNull();
    expect(replayFromResult({ baseline: [], steps: [] })).toBeNull();
    expect(replayFromEvents([{ seq: 0, at: 0, type: "step", text: "$ aws s3 ls", ok: true }])).toBeNull();
  });
});

describe("lab tour recording", () => {
  it("matches the incident it shows and ends fixed", () => {
    const challenge = findS3LabChallenge(LAB_EXAMPLE.challengeId)!;
    expect(LAB_EXAMPLE.checks).toEqual(challenge.checks.map((c) => ({ id: c.id, label: c.label })));
    const replay = replayFromResult(LAB_EXAMPLE)!;
    expect(replay.before).toEqual(["data"]);
    expect(replay.steps.map((s) => s.turnedGreen)).toEqual([[], ["policy"], ["bpa"]]);
    expect(replay.steps.every((s) => s.turnedRed.length === 0)).toBe(true);
  });
});
