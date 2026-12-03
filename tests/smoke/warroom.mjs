/**
 * Browser test of the War Room (Tutor > War Room): no evidence means no judgement, stored results colour the right
 * pillar, and each button lands on the chosen lab or a filtered question bank. AI replies are simulated: no model is
 * called. Needs the app with the Auth Emulator (npm run dev:emulator). Usage:
 *   BASE_URL=http://localhost:3016 node tests/smoke/warroom.mjs
 */
import { chromium, devices } from "playwright";
import fs from "node:fs";

const BASE = process.env.BASE_URL || "http://localhost:3000";
const SHOTS = "tests/smoke/screenshots";
fs.mkdirSync(SHOTS, { recursive: true });

let failed = 0;
let passed = 0;
const t = (name, ok, extra = "") => {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name} ${ok ? "" : extra}`);
  ok ? passed++ : failed++;
};

const stat = (attempts, correct) => ({ attempts, correct, score: 60 });
const ev = (id, pillar, topic, outcome) => ({ id, timestamp: new Date().toISOString(), sourceTab: "question-bank", certTrack: "CLF-C02", pillar, topic, outcome });
const MEMORY = {
  activeCertTrack: "CLF-C02",
  pillarScores: { security: stat(6, 2), reliability: stat(6, 6), cost_optimization: stat(2, 1), operational_excellence: stat(0, 0), performance_efficiency: stat(0, 0), sustainability: stat(0, 0) },
  recentEvents: [ev("e1", "security", "IAM roles versus access keys", "incorrect"), ev("e2", "reliability", "Multi-AZ failover", "correct")],
  weakConcepts: ["IAM roles versus access keys"],
  handoffs: [{ id: "init-handoff-1", fromAgent: "archie", toAgent: "guardian", pillar: "security", certTrack: "CLF-C02", summary: "All 7 specialist agents are synchronized", recommendedTab: "question-bank", resolved: false, createdAt: new Date().toISOString() }],
  bubblePreferences: { muted: true, snoozeUntil: null, autoNarrate: false },
};

const browser = await chromium.launch();

for (const [label, options, navLabel] of [
  ["desktop", { viewport: { width: 1440, height: 900 } }, "Primary desktop navigation"],
  ["tablet", { viewport: { width: 768, height: 1024 } }, ""],
  ["phone-dark", { ...devices["iPhone 15"], defaultBrowserType: undefined, colorScheme: "dark" }, "Primary mobile navigation"],
]) {
  const ctx = await browser.newContext(options);
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  await page.addInitScript((dark) => {
    localStorage.setItem("cm_sfx_v1", JSON.stringify({ muted: true, volume: 0 }));
    localStorage.setItem("cm_first_win_v1", "1");
    if (dark) localStorage.setItem("aws_theme_dark_v1", "true");
  }, label.includes("dark"));

  const json = (route, body, status = 200) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
  let aiReal = false;
  let sent = null;
  await ctx.route("**/api/gemini/agent-insight", (route) => {
    sent = route.request().postDataJSON();
    return json(route, aiReal ? { content: "Start with IAM roles.", isRealAi: true } : { content: "CANNED STAND-IN", isRealAi: false });
  });
  await ctx.route("**/api/labs/status", (route) => json(route, { templateDoctor: true, iamPolicy: true, s3Lab: true, professor: true, doctorAi: { enabled: false, providers: [] } }));
  await ctx.route("**/api/labs/missions**", (route) => json(route, { missions: [], available: true, queued: false, progress: [] }));

  const open = async () => {
    await page.goto(BASE, { waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: /Start Daily Run|Run again/ }).first().waitFor({ timeout: 90000 });
    const nav = navLabel ? page.locator(`nav[aria-label="${navLabel}"] button`) : page.locator("nav button:visible");
    await nav.filter({ hasText: "Tutor" }).first().click();
    await page.getByRole("button", { name: "War Room", exact: true }).click();
    await page.getByRole("heading", { name: "War Room", level: 1 }).waitFor({ timeout: 30000 });
  };
  const map = page.getByRole("region", { name: "System map" });
  const next = page.getByRole("region", { name: "Do this next" });
  const detail = page.getByRole("region", { name: "Pillar detail" });
  const node = (name) => map.getByRole("button", { name: new RegExp(name) });
  const shot = (name) => page.screenshot({ path: `${SHOTS}/warroom-${name}-${label}.png` });

  await open();
  t(`${label}: a new learner has six pillars, none assessed`, (await map.getByText("Not assessed").count()) === 6 && (await map.getByText("0/6").count()) === 1);
  t(`${label}: no percentage or invented handoff without evidence`, !/%/.test(await map.innerText()) && !/%|synchronized/.test(await detail.innerText()));
  const body = await page.locator("body").innerText();
  t(`${label}: the invented panels are gone`, !/Pen-Test|Swarm Diagnostics|Edge KV|Gap Filler|Swarm online|Spawn/i.test(body));
  const boxes = await map.getByRole("button").evaluateAll((els) => els.map((e) => e.getBoundingClientRect().toJSON()));
  const overlap = boxes.some((a, i) => boxes.some((b, j) => i < j && a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1));
  t(`${label}: pillar nodes do not overlap`, boxes.length === 6 && !overlap);
  t(`${label}: no sideways scrolling`, await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
  await shot("new");

  await page.getByRole("button", { name: "Open Cross-Aware AI Agent Workforce" }).click();
  const grid = page.getByRole("heading", { name: "6 AWS Well-Architected Pillars" }).locator("xpath=../..");
  await grid.waitFor({ timeout: 15000 });
  const mesh = await grid.innerText();
  t(`${label}: the floating agent panel invents no percentages either`, (mesh.match(/No answers/g) || []).length === 6 && !/\d%/.test(mesh));
  await open();

  await next.getByRole("button", { name: /Open: Customer files are public/ }).click();
  const incident = page.getByRole("radio", { name: /Customer files are public/ });
  await incident.waitFor({ timeout: 30000 });
  t(`${label}: the next step opens that incident`, (await incident.getAttribute("aria-checked")) === "true");

  await page.evaluate((memory) => {
    localStorage.setItem("cloudmaster_agent_workforce_memory_v1", JSON.stringify(memory));
    localStorage.setItem("cm_missions_v1", JSON.stringify({ cleared: ["m-audit-bucket", "i-no-undo", "d-fragile-database"], paidAttempts: [] }));
    localStorage.setItem("aws_agent_notes_v1", JSON.stringify([{ id: "note-1", agentId: "ag-1", agentName: "Archie", title: "Planted sample", category: "Architecture", content: "x", timestamp: "now" }]));
  }, MEMORY);
  await open();
  t(`${label}: stored results colour the right pillars`, /Needs work/.test(await node("Security").innerText()) && /Proven/.test(await node("Reliability").innerText()) && /Early/.test(await node("Cost Opt").innerText()));
  t(`${label}: counts are the learner's own`, /2\/6 correct/.test(await node("Security").innerText()) && (await map.getByText("3/6").count()) === 1);
  t(`${label}: the weak pillar is next`, /Guardian, Security/.test(await next.innerText()));
  t(`${label}: detail shows the missed topic, not the planted handoff`, /IAM roles versus access keys/.test(await detail.innerText()) && !/synchronized/.test(await detail.innerText()));
  t(`${label}: planted sample notes are not shown`, (await page.getByText("Planted sample").count()) === 0);
  await shot("evidence");
  await detail.scrollIntoViewIfNeeded();
  await shot("detail");

  await detail.getByRole("button", { name: /Ask Guardian why/ }).click();
  const preview = await detail.locator("pre").innerText();
  t(`${label}: the text to be sent is shown first`, sent === null && /2 correct of 6/.test(preview));
  await detail.getByRole("button", { name: "Send to Google Gemini" }).click();
  await detail.getByRole("alert").waitFor({ timeout: 15000 });
  t(`${label}: a canned stand-in is not shown as advice`, !/CANNED/.test(await detail.innerText()));
  aiReal = true;
  await detail.getByRole("button", { name: "Send to Google Gemini" }).click();
  await detail.getByText("Start with IAM roles.").waitFor({ timeout: 15000 });
  t(`${label}: exactly the shown text was sent, answer labelled as AI`, sent.query.trim() === preview.trim() && /changes no score/.test(await detail.innerText()));
  await shot("why");

  const ask = page.getByRole("region", { name: "Ask an agent" });
  await ask.scrollIntoViewIfNeeded();
  await ask.getByRole("textbox").fill("What is a security group?");
  await ask.getByRole("button", { name: /^Ask Archie$/ }).click();
  await page.getByRole("region", { name: "Saved notes" }).getByText("Start with IAM roles.").waitFor({ timeout: 15000 });
  t(`${label}: an agent answer is saved as a note`, true);
  await shot("desk");

  await next.getByRole("button", { name: /Drill Security questions/ }).click();
  const pill = page.getByRole("button", { name: "Security", exact: true, pressed: true });
  await pill.waitFor({ timeout: 30000 });
  t(`${label}: the drill opens the bank filtered to the pillar`, true);

  await open();
  await node("Cost Opt").click();
  await detail.getByRole("button", { name: /Open template challenge/ }).first().click();
  const challenge = page.getByRole("radio", { checked: true }).filter({ hasText: /log/i });
  await challenge.first().waitFor({ timeout: 30000 });
  await page.waitForTimeout(900);
  t(`${label}: a template challenge opens selected and in view`, await challenge.first().evaluate((el) => { const r = el.getBoundingClientRect(); return r.top >= 0 && r.top < window.innerHeight; }));
  await shot("challenge");

  t(`${label}: no page errors`, errors.length === 0, errors.slice(0, 3).join(" | "));
  await ctx.close();
}

await browser.close();
console.log(`\n${passed} passed, ${failed} failed`);
process.exitCode = failed ? 1 : 0;
