// Live test of the shared box lock and the Live Box event list against REAL Upstash Redis, with several
// separate Node processes standing in for several server instances.
//
//   npm run redis:live-test
//
// Uses only keys under `test:redislive:<run>:`; never touches `lock:agentbox` or real `mission:ev:*` lists.
// Every key it creates is deleted in `finally`, and the run fails if any remain. Costs a few hundred Redis
// commands. Needs UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN in .env.
import "dotenv/config";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import { acquireLock, appendToList, isRedisRateStoreConfigured, readList, releaseLock } from "../src/services/rateStore.js";

const SELF = fileURLToPath(import.meta.url);
const INSTANCES = 6;

async function redis(cmd: string[]): Promise<any> {
  const url = process.env.UPSTASH_REDIS_REST_URL!.replace(/^"|"$/g, "").replace(/\/+$/, "");
  const token = process.env.UPSTASH_REDIS_REST_TOKEN!.replace(/^"|"$/g, "");
  const res = await fetch(url, { method: "POST", headers: { Authorization: `Bearer ${token}` }, body: JSON.stringify(cmd) });
  const json: any = await res.json();
  if (json.error) throw new Error(`redis error: ${json.error}`);
  return json.result;
}

// ------------------------------------------------------------------ child: one "server instance"
async function child(mode: string, key: string, startAt: number, id: string) {
  await new Promise((r) => setTimeout(r, Math.max(0, startAt - Date.now())));
  if (mode === "lock") {
    const token = randomUUID();
    const result = await acquireLock(key, token, 10_000);
    // Hold the lock briefly, then release it, like a short box run.
    if (result === "acquired") {
      await new Promise((r) => setTimeout(r, 1500));
      const released = await releaseLock(key, token);
      process.stdout.write(JSON.stringify({ id, result, released }));
    } else {
      process.stdout.write(JSON.stringify({ id, result }));
    }
    return;
  }
  if (mode === "append") {
    const seqs: (number | null)[] = [];
    for (let i = 0; i < 5; i++) seqs.push(await appendToList(key, JSON.stringify({ from: id, i }), 20, 60_000));
    process.stdout.write(JSON.stringify({ id, seqs }));
  }
}

function runChildren(mode: string, key: string): Promise<any[]> {
  const startAt = Date.now() + 1500; // all children fire at the same moment
  return Promise.all(
    Array.from({ length: INSTANCES }, (_, i) =>
      new Promise<any>((resolve, reject) => {
        const p = spawn(process.execPath, ["--import", "tsx", SELF, "--child", mode, key, String(startAt), `i${i}`], { stdio: ["ignore", "pipe", "inherit"] });
        let out = "";
        p.stdout.on("data", (d) => (out += d));
        p.on("error", reject);
        p.on("close", (code) => (code === 0 ? resolve(JSON.parse(out)) : reject(new Error(`child i${i} exited ${code}`))));
      }),
    ),
  );
}

// ------------------------------------------------------------------ parent
async function main() {
  if (!isRedisRateStoreConfigured()) {
    console.error("Redis is not configured (UPSTASH_REDIS_REST_URL / TOKEN). Nothing tested.");
    process.exitCode = 2;
    return;
  }
  const prefix = `test:redislive:${randomUUID().slice(0, 8)}:`;
  const lockKey = `${prefix}lock`;
  const listKey = `${prefix}events`;
  let failures = 0;
  const check = (ok: boolean, label: string) => {
    console.log(`${ok ? "PASS" : "FAIL"}  ${label}`);
    if (!ok) failures++;
  };

  try {
    // 1. Several instances race for the box lock at the same instant: exactly one wins.
    const lockRuns = await runChildren("lock", lockKey);
    const winners = lockRuns.filter((r) => r.result === "acquired");
    check(winners.length === 1, `${INSTANCES} processes race for one lock: exactly one acquired (got ${winners.length})`);
    check(lockRuns.filter((r) => r.result === "busy").length === INSTANCES - 1, "every other process saw busy (none saw unavailable)");
    check(winners[0]?.released === true, "the winner released its own lock");
    check((await redis(["EXISTS", lockKey])) === 0, "the lock is gone after release");

    // 2. A stale holder cannot release a lock that someone else now holds.
    check((await acquireLock(lockKey, "holder-a", 1_200)) === "acquired", "holder A takes the lock with a 1.2 s TTL");
    check((await acquireLock(lockKey, "holder-b", 5_000)) === "busy", "holder B is refused while A holds it");
    await new Promise((r) => setTimeout(r, 1_600));
    check((await acquireLock(lockKey, "holder-b", 5_000)) === "acquired", "after A's TTL expires, B takes the lock (a crashed run frees the box)");
    check((await releaseLock(lockKey, "holder-a")) === false, "late A cannot release B's lock");
    check((await redis(["GET", lockKey])) === "holder-b", "B still holds it");
    check((await releaseLock(lockKey, "holder-b")) === true, "B releases its own lock");

    // 3. Several instances append Live Box events to one list at once: no lost or duplicated indexes, cap holds.
    const appendRuns = await runChildren("append", listKey);
    const seqs = appendRuns.flatMap((r) => r.seqs as (number | null)[]);
    const accepted = seqs.filter((s): s is number => typeof s === "number" && s >= 0).sort((a, b) => a - b);
    const full = seqs.filter((s) => s === -1).length;
    check(!seqs.includes(null), "no append fell back to memory (Redis answered every call)");
    check(accepted.length === 20 && accepted.every((s, i) => s === i), `${INSTANCES * 5} appends, cap 20: indexes 0..19 each given out once (got ${accepted.length})`);
    check(full === INSTANCES * 5 - 20, `the other ${INSTANCES * 5 - 20} appends were refused as full`);
    const all = await readList(listKey, 0);
    check(all?.length === 20, "readList(0) returns all 20 stored events");
    const tail = await readList(listKey, 15);
    check(tail?.length === 5 && tail[0] === all?.[15], "readList(15) returns only the last 5, in order");
    const ttl = Number(await redis(["PTTL", listKey]));
    check(ttl > 0 && ttl <= 60_000, `the list expires on its own (PTTL ${ttl} ms)`);
  } finally {
    await redis(["DEL", lockKey, listKey]).catch(() => {});
    const remaining: string[] = [];
    try {
      let cursor = "0";
      do {
        const [next, keys] = await redis(["SCAN", cursor, "MATCH", `${prefix}*`, "COUNT", "1000"]);
        remaining.push(...(keys as string[]));
        cursor = String(next);
      } while (cursor !== "0");
    } catch {
      remaining.push("(scan failed)");
    }
    console.log(remaining.length === 0 ? "CLEAN test keys removed" : `LEFTOVER ${remaining.length} test keys`);
    if (remaining.length) failures++;
  }
  console.log(failures ? `\n${failures} check(s) failed` : "\nAll Redis live checks passed");
  // Set the code instead of process.exit(): exiting while fetch sockets close trips a libuv assertion on Windows.
  process.exitCode = failures ? 1 : 0;
}

const argv = process.argv.slice(2);
if (argv[0] === "--child") {
  child(argv[1], argv[2], Number(argv[3]), argv[4]).catch((err) => {
    console.error(err?.message || err);
    process.exitCode = 1;
  });
} else {
  main().catch((err) => {
    console.error(err?.message || err);
    process.exitCode = 1;
  });
}
