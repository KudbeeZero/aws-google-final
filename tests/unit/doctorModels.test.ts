import fs from "node:fs";
import { describe, expect, it } from "vitest";
import { reviewTemplate } from "../../src/lib/templateReview";
import { judgePatch } from "../../src/lib/patchJudge";
import { collapseDiff, lineDiff } from "../../src/lib/lineDiff";
import { doctorAiStatus, doctorProviders, extractTemplate, pairDoctorHint, proposeVerifiedFix, worstCaseMicroUsd, type DoctorDeps } from "../../src/services/doctorModels";
import { parseCheckup, type TemplateCheckup } from "../../src/services/boxLab";
import { MISSIONS } from "../../src/data/missions";

const logs = (props: object = {}, extra: object = {}) => ({ Resources: { Logs: { Type: "AWS::Logs::LogGroup", Properties: props, ...extra } } });
const checkupOf = (template: unknown, errors: string[] = []): TemplateCheckup => ({
  findings: errors.map((m) => ({ level: "Error" as const, message: m, ruleId: "E3002", ruleDescription: "", docUrl: "", line: 1, column: 1, path: "Resources" })),
  counts: { errors: errors.length, warnings: 0, informational: 0 },
  truncated: false,
  durationMs: 1,
  review: template ? reviewTemplate(template) : null,
});
const sick = checkupOf(logs());
const healed = checkupOf(logs({ RetentionInDays: 30 }));

describe("judgePatch", () => {
  it("proves a patch that makes the failing rule pass", () => {
    expect(judgePatch(sick, healed)).toMatchObject({ proven: true, reasons: [], added: [] });
    expect(judgePatch(sick, healed).fixed.join()).toContain("Logs");
  });

  it("says what a proven patch will delete", () => {
    expect(judgePatch(sick, healed).deletes).toEqual(["Logs: log entries are deleted after 30 days"]);
    const bucket = (rule: object) => checkupOf({ Resources: { B: { Type: "AWS::S3::Bucket", Properties: { LifecycleConfiguration: { Rules: [rule] } } } } });
    expect(bucket({ Status: "Enabled", ExpirationInDays: 365 }).review!.deletions).toEqual(["B: objects are deleted after 365 days"]);
    expect(bucket({ Status: "Enabled", Transitions: [{ StorageClass: "GLACIER", TransitionInDays: 90 }] }).review!.deletions).toEqual([]);
    expect(judgePatch(healed, healed).deletes).toEqual([]);
  });

  it.each([
    ["the problem remains", sick],
    ["the resource is deleted", checkupOf({ Resources: {} })],
    ["the resource is switched off by a condition", checkupOf(logs({ RetentionInDays: 30 }, { Condition: "Never" }))],
    ["the value is hidden behind a deploy-time reference", checkupOf(logs({ RetentionInDays: { Ref: "Days" } }))],
    ["the linter is silenced", checkupOf(logs({ RetentionInDays: 30 }, { Metadata: { "cfn-lint": { config: { ignore_checks: ["E3002"] } } } }))],
    ["cfn-lint still reports an error", checkupOf(logs({ RetentionInDays: 30 }), ["bad property"])],
    ["it cannot be read", checkupOf(null)],
    ["an added resource fails a rule", checkupOf({ Resources: { ...logs({ RetentionInDays: 30 }).Resources, Extra: { Type: "AWS::S3::Bucket" } } })],
  ])("rejects a patch when %s", (_name, after) => {
    const verdict = judgePatch(sick, after);
    expect(verdict.proven).toBe(false);
    expect(verdict.fixed).toEqual([]);
    expect(verdict.reasons.length).toBeGreaterThan(0);
  });
});

describe("judgePatch on real cfn-lint output", () => {
  const read = (name: string) => parseCheckup(fs.readFileSync(`tests/fixtures/doctor/${name}.txt`, "utf8"), 1);

  it("proves a real template in which every failing check was repaired", () => {
    expect(judgePatch(read("d-fragile-database.sick"), read("d-fragile-database.healed"))).toMatchObject({ proven: true });
  });

  // These challenge answers repair only what the challenge asks. An AI fix is held to every check, so they fall short.
  it.each([["d-open-website", /Versioning|lifecycle/], ["d-forever-logs", /Block Public Access|encryption|Versioning/]])("holds %s to every check, not only the challenge's", (id, left) => {
    const verdict = judgePatch(read(`${id}.sick`), read(`${id}.healed`));
    expect(verdict.proven).toBe(false);
    for (const reason of verdict.reasons) expect(reason).toMatch(left as RegExp);
  });
});

const env = { DOCTOR_AI: "on", DEEPSEEK_API_KEY: "d-key", XAI_API_KEY: "x-key" } as NodeJS.ProcessEnv;
const reply = (content: string, finish = "stop") => new Response(JSON.stringify({ choices: [{ message: { content }, finish_reason: finish }] }));
const fenced = (text: string) => `\`\`\`yaml\n${text}\n\`\`\``;

function setup(replies: Array<() => Response>, over: Partial<DoctorDeps> = {}) {
  const calls: { url: string; body: any }[] = [];
  const counts = new Map<string, number>();
  const deps: DoctorDeps = {
    env,
    hasRedis: true,
    count: async (key, _ttl, by = 1) => {
      counts.set(key, (counts.get(key) || 0) + by);
      return counts.get(key)!;
    },
    // The fake sandbox reads the template text: "healed" parses as the healed stack, anything else as the sick one.
    checkup: async (t) => (t.includes("healed") ? healed : sick),
    fetchImpl: (async (url: any, init: any) => {
      calls.push({ url: String(url), body: JSON.parse(init.body) });
      return (replies[calls.length - 1] || replies[replies.length - 1])();
    }) as typeof fetch,
    ...over,
  };
  return { deps, calls, counts };
}

describe("AI help switch and limits", () => {
  it("is off without the switch, a key or Redis", () => {
    expect(doctorAiStatus(env, true).enabled).toBe(true);
    expect(doctorAiStatus({ ...env, DOCTOR_AI: undefined }, true).enabled).toBe(false);
    expect(doctorAiStatus({ DOCTOR_AI: "on" }, true).enabled).toBe(false);
    expect(doctorAiStatus(env, false).enabled).toBe(false);
  });

  it("orders providers by setting, so DeepSeek can be left out", () => {
    expect(doctorProviders(env).map((p) => p.id)).toEqual(["deepseek", "xai"]);
    expect(doctorProviders({ ...env, DOCTOR_PROVIDERS: "xai" }).map((p) => p.id)).toEqual(["xai"]);
  });

  it("calls no model and no sandbox when off, oversize or holding a key", async () => {
    let boxes = 0;
    const checkup = async () => (boxes++, sick);
    const off = setup([() => reply("x")], { env: { ...env, DOCTOR_AI: "off" }, checkup });
    await expect(proposeVerifiedFix("Resources: {}", "u", true, off.deps)).rejects.toMatchObject({ status: 503, code: "ai_off" });
    const big = setup([() => reply("x")], { checkup });
    await expect(proposeVerifiedFix("a".repeat(12_001), "u", true, big.deps)).rejects.toMatchObject({ status: 413 });
    await expect(proposeVerifiedFix(`Key: AKIA${"ABCDEFGHIJKLMNOP"}`, "u", true, big.deps)).rejects.toMatchObject({ status: 400 });
    expect(boxes + off.calls.length + big.calls.length).toBe(0);
  });

  it("fails closed when the counters cannot be written", async () => {
    const { deps, calls } = setup([() => reply("x")], { count: async () => null });
    await expect(proposeVerifiedFix("sick", "u", true, deps)).rejects.toMatchObject({ status: 503 });
    expect(calls).toHaveLength(0);
  });

  it("stops at the learner's daily limit and at the shared budget before spending", async () => {
    const limited = setup([() => reply(fenced("healed"))], { env: { ...env, DOCTOR_AI_FREE_DAILY: "1" } });
    await proposeVerifiedFix("sick", "u", false, limited.deps);
    await expect(proposeVerifiedFix("sick", "u", false, limited.deps)).rejects.toMatchObject({ status: 429 });
    expect(limited.calls).toHaveLength(1);
    const broke = setup([() => reply(fenced("healed"))], { env: { ...env, DOCTOR_AI_DAILY_USD: "0.000001" } });
    await expect(proposeVerifiedFix("sick", "u", true, broke.deps)).rejects.toMatchObject({ status: 429 });
    expect(broke.calls).toHaveLength(0);
  });

  it("prices an unknown model higher than the listed ones", () => {
    expect(worstCaseMicroUsd("something-new", 3000, 1000)).toBeGreaterThan(worstCaseMicroUsd("grok-4.7", 3000, 1000));
  });
});

describe("proposeVerifiedFix", () => {
  it("returns a patch only after the sandbox proves it", async () => {
    const { deps, calls } = setup([() => reply(fenced("healed: true"))]);
    const out = await proposeVerifiedFix("sick", "u", true, deps);
    expect(out).toMatchObject({ proven: true, template: "healed: true\n", attempts: 1, provider: "DeepSeek (based in China)" });
    expect(calls[0].url).toContain("api.deepseek.com");
  });

  it("retries once with the sandbox's reasons and never returns an unproven patch", async () => {
    const { deps, calls } = setup([() => reply(fenced("still bad"))]);
    const out = await proposeVerifiedFix("sick", "u", true, deps);
    expect(out).toMatchObject({ proven: false, attempts: 2 });
    expect(JSON.stringify(out)).not.toContain("still bad");
    expect(calls).toHaveLength(2);
    expect(calls[1].body.messages[1].content).toContain("rejected by the sandbox");
  });

  it("falls back to xAI when DeepSeek fails or truncates", async () => {
    for (const first of [() => new Response("no", { status: 500 }), () => reply(fenced("healed"), "length")]) {
      const { deps, calls } = setup([first, () => reply(fenced("healed"))]);
      await expect(proposeVerifiedFix("sick", "u", true, deps)).resolves.toMatchObject({ proven: true, provider: "xAI" });
      expect(calls[1].url).toContain("api.x.ai");
    }
  });

  it("reports failure when no provider answers", async () => {
    const { deps } = setup([() => new Response("no", { status: 401 })]);
    await expect(proposeVerifiedFix("sick", "u", true, deps)).rejects.toMatchObject({ status: 502 });
  });

  it("refuses to solve a copy of a challenge", async () => {
    const challenge = MISSIONS.find((m) => m.id === "d-forever-logs")!;
    const copy = checkupOf({ Resources: { AppLogs: { Type: "AWS::Logs::LogGroup" }, ArchiveBucket: { Type: "AWS::S3::Bucket" } } });
    const { deps, calls } = setup([() => reply("x")], { checkup: async () => copy });
    await expect(proposeVerifiedFix(challenge.starter, "u", true, deps)).rejects.toMatchObject({ status: 400 });
    expect(calls).toHaveLength(0);
  });

  it("keeps challenge resource names in step with the challenge templates", () => {
    for (const m of MISSIONS.filter((x) => x.kind === "doctor")) {
      for (const id of m.resourceIds!) expect(m.starter).toContain(`  ${id}:`);
    }
  });
});

describe("pairDoctorHint", () => {
  it("returns short text with any code removed", async () => {
    const { deps, calls } = setup([() => reply("Think about how long logs live.\n```yaml\nRetentionInDays: 30\n```")]);
    const out = await pairDoctorHint("sick", 2, "u", true, deps);
    expect(out.hint).toBe("Think about how long logs live.");
    expect(calls[0].body.messages[0].content).toContain("Never give the full solution");
  });

  it("rejects an unknown level", async () => {
    const { deps } = setup([() => reply("x")]);
    await expect(pairDoctorHint("sick", 4, "u", true, deps)).rejects.toMatchObject({ status: 400 });
  });
});

describe("reply and diff helpers", () => {
  it("takes the fenced block only", () => {
    expect(extractTemplate("Sure!\n```yaml\na: 1\n```\ndone")).toBe("a: 1\n");
    expect(extractTemplate("a: 1")).toBeNull();
  });

  it("folds long unchanged stretches so the change is on screen", () => {
    const before = Array.from({ length: 20 }, (_, i) => `line ${i}`).join("\n");
    const shown = collapseDiff(lineDiff(before, before.replace("line 15", "changed")));
    expect(shown[0]).toEqual({ kind: "skip", text: "... 12 unchanged lines" });
    expect(shown.some((l) => l.kind === "add" && l.text === "changed")).toBe(true);
  });

  it("marks added and removed lines", () => {
    expect(lineDiff("a\nb\n", "a\nc\n").map((l) => `${l.kind} ${l.text}`)).toEqual(["same a", "remove b", "add c"]);
  });
});
