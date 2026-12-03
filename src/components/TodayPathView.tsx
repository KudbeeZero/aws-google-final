import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  Bot,
  Building2,
  Calendar,
  CheckCircle2,
  ChevronRight,
  Clock,
  Compass,
  Flame,
  Headphones,
  Layers,
  Play,
  Plus,
  RotateCcw,
  Sparkles,
  Target,
} from "lucide-react";
import { DomainData, Flashcard } from "../types";
import { ExamConfidenceReport, FORECAST_MIN_EVIDENCE } from "../services/readinessService";
import { getFsrsSummaryMetrics } from "../services/fsrsService";
import {
  DailyPathStep,
  LearningPathProfile,
  buildDailyGuidedPath,
  calculatePassForecast,
} from "../services/learningPathService";
import { buildAdaptiveBlueprintPlaylist } from "../data/blueprintChapters";
import { useAgentWorkforce } from "../contexts/AgentWorkforceContext";
import { useAudioLesson } from "../contexts/AudioLessonContext";
import { PlacementOnboardingCard } from "./PlacementOnboardingCard";
import { GuestSavePrompt } from "./GuestSavePrompt";
import { DailyRun } from "./DailyRun";
import { FirstWinCard, readFirstWinSeen } from "./FirstWinCard";
import { shouldOfferFirstWin } from "../lib/firstWin";
import { DailyRunBanner } from "./DailyRunBanner";
import { LabsSpotlight } from "./LabsSpotlight";
const BossFight = React.lazy(() => import("./BossFight").then((m) => ({ default: m.BossFight })));
import { trickQuestions } from "../data";
import { DailySmartSprint } from "./DailySmartSprint";
import { triggerHaptic } from "../utils/haptics";
import type { CertTrack } from "../types/workforce";
import type { FsrsRating, ProfessorDrillIntent } from "../types/studyLoop";

interface TodayPathViewProps {
  profile: LearningPathProfile;
  readinessReport: ExamConfidenceReport;
  domains: DomainData[];
  flashcards: Flashcard[];
  studyHistory: Record<string, "known" | "review" | null>;
  todayStudyMinutes: number;
  dailyStudyGoal: number;
  streak: number;
  onCompletePlacement: (updates: {
    certTrack: CertTrack;
    dailyGoalMinutes: number;
    targetExamDate: string;
    placementScore: number;
    placementAnswers: number[];
    weakestDomainId: string;
    mintedRepairCount: number;
  }) => void;
  onDismissOnboarding: () => void;
  onToggleDailyStep: (stepId: string) => void;
  onLaunchDailyStep: (step: DailyPathStep) => void;
  onMarkCard: (cardId: string, status: "known" | "review", rating?: FsrsRating) => void;
  onAddStudyMinutes: (mins: number) => void;
  onNavigateToTab: (tab: string) => void;
  onOpenConfidenceHub: () => void;
  onLaunchProfessorDrill: (intent: Omit<ProfessorDrillIntent, "id" | "createdAt">) => void;
  onRecordPlacementAnswer?: (domainId: string, questionId: string, correct: boolean) => void;
  quizHistory: Record<string, boolean>;
  onRecordQuizResult: (questionId: string, isCorrect: boolean) => void;
  /** True until saved progress has loaded; the forecast area shows placeholders instead of "Calibrating". */
  progressLoading?: boolean;
}

export const TodayPathView: React.FC<TodayPathViewProps> = ({
  profile,
  readinessReport,
  domains,
  flashcards,
  studyHistory,
  todayStudyMinutes,
  dailyStudyGoal,
  streak,
  onCompletePlacement,
  onDismissOnboarding,
  onToggleDailyStep,
  onLaunchDailyStep,
  onMarkCard,
  onAddStudyMinutes,
  onNavigateToTab,
  onOpenConfidenceHub,
  onLaunchProfessorDrill,
  onRecordPlacementAnswer,
  quizHistory,
  onRecordQuizResult,
  progressLoading = false,
}) => {
  const [showCalibrationModal, setShowCalibrationModal] = useState(false);
  const [showSprintDrawer, setShowSprintDrawer] = useState(false);
  const [showDailyRun, setShowDailyRun] = useState(false);
  const [showBoss, setShowBoss] = useState(false);
  // First 60 seconds: a brand-new learner answers one real question before anything asks for sign-up.
  const [firstWinActive, setFirstWinActive] = useState(false);
  // Set once the learner answers it, so the explanation stays on screen until they move on.
  const firstWinAnsweredRef = useRef(false);
  const offerFirstWin = shouldOfferFirstWin({
    loading: progressLoading,
    seenOnThisDevice: readFirstWinSeen(),
    evidencePoints: readinessReport.evidencePoints,
    quizHistory,
    studyHistory,
    placementCompleted: profile.placementCompleted,
    dismissedOnboarding: profile.dismissedOnboarding,
  });
  useEffect(() => {
    // Also turns the card off when an established account finishes loading (for example signing in from a guest screen).
    if (offerFirstWin) setFirstWinActive(true);
    else if (!firstWinAnsweredRef.current) setFirstWinActive(false);
  }, [offerFirstWin]);
  const { memory: workforceMemory } = useAgentWorkforce();
  const { playQueue } = useAudioLesson();

  const fsrsMetrics = useMemo(
    () => getFsrsSummaryMetrics(flashcards, studyHistory),
    [flashcards, studyHistory]
  );

  const adaptivePlaylist = useMemo(() => {
    let completedBpIds: string[] = [];
    let listenedBpIds: string[] = [];
    try {
      const raw = localStorage.getItem("aws_clf_c02_blueprint_lesson_v1");
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed?.completedIds)) completedBpIds = parsed.completedIds;
        if (Array.isArray(parsed?.listenedLessonIds)) listenedBpIds = parsed.listenedLessonIds;
      }
    } catch {}
    return buildAdaptiveBlueprintPlaylist({
      readinessReport,
      weakConcepts: workforceMemory?.weakConcepts || [],
      completedIds: completedBpIds,
      listenedLessonIds: listenedBpIds,
    });
  }, [readinessReport, workforceMemory?.weakConcepts]);

  const dailySteps = useMemo(
    () => buildDailyGuidedPath(profile, readinessReport, fsrsMetrics, adaptivePlaylist.chapters),
    [profile, readinessReport, fsrsMetrics, adaptivePlaylist]
  );

  const passForecast = useMemo(
    () => calculatePassForecast(readinessReport, profile),
    [readinessReport, profile]
  );

  const completedStepsCount = dailySteps.filter((s) => s.completed).length;
  const nextActiveStep = dailySteps.find((s) => !s.completed) || dailySteps[0];

  const goalPct = Math.min(100, Math.round((todayStudyMinutes / Math.max(1, dailyStudyGoal)) * 100));
  const ringRadius = 34;
  const ringCircumference = 2 * Math.PI * ringRadius;
  // Until there is enough evidence the forecast is not shown: a score from a handful of answers misleads.
  const forecastReady = readinessReport.forecastReady;
  const answersToUnlock = Math.max(0, FORECAST_MIN_EVIDENCE - readinessReport.evidencePoints);
  const ringFraction = forecastReady
    ? readinessReport.readinessScore / 100
    : Math.min(1, readinessReport.evidencePoints / FORECAST_MIN_EVIDENCE);
  const forecastDashOffset = ringCircumference - ringFraction * ringCircumference;

  const statusToneClass =
    passForecast.statusTone === "ready"
      ? "text-emerald-600 dark:text-emerald-400"
      : passForecast.statusTone === "near"
      ? "text-amber-600 dark:text-amber-400"
      : "text-rose-600 dark:text-rose-400";

  return (
    <div className="space-y-6">
      {firstWinActive && (
        <FirstWinCard
          questions={trickQuestions}
          onAnswer={(id, correct) => {
            firstWinAnsweredRef.current = true;
            onRecordQuizResult(id, correct);
          }}
          onStartRun={() => setShowDailyRun(true)}
          onFinish={() => {
            firstWinAnsweredRef.current = false;
            setFirstWinActive(false);
          }}
        />
      )}

      {/* 1. Non-blocking 60-Second Skill Placement Onboarding (after the first win) */}
      {!firstWinActive && ((!profile.placementCompleted && !profile.dismissedOnboarding) || showCalibrationModal) && (
        <PlacementOnboardingCard
          profile={profile}
          forceOpen={showCalibrationModal}
          onCloseForceOpen={() => setShowCalibrationModal(false)}
          onCompletePlacement={onCompletePlacement}
          onDismiss={onDismissOnboarding}
          onRecordPlacementAnswer={onRecordPlacementAnswer}
        />
      )}

      {/* Guest nudge: back up progress by signing in (hidden once signed in or dismissed) */}
      {!firstWinActive && <GuestSavePrompt />}

      {/* Daily Run: the one-tap core loop */}
      <DailyRunBanner streak={streak} runOpen={showDailyRun} onStart={() => setShowDailyRun(true)} />

      <LabsSpotlight onOpen={() => onNavigateToTab("labs")} />
      {showDailyRun && (
        <DailyRun
          flashcards={flashcards}
          trapQuestions={trickQuestions}
          studyHistory={studyHistory}
          quizHistory={quizHistory}
          onMarkCard={onMarkCard}
          onRecordQuizResult={onRecordQuizResult}
          onAddStudyMinutes={onAddStudyMinutes}
          onClose={() => setShowDailyRun(false)}
        />
      )}

      <button
        onClick={() => setShowBoss(true)}
        className="w-full min-h-[56px] rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-5 py-3 flex items-center justify-between gap-3 text-left cm-press cursor-pointer"
      >
        <span>
          <span className="block font-display font-extrabold text-slate-900 dark:text-white">Boss Fights</span>
          <span className="block text-xs text-slate-500 dark:text-slate-400">One boss per exam domain. Correct answers are your only weapon.</span>
        </span>
        <span className="text-sm font-bold text-[#FF9900] shrink-0">Fight</span>
      </button>
      {showBoss && (
        <React.Suspense fallback={null}>
          <BossFight
            trapQuestions={trickQuestions}
            quizHistory={quizHistory}
            onRecordQuizResult={onRecordQuizResult}
            onAddStudyMinutes={onAddStudyMinutes}
            onClose={() => setShowBoss(false)}
          />
        </React.Suspense>
      )}

      {/* 2. Pass Forecast Hero Card (Single Focal Visual Anchor) */}
      <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-6 sm:p-8 shadow-xs space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2.5 max-w-2xl">
            <div className="flex flex-wrap items-center gap-x-3 sm:gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              <span className={`font-bold ${forecastReady ? statusToneClass : "text-sky-600 dark:text-sky-400"}`}>
                {progressLoading ? "● LOADING YOUR PROGRESS" : forecastReady ? passForecast.statusText : "● CALIBRATING"}
              </span>
              <span aria-hidden="true" className="hidden sm:inline">·</span>
              <span>{profile.certTrack} Pass Forecast</span>
              {passForecast.daysUntilExam !== null && (
                <>
                  <span aria-hidden="true" className="hidden sm:inline">·</span>
                  <span className="inline-flex items-center gap-1">
                    <Calendar className="w-3.5 h-3.5 text-[#FF9900]" />
                    {passForecast.daysUntilExam}d to exam
                  </span>
                </>
              )}
              <span aria-hidden="true" className="hidden sm:inline">·</span>
              <span>{progressLoading ? "—" : forecastReady ? `${passForecast.passProbability}% pass odds` : `${Math.min(readinessReport.evidencePoints, FORECAST_MIN_EVIDENCE)} of ${FORECAST_MIN_EVIDENCE} answers to unlock`}</span>
            </div>

            <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white tracking-tight text-balance">
              {completedStepsCount === dailySteps.length
                ? "Today's Guided Mastery Path is complete"
                : `${dailySteps.length - completedStepsCount} focused step${
                    dailySteps.length - completedStepsCount === 1 ? "" : "s"
                  } left to hit your ${dailyStudyGoal}-minute goal`}
            </h1>

            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {progressLoading
                ? "Loading your saved progress so the forecast reflects everything you have done."
                : forecastReady
                ? `${passForecast.headline}. Your adaptive path adjusts automatically after every flashcard, blueprint lesson, and simulator check.`
                : `Your pass forecast unlocks after ${answersToUnlock} more different card${answersToUnlock === 1 ? "" : "s"} or question${answersToUnlock === 1 ? "" : "s"} (repeating one you already answered does not count), so the score you see reflects real evidence. The 60-second placement check gets you most of the way there.`}
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                onClick={() => {
                  triggerHaptic("medium");
                  if (nextActiveStep.targetTab === "tutor") {
                    onLaunchProfessorDrill({
                      sourceTab: "today-path",
                      domainId: nextActiveStep.targetDomainId,
                      topic: nextActiveStep.title,
                      prompt: `Run a 2-minute Socratic voice checkpoint on my weakest area (${readinessReport.weakestPillar?.name || "AWS Security"}) and test my reasoning.`,
                    });
                    onToggleDailyStep("step-socratic-check");
                  } else {
                    onLaunchDailyStep(nextActiveStep);
                  }
                }}
                className="min-h-[48px] px-5 py-2.5 rounded-2xl bg-[#FF9900] hover:bg-amber-500 text-slate-950 font-bold text-sm inline-flex items-center gap-2 transition-colors shadow-sm cursor-pointer"
              >
                <Play className="w-4 h-4 fill-slate-950" />
                <span>
                  {completedStepsCount === 0
                    ? `Start Step 1: ${nextActiveStep.title}`
                    : completedStepsCount < dailySteps.length
                    ? `Continue Step ${nextActiveStep.order}: ${nextActiveStep.title}`
                    : "Review Smart Queue"}
                </span>
                <ArrowRight className="w-4 h-4" />
              </button>

              <button
                onClick={() => {
                  triggerHaptic("light");
                  setShowCalibrationModal(true);
                }}
                className="min-h-[48px] px-4 py-2.5 rounded-2xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer"
              >
                <Compass className="w-4 h-4 text-[#FF9900]" />
                <span>{profile.placementCompleted ? "Recalibrate 60s Check" : "60s Placement"}</span>
              </button>
            </div>
          </div>

          {/* Scaled Score Ring Summary */}
          <button
            type="button"
            onClick={() => {
              triggerHaptic("light");
              onOpenConfidenceHub();
            }}
            className="flex items-center gap-5 rounded-2xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200/80 dark:border-slate-800 p-5 text-left hover:border-[#FF9900]/60 transition-colors cursor-pointer shrink-0 self-start lg:self-center"
            title="Inspect all 16 readiness dimensions"
          >
            <div className="relative w-20 h-20 flex items-center justify-center shrink-0">
              <svg className="w-20 h-20 -rotate-90" viewBox="0 0 80 80">
                <circle
                  cx="40"
                  cy="40"
                  r={ringRadius}
                  stroke="currentColor"
                  className="text-slate-200 dark:text-slate-800"
                  strokeWidth="6"
                  fill="none"
                />
                <circle
                  cx="40"
                  cy="40"
                  r={ringRadius}
                  stroke="#FF9900"
                  strokeWidth="6"
                  strokeLinecap="round"
                  fill="none"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={forecastDashOffset}
                  className="transition-all duration-700"
                />
              </svg>
              <span className="absolute text-base font-extrabold font-mono text-slate-900 dark:text-white tabular-nums">
                {progressLoading ? (
                  <span className="cm-skeleton inline-block h-5 w-10" aria-label="Loading" />
                ) : forecastReady ? (
                  passForecast.scaledScore
                ) : (
                  `${readinessReport.evidencePoints}/${FORECAST_MIN_EVIDENCE}`
                )}
              </span>
            </div>

            <div className="space-y-1">
              <div className="text-xs text-slate-500 dark:text-slate-400">
                {forecastReady ? `Projected Score (${passForecast.passingThreshold} pass)` : "Pass forecast"}
              </div>
              <div className="text-lg font-extrabold text-slate-900 dark:text-white tabular-nums">
                {progressLoading ? (
                  <span className="cm-skeleton inline-block h-5 w-40" aria-label="Loading" />
                ) : forecastReady ? (
                  `${passForecast.passProbability}% Pass Confidence`
                ) : (
                  "Calibrating…"
                )}
              </div>
              <div className="text-xs font-semibold text-[#FF9900] inline-flex items-center gap-1">
                <span>View 16-Area Report</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </div>
            </div>
          </button>
        </div>

        {/* 4-Domain Pass Forecast Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-4 border-t border-slate-100 dark:border-slate-800">
          {passForecast.topDomainForecasts.map((dom) => (
            <div
              key={dom.domainId}
              className="rounded-2xl bg-slate-50/70 dark:bg-slate-950/50 border border-slate-200/60 dark:border-slate-800/80 p-3.5 space-y-2"
            >
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                  {dom.label}
                </span>
                <span className="font-mono font-bold text-slate-900 dark:text-white tabular-nums shrink-0">
                  {forecastReady ? `${dom.score}%` : "—"}
                </span>
              </div>
              <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${
                    dom.score >= 75
                      ? "bg-emerald-500"
                      : dom.score >= 55
                      ? "bg-[#FF9900]"
                      : "bg-rose-500"
                  }`}
                  style={{ width: forecastReady ? `${Math.min(100, dom.score)}%` : "0%" }}
                />
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                {dom.weightPct}% exam weight · Target {dom.target}%
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 3. Guided Daily Mastery Path (4 Stepping Stones) */}
      <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-5 sm:p-7 shadow-xs space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white tracking-tight">
              Today&apos;s Guided Mastery Path
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
              Ordered by your weakest AWS domain and FSRS memory schedule
            </p>
          </div>
          <div className="text-xs font-mono font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
            {completedStepsCount} of {dailySteps.length} completed
          </div>
        </div>

        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {dailySteps.map((step) => {
            const isNext = !step.completed && nextActiveStep?.id === step.id;
            return (
              <div
                key={step.id}
                className="py-4 first:pt-1 last:pb-1 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="flex items-start gap-3.5 min-w-0">
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic("light");
                      onToggleDailyStep(step.id);
                    }}
                    aria-label={
                      step.completed ? `Mark ${step.title} incomplete` : `Mark ${step.title} complete`
                    }
                    className={`mt-0.5 w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 font-mono text-xs font-bold transition-colors cursor-pointer ${
                      step.completed
                        ? "bg-emerald-500/12 border-emerald-500/40 text-emerald-600 dark:text-emerald-400"
                        : isNext
                        ? "bg-[#FF9900] border-[#FF9900] text-slate-950"
                        : "bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-300"
                    }`}
                  >
                    {step.completed ? <CheckCircle2 className="w-4 h-4" /> : `0${step.order}`}
                  </button>

                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      <span
                        className={`text-sm font-bold ${
                          step.completed
                            ? "line-through text-slate-400 dark:text-slate-500"
                            : "text-slate-900 dark:text-white"
                        }`}
                      >
                        {step.title}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{step.estMinutes} min</span>
                      <span aria-hidden="true">·</span>
                      <span>+{step.xpReward} XP</span>
                    </div>
                    <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
                      {step.subtitle}
                    </p>
                    <p className="text-xs text-slate-400 dark:text-slate-500">{step.reason}</p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0 pl-12 sm:pl-0">
                  <button
                    onClick={() => {
                      triggerHaptic("medium");
                      if (step.targetTab === "tutor") {
                        onLaunchProfessorDrill({
                          sourceTab: "today-path",
                          domainId: step.targetDomainId,
                          topic: step.title,
                          prompt: `Run a focused Socratic voice checkpoint on my lowest AWS pillar (${readinessReport.weakestPillar?.name || "Security"}). Ask me one clear scenario question first.`,
                        });
                        onToggleDailyStep(step.id);
                      } else {
                        onLaunchDailyStep(step);
                      }
                    }}
                    className={`min-h-[44px] px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                      step.completed
                        ? "border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                        : isNext
                        ? "bg-slate-900 dark:bg-white text-white dark:text-slate-950 hover:opacity-90"
                        : "bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100 hover:bg-slate-200 dark:hover:bg-slate-700"
                    }`}
                  >
                    <span>{step.completed ? "Revisit" : isNext ? "Start Now" : "Open"}</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 4. Two-Column Balanced Strip: Smart Review Queue + Daily Goal & Commute Audio */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left: FSRS Smart Review Queue Card */}
        <section className="lg:col-span-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-6 shadow-xs flex flex-col justify-between space-y-5">
          <div className="space-y-3">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span className="font-semibold text-amber-600 dark:text-amber-400">
                Spaced-Repetition Queue
              </span>
              <span className="tabular-nums">FSRS Interval Engine</span>
            </div>

            <h3 className="text-lg font-bold text-slate-900 dark:text-white tracking-tight">
              {fsrsMetrics.dueCount > 0
                ? `${fsrsMetrics.dueCount} concepts ready for retention review`
                : "Memory queue is caught up for now"}
            </h3>

            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              Missed exam traps and overdue concepts automatically rise to the top so you spend time only on what is about to fade.
            </p>

            <div className="grid grid-cols-3 gap-3 pt-1">
              <div className="rounded-2xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/70 dark:border-slate-800 p-3">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Due Now</div>
                <div className="text-xl font-extrabold font-mono text-slate-900 dark:text-white tabular-nums mt-0.5">
                  {fsrsMetrics.dueCount}
                </div>
              </div>
              <div className="rounded-2xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/70 dark:border-slate-800 p-3">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Lapsed</div>
                <div className="text-xl font-extrabold font-mono text-rose-600 dark:text-rose-400 tabular-nums mt-0.5">
                  {fsrsMetrics.lapsedCount}
                </div>
              </div>
              <div className="rounded-2xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/70 dark:border-slate-800 p-3">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Durable</div>
                <div className="text-xl font-extrabold font-mono text-emerald-600 dark:text-emerald-400 tabular-nums mt-0.5">
                  {fsrsMetrics.durableKnownCount}
                </div>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 pt-2">
            <button
              onClick={() => {
                triggerHaptic("medium");
                onNavigateToTab("smart-review");
              }}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-950 text-xs font-bold inline-flex items-center gap-2 hover:opacity-90 transition-opacity cursor-pointer"
            >
              <Layers className="w-4 h-4 text-[#FF9900]" />
              <span>Open Smart Review</span>
            </button>

            <button
              onClick={() => {
                triggerHaptic("light");
                setShowSprintDrawer((prev) => !prev);
              }}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              {showSprintDrawer ? "Hide 5-Card Sprint" : "Quick Inline 5-Card Sprint"}
            </button>
          </div>
        </section>

        {/* Right: Daily Streak, Goal Progress & Quick Shortcuts */}
        <section className="lg:col-span-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-6 shadow-xs flex flex-col justify-between space-y-5">
          <div className="space-y-3">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              <span className="font-semibold text-slate-800 dark:text-slate-200 inline-flex items-center gap-1.5">
                <Flame className="w-3.5 h-3.5 text-[#FF9900]" />
                {streak} Day Study Streak
              </span>
              <span>
                {todayStudyMinutes} / {dailyStudyGoal} min today
              </span>
            </div>

            <div className="w-full h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-500 ${
                  goalPct >= 100 ? "bg-emerald-500" : "bg-[#FF9900]"
                }`}
                style={{ width: `${goalPct}%` }}
              />
            </div>

            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              Short on time? Listen to a 3-minute audio sprint on your commute or explore the 10-chapter interactive Blueprint diagrams.
            </p>

            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                onClick={() => {
                  triggerHaptic("light");
                  onNavigateToTab("blueprint-lesson");
                }}
                className="min-h-[46px] p-3 rounded-2xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/70 dark:border-slate-800 hover:border-[#FF9900]/60 text-left transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-white">
                  <Building2 className="w-4 h-4 text-[#FF9900]" />
                  <span>Blueprint Lesson</span>
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  10 chapters · Synced SVG
                </div>
              </button>

              <button
                onClick={() => {
                  triggerHaptic("light");
                  onNavigateToTab("simulator");
                }}
                className="min-h-[46px] p-3 rounded-2xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/70 dark:border-slate-800 hover:border-[#FF9900]/60 text-left transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-white">
                  <Sparkles className="w-4 h-4 text-[#FF9900]" />
                  <span>Exam Simulator</span>
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  CLF-C02 scenario traps
                </div>
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 pt-2">
            <button
              onClick={() => {
                triggerHaptic("light");
                onAddStudyMinutes(5);
              }}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 text-[#FF9900]" />
              <span>Log +5 min</span>
            </button>

            <button
              onClick={() => {
                const topCards = flashcards.slice(0, 5);
                if (topCards.length === 0) return;
                playQueue(
                  topCards.map((c, idx) => ({
                    id: `today-commute-${c.id}`,
                    title: `Concept ${idx + 1}: ${c.question.slice(0, 44)}`,
                    module: "Today Commute Audio",
                    domainId: c.domainId,
                    text: `Question: ${c.question}. Answer: ${c.answer}`,
                  }))
                );
              }}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Headphones className="w-4 h-4 text-[#FF9900]" />
              <span>Commute Audio Sprint</span>
            </button>
          </div>
        </section>
      </div>

      {/* Optional Expandable Inline Daily Smart Sprint */}
      {showSprintDrawer && (
        <div className="animate-fade-in">
          <DailySmartSprint
            flashcards={flashcards}
            domains={domains}
            studyHistory={studyHistory}
            onMarkCard={(id, status) => onMarkCard(id, status, status === "known" ? "good" : "again")}
            onAddStudyMinutes={onAddStudyMinutes}
            onNavigateToTab={onNavigateToTab}
            readinessScore={readinessReport.readinessScore}
            streak={streak}
          />
        </div>
      )}
    </div>
  );
};
