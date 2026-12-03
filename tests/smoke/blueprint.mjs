/**
 * The Blueprint page on a phone and a desktop: the section menu, the header and the chapter menu. Free: no AI, no
 * sandbox. Usage: BASE_URL=http://localhost:3000 node tests/smoke/blueprint.mjs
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
for (const [label, options, navLabel] of [
  ["desktop", { viewport: { width: 1440, height: 900 } }, "Primary desktop navigation"],
  ["phone-dark", { ...devices["iPhone 15"], defaultBrowserType: undefined, colorScheme: "dark" }, "Primary mobile navigation"],
  ["small-phone", { viewport: { width: 320, height: 640 }, isMobile: true, hasTouch: true }, "Primary mobile navigation"],
]) {
  const page = await (await browser.newContext(options)).newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  await page.addInitScript((dark) => {
    localStorage.setItem("cm_first_win_v1", "1");
    localStorage.setItem("cm_sfx_v1", JSON.stringify({ muted: true, volume: 0 }));
    if (dark) localStorage.setItem("aws_theme_dark_v1", "true");
  }, label.includes("dark"));
  await page.goto(BASE, { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: /Start Daily Run|Run again/ }).first().waitFor({ timeout: 90000 });
  await page.locator(`nav[aria-label="${navLabel}"] button`).filter({ hasText: "Learn" }).click();
  const menu = page.getByRole("navigation", { name: "Learn sections" });
  await menu.getByRole("button", { name: "Blueprint Masterclass" }).click();
  await page.getByRole("heading", { name: /The Digital Skyscraper/ }).waitFor({ timeout: 60000 });
  await page.waitForTimeout(800);
  const width = page.viewportSize().width;
  const boxes = await menu.getByRole("button").evaluateAll((els) => els.map((e) => ({ ...e.getBoundingClientRect().toJSON(), spills: e.scrollWidth > e.clientWidth + 1 })));
  t(`${label}: all four sections are on screen`, boxes.length === 4 && boxes.every((b) => b.left >= 0 && b.right <= width + 1 && b.height >= 44 && !b.spills), JSON.stringify(boxes.map((b) => [Math.round(b.left), Math.round(b.right), b.spills])));
  t(`${label}: no sideways scroll`, await page.evaluate(() => { const m = document.querySelector("main") || document.documentElement; return m.scrollWidth <= m.clientWidth + 1; }));
  const bar = await page.locator("header").first().getByRole("button").evaluateAll((els) => els.filter((e) => e.offsetParent).map((e) => e.getBoundingClientRect().right));
  t(`${label}: every top bar button is on screen`, bar.length > 2 && bar.every((r) => r <= width + 1), JSON.stringify(bar));
  const chapters = page.getByRole("navigation", { name: "Blueprint chapters" });
  const top = (await chapters.boundingBox()).y;
  await page.screenshot({ path: `${SHOTS}/blueprint-${label}.png` });
  const playlist = page.getByRole("button", { name: "Play Gap-Fix Playlist" });
  if (label === "desktop") {
    t("desktop: playlist and quests stay open, no fold button", (await playlist.isVisible()) && !(await page.getByRole("button", { name: /Playlist and quests/ }).isVisible()));
  } else {
    t(`${label}: the chapter menu starts within the first screen`, top < page.viewportSize().height, `top ${Math.round(top)}`);
    t(`${label}: playlist and quests start folded`, !(await playlist.isVisible()));
    const fold = page.getByRole("button", { name: /Playlist and quests/ });
    await fold.click();
    t(`${label}: they open on tap`, (await playlist.isVisible()) && (await page.getByRole("button", { name: "View Quests" }).isVisible()));
    await fold.click();
    await chapters.scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${SHOTS}/blueprint-chapters-${label}.png` });
  }
  for (const name of ["Visual Architecture", "Distractor Vault", "Service Glossary", "Blueprint Masterclass"]) {
    await menu.getByRole("button", { name }).click();
    await page.waitForTimeout(300);
    t(`${label}: ${name} opens`, (await menu.getByRole("button", { name }).getAttribute("aria-current")) === "page");
  }
  t(`${label}: no page errors`, errors.length === 0, errors.slice(0, 3).join(" | "));
}
await browser.close();
console.log(`\n${passed} passed, ${failed} failed`);
process.exitCode = failed ? 1 : 0;
