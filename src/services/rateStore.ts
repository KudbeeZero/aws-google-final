// Shared counters for rate limits and quotas, backed by Upstash Redis over its REST API.
// Uses plain fetch (no SDK) and fails open: if Redis is not configured or unreachable the caller
// falls back to its in-memory limit, so a Redis outage never takes the app down.

const REDIS_TIMEOUT_MS = 1000;
let lastWarnAt = 0;

const redisConfig = () => {
  const url = process.env.UPSTASH_REDIS_REST_URL?.replace(/^"|"$/g, "").replace(/\/+$/, "");
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.replace(/^"|"$/g, "");
  return url && token ? { url, token } : null;
};

export const isRedisRateStoreConfigured = (): boolean => redisConfig() !== null;

async function redisCommand(cmd: string[]): Promise<{ result?: unknown; error?: string } | null> {
  const cfg = redisConfig();
  if (!cfg) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REDIS_TIMEOUT_MS);
  try {
    const res = await fetch(cfg.url, {
      method: "POST",
      headers: { Authorization: `Bearer ${cfg.token}`, "Content-Type": "application/json" },
      body: JSON.stringify(cmd),
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`Redis HTTP ${res.status}`);
    return (await res.json()) as { result?: unknown; error?: string };
  } catch (err: any) {
    const now = Date.now();
    if (now - lastWarnAt > 60_000) {
      lastWarnAt = now;
      console.warn("[rateStore] Redis unavailable:", err?.message || err);
    }
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export type LockResult = "acquired" | "busy" | "unavailable";

/**
 * Takes a lock shared by every server instance (`SET key token NX PX ttl`). "unavailable" means Redis is not
 * configured or unreachable, and the caller decides whether to fall back to an in-process lock.
 */
export async function acquireLock(key: string, token: string, ttlMs: number): Promise<LockResult> {
  const out = await redisCommand(["SET", key, token, "NX", "PX", String(Math.max(1000, Math.floor(ttlMs)))]);
  if (!out || out.error) return "unavailable";
  return out.result === "OK" ? "acquired" : "busy";
}

// Deletes the lock only if this caller still holds it, so an expired lock taken over by another run is never
// released by the slow run that lost it.
const RELEASE_SCRIPT = "if redis.call('GET', KEYS[1]) == ARGV[1] then return redis.call('DEL', KEYS[1]) else return 0 end";

export async function releaseLock(key: string, token: string): Promise<boolean> {
  const out = await redisCommand(["EVAL", RELEASE_SCRIPT, "1", key, token]);
  return Boolean(out && !out.error && out.result === 1);
}

// Appends to a capped, expiring list in one step. Returns the new item's index, -1 when the list is full.
const APPEND_SCRIPT =
  "local n = redis.call('LLEN', KEYS[1]) if n >= tonumber(ARGV[2]) then return -1 end " +
  "redis.call('RPUSH', KEYS[1], ARGV[1]) redis.call('PEXPIRE', KEYS[1], ARGV[3]) return n";

/** Shared event list (Live Box). Returns the index, -1 when full, or null when Redis is unavailable. */
export async function appendToList(key: string, value: string, maxItems: number, ttlMs: number): Promise<number | null> {
  const out = await redisCommand(["EVAL", APPEND_SCRIPT, "1", key, value, String(maxItems), String(Math.max(1000, Math.floor(ttlMs)))]);
  if (!out || out.error || typeof out.result !== "number") return null;
  return out.result;
}

/** Items from index `from` to the end, or null when Redis is unavailable. */
export async function readList(key: string, from: number): Promise<string[] | null> {
  const out = await redisCommand(["LRANGE", key, String(Math.max(0, Math.floor(from))), "-1"]);
  if (!out || out.error || !Array.isArray(out.result)) return null;
  return out.result.map(String);
}

/**
 * Atomically increments `key` and makes sure it expires after `ttlSeconds`.
 * Returns the new count, or null when Redis is unavailable (caller must fall back).
 */
export async function incrementCounter(key: string, ttlSeconds: number, by = 1): Promise<number | null> {
  const cfg = redisConfig();
  if (!cfg) return null;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REDIS_TIMEOUT_MS);
  try {
    const res = await fetch(`${cfg.url}/pipeline`, {
      method: "POST",
      headers: { Authorization: `Bearer ${cfg.token}`, "Content-Type": "application/json" },
      body: JSON.stringify([
        ["INCRBY", key, String(Math.max(1, Math.ceil(by)))],
        ["EXPIRE", key, String(ttlSeconds), "NX"],
      ]),
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`Redis HTTP ${res.status}`);
    const out = (await res.json()) as Array<{ result?: number; error?: string }>;
    if (out[0]?.error || typeof out[0]?.result !== "number") throw new Error(out[0]?.error || "bad INCR reply");
    return out[0].result;
  } catch (err: any) {
    const now = Date.now();
    if (now - lastWarnAt > 60_000) {
      lastWarnAt = now;
      console.warn("[rateStore] Redis unavailable, using in-memory limits:", err?.message || err);
    }
    return null;
  } finally {
    clearTimeout(timer);
  }
}
