// Builds the Upstash Box snapshot used by the sandbox labs and prints its id.
// Preinstalled: cfn-lint (Template Doctor), parliament (IAM Policy Linter), moto server + AWS CLI + boto3 (S3 lab).
// Usage: npm run box:snapshot   then put the printed id in .env as BOX_LAB_SNAPSHOT_ID.
import "dotenv/config";
import { EphemeralBox } from "@upstash/box";

const apiKey = process.env.UPSTASH_BOX_API_KEY;
if (!apiKey) {
  console.error("UPSTASH_BOX_API_KEY is not set");
  process.exit(1);
}

const out = (r) => String(r?._stdout ?? r?.output ?? "").trim();

let box;
try {
  box = await EphemeralBox.create({ apiKey, runtime: "python", ttl: 1800, name: "cm-lab-base", labels: ["cloudmaster-lab"] });
  const install = await box.exec.command(
    // parliament still imports pkg_resources, which setuptools removed in v81.
    'python3 -m pip install -q cfn-lint parliament "setuptools<81" "moto[server]" awscli boto3 2>&1 | tail -2; ' +
      "cfn-lint --version; parliament --help >/dev/null && echo parliament-ok; aws --version; moto_server --help >/dev/null && echo moto-ok",
  );
  console.log(out(install));
  const text = out(install);
  if (!text.includes("parliament-ok") || !text.includes("moto-ok") || !text.includes("aws-cli")) {
    throw new Error("a lab tool failed to install; snapshot not taken");
  }
  const snap = await box.snapshot({ name: `cloudmaster-labs-${new Date().toISOString().slice(0, 10)}` });
  console.log(`BOX_LAB_SNAPSHOT_ID=${snap.id}`);
} finally {
  if (box) await box.delete().catch(() => {});
}
