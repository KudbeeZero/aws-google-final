/**
 * The Service Glossary on Learn: search, categories, comparisons, lab links and the self test, in light and dark on
 * desktop and phones. Free: no AI, no sandbox. Usage: BASE_URL=http://localhost:3000 npx tsx tests/smoke/glossary.mjs
 */
import { chromium, devices } from "playwright";
import fs from "node:fs";
import { GLOSSARY } from "../../src/data/glossary";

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
for (const [label, options, dark] of [
  ["desktop-light", { viewport: { width: 1440, height: 900 } }, false],
  ["phone-dark", { ...devices["iPhone 15"], defaultBrowserType: undefined, colorScheme: "dark" }, true],
  ["small-light", { viewport: { width: 320, height: 640 }, isMobile: true, hasTouch: true }, false],
]) {
  const phone = !label.startsWith("desktop");
  const ctx = await browser.newContext(options);
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  await page.addInitScript((d) => {
    localStorage.setItem("cm_first_win_v1", "1");
    localStorage.setItem("cm_sfx_v1", JSON.stringify({ muted: true, volume: 0 }));
    localStorage.setItem("aws_theme_dark_v1", d ? "true" : "false");
  }, dark);
  const nav = (tab) => page.locator(phone ? 'nav[aria-label="Primary mobile navigation"] button' : "header button").filter({ hasText: tab }).first();
  await page.goto(BASE, { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: /Start Daily Run|Run again/ }).first().waitFor({ timeout: 90000 });
  await nav("Learn").click();
  await page.waitForTimeout(600);
  await page.locator("main button").filter({ hasText: "Service Glossary" }).first().click();
  const cards = page.locator('article[id^="glossary-"]');
  await cards.first().waitFor({ timeout: 30000 });

  const onScreen = (locator) =>
    locator.evaluateAll((els) => els.filter((el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.left >= -1 && r.right <= window.innerWidth + 1; }).length);
  const sideways = () => page.evaluate(() => { const m = document.querySelector("main"); return m.scrollWidth > m.clientWidth + 1; });
  const search = page.getByRole("searchbox", { name: "Search services" });
  const top = await search.evaluate((el) => el.getBoundingClientRect().top / window.innerHeight);
  t(`${label}: the glossary leads the page`, top < 0.8, String(top));
  t(`${label}: every service is listed`, (await cards.count()) === GLOSSARY.length);
  const categories = page.getByRole("group", { name: "Service categories" }).getByRole("button");
  t(`${label}: all nine category choices are on screen`, (await onScreen(categories)) === 9);
  t(`${label}: nothing scrolls sideways`, !(await sideways()));
  await page.screenshot({ path: `${SHOTS}/glossary-list-${label}.png` });

  await search.fill("s3");
  t(`${label}: search puts S3 first`, (await cards.first().getAttribute("id")) === "glossary-s3");
  await cards.first().getByRole("button").first().click();
  t(`${label}: the card opens with its trap and a lab`, (await cards.first().getByText("Exam trap").isVisible()) && (await page.getByRole("button", { name: "Practise in the S3 Lab" }).isVisible()));
  await cards.first().scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${SHOTS}/glossary-card-${label}.png` });
  await cards.first().getByRole("button", { name: "EBS", exact: true }).click();
  await page.waitForTimeout(500);
  const ebs = page.locator("#glossary-ebs");
  const shownAt = await ebs.evaluate((el) => el.getBoundingClientRect().top / window.innerHeight);
  t(`${label}: a comparison jumps to the other card`, (await ebs.getByRole("button").first().getAttribute("aria-expanded")) === "true" && shownAt >= 0 && shownAt < 0.5, String(shownAt));
  t(`${label}: the top bar stays on screen`, (await page.evaluate(() => window.scrollY)) < 2);

  await categories.filter({ hasText: "Billing" }).click();
  t(`${label}: a category narrows the list`, (await cards.count()) === GLOSSARY.filter((g) => g.category === "Billing").length);
  await search.fill("zzzz");
  t(`${label}: an empty search says so`, await page.getByText(/No service matches/).isVisible());

  await page.getByRole("button", { name: "Test me" }).click();
  const quiz = page.getByRole("region", { name: "Test me" });
  const question = (await quiz.locator("p").nth(1).innerText()).trim();
  const answer = GLOSSARY.find((g) => g.what === question);
  t(`${label}: the question comes from the chosen category`, answer?.category === "Billing", question);
  t(`${label}: four choices on screen`, (await onScreen(quiz.locator("[data-choice]"))) === 4);
  await quiz.locator(`[data-choice="${answer?.id}"]`).click();
  t(`${label}: the right choice is graded and explained`, (await quiz.getByRole("status").innerText()) === "Correct." && (await quiz.getByText("Exam trap").isVisible()));
  await page.screenshot({ path: `${SHOTS}/glossary-test-${label}.png` });
  await quiz.getByRole("button", { name: "Next service" }).click();
  t(`${label}: the next question keeps the score`, /1 of 1 right/.test(await quiz.innerText()) && (await quiz.getByRole("status").count()) === 0);

  await page.getByRole("button", { name: "Look up" }).click();
  await categories.filter({ hasText: "All" }).click();
  await search.fill("cloudformation");
  await cards.first().getByRole("button").first().click();
  await page.getByRole("button", { name: "Fix a template in Template Doctor" }).click();
  const doctor = page.locator("main [aria-selected=true], main [aria-current=page], main [aria-pressed=true]").filter({ hasText: "Template Doctor" });
  await doctor.first().waitFor({ timeout: 30000 }).catch(() => {});
  t(`${label}: the lab link opens that lab`, (await doctor.count()) > 0);
  t(`${label}: no page errors`, errors.length === 0, errors.slice(0, 3).join(" | "));
  await ctx.close();
}
await browser.close();
console.log(`\n${passed} passed, ${failed} failed`);
process.exitCode = failed ? 1 : 0;
