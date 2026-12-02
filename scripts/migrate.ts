// Applies the SQL migrations in ./drizzle to the configured PostgreSQL database (production path).
//   npm run db:migrate                (local, via tsx)
//   node dist/migrate.cjs             (inside the Docker image / a Cloud Run job; bundled by `npm run build`)
//
// Uses the ADMIN credentials (SQL_ADMIN_USER / SQL_ADMIN_PASSWORD) because migrations create tables, and
// optionally grants the runtime app user (SQL_USER) the rights it needs. Set SQL_SSL=true for managed
// databases that require TLS. Migrations are recorded in drizzle.__drizzle_migrations, so re-running is safe.
//
// Local development keeps using `npm run db:push`. Never run db:push against production.
import "dotenv/config";
import path from "node:path";
import pkg from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";

const { Pool } = pkg;

const need = (name: string): string => {
  const v = process.env[name];
  if (!v) {
    console.error(`${name} must be set`);
    process.exit(1);
  }
  return v;
};

const host = need("SQL_HOST");
const database = process.env.MIGRATE_DB_NAME || need("SQL_DB_NAME");
const adminUser = need("SQL_ADMIN_USER");
const adminPassword = need("SQL_ADMIN_PASSWORD");
const appUser = process.env.SQL_USER;
const folder = process.env.MIGRATIONS_FOLDER || path.resolve(process.cwd(), "drizzle");

const pool = new Pool({
  host,
  user: adminUser,
  password: adminPassword,
  database,
  port: Number(process.env.SQL_PORT || 5432),
  ssl: process.env.SQL_SSL === "true" ? { rejectUnauthorized: false } : false,
});

async function main() {
  try {
  console.log(`Migrating database "${database}" on ${host} as ${adminUser} from ${folder} ...`);
  await migrate(drizzle(pool), { migrationsFolder: folder });
  if (appUser && appUser !== adminUser) {
    // Identifier is quoted; it comes from the operator's own environment, not from user input.
    const ident = `"${appUser.replace(/"/g, '""')}"`;
    await pool.query(`GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO ${ident}`);
    await pool.query(`GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO ${ident}`);
    console.log(`Granted table and sequence rights to ${appUser}.`);
  }
  const { rows } = await pool.query("select count(*)::int n from information_schema.tables where table_schema='public'");
  console.log(`Done. ${rows[0].n} tables in the public schema.`);
  } catch (err: any) {
    console.error("Migration failed:", err?.message || err);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}

// Wrapped in a function (no top-level await) so the file also bundles to CommonJS for the Docker image.
main();
