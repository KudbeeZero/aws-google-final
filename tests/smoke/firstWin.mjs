/**
 * Browser test of the "Try one real exam question" card: shown once to a brand-new learner, counted as evidence
 * and in the tutor's memory, and never shown to an established account (after sign-in, sign-out, or on a new device).
 * Needs the app running with the Auth Emulator (npm run dev:emulator). Usage:
 *   BASE_URL=http://localhost:3000 node tests/smoke/firstWin.mjs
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
const CARD = "Try one real exam question";

async function open(options) {
  const ctx = await browser.newContext(options);
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.addInitScript(() => {
    try {
      localStorage.setItem("cm_sfx_v1", JSON.stringify({ muted: true, volume: 0 }));
    } catch {}
  });
  await page.goto(BASE, { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: /Start Daily Run|Run again/ }).first().waitFor({ timeout: 60000 });
  return { ctx, page, errors };
}

const fb = (page, body, arg) =>
  page.evaluate(
    async ([src, a]) => {
      const m = await import("/src/lib/firebase.ts");
      return await new Function("m", "a", `return (async () => { ${src} })()`)(m, a);
    },
    [body, arg]
  );
const signedIn = (page) => page.waitForFunction(async () => !!(await import("/src/lib/firebase.ts")).auth.currentUser, null, { timeout: 30000 });
const cardVisible = (page) => page.getByText(CARD).first().isVisible().catch(() => false);
// The card must stay hidden for the whole window, not just at one instant.
const neverShownFor = async (page, ms) => {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await cardVisible(page)) return false;
    await page.waitForTimeout(250);
  }
  return true;
};
const signOutAndReload = async (page) => {
  await Promise.all([
    page.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 40000 }),
    page.evaluate(() => void import("/src/lib/firebase.ts").then((m) => m.logoutUser())),
  ]);
  await page.getByRole("button", { name: /Start Daily Run|Run again/ }).first().waitFor({ timeout: 60000 });
};

for (const [label, options] of [
  ["desktop", { viewport: { width: 1440, height: 900 } }],
  ["phone", devices["iPhone 15"]],
]) {
  const acc = { email: `firstwin-test-${label}-${Date.now()}@example.test`, password: "test-password-123" };
  {
    const { ctx, page, errors } = await open(options);
    await page.getByText(CARD).first().waitFor({ timeout: 20000 });
    t(`${label}: a brand-new guest sees the card`, true);
    await page.locator('section[aria-label="Your first question"] button').filter({ hasText: /\S{4,}/ }).first().click();
    await page.waitForTimeout(2000);
    const quiz = await page.evaluate(() => JSON.parse(localStorage.getItem("aws_guest_quizHistory_v1") || "{}"));
    t(`${label}: the answer counts as readiness evidence`, Object.keys(quiz).length === 1, JSON.stringify(quiz));
    const mem = await page.evaluate(() => JSON.parse(localStorage.getItem("cloudmaster_agent_workforce_memory_v1") || "{}"));
    t(`${label}: the answer reaches the tutor's memory`, (mem.recentEvents || []).length > 0, String((mem.recentEvents || []).length));
    await page.getByRole("button", { name: /^Continue$/ }).click();
    t(`${label}: the card closes`, await neverShownFor(page, 1500));

    await page.reload({ waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: /Start Daily Run|Run again/ }).first().waitFor({ timeout: 60000 });
    t(`${label}: not shown again after a reload`, await neverShownFor(page, 4000));

    await fb(page, `await m.registerWithEmail(a.email, a.password, "First Win Test");`, acc);
    await signedIn(page);
    await page.waitForTimeout(4000);
    await signOutAndReload(page);
    // Signing out clears this browser, so the guest screen may offer it; signing back in must remove it.
    await fb(page, `await m.loginWithEmail(a.email, a.password);`, acc);
    await signedIn(page);
    await page.waitForTimeout(4000);
    t(`${label}: gone once an established account loads`, await neverShownFor(page, 4000));
    await page.screenshot({ path: `${SHOTS}/firstwin-${label}-signedin.png` });
    t(`${label}: no page errors`, errors.length === 0, errors.join(" | ").slice(0, 300));
    await ctx.close();
  }
  {
    // A new device: the account already answered, so it never appears after load.
    const { ctx, page } = await open(options);
    await fb(page, `await m.loginWithEmail(a.email, a.password);`, acc);
    await signedIn(page);
    await page.waitForTimeout(4000);
    t(`${label}: not shown on a new device for an account that already answered`, await neverShownFor(page, 5000));
    await ctx.close();
  }
}

await browser.close();
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
