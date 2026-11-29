import React, { useState, useEffect } from "react";
import { 
  Flame, 
  Target, 
  Plus, 
  Clock, 
  RotateCw, 
  CheckCircle2, 
  Sparkles,
  Sliders
} from "lucide-react";
import { triggerHaptic } from "../utils/haptics";

interface DailyGoalTrackerProps {
  dailyStudyGoal: number;
  todayStudyMinutes: number;
  onUpdateDailyGoal: (mins: number) => void;
  onAddStudyMinutes: (mins: number) => void;
  onResetStudyMinutes: () => void;
  onReplayCelebration?: () => void;
}

export const DailyGoalTracker: React.FC<DailyGoalTrackerProps> = ({
  dailyStudyGoal,
  todayStudyMinutes,
  onUpdateDailyGoal,
  onAddStudyMinutes,
  onResetStudyMinutes,
  onReplayCelebration
}) => {
  const [customGoal, setCustomGoal] = useState<string>(dailyStudyGoal.toString());
  const [customAddMins, setCustomAddMins] = useState<string>("10");
  const [confirmReset, setConfirmReset] = useState<boolean>(false);

  useEffect(() => {
    setCustomGoal(dailyStudyGoal.toString());
  }, [dailyStudyGoal]);

  const handleUpdateCustomGoal = (val: string) => {
    setCustomGoal(val);
    const parsed = parseInt(val, 10);
    if (!isNaN(parsed) && parsed > 0) {
      onUpdateDailyGoal(parsed);
    }
  };

  const handleAddCustomMinutes = () => {
    const parsed = parseInt(customAddMins, 10);
    if (!isNaN(parsed) && parsed > 0) {
      triggerHaptic("light");
      onAddStudyMinutes(parsed);
      setCustomAddMins("10");
    }
  };

  // Calculations
  const percentage = Math.min(100, Math.round((todayStudyMinutes / Math.max(1, dailyStudyGoal)) * 100));
  const isGoalAchieved = todayStudyMinutes >= dailyStudyGoal && dailyStudyGoal > 0;

  return (
    <div id="daily-study-goal-panel" className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs p-5 sm:p-6 space-y-5">
      
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-4 gap-3">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 bg-[#FF9900]/10 text-[#FF9900] rounded-xl flex items-center justify-center shrink-0">
            <Target className="w-5 h-5 text-[#FF9900]" />
          </div>
          <div>
            <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white tracking-tight">
              Daily Study Goal Tracker
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Set daily study targets and log active preparation time.
            </p>
          </div>
        </div>

        {/* Status metadata & replay celebration button */}
        <div className="flex items-center gap-2 self-start sm:self-auto">
          {isGoalAchieved ? (
            <>
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                <Flame className="w-4 h-4 text-emerald-500 shrink-0" />
                <span>Goal Reached</span>
              </span>
              {onReplayCelebration && (
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic("success");
                    onReplayCelebration();
                  }}
                  className="min-h-[38px] px-3 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Sparkles className="w-3.5 h-3.5 shrink-0" />
                  <span>Celebrate</span>
                </button>
              )}
            </>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700 dark:text-amber-400">
              <Clock className="w-4 h-4 text-amber-500 shrink-0" />
              <span>In Progress</span>
            </span>
          )}
        </div>
      </div>

      {/* Main Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6">
        
        {/* Progress Display: 7 Cols */}
        <div className="lg:col-span-7 flex flex-col justify-between space-y-4 bg-slate-50/70 dark:bg-slate-950/40 p-4 sm:p-5 rounded-xl border border-slate-100 dark:border-slate-800">
          <div className="space-y-1">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400 block">
              Today&apos;s Progress
            </span>
            <div className="flex items-baseline gap-2 tabular-nums">
              <span className="text-3xl sm:text-4xl font-extrabold text-slate-900 dark:text-white tracking-tight">
                {todayStudyMinutes}
              </span>
              <span className="text-sm text-slate-500 dark:text-slate-400 font-semibold">
                / {dailyStudyGoal} mins
              </span>
              <span className="text-xs font-bold text-slate-600 dark:text-slate-300 ml-auto font-mono">
                {percentage}%
              </span>
            </div>
          </div>

          {/* Progress Bar Container */}
          <div className="space-y-2">
            <div className="w-full bg-slate-200 dark:bg-slate-800 h-3.5 rounded-full overflow-hidden p-[2px]">
              <div 
                className={`h-full rounded-full transition-all duration-500 ease-out ${
                  isGoalAchieved
                    ? "bg-gradient-to-r from-emerald-500 to-teal-400"
                    : "bg-gradient-to-r from-amber-500 to-[#FF9900]"
                }`}
                style={{ width: `${percentage}%` }}
              />
            </div>
            <div className="flex justify-between text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              <span>0%</span>
              {!isGoalAchieved ? (
                <span>{dailyStudyGoal - todayStudyMinutes}m left</span>
              ) : (
                <span className="text-emerald-600 dark:text-emerald-400 font-semibold flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span>+{todayStudyMinutes - dailyStudyGoal}m bonus</span>
                </span>
              )}
              <span>100%</span>
            </div>
          </div>

          {/* Celebration / Motivational Block */}
          {isGoalAchieved ? (
            <div className="bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200/70 dark:border-emerald-800/60 p-3.5 rounded-xl flex items-start gap-3 text-emerald-800 dark:text-emerald-300 animate-fade-in">
              <Sparkles className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
              <div>
                <p className="text-xs font-bold leading-snug">
                  Daily study goal completed
                </p>
                <p className="text-xs text-emerald-700 dark:text-emerald-400 mt-0.5 leading-relaxed">
                  You hit today&apos;s target. Consistent daily recall is the fastest path to passing CLF-C02 with confidence.
                </p>
              </div>
            </div>
          ) : (
            <div className="bg-white/80 dark:bg-slate-900/60 border border-slate-200/60 dark:border-slate-800 p-3.5 rounded-xl text-slate-600 dark:text-slate-300 flex items-start gap-2.5">
              <Flame className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
              <p className="text-xs leading-relaxed">
                Complete active recall flashcards, finish a Smart Sprint, or tap a quick-add increment to reach today&apos;s target.
              </p>
            </div>
          )}
        </div>

        {/* Goal Settings & Manual Logs: 5 Cols */}
        <div className="lg:col-span-5 space-y-5 flex flex-col justify-between">
          
          {/* Target Setter */}
          <div className="space-y-2.5">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
              <Sliders className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span>Daily Target (minutes)</span>
            </span>
            
            {/* Quick Presets */}
            <div className="grid grid-cols-5 gap-1.5">
              {[15, 30, 45, 60, 90].map(mins => (
                <button
                  key={mins}
                  id={`goal-preset-${mins}`}
                  onClick={() => {
                    triggerHaptic("light");
                    onUpdateDailyGoal(mins);
                    setCustomGoal(mins.toString());
                  }}
                  className={`min-h-[44px] py-2 text-xs font-bold font-mono tabular-nums rounded-xl border transition-all cursor-pointer ${
                    dailyStudyGoal === mins 
                      ? "bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 border-slate-900 dark:border-amber-500" 
                      : "bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-750"
                  }`}
                >
                  {mins}m
                </button>
              ))}
            </div>

            {/* Custom Goal Input */}
            <div className="flex gap-2">
              <input 
                id="custom-goal-input"
                type="number"
                min="1"
                max="480"
                value={customGoal}
                onChange={(e) => handleUpdateCustomGoal(e.target.value)}
                className="flex-1 min-h-[44px] px-3 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 text-sm rounded-xl focus:outline-none focus:ring-2 focus:ring-[#FF9900]/50 tabular-nums"
                placeholder="Custom mins"
              />
              <span className="text-xs self-center text-slate-500 dark:text-slate-400 font-medium font-mono whitespace-nowrap">mins / day</span>
            </div>
          </div>

          {/* Quick Manual Log */}
          <div className="space-y-2.5 pt-3 border-t border-slate-100 dark:border-slate-800">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
              <Plus className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span>Log Study Time</span>
            </span>

            {/* Quick addition increments */}
            <div className="grid grid-cols-4 gap-1.5">
              {[5, 15, 30, 45].map(mins => (
                <button
                  key={mins}
                  id={`log-add-${mins}`}
                  onClick={() => {
                    triggerHaptic("light");
                    onAddStudyMinutes(mins);
                  }}
                  className="min-h-[44px] py-2 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold font-mono tabular-nums cursor-pointer transition-colors"
                >
                  +{mins}m
                </button>
              ))}
            </div>

            {/* Custom Add Minutes */}
            <div className="flex gap-2">
              <input 
                id="custom-add-minutes-input"
                type="number"
                min="1"
                max="180"
                value={customAddMins}
                onChange={(e) => setCustomAddMins(e.target.value)}
                className="flex-1 min-h-[44px] px-3 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 text-sm rounded-xl focus:outline-none focus:ring-2 focus:ring-[#FF9900]/50 tabular-nums"
                placeholder="Custom mins"
              />
              <button 
                id="log-add-custom-btn"
                onClick={handleAddCustomMinutes}
                className="min-h-[44px] px-4 py-2 bg-slate-900 dark:bg-amber-500 hover:bg-slate-800 dark:hover:bg-amber-600 text-white dark:text-slate-950 text-xs font-bold rounded-xl transition-colors cursor-pointer whitespace-nowrap"
              >
                Log Time
              </button>
            </div>
          </div>

          {/* Quick Stats Clear/Reset (Iframe-safe 2-tap confirm) */}
          <div className="flex justify-between items-center pt-2 text-xs text-slate-500 dark:text-slate-400">
            <span>Resets daily at midnight</span>
            {confirmReset ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic("medium");
                    onResetStudyMinutes();
                    setConfirmReset(false);
                  }}
                  className="min-h-[36px] px-2.5 py-1 rounded-lg bg-rose-600 text-white text-xs font-semibold cursor-pointer"
                >
                  Confirm
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="min-h-[36px] px-2 py-1 rounded-lg text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 text-xs font-medium cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                id="reset-study-minutes-btn"
                onClick={() => {
                  triggerHaptic("light");
                  setConfirmReset(true);
                  setTimeout(() => setConfirmReset(false), 5000);
                }}
                className="min-h-[36px] px-2 text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 transition-colors flex items-center gap-1.5 font-semibold cursor-pointer"
              >
                <RotateCw className="w-3.5 h-3.5 shrink-0" />
                <span>Reset Today</span>
              </button>
            )}
          </div>

        </div>

      </div>
    </div>
  );
};

