import { describe, expect, it } from "vitest";
import { toLabPlan, plainOutcome } from "../../src/services/professorLab";
import { isReapable, AGENT_LABEL, LAB_LABEL } from "../../src/services/boxLab";
import { S3_LAB_CHALLENGES } from "../../src/data/s3Labs";

const challengeId = S3_LAB_CHALLENGES[0].id;

describe("Professor Cloud lab plans", () => {
  it("accepts a valid S3 plan", () => {
    const plan = toLabPlan({ lab: "s3", challengeId, commands: ["aws s3 mb s3://audit-logs"], intro: "Let's make a bucket." });
    expect(plan).toEqual({ lab: "s3", challengeId, commands: ["aws s3 mb s3://audit-logs"], intro: "Let's make a bucket." });
  });

  it("rejects anything that is not an aws s3 command", () => {
    for (const c of ["rm -rf /", "curl http://example.com", "aws ec2 describe-instances", "aws s3 ls\nrm -rf /", "bash -c 'aws s3 ls'"]) {
      expect(toLabPlan({ lab: "s3", challengeId, commands: [c], intro: "x" }), c).toBeNull();
    }
  });

  it("drops non-aws lines instead of running them", () => {
    const plan = toLabPlan({ lab: "s3", challengeId, commands: ['echo "x" > report.txt', "aws s3 mb s3://b", "rm -rf /"], intro: "x" });
    expect(plan).toMatchObject({ commands: ["aws s3 mb s3://b"] });
  });

  it("rejects unknown labs and challenges, empty or oversized input", () => {
    expect(toLabPlan({ lab: "shell", command: "ls" })).toBeNull();
    expect(toLabPlan({ lab: "s3", challengeId: "nope", commands: ["aws s3 ls"] })).toBeNull();
    expect(toLabPlan({ lab: "s3", challengeId, commands: [] })).toBeNull();
    expect(toLabPlan({ lab: "s3", challengeId, commands: Array(16).fill("aws s3 ls") })).toBeNull();
    expect(toLabPlan({ lab: "iam", policy: "" })).toBeNull();
    expect(toLabPlan({ lab: "template", template: "x".repeat(10_001) })).toBeNull();
    expect(toLabPlan(null)).toBeNull();
  });

  it("caps the intro and gives a default", () => {
    expect(toLabPlan({ lab: "iam", policy: "{}", intro: "y".repeat(5000) })!.intro.length).toBe(600);
    expect(toLabPlan({ lab: "iam", policy: "{}" })!.intro).toMatch(/sandbox/);
  });

  it("has a fixed fallback explanation", () => {
    const plan = toLabPlan({ lab: "s3", challengeId, commands: ["aws s3 ls"], intro: "x" })!;
    expect(plainOutcome(plan, { passed: false, checks: [{ passed: true }, { passed: false }] })).toMatch(/1 of 2/);
  });
});

describe("lab box reaper", () => {
  it("only reaps throwaway lab boxes, never the agent box", () => {
    expect(isReapable({ id: "a", labels: [LAB_LABEL] })).toBe(true);
    expect(isReapable({ id: "b", labels: [AGENT_LABEL] })).toBe(false);
    expect(isReapable({ id: "c", labels: [LAB_LABEL, AGENT_LABEL] })).toBe(false);
    expect(isReapable({ id: "d" })).toBe(false);
    expect(isReapable({ id: "e", labels: [] })).toBe(false);
  });
});
