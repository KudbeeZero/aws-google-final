// Server-side subscription entitlements (P4). Pro is active while users.pro_until is in the future.
// Everything fails closed to "free" when the database is unreachable, so an outage never grants Pro.
import { eq } from "drizzle-orm";
import { db } from "../db/index.js";
import { users } from "../db/schema.js";

export type Plan = "free" | "pro";
export interface Entitlement {
  plan: Plan;
  proUntil: string | null;
  source: string;
}

/** When off (default) every signed-in learner keeps today's limits and nothing is gated behind Pro. */
export const proGatingEnabled = (): boolean => process.env.PRO_GATING === "on";

const FREE: Entitlement = { plan: "free", proUntil: null, source: "none" };
const CACHE_MS = 60_000;
const cache = new Map<string, { at: number; value: Entitlement }>();

const fromRow = (row?: { plan: string; proUntil: Date | null; entitlementSource: string } | null): Entitlement => {
  if (!row) return FREE;
  const active = row.plan === "pro" && row.proUntil && row.proUntil.getTime() > Date.now();
  return active
    ? { plan: "pro", proUntil: row.proUntil!.toISOString(), source: row.entitlementSource }
    : { plan: "free", proUntil: null, source: row.entitlementSource };
};

export async function getEntitlement(uid: string): Promise<Entitlement> {
  const hit = cache.get(uid);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.value;
  try {
    const row = await db.select().from(users).where(eq(users.uid, uid)).then((r) => r[0]);
    const value = fromRow(row);
    cache.set(uid, { at: Date.now(), value });
    return value;
  } catch {
    return FREE;
  }
}

export async function setEntitlement(uid: string, plan: Plan, proUntil: Date | null, source: string): Promise<boolean> {
  const updated = await db
    .update(users)
    .set({ plan, proUntil: plan === "pro" ? proUntil : null, entitlementSource: source })
    .where(eq(users.uid, uid))
    .returning({ id: users.id });
  cache.delete(uid);
  return updated.length > 0;
}

export const isPro = async (uid: string): Promise<boolean> => (await getEntitlement(uid)).plan === "pro";
