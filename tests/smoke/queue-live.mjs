// Queue test: two learners submit at once; QStash (local dev server) delivers signed jobs with
// flow control parallelism 1. Expect both graded, runs not overlapping, /run refused with 409. 2 agent-box runs.
// Needs: npm run dev:emulator in queue mode (MISSION_JOB_BASE_URL + QSTASH_* pointed at the QStash dev server; see
// docs/live-tests.md). Uses the agent box twice: get the owner's OK first. Run: node tests/smoke/queue-live.mjs
import crypto from "node:crypto";
const BASE = process.env.BASE_URL || "http://localhost:3011";
const EMU = (process.env.AUTH_EMULATOR_URL || "http://127.0.0.1:9099") + "/identitytoolkit.googleapis.com/v1/accounts:signUp?key=emulator-fake-key";
const signUp = async () => (await (await fetch(EMU, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: `queue-${crypto.randomUUID()}@example.test`, password: "local-test-only-123", returnSecureToken: true }) })).json()).idToken;
const api = async (tok, method, path, body) => { const r = await fetch(BASE + path, { method, headers: { Authorization: `Bearer ${tok}`, "Content-Type": "application/json" }, body }); return { status: r.status, json: await r.json().catch(() => ({})) }; };
const policy = JSON.stringify({ Version: "2012-10-17", Statement: [{ Sid: "ReadReports", Effect: "Allow", Action: "s3:GetObject", Resource: "arn:aws:s3:::cm-mission-reports/*" }] }, null, 2);
let fails = 0;
const check = (ok, label) => { console.log(`${ok ? "PASS" : "FAIL"}  ${label}`); if (!ok) fails++; };

const users = [await signUp(), await signUp()];
await Promise.all(users.map((t) => api(t, "GET", "/api/labs/missions/progress"))); // create the db users first
const t0 = Date.now();
const subs = await Promise.all(users.map((t) => api(t, "POST", "/api/labs/missions/m-least-reader/submit", JSON.stringify({ input: policy }))));
subs.forEach((s, i) => check(s.status === 202 && s.json.via === "qstash", `learner ${i + 1} submit: ${s.status} via ${s.json.via}`));
const run = await api(users[0], "POST", `/api/labs/missions/attempts/${subs[0].json.attemptId}/run`);
check(run.status === 409, `inline /run is refused while the queue owns grading (${run.status})`);

const results = await Promise.all(subs.map(async (s, i) => {
  const id = s.json.attemptId;
  const events = [];
  let after = 0, status = "live";
  while (status !== "final" && Date.now() - t0 < 180_000) {
    const r = await api(users[i], "GET", `/api/labs/missions/attempts/${id}/events?after=${after}`);
    if (r.status !== 200) break;
    events.push(...r.json.events);
    if (events.length) after = events.at(-1).seq + 1;
    status = r.json.status;
  }
  const v = (await api(users[i], "GET", `/api/labs/missions/attempts/${id}`)).json;
  return { i, id, events, v };
}));

const spans = [];
for (const { i, events, v } of results) {
  const at = (type) => events.find((e) => e.type === type)?.at;
  const start = at("box_ready") ?? at("running");
  const end = at("grading") ?? at("done");
  spans.push({ i, start, end });
  check(v.status === "done" && v.passed === true, `learner ${i + 1} graded: status=${v.status} passed=${v.passed} xp=${v.xpAwarded}`);
  console.log(`      events: ${events.map((e) => e.type).join(" > ")}`);
  console.log(`      box use: ${start ? new Date(start).toISOString().slice(11, 23) : "?"} to ${end ? new Date(end).toISOString().slice(11, 23) : "?"}`);
}
const [a, b] = spans.sort((x, y) => (x.start ?? 0) - (y.start ?? 0));
check(a.start && b.start && a.end && b.end && a.end <= b.start, "the two box runs did not overlap (flow control parallelism 1)");
for (const { i, id } of results) {
  const again = await api(users[i], "GET", `/api/labs/missions/attempts/${id}`);
  check(again.json.input === undefined || again.json.input === null, `learner ${i + 1}: stored answer not returned / cleared`);
}
console.log(`\nTotal ${((Date.now() - t0) / 1000).toFixed(1)} s. ${fails ? fails + " failed" : "All queue checks passed"}`);
process.exitCode = fails ? 1 : 0;
