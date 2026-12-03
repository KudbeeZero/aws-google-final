/**
 * Live test of Professor Cloud's sandbox: a signed-in learner asks for a lab in the tutor, the server plans it with
 * Gemini, runs it in the long-lived agent box (AGENT_BOX_ID) and explains the result. Uses real Gemini calls and
 * the real Upstash Box, so it is not part of test:browser. Needs `npm run dev:emulator`. Usage:
 *   BASE_URL=http://localhost:3000 node tests/smoke/professorLab.mjs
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
  const ctx = await browser.newContext(options);
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.addInitScript(() => {
    localStorage.setItem("cm_sfx_v1", JSON.stringify({ muted: true, volume: 0 }));
    localStorage.setItem("cm_first_win_v1", "1");
  });
  await page.goto(BASE, { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: /Start Daily Run|Run again/ }).first().waitFor({ timeout: 60000 });

  const acc = { email: `professor-test-${label}-${Date.now()}@example.test`, password: "test-password-123" };
  await fb(page, `await m.registerWithEmail(a.email, a.password, "Professor Test");`, acc);
  await page.waitForFunction(async () => !!(await import("/src/lib/firebase.ts")).auth.currentUser, null, { timeout: 30000 });
  await page.waitForTimeout(3000);

  await page.getByRole("button", { name: /^Tutor$/ }).locator("visible=true").first().click();
  const open = page.getByRole("button", { name: "Try it in the sandbox" });
  await open.waitFor({ timeout: 30000 });
  t(`${label}: the tutor offers the sandbox`, true);
  await open.click();

  // Desktop uses a suggestion; the phone types its own request.
  const responsePromise = page.waitForResponse((r) => r.url().endsWith("/api/labs/professor"), { timeout: 150000 });
  if (label === "desktop") {
    await page.getByRole("button", { name: /audit logs with versioning/ }).click();
  } else {
    await page.getByLabel("What to practise").fill("Check an IAM policy that only lets an app read objects in one S3 bucket");
    await page.getByRole("button", { name: /^Run$/ }).click();
  }
  const response = await responsePromise;
  const body = await response.json().catch(() => ({}));
  t(`${label}: Professor Cloud planned and ran a lab`, response.status() === 200 && !!body.result, `${response.status()} ${JSON.stringify(body).slice(0, 300)}`);
  t(`${label}: it ran in the agent box`, body.ranIn === "agent", String(body.ranIn));
  t(`${label}: the tutor explains the result`, typeof body.explanation === "string" && body.explanation.length > 20, String(body.explanation));
  await page.getByTestId("sandbox-result").waitFor({ timeout: 10000 });
  t(`${label}: the result is shown`, await page.getByTestId("sandbox-result").isVisible());
  console.log(`      lab=${body.plan?.lab} ${body.plan?.lab === "s3" ? `passed=${body.result?.passed}` : `errors=${body.result?.counts?.errors} warnings=${body.result?.counts?.warnings}`}`);

  const mem = await page.evaluate(() => JSON.parse(localStorage.getItem("cloudmaster_agent_workforce_memory_v1") || "{}"));
  t(`${label}: the outcome reaches the study memory`, (mem.recentEvents || []).some((e) => e.sourceTab === "sandbox"), JSON.stringify((mem.recentEvents || []).slice(0, 2)));
  await page.screenshot({ path: `${SHOTS}/professor-lab-${label}.png`, fullPage: false });
  t(`${label}: no page errors`, errors.length === 0, errors.join(" | ").slice(0, 300));
  await ctx.close();
}

// A guest is refused by the server.
const guest = await fetch(`${BASE}/api/labs/professor`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ goal: "make a bucket" }) });
t("a guest cannot run the sandbox", guest.status === 401, String(guest.status));

await browser.close();
console.log(`\n${passed} passed, ${failed} failed`);
// exitCode rather than process.exit(): exiting with open sockets can crash Node on Windows.
process.exitCode = failed ? 1 : 0;
