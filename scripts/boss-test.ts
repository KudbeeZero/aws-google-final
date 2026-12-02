/** Offline self-test for src/services/bossFight.ts. Run: npm run boss:test */
import { BOSSES, BOSS_MAX_HP, PLAYER_HEARTS, answersToWin, applyAnswer, buildBossQueue, damageFor, newFight, outcomeOf, BASE_DAMAGE, MAX_STREAK_BONUS } from "../src/services/bossFight.js";
import { trickQuestions } from "../src/data.js";

let failed = 0;
const expect = (name: string, ok: boolean) => {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}`);
  if (!ok) failed++;
};

expect("streak bonus is capped", damageFor(0) === BASE_DAMAGE && damageFor(1) === BASE_DAMAGE + 5 && damageFor(50) === BASE_DAMAGE + MAX_STREAK_BONUS);
expect("a perfect chain wins in 4 answers (20+25+30+35)", answersToWin() === 4);

// Perfect fight
let s = newFight();
for (let i = 0; i < 4; i++) s = applyAnswer(s, true).state;
expect("perfect chain defeats the boss", s.bossHp === 0 && outcomeOf(s, 5) === "victory");
expect("hearts untouched by correct answers", s.hearts === PLAYER_HEARTS);

// Wrong answers cost hearts, break the streak and never heal the boss
s = newFight();
s = applyAnswer(s, true).state;
const hpAfterHit = s.bossHp;
s = applyAnswer(s, false).state;
expect("wrong answer loses a heart", s.hearts === PLAYER_HEARTS - 1);
expect("wrong answer resets the streak", s.streak === 0);
expect("wrong answer does not heal the boss", s.bossHp === hpAfterHit);
expect("damage after a break is base damage again", applyAnswer(s, true).damage === BASE_DAMAGE);

// Defeat and retreat
s = newFight();
for (let i = 0; i < PLAYER_HEARTS; i++) s = applyAnswer(s, false).state;
expect("losing every heart is a defeat", outcomeOf(s, 9) === "defeat");
expect("running out of questions with the boss alive is a retreat", outcomeOf(applyAnswer(newFight(), true).state, 0) === "retreat");
expect("fresh fight is ongoing", outcomeOf(newFight(), 10) === "ongoing" && newFight().bossHp === BOSS_MAX_HP);

// Never negative, and the same answers always give the same result (no randomness)
let a = newFight();
let b = newFight();
for (const c of [true, true, false, true, true, true, true]) {
  a = applyAnswer(a, c).state;
  b = applyAnswer(b, c).state;
}
expect("boss HP never goes below zero", a.bossHp >= 0);
expect("fights are deterministic", JSON.stringify(a) === JSON.stringify(b));

// Question pools: every boss has enough real questions to be beatable even with some misses
for (const boss of BOSSES) {
  const pool = trickQuestions.filter((q) => q.domainId === boss.domainId);
  expect(`${boss.title}: enough questions to win with ${PLAYER_HEARTS - 1} misses (${pool.length})`, pool.length >= answersToWin() + PLAYER_HEARTS - 1);
}

// Queue ordering and domain filtering
const dom = BOSSES[1].domainId;
const pool = trickQuestions.filter((q) => q.domainId === dom);
const missed = pool[0].id;
const right = pool[1].id;
const q = buildBossQueue(dom, trickQuestions, { [missed]: false, [right]: true }, 42);
expect("queue only has the boss's domain", q.length === pool.length && q.every((x) => x.domainId === dom));
expect("missed questions come first", q[0].id === missed);
expect("mastered questions come last", q[q.length - 1].id === right);

console.log(failed ? `\n${failed} check(s) failed` : "\nAll checks passed");
process.exit(failed ? 1 : 0);
