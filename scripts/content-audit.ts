// Content quality gate (P6). Usage: npm run content:audit [-- --write]
//
// 1. STRUCTURAL checks (hard errors, exit code 1): every question has a valid correct answer, all options and
//    explanations, no duplicate ids, no empty fields, sane lengths, no exact duplicates.
// 2. WARNINGS: near-duplicate questions (high word overlap), correct answers that are much longer than the
//    distractors (a common giveaway), "all/none of the above".
// 3. HUMAN REVIEW LIST (--write): items that state perishable facts (prices, limits, quotas, percentages, years,
//    "always/never/only", region or service-count claims). A script cannot prove AWS facts are current; an
//    AWS-certified reviewer must check this list before launch. Output: docs/content-review.md
import { writeFileSync, mkdirSync } from "node:fs";
import { domainsData, initialFlashcards, trickQuestions, distractorVault } from "../src/data.js";
import { SEED_VERIFIED_QUESTIONS } from "../src/data/saaAndPillarQuestions.js";
import { BLUEPRINT_CHAPTERS } from "../src/data/blueprintChapters.js";

type Item = { source: string; id: string; text: string };
const errors: string[] = [];
const warnings: string[] = [];
const err = (src: string, id: string, msg: string) => errors.push(`${src} ${id}: ${msg}`);
const warn = (src: string, id: string, msg: string) => warnings.push(`${src} ${id}: ${msg}`);
const blank = (s: unknown) => typeof s !== "string" || s.trim().length === 0;

const all: Item[] = [];
const seenIds = new Map<string, string>();
const dupCheck = (src: string, id: string) => {
  const key = `${src}:${id}`;
  if (seenIds.has(key)) err(src, id, "duplicate id");
  seenIds.set(key, src);
};

// Self-test (npm run content:audit -- --self-test): inject deliberately broken items and require the audit to flag them.
const SELF_TEST = process.argv.includes("--self-test");
const brokenTrick = {
  id: "selftest-bad-answer", domainId: "no-such-domain", domainName: "x", scenario: "S", trickAlert: "", correctExplanation: "e",
  options: [{ key: "A", text: "same" }, { key: "B", text: "same" }, { key: "C", text: "c" }, { key: "D", text: "d" }],
  correctAnswer: "E", distractorExplanations: { A: "a", B: "", C: "c", D: "d" },
} as any;
if (SELF_TEST) {
  (trickQuestions as any[]).push(brokenTrick, { ...brokenTrick });
  (SEED_VERIFIED_QUESTIONS as any[]).push({ externalKey: "selftest-v", id: "selftest-v", options: ["a", "b", "c"], correctIndex: 9, scenario: "", explanation: "x", trapNote: "" });
}

// ---- Trap questions -------------------------------------------------------------------------------------------
const domainIds = new Set(domainsData.map((d) => d.id));
for (const q of trickQuestions) {
  dupCheck("trick", q.id);
  const keys = q.options.map((o) => o.key);
  if (q.options.length !== 4 || new Set(keys).size !== 4) err("trick", q.id, "needs exactly 4 distinct options A-D");
  if (!keys.includes(q.correctAnswer)) err("trick", q.id, `correctAnswer ${q.correctAnswer} is not one of the options`);
  if (!domainIds.has(q.domainId)) err("trick", q.id, `unknown domainId ${q.domainId}`);
  for (const f of ["scenario", "trickAlert", "correctExplanation"] as const) if (blank(q[f])) err("trick", q.id, `empty ${f}`);
  for (const k of ["A", "B", "C", "D"] as const) if (blank(q.distractorExplanations?.[k])) err("trick", q.id, `missing explanation for ${k}`);
  for (const o of q.options) if (blank(o.text)) err("trick", q.id, `empty option ${o.key}`);
  if (new Set(q.options.map((o) => o.text.trim().toLowerCase())).size !== q.options.length) err("trick", q.id, "two options have identical text");
  if (q.scenario.length > 900) warn("trick", q.id, `scenario is long (${q.scenario.length} chars)`);
  const correct = q.options.find((o) => o.key === q.correctAnswer)?.text ?? "";
  const others = q.options.filter((o) => o.key !== q.correctAnswer).map((o) => o.text.length);
  if (others.length && correct.length > 1.8 * (others.reduce((a, b) => a + b, 0) / others.length) && correct.length > 60)
    warn("trick", q.id, "correct option is much longer than the distractors (giveaway)");
  if (q.options.some((o) => /\b(all|none) of the above\b/i.test(o.text))) warn("trick", q.id, "uses all/none of the above");
  all.push({
    source: "trick",
    id: q.id,
    text: `${q.scenario} ${q.options.map((o) => o.text).join(" ")} ${q.correctExplanation} ${q.trickAlert}`,
  });
}

// ---- Flashcards -----------------------------------------------------------------------------------------------
for (const c of initialFlashcards) {
  dupCheck("card", c.id);
  if (blank(c.question) || blank(c.answer)) err("card", c.id, "empty question or answer");
  if (!domainIds.has(c.domainId)) err("card", c.id, `unknown domainId ${c.domainId}`);
  if (c.answer.length > 600) warn("card", c.id, "answer is long for a flashcard");
  all.push({ source: "card", id: c.id, text: `${c.question} ${c.answer} ${c.awsTip ?? ""}` });
}

// ---- Distractor vault -----------------------------------------------------------------------------------------
for (const d of distractorVault) {
  dupCheck("vault", d.id);
  for (const f of ["title", "serviceA", "serviceB", "serviceAUsage", "serviceBUsage", "keyTrap"] as const) if (blank(d[f])) err("vault", d.id, `empty ${f}`);
  if (d.serviceA.trim().toLowerCase() === d.serviceB.trim().toLowerCase()) err("vault", d.id, "serviceA and serviceB are the same");
  all.push({ source: "vault", id: d.id, text: `${d.title} ${d.serviceAUsage} ${d.serviceBUsage} ${d.keyTrap}` });
}

// ---- Verified (SAA / pillar) questions ------------------------------------------------------------------------
for (const q of SEED_VERIFIED_QUESTIONS) {
  const id = String(q.externalKey || q.id);
  dupCheck("verified", id);
  if (!Array.isArray(q.options) || q.options.length < 3) err("verified", id, "needs at least 3 options");
  if (!(Number.isInteger(q.correctIndex) && q.correctIndex >= 0 && q.correctIndex < (q.options?.length ?? 0))) err("verified", id, `correctIndex ${q.correctIndex} out of range`);
  for (const f of ["scenario", "explanation"] as const) if (blank(q[f])) err("verified", id, `empty ${f}`);
  if (new Set(q.options.map((o) => o.trim().toLowerCase())).size !== q.options.length) err("verified", id, "two options have identical text");
  all.push({ source: "verified", id, text: `${q.scenario} ${q.options.join(" ")} ${q.explanation} ${q.trapNote}` });
}

// ---- Blueprint chapter check questions ------------------------------------------------------------------------
for (const ch of BLUEPRINT_CHAPTERS) {
  [ch.question].forEach((q) => {
    const id = ch.id;
    if (!(Number.isInteger(q.correctIndex) && q.correctIndex >= 0 && q.correctIndex < q.options.length)) err("chapter", id, `correctIndex ${q.correctIndex} out of range`);
    if (blank(q.prompt) || blank(q.rationale)) err("chapter", id, "empty prompt or rationale");
    if (q.options.length < 3) err("chapter", id, "needs at least 3 options");
    all.push({ source: "chapter", id, text: `${q.prompt} ${q.options.join(" ")} ${q.rationale}` });
  });
}

// ---- Near-duplicate detection (word-set Jaccard on scenarios/prompts) -----------------------------------------
const words = (s: string) => new Set(s.toLowerCase().replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter((w) => w.length > 3));
const withWords = all.filter((i) => ["trick", "verified", "chapter", "card"].includes(i.source)).map((i) => ({ ...i, w: words(i.text.slice(0, 400)) }));
for (let i = 0; i < withWords.length; i++) {
  for (let j = i + 1; j < withWords.length; j++) {
    const a = withWords[i], b = withWords[j];
    if (a.source !== b.source) continue;
    let inter = 0;
    for (const w of a.w) if (b.w.has(w)) inter++;
    const jac = inter / (a.w.size + b.w.size - inter || 1);
    if (jac >= 0.7) warn(a.source, a.id, `near-duplicate of ${b.id} (${Math.round(jac * 100)}% word overlap)`);
  }
}

// ---- Human review list: perishable facts ----------------------------------------------------------------------
const PERISHABLE: [string, RegExp][] = [
  ["price or cost figure", /\$\s?\d|\b\d+(\.\d+)?\s?(cents?|usd)\b/i],
  ["numeric limit or size", /\b\d[\d,.]*\s?(gb|tb|pb|mb|kb|gib|tib|vcpus?|requests?|seconds?|minutes?|hours?|days?|months?|years?|%|percent|nines|x)\b/i],
  ["availability / durability figure", /\b99\.\d+%|\b11 nines\b/i],
  ["absolute claim", /\b(always|never|only|all|every|no)\s+(aws|region|service|customer|request|data|user)/i],
  ["count claim", /\b\d+\s+(regions?|availability zones?|services|pillars|edge locations)\b/i],
  ["named year or version", /\b(19|20)\d{2}\b|\bv\d+(\.\d+)?\b/],
];
const review: { item: Item; reasons: string[] }[] = [];
for (const item of all) {
  const reasons = PERISHABLE.filter(([, re]) => re.test(item.text)).map(([label]) => label);
  if (reasons.length) review.push({ item, reasons });
}

// ---- Report ---------------------------------------------------------------------------------------------------
const counts = all.reduce<Record<string, number>>((m, i) => ((m[i.source] = (m[i.source] || 0) + 1), m), {});
console.log("Items audited:", counts, `(total ${all.length})`);
console.log(`\nErrors: ${errors.length}`);
errors.forEach((e) => console.log("  ERROR ", e));
console.log(`\nWarnings: ${warnings.length}`);
warnings.slice(0, 40).forEach((w) => console.log("  warn  ", w));
if (warnings.length > 40) console.log(`  ... and ${warnings.length - 40} more`);
console.log(`\nNeed human fact-check (perishable facts): ${review.length} of ${all.length}`);

if (process.argv.includes("--write")) {
  mkdirSync("docs", { recursive: true });
  const bySource = (s: string) => review.filter((r) => r.item.source === s);
  const lines = [
    "# Content fact-check list (generated)",
    "",
    "Generated by `npm run content:audit -- --write`. **Do not edit by hand**; fix the content in `src/data*` and re-run.",
    "",
    "This list is NOT a verification that the content is correct. It flags items that state facts that change or are easy to get",
    "wrong (prices, limits, sizes, percentages, counts, absolutes, years). An AWS-certified reviewer should check each against the",
    "current AWS documentation before launch, then record the review date and reviewer in the table at the bottom.",
    "",
    `Items audited: ${all.length} (${Object.entries(counts).map(([k, v]) => `${k} ${v}`).join(", ")}). Flagged: ${review.length}. Structural errors: ${errors.length}. Warnings: ${warnings.length}.`,
    "",
  ];
  for (const src of Object.keys(counts)) {
    const rows = bySource(src);
    if (!rows.length) continue;
    lines.push(`## ${src} (${rows.length})`, "", "| Id | Why flagged | Excerpt |", "| :-- | :-- | :-- |");
    for (const r of rows) lines.push(`| ${r.item.id} | ${r.reasons.join(", ")} | ${r.item.text.replace(/\s+/g, " ").replace(/\|/g, "/").slice(0, 140)} |`);
    lines.push("");
  }
  lines.push("## Review log", "", "| Date | Reviewer | Scope | Result |", "| :-- | :-- | :-- | :-- |", "| _not yet reviewed_ | | | |", "");
  writeFileSync("docs/content-review.md", lines.join("\n"));
  console.log("\nWrote docs/content-review.md");
}

// --json <file>: export the review list for tools such as scripts/fact-check.ts.
const jsonAt = process.argv.indexOf("--json");
if (jsonAt > 0 && process.argv[jsonAt + 1]) {
  writeFileSync(process.argv[jsonAt + 1], JSON.stringify(review.map((r) => ({ source: r.item.source, id: r.item.id, text: r.item.text, reasons: r.reasons }))));
}

if (SELF_TEST) {
  const need = ["correctAnswer E", "unknown domainId", "empty trickAlert", "missing explanation for B", "identical text", "duplicate id", "correctIndex 9", "empty scenario"];
  const missing = need.filter((n) => !errors.some((e) => e.includes(n)));
  console.log(missing.length ? `SELF-TEST FAILED: audit missed -> ${missing.join(", ")}` : "SELF-TEST PASSED: every injected defect was reported");
  process.exit(missing.length ? 1 : 0);
}
process.exit(errors.length ? 1 : 0);
