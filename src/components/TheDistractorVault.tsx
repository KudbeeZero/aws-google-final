import React, { useState, useMemo, useCallback, useEffect } from "react";
import { User } from "firebase/auth";
import {
  Search,
  ShieldAlert,
  HelpCircle,
  CheckCircle2,
  Bookmark,
  Volume2,
  Sparkles,
  Zap,
  Check,
  X,
  Copy,
  Filter,
  Headphones,
  Bot,
  Loader2,
  Layers,
  Table2,
  RefreshCw,
  PlusCircle,
} from "lucide-react";
import { DistractorItem } from "../types";
import {
  DistractorLiveScenario,
  DistractorProgressRecord,
  ProfessorDrillIntent,
} from "../types/studyLoop";
import { useAudioLesson } from "../contexts/AudioLessonContext";
import { useAgentWorkforce } from "../contexts/AgentWorkforceContext";
import {
  getDistractorProgressFromFirestore,
  syncDistractorProgressToFirestore,
} from "../lib/firebase";
import { mintCustomFlashcardRecord } from "../services/fsrsService";
import { addXP } from "../services/gamificationService";
import { triggerHaptic } from "../utils/haptics";

interface TheDistractorVaultProps {
  vaultItems: DistractorItem[];
  user?: User | null;
  certTrack?: "CLF-C02" | "SAA-C03";
  savedState?: any;
  onSaveState?: (state: any) => void;
  onLaunchProfessorDrill?: (intent: Omit<ProfessorDrillIntent, "id" | "createdAt">) => void;
}

const DISTRACTOR_PROGRESS_KEY = "aws_distractor_progress_v1";
const DISTRACTOR_MINTED_KEY = "aws_distractor_minted_pairs_v1";

function mapCategoryToDomainId(category: string): string {
  const lower = (category || "").toLowerCase();
  if (lower.includes("security") || lower.includes("compliance") || lower.includes("identity")) {
    return "security-compliance";
  }
  if (lower.includes("billing") || lower.includes("cost") || lower.includes("pricing") || lower.includes("support")) {
    return "billing-pricing";
  }
  if (lower.includes("concept") || lower.includes("architecture") || lower.includes("well-architected")) {
    return "cloud-concepts";
  }
  return "cloud-technology";
}

function buildLocalFallbackScenario(item: DistractorItem, variantSeed: number): DistractorLiveScenario {
  const useServiceBTarget = variantSeed % 2 === 1;
  return {
    pairId: item.id,
    vignette: useServiceBTarget
      ? `An engineering lead must satisfy this exact requirement: "${item.serviceBUsage}" Which AWS option is the precise fit while avoiding common exam distractors?`
      : `A cloud architect is designing a workload with this strict mandate: "${item.serviceAUsage}" Which AWS choice directly fulfills this requirement?`,
    options: [
      { key: "A", label: item.serviceA },
      { key: "B", label: item.serviceB },
      { key: "C", label: `${item.serviceA} combined with manual bastion scripting` },
      { key: "D", label: "Disable managed automation and maintain static EC2 nodes" },
    ],
    correctKey: useServiceBTarget ? "B" : "A",
    trapDissection: item.keyTrap,
    examKeywordCue: item.keyTrap.split(/[.;:]/)[0]?.slice(0, 72) || `${item.serviceA} vs ${item.serviceB}`,
    cached: false,
    generatedAt: new Date().toISOString(),
  };
}

export const TheDistractorVault: React.FC<TheDistractorVaultProps> = ({
  vaultItems,
  user,
  certTrack = "CLF-C02",
  savedState,
  onSaveState,
  onLaunchProfessorDrill,
}) => {
  const [searchTerm, setSearchTerm] = useState<string>(savedState?.searchTerm || "");
  const [selectedCategory, setSelectedCategory] = useState<string>(savedState?.selectedCategory || "all");
  const [filterView, setFilterView] = useState<"all" | "flagged" | "mastered">(savedState?.filterView || "all");
  const [displayMode, setDisplayMode] = useState<"cards" | "matrix">("cards");

  const [progressMap, setProgressMap] = useState<Record<string, DistractorProgressRecord>>(() => {
    try {
      const raw = localStorage.getItem(DISTRACTOR_PROGRESS_KEY);
      if (raw) return JSON.parse(raw);
    } catch {}
    return {};
  });

  const [mintedPairIds, setMintedPairIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(DISTRACTOR_MINTED_KEY);
      if (raw) return JSON.parse(raw);
    } catch {}
    return [];
  });

  const [masteredIds, setMasteredIds] = useState<string[]>(() => savedState?.masteredIds || []);
  const [flaggedIds, setFlaggedIds] = useState<string[]>(() => savedState?.flaggedIds || []);

  // Live AI Trap Challenge state per expanded pair
  const [activeQuizTrapId, setActiveQuizTrapId] = useState<string | null>(null);
  const [liveScenarioByPair, setLiveScenarioByPair] = useState<Record<string, DistractorLiveScenario>>({});
  const [scenarioVariantByPair, setScenarioVariantByPair] = useState<Record<string, number>>({});
  const [scenarioLoadingPair, setScenarioLoadingPair] = useState<string | null>(null);
  const [quizSelectedOption, setQuizSelectedOption] = useState<"A" | "B" | "C" | "D" | null>(null);
  const [quizSubmitted, setQuizSubmitted] = useState<boolean>(false);

  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [mintToast, setMintToast] = useState<string | null>(null);

  const { playLesson, playQueue, currentLesson, isPlaying: isGlobalPlaying } = useAudioLesson();
  const { dispatchStudyEvent } = useAgentWorkforce();

  const activeSpeakingId =
    isGlobalPlaying && currentLesson?.id.startsWith("trap-")
      ? currentLesson.id.replace("trap-", "")
      : null;

  // Hydrate Firestore Distractor progress on sign-in and reconcile with local/savedState
  useEffect(() => {
    if (!user?.uid) return;
    let cancelled = false;
    getDistractorProgressFromFirestore(user.uid)
      .then((cloudMap) => {
        if (cancelled || !cloudMap || Object.keys(cloudMap).length === 0) return;
        setProgressMap((prev) => {
          const merged = { ...prev, ...cloudMap };
          try {
            localStorage.setItem(DISTRACTOR_PROGRESS_KEY, JSON.stringify(merged));
          } catch {}
          return merged;
        });
        const cloudMastered = Object.values(cloudMap)
          .filter((r) => r.mastered)
          .map((r) => r.pairId);
        const cloudFlagged = Object.values(cloudMap)
          .filter((r) => r.flagged)
          .map((r) => r.pairId);

        setMasteredIds((prev) => Array.from(new Set([...prev, ...cloudMastered])));
        setFlaggedIds((prev) => Array.from(new Set([...prev, ...cloudFlagged])));
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [user?.uid]);

  const persistState = useCallback(
    (updates: Partial<any>) => {
      if (onSaveState) {
        onSaveState({
          searchTerm,
          selectedCategory,
          filterView,
          masteredIds,
          flaggedIds,
          ...updates,
        });
      }
    },
    [searchTerm, selectedCategory, filterView, masteredIds, flaggedIds, onSaveState]
  );

  const savePairProgress = useCallback(
    (pairId: string, updater: (curr: DistractorProgressRecord) => DistractorProgressRecord) => {
      setProgressMap((prev) => {
        const current: DistractorProgressRecord = prev[pairId] || {
          pairId,
          mastered: masteredIds.includes(pairId),
          flagged: flaggedIds.includes(pairId),
          aiTrapAttempts: 0,
          aiTrapCorrect: 0,
          updatedAt: new Date().toISOString(),
        };
        const updated = {
          ...updater(current),
          pairId,
          updatedAt: new Date().toISOString(),
        };
        const nextMap = { ...prev, [pairId]: updated };
        try {
          localStorage.setItem(DISTRACTOR_PROGRESS_KEY, JSON.stringify(nextMap));
        } catch {}
        if (user?.uid) {
          syncDistractorProgressToFirestore(user.uid, updated).catch(() => {});
        }
        return nextMap;
      });
    },
    [user?.uid, masteredIds, flaggedIds]
  );

  const toggleMastered = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    triggerHaptic("light");
    const item = vaultItems.find((v) => v.id === id);
    const willBeMastered = !masteredIds.includes(id);
    setMasteredIds((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      persistState({ masteredIds: next });
      return next;
    });
    savePairProgress(id, (curr) => ({ ...curr, mastered: willBeMastered }));
    if (item) {
      dispatchStudyEvent({
        sourceTab: "vault",
        domainId: mapCategoryToDomainId(item.category),
        topic: `${item.serviceA} vs ${item.serviceB}`,
        outcome: willBeMastered ? "mastered" : "review",
      });
    }
  };

  const toggleFlagged = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    triggerHaptic("light");
    const willBeFlagged = !flaggedIds.includes(id);
    setFlaggedIds((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      persistState({ flaggedIds: next });
      return next;
    });
    savePairProgress(id, (curr) => ({ ...curr, flagged: willBeFlagged }));
  };

  const handleNarrate = (item: DistractorItem, e: React.MouseEvent) => {
    e.stopPropagation();
    triggerHaptic("light");
    const narrationText = `AWS Exam Distractor Trap. Comparing ${item.serviceA} versus ${item.serviceB}. ${item.serviceA}: ${item.serviceAUsage}. ${item.serviceB}: ${item.serviceBUsage}. Exam trap warning: ${item.keyTrap}`;
    playLesson(
      {
        id: `trap-${item.id}`,
        title: `${item.serviceA} vs ${item.serviceB}`,
        module: "Distractor Vault",
        subtitle: item.category,
        text: narrationText,
      },
      { toggleIfSame: true }
    );
  };

  const handleCopyTrap = (item: DistractorItem, e: React.MouseEvent) => {
    e.stopPropagation();
    triggerHaptic("light");
    const textToCopy = `AWS Exam Distractor: ${item.title}\n• Option A (${item.serviceA}): ${item.serviceAUsage}\n• Option B (${item.serviceB}): ${item.serviceBUsage}\nExam Trap: ${item.keyTrap}`;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard
        .writeText(textToCopy)
        .then(() => {
          setCopiedId(item.id);
          setTimeout(() => setCopiedId(null), 2000);
        })
        .catch(() => {});
    } else {
      setCopiedId(item.id);
      setTimeout(() => setCopiedId(null), 2000);
    }
  };

  const handleMintFlashcard = (item: DistractorItem) => {
    triggerHaptic("medium");
    mintCustomFlashcardRecord({
      domainId: mapCategoryToDomainId(item.category),
      question: `Exam Distractor Trap (${item.category}): When should you choose ${item.serviceA} instead of ${item.serviceB}?`,
      answer: `${item.serviceA}: ${item.serviceAUsage}\n\nVs. ${item.serviceB}: ${item.serviceBUsage}`,
      awsTip: item.keyTrap,
      difficulty: "Hard",
    });

    setMintedPairIds((prev) => {
      const next = prev.includes(item.id) ? prev : [...prev, item.id];
      try {
        localStorage.setItem(DISTRACTOR_MINTED_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });

    savePairProgress(item.id, (curr) => ({
      ...curr,
      flagged: true,
    }));

    if (!flaggedIds.includes(item.id)) {
      setFlaggedIds((prev) => {
        const next = [...prev, item.id];
        persistState({ flaggedIds: next });
        return next;
      });
    }

    setMintToast(`Minted "${item.serviceA} vs ${item.serviceB}" into FSRS Active Recall (Due Today)`);
    setTimeout(() => setMintToast(null), 3400);
  };

  const loadLiveAiTrapScenario = useCallback(
    async (item: DistractorItem, variantSeed: number) => {
      setScenarioLoadingPair(item.id);
      setQuizSelectedOption(null);
      setQuizSubmitted(false);
      try {
        const res = await fetch("/api/gemini/distractor-scenario", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            pairId: item.id,
            serviceA: item.serviceA,
            serviceB: item.serviceB,
            serviceAUsage: item.serviceAUsage,
            serviceBUsage: item.serviceBUsage,
            keyTrap: item.keyTrap,
            certTrack,
            variantSeed,
          }),
        });
        if (!res.ok) throw new Error("Failed to generate scenario");
        const data = (await res.json()) as DistractorLiveScenario;
        setLiveScenarioByPair((prev) => ({ ...prev, [item.id]: data }));
        setScenarioVariantByPair((prev) => ({ ...prev, [item.id]: variantSeed }));
      } catch {
        const fallback = buildLocalFallbackScenario(item, variantSeed);
        setLiveScenarioByPair((prev) => ({ ...prev, [item.id]: fallback }));
        setScenarioVariantByPair((prev) => ({ ...prev, [item.id]: variantSeed }));
      } finally {
        setScenarioLoadingPair(null);
      }
    },
    [certTrack]
  );

  const handleOpenLiveChallenge = (item: DistractorItem) => {
    triggerHaptic("light");
    if (activeQuizTrapId === item.id) {
      setActiveQuizTrapId(null);
      setQuizSelectedOption(null);
      setQuizSubmitted(false);
      return;
    }
    setActiveQuizTrapId(item.id);
    setQuizSelectedOption(null);
    setQuizSubmitted(false);
    if (!liveScenarioByPair[item.id]) {
      const seed = (scenarioVariantByPair[item.id] ?? 0) + 1;
      loadLiveAiTrapScenario(item, seed);
    }
  };

  const categories: string[] = useMemo(() => {
    return ["all", ...(Array.from(new Set(vaultItems.map((item) => item.category))) as string[])];
  }, [vaultItems]);

  const filteredItems = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return vaultItems.filter((item) => {
      const matchesSearch =
        !q ||
        item.title.toLowerCase().includes(q) ||
        item.serviceA.toLowerCase().includes(q) ||
        item.serviceB.toLowerCase().includes(q) ||
        item.keyTrap.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q);

      const matchesCategory = selectedCategory === "all" || item.category === selectedCategory;

      const matchesFilterView =
        filterView === "all"
          ? true
          : filterView === "flagged"
          ? flaggedIds.includes(item.id)
          : masteredIds.includes(item.id);

      return matchesSearch && matchesCategory && matchesFilterView;
    });
  }, [vaultItems, searchTerm, selectedCategory, filterView, flaggedIds, masteredIds]);

  const masteredCount = masteredIds.length;
  const totalCount = vaultItems.length;
  const masteryPercentage = totalCount > 0 ? Math.round((masteredCount / totalCount) * 100) : 0;

  const totalAiAttempts = Object.values(progressMap).reduce((sum, r) => sum + (r.aiTrapAttempts || 0), 0);
  const totalAiCorrect = Object.values(progressMap).reduce((sum, r) => sum + (r.aiTrapCorrect || 0), 0);
  const aiAccuracyPct = totalAiAttempts > 0 ? Math.round((totalAiCorrect / totalAiAttempts) * 100) : 0;

  return (
    <div className="space-y-6 pb-12">
      {/* Dual-Theme Studio Header */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 shadow-xs space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-2 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2">
              <div className="w-9 h-9 rounded-xl bg-amber-500/15 dark:bg-amber-500/20 border border-amber-500/30 flex items-center justify-center text-amber-600 dark:text-amber-400">
                <ShieldAlert className="w-5 h-5" />
              </div>
              <div>
                <div className="text-[11px] font-mono font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                  {certTrack} Trap Buster · Head-to-Head Matrix & Live AI Traps
                </div>
                <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
                  The Distractor Vault
                </h2>
              </div>
            </div>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              AWS exams pair nearly identical services to catch keyword slips. Inspect structured side-by-side diffs, run live AI trap scenarios, or mint tricky pairs straight into your FSRS deck.
            </p>
          </div>

          {/* Numeric Telemetry Readouts */}
          <div className="grid grid-cols-3 gap-2.5 shrink-0">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/70 px-3.5 py-2.5">
              <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Mastered
              </div>
              <div className="text-base sm:text-lg font-black font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                {masteredCount}/{totalCount}
              </div>
              <div className="text-[10px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                {masteryPercentage}% Ready
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/70 px-3.5 py-2.5">
              <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Live AI Win
              </div>
              <div className="text-base sm:text-lg font-black font-mono tabular-nums text-amber-600 dark:text-amber-400">
                {totalAiAttempts > 0 ? `${aiAccuracyPct}%` : "—"}
              </div>
              <div className="text-[10px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                {totalAiAttempts} Drills
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/70 px-3.5 py-2.5">
              <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Flagged
              </div>
              <div className="text-base sm:text-lg font-black font-mono tabular-nums text-slate-900 dark:text-white">
                {flaggedIds.length}
              </div>
              <div className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                Watchlist
              </div>
            </div>
          </div>
        </div>

        {/* Mint Confirmation Banner */}
        {mintToast && (
          <div className="rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 px-4 py-2.5 text-xs font-bold text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{mintToast}</span>
          </div>
        )}

        {/* Filter, Search, Mode Switcher & Listen All */}
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div className="flex-1 min-w-0 relative">
            <div className="absolute inset-y-0 left-3.5 flex items-center pointer-events-none text-slate-400">
              <Search className="w-4 h-4" />
            </div>
            <input
              type="text"
              placeholder="Search services, traps, or keywords (e.g., Shield, NACL, Secrets Manager)..."
              value={searchTerm}
              onChange={(e) => {
                const val = e.target.value;
                setSearchTerm(val);
                persistState({ searchTerm: val });
              }}
              className="w-full min-h-[44px] pl-10 pr-10 py-2 border border-slate-200 dark:border-slate-700 rounded-xl text-xs sm:text-sm focus:ring-2 focus:ring-amber-500/40 focus:border-amber-500 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => {
                  setSearchTerm("");
                  persistState({ searchTerm: "" });
                }}
                aria-label="Clear search"
                className="absolute inset-y-0 right-2 min-w-[40px] flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Display Mode Switcher */}
            <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-1">
              <button
                type="button"
                onClick={() => {
                  triggerHaptic("light");
                  setDisplayMode("cards");
                }}
                className={`min-h-[40px] px-3 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-all ${
                  displayMode === "cards"
                    ? "bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 shadow-xs"
                    : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                <span>Cards</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  triggerHaptic("light");
                  setDisplayMode("matrix");
                }}
                className={`min-h-[40px] px-3 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-all ${
                  displayMode === "matrix"
                    ? "bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 shadow-xs"
                    : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                <Table2 className="w-3.5 h-3.5" />
                <span>Spec Matrix</span>
              </button>
            </div>

            {/* Status Filter Buttons */}
            <div className="inline-flex flex-wrap rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-1 gap-1">
              <button
                type="button"
                onClick={() => {
                  setFilterView("all");
                  persistState({ filterView: "all" });
                }}
                className={`min-h-[40px] px-3 rounded-lg text-xs font-bold cursor-pointer transition-all ${
                  filterView === "all"
                    ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs"
                    : "text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
                }`}
              >
                All ({vaultItems.length})
              </button>
              <button
                type="button"
                onClick={() => {
                  setFilterView("flagged");
                  persistState({ filterView: "flagged" });
                }}
                className={`min-h-[40px] px-3 rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer transition-all ${
                  filterView === "flagged"
                    ? "bg-amber-500 text-slate-950 shadow-xs"
                    : "text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
                }`}
              >
                <Bookmark className="w-3.5 h-3.5" />
                <span>Flagged ({flaggedIds.length})</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setFilterView("mastered");
                  persistState({ filterView: "mastered" });
                }}
                className={`min-h-[40px] px-3 rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer transition-all ${
                  filterView === "mastered"
                    ? "bg-emerald-600 text-white shadow-xs"
                    : "text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
                }`}
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Mastered ({masteredIds.length})</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                if (filteredItems.length === 0) return;
                triggerHaptic("light");
                playQueue(
                  filteredItems.map((item) => ({
                    id: `trap-${item.id}`,
                    title: `${item.serviceA} vs ${item.serviceB}`,
                    module: "Distractor Vault",
                    subtitle: item.category,
                    text: `AWS Exam Distractor Trap. Comparing ${item.serviceA} versus ${item.serviceB}. ${item.serviceA}: ${item.serviceAUsage}. ${item.serviceB}: ${item.serviceBUsage}. Exam trap warning: ${item.keyTrap}`,
                  }))
                );
              }}
              className="min-h-[44px] px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 hover:opacity-90 transition-all cursor-pointer"
            >
              <Headphones className="w-4 h-4" />
              <span>Listen All</span>
            </button>
          </div>
        </div>

        {/* Category Filter Buttons */}
        <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 mr-1.5 flex items-center gap-1">
            <Filter className="w-3.5 h-3.5" />
            Domain:
          </span>
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => {
                triggerHaptic("light");
                setSelectedCategory(cat);
                persistState({ selectedCategory: cat });
              }}
              className={`min-h-[38px] px-3 py-1.5 text-xs font-semibold rounded-lg border cursor-pointer transition-all ${
                selectedCategory === cat
                  ? "bg-amber-500 text-slate-950 font-bold border-amber-500"
                  : "bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700"
              }`}
            >
              {cat === "all" ? "All Domains" : cat}
            </button>
          ))}
        </div>
      </div>

      {/* Filtered Results */}
      {filteredItems.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-10 text-center rounded-2xl shadow-xs space-y-3">
          <HelpCircle className="w-10 h-10 text-slate-300 dark:text-slate-700 mx-auto" />
          <h4 className="font-bold text-slate-800 dark:text-slate-100 text-sm">No exam traps match your filters</h4>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto leading-relaxed">
            Clear your search query or reset filters to explore all {vaultItems.length} curated {certTrack} service distinctions.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearchTerm("");
              setSelectedCategory("all");
              setFilterView("all");
              persistState({ searchTerm: "", selectedCategory: "all", filterView: "all" });
            }}
            className="min-h-[44px] px-5 py-2 bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 font-bold text-xs rounded-xl cursor-pointer"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="space-y-5">
          {filteredItems.map((item) => {
            const isMastered = masteredIds.includes(item.id);
            const isFlagged = flaggedIds.includes(item.id);
            const isSpeaking = activeSpeakingId === item.id;
            const isQuizOpen = activeQuizTrapId === item.id;
            const rec = progressMap[item.id];
            const liveScenario = liveScenarioByPair[item.id];
            const isLoadingScenario = scenarioLoadingPair === item.id;
            const variantSeed = scenarioVariantByPair[item.id] ?? 1;

            return (
              <div
                key={item.id}
                className={`bg-white dark:bg-slate-900 border rounded-2xl shadow-xs transition-all overflow-hidden ${
                  isMastered
                    ? "border-emerald-300 dark:border-emerald-800/70"
                    : isFlagged
                    ? "border-amber-300 dark:border-amber-700/70"
                    : "border-slate-200 dark:border-slate-800"
                }`}
              >
                {/* Pair Header */}
                <div className="bg-slate-50/90 dark:bg-slate-950/70 px-4 sm:px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div className="space-y-0.5 min-w-0">
                    <div className="text-[11px] font-mono font-bold text-amber-600 dark:text-amber-400 uppercase tracking-wider flex flex-wrap items-center gap-2">
                      <span>{item.category}</span>
                      {rec && rec.aiTrapAttempts > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums text-slate-500 dark:text-slate-400">
                            AI Traps: {rec.aiTrapCorrect}/{rec.aiTrapAttempts}
                          </span>
                        </>
                      )}
                      {mintedPairIds.includes(item.id) && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-emerald-600 dark:text-emerald-400">FSRS Card Minted</span>
                        </>
                      )}
                    </div>
                    <h3 className="font-extrabold text-slate-900 dark:text-white text-sm sm:text-base tracking-tight">
                      {item.title}
                    </h3>
                  </div>

                  {/* Card Header Controls (>= 44px touch targets) */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={(e) => handleNarrate(item, e)}
                      title="Listen to audio breakdown"
                      aria-label={`Listen to ${item.title}`}
                      className={`min-h-[44px] min-w-[44px] px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                        isSpeaking
                          ? "bg-amber-500 text-slate-950 border-amber-500"
                          : "bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-amber-400"
                      }`}
                    >
                      <Volume2 className="w-4 h-4" />
                      <span className="hidden sm:inline">{isSpeaking ? "Playing" : "Listen"}</span>
                    </button>

                    <button
                      type="button"
                      onClick={(e) => handleCopyTrap(item, e)}
                      title="Copy trap summary"
                      aria-label={`Copy ${item.title}`}
                      className="min-h-[44px] min-w-[44px] px-3 rounded-xl bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600 flex items-center justify-center gap-1.5 text-xs font-bold cursor-pointer"
                    >
                      {copiedId === item.id ? (
                        <Check className="w-4 h-4 text-emerald-500" />
                      ) : (
                        <Copy className="w-4 h-4" />
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={(e) => toggleFlagged(item.id, e)}
                      title={isFlagged ? "Remove from watchlist" : "Flag as high-risk trap"}
                      aria-label={isFlagged ? "Unflag trap" : "Flag trap"}
                      className={`min-h-[44px] min-w-[44px] px-3 rounded-xl border flex items-center justify-center gap-1.5 text-xs font-bold cursor-pointer transition-all ${
                        isFlagged
                          ? "bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-300 dark:border-amber-700"
                          : "bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-700 hover:text-amber-500"
                      }`}
                    >
                      <Bookmark className={`w-4 h-4 ${isFlagged ? "fill-current" : ""}`} />
                    </button>

                    <button
                      type="button"
                      onClick={(e) => toggleMastered(item.id, e)}
                      className={`min-h-[44px] px-3.5 rounded-xl text-xs font-bold border flex items-center gap-1.5 cursor-pointer transition-all ${
                        isMastered
                          ? "bg-emerald-600 text-white border-emerald-600"
                          : "bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-emerald-500 hover:text-emerald-600 dark:hover:text-emerald-400"
                      }`}
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>{isMastered ? "Mastered" : "Mark Mastered"}</span>
                    </button>
                  </div>
                </div>

                {/* Comparison Content: Cards Mode vs Head-to-Head Spec Matrix */}
                {displayMode === "cards" ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-slate-100 dark:divide-slate-800">
                    <div className="p-4 sm:p-5 space-y-2 bg-sky-50/40 dark:bg-sky-950/10">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-black text-sky-700 dark:text-sky-400 uppercase tracking-wider font-mono">
                          Option A · {item.serviceA}
                        </span>
                      </div>
                      <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                        {item.serviceAUsage}
                      </p>
                    </div>

                    <div className="p-4 sm:p-5 space-y-2 bg-indigo-50/40 dark:bg-indigo-950/10">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-black text-indigo-700 dark:text-indigo-400 uppercase tracking-wider font-mono">
                          Option B · {item.serviceB}
                        </span>
                      </div>
                      <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                        {item.serviceBUsage}
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs sm:text-sm">
                      <thead>
                        <tr className="bg-slate-50 dark:bg-slate-950/60 border-b border-slate-200 dark:border-slate-800 text-[11px] font-mono uppercase tracking-wider text-slate-500 dark:text-slate-400">
                          <th className="py-2.5 px-4 w-36">Dimension</th>
                          <th className="py-2.5 px-4 text-sky-700 dark:text-sky-400">Option A: {item.serviceA}</th>
                          <th className="py-2.5 px-4 text-indigo-700 dark:text-indigo-400">Option B: {item.serviceB}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        <tr>
                          <td className="py-3 px-4 font-bold text-slate-600 dark:text-slate-300 align-top">
                            Core Mandate
                          </td>
                          <td className="py-3 px-4 text-slate-700 dark:text-slate-200 leading-relaxed align-top">
                            {item.serviceAUsage}
                          </td>
                          <td className="py-3 px-4 text-slate-700 dark:text-slate-200 leading-relaxed align-top">
                            {item.serviceBUsage}
                          </td>
                        </tr>
                        <tr>
                          <td className="py-3 px-4 font-bold text-slate-600 dark:text-slate-300 align-top">
                            Exam Domain
                          </td>
                          <td className="py-3 px-4 font-mono text-xs text-slate-600 dark:text-slate-300" colSpan={2}>
                            {item.category} · {certTrack} High-Frequency Pair
                          </td>
                        </tr>
                        <tr>
                          <td className="py-3 px-4 font-bold text-amber-700 dark:text-amber-400 align-top">
                            Trap Signal
                          </td>
                          <td className="py-3 px-4 text-slate-800 dark:text-slate-100 leading-relaxed font-medium" colSpan={2}>
                            {item.keyTrap}
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                )}

                {/* Exam Trap Breakdown + Study Loop Actions */}
                <div className="bg-amber-50/70 dark:bg-amber-950/20 p-4 sm:p-5 border-t border-slate-100 dark:border-slate-800 space-y-3">
                  <div className="flex items-start gap-3">
                    <ShieldAlert className="w-4 h-4 text-amber-600 dark:text-amber-400 mt-0.5 shrink-0" />
                    <div className="space-y-1 flex-1 min-w-0">
                      <span className="font-extrabold text-amber-900 dark:text-amber-300 uppercase tracking-wider block text-[11px]">
                        How to Tell Them Apart on the Exam
                      </span>
                      <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                        {item.keyTrap}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => handleOpenLiveChallenge(item)}
                      className={`min-h-[44px] px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-all ${
                        isQuizOpen
                          ? "bg-slate-900 dark:bg-slate-800 text-white"
                          : "bg-amber-500 hover:bg-amber-400 text-slate-950"
                      }`}
                    >
                      <Zap className="w-3.5 h-3.5" />
                      <span>{isQuizOpen ? "Hide Live AI Trap" : "Live AI Trap Scenario"}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleMintFlashcard(item)}
                      className="min-h-[44px] px-4 py-2 rounded-xl text-xs font-bold border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-emerald-500 text-slate-800 dark:text-slate-100 flex items-center gap-1.5 cursor-pointer transition-all"
                    >
                      <PlusCircle className="w-3.5 h-3.5 text-emerald-500" />
                      <span>{mintedPairIds.includes(item.id) ? "Re-Queue in FSRS" : "Mint Trap Flashcard"}</span>
                    </button>

                    {onLaunchProfessorDrill && (
                      <button
                        type="button"
                        onClick={() => {
                          triggerHaptic("medium");
                          onLaunchProfessorDrill({
                            sourceTab: "vault",
                            topic: `${item.serviceA} vs ${item.serviceB}`,
                            preferredMode: "distractor",
                            summonAgent: "trapmaster",
                            prompt: `Contrast ${item.serviceA} vs ${item.serviceB} for the ${certTrack} exam. Call out the exact keyword trap ("${item.keyTrap}") and quiz me with a tricky distractor checkpoint.`,
                          });
                        }}
                        className="min-h-[44px] px-4 py-2 rounded-xl text-xs font-bold border border-amber-300 dark:border-amber-800 bg-white dark:bg-slate-900 hover:border-amber-500 text-slate-800 dark:text-slate-100 flex items-center gap-1.5 cursor-pointer transition-all"
                      >
                        <Bot className="w-3.5 h-3.5 text-amber-500" />
                        <span>Drill with Professor Cloud</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Live AI Trap Scenario Sandbox */}
                {isQuizOpen && (
                  <div className="bg-slate-900 dark:bg-slate-950 border-t border-slate-800 p-4 sm:p-5 text-white space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono font-bold text-xs text-amber-400 flex items-center gap-1.5">
                        <Sparkles className="w-4 h-4" />
                        Live AI Trap Checkpoint · Variant #{variantSeed}
                      </span>
                      <button
                        type="button"
                        disabled={isLoadingScenario}
                        onClick={() => {
                          triggerHaptic("light");
                          loadLiveAiTrapScenario(item, variantSeed + 1);
                        }}
                        className="min-h-[38px] px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-xs font-bold text-slate-100 flex items-center gap-1.5 cursor-pointer"
                      >
                        {isLoadingScenario ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <RefreshCw className="w-3.5 h-3.5" />
                        )}
                        <span>Next Variant</span>
                      </button>
                    </div>

                    {isLoadingScenario || !liveScenario ? (
                      <div className="py-6 flex items-center justify-center gap-2 text-xs text-slate-300">
                        <Loader2 className="w-4 h-4 animate-spin text-amber-400" />
                        <span>Generating fresh {certTrack} trap scenario for {item.serviceA} vs {item.serviceB}...</span>
                      </div>
                    ) : (
                      <>
                        <p className="text-xs sm:text-sm text-slate-100 leading-relaxed font-medium">
                          {liveScenario.vignette}
                        </p>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          {liveScenario.options.map((opt) => {
                            const isSelected = quizSelectedOption === opt.key;
                            const isCorrectChoice = liveScenario.correctKey === opt.key;

                            let btnClass =
                              "bg-slate-800/80 border-slate-700 text-slate-200 hover:border-amber-400";
                            if (quizSubmitted) {
                              if (isCorrectChoice) {
                                btnClass = "bg-emerald-600 border-emerald-500 text-white";
                              } else if (isSelected) {
                                btnClass = "bg-rose-600 border-rose-500 text-white";
                              } else {
                                btnClass = "bg-slate-900 border-slate-800 text-slate-500 opacity-65";
                              }
                            } else if (isSelected) {
                              btnClass = "bg-amber-500 border-amber-500 text-slate-950";
                            }

                            return (
                              <button
                                key={opt.key}
                                type="button"
                                disabled={quizSubmitted}
                                onClick={() => {
                                  triggerHaptic("light");
                                  setQuizSelectedOption(opt.key);
                                }}
                                className={`min-h-[54px] p-3.5 rounded-xl text-xs sm:text-sm font-bold text-left border transition-all cursor-pointer ${btnClass}`}
                              >
                                <span className="block text-[10px] font-mono uppercase tracking-wider opacity-80 mb-0.5">
                                  Option {opt.key}
                                </span>
                                {opt.label}
                              </button>
                            );
                          })}
                        </div>

                        {quizSubmitted && (
                          <div
                            className={`rounded-xl border p-3.5 text-xs space-y-1.5 ${
                              quizSelectedOption === liveScenario.correctKey
                                ? "bg-emerald-950/60 border-emerald-700 text-emerald-100"
                                : "bg-rose-950/60 border-rose-700 text-rose-100"
                            }`}
                          >
                            <div className="font-bold flex items-center gap-1.5">
                              {quizSelectedOption === liveScenario.correctKey ? (
                                <>
                                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                                  <span>
                                    Trap avoided (+25 XP)! Signal clue: "{liveScenario.examKeywordCue}"
                                  </span>
                                </>
                              ) : (
                                <>
                                  <X className="w-4 h-4 text-rose-400 shrink-0" />
                                  <span>
                                    Caught by the distractor. Key signal: "{liveScenario.examKeywordCue}"
                                  </span>
                                </>
                              )}
                            </div>
                            <p className="text-slate-200 leading-relaxed">{liveScenario.trapDissection}</p>
                          </div>
                        )}

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800">
                          <span className="text-[11px] font-mono text-slate-400">
                            {quizSubmitted
                              ? `Correct choice: Option ${liveScenario.correctKey}`
                              : "Select an option to test your exam trap detection"}
                          </span>

                          {!quizSubmitted ? (
                            <button
                              type="button"
                              disabled={!quizSelectedOption}
                              onClick={() => {
                                if (!quizSelectedOption) return;
                                triggerHaptic("medium");
                                setQuizSubmitted(true);
                                const isCorrect = quizSelectedOption === liveScenario.correctKey;
                                if (isCorrect) {
                                  addXP(25, `Distractor Trap · ${item.serviceA} vs ${item.serviceB}`);
                                }
                                savePairProgress(item.id, (curr) => ({
                                  ...curr,
                                  aiTrapAttempts: (curr.aiTrapAttempts || 0) + 1,
                                  aiTrapCorrect: (curr.aiTrapCorrect || 0) + (isCorrect ? 1 : 0),
                                  mastered: isCorrect ? true : curr.mastered,
                                }));
                                if (isCorrect && !masteredIds.includes(item.id)) {
                                  setMasteredIds((prev) => {
                                    const next = [...prev, item.id];
                                    persistState({ masteredIds: next });
                                    return next;
                                  });
                                }
                                dispatchStudyEvent({
                                  sourceTab: "vault",
                                  domainId: mapCategoryToDomainId(item.category),
                                  topic: `${item.serviceA} vs ${item.serviceB}`,
                                  outcome: isCorrect ? "correct" : "incorrect",
                                });
                              }}
                              className="min-h-[44px] px-4 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-bold text-xs rounded-xl cursor-pointer transition-all"
                            >
                              Verify Answer
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => loadLiveAiTrapScenario(item, variantSeed + 1)}
                              className="min-h-[44px] px-4 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs rounded-xl cursor-pointer transition-all flex items-center gap-1.5"
                            >
                              <RefreshCw className="w-3.5 h-3.5" />
                              <span>Generate Another Variant</span>
                            </button>
                          )}
                        </div>
                      </>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
