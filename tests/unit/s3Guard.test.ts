import { spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import { FLAG_REFUSAL, NOT_S3_REFUSAL, PARSE_REFUSAL, PATH_REFUSAL, planS3Line, s3LineRefusal, splitCommand } from "../../src/lib/s3Guard";
import { CFN_REHEARSAL_RUNNER_PY, CFN_REVIEW_RUNNER_PY, IAM_LINT_RUNNER_PY, S3_LAB_RUNNER_PY } from "../../src/services/labScripts";
import { checkMissionInput } from "../../src/services/missions";
import { MISSIONS } from "../../src/data/missions";
import { toLabPlan } from "../../src/services/professorLab";
import { MISSION_S3_CHALLENGES, S3_LAB_CHALLENGES } from "../../src/data/s3Labs";
import { S3_LESSONS } from "../../src/data/labLessons";

const OUTSIDE = [
  "aws s3 cp s3://b/k s3://../../x",
  "aws s3api put-object --bucket b --key p --body s3://../../../../etc/hostname",
  "aws s3api get-object --bucket b --key k s3://../../somewhere/file",
  "aws s3api put-object --bucket b --key p --body /etc/hostname",
  "aws s3api put-object --bucket b --key p --body=fileb:///etc/hostname",
  "aws s3api put-bucket-policy --bucket b --policy file://$HOME/policy.json",
  "aws s3api put-bucket-policy --bucket b --policy 'file://~/policy.json'",
  "aws s3api put-bucket-tagging --bucket b --tagging 'TagSet=[{Key=a,Value=@=file:///etc/hostname}]'",
  "aws s3api put-bucket-tagging --bucket b --tagging TagSet=file://..",
  "aws s3 cp ../report.txt s3://b/k",
  "aws s3 cp s3://b/k '..'/x",
  "aws s3 cp s3://b/k \\.\\./x",
  "aws s3 cp s3://b/k ~/x",
  // The CLI expands variables in file arguments after any check; the lab's own empty variable made these absolute.
  "aws s3api put-object --bucket b --key k --body '$AWS_PAGER/etc/hostname'",
  "aws s3api put-object --bucket b --key k --body '${AWS_PAGER}/etc/hostname'",
  "aws s3api put-object --bucket b --key k --body='$HOME/probe'",
  "aws s3api put-object --bucket b --key k --body '.$AWS_PAGER./probe'",
  "aws s3api upload-part --bucket b --key k --part-number 1 --upload-id i --body '$PWD/x'",
  "aws s3 cp '$PWD/report.txt' s3://b/k",
  "aws s3 cp s3://b/k \"$TMPDIR/x\"",
  // Values the CLI would fetch from a web address.
  "aws s3api put-object --bucket b --key k --body http://127.0.0.1:5000/",
  "aws s3api put-bucket-policy --bucket b --policy=HTTPS://example.com/p.json",
  "aws s3api put-bucket-tagging --bucket b --tagging 'TagSet=[{Key=a,Value@=http://example.com}]'",
  "aws s3 ls 'a\u0000b'".replace("\u0000", "\u0001"),
];

const FLAGS = [
  "aws s3 ls --debug",
  "aws s3 ls --debu",
  "aws s3 ls --endpoint-u=http://example.com",
  "aws s3api list-buckets --prof other",
  "aws s3api put-object --cli-input-json file://report.txt",
  "aws s3api put-object --cli-input-j '{}'",
  "aws s3 ls -- s3://b",
];

const FINE = [
  "aws s3 cp report.txt s3://b/2026/report.txt",
  "aws s3 sync . s3://b --exclude '*.py'",
  "aws s3api put-object --bucket b --key a/b.txt --body report.txt",
  "aws s3api put-bucket-policy --bucket b --policy file://report.txt",
  "aws s3api list-objects-v2 --bucket b --prefix logs/ --delimiter -",
  `aws s3api put-bucket-policy --bucket b --policy '{"Version":"2012-10-17","Statement":[{"Effect":"Allow","Principal":{"AWS":"arn:aws:iam::123456789012:root"},"Action":"s3:GetObject","Resource":"arn:aws:s3:::b/*"}]}'`,
];

/** Every command the app itself suggests: hints, starters and lesson examples. */
const SUGGESTED = [
  ...[...S3_LAB_CHALLENGES, ...MISSION_S3_CHALLENGES].flatMap((c) => c.hints),
  ...MISSIONS.filter((m) => m.lab === "s3").flatMap((m) => m.starter.split("\n")),
  ...Object.values(S3_LESSONS).map((l) => l.example),
].filter((l) => l.startsWith("aws "));

describe("sandbox path guard", () => {
  it("splits lines like a shell would", () => {
    expect(splitCommand(`aws s3 cp "a b" 'c d' e\\ f`)).toEqual(["aws", "s3", "cp", "a b", "c d", "e f"]);
    expect(splitCommand("aws s3 ls 'open")).toBeNull();
  });

  it("refuses anything that could leave the run folder", () => {
    for (const line of OUTSIDE) expect(s3LineRefusal(line), line).toBe(PATH_REFUSAL);
  });

  it("refuses managed flags, including abbreviations", () => {
    for (const line of FLAGS) expect(s3LineRefusal(line), line).toBe(FLAG_REFUSAL);
  });

  it("allows ordinary lab work and every command the app suggests", () => {
    expect(SUGGESTED.length).toBeGreaterThan(10);
    for (const line of [...FINE, ...SUGGESTED]) expect(s3LineRefusal(line), line).toBeNull();
  });

  it("stops a refused line before a mission is queued or a model's plan is run", () => {
    const mission = MISSIONS.find((m) => m.lab === "s3")!;
    expect(checkMissionInput(mission, `aws s3 ls\n${OUTSIDE[1]}`)).toMatchObject({ ok: false, status: 400, error: PATH_REFUSAL });
    const plan = toLabPlan({ lab: "s3", challengeId: S3_LAB_CHALLENGES[0].id, commands: [OUTSIDE[1], "aws s3 ls"], intro: "x" });
    expect(plan).toMatchObject({ commands: ["aws s3 ls"] });
  });
});

describe("what the box receives", () => {
  it("is an argument list the server already checked", () => {
    expect(planS3Line("aws s3 cp 'a b.txt' s3://b/k")).toEqual({ line: "aws s3 cp 'a b.txt' s3://b/k", argv: ["aws", "s3", "cp", "a b.txt", "s3://b/k"] });
  });

  it("carries no argument list for a line that must not run", () => {
    expect(planS3Line(OUTSIDE[1])).toMatchObject({ argv: null, error: PATH_REFUSAL });
    expect(planS3Line(FLAGS[0])).toMatchObject({ argv: null, error: FLAG_REFUSAL });
    expect(planS3Line("rm everything now")).toMatchObject({ argv: null, error: NOT_S3_REFUSAL });
    expect(planS3Line("aws s3 ls 'open")).toMatchObject({ argv: null, error: PARSE_REFUSAL });
  });

  it("is never split again inside the box, so there is no second copy of the rules", () => {
    expect(S3_LAB_RUNNER_PY).not.toMatch(/shlex|BLOCKED_FLAGS/);
  });
});

// The scripts that run inside the box are Python. They are compiled wherever Python exists, and must be in CI.
const python = ["python3", "python"].find((cmd) => spawnSync(cmd, ["-c", "print(1)"], { encoding: "utf8" }).stdout?.trim() === "1");

describe("scripts that run inside the box", () => {
  it("have a Python interpreter in CI", () => {
    if (process.env.CI) expect(python).toBeTruthy();
  });

  it.skipIf(!python)("compile", () => {
    const scripts = [S3_LAB_RUNNER_PY, CFN_REVIEW_RUNNER_PY, CFN_REHEARSAL_RUNNER_PY, IAM_LINT_RUNNER_PY];
    const run = spawnSync(python!, ["-I", "-c", "import json, sys\nfor s in json.load(sys.stdin): compile(s, 'runner', 'exec')"], { input: JSON.stringify(scripts), encoding: "utf8" });
    expect(run.status, run.stderr).toBe(0);
  });
});
