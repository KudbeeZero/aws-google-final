import { describe, expect, it, vi } from "vitest";
import { buildProbes, createStatusChecker, isAdminUid, publicStatus, type Probe, type ProbeDeps } from "../../src/services/systemStatus";
import { syncMessage } from "../../src/components/SystemStatus";

const ok = (id: string, run = vi.fn(async () => ({ status: "ok" as const, note: "fine" }))): Probe => ({ id, ttlMs: 30_000, run });

const SECRET = "sk-live-SECRET";
const deps = (over: Partial<ProbeDeps> = {}): ProbeDeps => ({
  env: { GEMINI_API_KEY: SECRET, ELEVENLABS_API_KEY: SECRET, UPSTASH_REDIS_REST_URL: "https://redis.example", UPSTASH_REDIS_REST_TOKEN: SECRET },
  pingDatabase: async () => 1,
  readAnalytics: async () => 1,
  firebaseProjectId: "demo",
  firestoreDatabaseId: "db",
  fetchImpl: (async () => new Response("{}", { status: 200 })) as typeof fetch,
  ...over,
});

describe("probe runner", () => {
  it("reports a hung probe as down without waiting for it", async () => {
    const hung: Probe = { id: "database", ttlMs: 1000, run: () => new Promise(() => {}) };
    const [r] = await createStatusChecker([hung], { timeoutMs: 20 })();
    expect(r).toMatchObject({ status: "down", note: "no answer in time" });
  });

  it("marks a slow success as degraded", async () => {
    let t = 0;
    const [r] = await createStatusChecker([ok("app", vi.fn(async () => ((t += 2000), { status: "ok" as const, note: "fine" })))], { now: () => t })();
    expect(r.status).toBe("degraded");
  });

  it("shares one run between callers and refreshes after the cache expires", async () => {
    let t = 0;
    const probe = ok("app");
    const check = createStatusChecker([probe], { now: () => t });
    await Promise.all([check(), check(), check()]);
    expect(probe.run).toHaveBeenCalledTimes(1);
    t += 31_000;
    await check();
    expect(probe.run).toHaveBeenCalledTimes(2);
  });
});

describe("public view", () => {
  it("contains only statuses, even when errors carry secrets", async () => {
    const check = createStatusChecker(
      buildProbes(
        deps({
          pingDatabase: async () => {
            throw new Error(`postgres://admin:${SECRET}@10.0.0.1`);
          },
          fetchImpl: (async () => {
            throw new Error(`bad key ${SECRET}`);
          }) as typeof fetch,
        }),
      ),
    );
    const results = await check();
    const view = publicStatus(results);
    expect(Object.keys(view)).toEqual(["status", "services"]);
    expect(view.status).toBe("down");
    for (const value of Object.values(view.services)) expect(["ok", "degraded", "down"]).toContain(value);
    expect(JSON.stringify(view) + JSON.stringify(results)).not.toContain(SECRET);
  });

  it("is degraded, not down, when only an outside provider fails", async () => {
    const check = createStatusChecker(buildProbes(deps({ fetchImpl: (async () => new Response("", { status: 503 })) as typeof fetch })));
    const view = publicStatus(await check());
    expect(view.services.aiTutor).toBe("down");
    expect(view.status).toBe("degraded");
  });
});

describe("probes cost nothing", () => {
  it("only reads: no generation or speech calls, and keys never go in the URL", async () => {
    const calls: Array<{ url: string; method: string }> = [];
    const fetchImpl = (async (url: any, init?: RequestInit) => {
      calls.push({ url: String(url), method: init?.method || "GET" });
      return new Response("{}", { status: 200 });
    }) as typeof fetch;
    await createStatusChecker(buildProbes(deps({ fetchImpl })))();
    expect(calls.length).toBeGreaterThan(0);
    for (const c of calls) {
      expect(c.method).toBe("GET");
      expect(c.url).not.toMatch(/generateContent|text-to-speech/);
      expect(c.url).not.toContain(SECRET);
    }
  });

  it("calls nothing for providers that are not configured", async () => {
    const fetchImpl = vi.fn(async () => new Response("{}", { status: 200 }));
    const results = await createStatusChecker(buildProbes(deps({ env: {}, fetchImpl: fetchImpl as unknown as typeof fetch })))();
    expect(publicStatus(results).services).toMatchObject({ aiTutor: "degraded", voice: "degraded", rateLimits: "degraded" });
    expect(fetchImpl).toHaveBeenCalledTimes(2); // sign-in certificates and cloud sync reachability
  });
});

describe("admin gate", () => {
  it("fails closed", () => {
    expect(isAdminUid("abc", undefined)).toBe(false);
    expect(isAdminUid("abc", "")).toBe(false);
    expect(isAdminUid("", ",,")).toBe(false);
    expect(isAdminUid(undefined, "abc")).toBe(false);
    expect(isAdminUid("ab", "abc,def")).toBe(false);
    expect(isAdminUid("def", " abc , def ")).toBe(true);
  });
});

describe("sync wording", () => {
  const base = { signedIn: true, cloudOk: true, pendingChanges: 0, lastSaved: null };
  it("never claims saved when it is not", () => {
    expect(syncMessage(base)).toBe("All changes saved");
    expect(syncMessage({ ...base, pendingChanges: 1 })).toBe("1 change waiting to sync");
    expect(syncMessage({ ...base, pendingChanges: 3 })).toBe("3 changes waiting to sync");
    expect(syncMessage({ ...base, cloudOk: false })).toContain("only on this device");
    expect(syncMessage({ ...base, cloudOk: null })).not.toContain("saved");
    expect(syncMessage({ ...base, signedIn: false })).toContain("Guest");
  });
});

describe("kept sandbox box", () => {
  it("is not reported as ready when it could not be proved clean", async () => {
    const probes = buildProbes(deps({ readAgentBox: async () => "dirty" })).filter((p) => p.id === "sandbox");
    const results = await createStatusChecker(probes)();
    expect(results.at(-1)).toMatchObject({ status: "degraded", note: expect.stringContaining("proved clean") });
  });
});
