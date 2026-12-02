// Builds the Upstash Box snapshot used by the Template Doctor lab (cfn-lint preinstalled) and prints its id.
// Usage: npm run box:snapshot   then put the printed id in .env as BOX_CFN_LINT_SNAPSHOT_ID.
import "dotenv/config";
import { EphemeralBox } from "@upstash/box";

const apiKey = process.env.UPSTASH_BOX_API_KEY;
if (!apiKey) {
  console.error("UPSTASH_BOX_API_KEY is not set");
  process.exit(1);
}

let box;
try {
  box = await EphemeralBox.create({ apiKey, runtime: "python", ttl: 900, name: "cm-lab-base", labels: ["cloudmaster-lab"] });
  const install = await box.exec.command("python3 -m pip install -q cfn-lint 2>&1 | tail -1; cfn-lint --version");
  console.log("installed:", String(install._stdout).trim().split("\n").pop());
  const snap = await box.snapshot({ name: `cloudmaster-cfn-lint-${new Date().toISOString().slice(0, 10)}` });
  console.log(`BOX_CFN_LINT_SNAPSHOT_ID=${snap.id}`);
} finally {
  if (box) await box.delete().catch(() => {});
}
