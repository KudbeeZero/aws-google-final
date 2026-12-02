import React, { useState } from "react";
import {
  ArrowRight,
  Calendar,
  CheckCircle2,
  Clock,
  Compass,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Target,
  X,
} from "lucide-react";
import {
  PLACEMENT_QUESTIONS,
  LearningPathProfile,
  getDefaultTargetExamDate,
} from "../services/learningPathService";
import { mintQuizTrapCardIfMissed } from "../services/fsrsService";
import { triggerHaptic } from "../utils/haptics";
import { addXP } from "../services/gamificationService";
import type { CertTrack } from "../types/workforce";

interface PlacementOnboardingCardProps {
  profile: LearningPathProfile;
  forceOpen?: boolean;
  onCloseForceOpen?: () => void;
  onCompletePlacement: (updates: {
    certTrack: CertTrack;
    dailyGoalMinutes: number;
    targetExamDate: string;
    placementScore: number;
    placementAnswers: number[];
    weakestDomainId: string;
    mintedRepairCount: number;
  }) => void;
  onDismiss?: () => void;
  onRecordPlacementAnswer?: (domainId: string, questionId: string, correct: boolean) => void;
}

export const PlacementOnboardingCard: React.FC<PlacementOnboardingCardProps> = ({
  profile,
  forceOpen = false,
  onCloseForceOpen,
  onCompletePlacement,
  onDismiss,
  onRecordPlacementAnswer,
}) => {
  const [stage, setStage] = useState<"invite" | "goal" | "quiz" | "result">(
    forceOpen ? "goal" : "invite"
  );
  const [selectedTrack, setSelectedTrack] = useState<CertTrack>(profile.certTrack || "CLF-C02");
  const [selectedMinutes, setSelectedMinutes] = useState<number>(profile.dailyGoalMinutes || 15);
  const [targetExamDate, setTargetExamDate] = useState<string>(
    profile.targetExamDate || getDefaultTargetExamDate(30)
  );
  const [questionIdx, setQuestionIdx] = useState<number>(0);
  const [answers, setAnswers] = useState<number[]>([]);
  const [currentChoice, setCurrentChoice] = useState<number | null>(null);
  const [mintedRepairCount, setMintedRepairCount] = useState<number>(0);

  const currentQuestion = PLACEMENT_QUESTIONS[questionIdx];

  const handleSelectOption = (idx: number) => {
    if (currentChoice !== null) return;
    setCurrentChoice(idx);
    const isCorrect = idx === currentQuestion.correctIndex;
    triggerHaptic(isCorrect ? "success" : "light");

    if (!isCorrect) {
      mintQuizTrapCardIfMissed({
        id: currentQuestion.id,
        domainId: currentQuestion.domainId,
        domainName: currentQuestion.domainLabel,
        question: currentQuestion.repairQuestion,
        answer: currentQuestion.repairAnswer,
        tip: currentQuestion.repairTip,
      });
      setMintedRepairCount((n) => n + 1);
    }

    onRecordPlacementAnswer?.(currentQuestion.domainId, currentQuestion.id, isCorrect);
    setAnswers((prev) => [...prev, idx]);
  };

  const handleAdvanceQuestion = () => {
    triggerHaptic("light");
    if (questionIdx + 1 < PLACEMENT_QUESTIONS.length) {
      setQuestionIdx((i) => i + 1);
      setCurrentChoice(null);
    } else {
      triggerHaptic("success");
      addXP(60, "Completed 60-Second Skill Placement");
      setStage("result");
    }
  };

  const finalizeCalibration = () => {
    const score = answers.filter(
      (choice, i) => choice === PLACEMENT_QUESTIONS[i]?.correctIndex
    ).length;

    // Identify weakest domain from missed placement answers
    const missedDomains = PLACEMENT_QUESTIONS.filter(
      (q, i) => answers[i] !== q.correctIndex
    ).map((q) => q.domainId);

    const weakestDomainId =
      missedDomains[0] ||
      (selectedTrack === "SAA-C03" ? "saa-secure" : "security-compliance");

    onCompletePlacement({
      certTrack: selectedTrack,
      dailyGoalMinutes: selectedMinutes,
      targetExamDate,
      placementScore: score,
      placementAnswers: answers,
      weakestDomainId,
      mintedRepairCount,
    });
    onCloseForceOpen?.();
  };

  if (stage === "invite" && !forceOpen) {
    return (
      <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-5 sm:p-7 shadow-xs">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-2 max-w-2xl">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-amber-600 dark:text-amber-400 font-semibold">
              <Compass className="w-4 h-4 shrink-0" />
              <span>60-Second Skill Placement</span>
              <span aria-hidden="true" className="hidden sm:inline">·</span>
              <span className="w-full sm:w-auto text-slate-500 dark:text-slate-400 font-normal">
                Calibrates Pass Forecast & Daily Path
              </span>
            </div>

            <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight text-balance">
              Know exactly where you stand before your first study session
            </h2>

            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              Answer 5 fast domain checks and set your target exam date. We&apos;ll calculate your scaled AWS Pass Forecast, seed your Spaced-Repetition Review Queue, and build today&apos;s 4-step path.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              onClick={() => {
                triggerHaptic("medium");
                setStage("goal");
              }}
              className="min-h-[46px] px-5 py-2.5 rounded-2xl bg-[#FF9900] hover:bg-amber-500 text-slate-950 font-bold text-sm inline-flex items-center gap-2 transition-colors shadow-sm cursor-pointer whitespace-nowrap"
            >
              <span>Start 60s Placement</span>
              <ArrowRight className="w-4 h-4" />
            </button>

            {onDismiss && (
              <button
                onClick={() => {
                  triggerHaptic("light");
                  onDismiss();
                }}
                className="min-h-[46px] px-4 py-2.5 rounded-2xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-medium transition-colors cursor-pointer whitespace-nowrap"
              >
                Skip for now
              </button>
            )}
          </div>
        </div>
      </section>
    );
  }

  if (stage === "goal") {
    return (
      <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-5 sm:p-7 shadow-xs space-y-6 animate-fade-in">
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-4">
          <div className="space-y-1">
            <div className="text-xs font-semibold text-amber-600 dark:text-amber-400 flex items-center gap-2">
              <span>Step 1 of 2</span>
              <span aria-hidden="true">·</span>
              <span className="text-slate-500 dark:text-slate-400 font-normal">
                Exam Goal & Daily Rhythm
              </span>
            </div>
            <h2 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight text-balance">
              Set your target certification and daily pace
            </h2>
          </div>

          {(forceOpen || onDismiss) && (
            <button
              onClick={() => {
                if (forceOpen) {
                  onCloseForceOpen?.();
                } else {
                  setStage("invite");
                }
              }}
              className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              aria-label="Close placement setup"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {/* Cert Track */}
          <div className="space-y-2.5">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-[#FF9900]" />
              <span>Certification Track</span>
            </label>
            <div className="grid grid-cols-1 gap-2">
              {[
                { id: "CLF-C02" as const, title: "Cloud Practitioner", sub: "CLF-C02 · 700 Pass" },
                { id: "SAA-C03" as const, title: "Solutions Architect", sub: "SAA-C03 · 720 Pass" },
              ].map((t) => {
                const active = selectedTrack === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      triggerHaptic("light");
                      setSelectedTrack(t.id);
                    }}
                    className={`min-h-[52px] p-3 rounded-2xl border text-left transition-colors cursor-pointer ${
                      active
                        ? "border-[#FF9900] bg-amber-500/10 text-slate-900 dark:text-white"
                        : "border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60 text-slate-700 dark:text-slate-300"
                    }`}
                  >
                    <div className="text-sm font-bold">{t.title}</div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">{t.sub}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Daily Commitment */}
          <div className="space-y-2.5">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
              <Clock className="w-4 h-4 text-[#FF9900]" />
              <span>Daily Focus Target</span>
            </label>
            <div className="grid grid-cols-1 gap-2">
              {[
                { mins: 5, label: "5 min / day", desc: "Commute review burst" },
                { mins: 15, label: "15 min / day", desc: "Balanced pass cadence" },
                { mins: 30, label: "30 min / day", desc: "Accelerated sprint" },
              ].map((opt) => {
                const active = selectedMinutes === opt.mins;
                return (
                  <button
                    key={opt.mins}
                    type="button"
                    onClick={() => {
                      triggerHaptic("light");
                      setSelectedMinutes(opt.mins);
                    }}
                    className={`min-h-[46px] px-3.5 py-2.5 rounded-2xl border text-left flex items-center justify-between transition-colors cursor-pointer ${
                      active
                        ? "border-[#FF9900] bg-amber-500/10 text-slate-900 dark:text-white"
                        : "border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60 text-slate-700 dark:text-slate-300"
                    }`}
                  >
                    <span className="text-sm font-bold tabular-nums">{opt.label}</span>
                    <span className="text-xs text-slate-500 dark:text-slate-400">{opt.desc}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Target Exam Date */}
          <div className="space-y-2.5">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
              <Calendar className="w-4 h-4 text-[#FF9900]" />
              <span>Target Exam Date</span>
            </label>
            <div className="grid grid-cols-3 gap-2">
              {[
                { days: 14, label: "2 wks" },
                { days: 30, label: "30 days" },
                { days: 60, label: "60 days" },
              ].map((preset) => {
                const presetDate = getDefaultTargetExamDate(preset.days);
                const active = targetExamDate === presetDate;
                return (
                  <button
                    key={preset.days}
                    type="button"
                    onClick={() => {
                      triggerHaptic("light");
                      setTargetExamDate(presetDate);
                    }}
                    className={`min-h-[44px] px-2 py-2 rounded-xl border text-xs font-semibold transition-colors cursor-pointer tabular-nums ${
                      active
                        ? "border-[#FF9900] bg-amber-500/10 text-amber-700 dark:text-amber-300"
                        : "border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60"
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
            <input
              type="date"
              value={targetExamDate}
              onChange={(e) => setTargetExamDate(e.target.value)}
              className="w-full min-h-[46px] px-3.5 py-2 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-white font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-[#FF9900]"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Next: 5 quick diagnostic questions (~45 seconds)
          </span>
          <button
            onClick={() => {
              triggerHaptic("medium");
              setQuestionIdx(0);
              setAnswers([]);
              setCurrentChoice(null);
              setMintedRepairCount(0);
              setStage("quiz");
            }}
            className="min-h-[46px] px-5 py-2.5 rounded-2xl bg-[#FF9900] hover:bg-amber-500 text-slate-950 font-bold text-sm inline-flex items-center gap-2 transition-colors cursor-pointer"
          >
            <span>Begin 5-Question Check</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </section>
    );
  }

  if (stage === "quiz" && currentQuestion) {
    const progressPct = Math.round(((questionIdx + 1) / PLACEMENT_QUESTIONS.length) * 100);
    const isAnswered = currentChoice !== null;

    return (
      <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-5 sm:p-7 shadow-xs space-y-5 animate-fade-in">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            <span className="font-semibold text-amber-600 dark:text-amber-400">
              Question {questionIdx + 1} of {PLACEMENT_QUESTIONS.length}
            </span>
            <span aria-hidden="true">·</span>
            <span>{currentQuestion.domainLabel}</span>
          </div>

          <button
            onClick={() => setStage("goal")}
            className="min-h-[36px] px-3 py-1 rounded-xl text-xs font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white cursor-pointer"
          >
            Back
          </button>
        </div>

        <div className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
          <div
            className="h-full bg-[#FF9900] rounded-full transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white leading-snug text-balance">
          {currentQuestion.prompt}
        </h3>

        <div className="grid grid-cols-1 gap-2.5">
          {currentQuestion.options.map((opt, idx) => {
            const isCorrectOpt = idx === currentQuestion.correctIndex;
            const isUserChoice = idx === currentChoice;
            let rowClass =
              "border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/60 hover:border-[#FF9900] text-slate-800 dark:text-slate-200";

            if (isAnswered) {
              if (isCorrectOpt) {
                rowClass =
                  "border-emerald-500/60 bg-emerald-500/10 text-emerald-900 dark:text-emerald-200 font-semibold";
              } else if (isUserChoice) {
                rowClass =
                  "border-rose-500/60 bg-rose-500/10 text-rose-900 dark:text-rose-200";
              } else {
                rowClass =
                  "border-slate-100 dark:border-slate-800/60 opacity-55 text-slate-500";
              }
            }

            return (
              <button
                key={idx}
                disabled={isAnswered}
                onClick={() => handleSelectOption(idx)}
                className={`min-h-[48px] w-full px-4 py-3 rounded-2xl border text-left text-sm flex items-center justify-between gap-3 transition-colors cursor-pointer ${rowClass}`}
              >
                <span>{opt}</span>
                {isAnswered && isCorrectOpt && (
                  <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 shrink-0 inline-flex items-center gap-1">
                    <CheckCircle2 className="w-4 h-4" /> Correct
                  </span>
                )}
                {isAnswered && !isCorrectOpt && isUserChoice && (
                  <span className="text-xs font-semibold text-rose-600 dark:text-rose-400 shrink-0">
                    Queued to FSRS
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {isAnswered && (
          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200/70 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4 animate-fade-in">
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {currentQuestion.explanation}
            </p>
            <button
              onClick={handleAdvanceQuestion}
              className="min-h-[44px] px-5 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-950 text-sm font-bold inline-flex items-center justify-center gap-2 shrink-0 cursor-pointer hover:opacity-90 transition-opacity"
            >
              <span>
                {questionIdx + 1 < PLACEMENT_QUESTIONS.length
                  ? "Next Question"
                  : "See My Forecast"}
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        )}
      </section>
    );
  }

  // Stage === "result"
  const score = answers.filter(
    (choice, i) => choice === PLACEMENT_QUESTIONS[i]?.correctIndex
  ).length;
  const baselineScaled = Math.round(480 + (score / PLACEMENT_QUESTIONS.length) * 320);

  return (
    <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-6 sm:p-8 shadow-xs space-y-6 animate-fade-in">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="space-y-2 max-w-xl">
          <div className="flex items-center gap-2 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
            <Sparkles className="w-4 h-4" />
            <span>Placement Calibrated</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{selectedTrack} · {selectedMinutes} min/day</span>
          </div>
          <h2 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight text-balance">
            Your Day-1 Guided Mastery Path is ready
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            You scored <span className="font-bold tabular-nums">{score}/{PLACEMENT_QUESTIONS.length}</span> on the placement check (+60 XP).
            {mintedRepairCount > 0
              ? ` We automatically added ${mintedRepairCount} targeted repair card${mintedRepairCount > 1 ? "s" : ""} to your Smart Review Queue.`
              : " All core foundations passed—your path starts with high-leverage scenario polish."}
          </p>
        </div>

        <div className="rounded-2xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200/70 dark:border-slate-800 px-5 py-4 text-center shrink-0 min-w-[190px]">
          <div className="text-xs text-slate-500 dark:text-slate-400">Initial Forecast</div>
          <div className="text-3xl font-extrabold font-mono text-slate-900 dark:text-white tabular-nums mt-0.5">
            {baselineScaled}
            <span className="text-sm font-medium text-slate-400"> / 1000</span>
          </div>
          <div className="text-xs font-semibold text-amber-600 dark:text-amber-400 mt-1 tabular-nums">
            Target: {selectedTrack === "SAA-C03" ? 720 : 700} to Pass
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-slate-100 dark:border-slate-800">
        <button
          onClick={() => {
            setStage("goal");
            setQuestionIdx(0);
            setAnswers([]);
            setCurrentChoice(null);
          }}
          className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 inline-flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Retake Check</span>
        </button>

        <button
          onClick={finalizeCalibration}
          className="min-h-[48px] px-6 py-2.5 rounded-2xl bg-[#FF9900] hover:bg-amber-500 text-slate-950 font-bold text-sm inline-flex items-center gap-2 transition-colors shadow-sm cursor-pointer"
        >
          <Target className="w-4 h-4" />
          <span>Launch Today&apos;s Guided Path</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </section>
  );
};
