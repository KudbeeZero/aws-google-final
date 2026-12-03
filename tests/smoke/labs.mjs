/**
 * Browser test of the Labs tab, the Today card and a break-and-fix incident. The sandbox is never called: the mission
 * routes are answered by the test, so this checks the screens only. Needs the app with the Auth Emulator
 * (npm run dev:emulator). Usage:
 *   BASE_URL=http://localhost:3016 npx tsx tests/smoke/labs.mjs
 */
import { chromium, devices } from "playwright";
import fs from "node:fs";
import { reviewTemplate } from "../../src/lib/templateReview.ts";

const BASE = process.env.BASE_URL || "http://localhost:3000";
const SHOTS = "tests/smoke/screenshots";
fs.mkdirSync(SHOTS, { recursive: true });

let failed = 0;
let passed = 0;
const t = (name, ok, extra = "") => {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name} ${ok ? "" : extra}`);
  ok ? passed++ : failed++;
};
const browser = await chromium.launch();

for (const [label, options, navLabel] of [
  ["desktop", { viewport: { width: 1440, height: 900 } }, "Primary desktop navigation"],
  ["phone-dark", { ...devices["iPhone 15"], defaultBrowserType: undefined, colorScheme: "dark" }, "Primary mobile navigation"],
]) {
  const ctx = await browser.newContext(options);
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  await page.addInitScript((dark) => {
    try {
      localStorage.setItem("cm_sfx_v1", JSON.stringify({ muted: true, volume: 0 }));
      localStorage.setItem("cm_first_win_v1", "1");
      if (dark) localStorage.setItem("aws_theme_dark_v1", "true");
    } catch {}
  }, label.includes("dark"));

  let submitted = "";
  let realCalls = 0;
  const json = (route, body, status = 200) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
  const checks = [
    { id: "bpa", label: "All four Block Public Access settings are on", passed: true },
    { id: "policy", label: "No bucket policy grants access to everyone", passed: true },
    { id: "data", label: "customers/export.csv is still there", passed: true },
  ];
  await ctx.route("**/api/labs/missions**", async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith("/api/labs/missions")) return json(route, { missions: [], available: true, queued: false });
    if (url.pathname.endsWith("/progress")) return json(route, { progress: [] });
    if (url.pathname.endsWith("/submit")) {
      submitted = route.request().postDataJSON().input;
      return json(route, { attemptId: "00000000-0000-4000-8000-000000000001", status: "queued", via: "inline" }, 202);
    }
    if (url.pathname.endsWith("/run")) return json(route, { outcome: "done" });
    if (url.pathname.endsWith("/events")) {
      return json(route, { status: "final", events: [{ seq: 0, type: "step", text: "$ aws s3api get-bucket-policy --bucket cm-incident-files", ok: true, before: ["data"], passing: ["data"] }, { seq: 1, type: "step", text: "{ \"Policy\": \"public\" }" }, { seq: 2, type: "step", text: "$ aws s3api delete-bucket-policy --bucket cm-incident-files", ok: true, passing: ["data", "policy"] }, { seq: 3, type: "step", text: "(no output)" }, { seq: 4, type: "done", ok: true, text: "Mission cleared" }] });
    }
    if (/attempts\/[0-9a-f-]+$/.test(url.pathname)) {
      const fixed = submitted.includes("delete-bucket-policy --bucket");
      return json(route, { attemptId: "00000000-0000-4000-8000-000000000001", missionId: "i-open-bucket", status: "done", passed: fixed, checks: checks.map((c) => ({ ...c, passed: fixed || c.id === "data" })), xpAwarded: fixed ? 140 : 0, explanation: fixed ? "Mission complete." : "Two checks failed.", error: null });
    }
    realCalls++;
    return route.abort();
  });

  // The checkup and the practice deploy are answered with the real rules over a tiny parsed template.
  let checkups = 0;
  await ctx.route("**/api/labs/status", (route) => json(route, { templateDoctor: true, iamPolicy: true, s3Lab: true, professor: true, doctorAi: { enabled: true, providers: ["DeepSeek (based in China)", "xAI"] } }));
  // The AI routes are simulated too: no model is called by this test.
  await ctx.route("**/api/labs/template-hint", (route) => json(route, { tier: route.request().postDataJSON().tier, hint: "Which setting keeps stored objects unreadable on disk?", provider: "DeepSeek (based in China)" }));
  await ctx.route("**/api/labs/template-fix", (route) => {
    const original = route.request().postDataJSON().template;
    return json(route, { proven: true, attempts: 1, provider: "xAI", fixed: ["AdminRole: IAM policies avoid wildcards"], added: [], deletes: ["AppLogs: log entries are deleted after 90 days"], template: original.replace('Action: "*"', "Action: s3:GetObject") });
  });
  await ctx.route("**/api/labs/template-doctor", (route) => {
    const encrypted = checkups++ > 0;
    const review = reviewTemplate({ Resources: { SiteBucket: { Type: "AWS::S3::Bucket", Properties: encrypted ? { BucketEncryption: {} } : {} } } });
    return json(route, { findings: [], counts: { errors: 0, warnings: 0, informational: 0 }, truncated: false, durationMs: 4200, review });
  });
  await ctx.route("**/api/labs/template-rehearsal", (route) =>
    json(route, { created: true, status: "CREATE_COMPLETE", reason: "", durationMs: 9000, resources: [{ logicalId: "SiteBucket", type: "AWS::S3::Bucket", physicalId: "practice-sitebucket-abc123", verified: true }] }),
  );

  await page.goto(BASE, { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: /Start Daily Run|Run again/ }).first().waitFor({ timeout: 90000 });
  const card = page.getByRole("button", { name: /Open incident/ });
  t(`${label}: Today shows the open incident with its reward`, (await card.count()) === 1 && /\+100 XP on first clear, \+40/.test(await card.innerText()));
  await card.scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${SHOTS}/labs-today-${label}.png` });

  const nav = page.locator(`nav[aria-label="${navLabel}"] button`);
  t(`${label}: six primary destinations including Labs`, (await nav.count()) === 6 && (await nav.filter({ hasText: "Labs" }).count()) === 1);

  const dev = page.locator('button[title^="Sign in with the local test account"]').first();
  if (await dev.isVisible().catch(() => false)) await dev.click();
  else await page.evaluate(async () => (await import("/src/lib/firebase.ts")).loginWithDevAccount());
  await page.waitForFunction(async () => !!(await import("/src/lib/firebase.ts")).auth.currentUser, null, { timeout: 30000 });

  await card.click();
  await page.getByRole("heading", { name: "Cloud Labs" }).waitFor({ timeout: 30000 });
  await page.getByText("Break-and-Fix Incidents").first().waitFor({ timeout: 30000 });
  t(`${label}: the card opens Labs on the incidents`, await page.getByText("Incident report").first().isVisible());
  t(`${label}: progress starts at zero`, (await page.getByText("0 of 3").count()) === 3);
  await page.getByRole("radio", { name: /Customer files are public/ }).click();
  const box = page.getByRole("textbox", { name: /AWS CLI commands/ });
  await page.getByRole("button", { name: "Run my fix" }).click();
  const only = page.getByText("Your commands only looked around");
  await only.waitFor({ timeout: 30000 });
  await page.waitForTimeout(600);
  t(`${label}: a look-only run says nothing changed, in view`, await only.evaluate((el) => { const r = el.getBoundingClientRect(); return r.top >= 0 && r.bottom <= window.innerHeight; }));
  await page.screenshot({ path: `${SHOTS}/labs-lookonly-${label}.png` });
  // Help on the same screen: lessons, line-by-line explanations and tap-to-build. None of it calls a server.
  await page.getByRole("button", { name: "Learn: No bucket policy grants access to everyone" }).click();
  t(`${label}: a check opens into a lesson with a trap and an example`, (await page.getByText("Common trap:").isVisible()) && (await page.getByText("aws s3api delete-bucket-policy --bucket example-photos").isVisible()));
  await page.getByText("Common trap:").scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${SHOTS}/labs-lesson-${label}.png` });
  const coach = page.getByRole("region", { name: "What your commands do" });
  t(`${label}: the coach explains the starter lines as looking only`, (await coach.getByText("Looks", { exact: true }).count()) === 2 && (await coach.getByText("Changes", { exact: true }).count()) === 0);
  await page.getByRole("button", { name: "Tap to build a command" }).click();
  const blocks = page.getByRole("group", { name: "Command blocks" });
  await blocks.getByRole("button", { name: "Remove the bucket policy" }).click();
  await blocks.getByRole("button", { name: "Set Block Public Access" }).click();
  const add = blocks.getByRole("button", { name: "Add this line" });
  t(`${label}: a block with blanks waits for them`, await add.isDisabled());
  for (const name of ["BlockPublicAcls and IgnorePublicAcls", "BlockPublicPolicy and RestrictPublicBuckets"]) await blocks.getByRole("radiogroup", { name }).getByRole("radio", { name: "true" }).click();
  await blocks.scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${SHOTS}/labs-blocks-${label}.png` });
  await add.click();
  const built = await box.inputValue();
  t(`${label}: tapped blocks write the commands for this bucket`, built.includes("aws s3api delete-bucket-policy --bucket cm-incident-files" + String.fromCharCode(10)) && built.includes("RestrictPublicBuckets=true") && (await page.getByText("changes: 2 of 2").isVisible()));
  t(`${label}: the coach labels the new lines`, (await coach.getByText("Removes", { exact: true }).count()) === 1 && (await coach.getByText("Changes", { exact: true }).count()) === 1);
  await coach.scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${SHOTS}/labs-coach-${label}.png` });
  t(`${label}: no agent pop-up covers the help`, (await page.getByText(/spotted a .* gap/).count()) === 0);
  await box.fill("aws s3api get-bucket-policy --bucket cm-incident-files\naws s3api delete-bucket-policy --bucket cm-incident-files\naws s3api put-public-access-block --bucket cm-incident-files");
  t(`${label}: look-around commands are not counted`, await page.getByText("changes: 2 of 2").isVisible());
  const noSideways = () => page.evaluate(() => { const m = document.querySelector("main") || document.documentElement; return m.scrollWidth <= m.clientWidth + 1; });
  t(`${label}: no sideways scroll`, await noSideways());
  await page.screenshot({ path: `${SHOTS}/labs-incident-${label}.png` });

  await page.getByRole("button", { name: "Run my fix" }).click();
  await page.getByText("Mission cleared: +140 XP").waitFor({ timeout: 30000 });
  t(`${label}: a graded fix shows the XP the server awarded`, submitted.includes("delete-bucket-policy"));
  t(`${label}: progress updates after the run`, (await page.getByText("1 of 3").count()) >= 1);
  await page.getByText("Mission cleared: +140 XP").scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${SHOTS}/labs-result-${label}.png` });
  const replay = page.getByRole("region", { name: "Run replay" });
  t(`${label}: the replay opens on the first command that changed a check`, /Command 2 of 2/.test(await replay.innerText()) && (await replay.getByText("Turned green here").count()) === 1);
  await replay.scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${SHOTS}/labs-replay-${label}.png` });
  await replay.getByRole("button", { name: "Previous command" }).click();
  t(`${label}: stepping back shows the earlier command and its reply`, /changed no check/.test(await replay.innerText()) && /public/.test(await replay.innerText()));
  t(`${label}: the replay has no sideways scroll`, await noSideways());

  // Template Doctor: two checkups (the second one healed a problem), then a practice deploy.
  await page.getByRole("tab", { name: "Template Doctor" }).click();
  await page.getByRole("heading", { name: "Heal a sick template" }).waitFor({ timeout: 30000 });
  await page.getByRole("button", { name: "Load a sick example" }).click();
  await page.getByRole("button", { name: "Run checkup" }).click();
  await page.getByText("Not assessed").first().waitFor({ timeout: 30000 });
  t(`${label}: the checkup scores pillars and leaves unchecked ones unassessed`, await page.getByText("0%").first().isVisible());
  await page.getByRole("button", { name: "Check again" }).click();
  await page.getByText("Since your last checkup: 1 fixed").waitFor({ timeout: 30000 });
  t(`${label}: the second checkup says what was fixed`, await page.getByText("Fixed: SiteBucket: Default encryption is declared").isVisible());
  t(`${label}: checkup has no sideways scroll`, await noSideways());
  await page.getByRole("region", { name: "Checkup results" }).scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${SHOTS}/labs-doctor-checkup-${label}.png` });
  const ai = page.getByRole("region", { name: "AI help" });
  await ai.waitFor({ timeout: 30000 });
  t(`${label}: AI help says who receives the template`, /sends your template .* DeepSeek \(based in China\) or xAI/.test(await ai.innerText()));
  await ai.getByRole("button", { name: "Get a hint" }).click();
  await ai.getByText("Which setting keeps stored objects").waitFor({ timeout: 30000 });
  t(`${label}: a hint is labelled as unchecked AI text`, await ai.getByText("AI text, not checked by the sandbox.").isVisible());
  await ai.getByRole("button", { name: "Fix it with AI" }).click();
  await ai.getByText("Proven in the sandbox").waitFor({ timeout: 30000 });
  t(`${label}: the proven fix is shown as a diff`, /\+\s+Action: s3:GetObject/.test(await ai.locator("pre").innerText()));
  t(`${label}: a fix that deletes data says so`, await ai.getByText("This fix deletes data on a schedule").isVisible());
  t(`${label}: AI help has no sideways scroll`, await noSideways());
  await ai.scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${SHOTS}/labs-doctor-ai-${label}.png` });
  await ai.getByRole("button", { name: "Put this template in the editor" }).click();
  t(`${label}: using the fix fills the editor and clears the old proof`, (await page.locator("#lint-lab-input-cloudformation").inputValue()).includes("Action: s3:GetObject") && (await ai.getByText("Proven in the sandbox").count()) === 0);
  await page.getByRole("button", { name: "Practice deploy" }).click();
  await page.getByText("The mock AWS created your stack").waitFor({ timeout: 30000 });
  await page.getByRole("region", { name: "Practice deploy" }).scrollIntoViewIfNeeded();
  t(`${label}: the practice deploy lists what the mock created`, await page.getByText("Found in the mock account").isVisible());
  await page.screenshot({ path: `${SHOTS}/labs-doctor-deploy-${label}.png` });

  await page.getByRole("tab", { name: "S3 Lab" }).click();
  await page.getByRole("button", { name: "Learn: Versioning is enabled" }).click();
  t(`${label}: the S3 lab teaches its checks before a run`, await page.getByText("Common trap:").isVisible());
  t(`${label}: the S3 lab has no sideways scroll with help open`, await noSideways());
  await page.getByRole("tab", { name: "IAM Linter" }).click();
  await page.getByText("New to IAM policies?").click();
  t(`${label}: the IAM linter has a starter lesson`, await page.getByText("An explicit Deny always wins").isVisible());
  for (const tab of ["Missions", "Incidents"]) await page.getByRole("tab", { name: tab }).click();
  t(`${label}: the other labs still open`, await page.getByText("Incident report").first().isVisible());
  await nav.filter({ hasText: "Learn" }).click();
  await page.getByText("Service Glossary").first().waitFor({ timeout: 30000 });
  t(`${label}: Learn no longer carries Sandbox Labs`, (await page.getByRole("button", { name: "Sandbox Labs" }).count()) === 0);
  t(`${label}: no unexpected lab calls and no page errors`, realCalls === 0 && errors.length === 0, errors.slice(0, 3).join(" | "));
  await ctx.close();
}

// A guest can watch the recorded example: no sign-in, no lab call.
for (const [label, options, navLabel] of [
  ["desktop", { viewport: { width: 1440, height: 900 } }, "Primary desktop navigation"],
  ["phone-dark", { ...devices["iPhone 15"], defaultBrowserType: undefined, colorScheme: "dark" }, "Primary mobile navigation"],
]) {
  const ctx = await browser.newContext(options);
  const page = await ctx.newPage();
  await page.addInitScript((dark) => {
    try {
      localStorage.setItem("cm_sfx_v1", JSON.stringify({ muted: true, volume: 0 }));
      localStorage.setItem("cm_first_win_v1", "1");
      if (dark) localStorage.setItem("aws_theme_dark_v1", "true");
    } catch {}
  }, label.includes("dark"));
  let writes = 0;
  page.on("request", (r) => { if (r.url().includes("/api/labs/") && r.method() === "POST") writes++; });
  await page.goto(BASE, { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: /Start Daily Run|Run again/ }).first().waitFor({ timeout: 90000 });
  await page.locator(`nav[aria-label="${navLabel}"] button`).filter({ hasText: "Labs" }).click();
  await page.getByRole("button", { name: "Show me how it works" }).click();
  const tour = page.getByRole("region", { name: "Lab tour" });
  t(`${label}: a guest gets the tour, labelled as recorded, from the first command`, (await tour.getByText("Recorded example", { exact: true }).isVisible()) && /Command 1 of 3/.test(await tour.innerText()) && /changed no check/.test(await tour.innerText()));
  const next = tour.getByRole("button", { name: "Next command" });
  await next.click();
  t(`${label}: the tour shows the command that closed the policy`, (await tour.getByText("Turned green here").count()) === 1 && /delete-bucket-policy/.test(await tour.innerText()));
  await tour.scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${SHOTS}/labs-tour-${label}.png` });
  await next.click();
  t(`${label}: the tour ends on the third command`, /Command 3 of 3/.test(await tour.innerText()) && (await next.isDisabled()));
  t(`${label}: the tour fits the screen and sends nothing`, (await page.evaluate(() => { const m = document.querySelector("main") || document.documentElement; return m.scrollWidth <= m.clientWidth + 1; })) && writes === 0);
  await ctx.close();
}

await browser.close();
console.log(`\n${passed} passed, ${failed} failed`);
process.exitCode = failed ? 1 : 0;
