import { describe, expect, it } from "vitest";
import { COMMAND_BLOCKS, appendLine, blockReady, cleanBlank, explainCommand, explainScript, isLookCommand, splitCommand } from "../../src/lib/commandCoach";
import { S3_LESSONS, labBucket, lessonFor, ruleLesson } from "../../src/data/labLessons";
import { MISSIONS } from "../../src/data/missions";
import { MISSION_S3_CHALLENGES, S3_LAB_CHALLENGES } from "../../src/data/s3Labs";

const allChallenges = [...S3_LAB_CHALLENGES, ...MISSION_S3_CHALLENGES];

// Every AWS line the app itself shows: starters, answers, hints that are commands, setup commands and lesson examples.
const shown = [
  ...MISSIONS.filter((m) => m.lab === "s3").flatMap((m) => m.starter.split("\n")),
  ...allChallenges.flatMap((c) => c.hints.filter((h) => /^aws (s3|s3api) \S+( --|\s+s3:|\s+\S)/.test(h) && !h.endsWith("."))),
  ...Object.values(S3_LESSONS).map((l) => l.example),
  ...allChallenges.flatMap((c) => (c.setup || []).map((argv) => argv.map((a) => (/[\s{"]/.test(a) ? `'${a}'` : a)).join(" "))),
].filter((l) => l.startsWith("aws "));

describe("command coach", () => {
  it("explains every command the app shows", () => {
    expect(shown.length).toBeGreaterThan(15);
    for (const line of shown) expect(explainCommand(line), line).not.toMatchObject({ effect: "unknown" });
  });

  it("marks a line as looking only when the incident bonus does not count it", () => {
    for (const line of shown) {
      const e = explainCommand(line);
      if (e.effect === "looks") expect(e.counts, line).toBe(false);
      expect(e.counts, line).toBe(!isLookCommand(line));
    }
  });

  it("never calls a change or a removal looking", () => {
    for (const line of ["aws s3 rm s3://b/k", "aws s3api delete-bucket-policy --bucket b", "aws s3api put-bucket-versioning --bucket b --versioning-configuration Status=Enabled", "aws s3 mb s3://b"]) {
      expect(["changes", "removes"]).toContain(explainCommand(line).effect);
    }
    expect(explainCommand("aws s3 rm s3://b --recursive")).toMatchObject({ effect: "removes", text: "Deletes every object under s3://b." });
  });

  it("warns about the values that weaken a bucket", () => {
    expect(explainCommand("aws s3api put-bucket-versioning --bucket b --versioning-configuration Status=Suspended").warning).toMatch(/no longer be undone/);
    expect(explainCommand("aws s3api put-public-access-block --bucket b --public-access-block-configuration BlockPublicAcls=false").warning).toMatch(/turned off/);
    expect(explainCommand(`aws s3api put-bucket-policy --bucket b --policy '{"Statement":[{"Principal":"*"}]}'`).warning).toMatch(/everyone/);
  });

  it("says unknown instead of guessing", () => {
    for (const line of ["aws ec2 describe-instances", "rm -rf /", "aws s3api put-bucket-wizardry --bucket b", "aws s3api constructor", "aws s3 cp 'open"]) {
      expect(explainCommand(line).effect, line).toBe("unknown");
    }
  });

  it("splits like the sandbox and skips notes", () => {
    expect(splitCommand(`aws s3api x --tagging 'TagSet=[{Key=a, Value=b}]'`)).toEqual(["aws", "s3api", "x", "--tagging", "TagSet=[{Key=a, Value=b}]"]);
    expect(explainScript("# note\n\naws s3 ls\n")).toHaveLength(1);
  });
});

describe("tap to build", () => {
  const values: Record<string, string> = { key: "orders/latest.csv", value: "x", status: "Enabled", acls: "true", policies: "true", algorithm: "aws:kms", days: "30" };

  it("builds lines the coach and the sandbox can read", () => {
    for (const block of COMMAND_BLOCKS) {
      expect(blockReady(block, values), block.id).toBe(true);
      const line = block.build("cm-x", values);
      expect(splitCommand(line), line).not.toBeNull();
      const e = explainCommand(line);
      expect(e.effect, line).not.toBe("unknown");
      expect(e.effect === "looks", line).toBe(block.group === "Look");
    }
  });

  it("waits for every blank and keeps typed values safe", () => {
    const tag = COMMAND_BLOCKS.find((b) => b.id === "tag")!;
    expect(blockReady(tag, { key: "a" })).toBe(false);
    expect(cleanBlank(`a b'"};$()`)).toBe("ab");
    expect(appendLine("x", "y")).toBe("x\ny\n");
    expect(appendLine("", "y")).toBe("y\n");
  });
});

describe("lessons", () => {
  it("has a lesson for every mission check and S3 challenge check", () => {
    for (const m of MISSIONS) for (const c of m.checks) expect(lessonFor(m, c.id), `${m.id} ${c.id}`).toBeTruthy();
    for (const c of allChallenges) {
      expect(labBucket(c.id), c.id).toBeTruthy();
      for (const check of c.checks) expect(S3_LESSONS[check.type], check.type).toBeTruthy();
    }
  });

  it("keeps examples on other names than the task", () => {
    for (const l of Object.values(S3_LESSONS)) expect(l.example).not.toMatch(/cm-/);
  });

  it("has nothing for a rule it does not know", () => {
    expect(ruleLesson("constructor")).toBeUndefined();
  });
});
