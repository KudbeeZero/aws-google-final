import React, { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { 
  Copy, Check, RefreshCw, ChevronLeft, ChevronRight, Award, Trash2, 
  Flame, Star, Volume2, VolumeX, Shuffle, Search, Plus, X, 
  Grid, CreditCard, Sparkles, Filter, Eye, EyeOff, BookOpen, Layers, Headphones, Download,
  Bot, Target, Radio, Wand2
} from "lucide-react";
import { Flashcard, DomainData } from "../types";
import { trickQuestions } from "../data";
import { ParticleEffect } from "./ParticleEffect";
import { InteractiveKnowledgeCheck } from "./InteractiveKnowledgeCheck";
import { useAudioLesson } from "../contexts/AudioLessonContext";
import { ExamConfidenceReport } from "../services/readinessService";
import { FsrsRating, ProfessorDrillIntent } from "../types/studyLoop";
import {
  CUSTOM_FLASHCARDS_KEY,
  CUSTOM_FLASHCARDS_UPDATED_EVENT,
  FSRS_UPDATED_EVENT,
  isCardDueForReview,
  loadCustomFlashcards,
  loadFsrsSchedules,
  mintCustomFlashcardRecord,
  previewFsrsIntervals,
} from "../services/fsrsService";
import { triggerHaptic } from "../utils/haptics";

interface FlashcardDeckProps {
  flashcards: Flashcard[];
  domains: DomainData[];
  studyHistory: { [key: string]: "known" | "review" | null };
  quizHistory?: { [key: string]: boolean };
  onMarkCard: (id: string, status: "known" | "review", rating?: FsrsRating) => void;
  onResetStudyHistory: () => void;
  initialDomainId: string;
  readinessReport?: ExamConfidenceReport;
  onLaunchProfessorDrill?: (intent: Omit<ProfessorDrillIntent, "id" | "createdAt">) => void;
  onOpenConfidenceHub?: () => void;
}

export const FlashcardDeck: React.FC<FlashcardDeckProps> = ({
  flashcards: initialSystemFlashcards,
  domains,
  studyHistory,
  quizHistory = {},
  onMarkCard,
  onResetStudyHistory,
  initialDomainId,
  readinessReport,
  onLaunchProfessorDrill,
  onOpenConfidenceHub,
}) => {
  // Sync local custom flashcards alongside system cards (deduplicated by id)
  const [customCards, setCustomCards] = useState<Flashcard[]>(() => loadCustomFlashcards());
  const [fsrsSchedules, setFsrsSchedules] = useState(() => loadFsrsSchedules());

  useEffect(() => {
    const onCustomUpdate = () => setCustomCards(loadCustomFlashcards());
    const onFsrsUpdate = () => setFsrsSchedules(loadFsrsSchedules());
    window.addEventListener(CUSTOM_FLASHCARDS_UPDATED_EVENT, onCustomUpdate);
    window.addEventListener(FSRS_UPDATED_EVENT, onFsrsUpdate);
    return () => {
      window.removeEventListener(CUSTOM_FLASHCARDS_UPDATED_EVENT, onCustomUpdate);
      window.removeEventListener(FSRS_UPDATED_EVENT, onFsrsUpdate);
    };
  }, []);

  // Deduplicate combined cards so minted/custom cards appear seamlessly once
  const allCards = useMemo(() => {
    const map = new Map<string, Flashcard>();
    [...customCards, ...initialSystemFlashcards].forEach((c) => {
      if (!map.has(c.id)) map.set(c.id, c);
    });
    return Array.from(map.values());
  }, [initialSystemFlashcards, customCards]);

  // State management
  const [selectedDomain, setSelectedDomain] = useState<string>(initialDomainId || "all");
  const [statusFilter, setStatusFilter] = useState<"all" | "due" | "unstudied" | "known" | "review">("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [deckOrder, setDeckOrder] = useState<string[]>([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [copied, setCopied] = useState(false);
  const [viewMode, setViewMode] = useState<"deck" | "grid" | "code">("deck");
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showKnowledgeCheck, setShowKnowledgeCheck] = useState(false);
  const [expandedGridCards, setExpandedGridCards] = useState<{ [key: string]: boolean }>({});
  const [particles, setParticles] = useState<{ id: string; x: number; y: number }[]>([]);
  const [trapToast, setTrapToast] = useState<string | null>(null);

  // Tactile swipe gesture state
  const [dragX, setDragX] = useState<number>(0);
  const pointerStartRef = useRef<{ x: number; y: number; active: boolean } | null>(null);
  const suppressNextClickRef = useRef<boolean>(false);

  const {
    playLesson,
    playQueue,
    precacheLessons,
    currentLesson,
    isPlaying: isGlobalPlaying,
    isLoading: isGlobalAudioLoading,
    precacheProgress,
  } = useAudioLesson();

  // Modal form state
  const [newQuestion, setNewQuestion] = useState("");
  const [newAnswer, setNewAnswer] = useState("");
  const [newDomainId, setNewDomainId] = useState("cloud-concepts");

  const dueCount = useMemo(() => {
    const nowMs = Date.now();
    return allCards.filter((fc) => isCardDueForReview(fc.id, fsrsSchedules, studyHistory, nowMs)).length;
  }, [allCards, fsrsSchedules, studyHistory]);

  // Filter flashcards based on domain, FSRS status filter, and search query
  const filteredCards = useMemo(() => {
    const nowMs = Date.now();
    return allCards.filter((fc) => {
      // Domain filter
      if (selectedDomain === "review-pool") {
        if (studyHistory[fc.id] !== "review") return false;
      } else if (selectedDomain === "due-queue") {
        if (!isCardDueForReview(fc.id, fsrsSchedules, studyHistory, nowMs)) return false;
      } else if (selectedDomain !== "all" && fc.domainId !== selectedDomain) {
        return false;
      }

      // Status filter
      const status = studyHistory[fc.id];
      if (statusFilter === "due" && !isCardDueForReview(fc.id, fsrsSchedules, studyHistory, nowMs)) return false;
      if (statusFilter === "unstudied" && status !== null && status !== undefined) return false;
      if (statusFilter === "known" && status !== "known") return false;
      if (statusFilter === "review" && status !== "review") return false;

      // Keyword search
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase();
        const matchQ = fc.question.toLowerCase().includes(query);
        const matchA = fc.answer.toLowerCase().includes(query);
        if (!matchQ && !matchA) return false;
      }

      return true;
    });
  }, [allCards, selectedDomain, statusFilter, searchQuery, studyHistory, fsrsSchedules]);

  // Sync deck order when filtered cards change
  useEffect(() => {
    setDeckOrder(filteredCards.map((c) => c.id));
    setCurrentIdx(0);
    setIsFlipped(false);
  }, [filteredCards]);

  // Current active card
  const activeCard = useMemo(() => {
    if (filteredCards.length === 0) return null;
    const activeId = deckOrder[currentIdx];
    return filteredCards.find((c) => c.id === activeId) || filteredCards[currentIdx] || null;
  }, [filteredCards, deckOrder, currentIdx]);

  const activeCardStatus = activeCard ? studyHistory[activeCard.id] : null;

  // Deck statistics
  const totalInScope = filteredCards.length;
  const knownCount = allCards.filter((fc) => studyHistory[fc.id] === "known").length;
  const reviewPoolCount = allCards.filter((fc) => studyHistory[fc.id] === "review").length;
  const unstudiedCount = allCards.length - (knownCount + reviewPoolCount);

  const masteryPercent = allCards.length > 0 ? Math.round((knownCount / allCards.length) * 100) : 0;
  const reviewPercent = allCards.length > 0 ? Math.round((reviewPoolCount / allCards.length) * 100) : 0;
  const unstudiedPercent = Math.max(0, 100 - (masteryPercent + reviewPercent));

  const activeCardLessonId = activeCard ? `fc-${activeCard.id}-${isFlipped ? "a" : "q"}` : "";
  const isSpeaking = Boolean(
    activeCard &&
      (isGlobalPlaying || isGlobalAudioLoading) &&
      (currentLesson?.id === activeCardLessonId || currentLesson?.id === `fc-full-${activeCard.id}`)
  );

  // Persistent ElevenLabs + IndexedDB audio narration
  const handleToggleSpeech = useCallback(() => {
    if (!activeCard) return;
    const textToSpeak = isFlipped
      ? `Answer: ${activeCard.answer}`
      : `Question: ${activeCard.question}`;
    playLesson(
      {
        id: `fc-${activeCard.id}-${isFlipped ? "a" : "q"}`,
        title: `${isFlipped ? "Answer" : "Question"}: ${activeCard.question.slice(0, 52)}`,
        module: "Flashcards",
        domainId: activeCard.domainId,
        text: textToSpeak,
      },
      { toggleIfSame: true }
    );
  }, [activeCard, isFlipped, playLesson]);

  const handleListenDeck = useCallback(() => {
    if (filteredCards.length === 0) return;
    triggerHaptic("medium");
    const lessons = filteredCards.map((fc, i) => ({
      id: `fc-full-${fc.id}`,
      title: `Card ${i + 1}: ${fc.question.slice(0, 50)}`,
      module: "Flashcards Commute Loop",
      domainId: fc.domainId,
      text: `Question: ${fc.question}. Official Answer: ${fc.answer}`,
      turns: [
        { speaker: "Alex" as const, text: `Question ${i + 1}: ${fc.question}`, startRatio: 0, endRatio: 0.48 },
        { speaker: "Maya" as const, text: `Official Answer: ${fc.answer}`, startRatio: 0.48, endRatio: 1 },
      ],
    }));
    playQueue(lessons, Math.min(currentIdx, lessons.length - 1));
  }, [filteredCards, currentIdx, playQueue]);

  // Mint repair flashcards directly from missed Exam Simulator questions
  const handleGenerateTrapCards = useCallback(() => {
    triggerHaptic("medium");
    const missedIds = Object.entries(quizHistory)
      .filter(([, passed]) => passed === false)
      .map(([id]) => id);

    const candidates = missedIds.length > 0
      ? trickQuestions.filter((q) => missedIds.includes(q.id)).slice(0, 4)
      : trickQuestions.slice(0, 3);

    let added = 0;
    candidates.forEach((q) => {
      const correctOpt = q.options.find((o) => o.key === q.correctAnswer);
      mintCustomFlashcardRecord({
        id: `trap-mint-${q.id}`,
        domainId: q.domainId,
        question: `Trap Check (${q.domainName}): ${q.scenario.slice(0, 180)}`,
        answer: `${correctOpt ? `${q.correctAnswer}) ${correctOpt.text} — ` : ""}${q.correctExplanation}`,
        awsTip: q.trickAlert,
        difficulty: "Hard",
      });
      added++;
    });

    setStatusFilter("due");
    setSelectedDomain("all");
    setTrapToast(
      missedIds.length > 0
        ? `Minted ${added} repair cards from your missed simulator traps into Due Queue`
        : `Minted ${added} high-yield exam trap cards into your Due Queue`
    );
    window.setTimeout(() => setTrapToast(null), 4000);
  }, [quizHistory]);

  const handleCacheFilteredDeck = useCallback(() => {
    if (filteredCards.length === 0) return;
    const sample = filteredCards.slice(0, 20).map((fc, i) => ({
      id: `fc-full-${fc.id}`,
      title: `Card ${i + 1}: ${fc.question.slice(0, 50)}`,
      module: "Flashcards Offline Pack",
      domainId: fc.domainId,
      text: `Question: ${fc.question}. Official Answer: ${fc.answer}`,
    }));
    precacheLessons(sample, `${sample.length} Flashcards`);
  }, [filteredCards, precacheLessons]);

  // Card navigation
  const nextCard = useCallback(() => {
    if (filteredCards.length === 0) return;
    setIsFlipped(false);
    setTimeout(() => {
      setCurrentIdx((prev) => {
        const next = prev < filteredCards.length - 1 ? prev + 1 : 0;
        if (next > 0 && next % 10 === 0) {
          setShowKnowledgeCheck(true);
        }
        return next;
      });
    }, 120);
  }, [filteredCards]);

  const prevCard = useCallback(() => {
    if (filteredCards.length === 0) return;
    setIsFlipped(false);
    setTimeout(() => {
      setCurrentIdx((prev) => (prev > 0 ? prev - 1 : filteredCards.length - 1));
    }, 120);
  }, [filteredCards]);

  // Active recall mark with FSRS rating
  const handleMark = useCallback(
    (status: "known" | "review", e?: React.MouseEvent, rating?: FsrsRating) => {
      if (!activeCard) return;
      const effectiveRating: FsrsRating = rating || (status === "known" ? "good" : "again");
      triggerHaptic(effectiveRating === "again" ? "light" : "success");

      if (status === "known" && e) {
        const newParticle = { id: Date.now().toString(), x: e.clientX, y: e.clientY };
        setParticles((prev) => [...prev, newParticle]);
        setTimeout(() => {
          setParticles((prev) => prev.filter((p) => p.id !== newParticle.id));
        }, 1000);
      }

      onMarkCard(activeCard.id, status, effectiveRating);

      // Auto advance to next card after rating
      if (currentIdx < filteredCards.length - 1) {
        setTimeout(() => {
          nextCard();
        }, 220);
      }
    },
    [activeCard, currentIdx, filteredCards.length, nextCard, onMarkCard]
  );

  // Tactile horizontal swipe handlers for 3D card stage
  const handleCardPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement)?.closest("button")) return;
    pointerStartRef.current = { x: e.clientX, y: e.clientY, active: true };
  };

  const handleCardPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!pointerStartRef.current?.active) return;
    const dx = e.clientX - pointerStartRef.current.x;
    const dy = e.clientY - pointerStartRef.current.y;
    if (Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy) * 1.15) {
      setDragX(Math.max(-150, Math.min(150, dx)));
    }
  };

  const handleCardPointerUp = () => {
    if (!pointerStartRef.current?.active) return;
    const finalDx = dragX;
    pointerStartRef.current = null;
    setDragX(0);

    if (Math.abs(finalDx) > 12) {
      suppressNextClickRef.current = true;
      window.setTimeout(() => {
        suppressNextClickRef.current = false;
      }, 150);
    }

    if (finalDx >= 90) {
      handleMark("known", undefined, "good");
    } else if (finalDx <= -90) {
      handleMark("review", undefined, "again");
    }
  };

  // Shuffle deck
  const handleShuffle = useCallback(() => {
    if (filteredCards.length <= 1) return;
    const shuffled = [...filteredCards].sort(() => Math.random() - 0.5).map((c) => c.id);
    setDeckOrder(shuffled);
    setCurrentIdx(0);
    setIsFlipped(false);
  }, [filteredCards]);

  // Keyboard hotkeys
  useEffect(() => {
    if (viewMode !== "deck") return;

    const handleKeyDown = (e: KeyboardEvent) => {
      // Don't trigger hotkeys if user is typing in input or textarea
      if (["INPUT", "TEXTAREA"].includes((e.target as HTMLElement)?.tagName)) return;

      if (e.code === "Space" || e.code === "Enter") {
        e.preventDefault();
        setIsFlipped((prev) => !prev);
      } else if (e.code === "ArrowRight" || e.key.toLowerCase() === "n") {
        e.preventDefault();
        nextCard();
      } else if (e.code === "ArrowLeft" || e.key.toLowerCase() === "p") {
        e.preventDefault();
        prevCard();
      } else if (e.key.toLowerCase() === "k" || e.key.toLowerCase() === "m") {
        e.preventDefault();
        handleMark("known");
      } else if (e.key.toLowerCase() === "r" || e.key.toLowerCase() === "w") {
        e.preventDefault();
        handleMark("review");
      } else if (e.key.toLowerCase() === "s") {
        e.preventDefault();
        handleShuffle();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [viewMode, nextCard, prevCard, handleMark, handleShuffle]);

  // Python notebook snippet generator
  const getPythonSyntaxString = (): string => {
    const listToFormat = filteredCards.length > 0 ? filteredCards : allCards;
    const formattedCards = listToFormat
      .map((fc) => `    (${JSON.stringify(fc.question)}, ${JSON.stringify(fc.answer)})`)
      .join(",\n");
    return `# AWS CLF-C02 High-Yield Study Deck (${listToFormat.length} Cards)\ncards = [\n${formattedCards}\n]`;
  };

  const handleCopyPython = () => {
    const text = getPythonSyntaxString();
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text)
        .then(() => {
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        })
        .catch((err) => {
          console.warn("Clipboard writeText error in FlashcardDeck:", err);
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        });
    } else {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  // Custom Card Creation
  const handleCreateCard = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newQuestion.trim() || !newAnswer.trim()) return;

    mintCustomFlashcardRecord({
      id: `custom-fc-${Date.now()}`,
      domainId: newDomainId,
      question: newQuestion.trim(),
      answer: newAnswer.trim(),
    });
    setNewQuestion("");
    setNewAnswer("");
    setShowCreateModal(false);
  };

  const handleDeleteCustomCard = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const next = loadCustomFlashcards().filter((c) => c.id !== id);
    localStorage.setItem(CUSTOM_FLASHCARDS_KEY, JSON.stringify(next));
    setCustomCards(next);
    window.dispatchEvent(new CustomEvent(CUSTOM_FLASHCARDS_UPDATED_EVENT));
  };

  const toggleGridAnswer = (id: string) => {
    setExpandedGridCards((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <div className="space-y-6 animate-fade-in pb-12">
      
      {/* Top Banner & Mastery Analytics */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-5 shadow-xs rounded-2xl">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3.5 pb-4 border-b border-slate-100 dark:border-slate-800">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <Sparkles className="w-4 h-4 text-amber-500 shrink-0" />
              <h2 className="text-base font-bold text-slate-900 dark:text-white tracking-tight">
                Flashcards Engine
              </h2>
              <span className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                · {allCards.length} cards
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              3D active-recall deck with spaced repetition and continuous audio mode.
            </p>
          </div>

          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5 sm:flex-wrap shrink-0">
            <button
              onClick={handleListenDeck}
              disabled={filteredCards.length === 0}
              className="min-h-[40px] px-3 py-1.5 bg-slate-900 dark:bg-amber-500 hover:opacity-90 text-amber-400 dark:text-slate-950 text-xs font-bold rounded-xl shadow-xs flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-40 whitespace-nowrap shrink-0"
              title="Listen continuously to filtered flashcards"
            >
              <Headphones className="w-3.5 h-3.5" /> Commute Loop
            </button>

            <button
              onClick={handleGenerateTrapCards}
              className="min-h-[40px] px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-xl shadow-xs flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap shrink-0"
              title="Generate FSRS repair flashcards from missed simulator traps"
            >
              <Wand2 className="w-3.5 h-3.5" /> AI Trap Cards
            </button>

            <button
              onClick={handleCacheFilteredDeck}
              disabled={filteredCards.length === 0 || Boolean(precacheProgress?.active)}
              className="min-h-[40px] px-3 py-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 text-xs font-semibold rounded-xl flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-40 whitespace-nowrap shrink-0"
              title="Cache up to 20 flashcards offline in IndexedDB"
            >
              <Download className="w-3.5 h-3.5" /> Cache
            </button>

            <button
              onClick={() => setShowKnowledgeCheck(true)}
              className="min-h-[40px] px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold rounded-xl shadow-xs flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap shrink-0"
            >
              <Award className="w-3.5 h-3.5" /> Quiz
            </button>

            <button
              onClick={() => setShowCreateModal(true)}
              className="min-h-[40px] px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-xl shadow-xs flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" /> Add
            </button>

            <button
              onClick={onResetStudyHistory}
              className="min-h-[40px] px-3 py-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 border border-slate-200 dark:border-slate-700 rounded-xl transition-all flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
              title="Reset study statistics"
            >
              <Trash2 className="w-3.5 h-3.5" /> Reset
            </button>
          </div>
        </div>

        {/* CLF-C02 Exam Confidence Impact Strip */}
        <div className="mt-3.5 p-3 rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200/80 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
            <span className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
              <Target className="w-3.5 h-3.5 text-[#FF9900]" />
              <span>FSRS Due Today:</span>
              <span className="font-mono tabular-nums text-amber-600 dark:text-amber-400">{dueCount}</span>
            </span>
            {readinessReport && (
              <>
                <span aria-hidden="true" className="text-slate-400">·</span>
                <span className="text-slate-600 dark:text-slate-300 font-mono tabular-nums">
                  {readinessReport.forecastReady ? (
                    <>
                      Projected {readinessReport.certTrack}: <strong className="text-slate-900 dark:text-white">{readinessReport.scaledScore}/1000</strong>
                    </>
                  ) : (
                    <>Forecast: <strong className="text-slate-900 dark:text-white">calibrating</strong></>
                  )}
                </span>
                <span aria-hidden="true" className="text-slate-400">·</span>
                <span className="text-slate-500 dark:text-slate-400">
                  Gap: <strong className="text-slate-800 dark:text-slate-200">{readinessReport.weakestPillar?.shortName || "Security"}</strong>
                </span>
              </>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {onOpenConfidenceHub && (
              <button
                type="button"
                onClick={onOpenConfidenceHub}
                className="min-h-[34px] px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-[#FF9900] text-[11px] font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                Confidence Hub
              </button>
            )}
            {onLaunchProfessorDrill && (
              <button
                type="button"
                onClick={() =>
                  onLaunchProfessorDrill({
                    sourceTab: "flashcards",
                    domainId: activeCard?.domainId || readinessReport?.weakestDomain?.domainId,
                    topic: activeCard?.question.slice(0, 80) || readinessReport?.weakestDomain?.name || "Active Recall Traps",
                    preferredMode: "rapid",
                    prompt: activeCard
                      ? `Explain the deeper AWS concept behind this flashcard and test me with a harder scenario: "${activeCard.question}" (Answer: ${activeCard.answer})`
                      : `Run a rapid Socratic active-recall sprint on my weakest AWS domain: ${readinessReport?.weakestDomain?.name || "Security & Compliance"}.`,
                  })
                }
                className="min-h-[34px] px-2.5 py-1 rounded-lg bg-[#FF9900] text-slate-950 text-[11px] font-extrabold flex items-center gap-1 cursor-pointer"
              >
                <Bot className="w-3.5 h-3.5" />
                <span>Drill with Professor</span>
              </button>
            )}
          </div>
        </div>

        {trapToast && (
          <div className="mt-3 p-2.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 text-xs font-semibold text-indigo-800 dark:text-indigo-200 flex items-center justify-between gap-2">
            <span>{trapToast}</span>
            <button type="button" onClick={() => setTrapToast(null)} className="text-indigo-500 cursor-pointer">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Live Segmented Progress Bar */}
        <div className="pt-4 grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
          <div className="md:col-span-8 space-y-1.5">
            <div className="flex flex-wrap justify-between gap-1 text-[11px] font-semibold">
              <span className="text-slate-700 dark:text-slate-200 flex items-center gap-1.5 tabular-nums">
                <Star className="w-3.5 h-3.5 text-emerald-500 fill-emerald-500" />
                {masteryPercent}% Mastered
              </span>
              <span className="text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                {knownCount} Known · {reviewPoolCount} Review · {dueCount} FSRS Due
              </span>
            </div>

            {/* Segmented Bar */}
            <div className="h-2.5 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden flex border border-slate-200/70 dark:border-slate-700">
              <div 
                style={{ width: `${masteryPercent}%` }} 
                className="bg-emerald-500 transition-all duration-500" 
                title={`${knownCount} Mastered (${masteryPercent}%)`}
              />
              <div 
                style={{ width: `${reviewPercent}%` }} 
                className="bg-amber-500 transition-all duration-500" 
                title={`${reviewPoolCount} Review Pool (${reviewPercent}%)`}
              />
              <div 
                style={{ width: `${unstudiedPercent}%` }} 
                className="bg-slate-200 dark:bg-slate-700 transition-all duration-500" 
                title={`${unstudiedCount} Unstudied (${unstudiedPercent}%)`}
              />
            </div>
          </div>

          {/* View Mode Toggle Buttons */}
          <div className="md:col-span-4 flex items-center justify-start md:justify-end gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl w-fit">
            <button
              onClick={() => setViewMode("deck")}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg flex items-center gap-1.5 transition-all whitespace-nowrap cursor-pointer ${
                viewMode === "deck"
                  ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              <CreditCard className="w-3.5 h-3.5" /> 3D Deck
            </button>

            <button
              onClick={() => setViewMode("grid")}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg flex items-center gap-1.5 transition-all whitespace-nowrap cursor-pointer ${
                viewMode === "grid"
                  ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              <Grid className="w-3.5 h-3.5" /> Cheat Sheet
            </button>

            <button
              onClick={() => setViewMode("code")}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg flex items-center gap-1.5 transition-all whitespace-nowrap cursor-pointer ${
                viewMode === "code"
                  ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              <Copy className="w-3.5 h-3.5" /> Code
            </button>
          </div>
        </div>
      </div>

      {/* Scope Controls & Search Bar */}
      <div className="bg-white dark:bg-slate-900 p-4 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs space-y-3">
        {/* Domain Scope Selector (Single-line horizontal scroller on mobile) */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5 sm:flex-wrap">
          <button
            onClick={() => setSelectedDomain("all")}
            className={`px-3 py-1.5 text-xs font-semibold rounded-xl transition-all border whitespace-nowrap shrink-0 cursor-pointer ${
              selectedDomain === "all"
                ? "bg-slate-900 dark:bg-white text-white dark:text-slate-950 border-slate-900 dark:border-white"
                : "bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100"
            }`}
          >
            All ({allCards.length})
          </button>

          {domains.map((dom) => {
            const count = allCards.filter((fc) => fc.domainId === dom.id).length;
            return (
              <button
                key={dom.id}
                onClick={() => setSelectedDomain(dom.id)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-xl transition-all border whitespace-nowrap shrink-0 cursor-pointer ${
                  selectedDomain === dom.id
                    ? "bg-blue-600 text-white border-blue-600"
                    : "bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100"
                }`}
              >
                Domain {dom.number} ({count})
              </button>
            );
          })}

          <button
            onClick={() => setSelectedDomain("due-queue")}
            className={`px-3 py-1.5 text-xs font-semibold rounded-xl transition-all border flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
              selectedDomain === "due-queue"
                ? "bg-indigo-600 text-white border-indigo-600 shadow-xs"
                : "bg-indigo-50 dark:bg-indigo-950/30 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800/60 hover:bg-indigo-100"
            }`}
          >
            <Radio className="w-3.5 h-3.5" />
            Due Today ({dueCount})
          </button>

          <button
            onClick={() => setSelectedDomain("review-pool")}
            className={`px-3 py-1.5 text-xs font-semibold rounded-xl transition-all border flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
              selectedDomain === "review-pool"
                ? "bg-amber-600 text-white border-amber-600 shadow-xs"
                : "bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800/60 hover:bg-amber-100"
            }`}
          >
            <Flame className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
            Review ({reviewPoolCount})
          </button>
        </div>

        {/* Search & Status Filters Bar */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search flashcards (S3, EC2, IAM, Cost)..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-8 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-medium text-slate-900 dark:text-white focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:border-blue-500 transition-all"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <Filter className="w-3.5 h-3.5 text-slate-400 shrink-0 hidden xs:block" />
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as any)}
              className="flex-1 sm:flex-initial bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 px-3 py-2 rounded-xl focus:outline-none focus:border-blue-500 cursor-pointer"
            >
              <option value="all">All Statuses</option>
              <option value="due">FSRS Due Today ({dueCount})</option>
              <option value="unstudied">Unstudied Only</option>
              <option value="known">Mastered Only</option>
              <option value="review">Needs Review</option>
            </select>

            <button
              onClick={handleShuffle}
              disabled={filteredCards.length <= 1}
              className="px-3 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-40 text-slate-700 dark:text-slate-200 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap shrink-0"
              title="Shuffle card deck"
            >
              <Shuffle className="w-3.5 h-3.5" /> Shuffle
            </button>
          </div>
        </div>
      </div>

      {/* Main View Area */}
      {filteredCards.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-12 text-center rounded-2xl shadow-xs flex flex-col items-center justify-center">
          <Award className="w-12 h-12 text-emerald-500 mb-3" />
          <h4 className="font-bold text-slate-800 dark:text-white text-base">Perfect Mastery or Empty Scope!</h4>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm leading-relaxed mt-1">
            {selectedDomain === "review-pool" || selectedDomain === "due-queue" || statusFilter === "due"
              ? "Zero cards overdue right now! Keep reinforcing weak pillars or browse all cards."
              : "No flashcards match your current search query or filter."}
          </p>
          <div className="flex gap-2 mt-4">
            {(selectedDomain === "review-pool" || selectedDomain === "due-queue") && (
              <button
                onClick={() => setSelectedDomain("all")}
                className="px-4 py-2 bg-blue-600 text-white text-xs font-bold rounded-xl border border-blue-700 hover:bg-blue-700 transition-colors cursor-pointer"
              >
                Study All Cards
              </button>
            )}
            {(searchQuery || statusFilter !== "all") && (
              <button
                onClick={() => { setSearchQuery(""); setStatusFilter("all"); }}
                className="px-4 py-2 bg-slate-800 text-white text-xs font-bold rounded-xl border border-slate-900 hover:bg-slate-900 transition-colors cursor-pointer"
              >
                Clear Filters
              </button>
            )}
          </div>
        </div>
      ) : viewMode === "deck" && activeCard ? (
        /* -------------------------------------------------------------------------- */
        /* MODE 1: 3D INTERACTIVE CARD DECK                                          */
        /* -------------------------------------------------------------------------- */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-12 space-y-4">
            
            {/* 3D Card Stage with Tactile Swipe Physics & CSS Perspective */}
            <div
              onPointerDown={handleCardPointerDown}
              onPointerMove={handleCardPointerMove}
              onPointerUp={handleCardPointerUp}
              onPointerCancel={handleCardPointerUp}
              className="w-full h-[380px] sm:h-[400px] perspective-1000 relative touch-pan-y"
            >
              {/* Particle confetti effect */}
              {particles.map((p) => (
                <ParticleEffect key={p.id} x={p.x} y={p.y} />
              ))}

              {/* Swipe Feedback Overlay */}
              {Math.abs(dragX) > 30 && (
                <div
                  className={`absolute top-4 z-30 px-3 py-1.5 rounded-xl font-black text-xs uppercase tracking-wider shadow-lg pointer-events-none ${
                    dragX > 0
                      ? "right-4 bg-emerald-500 text-white"
                      : "left-4 bg-amber-500 text-slate-950"
                  }`}
                >
                  {dragX > 0 ? "Good →" : "← Again"}
                </div>
              )}

              <div
                onClick={() => {
                  if (suppressNextClickRef.current) return;
                  setIsFlipped(!isFlipped);
                }}
                style={
                  dragX !== 0
                    ? { transform: `translateX(${dragX}px) rotate(${dragX * 0.03}deg)${isFlipped ? " rotateY(180deg)" : ""}` }
                    : undefined
                }
                className={`w-full h-full relative cursor-pointer select-none transition-transform ${
                  dragX === 0 ? "duration-500" : "duration-75"
                } preserve-3d shadow-md rounded-2xl ${isFlipped && dragX === 0 ? "rotate-y-180" : ""}`}
              >
                {/* FRONT FACE (QUESTION) */}
                <div className="absolute inset-0 w-full h-full backface-hidden bg-gradient-to-br from-slate-900 via-slate-850 to-slate-950 border-2 border-slate-700/80 rounded-2xl p-6 sm:p-8 flex flex-col justify-between text-white overflow-hidden shadow-xl">
                  {/* Watermark accent */}
                  <div className="absolute -right-12 -bottom-12 text-slate-800/20 font-black text-9xl pointer-events-none select-none font-mono">
                    AWS
                  </div>

                  {/* Card Header */}
                  <div className="flex items-center justify-between z-10">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[11px] font-bold text-blue-300 uppercase tracking-wider font-mono">
                        Domain {domains.find((d) => d.id === activeCard.domainId)?.number || "?"} · {domains.find((d) => d.id === activeCard.domainId)?.name || "AWS"}
                      </span>
                      {(activeCard.id.startsWith("custom-") || activeCard.id.startsWith("minted-") || activeCard.id.startsWith("trap-")) && (
                        <span className="text-[10px] font-bold text-purple-300 font-mono uppercase">
                          · Minted
                        </span>
                      )}
                      {activeCardStatus === "known" && (
                        <span className="text-[10px] font-bold text-emerald-400 font-mono">
                          · ★ Mastered
                        </span>
                      )}
                      {activeCardStatus === "review" && (
                        <span className="text-[10px] font-bold text-amber-400 font-mono">
                          · ⟲ Review
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-3">
                      <button
                        onClick={(e) => { e.stopPropagation(); handleToggleSpeech(); }}
                        className={`min-w-[36px] min-h-[36px] p-1.5 rounded-full transition-colors flex items-center justify-center cursor-pointer ${
                          isSpeaking ? "bg-amber-500 text-slate-950" : "bg-slate-800 hover:bg-slate-700 text-slate-300"
                        }`}
                        title="Read question out loud"
                      >
                        {isSpeaking ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                      </button>

                      <span className="text-[11px] font-mono font-bold text-slate-400 tabular-nums">
                        {currentIdx + 1} / {totalInScope}
                      </span>
                    </div>
                  </div>

                  {/* Card Question Center */}
                  <div className="my-auto text-center px-2 sm:px-6 z-10 max-h-[220px] overflow-y-auto scrollbar-thin">
                    <p className="text-sm sm:text-lg font-bold leading-relaxed text-slate-100 font-sans tracking-wide">
                      {activeCard.question}
                    </p>
                  </div>

                  {/* Card Footer Prompt */}
                  <div className="flex items-center justify-between pt-3 border-t border-slate-800 text-[10px] text-slate-400 font-mono z-10">
                    <span className="flex items-center gap-1">
                      <RefreshCw className="w-3 h-3 text-blue-400" /> Tap to flip · Swipe ← Again / Good →
                    </span>
                    <span className="hidden sm:inline text-slate-500">
                      FSRS Adaptive Deck
                    </span>
                  </div>
                </div>

                {/* BACK FACE (ANSWER) */}
                <div className="absolute inset-0 w-full h-full backface-hidden rotate-y-180 bg-white dark:bg-slate-900 border-2 border-blue-500 rounded-2xl p-6 sm:p-8 flex flex-col justify-between text-slate-900 dark:text-slate-100 overflow-hidden shadow-xl">
                  {/* Card Header */}
                  <div className="flex items-center justify-between z-10 pb-2 border-b border-slate-100 dark:border-slate-800">
                    <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400 uppercase tracking-wider font-mono">
                      Official Exam Answer
                    </span>

                    <div className="flex items-center gap-3">
                      <button
                        onClick={(e) => { e.stopPropagation(); handleToggleSpeech(); }}
                        className={`min-w-[36px] min-h-[36px] p-1.5 rounded-full transition-colors flex items-center justify-center cursor-pointer ${
                          isSpeaking ? "bg-amber-500 text-slate-950" : "bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200"
                        }`}
                        title="Read answer out loud"
                      >
                        {isSpeaking ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                      </button>

                      <span className="text-[11px] font-mono font-bold text-slate-400 tabular-nums">
                        {currentIdx + 1} / {totalInScope}
                      </span>
                    </div>
                  </div>

                  {/* Card Answer Body */}
                  <div className="my-auto text-left px-2 sm:px-4 z-10 max-h-[220px] overflow-y-auto scrollbar-thin space-y-2.5">
                    <p className="text-xs sm:text-base font-medium leading-relaxed text-slate-800 dark:text-slate-100 font-sans whitespace-pre-wrap">
                      {activeCard.answer}
                    </p>
                    {activeCard.awsTip && (
                      <p className="text-xs text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/50 rounded-xl px-3 py-2">
                        Exam Tip: {activeCard.awsTip}
                      </p>
                    )}
                  </div>

                  {/* Card Footer Prompt */}
                  <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800 text-[10px] text-slate-500 dark:text-slate-400 font-mono z-10">
                    <span className="flex items-center gap-1 text-blue-600 dark:text-blue-400 font-bold">
                      <RefreshCw className="w-3 h-3" /> Tap to flip back
                    </span>
                    <span>Rate recall below (FSRS intervals)</span>
                  </div>
                </div>
              </div>
            </div>

            {/* 4-Button FSRS Active Recall Controls */}
            {(() => {
              const intervals = previewFsrsIntervals(fsrsSchedules[activeCard.id], activeCard.id);
              const fsrsButtons: Array<{
                rating: FsrsRating;
                status: "known" | "review";
                label: string;
                interval: string;
                cls: string;
              }> = [
                {
                  rating: "again",
                  status: "review",
                  label: "Again",
                  interval: intervals.again,
                  cls: "bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800/70 text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-950/70",
                },
                {
                  rating: "hard",
                  status: "review",
                  label: "Hard",
                  interval: intervals.hard,
                  cls: "bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800/70 text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-950/70",
                },
                {
                  rating: "good",
                  status: "known",
                  label: "Good",
                  interval: intervals.good,
                  cls: "bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800/70 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-950/70",
                },
                {
                  rating: "easy",
                  status: "known",
                  label: "Easy",
                  interval: intervals.easy,
                  cls: "bg-sky-50 dark:bg-sky-950/40 border-sky-200 dark:border-sky-800/70 text-sky-700 dark:text-sky-300 hover:bg-sky-100 dark:hover:bg-sky-950/70",
                },
              ];

              return (
                <div className="bg-white dark:bg-slate-900 p-4 border border-slate-200 dark:border-slate-800 shadow-xs rounded-2xl space-y-3">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {fsrsButtons.map((btn) => (
                      <button
                        key={btn.rating}
                        type="button"
                        onClick={(e) => handleMark(btn.status, e, btn.rating)}
                        className={`min-h-[48px] px-3 py-2 rounded-xl border flex flex-col items-center justify-center transition-all cursor-pointer ${btn.cls}`}
                      >
                        <span className="text-xs font-extrabold">{btn.label}</span>
                        <span className="text-[10px] font-mono tabular-nums opacity-80">
                          {btn.interval}
                        </span>
                      </button>
                    ))}
                  </div>

                  {/* Navigation Bar & Keyboard Hotkeys */}
                  <div className="flex flex-col sm:flex-row items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                      <span className="font-bold text-slate-700 dark:text-slate-200">Keys:</span>
                      <span className="bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded border border-slate-200 dark:border-slate-700">[Space] Flip</span>
                      <span className="bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded border border-slate-200 dark:border-slate-700">[←/→] Nav</span>
                      <span className="bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded border border-slate-200 dark:border-slate-700">[K] Good</span>
                      <span className="bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded border border-slate-200 dark:border-slate-700">[R] Again</span>
                    </div>

                    <div className="flex items-center gap-2">
                      {onLaunchProfessorDrill && (
                        <button
                          type="button"
                          onClick={() =>
                            onLaunchProfessorDrill({
                              sourceTab: "flashcards",
                              domainId: activeCard.domainId,
                              topic: activeCard.question.slice(0, 72),
                              preferredMode: "socratic",
                              prompt: `Teach me the architecture behind this flashcard: "${activeCard.question}". Key answer: "${activeCard.answer}". Give me a concrete analogy and a CLF-C02 exam checkpoint.`,
                            })
                          }
                          className="min-h-[40px] px-3 py-1.5 rounded-xl border border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/20 text-amber-700 dark:text-amber-300 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                        >
                          <Bot className="w-3.5 h-3.5" /> Ask Professor
                        </button>
                      )}
                      <button
                        onClick={prevCard}
                        className="min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold flex items-center gap-1 transition-all cursor-pointer"
                      >
                        <ChevronLeft className="w-4 h-4" /> Prev
                      </button>
                      <button
                        onClick={nextCard}
                        className="min-h-[40px] px-4 py-1.5 rounded-xl border border-blue-600 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-1 transition-all cursor-pointer shadow-xs"
                      >
                        Next <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })()}

          </div>
        </div>
      ) : viewMode === "grid" ? (
        /* -------------------------------------------------------------------------- */
        /* MODE 2: CHEAT SHEET GRID CATALOG VIEW                                     */
        /* -------------------------------------------------------------------------- */
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredCards.map((card, idx) => {
            const isKnown = studyHistory[card.id] === "known";
            const isReview = studyHistory[card.id] === "review";
            const isExpanded = !!expandedGridCards[card.id];

            return (
              <div
                key={card.id}
                className={`bg-white dark:bg-slate-900 border p-4 rounded-2xl shadow-xs space-y-3 transition-all ${
                  isKnown
                    ? "border-emerald-300 dark:border-emerald-800/70 bg-emerald-50/20 dark:bg-emerald-950/15"
                    : isReview
                    ? "border-amber-300 dark:border-amber-800/70 bg-amber-50/20 dark:bg-amber-950/15"
                    : "border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 text-[11px] font-mono">
                    <span className="font-bold text-slate-500 dark:text-slate-400 tabular-nums">
                      #{idx + 1}
                    </span>
                    <span className="font-bold text-blue-600 dark:text-blue-400 uppercase">
                      · Domain {domains.find((d) => d.id === card.domainId)?.number || "?"}
                    </span>
                    {isKnown && (
                      <span className="font-bold text-emerald-600 dark:text-emerald-400">
                        · ★ Mastered
                      </span>
                    )}
                    {isReview && (
                      <span className="font-bold text-amber-600 dark:text-amber-400">
                        · ⟲ Review
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      onClick={() =>
                        playLesson(
                          {
                            id: `fc-full-${card.id}`,
                            title: card.question.slice(0, 56),
                            module: "Flashcard Cheat Sheet",
                            domainId: card.domainId,
                            text: `Question: ${card.question}. Answer: ${card.answer}`,
                          },
                          { toggleIfSame: true }
                        )
                      }
                      className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                        isGlobalPlaying && currentLesson?.id === `fc-full-${card.id}`
                          ? "bg-amber-500 text-slate-950"
                          : "text-slate-400 hover:text-slate-800 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
                      }`}
                      title="Listen to flashcard"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                    </button>

                    {(card.id.startsWith("custom-") || card.id.startsWith("minted-") || card.id.startsWith("trap-")) && (
                      <button
                        onClick={(e) => handleDeleteCustomCard(card.id, e)}
                        className="text-slate-400 hover:text-red-600 transition-colors p-1 cursor-pointer"
                        title="Delete custom card"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <div>
                  <h4 className="text-xs font-bold text-slate-900 dark:text-white leading-snug">
                    {card.question}
                  </h4>
                </div>

                {isExpanded ? (
                  <div className="p-3 bg-slate-900 dark:bg-slate-950 text-slate-100 text-xs leading-relaxed rounded-xl border border-slate-800 animate-fade-in font-sans whitespace-pre-wrap">
                    <div className="text-[9px] text-emerald-400 font-mono font-bold uppercase mb-1">
                      Answer Key:
                    </div>
                    {card.answer}
                  </div>
                ) : (
                  <button
                    onClick={() => toggleGridAnswer(card.id)}
                    className="text-[11px] font-bold text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" /> Show Answer
                  </button>
                )}

                {isExpanded && (
                  <button
                    onClick={() => toggleGridAnswer(card.id)}
                    className="text-[11px] font-bold text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 flex items-center gap-1 cursor-pointer"
                  >
                    <EyeOff className="w-3.5 h-3.5" /> Hide Answer
                  </button>
                )}

                <div className="flex items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <button
                    onClick={() => onMarkCard(card.id, "known", "good")}
                    className={`px-2.5 py-1 text-[10px] font-bold rounded-lg border cursor-pointer ${
                      isKnown
                        ? "bg-emerald-600 text-white border-emerald-700"
                        : "bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-emerald-50 dark:hover:bg-emerald-950/30"
                    }`}
                  >
                    ★ Good
                  </button>
                  <button
                    onClick={() => onMarkCard(card.id, "review", "again")}
                    className={`px-2.5 py-1 text-[10px] font-bold rounded-lg border cursor-pointer ${
                      isReview
                        ? "bg-amber-500 text-slate-950 border-amber-600"
                        : "bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-amber-50 dark:hover:bg-amber-950/30"
                    }`}
                  >
                    ⟲ Again
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* -------------------------------------------------------------------------- */
        /* MODE 3: PYTHON JUPYTER NOTEBOOK EXPORTER                                 */
        /* -------------------------------------------------------------------------- */
        <div className="bg-[#1E293B] rounded-sm shadow-md flex flex-col overflow-hidden h-[450px]">
          <div className="bg-[#0F172A] px-4 py-3 flex items-center justify-between border-b border-white/5 shrink-0">
            <div className="flex items-center space-x-2">
              <div className="w-2.5 h-2.5 rounded-full bg-red-500/80"></div>
              <div className="w-2.5 h-2.5 rounded-full bg-yellow-500/80"></div>
              <div className="w-2.5 h-2.5 rounded-full bg-emerald-500/80"></div>
              <span className="text-xs text-slate-300 font-mono pl-1 font-bold">
                aws_clf_c02_flashcards.py ({filteredCards.length} Cards in Scope)
              </span>
            </div>

            <button
              onClick={handleCopyPython}
              className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold font-mono rounded transition-colors ${
                copied
                  ? "bg-emerald-600 text-white border border-emerald-500"
                  : "bg-slate-800 text-slate-200 hover:bg-slate-700 border border-slate-700"
              }`}
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" /> COPIED SNIPPET
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" /> COPY PYTHON ARRAY
                </>
              )}
            </button>
          </div>

          <div className="p-4 font-mono text-xs leading-relaxed overflow-y-auto flex-1 text-slate-300 scrollbar-thin">
            <p className="text-slate-500 mb-2"># Copying code representing active filtered scope ({filteredCards.length} cards)</p>
            <p className="text-[#FF9900] font-bold">cards = [</p>
            {filteredCards.map((fc) => {
              const qShort = fc.question.length > 60 ? fc.question.slice(0, 60) + "..." : fc.question;
              const aShort = fc.answer.length > 50 ? fc.answer.slice(0, 50) + "..." : fc.answer;
              return (
                <div key={fc.id} className="pl-4 text-emerald-400 py-0.5 hover:bg-slate-800/40 transition-colors rounded-xs" title={fc.question}>
                  (<span className="text-amber-300">"{qShort}"</span>, <span className="text-blue-300">"{aShort}"</span>),
                </div>
              );
            })}
            <p className="text-[#FF9900] font-bold">]</p>
            <p className="mt-4 text-slate-500"># Plug this directly into your Python active-recall study script!</p>
          </div>
        </div>
      )}

      {/* CREATE CUSTOM FLASHCARD MODAL */}
      {showCreateModal && (
        <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-md flex items-center justify-center p-4 z-50 animate-fade-in">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 w-full max-w-lg p-6 rounded-2xl shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <Plus className="w-5 h-5 text-blue-600 dark:text-blue-400" />
                <h3 className="font-bold text-slate-900 dark:text-white text-sm">Create Custom AWS Flashcard</h3>
              </div>
              <button
                onClick={() => setShowCreateModal(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateCard} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  AWS Exam Domain:
                </label>
                <select
                  value={newDomainId}
                  onChange={(e) => setNewDomainId(e.target.value)}
                  className="w-full p-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-800 dark:text-slate-100 rounded-xl focus:outline-none focus:border-blue-500"
                >
                  {domains.map((dom) => (
                    <option key={dom.id} value={dom.id}>
                      Domain {dom.number}: {dom.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Question / Scenario:
                </label>
                <textarea
                  rows={3}
                  required
                  placeholder="e.g. Which AWS service provides a fully managed relational database with automated Multi-AZ failover?"
                  value={newQuestion}
                  onChange={(e) => setNewQuestion(e.target.value)}
                  className="w-full p-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-900 dark:text-white rounded-xl focus:outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Official Answer & Key Takeaways:
                </label>
                <textarea
                  rows={4}
                  required
                  placeholder="e.g. Amazon RDS (or Amazon Aurora). It handles server provisioning, OS patching, backups, and failover."
                  value={newAnswer}
                  onChange={(e) => setNewAnswer(e.target.value)}
                  className="w-full p-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-900 dark:text-white rounded-xl focus:outline-none focus:border-blue-500"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-4 py-2 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl shadow-xs transition-colors cursor-pointer"
                >
                  Save Flashcard
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* INTERACTIVE KNOWLEDGE CHECK MODAL */}
      {showKnowledgeCheck && (
        <InteractiveKnowledgeCheck
          onClose={() => setShowKnowledgeCheck(false)}
          onComplete={(score) => {
            console.log("Knowledge check completed with score:", score);
          }}
        />
      )}

    </div>
  );
};
