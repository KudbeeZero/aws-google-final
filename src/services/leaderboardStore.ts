// Leaderboard storage. PostgreSQL is the primary store (survives restarts and works across instances).
// If the database is unreachable the board degrades to an in-memory list backed by .cache/leaderboard.json,
// which is how local development without a database has always worked.
import fs from "node:fs";
import path from "node:path";
import { desc, eq, sql } from "drizzle-orm";
import { db } from "../db/index.js";
import { leaderboardEntries } from "../db/schema.js";

export interface PublicEntry {
  userId: string;
  displayName: string;
  photoURL: string;
  streak: number;
  updatedAt: string;
}

const MAX_ENTRIES = 5000;
const cacheFile = path.join(process.cwd(), ".cache", "leaderboard.json");
let memory: PublicEntry[] = [];
try {
  if (fs.existsSync(cacheFile)) {
    memory = (JSON.parse(fs.readFileSync(cacheFile, "utf8")) as any[]).map((i) => ({
      userId: String(i.userId),
      displayName: String(i.displayName || "Cloud Learner"),
      photoURL: String(i.photoURL || ""),
      streak: Number(i.streak) || 0,
      updatedAt: String(i.updatedAt || new Date().toISOString()),
    }));
  }
} catch {
  memory = [];
}

const persistMemory = () => {
  try {
    fs.mkdirSync(path.dirname(cacheFile), { recursive: true });
    fs.writeFileSync(cacheFile, JSON.stringify(memory), "utf8");
  } catch (err) {
    console.warn("Could not persist the in-memory leaderboard:", (err as Error)?.message);
  }
};

const byStreak = (a: PublicEntry, b: PublicEntry) => b.streak - a.streak;

export async function listTop(limit: number): Promise<PublicEntry[]> {
  try {
    const rows = await db.select().from(leaderboardEntries).orderBy(desc(leaderboardEntries.streak)).limit(limit);
    return rows.map((r) => ({ userId: r.uid, displayName: r.displayName, photoURL: r.photoURL, streak: r.streak, updatedAt: r.updatedAt.toISOString() }));
  } catch {
    return memory.filter((i) => i.userId && !i.userId.startsWith("c-")).sort(byStreak).slice(0, limit);
  }
}

export async function upsertEntry(entry: PublicEntry): Promise<void> {
  try {
    await db
      .insert(leaderboardEntries)
      .values({ uid: entry.userId, displayName: entry.displayName, photoURL: entry.photoURL, streak: entry.streak, updatedAt: new Date(entry.updatedAt) })
      .onConflictDoUpdate({
        target: leaderboardEntries.uid,
        set: { displayName: entry.displayName, photoURL: entry.photoURL, streak: entry.streak, updatedAt: new Date(entry.updatedAt) },
      });
    // Bound the table: keep the top MAX_ENTRIES streaks.
    await db.execute(
      sql`delete from leaderboard_entries where uid in (select uid from leaderboard_entries order by streak desc, updated_at desc offset ${MAX_ENTRIES})`
    );
    return;
  } catch (err) {
    console.warn("Leaderboard database write failed, using the in-memory board:", (err as Error)?.message);
  }
  const i = memory.findIndex((m) => m.userId === entry.userId);
  if (i >= 0) memory[i] = entry;
  else memory.push(entry);
  if (memory.length > MAX_ENTRIES) {
    memory.sort(byStreak);
    memory.length = MAX_ENTRIES;
  }
  persistMemory();
}

export async function removeEntry(uid: string): Promise<void> {
  try {
    await db.delete(leaderboardEntries).where(eq(leaderboardEntries.uid, uid));
  } catch (err) {
    console.warn("Leaderboard database delete failed:", (err as Error)?.message);
  }
  const before = memory.length;
  memory = memory.filter((m) => m.userId !== uid);
  if (memory.length !== before) persistMemory();
}

/** One-time import of a pre-existing .cache/leaderboard.json into an empty table (local upgrade path). */
export async function importLegacyIfEmpty(): Promise<number> {
  try {
    const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(leaderboardEntries);
    if (n > 0 || memory.length === 0) return 0;
    for (const e of memory) await upsertEntry(e);
    return memory.length;
  } catch {
    return 0;
  }
}
