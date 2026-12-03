// System status probes. SERVER-SIDE ONLY (the component imports types only).
//
// Rules: every probe is a free read (a ping, a SELECT, a model list). Nothing here may generate text or audio.
// Results are cached and shared between callers, so the public endpoint cannot be used to hammer a provider.
// The public view carries only ok/degraded/down; notes come from fixed strings, never from errors or responses.

export type ServiceStatus = "ok" | "degraded" | "down";

export interface ProbeOutcome {
  status: ServiceStatus;
  note: string;
}

export interface Probe {
  id: string;
  /** How long a result is reused. Outside providers get a longer life. */
  ttlMs: number;
  run: (signal: AbortSignal) => Promise<ProbeOutcome>;
}

export interface ProbeResult extends ProbeOutcome {
  id: string;
  latencyMs: number;
  checkedAt: string;
}

export interface PublicStatus {
  status: ServiceStatus;
  services: Record<string, ServiceStatus>;
}

export const PROBE_TIMEOUT_MS = 2_500;
export const SLOW_MS = 1_500;
const LOCAL_TTL = 30_000;
const PROVIDER_TTL = 5 * 60_000;

async function runOne(probe: Probe, timeoutMs: number, now: () => number): Promise<ProbeResult> {
  const started = now();
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<ProbeOutcome>((resolve) => {
    timer = setTimeout(() => {
      controller.abort();
      resolve({ status: "down", note: "no answer in time" });
    }, timeoutMs);
  });
  let outcome: ProbeOutcome;
  try {
    outcome = await Promise.race([probe.run(controller.signal), timeout]);
  } catch {
    outcome = { status: "down", note: "check failed" };
  } finally {
    clearTimeout(timer);
  }
  const latencyMs = Math.max(0, now() - started);
  if (outcome.status === "ok" && latencyMs > SLOW_MS) outcome = { status: "degraded", note: "responding slowly" };
  return { id: probe.id, ...outcome, latencyMs, checkedAt: new Date(now()).toISOString() };
}

export function createStatusChecker(probes: Probe[], options: { timeoutMs?: number; now?: () => number } = {}) {
  const now = options.now || Date.now;
  const timeoutMs = options.timeoutMs ?? PROBE_TIMEOUT_MS;
  const cache = new Map<string, { expires: number; result: Promise<ProbeResult> }>();
  return (): Promise<ProbeResult[]> =>
    Promise.all(
      probes.map((probe) => {
        const hit = cache.get(probe.id);
        if (hit && hit.expires > now()) return hit.result;
        // Cache the promise, so callers arriving during a check share it.
        const result = runOne(probe, timeoutMs, now);
        cache.set(probe.id, { expires: now() + probe.ttlMs, result });
        return result;
      }),
    );
}

export function publicStatus(results: ProbeResult[]): PublicStatus {
  const services: Record<string, ServiceStatus> = {};
  for (const r of results) services[r.id] = r.status;
  // The app cannot save signed-in progress without its database; anything else failing leaves it usable.
  const status: ServiceStatus = services.database === "down" ? "down" : results.every((r) => r.status === "ok") ? "ok" : "degraded";
  return { status, services };
}

/** Detailed results are for the owner only. An unset or empty allowlist admits nobody. */
export function isAdminUid(uid: unknown, allowlist: string | undefined): boolean {
  if (typeof uid !== "string" || !uid) return false;
  return (allowlist || "").split(",").map((s) => s.trim()).filter(Boolean).includes(uid);
}

export interface ProbeDeps {
  env: Record<string, string | undefined>;
  pingDatabase: () => Promise<unknown>;
  readAnalytics: () => Promise<unknown>;
  firebaseProjectId: string;
  firestoreDatabaseId: string;
  /** State of the long-lived sandbox box (a list call that never wakes it); omit when not wired. */
  readAgentBox?: () => Promise<string>;
  fetchImpl?: typeof fetch;
}

const unquote = (v: string | undefined) => (v || "").replace(/^"|"$/g, "");

export function buildProbes(deps: ProbeDeps): Probe[] {
  const http = deps.fetchImpl || fetch;
  const local = (id: string, run: Probe["run"]): Probe => ({ id, ttlMs: LOCAL_TTL, run });
  const provider = (id: string, run: Probe["run"]): Probe => ({ id, ttlMs: PROVIDER_TTL, run });
  const fromHttp = (code: number, rejected: ServiceStatus): ProbeOutcome => {
    if (code >= 200 && code < 300) return { status: "ok", note: "reachable" };
    if (code === 429) return { status: "degraded", note: "rate limited" };
    if (code === 401 || code === 403) return { status: rejected, note: "the key was rejected or lacks read access" };
    return { status: "down", note: "unexpected reply" };
  };

  return [
    local("app", async () => ({ status: "ok", note: "serving requests" })),
    local("database", async () => {
      await deps.pingDatabase();
      return { status: "ok", note: "query answered" };
    }),
    local("analytics", async () => {
      await deps.readAnalytics();
      return { status: "ok", note: "event table readable" };
    }),
    local("rateLimits", async (signal) => {
      const url = unquote(deps.env.UPSTASH_REDIS_REST_URL).replace(/\/+$/, "");
      const token = unquote(deps.env.UPSTASH_REDIS_REST_TOKEN);
      if (!url || !token) return { status: "degraded", note: "shared counters not configured; using in-memory limits" };
      const res = await http(`${url}/ping`, { headers: { Authorization: `Bearer ${token}` }, signal });
      return fromHttp(res.status, "down");
    }),
    provider("signIn", async (signal) => {
      // The public certificates used to verify sign-in tokens.
      const res = await http("https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com", { signal });
      return fromHttp(res.status, "down");
    }),
    provider("cloudSync", async (signal) => {
      if (!deps.firebaseProjectId) return { status: "degraded", note: "not configured" };
      // Reachability only: an unauthenticated request is expected to be refused.
      const url = `https://firestore.googleapis.com/v1/projects/${deps.firebaseProjectId}/databases/${deps.firestoreDatabaseId || "(default)"}/documents/status/ping`;
      const res = await http(url, { signal });
      if (res.status === 429) return { status: "degraded", note: "rate limited" };
      return res.status < 500 ? { status: "ok", note: "reachable (reads and writes not tested)" } : { status: "down", note: "unexpected reply" };
    }),
    provider("aiTutor", async (signal) => {
      const key = unquote(deps.env.GEMINI_API_KEY);
      if (!key) return { status: "degraded", note: "not configured; offline answers only" };
      const res = await http("https://generativelanguage.googleapis.com/v1beta/models?pageSize=1", { headers: { "x-goog-api-key": key }, signal });
      return fromHttp(res.status, "down");
    }),
    provider("voice", async (signal) => {
      const key = unquote(deps.env.ELEVENLABS_API_KEY || deps.env.ELEVEN_LABS_API_KEY);
      if (!key) return { status: "degraded", note: "not configured; fallback voices only" };
      const res = await http("https://api.elevenlabs.io/v1/models", { headers: { "xi-api-key": key }, signal });
      return fromHttp(res.status, "degraded");
    }),
    ...(deps.readAgentBox
      ? [
          provider("sandbox", async () => {
            const state = await deps.readAgentBox!();
            if (state === "not_configured") return { status: "degraded", note: "agent box not configured; labs use throwaway boxes" };
            if (state === "missing" || state === "error" || state === "deleted") return { status: "degraded", note: "agent box unavailable; labs use throwaway boxes" };
            if (state === "dirty") return { status: "degraded", note: "agent box could not be proved clean; labs use throwaway boxes" };
            return { status: "ok", note: state === "paused" ? "agent box paused; wakes on the next run" : "agent box ready" };
          }),
        ]
      : []),
  ];
}
