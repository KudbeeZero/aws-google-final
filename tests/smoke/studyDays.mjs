/**
 * Browser test of study days, as a guest in US Central time in the evening (already tomorrow in UTC).
 * Needs the app running (npm run dev or dev:emulator). Usage: BASE_URL=http://localhost:3000 node tests/smoke/studyDays.mjs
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

const browser = await chromium.launch();
const NOW = new Date("2026-03-11T02:00:00Z"); // 9 pm on 10 March in Chicago

async function visit(options, log) {
  const ctx = await browser.newContext({ ...options, defaultBrowserType: undefined, timezoneId: "America/Chicago" });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.clock.setFixedTime(NOW);
  await page.addInitScript((seed) => {
    if (localStorage.getItem("seeded")) return;
    localStorage.setItem("seeded", "1");
    localStorage.setItem("cm_sfx_v1", JSON.stringify({ muted: true, volume: 0 }));
    localStorage.setItem("cm_first_win_v1", "1");
    localStorage.setItem("aws_guest_dailyMinutesLog_v1", JSON.stringify(seed));
    // What older versions stored: yesterday's total, with no date attached.
    localStorage.setItem("aws_guest_todayStudyMinutes_v1", "20");
  }, log);
  await page.goto(BASE, { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: /Start Daily Run|Run again/ }).first().waitFor({ timeout: 60000 });
  await page.waitForTimeout(2500);
  const stored = () => page.evaluate(() => JSON.parse(localStorage.getItem("aws_guest_dailyMinutesLog_v1") || "{}"));
  return { ctx, page, errors, stored };
}

const streakShown = (page, n) => page.locator("header").getByText(new RegExp(`^${n}d$`)).count();

for (const [label, options] of [
  ["desktop", { viewport: { width: 1440, height: 900 } }],
  ["phone", devices["iPhone 15"]],
]) {
  {
    const { ctx, page, errors, stored } = await visit(options, { "2026-03-09": 20 });
    const log = await stored();
    t(`${label}: yesterday's minutes are not copied into a new day`, !log["2026-03-10"] && !log["2026-03-11"], JSON.stringify(log));
    if (label === "desktop") t(`${label}: streak is 1 day, from yesterday`, (await streakShown(page, 1)) > 0);
    await page.getByRole("button", { name: /^Progress$/ }).locator("visible=true").first().click();
    await page.getByRole("button", { name: "Readiness & Analytics" }).click();
    await page.waitForTimeout(3000);
    const invented = await page.evaluate(() => localStorage.getItem("aws_weekly_study_minutes_v3"));
    t(`${label}: charts store no invented minutes`, invented === null, String(invented));
    await page.screenshot({ path: `${SHOTS}/days-${label}.png`, fullPage: true });
    t(`${label}: no page errors`, errors.length === 0, errors.join(" | "));
    await ctx.close();
  }
  {
    const { ctx, page, stored } = await visit(options, { "2026-03-09": 10, "2026-03-10": 10 });
    if (label === "desktop") t(`${label}: evening study counts for today (2 day streak)`, (await streakShown(page, 2)) > 0);
    const log = await stored();
    t(`${label}: nothing is filed under tomorrow's UTC date`, !("2026-03-11" in log), JSON.stringify(log));
    await ctx.close();
  }
}
await browser.close();
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
