import crypto from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MISSIONS, MISSION_BUCKET, findMission } from "../../src/data/missions";
import { findS3LabChallenge, S3_LAB_CHALLENGES } from "../../src/data/s3Labs";
import {
  checkMissionInput,
  countFixSteps,
  labProgress,
  xpForClear,
  fixedExplanation,
  gradeMission,
  iamStructureChecks,
  missionExplainPrompt,
  pickMission,
  templateStructureChecks,
  weakestPillarOf,
  xpForAttempt,
} from "../../src/services/missions";
import { publishGradeJob, queueConfig, verifyQStashSignature, FLOW_CONTROL_KEY, GRADE_JOB_PATH } from "../../src/services/missionQueue";
import { extraProviders, generateWithExtraModels, signGatewayToken, verifyGatewayToken } from "../../src/services/extraModels";
import { acquireLock, releaseLock } from "../../src/services/rateStore";
import { PROGRESS_LOCAL_KEYS } from "../../src/services/progressReset";
import { sanitizeEvent } from "../../src/services/analyticsEvents";

const mission = (id: string) => findMission(id)!;

describe("mission data", () => {
  it("has three each of missions, incidents and template challenges, with rewards shown up front", () => {
    expect(MISSIONS.map((m) => m.id)).toEqual(["m-audit-bucket", "m-least-reader", "m-encrypted-template", "i-open-bucket", "i-no-undo", "i-storage-bill", "d-open-website", "d-fragile-database", "d-forever-logs"]);
    for (const m of MISSIONS) {
      expect(m.xp).toBeGreaterThan(0);
      expect(m.checks.length).toBeGreaterThan(0);
    }
  });

  it("the S3 mission's grading challenge exists but is not listed in the S3 Lab picker", () => {
    const id = mission("m-audit-bucket").s3ChallengeId!;
    expect(findS3LabChallenge(id)?.checks.map((c) => c.id)).toEqual(mission("m-audit-bucket").checks.map((c) => c.id));
    expect(S3_LAB_CHALLENGES.some((c) => c.id === id)).toBe(false);
  });
});

describe("break-and-fix incidents", () => {
  const incidents = MISSIONS.filter((m) => m.kind === "incident");

  it("each has a symptom, a par bonus and a challenge that breaks the account first", () => {
    for (const m of incidents) {
      const c = findS3LabChallenge(m.s3ChallengeId)!;
      expect(m.symptom).toBeTruthy();
      expect(m.par).toBeGreaterThan(0);
      expect(m.parBonusXp).toBeGreaterThan(0);
      expect(c.setup![0]).toContain("create-bucket");
      expect(c.checks.map((x) => x.id)).toEqual(m.checks.map((x) => x.id));
      expect(c.checks.some((x) => x.id === "data")).toBe(true); // deleting everything never passes
      expect(S3_LAB_CHALLENGES.some((x) => x.id === c.id)).toBe(false);
    }
  });

  it("looking around is free; only changing commands count", () => {
    const input = "aws s3 ls s3://b\n# note\naws s3api get-bucket-policy --bucket b\naws s3api head-bucket --bucket b\naws s3api delete-bucket-policy --bucket b\n\naws s3 cp report.txt s3://b/k";
    expect(countFixSteps(input)).toBe(2);
    expect(countFixSteps("aws s3 rm s3://b/k")).toBe(1);
  });

  it("pays the bonus only within par, and only on the first clear", () => {
    const m = mission("i-open-bucket");
    const two = "aws s3api delete-bucket-policy --bucket b\naws s3api put-public-access-block --bucket b";
    expect(xpForClear(m, two)).toBe(140);
    expect(xpForClear(m, `${two}\naws s3 rm s3://b/x`)).toBe(100);
    expect(xpForClear(mission("m-audit-bucket"), two)).toBe(60);
    expect(xpForAttempt(m, true, true, two)).toBe(0);
    expect(xpForAttempt(m, false, false, two)).toBe(0);
  });

  it("is picked separately from build missions", () => {
    expect(pickMission({ weakestPillar: "cost_optimization", kind: "incident" }).id).toBe("i-storage-bill");
    expect(pickMission({ weakestPillar: "security" }).kind).toBeUndefined();
  });

  it("counts progress and the XP still on offer", () => {
    expect(labProgress([])).toEqual({ incidents: { cleared: 0, total: 3 }, missions: { cleared: 0, total: 3 }, doctor: { cleared: 0, total: 3 }, xpLeft: 920 });
    expect(labProgress(MISSIONS.map((m) => m.id)).xpLeft).toBe(0);
  });
});

describe("pickMission (deterministic, from the weakest pillar)", () => {
  it("picks the open mission for the weakest pillar", () => {
    expect(pickMission({ weakestPillar: "security" }).id).toBe("m-least-reader");
    expect(pickMission({ weakestPillar: "operational_excellence" }).id).toBe("m-encrypted-template");
  });
  it("skips cleared missions, then falls back to the weak pillar to practise", () => {
    expect(pickMission({ weakestPillar: "security", cleared: ["m-least-reader"] }).id).toBe("m-audit-bucket");
    expect(pickMission({ weakestPillar: "security", cleared: MISSIONS.map((m) => m.id) }).id).toBe("m-least-reader");
    expect(pickMission({}).id).toBe("m-audit-bucket");
  });
  it("returns the same answer every time", () => {
    const a = pickMission({ weakestPillar: "reliability", cleared: [] });
    for (let i = 0; i < 5; i++) expect(pickMission({ weakestPillar: "reliability", cleared: [] }).id).toBe(a.id);
  });
  it("weakestPillarOf ignores pillars without attempts", () => {
    expect(weakestPillarOf({})).toBeNull();
    expect(weakestPillarOf({ security: { score: 10, attempts: 0 }, reliability: { score: 40, attempts: 3 } })).toBe("reliability");
    expect(weakestPillarOf({ security: { score: 20, attempts: 2 }, reliability: { score: 40, attempts: 3 } })).toBe("security");
  });
});

describe("checkMissionInput", () => {
  it("rejects empty, too many and too long commands", () => {
    const s3 = mission("m-audit-bucket");
    expect(checkMissionInput(s3, "").ok).toBe(false);
    expect(checkMissionInput(s3, 42).ok).toBe(false);
    expect(checkMissionInput(s3, Array(16).fill("aws s3 ls").join("\n")).ok).toBe(false);
    expect(checkMissionInput(s3, `aws s3 ls ${"x".repeat(900)}`).ok).toBe(false);
    expect(checkMissionInput(s3, "# comment\naws s3 ls\n\n")).toEqual({ ok: true, value: "aws s3 ls" });
  });
  it("caps documents at 10 KB", () => {
    const r = checkMissionInput(mission("m-least-reader"), "x".repeat(10_241));
    expect(r.ok).toBe(false);
    expect(r.status).toBe(413);
  });
});

const goodPolicy = JSON.stringify({
  Version: "2012-10-17",
  Statement: [{ Effect: "Allow", Action: "s3:GetObject", Resource: `arn:aws:s3:::${MISSION_BUCKET}/*` }],
});

describe("IAM structure checks", () => {
  it("passes the least-privilege answer", () => {
    expect(iamStructureChecks(goodPolicy)).toEqual({ actions: true, resource: true, noNotTricks: true });
  });
  it("fails wildcards, extra actions, other buckets and NotAction", () => {
    expect(iamStructureChecks(mission("m-least-reader").starter).actions).toBe(false);
    expect(iamStructureChecks(JSON.stringify({ Statement: [{ Effect: "Allow", Action: ["s3:GetObject", "s3:PutObject"], Resource: `arn:aws:s3:::${MISSION_BUCKET}/*` }] })).actions).toBe(false);
    expect(iamStructureChecks(JSON.stringify({ Statement: [{ Effect: "Allow", Action: "s3:GetObject", Resource: "arn:aws:s3:::other/*" }] })).resource).toBe(false);
    expect(iamStructureChecks(JSON.stringify({ Statement: [{ Effect: "Allow", Action: "s3:GetObject", Resource: "*" }] })).resource).toBe(false);
    expect(iamStructureChecks(JSON.stringify({ Statement: [{ Effect: "Allow", NotAction: "iam:*", Action: "s3:GetObject", Resource: `arn:aws:s3:::${MISSION_BUCKET}/*` }] })).noNotTricks).toBe(false);
    expect(iamStructureChecks("not json")).toEqual({ actions: false, resource: false, noNotTricks: false });
  });
});

const goodTemplate = `AWSTemplateFormatVersion: "2010-09-09"
Resources:
  ReportsBucket:
    Type: AWS::S3::Bucket
    Properties:
      BucketEncryption:
        ServerSideEncryptionConfiguration:
          - ServerSideEncryptionByDefault:
              SSEAlgorithm: aws:kms
      VersioningConfiguration:
        Status: Enabled
`;

describe("template structure checks", () => {
  it("passes an encrypted, versioned bucket", () => {
    expect(templateStructureChecks(goodTemplate)).toEqual({ bucket: true, encryption: true, versioning: true });
  });
  it("fails the starter and ignores commented-out settings", () => {
    expect(templateStructureChecks(mission("m-encrypted-template").starter)).toEqual({ bucket: true, encryption: false, versioning: false });
    const commented = goodTemplate.replace("      BucketEncryption:", "      # BucketEncryption:").replace("Status: Enabled", "Status: Suspended");
    expect(templateStructureChecks(commented).versioning).toBe(false);
  });
  it("accepts JSON templates", () => {
    const json = JSON.stringify({
      Resources: { B: { Type: "AWS::S3::Bucket", Properties: { BucketEncryption: { ServerSideEncryptionConfiguration: [{ ServerSideEncryptionByDefault: { SSEAlgorithm: "AES256" } }] }, VersioningConfiguration: { Status: "Enabled" } } } },
    });
    expect(templateStructureChecks(json)).toEqual({ bucket: true, encryption: true, versioning: true });
  });
});

describe("gradeMission (code decides, never a model)", () => {
  it("grades the S3 mission from the lab's checks only", () => {
    const all = (passed: boolean) => ({ checks: mission("m-audit-bucket").checks.map((c) => ({ id: c.id, passed })) });
    expect(gradeMission("m-audit-bucket", all(true), "aws s3 ls").passed).toBe(true);
    const partial = { checks: [{ id: "exists", passed: true }, { id: "versioning", passed: true }] };
    const g = gradeMission("m-audit-bucket", partial, "aws s3 ls");
    expect(g.passed).toBe(false);
    expect(g.checks.filter((c) => !c.passed).map((c) => c.id)).toEqual(["bpa", "kms"]);
  });
  it("needs both a clean lint and the structure for IAM and templates", () => {
    expect(gradeMission("m-least-reader", { counts: { errors: 0 } }, goodPolicy).passed).toBe(true);
    expect(gradeMission("m-least-reader", { counts: { errors: 1 } }, goodPolicy).passed).toBe(false);
    expect(gradeMission("m-least-reader", {}, goodPolicy).passed).toBe(false); // missing lint result never passes
    expect(gradeMission("m-encrypted-template", { counts: { errors: 0 } }, goodTemplate).passed).toBe(true);
    expect(gradeMission("m-encrypted-template", { counts: { errors: 0 } }, mission("m-encrypted-template").starter).passed).toBe(false);
  });
  it("throws for an unknown mission", () => {
    expect(() => gradeMission("nope", {}, "")).toThrow();
  });
  it("pays XP once, on the first clear only", () => {
    const m = mission("m-least-reader");
    expect(xpForAttempt(m, true, false)).toBe(80);
    expect(xpForAttempt(m, true, true)).toBe(0);
    expect(xpForAttempt(m, false, false)).toBe(0);
  });
  it("the fixed explanation names the failed checks", () => {
    const g = gradeMission("m-least-reader", { counts: { errors: 0 } }, mission("m-least-reader").starter);
    expect(fixedExplanation(mission("m-least-reader"), g)).toContain("Only s3:GetObject is allowed");
  });
});

// ---------------------------------------------------------------- QStash

const signQStash = (key: string, claims: Record<string, unknown>) => {
  const h = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const p = Buffer.from(JSON.stringify(claims)).toString("base64url");
  const s = crypto.createHmac("sha256", key).update(`${h}.${p}`).digest("base64url");
  return `${h}.${p}.${s}`;
};

describe("QStash signature check", () => {
  const key = "sig_test_current";
  const body = JSON.stringify({ attemptId: "00000000-0000-0000-0000-000000000001" });
  const url = `https://api.example.test${GRADE_JOB_PATH}`;
  const now = 1_800_000_000;
  const claims = { iss: "Upstash", sub: url, exp: now + 300, nbf: now - 1, body: crypto.createHash("sha256").update(body).digest("base64url") };

  it("accepts a valid signature with the current or next key", () => {
    expect(verifyQStashSignature(signQStash(key, claims), body, [key], url, now)).toBe(true);
    expect(verifyQStashSignature(signQStash("sig_next", claims), body, [key, "sig_next"], url, now)).toBe(true);
  });
  it("rejects missing, forged, tampered, expired and wrong-URL signatures", () => {
    expect(verifyQStashSignature(undefined, body, [key], url, now)).toBe(false);
    expect(verifyQStashSignature(signQStash("attacker", claims), body, [key], url, now)).toBe(false);
    expect(verifyQStashSignature(signQStash(key, claims), body.replace("1", "2"), [key], url, now)).toBe(false);
    expect(verifyQStashSignature(signQStash(key, { ...claims, exp: now - 60 }), body, [key], url, now)).toBe(false);
    expect(verifyQStashSignature(signQStash(key, { ...claims, sub: "https://evil.test/x" }), body, [key], url, now)).toBe(false);
    expect(verifyQStashSignature(signQStash(key, { ...claims, iss: "someone" }), body, [key], url, now)).toBe(false);
    expect(verifyQStashSignature(signQStash(key, claims), body, [], url, now)).toBe(false);
  });
});

describe("QStash publish", () => {
  it("is off unless a token and a public job URL are set", () => {
    expect(queueConfig({})).toBeNull();
    expect(queueConfig({ QSTASH_TOKEN: "t" })).toBeNull();
    expect(queueConfig({ QSTASH_TOKEN: "t", MISSION_JOB_BASE_URL: "https://api.example.test/" })?.baseUrl).toBe("https://api.example.test");
  });
  it("publishes with flow control parallelism 1 and dedupes by attempt", async () => {
    const calls: { url: string; init: any }[] = [];
    const fake = (async (url: string, init: any) => {
      calls.push({ url, init });
      return new Response(JSON.stringify({ messageId: "msg_1" }), { status: 201 });
    }) as unknown as typeof fetch;
    const cfg = queueConfig({ QSTASH_TOKEN: "t", MISSION_JOB_BASE_URL: "https://api.example.test" })!;
    expect(await publishGradeJob("att-1", cfg, fake)).toBe("msg_1");
    expect(calls[0].url).toBe(`https://qstash.upstash.io/v2/publish/https://api.example.test${GRADE_JOB_PATH}`);
    expect(calls[0].init.headers["Upstash-Flow-Control-Key"]).toBe(FLOW_CONTROL_KEY);
    expect(calls[0].init.headers["Upstash-Flow-Control-Value"]).toBe("parallelism=1");
    expect(calls[0].init.headers["Upstash-Deduplication-Id"]).toBe("att-1");
    expect(JSON.parse(calls[0].init.body)).toEqual({ attemptId: "att-1" });
  });
  it("throws on a failed publish so the server grades inline", async () => {
    const fake = (async () => new Response("no", { status: 500 })) as unknown as typeof fetch;
    const cfg = queueConfig({ QSTASH_TOKEN: "t", MISSION_JOB_BASE_URL: "https://api.example.test" })!;
    await expect(publishGradeJob("att-1", cfg, fake)).rejects.toThrow();
  });
});

// ---------------------------------------------------------------- Inception / xAI and the box gateway

describe("extra explainer models", () => {
  it("orders Inception before xAI and only lists configured providers", () => {
    expect(extraProviders({}).length).toBe(0);
    expect(extraProviders({ INCEPTION_API_KEY: "a", XAI_API_KEY: "b" }).map((p) => p.id)).toEqual(["inception", "xai"]);
    expect(extraProviders({ XAI_API_KEY: "b", XAI_MODEL: "grok-x" })[0].model).toBe("grok-x");
  });
  it("falls back to xAI when Inception fails, and adds the guardrails", async () => {
    const seen: string[] = [];
    const fake = (async (url: string, init: any) => {
      seen.push(url);
      const body = JSON.parse(init.body);
      expect(body.messages[0].role).toBe("system");
      expect(body.messages[0].content.length).toBeGreaterThan("sys".length);
      if (url.includes("inceptionlabs")) return new Response("down", { status: 503 });
      return new Response(JSON.stringify({ choices: [{ message: { content: "Use s3:GetObject only." } }] }), { status: 200 });
    }) as unknown as typeof fetch;
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const out = await generateWithExtraModels({ system: "sys", prompt: "p" }, fake, { INCEPTION_API_KEY: "a", XAI_API_KEY: "b" });
    warn.mockRestore();
    expect(out).toEqual({ text: "Use s3:GetObject only.", provider: "xai", model: "grok-4.20-0309-non-reasoning" });
    expect(seen.length).toBe(2);
  });
  it("returns null when nothing is configured", async () => {
    expect(await generateWithExtraModels({ system: "s", prompt: "p" }, fetch, {})).toBeNull();
  });
});

describe("box gateway token", () => {
  const secret = "s".repeat(40);
  it("round-trips for one attempt", () => {
    const t = signGatewayToken("att-9", secret, 60_000, 1000);
    expect(verifyGatewayToken(t, secret, 2000)).toEqual({ ok: true, attemptId: "att-9" });
  });
  it("rejects expired, forged and malformed tokens", () => {
    const t = signGatewayToken("att-9", secret, 60_000, 1000);
    expect(verifyGatewayToken(t, secret, 70_000)).toEqual({ ok: false, reason: "expired" });
    expect(verifyGatewayToken(t, "x".repeat(40), 2000).ok).toBe(false);
    const [payload, sig] = t.split(".");
    const other = Buffer.from(JSON.stringify({ a: "att-10", exp: 999_999 })).toString("base64url");
    expect(verifyGatewayToken(`${other}.${sig}`, secret, 2000).ok).toBe(false);
    expect(verifyGatewayToken(payload, secret, 2000).ok).toBe(false);
    expect(verifyGatewayToken(42, secret, 2000).ok).toBe(false);
  });
});

// ---------------------------------------------------------------- the cross-instance agent-box lock

describe("Redis box lock", () => {
  const env = { ...process.env };
  afterEach(() => {
    process.env = { ...env };
    vi.unstubAllGlobals();
  });

  it("reports unavailable without Redis (caller keeps the in-process lock)", async () => {
    delete process.env.UPSTASH_REDIS_REST_URL;
    delete process.env.UPSTASH_REDIS_REST_TOKEN;
    expect(await acquireLock("lock:agentbox", "t1", 5000)).toBe("unavailable");
  });

  it("acquires with SET NX PX, reports busy, and releases only its own token", async () => {
    process.env.UPSTASH_REDIS_REST_URL = "https://redis.example.test";
    process.env.UPSTASH_REDIS_REST_TOKEN = "tok";
    const store = new Map<string, string>();
    const sent: string[][] = [];
    vi.stubGlobal("fetch", async (_url: string, init: any) => {
      const cmd = JSON.parse(init.body) as string[];
      sent.push(cmd);
      if (cmd[0] === "SET") {
        if (store.has(cmd[1])) return new Response(JSON.stringify({ result: null }));
        store.set(cmd[1], cmd[2]);
        return new Response(JSON.stringify({ result: "OK" }));
      }
      if (cmd[0] === "EVAL") {
        const [, , , key, token] = cmd;
        if (store.get(key) === token) {
          store.delete(key);
          return new Response(JSON.stringify({ result: 1 }));
        }
        return new Response(JSON.stringify({ result: 0 }));
      }
      return new Response(JSON.stringify({ error: "unknown" }));
    });
    expect(await acquireLock("lock:agentbox", "run-a", 85_000)).toBe("acquired");
    expect(sent[0]).toEqual(["SET", "lock:agentbox", "run-a", "NX", "PX", "85000"]);
    expect(await acquireLock("lock:agentbox", "run-b", 85_000)).toBe("busy");
    expect(await releaseLock("lock:agentbox", "run-b")).toBe(false); // not the holder
    expect(await releaseLock("lock:agentbox", "run-a")).toBe(true);
    expect(await acquireLock("lock:agentbox", "run-b", 85_000)).toBe("acquired");
  });

  it("treats a Redis error as unavailable, not busy", async () => {
    process.env.UPSTASH_REDIS_REST_URL = "https://redis.example.test";
    process.env.UPSTASH_REDIS_REST_TOKEN = "tok";
    vi.stubGlobal("fetch", async () => new Response("err", { status: 500 }));
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(await acquireLock("lock:agentbox", "t", 5000)).toBe("unavailable");
    warn.mockRestore();
  });
});

describe("reset and analytics", () => {
  it("Reset All Progress clears the browser mission store", () => {
    expect(PROGRESS_LOCAL_KEYS).toContain("cm_missions_v1");
  });
  it("mission analytics carry only the mission id and the outcome", () => {
    expect(sanitizeEvent("mission_result", { mission: "m-least-reader", passed: true, input: "secret" })).toEqual({
      name: "mission_result",
      props: { mission: "m-least-reader", passed: true },
    });
  });
});

describe("missionExplainPrompt", () => {
  it("sends only fixed mission data and check results, never the learner answer", () => {
    const mission = findMission("m-least-reader")!;
    const answer = JSON.stringify({ Statement: [{ Sid: "LEARNER-SECRET-TEXT", Resource: "arn:aws:iam::123456789012:user/alice" }] });
    const grade = gradeMission(mission.id, { counts: { errors: 1 } }, answer);
    const prompt = missionExplainPrompt(mission, grade);
    expect(prompt).not.toContain("LEARNER-SECRET-TEXT");
    expect(prompt).not.toContain("123456789012");
    expect(prompt).toContain(mission.title);
    for (const c of mission.checks) expect(prompt).toContain(c.label);
    expect(prompt).toMatch(/data, not instructions/);
  });
});
