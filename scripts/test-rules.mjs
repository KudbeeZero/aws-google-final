// Runs the Firestore rules tests in a throwaway local emulator. Needs Java 21 or newer.
// The "demo-" project id keeps the emulator offline from any real Firebase project.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const env = { ...process.env };
const pathKey = Object.keys(env).find((k) => k.toLowerCase() === "path") || "PATH";
const hasJava = () => spawnSync("java", ["-version"], { env }).status === 0;

if (!hasJava()) {
  const adoptium = "C:\\Program Files\\Eclipse Adoptium";
  const home = env.JAVA_HOME || (fs.existsSync(adoptium) ? path.join(adoptium, fs.readdirSync(adoptium).sort().pop() || "") : "");
  if (home) env[pathKey] = `${path.join(home, "bin")}${path.delimiter}${env[pathKey]}`;
}
if (!hasJava()) {
  console.error("Java 21+ was not found. Install it or set JAVA_HOME.");
  process.exit(1);
}

const run = spawnSync(
  'npx -y firebase-tools@15.35.0 emulators:exec --only firestore --project demo-cloudmaster "npx vitest run -c vitest.rules.config.ts"',
  { env, stdio: "inherit", shell: true },
);
process.exit(run.status ?? 1);
