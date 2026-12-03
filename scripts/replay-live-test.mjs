/**
 * Proves the per-command check states in a real throwaway lab box (costs one box run; needs the owner's yes).
 * Usage: npx tsx --env-file=.env scripts/replay-live-test.mjs [out.json]
 * Writes the full result to out.json when given (used to record the example run for the lab tour).
 */
import fs from "node:fs";
import { runS3Lab } from "../src/services/boxLab.ts";

const commands = [
  "aws s3api get-bucket-policy --bucket cm-incident-files",
  "aws s3api delete-bucket-policy --bucket cm-incident-files",
  "aws s3api put-public-access-block --bucket cm-incident-files --public-access-block-configuration BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true",
];
const result = await runS3Lab("incident-open-bucket", commands);
const expected = [["data"], ["policy", "data"], ["bpa", "policy", "data"]];
let failed = 0;
const t = (name, ok, extra = "") => {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name} ${ok ? "" : extra}`);
  if (!ok) failed++;
};
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
t("the account starts broken (only the data check passes)", same(result.baseline, ["data"]), JSON.stringify(result.baseline));
result.steps.forEach((s, i) => t(`after command ${i + 1} the expected checks pass`, same(s.passing, expected[i]), JSON.stringify(s)));
t("the final grade passes", result.passed === true, JSON.stringify(result.checks));
console.log(`ran in ${result.ranIn || "box"}, ${(result.durationMs / 1000).toFixed(1)} s`);
if (process.argv[2]) fs.writeFileSync(process.argv[2], JSON.stringify(result, null, 2));
process.exitCode = failed ? 1 : 0;
