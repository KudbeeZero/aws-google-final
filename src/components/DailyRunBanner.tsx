import React, { useEffect, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { ArrowRight, Flame, Zap } from "lucide-react";
import { getGamificationProfile, getXPForNextLevel, subscribeGamification } from "../services/gamificationService";
import { readDailyRun, themeFor, tomorrowsTheme } from "../services/dailyRun";
import { SPRING_SOFT } from "../lib/motion";
import { triggerHaptic } from "../utils/haptics";

interface DailyRunBannerProps {
  streak: number;
  onStart: () => void;
  /** Changes when a run opens or closes so today's status refreshes. */
  runOpen?: boolean;
}

/** The big arcade button on Today: level, XP bar, streak, and today's run status. */
export const DailyRunBanner: React.FC<DailyRunBannerProps> = ({ streak, onStart, runOpen }) => {
  const reduce = useReducedMotion();
  const [xp, setXp] = useState(() => getGamificationProfile().xp);
  const [record, setRecord] = useState(() => readDailyRun());

  // Deferred: addXP can be called from inside another component's render path, so never set state synchronously here.
  useEffect(() => subscribeGamification((p) => queueMicrotask(() => setXp(p.xp))), []);
  // Refresh today's run status when a run opens or closes.
  useEffect(() => setRecord(readDailyRun()), [runOpen]);

  const bar = getXPForNextLevel(xp);
  const level = Math.floor(xp / 500) + 1;
  const done = record.runsToday > 0;
  const theme = themeFor();
  const tomorrow = tomorrowsTheme();

  return (
    <section
      aria-label="Daily Run"
      className="relative overflow-hidden rounded-3xl p-5 sm:p-6 bg-gradient-to-br from-slate-900 via-slate-900 to-slate-800 border border-slate-700/60 cm-elev-2 text-white"
    >
      <div aria-hidden="true" className="absolute -right-10 -top-10 w-56 h-56 rounded-full bg-[#FF9900]/20 blur-3xl" />
      <div className="relative flex flex-col sm:flex-row sm:items-center gap-5">
        <div className="flex-1 min-w-0 space-y-3">
          <div className="flex flex-wrap items-center gap-3 text-xs font-bold">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/10">
              <Zap className="w-3.5 h-3.5 text-[#FF9900]" /> Level {level}
            </span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/10 tabular-nums">
              <Flame className={`w-3.5 h-3.5 text-orange-400 ${streak >= 3 ? "cm-flame" : ""}`} /> {streak}-day streak
            </span>
            {done && (
              <span className="px-2.5 py-1 rounded-full bg-emerald-500/20 text-emerald-300 tabular-nums">
                Today: {record.bestCorrect}/{record.lastTotal || 10} best · {record.runsToday} run{record.runsToday === 1 ? "" : "s"}
              </span>
            )}
          </div>
          <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight">
            {done ? "Beat your best run" : `Today: ${theme.title}`}
          </h2>
          <p className="text-sm text-slate-300">
            {theme.blurb} 10 questions · about 5 minutes. <span className="text-slate-400">Tomorrow: {tomorrow.title}.</span>
          </p>
          <div className="max-w-sm">
            <div className="h-2 rounded-full bg-white/10 overflow-hidden">
              <motion.div
                className="h-full rounded-full bg-gradient-to-r from-amber-400 to-[#FF9900]"
                initial={false}
                animate={{ width: `${bar.percentage}%` }}
                transition={reduce ? { duration: 0.01 } : SPRING_SOFT}
              />
            </div>
            <div className="mt-1 text-[11px] text-slate-400 tabular-nums">
              {bar.currentLevelXP}/{bar.maxLevelXP} XP to level {level + 1}
            </div>
          </div>
        </div>
        <button
          onClick={() => {
            triggerHaptic("medium");
            onStart();
          }}
          className="min-h-[56px] px-7 rounded-2xl bg-[#FF9900] hover:bg-amber-500 text-slate-950 font-extrabold text-base inline-flex items-center justify-center gap-2 cm-press cm-glow cursor-pointer shrink-0"
        >
          {done ? "Run again" : "Start Daily Run"} <ArrowRight className="w-5 h-5" />
        </button>
      </div>
    </section>
  );
};
