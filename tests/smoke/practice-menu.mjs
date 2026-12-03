/**
 * The Practice menu on a desktop, a tablet and two phones: every section is on screen and opens, and so are the
 * Speed Arcade modes. Free: no AI, no sandbox. Usage: BASE_URL=http://localhost:3000 node tests/smoke/practice-menu.mjs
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

const SECTIONS = [/^Smart Review/, /^Exam Simulator$/, /^AI Question Bank$/, /^Speed Arcade$/, /^HONE Interview$/];

const browser = await chromium.launch();
for (const [label, options, navLabel] of [
  ["desktop", { viewport: { width: 1440, height: 900 } }, "Primary desktop navigation"],
  ["tablet", { viewport: { width: 768, height: 1024 } }, ""],
  ["phone-dark", { ...devices["iPhone 15"], defaultBrowserType: undefined, colorScheme: "dark" }, "Primary mobile navigation"],
  ["small-phone", { viewport: { width: 320, height: 640 }, isMobile: true, hasTouch: true }, "Primary mobile navigation"],
]) {
  const ctx = await browser.newContext(options);
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  await page.addInitScript((dark) => {
    localStorage.setItem("cm_first_win_v1", "1");
    localStorage.setItem("cm_sfx_v1", JSON.stringify({ muted: true, volume: 0 }));
    if (dark) localStorage.setItem("aws_theme_dark_v1", "true");
  }, label.includes("dark"));
  await page.goto(BASE, { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: /Start Daily Run|Run again/ }).first().waitFor({ timeout: 90000 });
  const nav = navLabel ? page.locator(`nav[aria-label="${navLabel}"] button`) : page.locator("nav button:visible");
  await nav.filter({ hasText: "Practice" }).first().click();


  const menu = page.getByRole("navigation", { name: "Practice sections" });
  await menu.waitFor({ timeout: 60000 });
  await page.waitForTimeout(800);
  const width = page.viewportSize().width;
  const onScreen = (box) => box.evaluate((el, w) => [...el.querySelectorAll("button")].map((e) => {
    const r = e.getBoundingClientRect();
    return { name: e.innerText, ok: r.left >= 0 && r.right <= w + 1 && r.height >= 40 && e.scrollWidth <= e.clientWidth + 1 };
  }), width);
  const boxes = await onScreen(menu);
  t(`${label}: all five sections are on screen`, boxes.length === 5 && boxes.every((b) => b.ok), JSON.stringify(boxes.filter((b) => !b.ok).map((b) => b.name)));
  t(`${label}: no sideways scroll`, await page.evaluate(() => { const m = document.querySelector("main") || document.documentElement; return m.scrollWidth <= m.clientWidth + 1; }));
  await page.screenshot({ path: `${SHOTS}/practice-menu-${label}.png` });

  for (const name of SECTIONS) {
    const button = menu.getByRole("button", { name });
    await button.click();
    await page.waitForTimeout(400);
    t(`${label}: ${name.source} opens`, (await button.getAttribute("aria-current")) === "page");
  }

  await menu.getByRole("button", { name: /^Speed Arcade$/ }).click();
  const modes = page.getByRole("button", { name: "Scenario Matcher", exact: true }).first().locator("xpath=..");
  await modes.waitFor({ timeout: 30000 });
  const arcade = await onScreen(modes);
  t(`${label}: every arcade mode is on screen`, arcade.length >= 2 && arcade.every((b) => b.ok), JSON.stringify(arcade.filter((b) => !b.ok).map((b) => b.name)));
  await page.screenshot({ path: `${SHOTS}/practice-arcade-${label}.png` });
  t(`${label}: no page errors`, errors.length === 0, errors.slice(0, 3).join(" | "));
  await ctx.close();
}
await browser.close();
console.log(`\n${passed} passed, ${failed} failed`);
process.exitCode = failed ? 1 : 0;
