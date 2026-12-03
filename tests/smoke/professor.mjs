/**
 * Professor Cloud's reply layout and menus. The tutor's reply is simulated (the one the owner pasted): no model call.
 * Usage: BASE_URL=http://localhost:3000 node tests/smoke/professor.mjs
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

const REPLY = `### Analogy
Imagine building your own private power plant versus plugging into the municipal grid.

Architectural Trade-Off: Capital Expenditure (CapEx) buys fixed capacity up front, versus Operational Expenditure (OpEx) paid as you go.

⚠️ CLF-C02 Exam Keyword Trap to Avoid
Never confuse Economies of Scale with Elasticity [KB1]!
Economies of Scale: lower unit prices because AWS buys for many customers.
Elasticity: adding and removing capacity to match demand.

Concept Check
A retail company wants to stop buying servers for a yearly peak. Which benefit applies?
A) Capital Expenditure (CapEx) and fixed resource allocation B) Replacing upfront CapEx with variable OpEx, and Elasticity C) Economies of scale through manual data center provisioning D) The AWS Shared Responsibility Model for physical hardware patching

[Answer: B]`;
const sse = REPLY.match(/[\s\S]{1,60}/g).map((delta) => `data: ${JSON.stringify({ delta })}\n\n`).join("");

const browser = await chromium.launch();
for (const [label, options] of [
  ["desktop", { viewport: { width: 1440, height: 900 } }],
  ["phone-dark", { ...devices["iPhone 15"], defaultBrowserType: undefined, colorScheme: "dark" }],
  ["small", { viewport: { width: 320, height: 640 }, isMobile: true, hasTouch: true }],
]) {
  const phone = label !== "desktop";
  const ctx = await browser.newContext({ ...options, serviceWorkers: "block" });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  await page.route("**/api/gemini/professor-stream", (r) => r.fulfill({ status: 200, contentType: "text/event-stream", body: sse }));
  await page.addInitScript((dark) => {
    localStorage.setItem("cm_first_win_v1", "1");
    localStorage.setItem("cm_sfx_v1", JSON.stringify({ muted: true, volume: 0 }));
    if (dark) localStorage.setItem("aws_theme_dark_v1", "true");
  }, label === "phone-dark");

  const open = async () => {
    await page.goto(BASE, { waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: /Start Daily Run|Run again/ }).first().waitFor({ timeout: 90000 });
    await page.locator(phone ? 'nav[aria-label="Primary mobile navigation"] button' : "header button").filter({ hasText: "Tutor" }).first().click();
    await page.locator("#professor-chat-input").waitFor({ timeout: 30000 });
  };
  const onScreen = (locator) =>
    locator.evaluateAll((els) => els.filter((el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.left >= -1 && r.right <= window.innerWidth + 1; }).length);
  const sideways = () => page.evaluate(() => { const m = document.querySelector("main"); return m.scrollWidth > m.clientWidth + 1; });

  await open();
  const modes = page.getByRole("navigation", { name: "Teaching style" }).getByRole("button");
  t(`${label}: all five teaching styles are on screen`, (await onScreen(modes)) === 5);
  const controls = page.getByRole("group", { name: "Chat controls" });
  if (phone) {
    await page.getByRole("button", { name: "Chat options" }).click();
    t(`${label}: the menu shows four labelled controls`, (await onScreen(controls.getByRole("button"))) === 4 && /Save notes/.test(await controls.innerText()) && /New chat/.test(await controls.innerText()));
    await page.screenshot({ path: `${SHOTS}/professor-menu-${label}.png` });
    await page.getByRole("button", { name: "Chat options" }).click();
    t(`${label}: the menu closes`, !(await controls.isVisible()));
  } else {
    t(`${label}: the controls stay in the header`, (await onScreen(controls.getByRole("button"))) === 4 && !(await page.getByRole("button", { name: "Chat options" }).isVisible()));
  }

  await page.locator("#professor-chat-input").fill("Why move from CapEx to OpEx?");
  await page.locator("#professor-chat-submit-btn").click();
  const option = (letter) => page.locator("main button").filter({ hasText: new RegExp(`^${letter}(Capital|Replacing|Economies|The AWS)`) });
  await option("D").waitFor({ timeout: 30000 });
  for (const region of ["Trade-off", "Exam trap", "Concept check"]) {
    t(`${label}: ${region} has its own block`, (await page.getByRole("region", { name: region }).count()) === 1);
  }
  for (const letter of "ABCD") t(`${label}: choice ${letter} is its own button`, (await option(letter).count()) === 1 && (await onScreen(option(letter))) === 1);
  const text = await page.locator("main").innerText();
  t(`${label}: each choice is shown once, with no raw tags`, text.split("manual data center provisioning").length === 2 && !/\[Answer|\[KB1\]|###/.test(text));
  const follow = page.getByRole("group", { name: "Follow-up ideas" }).getByRole("button");
  t(`${label}: all follow-up ideas are on screen`, (await onScreen(follow)) === 4);
  t(`${label}: nothing scrolls sideways`, !(await sideways()));
  const box = await page.evaluate(() => {
    const send = document.querySelector("#professor-chat-submit-btn").getBoundingClientRect();
    const nav = document.querySelector('nav[aria-label="Primary mobile navigation"]')?.getBoundingClientRect();
    const hit = document.elementFromPoint(send.left + send.width / 2, send.top + send.height / 2);
    return { covered: !hit?.closest("#professor-chat-submit-btn"), below: !!nav && nav.height > 0 && send.bottom > nav.top + 1, right: send.right > window.innerWidth };
  });
  t(`${label}: Send is on screen and not covered`, !box.covered && !box.below && !box.right, JSON.stringify(box));
  if (phone) {
    const pane = await page.getByRole("region", { name: "Trade-off" }).evaluate((el) => { let p = el.parentElement; while (p && !/(auto|scroll)/.test(getComputedStyle(p).overflowY)) p = p.parentElement; return p.clientHeight / window.innerHeight; });
    t(`${label}: the reply gets at least a third of the screen`, pane >= 0.33, String(pane));
    await page.getByRole("button", { name: "Chat options" }).click();
    t(`${label}: the study tools are in the menu during a chat`, await page.getByRole("button", { name: "Mission for you" }).isVisible().catch(() => false) || (await page.getByTitle("Tap to drill your weakest domain").isVisible()));
    await page.getByRole("button", { name: "Chat options" }).click();
  }
  await page.getByRole("region", { name: "Trade-off" }).scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${SHOTS}/professor-reply-${label}.png` });
  await option("B").click();
  await page.getByText("Correct! +50 XP earned.").waitFor({ timeout: 10000 }).catch(() => {});
  t(`${label}: the right choice is graded`, await page.getByText("Correct! +50 XP earned.").isVisible());
  await option("D").scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${SHOTS}/professor-quiz-${label}.png` });

  // A chat saved by the old reader (one button holding every choice) gets the new layout.
  await page.evaluate(() => {
    const saved = JSON.parse(localStorage.getItem("aws_professor_chat_history_v1"));
    const last = saved[saved.length - 1];
    delete last.userSelectedAnswer;
    delete last.quizCorrect;
    last.quizOptions = [{ key: "A", text: "everything on one line" }];
    localStorage.setItem("aws_professor_chat_history_v1", JSON.stringify(saved));
  });
  await open();
  await option("D").waitFor({ timeout: 30000 }).catch(() => {});
  t(`${label}: an older saved chat gets four buttons`, (await option("A").count()) === 1 && (await option("D").count()) === 1);
  t(`${label}: no page errors`, errors.length === 0, errors.slice(0, 3).join(" | "));
  await ctx.close();
}
await browser.close();
console.log(`\n${passed} passed, ${failed} failed`);
process.exitCode = failed ? 1 : 0;
