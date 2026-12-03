// Mission grading queue on Upstash QStash (REST via fetch, no SDK; the server bundle is CommonJS).
//
// A submit publishes { attemptId } to our signed job route with flow control key "agentbox" and parallelism 1,
// so only one grading run uses the agent box at a time across every server instance. QStash needs a public
// HTTPS callback, so this is used only when MISSION_JOB_BASE_URL is set (the deployed backend, or a tunnel to
// the QStash dev server). Otherwise the server grades inline behind the Redis box lock.
import crypto from "node:crypto";

const clean = (v: string | undefined) => v?.replace(/^"|"$/g, "") || undefined;

export const GRADE_JOB_PATH = "/api/jobs/grade-mission";
export const HYGIENE_JOB_PATH = "/api/jobs/box-hygiene";
export const FLOW_CONTROL_KEY = "agentbox";

export interface QueueConfig {
  qstashUrl: string;
  token: string;
  baseUrl: string;
}

export function queueConfig(env: NodeJS.ProcessEnv = process.env): QueueConfig | null {
  const token = clean(env.QSTASH_TOKEN);
  const baseUrl = clean(env.MISSION_JOB_BASE_URL)?.replace(/\/+$/, "");
  if (!token || !baseUrl || !/^https?:\/\//.test(baseUrl)) return null;
  return { qstashUrl: (clean(env.QSTASH_URL) || "https://qstash.upstash.io").replace(/\/+$/, ""), token, baseUrl };
}

/** Publishes one grading job. Returns the QStash message id. Throws on failure (the caller grades inline). */
export async function publishGradeJob(attemptId: string, cfg: QueueConfig, fetchImpl: typeof fetch = fetch): Promise<string> {
  const destination = `${cfg.baseUrl}${GRADE_JOB_PATH}`;
  const res = await fetchImpl(`${cfg.qstashUrl}/v2/publish/${destination}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${cfg.token}`,
      "Content-Type": "application/json",
      "Upstash-Retries": "2",
      "Upstash-Deduplication-Id": attemptId,
      "Upstash-Flow-Control-Key": FLOW_CONTROL_KEY,
      "Upstash-Flow-Control-Value": "parallelism=1",
      "Upstash-Timeout": "90s",
    },
    body: JSON.stringify({ attemptId }),
  });
  if (!res.ok) throw new Error(`QStash publish HTTP ${res.status}`);
  const json: any = await res.json().catch(() => ({}));
  return String(json?.messageId || "");
}

// ---------------------------------------------------------------- signature check (QStash JWT, HS256)

export function signingKeys(env: NodeJS.ProcessEnv = process.env): string[] {
  return [clean(env.QSTASH_CURRENT_SIGNING_KEY), clean(env.QSTASH_NEXT_SIGNING_KEY)].filter((k): k is string => Boolean(k));
}

const b64urlDecode = (s: string) => Buffer.from(s, "base64url");

function verifyWithKey(jwt: string, key: string, rawBody: string, expectedUrl: string | null, nowSec: number): boolean {
  const parts = jwt.split(".");
  if (parts.length !== 3) return false;
  const [h, p, s] = parts;
  let header: any;
  let claims: any;
  try {
    header = JSON.parse(b64urlDecode(h).toString("utf8"));
    claims = JSON.parse(b64urlDecode(p).toString("utf8"));
  } catch {
    return false;
  }
  if (header?.alg !== "HS256") return false;
  const expected = crypto.createHmac("sha256", key).update(`${h}.${p}`).digest();
  const given = b64urlDecode(s);
  if (given.length !== expected.length || !crypto.timingSafeEqual(given, expected)) return false;
  if (claims?.iss !== "Upstash") return false;
  const skew = 5;
  if (typeof claims?.exp !== "number" || claims.exp + skew < nowSec) return false;
  if (typeof claims?.nbf === "number" && claims.nbf - skew > nowSec) return false;
  if (expectedUrl && claims?.sub !== expectedUrl) return false;
  const bodyHash = crypto.createHash("sha256").update(rawBody).digest("base64url");
  return String(claims?.body || "").replace(/=+$/, "") === bodyHash;
}

/**
 * Verifies an Upstash-Signature header against the raw request body with the current or next signing key.
 * `expectedUrl` (the public URL of this route) is checked against the token's subject when known.
 */
export function verifyQStashSignature(
  signature: unknown,
  rawBody: string,
  keys: string[],
  expectedUrl: string | null,
  nowSec = Math.floor(Date.now() / 1000),
): boolean {
  if (typeof signature !== "string" || signature.length > 4096 || keys.length === 0) return false;
  return keys.some((k) => verifyWithKey(signature, k, rawBody, expectedUrl, nowSec));
}
