/**
 * The Labs screens against the REAL sandbox: costs two throwaway box runs, so it needs the owner's yes each time.
 * One incident built with command blocks (mission path) and one S3 Lab challenge (direct path), each followed by
 * its replay. Nothing is simulated except the sign-in (Auth Emulator). Usage:
 *   BASE_URL=http://localhost:3016 npx tsx tests/smoke/labs-live.mjs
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
const ctx = await browser.newContext({ ...devices["iPhone 15"], defaultBrowserType: undefined, colorScheme: "dark" });
const page = await ctx.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
await page.addInitScript(() => {
  localStorage.setItem("cm_sfx_v1", JSON.stringify({ muted: true, volume: 0 }));
  localStorage.setItem("cm_first_win_v1", "1");
  localStorage.setItem("aws_theme_dark_v1", "true");
});
try {
  await page.goto(BASE, { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: /Start Daily Run|Run again/ }).first().waitFor({ timeout: 90000 });
  const dev = page.locator('button[title^="Sign in with the local test account"]').first();
  if (await dev.isVisible().catch(() => false)) await dev.click();
  else await page.evaluate(async () => (await import("/src/lib/firebase.ts")).loginWithDevAccount());
  await page.waitForFunction(async () => !!(await import("/src/lib/firebase.ts")).auth.currentUser, null, { timeout: 30000 });
  await page.locator('nav[aria-label="Primary mobile navigation"] button').filter({ hasText: "Labs" }).click();
  await page.getByRole("tab", { name: "Incidents" }).click();
  await page.getByRole("radio", { name: /Customer files are public/ }).click();

  // Mission path: one typed look, two lines built by tapping.
  const box = page.getByRole("textbox", { name: /AWS CLI commands/ });
  await box.fill("aws s3api get-bucket-policy --bucket cm-incident-files\n");
  await page.getByRole("button", { name: "Tap to build a command" }).click();
  const blocks = page.getByRole("group", { name: "Command blocks" });
  await blocks.getByRole("button", { name: "Remove the bucket policy" }).click();
  await blocks.getByRole("button", { name: "Set Block Public Access" }).click();
  for (const name of ["BlockPublicAcls and IgnorePublicAcls", "BlockPublicPolicy and RestrictPublicBuckets"]) await blocks.getByRole("radiogroup", { name }).getByRole("radio", { name: "true" }).click();
  await blocks.getByRole("button", { name: "Add this line" }).click();
  await page.getByRole("button", { name: "Run my fix" }).click();
  await page.getByText(/Mission cleared/).first().waitFor({ timeout: 120000 });
  const replay = page.getByRole("region", { name: "Run replay" });
  await replay.waitFor({ timeout: 30000 });
  t("incident: tapped commands clear the mission in the real sandbox", true);
  t("incident: the replay opens on the command that closed the policy", /Command 2 of 3/.test(await replay.innerText()) && (await replay.getByText("Turned green here").count()) === 1, await replay.innerText());
  await replay.scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${SHOTS}/live-incident-replay.png` });
  await replay.getByRole("button", { name: "Previous command" }).click();
  t("incident: looking first changed no check and shows the real reply", /changed no check/.test(await replay.innerText()) && /PublicRead/.test(await replay.innerText()));
  await replay.getByRole("button", { name: "Next command" }).click();
  await replay.getByRole("button", { name: "Next command" }).click();
  t("incident: the third command turned the last check green", /Command 3 of 3/.test(await replay.innerText()) && (await replay.getByText("Turned green here").count()) === 1);

  // Direct path: the S3 Lab, answered with the lab's own commands.
  await page.getByRole("tab", { name: "S3 Lab" }).click();
  await page.getByRole("radio", { name: /Versioned audit logs/ }).click();
  await page.locator("#s3-lab-input").fill("aws s3 mb s3://cm-audit-logs\naws s3api put-bucket-versioning --bucket cm-audit-logs --versioning-configuration Status=Enabled\naws s3 cp report.txt s3://cm-audit-logs/2026/report.txt");
  await page.getByRole("button", { name: "Run commands" }).click();
  await page.getByText("Challenge complete").waitFor({ timeout: 120000 });
  await replay.waitFor({ timeout: 30000 });
  const first = await replay.innerText();
  t("s3 lab: the real run passes and replays from the first command", /Command 1 of 3/.test(first) && /0 of \d checks passed/.test(first) && (await replay.getByText("Turned green here").count()) === 1, first);
  for (const n of [2, 3]) {
    await replay.getByRole("button", { name: "Next command" }).click();
    t(`s3 lab: command ${n} turned one check green`, new RegExp(`Command ${n} of 3`).test(await replay.innerText()) && (await replay.getByText("Turned green here").count()) === 1);
  }
  await replay.scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${SHOTS}/live-s3-replay.png` });
  t("no page errors", errors.length === 0, errors.slice(0, 3).join(" | "));
} catch (e) {
  t("the live walk finished", false, String(e).slice(0, 400));
  await page.screenshot({ path: `${SHOTS}/live-failure.png` });
}
await browser.close();
console.log(`\n${passed} passed, ${failed} failed`);
process.exitCode = failed ? 1 : 0;
