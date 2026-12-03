// Live test of the break-and-fix incidents: real agent box, graded through the queue or inline. Uses the agent box
// four times and may call the explainer once: get the owner's OK first. Needs npm run dev:emulator.
//   BASE_URL=http://localhost:3016 node tests/smoke/incidents-live.mjs
import crypto from "node:crypto";
const BASE = process.env.BASE_URL || "http://localhost:3000";
const EMU = (process.env.AUTH_EMULATOR_URL || "http://127.0.0.1:9099") + "/identitytoolkit.googleapis.com/v1/accounts:signUp?key=emulator-fake-key";
const signUp = async () => (await (await fetch(EMU, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: `incident-${crypto.randomUUID()}@example.test`, password: "local-test-only-123", returnSecureToken: true }) })).json()).idToken;
const token = await signUp();
const api = async (method, path, body) => { const r = await fetch(BASE + path, { method, headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body }); return { status: r.status, json: await r.json().catch(() => ({})) }; };
let fails = 0;
const check = (ok, label, extra = "") => { console.log(`${ok ? "PASS" : "FAIL"}  ${label}${ok ? "" : " " + extra}`); if (!ok) fails++; };

const listed = (await api("GET", "/api/labs/missions")).json;
console.log(`sandbox available: ${listed.available}, queued: ${listed.queued}`);
await api("GET", "/api/labs/missions/progress"); // create the db user first

const bpa = "aws s3api put-public-access-block --bucket cm-incident-files --public-access-block-configuration BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true";
const cases = [
  { name: "open bucket, looking only", id: "i-open-bucket", input: ["aws s3 ls s3://cm-incident-files --recursive", "aws s3api get-bucket-policy --bucket cm-incident-files"], pass: false, failed: "bpa,policy", xp: 0 },
  { name: "open bucket, fixed in 2 changes", id: "i-open-bucket", input: ["aws s3api get-bucket-policy --bucket cm-incident-files", "aws s3api delete-bucket-policy --bucket cm-incident-files", bpa], pass: true, failed: "", xp: 140 },
  { name: "no undo, fixed in 2 changes", id: "i-no-undo", input: ["aws s3api put-bucket-versioning --bucket cm-incident-orders --versioning-configuration Status=Enabled", "aws s3 cp report.txt s3://cm-incident-orders/orders/latest.csv"], pass: true, failed: "", xp: 140 },
  { name: "storage bill, fixed in 3 changes (over par)", id: "i-storage-bill", input: [
    "aws s3api put-bucket-lifecycle-configuration --bucket cm-incident-logs --lifecycle-configuration '{\"Rules\":[{\"ID\":\"expire\",\"Status\":\"Enabled\",\"Filter\":{},\"Expiration\":{\"Days\":30}}]}'",
    "aws s3api put-bucket-tagging --bucket cm-incident-logs --tagging 'TagSet=[{Key=cost-center,Value=analytics}]'",
    "aws s3 cp report.txt s3://cm-incident-logs/logs/extra.log"], pass: true, failed: "", xp: 100 },
];

for (const c of cases) {
  const t0 = Date.now();
  const s = await api("POST", `/api/labs/missions/${c.id}/submit`, JSON.stringify({ input: c.input.join("\n") }));
  if (s.status !== 202) { check(false, `${c.name}: submit`, `${s.status} ${JSON.stringify(s.json)}`); continue; }
  if (s.json.via === "inline") await api("POST", `/api/labs/missions/attempts/${s.json.attemptId}/run`);
  const events = [];
  let after = 0, status = "live";
  while (status !== "final" && Date.now() - t0 < 150_000) {
    const r = await api("GET", `/api/labs/missions/attempts/${s.json.attemptId}/events?after=${after}`);
    if (r.status !== 200) break;
    events.push(...r.json.events);
    if (events.length) after = events.at(-1).seq + 1;
    status = r.json.status;
  }
  const v = (await api("GET", `/api/labs/missions/attempts/${s.json.attemptId}`)).json;
  const failed = (v.checks || []).filter((x) => !x.passed).map((x) => x.id).join(",");
  check(v.status === "done" && v.passed === c.pass && failed === c.failed && v.xpAwarded === c.xp,
    `${c.name}: via ${s.json.via}, passed=${v.passed} failed=[${failed}] xp=${v.xpAwarded} (${((Date.now() - t0) / 1000).toFixed(1)} s)`,
    `status=${v.status} error=${v.error}`);
  for (const e of events.filter((x) => x.type === "step").slice(0, 14)) console.log(`      ${e.ok === false ? "x " : "  "}${String(e.text).slice(0, 110)}`);
  if (!v.passed && v.explanation) console.log(`      explainer (${v.explainedBy}): ${v.explanation.slice(0, 300)}`);
}
console.log(`\n${fails ? fails + " failed" : "All incident checks passed"}`);
process.exitCode = fails ? 1 : 0;
