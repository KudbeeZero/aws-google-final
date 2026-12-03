/**
 * Browser test of "miss to proof": a wrong answer offers a lab, the lab says what was missed, a passed run is
 * marked proven and leads back to the same question. The sandbox is simulated: no box, no model. Needs the app with
 * the Auth Emulator (npm run dev:emulator). Usage:
 *   BASE_URL=http://localhost:3016 node tests/smoke/proof.mjs
 */
import { chromium, devices } from "playwright";
import fs from "node:fs";
import { trickQuestions } from "../../src/data";
import { dayNumber, DAILY_THEMES } from "../../src/services/dailyRun";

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
    localStorage.setItem("cm_sfx_v1", JSON.stringify({ muted: true, volume: 0 }));
    localStorage.setItem("cm_first_win_v1", "1");
    if (dark) localStorage.setItem("aws_theme_dark_v1", "true");
  }, label.includes("dark"));

  const json = (route, body) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
  await ctx.route("**/api/labs/status", (route) => json(route, { templateDoctor: true, iamPolicy: true, s3Lab: true, professor: true, doctorAi: { enabled: false, providers: [] } }));
  const checks = ["lint", "keeps", "rds-multi-az", "rds-backups", "rds-encrypted", "rds-private"].map((id) => ({ id, label: id, passed: true }));
  const attemptId = "00000000-0000-4000-8000-000000000002";
  await ctx.route("**/api/labs/missions**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith("/submit")) return json(route, { attemptId, status: "queued", via: "inline" });
    if (path.endsWith("/run")) return json(route, { outcome: "done" });
    if (path.endsWith("/events")) return json(route, { status: "final", events: [{ seq: 0, type: "done", ok: true, text: "Mission cleared" }] });
    if (path.endsWith(attemptId)) return json(route, { attemptId, missionId: "d-fragile-database", status: "done", passed: true, checks, xpAwarded: 100, explanation: "Simulated.", error: null });
    return json(route, { missions: [], available: true, queued: false, progress: [] });
  });
  // The built-in questions only, so the question order is known.
  await ctx.route("**/api/questions/**", (route) => route.fulfill({ status: 503, body: "" }));

  const nav = () => (navLabel ? page.locator(`nav[aria-label="${navLabel}"] button`) : page.locator("nav button:visible"));
  const offer = page.getByRole("region", { name: "Prove it in a lab" });
  const banner = page.getByRole("region", { name: "Your missed question" });
  const shot = (name) => page.screenshot({ path: `${SHOTS}/proof-${name}-${label}.png` });
  const sideways = () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  const option = (text) => page.getByRole("button", { name: text }).first();

  await page.goto(BASE, { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: /Start Daily Run|Run again/ }).first().waitFor({ timeout: 90000 });
  await nav().filter({ hasText: "Practice" }).first().click();
  await page.getByRole("button", { name: /AI Question Bank/ }).click();

  const stem = page.getByText("A hospital scheduling application", { exact: false }).first();
  const next = page.getByRole("button", { name: "Next Question" });
  const choices = page.locator("button").filter({ has: page.locator("span", { hasText: /^[A-D]$/ }) });
  // Walk to the Multi-AZ question; answer others and move on. A question with no listed lab must offer nothing.
  let unlisted = null;
  for (let i = 0; i < 8 && !(await stem.isVisible()); i++) {
    await choices.first().click();
    if (await page.getByText("A startup wants every infrastructure", { exact: false }).count() === 0) unlisted ??= await offer.count();
    await next.click();
  }
  t(`${label}: the Multi-AZ question is reachable`, await stem.isVisible());
  t(`${label}: a question with no listed lab offers nothing`, unlisted === null || unlisted === 0);

  const right = "Deploy EC2 across multiple Availability Zones";
  const texts = await choices.allInnerTexts();
  const wrong = texts.findIndex((x) => !x.includes(right));
  await choices.nth(wrong).click();
  await offer.waitFor({ timeout: 10000 });
  t(`${label}: a wrong answer offers the lab`, (await offer.innerText()).includes("The fragile database"));
  t(`${label}: the offer says what the lab does not show`, (await offer.innerText()).includes("does not build a database"));
  t(`${label}: no sideways scroll on the offer`, (await sideways()) <= 1);
  await page.waitForTimeout(2500);
  t(`${label}: no agent pop-up covers the offer`, (await page.getByText(/spotted a .* gap/).count()) === 0);
  await offer.scrollIntoViewIfNeeded();
  await shot("offer");

  await offer.getByRole("button", { name: "Open the lab" }).click();
  await banner.waitFor({ timeout: 30000 });
  await page.waitForTimeout(900);
  const seen = await banner.innerText();
  t(`${label}: the lab shows the missed question and its answer`, seen.includes("hospital scheduling") && seen.includes(right));
  t(`${label}: the lab is the offered one`, (await page.getByRole("radio", { checked: true }).filter({ hasText: "The fragile database" }).count()) === 1);
  t(`${label}: nothing is called proven before a run`, !seen.includes("Proven"));
  t(`${label}: the banner is on screen`, await banner.evaluate((e) => { const r = e.getBoundingClientRect(); return r.top >= -5 && r.top < window.innerHeight; }));
  t(`${label}: no sideways scroll in the lab`, (await sideways()) <= 1);
  t(`${label}: opening the lab does not push the top bar off screen`, (await page.evaluate(() => window.scrollY)) === 0);
  await shot("lab");

  await banner.getByRole("button", { name: "Back to the question" }).click();
  await stem.waitFor({ timeout: 30000 });
  await page.waitForTimeout(900);
  t(`${label}: coming back keeps the top bar on screen`, (await page.evaluate(() => window.scrollY)) === 0);
  t(`${label}: back returns to the same question, unanswered`, (await stem.isVisible()) && (await offer.count()) === 0 && (await next.count()) === 0);

  await choices.nth(texts.findIndex((x) => x.includes(right))).click();
  t(`${label}: a right answer offers nothing`, (await next.count()) === 1 && (await offer.count()) === 0);

  await nav().filter({ hasText: "Labs" }).first().click();
  await page.getByRole("heading", { name: "Cloud Labs" }).waitFor({ timeout: 30000 });
  await page.waitForTimeout(900);
  t(`${label}: opening Labs normally shows no banner`, (await banner.count()) === 0);

  // Exam simulator: question 5 is the Multi-AZ trap.
  await nav().filter({ hasText: "Practice" }).first().click();
  await page.getByRole("button", { name: /Exam Simulator/ }).click();
  const trap = page.getByText("even if an entire physical data center goes offline", { exact: false }).first();
  for (let i = 0; i < 6 && !(await trap.isVisible()); i++) await page.getByRole("button", { name: "Next", exact: true }).click();
  const answer = "Multi-Availability Zone (Multi-AZ)";
  const rows = page.locator("div.select-none").filter({ hasText: /\S/ });
  const rowTexts = await rows.allInnerTexts();
  await rows.nth(rowTexts.findIndex((x) => /^[A-D]\b/.test(x) && !x.includes(answer))).click();
  await page.getByRole("button", { name: /Submit & Expose Trap/ }).click();
  await offer.waitFor({ timeout: 10000 });
  t(`${label}: the exam simulator offers the lab too`, (await offer.innerText()).includes("The fragile database"));
  // Signed in, with a simulated passing run: the lab is marked proven and leads back.
  const dev = page.locator('button[title^="Sign in with the local test account"]').first();
  if (await dev.isVisible().catch(() => false)) await dev.click();
  else await page.evaluate(async () => (await import("/src/lib/firebase.ts")).loginWithDevAccount());
  await page.waitForFunction(async () => !!(await import("/src/lib/firebase.ts")).auth.currentUser, null, { timeout: 30000 });
  await offer.getByRole("button", { name: "Open the lab" }).click();
  await banner.waitFor({ timeout: 30000 });
  await page.getByRole("button", { name: "Submit mission" }).or(page.getByRole("button", { name: "Submit healed template" })).first().click();
  await banner.getByText("Proven by your own run").waitFor({ timeout: 30000 });
  t(`${label}: a passed run is marked proven`, true);
  await banner.scrollIntoViewIfNeeded();
  await shot("proven");
  await banner.getByRole("button", { name: "Try the question again" }).click();
  await trap.waitFor({ timeout: 30000 });
  await page.waitForTimeout(600);
  t(`${label}: the way back opens the same exam question, unanswered`, (await trap.isVisible()) && (await offer.count()) === 0);

  // Daily Run: a missed trap question is offered on the end screen. The run is made predictable: a Cloud Concepts
  // day, and a history where q-5 is the only miss, so it comes up first.
  const guest = await browser.newContext(options);
  const run = await guest.newPage();
  run.on("pageerror", (x) => errors.push(String(x).slice(0, 200)));
  const day = new Date();
  while (DAILY_THEMES[dayNumber(day) % DAILY_THEMES.length].id !== "concepts") day.setDate(day.getDate() + 1);
  await run.clock.setFixedTime(day);
  await run.addInitScript((history) => {
    localStorage.setItem("cm_sfx_v1", JSON.stringify({ muted: true, volume: 0 }));
    localStorage.setItem("cm_first_win_v1", "1");
    localStorage.setItem("aws_guest_quizHistory_v1", history);
  }, JSON.stringify(Object.fromEntries(trickQuestions.map((q) => [q.id, q.id !== "q-5"]))));
  await run.goto(BASE, { waitUntil: "domcontentloaded" });
  await run.getByRole("button", { name: /Start Daily Run/ }).first().click();
  await run.keyboard.press("Enter");
  // The first question is the stored miss. Wait for the intro to leave before pressing anything.
  await run.locator("h2.font-display", { hasText: "entire physical data center" }).waitFor({ timeout: 15000 });
  let sawTrap = false;
  const endOffer = run.getByRole("region", { name: "Prove it in a lab" });
  const again = run.getByRole("button", { name: "Another run" });
  for (let i = 0; i < 200 && !(await again.isVisible()); i++) {
    const heading = await run.locator("h2.font-display").last().innerText().catch(() => "");
    const reveal = run.getByRole("button", { name: /Tap to reveal/ });
    const cont = run.getByRole("button", { name: /^(Next|Finish run)$/ });
    if (await cont.isVisible()) await cont.click({ timeout: 2000 }).catch(() => {}); // the old button may be animating out
    else if (await reveal.isVisible()) await reveal.click();
    else if (await run.getByRole("button", { name: /Got it/ }).isVisible()) await run.getByRole("button", { name: /Got it/ }).click();
    else if (heading.includes("entire physical data center")) {
      sawTrap = true;
      const opts = run.locator("button.border-2").filter({ hasText: /^[A-D]/ });
      const all = await opts.allInnerTexts();
      await opts.nth(all.findIndex((x) => !x.includes("Multi-AZ"))).click();
      t(`${label}: the Daily Run does not interrupt with an offer`, (await endOffer.count()) === 0);
      // A double tap on Next: the second lands on the button while it animates out.
      await run.getByRole("button", { name: "Next", exact: true }).evaluate((el) => {
        el.click();
        setTimeout(() => el.click(), 30);
      });
      await run.waitForTimeout(600);
      t(`${label}: a double tap on Next skips nothing`, (await run.getByRole("img", { name: "Question 2 of 10" }).count()) === 1);
    } else if (heading && !/^(Daily Run|Today:)/.test(heading)) await run.keyboard.press("a");
    await run.waitForTimeout(350);
  }
  t(`${label}: the stored miss came up in the run`, sawTrap);
  await endOffer.waitFor({ timeout: 10000 }).catch(async (x) => {
    console.log("END SCREEN:", (await run.locator("body").innerText()).slice(-700));
    throw x;
  });
  await endOffer.scrollIntoViewIfNeeded();
  await run.screenshot({ path: `${SHOTS}/proof-dailyrun-${label}.png` });
  await endOffer.getByRole("button", { name: "Open the lab" }).click();
  await run.getByRole("region", { name: "Your missed question" }).waitFor({ timeout: 30000 });
  t(`${label}: the end of a Daily Run opens the lab`, (await again.count()) === 0);
  await guest.close();

  t(`${label}: no page errors`, errors.length === 0, errors.join(" | "));
  await ctx.close();
}

await browser.close();
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
