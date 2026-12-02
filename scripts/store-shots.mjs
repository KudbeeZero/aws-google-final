// App Store screenshots (P8). Usage:
//   npm run dev                          (in another terminal, any free port)
//   npx playwright install chromium      (once per machine)
//   BASE_URL=http://localhost:3000 npm run store:shots [-- --only light|dark]
//
// Produces 6.7-inch iPhone screenshots (1290 x 2796, what App Store Connect requires for the 6.7" slot) of the
// real app, in light and dark, into store-assets/screenshots/<scheme>/NN-name.png (git-ignored: regenerate any
// time). The learner state is seeded so the forecast and charts have something to show; screens are otherwise
// untouched. Apple rejects screenshots that do not show the real app, so do not retouch these.
import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";

const BASE_URL = (process.env.BASE_URL || "http://localhost:3000").replace(/\/$/, "");
const OUT = path.resolve("store-assets", "screenshots");
const only = process.argv.includes("--only") ? process.argv[process.argv.indexOf("--only") + 1] : null;
const WIDTH = 430, HEIGHT = 932, SCALE = 3; // 430 x 932 css px at 3x = 1290 x 2796 px

const SEED = () => {
  const today = new Date().toISOString().slice(0, 10);
  const known = Object.fromEntries(Array.from({ length: 46 }, (_, i) => [`fc-${i + 1}`, i % 9 === 8 ? "review" : "known"]));
  const quiz = Object.fromEntries(Array.from({ length: 40 }, (_, i) => [`q-${i + 1}`, i % 6 !== 5]));
  localStorage.setItem("cm_first_win_v1", "1");
  localStorage.setItem("aws_guest_prompt_dismissed_v1", "1");
  localStorage.setItem("aws_guest_studyHistory_v1", JSON.stringify(known));
  localStorage.setItem("aws_guest_quizHistory_v1", JSON.stringify(quiz));
  localStorage.setItem("aws_guest_totalStudyMinutes_v1", "420");
  localStorage.setItem("aws_learning_path_profile_v1", JSON.stringify({
    placementCompleted: true, dismissedOnboarding: true, certTrack: "CLF-C02", dailyGoalMinutes: 30,
    placementScore: 3, dailyPathDate: today, completedDailyStepIds: [], updatedAt: new Date().toISOString(),
  }));
};

// Ephemeral agent pop-ups would cover the content; they are timing-dependent toasts, not part of the screen.
const HIDE_TOASTS = "[role=status].fixed{display:none !important}";

async function pngSize(file) {
  const b = fs.readFileSync(file);
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
}

async function shoot(scheme) {
  const dir = path.join(OUT, scheme);
  fs.mkdirSync(dir, { recursive: true });
  const browser = await chromium.launch();
  const ctx = await browser.newContext({
    viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: SCALE, isMobile: true, hasTouch: true,
    colorScheme: scheme, locale: "en-US",
  });
  await ctx.addInitScript(SEED);
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message.slice(0, 120)));
  const snap = async (name) => {
    await page.addStyleTag({ content: HIDE_TOASTS }).catch(() => {});
    await page.waitForTimeout(700);
    const file = path.join(dir, `${name}.png`);
    await page.screenshot({ path: file });
    const { w, h } = await pngSize(file);
    console.log(`${scheme}/${name}.png  ${w}x${h}${w === 1290 && h === 2796 ? "" : "  <-- WRONG SIZE"}`);
  };
  const tab = (name) => page.locator("nav[aria-label='Primary mobile navigation']").getByText(new RegExp(`^${name}`)).first();

  await page.goto(BASE_URL + "/", { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: /Start Daily Run|Run again/ }).waitFor({ timeout: 30000 });
  await page.waitForTimeout(1500);
  await snap("01-today");

  // Daily Run: a question, the feedback, and the finish screen (real answers; the result is whatever it is).
  await page.getByRole("button", { name: /Start Daily Run|Run again/ }).click();
  await page.getByRole("button", { name: /Start run/ }).click();
  await page.getByText(/· 1\/10/).first().waitFor({ timeout: 10000 });
  await snap("02-daily-run-question");
  for (let i = 0; i < 10; i++) {
    await page.getByText(new RegExp(`· ${i + 1}/10`)).first().waitFor({ timeout: 8000 });
    await page.waitForTimeout(350);
    if (await page.getByText(/Trap question/).count()) await page.keyboard.press("B");
    else { await page.keyboard.press("Space"); await page.waitForTimeout(200); await page.keyboard.press("2"); }
    await page.waitForTimeout(400);
    if (i === 1) await snap("03-daily-run-feedback");
    await page.keyboard.press("Space");
    await page.waitForTimeout(200);
  }
  await page.waitForTimeout(1200);
  await snap("04-daily-run-finish");
  await page.getByRole("button", { name: /Back to Today/ }).click();

  // Exam Confidence Hub (header pill opens it)
  await page.waitForTimeout(500);
  await page.getByTitle(/Exam Passing Confidence Report/).first().click({ force: true });
  await page.waitForTimeout(2500);
  await snap("05-confidence-hub");
  await page.keyboard.press("Escape");
  await page.waitForTimeout(600);

  // Sandbox Labs
  await tab("Learn").click({ force: true });
  await page.waitForTimeout(1200);
  await page.getByText(/Sandbox Labs/).locator("visible=true").first().click({ force: true });
  await page.waitForTimeout(1800);
  await snap("06-sandbox-labs");

  // AI tutor
  await tab("Tutor").click({ force: true });
  await page.waitForTimeout(2200);
  await snap("07-tutor");

  if (errors.length) console.log(`${scheme}: page errors:`, errors);
  await browser.close();
}

for (const scheme of ["light", "dark"]) if (!only || only === scheme) await shoot(scheme);
console.log(`\nDone. Files are in ${OUT}`);
