/**
 * The exam simulator's analysis panel follows the theme, locked and unlocked, and its text stays readable.
 * Free: no AI. Usage: BASE_URL=http://localhost:3000 node tests/smoke/vault-theme.mjs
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

/** Brightness of the panel, of the page behind it, and the weakest text contrast inside the panel. */
const measure = (heading) =>
  heading.evaluate((el) => {
    const canvas = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
    const rgba = (c) => { canvas.clearRect(0, 0, 1, 1); canvas.fillStyle = c; canvas.fillRect(0, 0, 1, 1); return [...canvas.getImageData(0, 0, 1, 1).data]; };
    const lum = ([r, g, b]) => [r, g, b].map((v) => v / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
    const behind = (node) => { const layers = []; for (let n = node; n; n = n.parentElement) { const c = rgba(getComputedStyle(n).backgroundColor); if (c[3]) layers.push(c); if (c[3] === 255) break; } return layers.reverse().reduce((base, c) => base.map((v, i) => v + (c[i] - v) * (c[3] / 255)), [255, 255, 255]); };
    const panel = el.closest("[data-analysis]");
    let worst = { ratio: 99, text: "" };
    for (const n of panel.querySelectorAll("*")) {
      const own = [...n.childNodes].filter((c) => c.nodeType === 3).map((c) => c.textContent.trim()).join(" ").trim();
      if (!own || !n.getBoundingClientRect().width) continue;
      const [a, b] = [lum(rgba(getComputedStyle(n).color)), lum(behind(n))].sort((x, y) => y - x);
      const ratio = (a + 0.05) / (b + 0.05);
      if (ratio < worst.ratio) worst = { ratio: Math.round(ratio * 10) / 10, text: own.slice(0, 40) };
    }
    return { panel: lum(behind(panel)), page: lum(behind(panel.parentElement)), worst };
  });

const browser = await chromium.launch();
for (const phone of [true, false]) {
  for (const dark of [false, true]) {
    const label = `${phone ? "phone" : "desktop"}-${dark ? "dark" : "light"}`;
    const ctx = await browser.newContext(phone ? { ...devices["iPhone 15"], defaultBrowserType: undefined, colorScheme: dark ? "dark" : "light" } : { viewport: { width: 1440, height: 900 }, colorScheme: dark ? "dark" : "light" });
    const page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
    await page.addInitScript((d) => {
      localStorage.setItem("cm_first_win_v1", "1");
      localStorage.setItem("cm_sfx_v1", JSON.stringify({ muted: true, volume: 0 }));
      localStorage.setItem("aws_theme_dark_v1", d ? "true" : "false");
    }, dark);
    await page.goto(BASE, { waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: /Start Daily Run|Run again/ }).first().waitFor({ timeout: 90000 });
    await page.locator(phone ? 'nav[aria-label="Primary mobile navigation"] button' : "header button").filter({ hasText: "Practice" }).first().click();
    await page.waitForTimeout(600);
    await page.locator("main button").filter({ hasText: "Exam Simulator" }).first().click();
    const locked = page.getByText("Deep Analysis Vault Locked");
    await locked.waitFor({ timeout: 30000 });
    for (const state of ["locked", "unlocked"]) {
      let heading = locked;
      if (state === "unlocked") {
        await page.locator("main span").filter({ hasText: /^A$/ }).first().click();
        await page.getByRole("button", { name: "Submit & Expose Trap" }).click();
        heading = page.getByText("THE EXAM TRAP:");
        await heading.waitFor({ timeout: 10000 });
      }
      await heading.scrollIntoViewIfNeeded();
      await page.waitForTimeout(state === "unlocked" ? 2500 : 700);
      if (state === "unlocked") t(`${label}: no pop-up covers the analysis`, !(await page.getByRole("button", { name: "Dismiss coaching bubble" }).isVisible()));
      const m = await measure(heading);
      t(`${label} ${state}: the panel follows the theme`, dark ? m.panel < 0.1 && m.panel > m.page : m.panel > 0.8, JSON.stringify(m));
      t(`${label} ${state}: its text is readable`, m.worst.ratio >= 4.5, JSON.stringify(m.worst));
      await page.screenshot({ path: `${SHOTS}/vault-${label}-${state}.png` });
    }
    t(`${label}: no page errors`, errors.length === 0, errors.slice(0, 3).join(" | "));
    await ctx.close();
  }
}
await browser.close();
console.log(`\n${passed} passed, ${failed} failed`);
process.exitCode = failed ? 1 : 0;
