import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ArrowRight, Check, Heart, Skull, Swords, Trophy, X } from "lucide-react";
import type { TrickQuestion } from "../types";
import {
  BOSSES,
  BOSS_MAX_HP,
  FIRST_DEFEAT_XP,
  PLAYER_HEARTS,
  answersToWin,
  applyAnswer,
  bossFor,
  buildBossQueue,
  newFight,
  outcomeOf,
  readBossProgress,
  recordFight,
  type BossDef,
  type BossProgress,
  type FightState,
} from "../services/bossFight";
import { addXP, awardLootCrate, previewCrateReward } from "../services/gamificationService";
import { playCue } from "../utils/sfx";
import { SoundToggle } from "./SoundToggle";
import { SPRING_SNAPPY, SPRING_SOFT } from "../lib/motion";
import { GoalConfettiBurst } from "./GoalConfettiBurst";
import { enterFocusMode } from "../lib/focusMode";
import { track } from "../lib/analytics";

interface BossFightProps {
  trapQuestions: TrickQuestion[];
  quizHistory: Record<string, boolean>;
  onRecordQuizResult: (questionId: string, isCorrect: boolean) => void;
  onAddStudyMinutes: (mins: number) => void;
  onClose: () => void;
}

type Phase = "pick" | "play" | "result";
const XP_PER_HIT = 10;

export const BossFight: React.FC<BossFightProps> = ({ trapQuestions, quizHistory, onRecordQuizResult, onAddStudyMinutes, onClose }) => {
  const reduce = useReducedMotion();
  useEffect(() => enterFocusMode(), []);

  const [phase, setPhase] = useState<Phase>("pick");
  const [boss, setBoss] = useState<BossDef | null>(null);
  const [progress, setProgress] = useState<BossProgress>(() => readBossProgress());
  const [fight, setFight] = useState<FightState>(newFight);
  const [idx, setIdx] = useState(0);
  const [pickedKey, setPickedKey] = useState<string | null>(null);
  const [hit, setHit] = useState<{ n: number; id: number } | null>(null);
  const [xpEarned, setXpEarned] = useState(0);
  const [firstDefeat, setFirstDefeat] = useState(false);
  const [runKey, setRunKey] = useState(0);
  const startRef = useRef(Date.now());
  const settledRef = useRef(false);

  const queue = useMemo(
    () => (boss ? buildBossQueue(boss.domainId, trapQuestions, quizHistory, Date.now() + runKey) : []),
    // The queue is fixed for the duration of a fight so answers do not reshuffle it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [boss, runKey]
  );
  const q = queue[idx];
  const outcome = outcomeOf(fight, queue.length - idx - (pickedKey ? 1 : 0));
  const rewardPreview = useMemo(() => previewCrateReward("rare"), []);

  const begin = (b: BossDef) => {
    startRef.current = Date.now();
    settledRef.current = false;
    setBoss(b);
    setRunKey((k) => k + 1);
    setFight(newFight());
    setIdx(0);
    setPickedKey(null);
    setHit(null);
    setXpEarned(0);
    setFirstDefeat(false);
    setPhase("play");
    track("boss_fight_started", { domain: b.domainId });
    playCue("tap");
  };

  const answer = useCallback(
    (key: string) => {
      if (!q || pickedKey || phase !== "play") return;
      const correct = key === q.correctAnswer;
      setPickedKey(key);
      onRecordQuizResult(q.id, correct);
      const { state, damage } = applyAnswer(fight, correct);
      setFight(state);
      if (correct) {
        addXP(XP_PER_HIT, "Boss Fight");
        setXpEarned((x) => x + XP_PER_HIT);
        setHit({ n: damage, id: Date.now() });
        playCue(state.streak >= 3 ? "combo" : "correct", state.streak);
      } else {
        playCue("wrong");
      }
    },
    [q, pickedKey, phase, fight, onRecordQuizResult]
  );

  const finish = useCallback(() => {
    if (!boss || settledRef.current) return;
    settledRef.current = true;
    const rec = recordFight(boss.domainId, fight.bossHp);
    setProgress(rec.progress);
    setFirstDefeat(rec.firstDefeat);
    if (rec.firstDefeat) {
      addXP(FIRST_DEFEAT_XP, "Boss Fight");
      setXpEarned((x) => x + FIRST_DEFEAT_XP);
      awardLootCrate("rare", `${boss.name} Reward Chest`, "Boss Fight");
    }
    onAddStudyMinutes(Math.max(1, Math.round((Date.now() - startRef.current) / 60000)));
    track("boss_fight_finished", { domain: boss.domainId, outcome: fight.bossHp <= 0 ? "victory" : fight.hearts <= 0 ? "defeat" : "retreat", correct: fight.correct });
    playCue(fight.bossHp <= 0 ? "finish" : "wrong");
    setPhase("result");
  }, [boss, fight, onAddStudyMinutes]);

  const next = useCallback(() => {
    if (!pickedKey) return;
    if (outcome !== "ongoing") return finish();
    setIdx((i) => i + 1);
    setPickedKey(null);
    setHit(null);
    playCue("tap");
  }, [pickedKey, outcome, finish]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === "Escape") return onClose();
      if (phase !== "play") return;
      const map: Record<string, string> = { a: "A", b: "B", c: "C", d: "D", "1": "A", "2": "B", "3": "C", "4": "D" };
      const k = map[e.key.toLowerCase()];
      if (k && !pickedKey) return answer(k);
      if (pickedKey && (e.key === "Enter" || e.key === " ")) {
        e.preventDefault();
        next();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [phase, pickedKey, answer, next, onClose]);

  const won = fight.bossHp <= 0;
  const hpPct = (fight.bossHp / BOSS_MAX_HP) * 100;

  return createPortal(
    <div role="dialog" aria-modal="true" aria-label="Boss Fight" className="fixed inset-0 z-[100] flex items-stretch justify-center bg-slate-950/80 backdrop-blur-sm">
      <GoalConfettiBurst active={phase === "result" && won} burstKey={runKey} />
      <div className="relative w-full max-w-2xl flex flex-col bg-white dark:bg-slate-950 sm:my-6 sm:rounded-3xl sm:border border-slate-200 dark:border-slate-800 cm-elev-3 overflow-hidden">
        <div className="flex items-center gap-3 px-4 pt-4 pb-3 safe-top">
          <button onClick={onClose} aria-label="Close Boss Fight" className="w-10 h-10 shrink-0 rounded-full inline-flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cm-press cursor-pointer">
            <X className="w-5 h-5" />
          </button>
          <div className="flex-1 min-w-0">
            {phase === "play" && boss ? (
              <>
                <div className="flex items-center justify-between text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
                  <span className="truncate">{boss.name}</span>
                  <span className="tabular-nums" aria-live="polite">{fight.bossHp} / {BOSS_MAX_HP} HP</span>
                </div>
                <div className="h-3 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden" role="progressbar" aria-label="Boss health" aria-valuenow={fight.bossHp} aria-valuemin={0} aria-valuemax={BOSS_MAX_HP}>
                  <motion.div className="h-full rounded-full bg-gradient-to-r from-rose-500 to-orange-500" initial={false} animate={{ width: `${hpPct}%` }} transition={reduce ? { duration: 0.01 } : SPRING_SNAPPY} />
                </div>
              </>
            ) : (
              <div className="font-display font-extrabold text-lg text-slate-900 dark:text-white">Boss Fights</div>
            )}
          </div>
          <SoundToggle className="w-10 h-10 shrink-0 rounded-full inline-flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 cm-press cursor-pointer" />
          {phase === "play" && (
            <div className="shrink-0 inline-flex items-center gap-0.5" role="img" aria-label={`${fight.hearts} of ${PLAYER_HEARTS} hearts left`}>
              {Array.from({ length: PLAYER_HEARTS }).map((_, i) => (
                <Heart key={i} className={`w-5 h-5 ${i < fight.hearts ? "fill-rose-500 text-rose-500" : "text-slate-300 dark:text-slate-700"}`} />
              ))}
            </div>
          )}
        </div>

        <div className="relative flex-1 overflow-y-auto px-4 sm:px-8 py-4">
          <AnimatePresence mode="wait" initial={false}>
            {phase === "pick" && (
              <motion.div key="pick" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -12 }} transition={reduce ? { duration: 0.01 } : SPRING_SOFT} className="space-y-4 py-2">
                <div className="space-y-1">
                  <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">Choose a boss</h2>
                  <p className="text-sm text-slate-600 dark:text-slate-300">
                    Each boss has {BOSS_MAX_HP} HP and is hurt only by correct answers: {answersToWin()} in a row is the fastest win. A wrong answer costs a heart
                    ({PLAYER_HEARTS} hearts) and breaks your chain. Your answers count toward your real readiness.
                  </p>
                  <p className="text-sm text-slate-600 dark:text-slate-300">
                    First victory over each boss: <strong>+{FIRST_DEFEAT_XP} XP and a Reward Chest</strong> containing {rewardPreview.name}. Nothing is random.
                  </p>
                </div>
                <div className="grid gap-3">
                  {BOSSES.map((b) => {
                    const rec = progress[b.domainId];
                    const count = trapQuestions.filter((x) => x.domainId === b.domainId).length;
                    return (
                      <button key={b.domainId} onClick={() => begin(b)} disabled={count < answersToWin() + PLAYER_HEARTS - 1} className="text-left rounded-2xl border-2 border-slate-200 dark:border-slate-700 hover:border-[#FF9900] p-4 flex items-center gap-4 cm-press cursor-pointer disabled:opacity-50">
                        <div className={`w-14 h-14 shrink-0 rounded-2xl bg-slate-100 dark:bg-slate-800 inline-flex items-center justify-center ${b.accent}`}>
                          {rec?.defeats ? <Trophy className="w-7 h-7" /> : <Swords className="w-7 h-7" />}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="font-display font-extrabold text-slate-900 dark:text-white">{b.name}</div>
                          <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">{b.title} · {count} questions</div>
                          <div className="text-sm text-slate-600 dark:text-slate-300 mt-1">{b.blurb}</div>
                        </div>
                        <div className="shrink-0 text-xs font-bold text-right text-slate-500 dark:text-slate-400 tabular-nums">
                          {rec?.defeats ? <span className="text-emerald-600 dark:text-emerald-400">Defeated ×{rec.defeats}</span> : rec ? `Best: ${rec.bestHpLeft} HP left` : "Not fought"}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </motion.div>
            )}

            {phase === "play" && q && (
              <motion.div key={`q-${idx}-${runKey}`} initial={reduce ? { opacity: 0 } : { opacity: 0, x: 40 }} animate={{ opacity: 1, x: 0 }} exit={reduce ? { opacity: 0 } : { opacity: 0, x: -40 }} transition={reduce ? { duration: 0.01 } : SPRING_SOFT} className="space-y-4">
                <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  <span>Question {idx + 1}</span>
                  <span className="tabular-nums">Chain {fight.streak}{fight.streak > 0 ? ` · next hit ${applyAnswer(fight, true).damage}` : ""}</span>
                </div>
                <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-white leading-snug">{q.scenario}</h2>
                <div className="grid gap-2.5">
                  {q.options.map((opt) => {
                    const isCorrect = opt.key === q.correctAnswer;
                    const isPicked = pickedKey === opt.key;
                    const tone = !pickedKey
                      ? "border-slate-200 dark:border-slate-700 hover:border-[#FF9900] hover:bg-amber-50 dark:hover:bg-slate-900"
                      : isCorrect
                      ? "border-emerald-500 bg-emerald-500/10"
                      : isPicked
                      ? "border-rose-500 bg-rose-500/10 cm-shake"
                      : "border-slate-200 dark:border-slate-800 opacity-60";
                    return (
                      <button key={opt.key} onClick={() => answer(opt.key)} disabled={!!pickedKey} className={`min-h-[56px] w-full text-left rounded-2xl border-2 px-4 py-3 flex items-start gap-3 cm-press cursor-pointer disabled:cursor-default ${tone}`}>
                        <span className="w-7 h-7 shrink-0 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-extrabold inline-flex items-center justify-center text-slate-700 dark:text-slate-200">
                          {pickedKey && isCorrect ? <Check className="w-4 h-4 text-emerald-500" /> : opt.key}
                        </span>
                        <span className="text-sm sm:text-base text-slate-800 dark:text-slate-100">{opt.text}</span>
                      </button>
                    );
                  })}
                </div>
                {pickedKey && (
                  <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 text-sm text-slate-700 dark:text-slate-200 space-y-1.5">
                    <div className="font-bold">{pickedKey === q.correctAnswer ? `Direct hit: -${hit?.n ?? 0} HP` : "Missed: you lose a heart"}</div>
                    <p>{q.correctExplanation}</p>
                    {pickedKey !== q.correctAnswer && <p className="text-slate-500 dark:text-slate-400">Why {pickedKey} is wrong: {q.distractorExplanations[pickedKey as "A" | "B" | "C" | "D"]}</p>}
                  </motion.div>
                )}
                {pickedKey && (
                  <button onClick={next} className="min-h-[52px] w-full rounded-2xl bg-[#FF9900] hover:bg-amber-500 text-slate-950 font-extrabold inline-flex items-center justify-center gap-2 cm-press cursor-pointer">
                    {outcome === "ongoing" ? "Next" : outcome === "victory" ? "Claim victory" : "See result"} <ArrowRight className="w-5 h-5" />
                  </button>
                )}
              </motion.div>
            )}

            {phase === "result" && boss && (
              <motion.div key="result" initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} transition={reduce ? { duration: 0.01 } : SPRING_SOFT} className="min-h-full flex flex-col items-center justify-center text-center gap-5 py-6">
                <div className={`w-20 h-20 rounded-3xl inline-flex items-center justify-center cm-pop ${won ? "bg-emerald-500/15 text-emerald-500" : "bg-rose-500/15 text-rose-500"}`}>
                  {won ? <Trophy className="w-10 h-10" /> : <Skull className="w-10 h-10" />}
                </div>
                <div className="space-y-2 max-w-md">
                  <h2 className="font-display text-3xl font-extrabold text-slate-900 dark:text-white">{won ? `${boss.name} defeated` : fight.hearts <= 0 ? "You were knocked out" : "The boss survived"}</h2>
                  <p className="text-slate-600 dark:text-slate-300">
                    {fight.correct} correct of {fight.asked}. {won ? "Every hit was a question you answered." : `${fight.bossHp} HP left. The questions you missed come first next time.`}
                  </p>
                </div>
                <div className="text-sm font-semibold text-slate-600 dark:text-slate-300 space-y-1">
                  <div>+{xpEarned} XP{firstDefeat ? ` (includes the ${FIRST_DEFEAT_XP} XP first-victory bonus)` : ""}</div>
                  {firstDefeat && <div className="text-emerald-600 dark:text-emerald-400">Reward Chest added to your inventory</div>}
                </div>
                <div className="flex flex-col sm:flex-row gap-3 w-full max-w-sm">
                  <button onClick={() => bossFor(boss.domainId) && begin(boss)} className="min-h-[52px] flex-1 rounded-2xl bg-[#FF9900] hover:bg-amber-500 text-slate-950 font-extrabold cm-press cursor-pointer">Fight again</button>
                  <button onClick={() => setPhase("pick")} className="min-h-[52px] flex-1 rounded-2xl border-2 border-slate-300 dark:border-slate-700 font-bold text-slate-700 dark:text-slate-200 cm-press cursor-pointer">All bosses</button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>,
    document.body
  );
};
