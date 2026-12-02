/**
 * Browser test of sign-out: custom flashcard ownership, the unsynced-changes warning, and the phone sign-out path.
 * Needs the app running with the Auth Emulator (npm run dev:emulator). Usage:
 *   BASE_URL=http://localhost:3000 node tests/smoke/signout.mjs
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

async function open(contextOptions) {
  const ctx = await browser.newContext(contextOptions);
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => {
    if (m.type() === "error" && !/favicon|Failed to load resource|emulator|auth\/|net::|Failed to save|Failed to fetch|Cloud operation|Central State/i.test(m.text())) errors.push(m.text());
  });
  await page.addInitScript(() => {
    try {
      localStorage.setItem("cm_sfx_v1", JSON.stringify({ muted: true, volume: 0 }));
      localStorage.setItem("cm_first_win_v1", "1");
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
      const s = await import("/src/services/fsrsService.ts");
      return await new Function("m", "s", "a", `return (async () => { ${src} })()`)(m, s, a);
    },
    [body, arg]
  );

const signedIn = (page) => page.waitForFunction(async () => !!(await import("/src/lib/firebase.ts")).auth.currentUser, null, { timeout: 30000 });
const storedCards = (page) => page.evaluate(() => localStorage.getItem("aws_custom_flashcards_v2") || "[]");
const makeCard = (page, question) => fb(page, `s.mintCustomFlashcardRecord({ question: a, answer: "answer", domainId: "cloud-technology" });`, question);
const cloudCards = (page) =>
  fb(page, `const token = await m.auth.currentUser.getIdToken(); const r = await fetch("/api/progress", { headers: { Authorization: "Bearer " + token } }); const j = await r.json(); return JSON.stringify(j?.customFlashcards || []);`);
const account = (n) => ({ email: `signout-test-${n}-${Date.now()}@example.test`, password: "test-password-123" });
const register = async (page, acc) => {
  await fb(page, `await m.registerWithEmail(a.email, a.password, "Test " + a.email.slice(0, 14));`, acc);
  await signedIn(page);
  await page.waitForTimeout(3000);
};
const login = async (page, acc) => {
  await fb(page, `await m.loginWithEmail(a.email, a.password);`, acc);
  await signedIn(page);
  await page.waitForTimeout(3500);
};
// Sign out through the app's own helper; the page reloads when it succeeds.
const signOutAndReload = async (page) => {
  await Promise.all([
    page.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 40000 }),
    page.evaluate(() => void import("/src/lib/firebase.ts").then((m) => m.logoutUser())),
  ]);
  await page.getByRole("button", { name: /Start Daily Run|Run again/ }).first().waitFor({ timeout: 60000 });
};

// ---------------------------------------------------------------- desktop: card ownership across two accounts
const alice = account("alice");
const bob = account("bob");
{
  const { ctx, page, errors } = await open({ viewport: { width: 1440, height: 900 } });
  await makeCard(page, "GUEST card about regions");
  await register(page, alice);
  await makeCard(page, "ALICE card about IAM");
  await page.waitForTimeout(3000);
  const cloudA = await cloudCards(page);
  t("signed-in card reaches the account", cloudA.includes("ALICE card"), cloudA);
  t("guest card is not silently uploaded to the account", !cloudA.includes("GUEST card"), cloudA);

  await signOutAndReload(page);
  let local = await storedCards(page);
  t("sign-out wipes the account's card from this browser", !local.includes("ALICE card"), local);
  t("sign-out keeps the guest card", local.includes("GUEST card"), local);

  await register(page, bob);
  local = await storedCards(page);
  const cloudB = await cloudCards(page);
  t("a second account on the same device never sees the first account's card", !local.includes("ALICE card") && !cloudB.includes("ALICE card"), local + cloudB);
  await makeCard(page, "BOB card about VPC");
  await page.waitForTimeout(3000);
  await signOutAndReload(page);

  await login(page, alice);
  local = await storedCards(page);
  t("signing back in restores the account's card", local.includes("ALICE card"), local);
  t("and never shows the other account's card", !local.includes("BOB card"), local);

  // ---- unsynced changes: the save fails
  await page.route("**/api/progress", (route) => (route.request().method() === "POST" ? route.abort() : route.continue()));
  await makeCard(page, "UNSYNCED card");
  await page.waitForTimeout(1800);
  let dialogText = "";
  page.once("dialog", async (d) => {
    dialogText = d.message();
    await d.dismiss();
  });
  const result = await fb(page, `return await m.logoutUser();`);
  t("unsynced changes trigger the warning", /haven't synced/.test(dialogText), JSON.stringify(dialogText));
  const stillIn = await fb(page, `return !!m.auth.currentUser;`);
  t("cancelling the warning keeps the learner signed in", result === false && stillIn === true, `${result} ${stillIn}`);
  t("and keeps the unsynced card", (await storedCards(page)).includes("UNSYNCED card"));

  // ---- offline with something waiting
  await ctx.setOffline(true);
  await makeCard(page, "OFFLINE card");
  await page.waitForTimeout(1800);
  let offlineDialog = "";
  page.once("dialog", async (d) => {
    offlineDialog = d.message();
    await d.dismiss();
  });
  const offlineResult = await fb(page, `return await m.logoutUser();`);
  t("offline sign-out with unsynced changes warns", /haven't synced/.test(offlineDialog) && offlineResult === false, JSON.stringify(offlineDialog));
  await ctx.setOffline(false);
  await page.unroute("**/api/progress");

  // ---- once synced, sign-out is quiet
  await makeCard(page, "SYNCED card");
  await page.waitForTimeout(3000);
  let unexpected = "";
  const onDialog = async (d) => {
    unexpected = d.message();
    await d.accept();
  };
  page.on("dialog", onDialog);
  await signOutAndReload(page);
  page.off("dialog", onDialog);
  t("no warning when everything is synced", unexpected === "", unexpected);
  t("no console errors (desktop)", errors.length === 0, errors.join(" | ").slice(0, 400));
  await ctx.close();
}

// ---------------------------------------------------------------- phone: Progress > Sign Out
for (const [label, options] of [
  ["390x844", { ...devices["iPhone 13"], viewport: { width: 390, height: 844 } }],
  ["360x780", { ...devices["Pixel 5"], viewport: { width: 360, height: 780 } }],
]) {
  const { ctx, page, errors } = await open(options);
  const acc = account(label);
  await register(page, acc);
  await page.getByRole("button", { name: /^Progress$/ }).last().click();
  // Progress opens on the Confidence Hub; the account controls are on the Readiness & Analytics tab.
  await page.getByRole("button", { name: /Readiness & Analytics/ }).first().click();
  const button = page.getByRole("button", { name: /^Sign Out$/ }).first();
  await button.waitFor({ timeout: 30000 });
  await button.scrollIntoViewIfNeeded();
  const box = await button.boundingBox();
  t(`${label}: Progress shows a reachable Sign Out button`, !!box && box.x >= 0 && box.x + box.width <= options.viewport.width + 1, JSON.stringify(box));
  await page.screenshot({ path: `${SHOTS}/signout-${label}-before.png` });
  await Promise.all([page.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 40000 }), button.click()]);
  await page.getByRole("button", { name: /Start Daily Run|Run again/ }).first().waitFor({ timeout: 60000 });
  const user = await fb(page, `await new Promise((r) => setTimeout(r, 1500)); return !!m.auth.currentUser;`);
  const body = await page.locator("body").innerText();
  t(`${label}: tapping it signs out and returns to onboarding`, user === false && /0\/15|to unlock|of 15 answers/.test(body), String(user));
  await page.screenshot({ path: `${SHOTS}/signout-${label}-after.png` });
  t(`${label}: no console errors`, errors.length === 0, errors.join(" | ").slice(0, 400));
  await ctx.close();
}

await browser.close();
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
