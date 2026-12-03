import React, { useState, useEffect, useMemo, useCallback, useRef } from "react";
import {
  ArrowRight,
  Bot,
  CheckCircle2,
  ChevronRight,
  Clock,
  Headphones,
  Layers,
  RotateCcw,
  Sparkles,
  Volume2,
  VolumeX,
} from "lucide-react";
import { DomainData, Flashcard } from "../types";
import { FsrsRating, ProfessorDrillIntent } from "../types/studyLoop";
import {
  CUSTOM_FLASHCARDS_UPDATED_EVENT,
  FSRS_UPDATED_EVENT,
  getFsrsSummaryMetrics,
  getPrioritizedFsrsQueue,
  loadCustomFlashcards,
  loadFsrsSchedules,
  previewFsrsIntervals,
} from "../services/fsrsService";
import { useAudioLesson } from "../contexts/AudioLessonContext";
import { triggerHaptic } from "../utils/haptics";
import { addXP } from "../services/gamificationService";

interface SmartReviewQueueViewProps {
  flashcards: Flashcard[];
  domains: DomainData[];
  studyHistory: Record<string, "known" | "review" | null>;
  weakestDomainId?: string;
  onMarkCard: (cardId: string, status: "known" | "review", rating?: FsrsRating) => void;
  onAddStudyMinutes?: (mins: number) => void;
  onCompleteDailyStep?: (stepId: string) => void;
  onOpenFullDeck?: () => void;
  onLaunchSimulator?: () => void;
  onLaunchProfessorDrill?: (intent: Omit<ProfessorDrillIntent, "id" | "createdAt">) => void;
}

type QueueScope = "due" | "overdue" | "traps" | "weakest";

export const SmartReviewQueueView: React.FC<SmartReviewQueueViewProps> = ({
  flashcards,
  domains,
  studyHistory,
  weakestDomainId,
  onMarkCard,
  onAddStudyMinutes,
  onCompleteDailyStep,
  onOpenFullDeck,
  onLaunchSimulator,
  onLaunchProfessorDrill,
}) => {
  const [customCards, setCustomCards] = useState<Flashcard[]>(() => loadCustomFlashcards());
  const [fsrsSchedules, setFsrsSchedules] = useState(() => loadFsrsSchedules());
  const [scope, setScope] = useState<QueueScope>("due");
  const [isFlipped, setIsFlipped] = useState(false);
  const [sessionReviewed, setSessionReviewed] = useState(0);
  const [sessionCardIndex, setSessionCardIndex] = useState(0);
  const [dragX, setDragX] = useState(0);
  const pointerStartRef = useRef<{ x: number; active: boolean } | null>(null);

  const { playLesson, playQueue, currentLesson, isPlaying, isLoading } = useAudioLesson();

  useEffect(() => {
    const syncCustom = () => setCustomCards(loadCustomFlashcards());
    const syncFsrs = () => setFsrsSchedules(loadFsrsSchedules());
    window.addEventListener(CUSTOM_FLASHCARDS_UPDATED_EVENT, syncCustom);
    window.addEventListener(FSRS_UPDATED_EVENT, syncFsrs);
    return () => {
      window.removeEventListener(CUSTOM_FLASHCARDS_UPDATED_EVENT, syncCustom);
      window.removeEventListener(FSRS_UPDATED_EVENT, syncFsrs);
    };
  }, []);

  const allCards = useMemo(() => {
    const map = new Map<string, Flashcard>();
    [...customCards, ...flashcards].forEach((c) => {
      if (!map.has(c.id)) map.set(c.id, c);
    });
    return Array.from(map.values());
  }, [customCards, flashcards]);

  const queueData = useMemo(
    () => getPrioritizedFsrsQueue(allCards, studyHistory, weakestDomainId, fsrsSchedules),
    [allCards, studyHistory, weakestDomainId, fsrsSchedules]
  );

  const summaryMetrics = useMemo(
    () => getFsrsSummaryMetrics(allCards, studyHistory, fsrsSchedules),
    [allCards, studyHistory, fsrsSchedules]
  );

  const activeQueue = useMemo(() => {
    switch (scope) {
      case "overdue":
        return queueData.overdueCards;
      case "traps":
        return queueData.mintedTrapCards;
      case "weakest":
        return queueData.weakDomainCards;
      case "due":
      default:
        return queueData.orderedDueCards;
    }
  }, [scope, queueData]);

  useEffect(() => {
    setSessionCardIndex(0);
    setIsFlipped(false);
  }, [scope]);

  const safeIndex = activeQueue.length > 0 ? Math.min(sessionCardIndex, activeQueue.length - 1) : 0;
  const activeCard = activeQueue[safeIndex] || null;
  const activeDomain = useMemo(
    () => domains.find((d) => d.id === activeCard?.domainId),
    [domains, activeCard]
  );

  const intervalPreviews = useMemo(() => {
    if (!activeCard) return null;
    return previewFsrsIntervals(fsrsSchedules[activeCard.id], activeCard.id);
  }, [activeCard, fsrsSchedules]);

  const handleRateCard = useCallback(
    (rating: FsrsRating) => {
      if (!activeCard) return;
      const nextStatus: "known" | "review" =
        rating === "again" || rating === "hard" ? "review" : "known";
      triggerHaptic(rating === "again" ? "light" : "success");
      onMarkCard(activeCard.id, nextStatus, rating);

      const nextCount = sessionReviewed + 1;
      setSessionReviewed(nextCount);
      setIsFlipped(false);

      if (nextCount === 5) {
        onAddStudyMinutes?.(3);
        addXP(50, "Cleared Smart Review Sprint");
        onCompleteDailyStep?.("step-fsrs-review");
      }

      if (rating === "again" || rating === "hard") {
        setSessionCardIndex((i) => (activeQueue.length > 1 ? (i + 1) % activeQueue.length : 0));
      }
    },
    [activeCard, activeQueue.length, onAddStudyMinutes, onCompleteDailyStep, onMarkCard, sessionReviewed]
  );

  // Keyboard shortcuts: Space to flip, 1-4 to rate
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) return;
      if (!activeCard) return;

      if (e.code === "Space") {
        e.preventDefault();
        triggerHaptic("light");
        setIsFlipped((f) => !f);
      } else if (e.key === "1") {
        handleRateCard("again");
      } else if (e.key === "2") {
        handleRateCard("hard");
      } else if (e.key === "3") {
        handleRateCard("good");
      } else if (e.key === "4") {
        handleRateCard("easy");
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeCard, handleRateCard]);

  const handleToggleSpeech = () => {
    if (!activeCard) return;
    playLesson(
      {
        id: `srs-${activeCard.id}-${isFlipped ? "a" : "q"}`,
        title: `${isFlipped ? "Answer" : "Concept"}: ${activeCard.question.slice(0, 48)}`,
        module: "Smart Review Queue",
        domainId: activeCard.domainId,
        text: isFlipped
          ? `Answer: ${activeCard.answer}`
          : `Question: ${activeCard.question}`,
      },
      { toggleIfSame: true }
    );
  };

  const handlePlayCommuteQueue = () => {
    if (activeQueue.length === 0) return;
    triggerHaptic("medium");
    playQueue(
      activeQueue.slice(0, 12).map((fc, idx) => ({
        id: `srs-loop-${fc.id}`,
        title: `Review ${idx + 1}: ${fc.question.slice(0, 48)}`,
        module: "Smart Review Commute",
        domainId: fc.domainId,
        text: `Concept ${idx + 1}. Question: ${fc.question}. Official Answer: ${fc.answer}`,
      }))
    );
  };

  const isCardSpeaking = Boolean(
    activeCard &&
      (isPlaying || isLoading) &&
      currentLesson?.id.startsWith(`srs-${activeCard.id}`)
  );

  const sessionGoal = 5;
  const sessionProgressPct = Math.min(100, Math.round((sessionReviewed / sessionGoal) * 100));

  return (
    <div className="space-y-5">
      {/* Top FSRS Queue Telemetry & Actions */}
      <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              <span className="font-semibold text-amber-600 dark:text-amber-400">
                FSRS Spaced Repetition
              </span>
              <span aria-hidden="true">·</span>
              <span>{queueData.dueNowCount} due now</span>
              <span aria-hidden="true">·</span>
              <span>{summaryMetrics.durableKnownCount} durable mastered</span>
              <span aria-hidden="true">·</span>
              <span>Avg ease {summaryMetrics.avgEaseFactor.toFixed(2)}x</span>
            </div>
            <h2 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight">
              Smart Review Queue
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={handlePlayCommuteQueue}
              disabled={activeQueue.length === 0}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs font-semibold inline-flex items-center gap-2 transition-colors disabled:opacity-40 cursor-pointer"
            >
              <Headphones className="w-4 h-4 text-[#FF9900]" />
              <span>Audio Commute ({Math.min(12, activeQueue.length)})</span>
            </button>

            {onOpenFullDeck && (
              <button
                onClick={onOpenFullDeck}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Layers className="w-4 h-4" />
                <span>Browse All {allCards.length} Cards</span>
              </button>
            )}
          </div>
        </div>

        {/* Scope Filter Segmented Control + Daily Review Progress */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div className="grid grid-cols-2 sm:flex sm:flex-wrap sm:items-center gap-1 p-1 bg-slate-100 dark:bg-slate-950 rounded-xl">
            {[
              { id: "due" as const, label: `All Due (${queueData.dueNowCount})` },
              { id: "overdue" as const, label: `Overdue (${queueData.overdueCount})` },
              { id: "traps" as const, label: `Missed Traps (${queueData.mintedTrapCount})` },
              ...(weakestDomainId
                ? [{ id: "weakest" as const, label: `Weak Domain (${queueData.weakDomainCards.length})` }]
                : []),
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => {
                  triggerHaptic("light");
                  setScope(tab.id);
                }}
                className={`min-h-[44px] sm:min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold leading-tight sm:whitespace-nowrap transition-colors cursor-pointer tabular-nums ${
                  scope === tab.id
                    ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-2xs"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
            <span>
              Daily sprint: <strong className="text-slate-900 dark:text-white">{Math.min(sessionReviewed, sessionGoal)}/{sessionGoal}</strong>
            </span>
            <div className="w-24 h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-emerald-500 rounded-full transition-all duration-300"
                style={{ width: `${sessionProgressPct}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Active FSRS Card Stage */}
      {activeCard ? (
        <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-5 sm:p-8 shadow-xs space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              <span className="font-semibold text-slate-800 dark:text-slate-200">
                Card {safeIndex + 1} of {activeQueue.length}
              </span>
              <span aria-hidden="true">·</span>
              <span>{activeDomain ? `Domain ${activeDomain.number}: ${activeDomain.name}` : "Core AWS Concept"}</span>
              {(activeCard.id.startsWith("trap-mint-") || activeCard.id.startsWith("minted-")) && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-rose-600 dark:text-rose-400 font-semibold">
                    Missed Trap Repair
                  </span>
                </>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={handleToggleSpeech}
                className={`min-h-[40px] px-3.5 py-1.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                  isCardSpeaking
                    ? "bg-[#FF9900] text-slate-950 border-[#FF9900]"
                    : "bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700"
                }`}
              >
                {isCardSpeaking ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                <span>{isCardSpeaking ? "Stop" : "Listen"}</span>
              </button>

              {onLaunchProfessorDrill && (
                <button
                  onClick={() =>
                    onLaunchProfessorDrill({
                      sourceTab: "smart-review",
                      domainId: activeCard.domainId,
                      topic: activeCard.question.slice(0, 72),
                      prompt: `Quiz me on and explain the exam traps around this concept: ${activeCard.question}`,
                    })
                  }
                  className="min-h-[40px] px-3.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Bot className="w-3.5 h-3.5 text-[#FF9900]" />
                  <span>Ask Professor</span>
                </button>
              )}
            </div>
          </div>

          {/* Flip Card Surface with Touch Drag Feedback */}
          <div
            role="button"
            tabIndex={0}
            onClick={() => {
              triggerHaptic("light");
              setIsFlipped((f) => !f);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                setIsFlipped((f) => !f);
              }
            }}
            onPointerDown={(e) => {
              pointerStartRef.current = { x: e.clientX, active: true };
            }}
            onPointerMove={(e) => {
              if (!pointerStartRef.current?.active) return;
              const delta = e.clientX - pointerStartRef.current.x;
              setDragX(Math.max(-90, Math.min(90, delta)));
            }}
            onPointerUp={() => {
              if (!pointerStartRef.current?.active) return;
              if (dragX > 65) {
                handleRateCard("good");
              } else if (dragX < -65) {
                handleRateCard("again");
              }
              pointerStartRef.current = null;
              setDragX(0);
            }}
            onPointerCancel={() => {
              pointerStartRef.current = null;
              setDragX(0);
            }}
            style={{ transform: `translateX(${dragX}px)` }}
            className="min-h-[240px] sm:min-h-[260px] rounded-2xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200/80 dark:border-slate-800 p-6 sm:p-9 flex flex-col justify-between cursor-pointer select-none transition-transform duration-150 hover:border-[#FF9900]/60"
          >
            <div className="flex items-center justify-between text-xs text-slate-400 dark:text-slate-500">
              <span>{isFlipped ? "Verified Explanation" : "Active Recall Prompt"}</span>
              <span>Tap card or press Space to flip</span>
            </div>

            <div className="my-auto py-5 space-y-3">
              <p className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white leading-relaxed text-center max-w-2xl mx-auto text-balance">
                {isFlipped ? activeCard.answer : activeCard.question}
              </p>
              {isFlipped && activeCard.awsTip && (
                <p className="text-xs sm:text-sm text-amber-700 dark:text-amber-300 text-center max-w-xl mx-auto leading-relaxed">
                  Exam Tip: {activeCard.awsTip}
                </p>
              )}
            </div>

            <div className="flex items-center justify-center gap-3 text-xs text-slate-400 dark:text-slate-500">
              <span>Swipe left for Again</span>
              <span aria-hidden="true">·</span>
              <span>Swipe right for Good</span>
            </div>
          </div>

          {/* 4 FSRS Interval Rating Buttons (Thumb-Zone Ergonomics >= 48px) */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {[
              {
                rating: "again" as const,
                label: "Again",
                keyHint: "1",
                interval: intervalPreviews?.again || "10m",
                style:
                  "border-rose-200 dark:border-rose-900/60 bg-rose-50/70 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300 hover:bg-rose-100/80 dark:hover:bg-rose-950/50",
              },
              {
                rating: "hard" as const,
                label: "Hard",
                keyHint: "2",
                interval: intervalPreviews?.hard || "12h",
                style:
                  "border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300 hover:bg-amber-100/80 dark:hover:bg-amber-950/50",
              },
              {
                rating: "good" as const,
                label: "Good",
                keyHint: "3",
                interval: intervalPreviews?.good || "1d",
                style:
                  "border-slate-900 dark:border-white bg-slate-900 dark:bg-white text-white dark:text-slate-950 hover:opacity-90",
              },
              {
                rating: "easy" as const,
                label: "Easy",
                keyHint: "4",
                interval: intervalPreviews?.easy || "4d",
                style:
                  "border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100/80 dark:hover:bg-emerald-950/50",
              },
            ].map((btn) => (
              <button
                key={btn.rating}
                onClick={() => handleRateCard(btn.rating)}
                className={`min-h-[52px] px-4 py-2.5 rounded-2xl border flex items-center justify-between gap-2 transition-all cursor-pointer ${btn.style}`}
              >
                <div className="text-left">
                  <div className="text-sm font-bold leading-tight">{btn.label}</div>
                  <div className="text-[11px] opacity-80 font-mono tabular-nums">
                    Next {btn.interval}
                  </div>
                </div>
                <span className="hidden sm:inline-block text-[10px] font-mono opacity-60">
                  [{btn.keyHint}]
                </span>
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-8 sm:p-12 text-center space-y-5 shadow-xs">
          <div className="w-14 h-14 rounded-2xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-7 h-7" />
          </div>
          <div className="space-y-2 max-w-md mx-auto">
            <h3 className="text-xl font-bold text-slate-900 dark:text-white">
              {scope === "due"
                ? "Smart Review Queue Cleared"
                : "No cards match this priority filter"}
            </h3>
            <p className="text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
              {scope === "due"
                ? `You've reviewed ${sessionReviewed} cards today and all due FSRS intervals are up to date.`
                : "Switch back to All Due cards or jump into the Exam Simulator to test scenario traps."}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3">
            {scope !== "due" && (
              <button
                onClick={() => setScope("due")}
                className="min-h-[44px] px-5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-2 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>View All Due ({queueData.dueNowCount})</span>
              </button>
            )}
            {onLaunchSimulator && (
              <button
                onClick={onLaunchSimulator}
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#FF9900] hover:bg-amber-500 text-slate-950 text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
              >
                <Sparkles className="w-4 h-4" />
                <span>Practice Exam Traps</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            )}
            {onOpenFullDeck && (
              <button
                onClick={onOpenFullDeck}
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-950 text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
              >
                <span>Open Full Deck</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
