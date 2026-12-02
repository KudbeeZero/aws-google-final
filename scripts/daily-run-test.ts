/** Offline self-test for the Daily Run queue and daily themes. Run: npm run daily:test */
import { DAILY_THEMES, buildRunQueue, dayNumber, isCalibrating, themeFor, tomorrowsTheme, RUN_SIZE } from "../src/services/dailyRun.js";
import { FORECAST_MIN_EVIDENCE } from "../src/services/readinessService.js";
import * as data from "../src/data.js";

const flashcards = ((data as any).flashcards || (data as any).initialFlashcards || (data as any).defaultFlashcards) as any[];
const traps = data.trickQuestions;
let failed = 0;
const expect = (name: string, ok: boolean, extra = "") => {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name} ${extra}`);
  if (!ok) failed++;
};
expect("data loaded", Array.isArray(flashcards) && flashcards.length > 20 && traps.length > 20, `(${flashcards?.length} cards, ${traps.length} traps)`);

// Simulate a learner who always misses trap questions and marks cards "review": the stuck scenario.
function simulate(calibrating: boolean, runs: number) {
  const quiz: Record<string, boolean> = {};
  const study: Record<string, "known" | "review" | null> = {};
  let firstReady = -1;
  for (let r = 1; r <= runs; r++) {
    const q = buildRunQueue(flashcards, study, quiz, traps, 1000 + r, RUN_SIZE, { calibrating: calibrating && isCalibrating(study, quiz) });
    for (const it of q) {
      if (it.kind === "trap") quiz[it.id] = false;
      else study[it.id] = "review";
    }
    const evidence = Object.keys(quiz).length + Object.values(study).filter(Boolean).length;
    if (firstReady < 0 && evidence >= FORECAST_MIN_EVIDENCE) firstReady = r;
  }
  return { firstReady, evidence: Object.keys(quiz).length + Object.values(study).filter(Boolean).length };
}
const old = simulate(false, 8);
const fixed = simulate(true, 8);
console.log(`INFO  always-missing learner, 8 runs: old ordering evidence=${old.evidence} (forecast ready at run ${old.firstReady}), new ordering evidence=${fixed.evidence} (ready at run ${fixed.firstReady})`);
expect("calibration-aware queue unlocks the forecast within 2 runs", fixed.firstReady > 0 && fixed.firstReady <= 2);
expect("calibration-aware queue is never slower than the old ordering", old.firstReady < 0 || fixed.firstReady <= old.firstReady);

// After calibration the normal ordering returns (missed first)
const quiz: Record<string, boolean> = {};
traps.slice(0, 20).forEach((t, i) => (quiz[t.id] = i % 2 === 0)); // evens correct, odds missed
const q2 = buildRunQueue([], {}, quiz, traps, 5, 6, { calibrating: false });
expect("when not calibrating, missed questions come first", q2.slice(0, 3).every((i) => i.kind === "trap" && quiz[i.id] === false));
const q3 = buildRunQueue([], {}, quiz, traps, 5, 6, { calibrating: true });
expect("when calibrating, unseen questions come first", q3.slice(0, 3).every((i) => i.kind === "trap" && quiz[i.id] === undefined));

// Themes
const start = new Date(2026, 0, 1);
const seq = Array.from({ length: 14 }, (_, i) => themeFor(new Date(2026, 0, 1 + i)).id);
expect("seven different themes before any repeat", new Set(seq.slice(0, 7)).size === DAILY_THEMES.length);
expect("rotation repeats weekly", seq.slice(0, 7).join() === seq.slice(7, 14).join());
expect("consecutive days never share a theme", seq.every((id, i) => i === 0 || id !== seq[i - 1]));
expect("tomorrow's theme is the next day's theme", tomorrowsTheme(start).id === themeFor(new Date(2026, 0, 2)).id);
expect("theme is stable within a day", themeFor(new Date(2026, 5, 3, 0, 5)).id === themeFor(new Date(2026, 5, 3, 23, 55)).id);
expect("day number advances by one per calendar day (month boundary)", dayNumber(new Date(2026, 1, 1)) - dayNumber(new Date(2026, 0, 31)) === 1);

for (const th of DAILY_THEMES) {
  const q = buildRunQueue(flashcards, {}, {}, traps, 7, RUN_SIZE, { theme: th });
  expect(`${th.title}: full run of ${RUN_SIZE}`, q.length === RUN_SIZE, `(${q.length})`);
  if (th.mix === "traps") expect(`${th.title}: only trap questions`, q.every((i) => i.kind === "trap"));
  if (th.mix === "cards") expect(`${th.title}: only flashcards`, q.every((i) => i.kind === "card"));
  if (th.domainId) {
    const inDomain = q.filter((i) => (i.kind === "trap" ? i.question.domainId : i.card.domainId) === th.domainId).length;
    const available = traps.filter((t) => t.domainId === th.domainId).length + flashcards.filter((c) => c.domainId === th.domainId).length;
    expect(`${th.title}: focuses the domain (${inDomain} of ${Math.min(RUN_SIZE, available)} possible)`, inDomain >= Math.min(5, available) && inDomain >= Math.min(RUN_SIZE, available) - 3);
  }
}
console.log(failed ? `\n${failed} check(s) failed` : "\nAll checks passed");
process.exit(failed ? 1 : 0);
