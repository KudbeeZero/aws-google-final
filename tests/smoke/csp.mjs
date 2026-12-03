/**
 * Browser test of the enforced Content Security Policy on the production build: every primary screen, a second
 * visit with the service worker in control (it re-fetches the fonts), and the Google sign-in pop-up as far as the
 * account chooser. No account is signed in. Needs `npm run build` and the server with enforcement on. Usage:
 *   BASE_URL=http://localhost:3021 node tests/smoke/csp.mjs
 */
import { chromium, devices } from "playwright";
import fs from "node:fs";

const BASE = process.env.BASE_URL || "http://localhost:3021";
const SHOTS = "tests/smoke/screenshots";
fs.mkdirSync(SHOTS, { recursive: true });

let failed = 0;
let passed = 0;
const t = (name, ok, extra = "") => {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name} ${ok ? "" : extra}`);
  ok ? passed++ : failed++;
};

const head = await fetch(BASE);
t("the server enforces the policy", !!head.headers.get("content-security-policy") && !head.headers.get("content-security-policy-report-only"));

const browser = await chromium.launch();

async function walk(label, options, navLabel) {
  const ctx = await browser.newContext(options);
  const violations = [];
  const errors = [];
  const fontFailures = [];
  await ctx.exposeBinding("__cspViolation", (_src, v) => violations.push(v));
  await ctx.addInitScript(() => {
    document.addEventListener("securitypolicyviolation", (e) => window.__cspViolation(`${e.effectiveDirective} ${e.blockedURI}`.slice(0, 160)));
    try {
      localStorage.setItem("cm_sfx_v1", JSON.stringify({ muted: true, volume: 0 }));
      localStorage.setItem("cm_first_win_v1", "1");
    } catch {}
  });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  page.on("console", (m) => /Content Security Policy/i.test(m.text()) && violations.push(m.text().slice(0, 200)));
  page.on("requestfailed", (r) => /fonts\.(gstatic|googleapis)\.com/.test(r.url()) && fontFailures.push(new URL(r.url()).host));
  const ready = () => page.getByRole("button", { name: /Start Daily Run|Run again/ }).first().waitFor({ timeout: 60000 });

  await page.goto(BASE, { waitUntil: "load" });
  await ready();
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload({ waitUntil: "load" });
  await ready();
  t(`${label}: the service worker controls the second visit`, await page.evaluate(() => !!navigator.serviceWorker.controller));
  await page.waitForTimeout(2500);
  const fonts = await page.evaluate(async () => {
    await document.fonts.ready;
    const all = [...document.fonts];
    return { loaded: all.filter((f) => f.status === "loaded").length, errored: all.filter((f) => f.status === "error").length };
  });
  t(`${label}: web fonts load on the second visit`, fonts.loaded > 0 && fonts.errored === 0 && fontFailures.length === 0, JSON.stringify({ fonts, fontFailures: fontFailures.length }));

  const nav = page.locator(`nav[aria-label="${navLabel}"] button`);
  const count = await nav.count();
  for (let i = 0; i < count; i++) {
    await nav.nth(i).click({ timeout: 5000 }).catch(() => {});
    await page.waitForTimeout(900);
    await page.keyboard.press("Escape").catch(() => {});
  }
  t(`${label}: visited the primary navigation (${count} buttons)`, count > 0);
  await page.screenshot({ path: `${SHOTS}/csp-${label}.png` });
  return { ctx, page, violations, errors };
}

for (const [label, options, navLabel] of [
  ["desktop", { viewport: { width: 1440, height: 900 } }, "Primary desktop navigation"],
  ["phone", { ...devices["iPhone 15"], defaultBrowserType: undefined }, "Primary mobile navigation"],
]) {
  const { ctx, page, violations, errors } = await walk(label, options, navLabel);
  if (label === "desktop") {
    await page.goto(BASE, { waitUntil: "load" });
    const signIn = page.locator('button[title^="Sign in with Google"]').first();
    await signIn.waitFor({ timeout: 30000 });
    const popupPromise = ctx.waitForEvent("page", { timeout: 30000 }).catch(() => null);
    await signIn.click();
    const popup = await popupPromise;
    const reached = popup ? await popup.waitForURL(/accounts\.google\.com/, { timeout: 30000 }).then(() => true).catch(() => false) : false;
    t("desktop: the Google pop-up reaches the account chooser", reached, popup ? new URL(popup.url()).host : "no pop-up");
    await page.waitForTimeout(2000);
    await popup?.close().catch(() => {});
    await page.waitForTimeout(1500);
  }
  t(`${label}: no policy violations`, violations.length === 0, [...new Set(violations)].slice(0, 8).join(" | "));
  t(`${label}: no page errors`, errors.length === 0, errors.slice(0, 4).join(" | "));
  await ctx.close();
}

await browser.close();
console.log(`\n${passed} passed, ${failed} failed`);
process.exitCode = failed ? 1 : 0;
