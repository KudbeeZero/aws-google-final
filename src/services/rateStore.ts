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

/**
 * Atomically increments `key` and makes sure it expires after `ttlSeconds`.
 * Returns the new count, or null when Redis is unavailable (caller must fall back).
 */
export async function incrementCounter(key: string, ttlSeconds: number): Promise<number | null> {
  const cfg = redisConfig();
  if (!cfg) return null;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REDIS_TIMEOUT_MS);
  try {
    const res = await fetch(`${cfg.url}/pipeline`, {
      method: "POST",
      headers: { Authorization: `Bearer ${cfg.token}`, "Content-Type": "application/json" },
      body: JSON.stringify([
        ["INCR", key],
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
