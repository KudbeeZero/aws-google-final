import React, { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ArrowRight, Check, Sparkles, X, Zap } from "lucide-react";
import type { TrickQuestion } from "../types";
import { addXP } from "../services/gamificationService";
import { FORECAST_MIN_EVIDENCE } from "../services/readinessService";
import { SPRING_REWARD, SPRING_SOFT } from "../lib/motion";
import { playCue } from "../utils/sfx";
import { GoalConfettiBurst } from "./GoalConfettiBurst";
import { enterFocusMode } from "../lib/focusMode";
import { track } from "../lib/analytics";

export const FIRST_WIN_KEY = "cm_first_win_v1";

export const readFirstWinSeen = (): boolean => {
  try {
    return localStorage.getItem(FIRST_WIN_KEY) === "1";
  } catch {
    return false;
  }
};

const markFirstWinSeen = () => {
  try {
    localStorage.setItem(FIRST_WIN_KEY, "1");
  } catch {
    // convenience only: the card may show once more after a reload
  }
};

interface FirstWinCardProps {
  questions: TrickQuestion[];
  onAnswer: (questionId: string, correct: boolean) => void;
  onStartRun: () => void;
  onFinish: () => void;
}

/**
 * First 60 seconds (G6): one real exam question, no sign-up, instant feedback and XP.
 * The sign-in prompt and placement invite only appear after this card is finished.
 * A miss is handled kindly and still counts as evidence (and becomes a review card).
 */
export const FirstWinCard: React.FC<FirstWinCardProps> = ({ questions, onAnswer, onStartRun, onFinish }) => {
  const reduce = useReducedMotion();
  // The shortest scenario reads fastest, so the first interaction takes seconds.
  const question = useMemo(
    () => questions.slice().sort((a, b) => a.scenario.length - b.scenario.length)[0],
    [questions]
  );
  const [picked, setPicked] = useState<string | null>(null);
  useEffect(() => enterFocusMode(), []);
  if (!question) return null;

  const correct = picked === question.correctAnswer;

  const pick = (key: string) => {
    if (picked) return;
    setPicked(key);
    const ok = key === question.correctAnswer;
    onAnswer(question.id, ok);
    track("first_win_answered", { correct: ok });
    if (ok) addXP(10, "First win");
    playCue(ok ? "correct" : "wrong");
  };

  const done = (after: () => void) => {
    markFirstWinSeen();
    after();
    onFinish();
  };

  return (
    <section
      aria-label="Your first question"
      className="relative overflow-hidden rounded-3xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5 sm:p-7 cm-elev-2"
    >
      <GoalConfettiBurst active={!!picked && correct} burstKey={1} />
      {!picked && (
        <button
          type="button"
          onClick={() => done(() => {})}
          aria-label="Skip the first question"
          className="absolute top-2 right-2 min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      )}

      <div className="space-y-4 max-w-3xl">
        <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#FF9900]/15 text-[#FF9900]">
            <Zap className="w-3.5 h-3.5" /> Try one real exam question
          </span>
          <span className="text-slate-500 dark:text-slate-400">15 seconds · no sign-up</span>
        </div>

        <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-white leading-snug text-balance">
          {question.scenario}
        </h2>

        <div className="grid gap-2.5">
          {question.options.map((opt) => {
            const isCorrect = opt.key === question.correctAnswer;
            const isPicked = picked === opt.key;
            const tone = !picked
              ? "border-slate-200 dark:border-slate-700 hover:border-[#FF9900] hover:bg-amber-50 dark:hover:bg-slate-800"
              : isCorrect
              ? "border-emerald-500 bg-emerald-500/10"
              : isPicked
              ? "border-rose-500 bg-rose-500/10 cm-shake"
              : "border-slate-200 dark:border-slate-800 opacity-60";
            return (
              <button
                key={opt.key}
                type="button"
                onClick={() => pick(opt.key)}
                disabled={!!picked}
                className={`min-h-[52px] w-full text-left rounded-2xl border-2 px-4 py-3 flex items-start gap-3 cm-press cursor-pointer disabled:cursor-default ${tone}`}
              >
                <span className="w-7 h-7 shrink-0 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-extrabold inline-flex items-center justify-center text-slate-700 dark:text-slate-200">
                  {picked && isCorrect ? <Check className="w-4 h-4 text-emerald-500" /> : opt.key}
                </span>
                <span className="text-sm sm:text-base text-slate-800 dark:text-slate-100">{opt.text}</span>
              </button>
            );
          })}
        </div>

        <AnimatePresence>
          {picked && (
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={reduce ? { duration: 0.01 } : SPRING_SOFT}
              className="space-y-4"
            >
              <div className="flex flex-wrap items-center gap-3">
                {correct ? (
                  <motion.span
                    initial={reduce ? false : { scale: 0.5, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={reduce ? { duration: 0.01 } : SPRING_REWARD}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-500 text-white text-sm font-extrabold"
                  >
                    <Sparkles className="w-4 h-4" /> +10 XP · Correct
                  </motion.span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-slate-100 text-sm font-bold">
                    Good try. This is exactly how you learn it.
                  </span>
                )}
                <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                  1 of {FORECAST_MIN_EVIDENCE} answers toward your pass forecast
                </span>
              </div>

              <div className="rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-4 text-sm text-slate-700 dark:text-slate-200 space-y-1.5">
                <p>{question.correctExplanation}</p>
                {!correct && (
                  <p className="text-slate-500 dark:text-slate-400">
                    Why {picked} is wrong: {question.distractorExplanations[picked as "A" | "B" | "C" | "D"]}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => done(onStartRun)}
                  className="min-h-[52px] px-6 rounded-2xl bg-[#FF9900] hover:bg-amber-500 text-slate-950 font-extrabold inline-flex items-center gap-2 cm-press cm-glow cursor-pointer"
                >
                  Keep going: Daily Run <ArrowRight className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  onClick={() => done(() => {})}
                  className="min-h-[52px] px-5 rounded-2xl border-2 border-slate-200 dark:border-slate-700 font-bold text-slate-700 dark:text-slate-200 cm-press cursor-pointer"
                >
                  Continue
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </section>
  );
};
