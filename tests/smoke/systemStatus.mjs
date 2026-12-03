/**
 * Browser test of System Status: public view, "Run check", and the saved/waiting line for guest and signed-in learners.
 * Needs the app running with the Auth Emulator (npm run dev:emulator). Usage:
 *   BASE_URL=http://localhost:3000 node tests/smoke/systemStatus.mjs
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

const res = await fetch(`${BASE}/api/system-status`);
const body = await res.json();
t("public endpoint answers", res.status === 200, String(res.status));
t("public view has only status and services", Object.keys(body).join() === "status,services", Object.keys(body).join());
t("every value is ok, degraded or down", [body.status, ...Object.values(body.services)].every((v) => ["ok", "degraded", "down"].includes(v)));
console.log("      reported:", JSON.stringify(body));
t("details refuse a caller without a token", (await fetch(`${BASE}/api/system-status/details`)).status === 401);

const browser = await chromium.launch();
for (const [label, options] of [
  ["desktop", { viewport: { width: 1440, height: 900 } }],
  ["phone", devices["iPhone 15"]],
]) {
  const ctx = await browser.newContext({ ...options, defaultBrowserType: undefined });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.addInitScript(() => {
    localStorage.setItem("cm_sfx_v1", JSON.stringify({ muted: true, volume: 0 }));
    localStorage.setItem("cm_first_win_v1", "1");
  });
  await page.goto(BASE, { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: /Start Daily Run|Run again/ }).first().waitFor({ timeout: 60000 });

  const openStatus = async () => {
    await page.getByRole("button", { name: /^Progress$/ }).locator("visible=true").first().click();
    await page.getByRole("button", { name: "Cloud Sync & Backups" }).click();
    await page.getByTestId("status-app").waitFor({ timeout: 30000 });
  };
  await openStatus();
  const line = () => page.getByTestId("sync-state").innerText();
  t(`${label}: guest is told progress stays on the device`, (await line()).includes("only on this device"), await line());
  const before = await page.locator('[data-testid^="status-"]').count();
  // Every service the server reports is listed (8, plus "Lab sandbox" when the agent box is wired).
  const reported = await page.evaluate(async () => Object.keys((await (await fetch("/api/system-status")).json()).services).length);
  t(`${label}: every reported service is listed`, before === reported && before >= 8, `${before} of ${reported}`);
  const [again] = await Promise.all([
    page.waitForResponse((r) => r.url().endsWith("/api/system-status")),
    page.getByRole("button", { name: "Run check" }).click(),
  ]);
  t(`${label}: "Run check" asks again`, again.status() === 200);

  const email = `status-test-${label}-${Date.now()}@example.test`;
  await page.evaluate(async (e) => {
    const m = await import("/src/lib/firebase.ts");
    await m.registerWithEmail(e, "test-password-123", "Status Test");
  }, email);
  await page.waitForTimeout(5000);
  await openStatus();
  await page.waitForFunction(() => /All changes saved/.test(document.querySelector('[data-testid="sync-state"]')?.textContent || ""), null, { timeout: 30000 }).catch(() => {});
  t(`${label}: signed in shows saved`, (await line()).startsWith("All changes saved"), await line());

  await page.route("**/api/progress", (route) => (route.request().method() === "POST" ? route.abort() : route.continue()));
  await page.getByRole("button", { name: "Goals & Studio Settings" }).click();
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: `${SHOTS}/status-${label}-settings.png` });
  const goal = page.getByRole("button", { name: /^(5|15|30)\s*(m|min|mins|minutes)\b/i });
  const count = await goal.count();
  for (let i = 0; i < count && i < 3; i++) await goal.nth(i).click();
  await page.waitForTimeout(2500);
  await page.getByRole("button", { name: "Cloud Sync & Backups" }).click();
  await page.getByTestId("status-app").waitFor();
  t(`${label}: a failed save shows changes waiting`, /waiting to sync/.test(await line()), `${count} goal buttons; ${await line()}`);
  await page.screenshot({ path: `${SHOTS}/status-${label}.png` });
  if (label === "desktop") {
    const header = await page.getByRole("button", { name: "Toggle Cloud Health Dashboard" }).innerText();
    t(`${label}: header does not claim "Synced" while changes wait`, /Unsaved|Syncing/.test(header), header);
  }
  await page.unroute("**/api/progress");
  await page.getByRole("button", { name: "Goals & Studio Settings" }).click();
  await goal.nth(0).click();
  await page.waitForTimeout(3000);
  await page.getByRole("button", { name: "Cloud Sync & Backups" }).click();
  await page.getByTestId("status-app").waitFor();
  t(`${label}: saved again once the save succeeds`, (await line()).startsWith("All changes saved"), await line());

  const wide = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  t(`${label}: no sideways scroll`, wide <= 1, String(wide));
  t(`${label}: no page errors`, errors.length === 0, errors.join(" | "));
  await ctx.close();
}
await browser.close();
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
