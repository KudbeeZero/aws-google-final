import { ProofOffer } from "./ProofOffer";
import { proofFor } from "../data/missToProof";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ArrowRight, Check, Flame, RotateCcw, Sparkles, Star, X, Zap } from "lucide-react";
import type { Flashcard, TrickQuestion } from "../types";
import type { FsrsRating } from "../types/studyLoop";
import {
  RUN_SIZE,
  RunItem,
  buildRunQueue,
  comboMultiplier,
  THEME_BONUS_MIN_CORRECT,
  THEME_BONUS_XP,
  isCalibrating,
  readDailyRun,
  recordDailyRun,
  starsFor,
  themeFor,
  xpForAnswer,
} from "../services/dailyRun";
import { FORECAST_MIN_EVIDENCE } from "../services/readinessService";
import { addXP, calculateLevel, getGamificationProfile, getXPForNextLevel } from "../services/gamificationService";
import { playCue } from "../utils/sfx";
import { SoundToggle } from "./SoundToggle";
import { SPRING_REWARD, SPRING_SNAPPY, SPRING_SOFT } from "../lib/motion";
import { GoalConfettiBurst } from "./GoalConfettiBurst";
import { enterFocusMode } from "../lib/focusMode";
import { track } from "../lib/analytics";

interface DailyRunProps {
  flashcards: Flashcard[];
  trapQuestions: TrickQuestion[];
  studyHistory: Record<string, "known" | "review" | null>;
  quizHistory: Record<string, boolean>;
  onMarkCard: (cardId: string, status: "known" | "review", rating?: FsrsRating) => void;
  onRecordQuizResult: (questionId: string, isCorrect: boolean) => void;
  onAddStudyMinutes: (mins: number) => void;
  onClose: () => void;
}

type Phase = "intro" | "play" | "done";

export const DailyRun: React.FC<DailyRunProps> = ({
  flashcards,
  trapQuestions,
  studyHistory,
  quizHistory,
  onMarkCard,
  onRecordQuizResult,
  onAddStudyMinutes,
  onClose,
}) => {
  const reduce = useReducedMotion();
  useEffect(() => enterFocusMode(), []);
  const [phase, setPhase] = useState<Phase>("intro");
  const [runKey, setRunKey] = useState(0);
  // The queue is built once per run from the state at the start, so answers do not reshuffle it mid-run.
  const theme = useMemo(() => themeFor(), []);
  const bonusAvailable = !readDailyRun().themeBonusPaid;
  const [themeBonus, setThemeBonus] = useState(false);
  const queue = useMemo<RunItem[]>(
    () =>
      buildRunQueue(flashcards, studyHistory, quizHistory, trapQuestions, Date.now() + runKey, RUN_SIZE, {
        calibrating: isCalibrating(studyHistory, quizHistory),
        theme,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [runKey]
  );

  const [idx, setIdx] = useState(0);
  const [combo, setCombo] = useState(0);
  const [maxCombo, setMaxCombo] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  // Missed trap questions, so the end screen can offer a lab. Offering mid-run would end the run.
  const [missed, setMissed] = useState<TrickQuestion[]>([]);
  const [xpEarned, setXpEarned] = useState(0);
  const [pickedKey, setPickedKey] = useState<string | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [cardGraded, setCardGraded] = useState<null | boolean>(null);
  const [floatXp, setFloatXp] = useState<{ n: number; id: number } | null>(null);
  const [profileXp, setProfileXp] = useState(() => getGamificationProfile().xp);
  const [leveledTo, setLeveledTo] = useState<number | null>(null);
  const [runs, setRuns] = useState(0);
  const startRef = useRef(Date.now());
  const finishedRef = useRef(false);

  const item = queue[idx];
  const total = queue.length;
  const answered = item?.kind === "trap" ? pickedKey !== null : cardGraded !== null;
  const mult = comboMultiplier(combo);
  const xpBar = getXPForNextLevel(profileXp);

  const start = () => {
    startRef.current = Date.now();
    finishedRef.current = false;
    setIdx(0);
    setCombo(0);
    setMaxCombo(0);
    setCorrectCount(0);
    setMissed([]);
    setXpEarned(0);
    setThemeBonus(false);
    setPickedKey(null);
    setRevealed(false);
    setCardGraded(null);
    setLeveledTo(null);
    setFloatXp(null);
    setPhase("play");
    track("daily_run_started");
    playCue("tap");
  };

  const finishAnswer = useCallback(
    (correct: boolean) => {
      const nextCombo = correct ? combo + 1 : 0;
      setCombo(nextCombo);
      setMaxCombo((m) => Math.max(m, nextCombo));
      if (correct) setCorrectCount((c) => c + 1);
      const xp = xpForAnswer(correct, nextCombo);
      if (xp > 0) {
        const res = addXP(xp, "Daily Run");
        setProfileXp(res.newXP);
        setXpEarned((e) => e + xp);
        setFloatXp({ n: xp, id: Date.now() });
        if (res.leveledUp) {
          setLeveledTo(res.newLevel);
          window.setTimeout(() => playCue("levelUp"), 280);
        }
      }
      if (!correct) playCue("wrong");
      else if (nextCombo >= 3) playCue("combo", nextCombo);
      else playCue("correct");
    },
    [combo]
  );

  const pickTrap = (key: string) => {
    if (!item || item.kind !== "trap" || pickedKey) return;
    const correct = key === item.question.correctAnswer;
    setPickedKey(key);
    if (!correct) setMissed((m) => [...m, item.question]);
    onRecordQuizResult(item.question.id, correct);
    finishAnswer(correct);
  };

  const gradeCard = (known: boolean) => {
    if (!item || item.kind !== "card" || cardGraded !== null || !revealed) return;
    setCardGraded(known);
    onMarkCard(item.card.id, known ? "known" : "review", known ? "good" : "again");
    finishAnswer(known);
  };

  const next = useCallback(() => {
    if (idx + 1 >= total) {
      setPhase("done");
      return;
    }
    // Set, not add: a second tap on the button while it animates out must not skip a question.
    setIdx(idx + 1);
    setPickedKey(null);
    setRevealed(false);
    setCardGraded(null);
    setFloatXp(null);
    playCue("tap");
  }, [idx, total]);

  // Finish: record the run and the study minutes exactly once.
  useEffect(() => {
    if (phase !== "done" || finishedRef.current) return;
    finishedRef.current = true;
    const payBonus = !readDailyRun().themeBonusPaid && correctCount >= THEME_BONUS_MIN_CORRECT;
    if (payBonus) {
      const res = addXP(THEME_BONUS_XP, "Daily Theme");
      setProfileXp(res.newXP);
      setXpEarned((x) => x + THEME_BONUS_XP);
      setThemeBonus(true);
    }
    const rec = recordDailyRun(correctCount, total, payBonus);
    track("daily_run_completed", { correct: correctCount, total, stars: starsFor(correctCount, total), maxCombo });
    setRuns(rec.runsToday);
    onAddStudyMinutes(Math.max(1, Math.round((Date.now() - startRef.current) / 60000)));
    playCue("finish");
    const earned = starsFor(correctCount, total);
    const timers = Array.from({ length: earned }, (_, i) => window.setTimeout(() => playCue("star", i), 450 + i * 150));
    return () => timers.forEach((t) => window.clearTimeout(t));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  // Keyboard: A-D / 1-4 answer, Space/Enter reveal or continue, Esc closes.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === "Escape") return onClose();
      if (phase === "intro" && (e.key === "Enter" || e.key === " ")) {
        e.preventDefault();
        return start();
      }
      if (phase !== "play" || !item) return;
      if (item.kind === "trap") {
        const map: Record<string, string> = { a: "A", b: "B", c: "C", d: "D", "1": "A", "2": "B", "3": "C", "4": "D" };
        const k = map[e.key.toLowerCase()];
        if (k && !pickedKey) return pickTrap(k);
        if (pickedKey && (e.key === "Enter" || e.key === " ")) {
          e.preventDefault();
          next();
        }
      } else {
        if (!revealed && (e.key === " " || e.key === "Enter")) {
          e.preventDefault();
          setRevealed(true);
        } else if (revealed && cardGraded === null) {
          if (e.key === "1") gradeCard(false);
          if (e.key === "2") gradeCard(true);
        } else if (cardGraded !== null && (e.key === "Enter" || e.key === " ")) {
          e.preventDefault();
          next();
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, item, pickedKey, revealed, cardGraded, next]);

  const stars = starsFor(correctCount, total);
  const level = calculateLevel(profileXp);

  // Portal to body: an animated ancestor would otherwise trap position:fixed under the mobile tab bar.
  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Daily Run"
      className="fixed inset-0 z-[100] flex items-stretch justify-center bg-slate-950/80 backdrop-blur-sm"
    >
      <GoalConfettiBurst active={phase === "done" && stars >= 2} burstKey={runs} />
      <div className="relative w-full max-w-2xl flex flex-col bg-white dark:bg-slate-950 sm:my-6 sm:rounded-3xl sm:border border-slate-200 dark:border-slate-800 cm-elev-3 overflow-hidden">
        {/* Header: close, progress segments, combo */}
        <div className="flex items-center gap-3 px-4 pt-4 pb-3 safe-top">
          <button
            onClick={onClose}
            aria-label="Close Daily Run"
            className="w-10 h-10 shrink-0 rounded-full inline-flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cm-press cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
          <div className="flex-1 flex gap-1.5" aria-label={`Question ${Math.min(idx + 1, total)} of ${total}`} role="img">
            {Array.from({ length: total || RUN_SIZE }).map((_, i) => (
              <div key={i} className="h-2 flex-1 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                <motion.div
                  className="h-full bg-[#FF9900] rounded-full origin-left"
                  initial={false}
                  animate={{ scaleX: phase === "done" || (phase === "play" && (i < idx || (i === idx && answered))) ? 1 : 0 }}
                  transition={reduce ? { duration: 0.01 } : SPRING_SNAPPY}
                />
              </div>
            ))}
          </div>
          <SoundToggle className="w-10 h-10 shrink-0 rounded-full inline-flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 cm-press cursor-pointer" />
          <div
            className={`shrink-0 inline-flex items-center gap-1 px-3 h-10 rounded-full text-sm font-bold tabular-nums ${
              combo >= 3 ? "bg-orange-500/15 text-orange-600 dark:text-orange-300" : "bg-slate-100 dark:bg-slate-800 text-slate-500"
            }`}
            aria-live="polite"
          >
            <Flame className={`w-4 h-4 ${combo >= 3 ? "cm-flame text-orange-500" : ""}`} />
            <span>{combo}</span>
            {mult > 1 && <span className="text-xs">×{mult}</span>}
          </div>
        </div>

        {/* XP bar */}
        <div className="px-4 pb-2">
          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 dark:text-slate-400 tabular-nums mb-1">
            <span>Level {level}</span>
            <span>
              {xpBar.currentLevelXP}/{xpBar.maxLevelXP} XP
            </span>
          </div>
          <div className="h-2.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
            <motion.div
              className="h-full rounded-full bg-gradient-to-r from-amber-400 to-[#FF9900]"
              initial={false}
              animate={{ width: `${xpBar.percentage}%` }}
              transition={reduce ? { duration: 0.01 } : SPRING_SOFT}
            />
          </div>
        </div>

        <div className="relative flex-1 overflow-y-auto px-4 sm:px-8 py-4">
          <AnimatePresence mode="wait" initial={false}>
            {phase === "intro" && (
              <motion.div
                key="intro"
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -12 }}
                transition={reduce ? { duration: 0.01 } : SPRING_SOFT}
                className="h-full flex flex-col items-center justify-center text-center gap-5 py-10"
              >
                <div className="w-20 h-20 rounded-3xl bg-[#FF9900]/15 text-[#FF9900] inline-flex items-center justify-center cm-pop">
                  <Zap className="w-10 h-10" />
                </div>
                <div className="space-y-2 max-w-md">
                  <div className="text-xs font-bold uppercase tracking-wider text-[#FF9900]">Today: {theme.title}</div>
                  <h2 className="font-display text-3xl font-extrabold text-slate-900 dark:text-white">Daily Run</h2>
                  <p className="text-slate-600 dark:text-slate-300">
                    {theme.blurb} {total} questions, about 5 minutes. Chain correct answers to build a combo and multiply your XP.
                    {isCalibrating(studyHistory, quizHistory) ? " New questions come first until your pass forecast unlocks." : " Questions you missed before come first."}
                  </p>
                  {bonusAvailable && (
                    <p className="text-sm font-semibold text-emerald-600 dark:text-emerald-400">
                      Score {THEME_BONUS_MIN_CORRECT}+ today for a +{THEME_BONUS_XP} XP bonus (once per day).
                    </p>
                  )}
                </div>
                <ul className="text-sm text-slate-500 dark:text-slate-400 space-y-1">
                  <li>3 in a row: ×1.5 · 5 in a row: ×2 · 8 in a row: ×3</li>
                  <li>Keys: A–D to answer, Space to continue, Esc to leave</li>
                </ul>
                <button
                  onClick={start}
                  disabled={total === 0}
                  className="min-h-[52px] px-8 rounded-2xl bg-[#FF9900] hover:bg-amber-500 text-slate-950 font-extrabold text-base inline-flex items-center gap-2 cm-press cm-glow cursor-pointer disabled:opacity-50"
                >
                  Start run <ArrowRight className="w-5 h-5" />
                </button>
              </motion.div>
            )}

            {phase === "play" && item && (
              <motion.div
                key={`q-${idx}-${runKey}`}
                initial={reduce ? { opacity: 0 } : { opacity: 0, x: 40 }}
                animate={{ opacity: 1, x: 0 }}
                exit={reduce ? { opacity: 0 } : { opacity: 0, x: -40 }}
                transition={reduce ? { duration: 0.01 } : SPRING_SOFT}
                className="space-y-4"
              >
                <div className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  {item.kind === "trap" ? `Trap question · ${item.question.domainName}` : "Flashcard"} · {idx + 1}/{total}
                </div>

                {item.kind === "trap" ? (
                  <>
                    <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-white leading-snug">
                      {item.question.scenario}
                    </h2>
                    <div className="grid gap-2.5">
                      {item.question.options.map((opt) => {
                        const isCorrect = opt.key === item.question.correctAnswer;
                        const isPicked = pickedKey === opt.key;
                        const tone = !pickedKey
                          ? "border-slate-200 dark:border-slate-700 hover:border-[#FF9900] hover:bg-amber-50 dark:hover:bg-slate-900"
                          : isCorrect
                          ? "border-emerald-500 bg-emerald-500/10"
                          : isPicked
                          ? "border-rose-500 bg-rose-500/10 cm-shake"
                          : "border-slate-200 dark:border-slate-800 opacity-60";
                        return (
                          <button
                            key={opt.key}
                            onClick={() => pickTrap(opt.key)}
                            disabled={!!pickedKey}
                            className={`min-h-[56px] w-full text-left rounded-2xl border-2 px-4 py-3 flex items-start gap-3 cm-press cursor-pointer disabled:cursor-default ${tone}`}
                          >
                            <span className="w-7 h-7 shrink-0 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-extrabold inline-flex items-center justify-center text-slate-700 dark:text-slate-200">
                              {pickedKey && isCorrect ? <Check className="w-4 h-4 text-emerald-500" /> : opt.key}
                            </span>
                            <span className="text-sm sm:text-base text-slate-800 dark:text-slate-100">{opt.text}</span>
                          </button>
                        );
                      })}
                    </div>
                    {pickedKey && (
                      <motion.div
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        className="rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 text-sm text-slate-700 dark:text-slate-200 space-y-1.5"
                      >
                        <div className="font-bold">{pickedKey === item.question.correctAnswer ? "Correct" : "Not quite"}</div>
                        <p>{item.question.correctExplanation}</p>
                        {pickedKey !== item.question.correctAnswer && (
                          <p className="text-slate-500 dark:text-slate-400">
                            Why {pickedKey} is wrong: {item.question.distractorExplanations[pickedKey as "A" | "B" | "C" | "D"]}
                          </p>
                        )}
                      </motion.div>
                    )}
                  </>
                ) : (
                  <>
                    <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-white leading-snug">
                      {item.card.question}
                    </h2>
                    {!revealed ? (
                      <button
                        onClick={() => setRevealed(true)}
                        className="min-h-[56px] w-full rounded-2xl border-2 border-dashed border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-semibold cm-press cursor-pointer"
                      >
                        Tap to reveal the answer (Space)
                      </button>
                    ) : (
                      <motion.div
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        className="rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 space-y-2 text-slate-800 dark:text-slate-100"
                      >
                        <p className="text-base">{item.card.answer}</p>
                        {item.card.awsTip && <p className="text-sm text-slate-500 dark:text-slate-400">Tip: {item.card.awsTip}</p>}
                      </motion.div>
                    )}
                    {revealed && cardGraded === null && (
                      <div className="grid grid-cols-2 gap-3">
                        <button
                          onClick={() => gradeCard(false)}
                          className="min-h-[56px] rounded-2xl border-2 border-rose-400/60 text-rose-600 dark:text-rose-300 font-bold cm-press cursor-pointer"
                        >
                          Again (1)
                        </button>
                        <button
                          onClick={() => gradeCard(true)}
                          className="min-h-[56px] rounded-2xl bg-emerald-500 text-white font-bold cm-press cursor-pointer"
                        >
                          Got it (2)
                        </button>
                      </div>
                    )}
                  </>
                )}

                {answered && (
                  <button
                    onClick={next}
                    className="min-h-[52px] w-full rounded-2xl bg-[#FF9900] hover:bg-amber-500 text-slate-950 font-extrabold inline-flex items-center justify-center gap-2 cm-press cursor-pointer"
                  >
                    {idx + 1 >= total ? "Finish run" : "Next"} <ArrowRight className="w-5 h-5" />
                  </button>
                )}
              </motion.div>
            )}

            {phase === "done" && (
              <motion.div
                key="done"
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={reduce ? { duration: 0.01 } : SPRING_SOFT}
                className="min-h-full flex flex-col items-center justify-center text-center gap-5 py-6"
              >
                <div className="flex gap-2" aria-label={`${stars} of 3 stars`} role="img">
                  {[1, 2, 3].map((n) => (
                    <motion.div
                      key={n}
                      initial={reduce ? false : { scale: 0, rotate: -40 }}
                      animate={{ scale: 1, rotate: 0 }}
                      transition={reduce ? { duration: 0.01 } : { ...SPRING_REWARD, delay: 0.15 * n }}
                    >
                      <Star
                        className={`w-14 h-14 ${n <= stars ? "text-[#FF9900] fill-[#FF9900]" : "text-slate-300 dark:text-slate-700"}`}
                      />
                    </motion.div>
                  ))}
                </div>
                <h2 className="font-display text-3xl font-extrabold text-slate-900 dark:text-white">
                  {stars === 3 ? "Flawless run" : stars === 2 ? "Strong run" : stars === 1 ? "Run complete" : "Rough one. Run it back."}
                </h2>
                <div className="grid grid-cols-3 gap-3 w-full max-w-md">
                  {[
                    { label: "Correct", value: `${correctCount}/${total}` },
                    { label: "Best combo", value: `${maxCombo}` },
                    { label: "XP earned", value: `+${xpEarned}` },
                  ].map((s) => (
                    <div key={s.label} className="rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 py-3">
                      <div className="text-2xl font-extrabold tabular-nums text-slate-900 dark:text-white">{s.value}</div>
                      <div className="text-[11px] uppercase tracking-wide font-semibold text-slate-500">{s.label}</div>
                    </div>
                  ))}
                </div>
                {themeBonus && (
                  <div className="cm-pop inline-flex items-center gap-2 px-4 py-2 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 font-bold">
                    {theme.title} bonus: +{THEME_BONUS_XP} XP
                  </div>
                )}
                {Object.keys(quizHistory).length + Object.values(studyHistory).filter(Boolean).length < FORECAST_MIN_EVIDENCE && (
                  <p className="text-sm font-semibold text-sky-600 dark:text-sky-300">
                    {Object.keys(quizHistory).length + Object.values(studyHistory).filter(Boolean).length} of {FORECAST_MIN_EVIDENCE} different answers toward your pass forecast. Repeats do not count.
                  </p>
                )}
                {leveledTo && (
                  <div className="cm-pop inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#FF9900]/15 text-[#FF9900] font-bold">
                    <Sparkles className="w-4 h-4" /> Level up! You reached level {leveledTo}
                  </div>
                )}
                <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md">
                  Answers were saved to your readiness evidence. Missed trap questions become flashcards that come back sooner.
                </p>
                {missed
                  .filter((q) => proofFor(q.id))
                  .slice(0, 1)
                  .map((q) => (
                    <div key={q.id} className="w-full max-w-md">
                      <ProofOffer
                        questionKey={q.id}
                        scenario={q.scenario}
                        answer={q.options.find((o) => o.key === q.correctAnswer)?.text || ""}
                        from="simulator"
                        onOpen={onClose}
                      />
                    </div>
                  ))}
                <div className="flex flex-wrap justify-center gap-3">
                  <button
                    onClick={() => {
                      setRunKey((k) => k + 1);
                      setPhase("intro");
                    }}
                    className="min-h-[52px] px-6 rounded-2xl border-2 border-slate-200 dark:border-slate-700 font-bold text-slate-700 dark:text-slate-200 inline-flex items-center gap-2 cm-press cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" /> Another run
                  </button>
                  <button
                    onClick={onClose}
                    className="min-h-[52px] px-6 rounded-2xl bg-[#FF9900] text-slate-950 font-extrabold inline-flex items-center gap-2 cm-press cursor-pointer"
                  >
                    Back to Today
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Floating +XP */}
          <AnimatePresence>
            {phase === "play" && floatXp && (
              <motion.div
                key={floatXp.id}
                initial={{ opacity: 0, y: 10, scale: 0.8 }}
                animate={{ opacity: 1, y: -24, scale: 1 }}
                exit={{ opacity: 0 }}
                transition={reduce ? { duration: 0.01 } : SPRING_REWARD}
                className="pointer-events-none absolute right-6 top-2 px-3 py-1 rounded-full bg-emerald-500 text-white text-sm font-extrabold shadow-lg"
              >
                +{floatXp.n} XP
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>,
    document.body
  );
};
