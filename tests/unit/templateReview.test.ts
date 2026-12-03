import fs from "node:fs";
import { describe, expect, it } from "vitest";
import { MISSIONS, missionKind } from "../../src/data/missions";
import { compareCheckups, openProblems, reviewTemplate, rulePassed, TEMPLATE_RULES, type CheckupLike } from "../../src/lib/templateReview";
import { parseCheckup, parseRehearsal } from "../../src/services/boxLab";
import { gradeMission, pickMission } from "../../src/services/missions";

const one = (type: string, props: unknown) => reviewTemplate({ Resources: { R: { Type: type, Properties: props } } });
const status = (type: string, props: unknown, ruleId: string) => one(type, props).results.find((r) => r.ruleId === ruleId)?.status;
const BPA = { BlockPublicAcls: true, IgnorePublicAcls: "true", BlockPublicPolicy: true, RestrictPublicBuckets: true };

describe("template rules", () => {
  it("passes and fails the S3 checks on real values", () => {
    expect(status("AWS::S3::Bucket", { PublicAccessBlockConfiguration: BPA }, "s3-public-access-block")).toBe("pass");
    expect(status("AWS::S3::Bucket", { PublicAccessBlockConfiguration: { ...BPA, IgnorePublicAcls: false } }, "s3-public-access-block")).toBe("fail");
    expect(status("AWS::S3::Bucket", {}, "s3-public-access-block")).toBe("fail");
    expect(status("AWS::S3::Bucket", { AccessControl: "PublicReadWrite" }, "s3-public-acl")).toBe("fail");
    expect(status("AWS::S3::Bucket", {}, "s3-public-acl")).toBe("pass");
    expect(status("AWS::S3::Bucket", { VersioningConfiguration: { Status: "Suspended" } }, "s3-versioning")).toBe("fail");
  });

  it("never guesses a value that is only known at deploy time", () => {
    expect(status("AWS::RDS::DBInstance", { MultiAZ: { "Fn::If": ["Prod", true, false] } }, "rds-multi-az")).toBe("unknown");
    expect(status("AWS::S3::Bucket", { AccessControl: { Ref: "Acl" } }, "s3-public-acl")).toBe("unknown");
    expect(status("AWS::RDS::DBInstance", {}, "rds-private")).toBe("unknown");
    const review = one("AWS::Logs::LogGroup", { RetentionInDays: { Ref: "Days" } });
    expect(review.pillars.find((p) => p.pillar === "cost_optimization")?.score).toBeNull();
    expect(rulePassed(review, "logs-retention")).toBe(false);
  });

  it("finds wildcard grants and open admin ports", () => {
    const policy = (statement: unknown) => ({ Policies: [{ PolicyDocument: { Statement: [statement] } }] });
    expect(status("AWS::IAM::Role", policy({ Effect: "Allow", Action: "*", Resource: "*" }), "iam-no-wildcard")).toBe("fail");
    expect(status("AWS::IAM::Role", policy({ Effect: "Allow", Action: ["s3:*"], Resource: ["*"] }), "iam-no-wildcard")).toBe("fail");
    expect(status("AWS::IAM::Role", { ManagedPolicyArns: ["arn:aws:iam::aws:policy/AdministratorAccess"] }, "iam-no-wildcard")).toBe("fail");
    expect(status("AWS::IAM::Role", policy({ Effect: "Allow", Action: "s3:GetObject", Resource: "arn:aws:s3:::b/*" }), "iam-no-wildcard")).toBe("pass");
    const sg = (rule: unknown) => ({ SecurityGroupIngress: [rule] });
    expect(status("AWS::EC2::SecurityGroup", sg({ IpProtocol: "tcp", FromPort: 22, ToPort: 22, CidrIp: "0.0.0.0/0" }), "sg-no-open-admin")).toBe("fail");
    expect(status("AWS::EC2::SecurityGroup", sg({ IpProtocol: "-1", CidrIpv6: "::/0" }), "sg-no-open-admin")).toBe("fail");
    expect(status("AWS::EC2::SecurityGroup", sg({ IpProtocol: "tcp", FromPort: 443, ToPort: 443, CidrIp: "0.0.0.0/0" }), "sg-no-open-admin")).toBe("pass");
  });

  it("scores only the pillars it can check and survives odd input", () => {
    for (const odd of [null, "text", [], { Resources: [] }, { Resources: { A: null, B: { Type: 7 } } }]) {
      expect(reviewTemplate(odd).results).toEqual([]);
      expect(reviewTemplate(odd).pillars.every((p) => p.score === null)).toBe(true);
    }
    expect(new Set(TEMPLATE_RULES.map((r) => r.id)).size).toBe(TEMPLATE_RULES.length);
    expect(TEMPLATE_RULES.every((r) => r.docUrl.startsWith("https://docs.aws.amazon.com/"))).toBe(true);
  });
});

describe("comparing two checkups", () => {
  const checkup = (props: unknown): CheckupLike => ({ findings: [], review: one("AWS::S3::Bucket", props) });

  it("reports what was fixed and what is new", () => {
    const change = compareCheckups(checkup({}), checkup({ AccessControl: "PublicRead", PublicAccessBlockConfiguration: BPA }));
    expect(change.fixed).toEqual(["R: All four Block Public Access settings are on"]);
    expect(change.added).toEqual(["R: The bucket ACL is not public"]);
  });

  it("does not call a problem fixed when it merely became unreadable", () => {
    expect(compareCheckups(checkup({}), checkup({ VersioningConfiguration: { Ref: "V" } })).fixed).toEqual([]);
    expect(compareCheckups(checkup({}), { findings: [], review: null }).fixed).toEqual([]);
    expect(openProblems(checkup({})).size).toBeGreaterThan(0);
  });
});

describe("template challenges, graded on real cfn-lint output", () => {
  const challenges = MISSIONS.filter((m) => missionKind(m) === "doctor");
  const fixture = (id: string, state: string) => parseCheckup(fs.readFileSync(`tests/fixtures/doctor/${id}.${state}.txt`, "utf8"), 0);

  it("has three, and the build missions and incidents are picked as before", () => {
    expect(challenges.map((m) => m.id)).toEqual(["d-open-website", "d-fragile-database", "d-forever-logs"]);
    expect(pickMission({ kind: "doctor", weakestPillar: "reliability" }).id).toBe("d-fragile-database");
  });

  it.each(challenges.map((m) => [m.id, m] as const))("%s: the sick starter fails and a healed template passes", (id, m) => {
    const sick = gradeMission(id, fixture(id, "sick"), m.starter);
    expect(sick.passed).toBe(false);
    expect(sick.checks.filter((c) => !c.passed).length).toBe(m.checks.length - 2); // lint is clean and nothing is missing yet
    expect(gradeMission(id, fixture(id, "healed"), "").passed).toBe(true);
  });

  it("deleting the broken resource is not a fix", () => {
    const empty = { counts: { errors: 0 }, review: reviewTemplate({ Resources: {} }) };
    expect(gradeMission("d-open-website", empty, "").checks.every((c) => c.id === "lint" || !c.passed)).toBe(true);
    expect(gradeMission("d-open-website", { counts: { errors: 0 }, review: null }, "").passed).toBe(false);
  });
});

describe("sandbox result parsing", () => {
  it("refuses output without a result marker", () => {
    expect(() => parseCheckup("Traceback", 1)).toThrow(/no result/);
    expect(() => parseRehearsal("@@RESULT@@{", 1)).toThrow(/unreadable/);
  });

  it("caps and cleans a practice deploy result", () => {
    const out = parseRehearsal(`noise\n@@RESULT@@${JSON.stringify({ status: "CREATE_COMPLETE", resources: Array.from({ length: 40 }, (_, i) => ({ logicalId: `R${i}`, type: "T", verified: "yes" })) })}`, 5);
    expect(out.created).toBe(true);
    expect(out.resources.length).toBe(30);
    expect(out.resources[0].verified).toBeNull();
  });
});
