import { spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import { FLAG_REFUSAL, PATH_REFUSAL, s3LineRefusal, splitCommand } from "../../src/lib/s3Guard";
import { S3_LAB_RUNNER_PY } from "../../src/services/labScripts";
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
];

const FLAGS = [
  "aws s3 ls --debug",
  "aws s3 ls --debu",
  "aws s3 ls --endpoint-u=http://example.com",
  "aws s3api list-buckets --prof other",
  "aws s3api put-object --cli-input-json file://report.txt",
  "aws s3api put-object --cli-input-j '{}'",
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

// The guard inside the box is Python. It runs here wherever Python exists, and must in CI.
const python = ["python3", "python"].find((cmd) => spawnSync(cmd, ["-c", "print(1)"], { encoding: "utf8" }).stdout?.trim() === "1");

describe("the same guard inside the box", () => {
  it("has a Python interpreter in CI", () => {
    if (process.env.CI) expect(python).toBeTruthy();
  });

  it.skipIf(!python)("agrees with the server on every case", () => {
    const guard = S3_LAB_RUNNER_PY.split("# --- path guard")[1].split("# --- end of path guard")[0].replace(/^[^\n]*\n/, "");
    const program = `import json, re, shlex, sys\n${guard}\nout = []\nfor line in json.load(sys.stdin):\n    argv = shlex.split(line)\n    out.append("flag" if any(blocked_flag(a) for a in argv) else "path" if any(outside_lab_folder(a) for a in argv[2:]) else "ok")\nprint(json.dumps(out))`;
    const lines = [...OUTSIDE, ...FLAGS, ...FINE, ...SUGGESTED];
    const run = spawnSync(python!, ["-I", "-c", program], { input: JSON.stringify(lines), encoding: "utf8" });
    expect(run.status, run.stderr).toBe(0);
    const expected = lines.map((l) => ({ [PATH_REFUSAL]: "path", [FLAG_REFUSAL]: "flag" })[s3LineRefusal(l) ?? ""] ?? "ok");
    expect(JSON.parse(run.stdout)).toEqual(expected);
  });
});
