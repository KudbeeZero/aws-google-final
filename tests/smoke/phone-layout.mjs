/**
 * Every screen at two phone widths: the page never scrolls sideways, no button or heading is off screen, and no menu
 * hides choices behind a sideways scroll. Code boxes, editors and the activity calendar may scroll: they are data.
 * Free: no AI, no sandbox. Usage: BASE_URL=http://localhost:3000 node tests/smoke/phone-layout.mjs
 */
import { chromium, devices } from "playwright";
import fs from "node:fs";

const BASE = process.env.BASE_URL || "http://localhost:3000";
const SHOTS = "tests/smoke/screenshots/phone";
fs.mkdirSync(SHOTS, { recursive: true });
let failed = 0;
let passed = 0;

const SCREENS = [
  ["Today"],
  ["Learn", "Blueprint Masterclass", "Visual Architecture", "Distractor Vault", "Service Glossary"],
  ["Labs", "Incidents", "Missions", "S3 Lab", "IAM Linter", "Template Doctor"],
  ["Practice", "Smart Review", "Exam Simulator", "AI Question Bank", "Speed Arcade", "HONE Interview"],
  ["Tutor", "Professor Cloud AI", "War Room"],
  ["Progress", "Confidence Hub", "Readiness & Analytics", "Cloud Sync & Backups", "Web3 Credentials", "Goals & Studio Settings"],
];
const only = process.env.ONLY;

const browser = await chromium.launch();
for (const [label, options] of [
  ["iphone", { ...devices["iPhone 15"], defaultBrowserType: undefined, colorScheme: "dark" }],
  ["small", { viewport: { width: 320, height: 640 }, isMobile: true, hasTouch: true }],
]) {
  const ctx = await browser.newContext(options);
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  await page.addInitScript((dark) => {
    localStorage.setItem("cm_first_win_v1", "1");
    localStorage.setItem("cm_sfx_v1", JSON.stringify({ muted: true, volume: 0 }));
    if (dark) localStorage.setItem("aws_theme_dark_v1", "true");
  }, label === "iphone");

  for (const [tab, ...sections] of SCREENS) {
    if (only && tab !== only) continue;
    for (const section of sections.length ? sections : [""]) {
      const name = `${label}: ${tab}${section ? ` > ${section}` : ""}`;
      await page.goto(BASE, { waitUntil: "domcontentloaded" });
      await page.getByRole("button", { name: /Start Daily Run|Run again/ }).first().waitFor({ timeout: 90000 });
      await page.locator('nav[aria-label="Primary mobile navigation"] button').filter({ hasText: tab }).first().click();
      await page.waitForTimeout(900);
      if (section) {
        const opened = await page.locator("main button, main [role=tab]").filter({ hasText: section }).first().click({ timeout: 20000 }).then(() => true, () => false);
        if (!opened) {
          console.log(`FAIL  ${name}: could not open`);
          failed++;
          continue;
        }
      }
      await page.waitForTimeout(1800);
      const found = await page.evaluate(() => {
        const width = window.innerWidth;
        const main = document.querySelector("main");
        const text = (el) => (el.getAttribute("aria-label") || el.innerText || el.tagName).replace(/\s+/g, " ").trim().slice(0, 40);
        const shown = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== "hidden"; };
        const data = (el) => el.closest("pre, textarea, table, [data-scrolls]");
        const menus = [...main.querySelectorAll("*")].filter((el) => shown(el) && !data(el) && el.querySelector("button") && el.scrollWidth > el.clientWidth + 4 && /(auto|scroll)/.test(getComputedStyle(el).overflowX)).map((el) => `scrolls: ${text(el)}`);
        const cut = [...main.querySelectorAll("button, a, input, select, h1, h2, h3")].filter((el) => shown(el) && !data(el) && (el.getBoundingClientRect().right > width + 2 || el.getBoundingClientRect().left < -2)).map((el) => `off screen: ${text(el)}`);
        return [...(main.scrollWidth > main.clientWidth + 1 ? ["the page scrolls sideways"] : []), ...menus, ...new Set(cut)].slice(0, 6);
      });
      await page.screenshot({ path: `${SHOTS}/${name.replace(/[^a-z0-9]+/gi, "-")}.png` });
      console.log(`${found.length ? "FAIL" : "PASS"}  ${name} ${found.join(" | ")}`);
      found.length ? failed++ : passed++;
    }
  }
  console.log(`${errors.length ? "FAIL" : "PASS"}  ${label}: no page errors ${errors.slice(0, 3).join(" | ")}`);
  errors.length ? failed++ : passed++;
  await ctx.close();
}
await browser.close();
console.log(`\n${passed} passed, ${failed} failed`);
process.exitCode = failed ? 1 : 0;
