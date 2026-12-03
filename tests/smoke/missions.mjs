/**
 * Browser test of Professor Cloud Missions (Sandbox Labs > Missions, and "Mission for you" in the tutor).
 * Never runs the sandbox: it only submits input the server refuses before any box starts.
 * Needs the app running with the Auth Emulator (npm run dev:emulator). Usage:
 *   BASE_URL=http://localhost:3011 node tests/smoke/missions.mjs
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

const fb = (page, body, arg) =>
  page.evaluate(
    async ([src, a]) => {
      const m = await import("/src/lib/firebase.ts");
      return await new Function("m", "a", `return (async () => { ${src} })()`)(m, a);
    },
    [body, arg]
  );

for (const [label, options] of [
  ["desktop", { viewport: { width: 1440, height: 900 } }],
  ["phone", devices["iPhone 15"]],
]) {
  for (const scheme of ["light", "dark"]) {
    const ctx = await browser.newContext({ ...options, colorScheme: scheme });
    const page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    // The server allows 120 API requests a minute per IP; back-to-back runs can hit it. Say so instead of looking flaky.
    page.on("response", (r) => r.status() === 429 && console.log(`NOTE  rate limited (429): ${new URL(r.url()).pathname}`));
    await page.addInitScript((dark) => {
      try {
        localStorage.setItem("cm_sfx_v1", JSON.stringify({ muted: true, volume: 0 }));
        localStorage.setItem("aws_sandbox_lab_tab_v1", "missions");
        if (dark) localStorage.setItem("aws_dark_mode", "true");
      } catch {}
    }, scheme === "dark");
    await page.goto(BASE, { waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: /Start Daily Run|Run again/ }).first().waitFor({ timeout: 60000 });
    const acc = { email: `missions-${label}-${scheme}-${Date.now()}@example.test`, password: "test-password-123" };
    await fb(page, `await m.registerWithEmail(a.email, a.password, "Missions Test");`, acc);
    await page.waitForFunction(async () => !!(await import("/src/lib/firebase.ts")).auth.currentUser, null, { timeout: 30000 });
    if (scheme === "dark") {
      const isDark = await page.evaluate(() => document.documentElement.classList.contains("dark"));
      if (!isDark) await page.keyboard.press("Control+Shift+D");
    }

    // Sandbox Labs > Missions
    await page.getByRole("button", { name: /^Learn$/ }).first().click();
    await page.getByRole("button", { name: /Sandbox Labs/ }).first().click();
    const section = page.locator('section[aria-label="Professor Cloud Missions"]');
    await section.waitFor({ timeout: 30000 });
    t(`${label}/${scheme}: the Missions tab opens`, true);
    const cards = await section.getByRole("radio").count();
    t(`${label}/${scheme}: three missions with the reward shown up front`, cards === 3 && (await section.getByText(/\+60 XP on first clear/).count()) === 1, String(cards));

    // A refused submit (16 commands) shows the server's message and never starts a box.
    await section.getByRole("radio", { name: /audit-logs bucket/ }).click();
    await section.locator("textarea").fill(Array(16).fill("aws s3 ls").join("\n"));
    await section.getByRole("button", { name: /Submit mission/ }).click();
    const alert = section.getByRole("alert");
    await alert.waitFor({ timeout: 15000 });
    t(`${label}/${scheme}: an invalid submit shows the server's reason`, /at most 15 commands/i.test(await alert.innerText()), await alert.innerText());

    await section.getByRole("radio", { name: /Least-privilege/ }).click();
    await section.getByRole("button", { name: /Hints/ }).click();
    await page.screenshot({ path: `${SHOTS}/missions-${label}-${scheme}.png`, fullPage: false });

    // Live Box: an answer that is not JSON is graded without starting a sandbox, but runs the full live flow.
    await section.locator("textarea").fill("this is not a JSON policy");
    await section.getByRole("button", { name: /Submit mission/ }).click();
    const log = section.getByRole("log");
    const logShown = await log.waitFor({ timeout: 20000 }).then(() => true, () => false);
    t(`${label}/${scheme}: the Live Box opens`, logShown);
    const result = section.getByRole("status");
    const graded = await result.waitFor({ timeout: 60000 }).then(() => true, () => false);
    t(`${label}/${scheme}: the Live Box streams checks to a result`, graded && (await log.innerText()).includes("Only s3:GetObject is allowed"), graded ? "" : "no result");
    await log.scrollIntoViewIfNeeded().catch(() => {});
    await page.screenshot({ path: `${SHOTS}/missions-livebox-${label}-${scheme}.png`, fullPage: false });

    // Tutor > "Mission for you"
    await page.getByRole("button", { name: /^Tutor$/ }).first().click().catch(() => {});
    const missionBtn = page.getByRole("button", { name: "Mission for you" });
    const tutorHasButton = await missionBtn.waitFor({ timeout: 30000 }).then(() => true, () => false);
    t(`${label}/${scheme}: the tutor offers "Mission for you"`, tutorHasButton);
    if (tutorHasButton) {
      await missionBtn.click();
      const inTutor = page.locator('section[aria-label="Professor Cloud Missions"]');
      const opened = await inTutor.waitFor({ timeout: 20000 }).then(() => true, () => false);
      t(`${label}/${scheme}: the mission panel opens inside the tutor`, opened);
      await page.screenshot({ path: `${SHOTS}/missions-tutor-${label}-${scheme}.png`, fullPage: false });
    }

    t(`${label}/${scheme}: no page errors`, errors.length === 0, errors.join(" | "));
    await ctx.close();
  }
}

await browser.close();
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
