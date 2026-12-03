// Manages the one long-lived "agent box" that Professor Cloud's sandbox runs use (see src/services/boxLab.ts).
// It is restored from BOX_LAB_SNAPSHOT_ID with deny-all networking and labelled "cloudmaster-agent", so the lab
// reaper never deletes it. It auto-pauses when idle and is billed on active CPU only.
//
//   npm run box:agent               create it if none exists, then print AGENT_BOX_ID=... (put that in .env)
//   npm run box:agent -- --status   list agent and lab boxes with their state
//   npm run box:agent -- --delete --yes   delete the agent box (owner only)
//
// Never prints a key.
import "dotenv/config";
import { Box } from "@upstash/box";

const AGENT_LABEL = "cloudmaster-agent";
const LAB_LABEL = "cloudmaster-lab";
const clean = (v) => v?.replace(/^"|"$/g, "") || undefined;
const apiKey = clean(process.env.UPSTASH_BOX_API_KEY);
const snapshotId = clean(process.env.BOX_LAB_SNAPSHOT_ID);
const args = process.argv.slice(2);

const show = (b) => `${b.id}  status=${b.status}  labels=${(b.labels || []).join(",") || "-"}  network=${b.network_policy?.mode ?? "?"}  created=${new Date((b.created_at > 1e12 ? b.created_at : b.created_at * 1000)).toISOString()}`;
const agents = async () => (await Box.list({ apiKey, label: AGENT_LABEL })).filter((b) => (b.labels || []).includes(AGENT_LABEL));

async function main() {
if (!apiKey) {
  console.error("UPSTASH_BOX_API_KEY is not set");
  return 1;
}
if (args.includes("--status")) {
  const a = await agents();
  const labs = await Box.list({ apiKey, label: LAB_LABEL });
  console.log(`agent boxes: ${a.length}`);
  a.forEach((b) => console.log("  " + show(b)));
  console.log(`lab boxes: ${labs.length}`);
  labs.forEach((b) => console.log("  " + show(b)));
  return 0;
}

if (args.includes("--delete")) {
  if (!args.includes("--yes")) {
    console.error("This deletes the agent box. Re-run with --delete --yes to confirm.");
    return 1;
  }
  const a = await agents();
  if (a.length === 0) console.log("no agent box to delete");
  for (const b of a) {
    await (await Box.get(b.id, { apiKey })).delete();
    console.log(`deleted ${b.id}`);
  }
  return 0;
}

const existing = await agents();
if (existing.length > 0) {
  console.log(`An agent box already exists:\n  ${show(existing[0])}`);
  console.log(`AGENT_BOX_ID=${existing[0].id}`);
  return 0;
}
if (!snapshotId) {
  console.error("BOX_LAB_SNAPSHOT_ID is not set (run npm run box:snapshot first)");
  return 1;
}
const box = await Box.fromSnapshot(snapshotId, {
  apiKey,
  name: "cm-agent",
  labels: [AGENT_LABEL],
  networkPolicy: { mode: "deny-all" },
});
const check = await box.exec.command("mkdir -p /workspace/home/work && python3 -c 'import moto, parliament' && echo tools-ok; cfn-lint --version");
console.log(String(check?._stdout ?? check?.output ?? "").trim());
console.log(`AGENT_BOX_ID=${box.id}`);
return 0;
}

// Set the exit code and let Node close its sockets itself (process.exit() can crash on Windows here).
process.exitCode = await main();
