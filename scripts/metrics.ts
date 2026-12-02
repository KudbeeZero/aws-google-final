// Anonymous retention and funnel report from the app_events table (P5).
// Usage: npm run metrics [days]     (default window: 30 days)
// "Cohort day" is the database calendar day (created_at is stored without a timezone; Cloud SQL runs UTC) of a device's first event; D1/D7 = it came back exactly 1 / 7 days later.
import "dotenv/config";
import pkg from "pg";
const { Pool } = pkg;

const days = Math.max(1, Math.min(365, Number(process.argv[2]) || 30));
const pool = new Pool({
  host: process.env.SQL_HOST,
  user: process.env.SQL_USER,
  password: process.env.SQL_PASSWORD,
  database: process.env.SQL_DB_NAME,
  port: Number(process.env.SQL_PORT || 5432),
});

const one = async <T = any>(sql: string, params: any[] = []): Promise<T[]> => (await pool.query(sql, params)).rows as T[];

try {
  const [{ devices, events }] = await one(
    `select count(distinct anon_id)::int devices, count(*)::int events from app_events where created_at > now() - ($1 || ' days')::interval`,
    [String(days)]
  );
  console.log(`\nWindow: last ${days} days | ${devices} devices | ${events} events\n`);

  const cohorts = await one(
    `with first as (select anon_id, min(created_at)::date d0 from app_events group by anon_id),
          act as (select distinct anon_id, created_at::date d from app_events)
     select f.d0::text cohort, count(*)::int size,
            count(*) filter (where exists (select 1 from act a where a.anon_id=f.anon_id and a.d = f.d0 + 1))::int d1,
            count(*) filter (where exists (select 1 from act a where a.anon_id=f.anon_id and a.d = f.d0 + 7))::int d7
     from first f where f.d0 > current_date - $1::int group by f.d0 order by f.d0 desc`,
    [days]
  );
  console.log("Cohort       size   D1        D7");
  let tSize = 0, tD1 = 0, tD7 = 0;
  for (const c of cohorts) {
    tSize += c.size; tD1 += c.d1; tD7 += c.d7;
    console.log(`${c.cohort}   ${String(c.size).padStart(4)}   ${String(c.d1).padStart(3)} (${Math.round((c.d1 / c.size) * 100)}%)   ${String(c.d7).padStart(3)} (${Math.round((c.d7 / c.size) * 100)}%)`);
  }
  if (tSize) console.log(`All          ${String(tSize).padStart(4)}   ${tD1} (${Math.round((tD1 / tSize) * 100)}%)   ${tD7} (${Math.round((tD7 / tSize) * 100)}%)`);
  console.log("(D7 is only meaningful for cohorts at least 7 days old.)\n");

  const funnel = await one(
    `select name, count(distinct anon_id)::int devices, count(*)::int events from app_events
     where created_at > now() - ($1 || ' days')::interval group by name order by devices desc`,
    [String(days)]
  );
  console.log("Event                    devices  events");
  for (const f of funnel) console.log(`${f.name.padEnd(24)} ${String(f.devices).padStart(7)}  ${String(f.events).padStart(6)}`);

  const steps = ["app_open", "first_win_answered", "daily_run_completed", "sign_in_completed"];
  const byName: Record<string, number> = Object.fromEntries(funnel.map((f) => [f.name, f.devices]));
  console.log("\nFunnel (devices): " + steps.map((s) => `${s} ${byName[s] ?? 0}`).join("  ->  "));
} catch (err: any) {
  console.error("metrics failed:", err.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
