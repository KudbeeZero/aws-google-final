/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef, lazy, Suspense } from "react";
import { domainsData, initialFlashcards, trickQuestions, distractorVault } from "./data";
import { Flashcard } from "./types";
import { TodayPathView } from "./components/TodayPathView";
import { Skeleton } from "./components/Skeleton";

// Code splitting (G10): only Today is in the first bundle. Everything else loads on demand,
// and is preloaded when the browser is idle so switching tabs still feels instant.
const loadHubs = () => import("./components/HubWorkspaces");
const LearnHubWorkspace = lazy(() => loadHubs().then((m) => ({ default: m.LearnHubWorkspace })));
const PracticeHubWorkspace = lazy(() => loadHubs().then((m) => ({ default: m.PracticeHubWorkspace })));
const TutorHubWorkspace = lazy(() => loadHubs().then((m) => ({ default: m.TutorHubWorkspace })));
const ProgressHubWorkspace = lazy(() => loadHubs().then((m) => ({ default: m.ProgressHubWorkspace })));
const ExamPassingConfidenceModal = lazy(() =>
  import("./components/ExamPassingConfidenceModal").then((m) => ({ default: m.ExamPassingConfidenceModal }))
);
const AIAudioTourStudio = lazy(() => import("./components/AIAudioTourStudio").then((m) => ({ default: m.AIAudioTourStudio })));
const FloatingSpotlightTour = lazy(() =>
  import("./components/FloatingSpotlightTour").then((m) => ({ default: m.FloatingSpotlightTour }))
);
const MobileAgentBubbles = lazy(() => import("./components/MobileAgentBubbles").then((m) => ({ default: m.MobileAgentBubbles })));
const CommandPalette = lazy(() => import("./components/CommandPalette").then((m) => ({ default: m.CommandPalette })));

const TabSkeleton = () => (
  <div className="space-y-4 py-2" aria-busy="true" aria-label="Loading">
    <Skeleton className="h-28 w-full rounded-3xl" />
    <Skeleton className="h-64 w-full rounded-3xl" />
    <Skeleton className="h-40 w-full rounded-3xl" />
  </div>
);
import { calculateComprehensiveReadiness, ExamConfidenceReport, FORECAST_MIN_EVIDENCE } from "./services/readinessService";
import { clearLocalProgress } from "./services/progressReset";
import {
  CUSTOM_FLASHCARDS_UPDATED_EVENT,
  FSRS_UPDATED_EVENT,
  getDueFlashcardsCount,
  loadCustomFlashcards,
  loadAccountCustomFlashcards,
  applySignInCustomCards,
  setCustomCardOwner,
  loadFsrsSchedules,
  mintQuizTrapCardIfMissed,
  recordFsrsReview,
  saveFsrsSchedules,
} from "./services/fsrsService";
import {
  DailyPathStep,
  LearningPathProfile,
  LearnSubTab,
  PracticeSubTab,
  PrimaryAppTab,
  ProgressSubTab,
  TutorSubTab,
  loadLearningPathProfile,
  normalizeDailyPathProfile,
  resolveTabRoute,
  saveLearningPathProfile,
} from "./services/learningPathService";
import { addXP } from "./services/gamificationService";
import { FsrsRating, ProfessorDrillIntent } from "./types/studyLoop";
import { GlobalAudioPlayer } from "./components/GlobalAudioPlayer";
import { useAudioLesson } from "./contexts/AudioLessonContext";
import { useAgentWorkforce, flushWorkforceMemory } from "./contexts/AgentWorkforceContext";
import { OfflineIndicator } from "./components/OfflineIndicator";
import { triggerHaptic, getHapticsEnabled, setHapticsEnabled } from "./utils/haptics";
import { SoundToggle } from "./components/SoundToggle";
import { track } from "./lib/analytics";
import { getOfflineHtmlString } from "./utils/offlineTemplate";
import type { CertTrack } from "./types/workforce";
import {
  AlertTriangle,
  ArrowRight,
  Bot,
  Building2,
  CloudLightning,
  Compass,
  ExternalLink,
  Flame,
  Globe,
  Layers,
  LogOut,
  Moon,
  Sun,
  RefreshCw,
  Rocket,
  Search,
  Sparkles,
  TrendingUp,
  User as UserIcon,
  X,
  Zap,
} from "lucide-react";
import {
  auth,
  loginWithGoogle,
  loginWithDevAccount,
  isAuthEmulator,
  loginWithAlgorandPera,
  logoutUser,
  setBeforeSignOut,
  type SignOutPrep,
  saveProgressToCloud,
  loadProgressFromCloud,
  allowProgressReset,
  clearUserFirestoreProgress,
  readUserProgressCache,
  writeUserProgressCache,
  type CloudProgress,
  type CloudProgressLoad,
  getInterviewSessionsFromCloud,
  syncStreakToLeaderboard,
  syncFlashcardFsrsToFirestore,
  getFlashcardsFsrsFromFirestore,
  syncLearningPathToFirestore,
  getLearningPathFromFirestore,
  getAuthDiagnostics,
} from "./lib/firebase";
import { onAuthStateChanged, User, getRedirectResult } from "firebase/auth";

export default function App() {
  const [primaryTab, setPrimaryTab] = useState<PrimaryAppTab>("today");
  useEffect(() => {
    // Once per browser session (StrictMode double-mounts effects in development).
    try {
      if (sessionStorage.getItem("cm_app_open_tracked") === "1") return;
      sessionStorage.setItem("cm_app_open_tracked", "1");
    } catch {
      // fall through: a duplicate open event is harmless
    }
    track("app_open");
  }, []);
  useEffect(() => {
    track("tab_viewed", { tab: primaryTab });
  }, [primaryTab]);
  const [learnSubTab, setLearnSubTab] = useState<LearnSubTab>("blueprint");
  const [practiceSubTab, setPracticeSubTab] = useState<PracticeSubTab>("smart-review");
  const [arcadeMode, setArcadeMode] = useState<"lightning-rush" | "matching" | "slots">("lightning-rush");
  const [tutorSubTab, setTutorSubTab] = useState<TutorSubTab>("professor");
  const [progressSubTab, setProgressSubTab] = useState<ProgressSubTab>("confidence");

  const [showQuickStartGuide, setShowQuickStartGuide] = useState<boolean>(false);
  const [showDeployGuide, setShowDeployGuide] = useState<boolean>(false);
  const [showExamConfidenceModal, setShowExamConfidenceModal] = useState<boolean>(false);
  const [showCommandPalette, setShowCommandPalette] = useState<boolean>(false);
  const [hapticsOn, setHapticsOn] = useState<boolean>(() => getHapticsEnabled());

  // Warm the tab bundles once the first screen is interactive.
  useEffect(() => {
    const warm = () => {
      loadHubs().catch(() => {});
    };
    const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number };
    if (w.requestIdleCallback) w.requestIdleCallback(warm, { timeout: 4000 });
    else window.setTimeout(warm, 2500);
  }, []);
  const [quickStartStep, setQuickStartStep] = useState<number>(1);
  const [customFlashcards, setCustomFlashcards] = useState<Flashcard[]>(() => loadCustomFlashcards());
  const [fsrsRevision, setFsrsRevision] = useState<number>(0);
  const [professorDrillIntent, setProfessorDrillIntent] = useState<ProfessorDrillIntent | null>(null);
  const [blueprintTargetChapterId, setBlueprintTargetChapterId] = useState<string | undefined>(undefined);
  const [architectureTargetScenarioId, setArchitectureTargetScenarioId] = useState<string | undefined>(undefined);
  const mainRef = React.useRef<HTMLElement>(null);
  const { setIsDrawerOpen, isTourModalOpen, setIsTourModalOpen, registerTourNavigation } = useAudioLesson();
  const { activeCertTrack, setActiveCertTrack, memory: workforceMemory, dispatchStudyEvent } = useAgentWorkforce();

  useEffect(() => {
    const refreshCards = () => setCustomFlashcards(loadCustomFlashcards());
    const refreshFsrs = () => setFsrsRevision((n) => n + 1);
    window.addEventListener(CUSTOM_FLASHCARDS_UPDATED_EVENT, refreshCards);
    window.addEventListener(FSRS_UPDATED_EVENT, refreshFsrs);
    return () => {
      window.removeEventListener(CUSTOM_FLASHCARDS_UPDATED_EVENT, refreshCards);
      window.removeEventListener(FSRS_UPDATED_EVENT, refreshFsrs);
    };
  }, []);

  useEffect(() => {
    const handleGlobalKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        triggerHaptic("light");
        setShowCommandPalette((prev) => !prev);
      }
    };
    window.addEventListener("keydown", handleGlobalKey);
    return () => window.removeEventListener("keydown", handleGlobalKey);
  }, []);

  const [selectedDomainForFlashcards, setSelectedDomainForFlashcards] = useState<string>("all");

  const [aiModelMode, setAiModelMode] = useState<"fast" | "expert">(() => {
    const saved = localStorage.getItem("aws_ai_model_mode_v1");
    return (saved as "fast" | "expert") || "expert";
  });

  useEffect(() => {
    localStorage.setItem("aws_ai_model_mode_v1", aiModelMode);
  }, [aiModelMode]);

  const [darkMode, setDarkMode] = useState<boolean>(() => {
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem("aws_study_dark_mode_v1");
      if (saved) return saved === "true";
      return window.matchMedia("(prefers-color-scheme: dark)").matches;
    }
    return false;
  });

  // Sync dark mode class
  useEffect(() => {
    localStorage.setItem("aws_study_dark_mode_v1", darkMode.toString());
    if (darkMode) {
      document.documentElement.classList.add("dark");
    } else {
      document.documentElement.classList.remove("dark");
    }
  }, [darkMode]);

  // Desktop shortcut: Ctrl/Cmd+Shift+D toggles dark mode.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === "d") {
        e.preventDefault();
        setDarkMode((d) => !d);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // (Streamlined 5-tab navigation removes the old mobile drawer overlay)

  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(true);
  const [syncing, setSyncing] = useState<boolean>(false);
  const [lastSyncTime, setLastSyncTime] = useState<Date | null>(null);
  const [isOffline, setIsOffline] = useState<boolean>(!navigator.onLine);
  const [isIframe, setIsIframe] = useState<boolean>(false);

  // Unified Error Handling Wrapper & Central State Manager for Firestore/Cloud Operations
  const [isDemoMode, setIsDemoMode] = useState<boolean>(false);
  const [demoModeReason, setDemoModeReason] = useState<string | null>(null);

  const handleCloudOperation = async <T,>(operationName: string, operationFn: () => Promise<T>, fallbackValue: T): Promise<T> => {
    if (isDemoMode) {
      return fallbackValue;
    }
    try {
      return await operationFn();
    } catch (error: any) {
      const errorMsg = error instanceof Error ? error.message : String(error);
      const isDbError = errorMsg.toLowerCase().includes("database not found") || 
                        errorMsg.includes("503") || 
                        errorMsg.toLowerCase().includes("quota") || 
                        errorMsg.toLowerCase().includes("unavailable") || 
                        errorMsg.toLowerCase().includes("permission_denied") ||
                        errorMsg.toLowerCase().includes("failed to fetch");
      
      if (isDbError) {
        console.warn(`[Central State Manager] Cloud database error in '${operationName}': ${errorMsg}. Switching App to read-only Demo Mode with cached local data.`);
        setIsDemoMode(true);
        setDemoModeReason(`Cloud database error ('${errorMsg.slice(0, 70)}'). Switched to Read-Only Demo Mode with cached local data.`);
      } else {
        console.error(`Cloud operation '${operationName}' failed:`, errorMsg);
      }
      return fallbackValue;
    }
  };
  
  // High fidelity cloud sync stats panel
  const [showSyncStatsPanel, setShowSyncStatsPanel] = useState<boolean>(false);
  const [pingLatency, setPingLatency] = useState<number | null>(null);
  const [isCheckingPing, setIsCheckingPing] = useState<boolean>(false);

  const measurePingLatency = async () => {
    setIsCheckingPing(true);
    const start = performance.now();
    try {
      const res = await fetch("/api/health");
      if (res.ok) {
        const end = performance.now();
        setPingLatency(Math.round(end - start));
      } else {
        setPingLatency(null);
      }
    } catch {
      setPingLatency(null);
    } finally {
      setIsCheckingPing(false);
    }
  };

  const [redirectLoading, setRedirectLoading] = useState<boolean>(false);
  const [redirectError, setRedirectError] = useState<string | null>(null);
  const [redirectSuggestedAction, setRedirectSuggestedAction] = useState<string | null>(null);
  const [redirectErrorGuide, setRedirectErrorGuide] = useState<string | null>(null);

  // Check Firebase redirect result on mount
  useEffect(() => {
    const checkRedirect = async () => {
      setRedirectLoading(true);
      setRedirectError(null);
      setRedirectSuggestedAction(null);
      setRedirectErrorGuide(null);
      try {
        const result = await getRedirectResult(auth);
        if (result?.user) {
          console.log("Redirect login successful:", result.user);
          setUser(result.user);
        }
      } catch (error: any) {
        console.error("Redirect Auth Error caught in App:", error);
        const diagnostics = getAuthDiagnostics();
        
        let userMessage = "The login redirect process encountered an issue.";
        let action = "Try opening the application in a standalone browser window instead of an iframe.";
        let guide = "Cross-origin redirection is blocked by browser isolation standards.";

        if (error.code === "auth/unauthorized-domain" || error?.message?.includes("unauthorized-domain")) {
          userMessage = "This hosting domain is not authorized in Firebase.";
          action = `Add "${window.location.hostname}" to the Authorized Domains list in the Firebase Console (Authentication > Settings).`;
          guide = "Firebase blocks sign-ins originating from unlisted domain names for security.";
        } else if (error.code === "auth/popup-blocked" || error?.message?.includes("popup-blocked")) {
          userMessage = "The authentication popup was blocked.";
          action = "Enable popups in your browser settings or click the button to try again.";
          guide = "Popups are prevented by default in standard browser privacy settings.";
        } else if (diagnostics.suggestedAction) {
          action = diagnostics.suggestedAction;
          guide = diagnostics.errorGuide || guide;
        }

        setRedirectError(userMessage);
        setRedirectSuggestedAction(action);
        setRedirectErrorGuide(guide);
      } finally {
        setRedirectLoading(false);
      }
    };
    checkRedirect();
  }, []);

  useEffect(() => {
    setIsIframe(window.self !== window.top);
  }, []);

  useEffect(() => {
    const handleOnline = () => setIsOffline(false);
    const handleOffline = () => setIsOffline(true);
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  // Listen to Firebase Auth state and setup API-based load & merge
  useEffect(() => {
    const unsubscribeAuth = onAuthStateChanged(auth, async (currentUser) => {
      setAuthLoading(true);
      // New custom cards are stamped with this account, and cards of any other account are hidden.
      setCustomCardOwner(currentUser?.uid ?? null);
      if (currentUser) {
        signedInUidRef.current = currentUser.uid;
        setUser(currentUser);
        // Load user's remote cloud progress from Postgres database
        setSyncing(true);
        try {
          // A failed load must not look like "no saved progress": writing back after a failure would wipe it.
          const load = await handleCloudOperation<CloudProgressLoad>("getProgressFromCloud", () => loadProgressFromCloud(), { ok: false });
          cloudWritesAllowedRef.current = load.ok;
          setCloudSyncOk(load.ok);
          // Cloud copy first; if it is unavailable (or empty) fall back to this browser's copy for this account.
          const data: CloudProgress | null = (load.ok && load.data) || readUserProgressCache(currentUser.uid);

          // Custom flashcards: adopt this account's cloud copy, keep guest cards, drop other accounts' leftovers.
          applySignInCustomCards(currentUser.uid, data?.customFlashcards || []);
          const accountCardsNow = loadAccountCustomFlashcards(currentUser.uid);

          // Get local guest state values
          const localHistory = getLocalState("studyHistory", {} as { [key: string]: "known" | "review" | null });
          const localQuiz = getLocalState("quizHistory", {} as { [key: string]: boolean });
          const localGoal = getLocalState("dailyStudyGoal", 30);
          const localToday = getLocalState("todayStudyMinutes", 0);
          const localTotal = getLocalState("totalStudyMinutes", 0);
          const localMinutesLog = getLocalState("dailyMinutesLog", {} as { [dateKey: string]: number });
          const localHoneState = getLocalState("honePathwayState", {} as any);
          const localTrickState = getLocalState("trickSimulatorState", {} as any);
          const localVaultState = getLocalState("vaultState", {} as any);

          // Reconcile and merge guest memory with remote cloud data
          const mergedHistory = { ...(data?.studyHistory || {}) } as { [key: string]: "known" | "review" | null };
          Object.keys(localHistory).forEach((key) => {
            if (localHistory[key]) {
              mergedHistory[key] = localHistory[key];
            }
          });

          const mergedQuiz = { ...(data?.quizHistory || {}) } as { [key: string]: boolean };
          Object.keys(localQuiz).forEach((key) => {
            if (localQuiz[key] !== undefined) {
              mergedQuiz[key] = localQuiz[key] || mergedQuiz[key];
            }
          });

          const mergedGoal = data?.dailyStudyGoal !== undefined ? data.dailyStudyGoal : localGoal;
          const mergedToday = data?.todayStudyMinutes !== undefined ? Math.max(data.todayStudyMinutes, localToday) : localToday;
          const mergedTotal = data?.totalStudyMinutes !== undefined ? Math.max(data.totalStudyMinutes, localTotal) : localTotal;

          const mergedMinutesLog = { ...(data?.dailyMinutesLog || {}) } as { [dateKey: string]: number };
          Object.keys(localMinutesLog).forEach((key) => {
            mergedMinutesLog[key] = Math.max(mergedMinutesLog[key] || 0, localMinutesLog[key] || 0);
          });

          const mergedHoneState = { ...(data?.honePathwayState || {}), ...localHoneState };
          const mergedTrickState = { ...(data?.trickSimulatorState || {}), ...localTrickState };
          const mergedVaultState = { ...(data?.vaultState || {}), ...localVaultState };

          // Update React states
          setStudyHistory(mergedHistory);
          setQuizHistory(mergedQuiz);
          setDailyStudyGoal(mergedGoal);
          setTodayStudyMinutes(mergedToday);
          setTotalStudyMinutes(mergedTotal);
          setDailyMinutesLog(mergedMinutesLog);
          setHoneState(mergedHoneState);
          setTrickSimulatorState(mergedTrickState);
          setVaultState(mergedVaultState);

          // Keep a copy in this browser for this account, so a failed or slow cloud load never shows zeros.
          writeUserProgressCache(currentUser.uid, {
            totalStudyMinutes: mergedTotal,
            todayStudyMinutes: mergedToday,
            dailyStudyGoal: mergedGoal,
            studyHistory: mergedHistory,
            quizHistory: mergedQuiz,
            dailyMinutesLog: mergedMinutesLog,
            honePathwayState: mergedHoneState,
            trickSimulatorState: mergedTrickState,
            vaultState: mergedVaultState,
            customFlashcards: accountCardsNow
          });

          // Save the unified dataset to Postgres Cloud immediately (only after a successful load)
          if (load.ok) {
            await handleCloudOperation("saveProgressToCloud-initial", () => saveProgressToCloud(currentUser.uid, {
              totalStudyMinutes: mergedTotal,
              todayStudyMinutes: mergedToday,
              dailyStudyGoal: mergedGoal,
              studyHistory: mergedHistory,
              quizHistory: mergedQuiz,
              dailyMinutesLog: mergedMinutesLog,
              honePathwayState: mergedHoneState,
              trickSimulatorState: mergedTrickState,
              vaultState: mergedVaultState,
              customFlashcards: accountCardsNow
            }), undefined);

            // Clean up the guest keys to keep browser local storage tidy (they are now in the cloud + account copy)
            localStorage.removeItem("aws_guest_studyHistory_v1");
            localStorage.removeItem("aws_guest_quizHistory_v1");
            localStorage.removeItem("aws_guest_dailyStudyGoal_v1");
            localStorage.removeItem("aws_guest_todayStudyMinutes_v1");
            localStorage.removeItem("aws_guest_totalStudyMinutes_v1");
            localStorage.removeItem("aws_guest_dailyMinutesLog_v1");
            localStorage.removeItem("aws_guest_honePathwayState_v1");
            localStorage.removeItem("aws_guest_trickSimulatorState_v1");
            localStorage.removeItem("aws_guest_vaultState_v1");
          }

          // Load interview sessions history
          const interviewSessions = await handleCloudOperation("getInterviewSessionsFromCloud", () => getInterviewSessionsFromCloud(), []);
          setInterviewHistory(interviewSessions);

          // Hydrate FSRS spaced-repetition card state from Firestore (non-blocking merge)
          getFlashcardsFsrsFromFirestore(currentUser.uid)
            .then((remoteCards) => {
              if (!remoteCards || Object.keys(remoteCards).length === 0) return;
              const localSchedules = loadFsrsSchedules();
              let changed = false;
              for (const [cid, rRec] of Object.entries(remoteCards)) {
                const lRec = localSchedules[cid];
                if (!lRec || (rRec.lastReviewedAt && rRec.lastReviewedAt > lRec.lastReviewedAt)) {
                  localSchedules[cid] = rRec;
                  changed = true;
                }
              }
              if (changed) saveFsrsSchedules(localSchedules);
            })
            .catch(() => {});

          // Hydrate Guided Daily Path & Placement Profile from Firestore
          getLearningPathFromFirestore(currentUser.uid)
            .then((remoteLp) => {
              if (!remoteLp) return;
              setLearningProfile((prev) => {
                const remoteMs = Date.parse(remoteLp.updatedAt || "");
                const localMs = Date.parse(prev.updatedAt || "");
                const useRemote =
                  !Number.isNaN(remoteMs) && (Number.isNaN(localMs) || remoteMs > localMs);
                const merged: LearningPathProfile = useRemote
                  ? {
                      placementCompleted: remoteLp.placementCompleted,
                      placementScore: remoteLp.placementScore,
                      placementAnswers: remoteLp.placementAnswers || [],
                      certTrack: remoteLp.certTrack,
                      dailyGoalMinutes: remoteLp.dailyGoalMinutes,
                      targetExamDate: remoteLp.targetExamDate || prev.targetExamDate,
                      weakestDomainId: remoteLp.weakestDomainId || prev.weakestDomainId,
                      dailyPathDate: remoteLp.dailyPathDate,
                      completedDailyStepIds: remoteLp.completedDailyStepIds || [],
                      dismissedOnboarding: Boolean(remoteLp.dismissedOnboarding),
                      updatedAt: remoteLp.updatedAt,
                    }
                  : {
                      ...prev,
                      placementCompleted: prev.placementCompleted || remoteLp.placementCompleted,
                      completedDailyStepIds: Array.from(
                        new Set([...prev.completedDailyStepIds, ...(remoteLp.completedDailyStepIds || [])])
                      ),
                    };
                const saved = saveLearningPathProfile(merged);
                if (useRemote) {
                  setActiveCertTrack(saved.certTrack);
                  setDailyStudyGoal(saved.dailyGoalMinutes);
                }
                return saved;
              });
            })
            .catch(() => {});

          setLastSyncTime(new Date());
        } catch (error) {
          console.error("Postgres load & merge error:", error);
        } finally {
          setSyncing(false);
          setHasLoadedCloudData(true);
        }
      } else {
        const previousUid = signedInUidRef.current;
        setUser(null);
        setHasLoadedCloudData(true);
        if (previousUid) {
          // An actual sign-out (not a first load as a guest): nothing of the previous learner may stay on screen
          // or in this browser. Their progress is safe in the cloud and returns when they sign in again.
          // Clearing the stores and reloading also resets every in-memory view (dashboard, gamification, agents)
          // to the brand-new learner onboarding, and stops the guest-save effect from copying their data into
          // guest storage, where the next account to sign in would have merged it.
          signedInUidRef.current = null;
          clearLocalProgress(previousUid);
          window.location.reload();
        }
      }
      setAuthLoading(false);
    });
    return () => {
      unsubscribeAuth();
    };
  }, []);

  // Unified route resolver bridging 5 primary tabs + all legacy tool deep links
  const applyResolvedRoute = (tabKey: string) => {
    const route = resolveTabRoute(tabKey);
    setPrimaryTab(route.primaryTab);
    if (route.learnSubTab) setLearnSubTab(route.learnSubTab);
    if (route.practiceSubTab) setPracticeSubTab(route.practiceSubTab);
    if (route.arcadeMode) setArcadeMode(route.arcadeMode);
    if (route.tutorSubTab) setTutorSubTab(route.tutorSubTab);
    if (route.progressSubTab) setProgressSubTab(route.progressSubTab);
  };

  // Responsive tab changer
  const handleTabChange = (tab: string, domainId: string = "all") => {
    triggerHaptic("light");
    applyResolvedRoute(tab);
    if (domainId && domainId !== "all") {
      setSelectedDomainForFlashcards(domainId);
    } else if (tab === "flashcards" || tab === "smart-review") {
      setSelectedDomainForFlashcards(domainId);
    }
    if (mainRef.current) {
      mainRef.current.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  useEffect(() => {
    registerTourNavigation({
      onNavigateToTab: (tab: string) => {
        applyResolvedRoute(tab);
        if (mainRef.current) {
          mainRef.current.scrollTo({ top: 0, behavior: "smooth" });
        }
      },
      onOpenConfidenceHub: () => setShowExamConfidenceModal(true),
      onCloseConfidenceHub: () => setShowExamConfidenceModal(false),
    });
  }, [registerTourNavigation]);

  const handleAlgorandLogin = async (walletAddress: string, displayName: string) => {
    try {
      setAuthLoading(true);
      const algorandUser = await loginWithAlgorandPera(walletAddress);
      setUser(algorandUser);
    } catch (err) {
      console.error("Algorand authentication failed in app:", err);
    } finally {
      setAuthLoading(false);
    }
  };

  const handleAlgorandLogout = async () => {
    try {
      await logoutUser();
    } catch (err) {
      console.error("Algorand logout failed:", err);
    }
  };

  // Helper to read state from local storage for unauthenticated guests
  const getLocalState = <T,>(key: string, defaultValue: T): T => {
    try {
      const item = localStorage.getItem(`aws_guest_${key}_v1`);
      return item ? JSON.parse(item) : defaultValue;
    } catch {
      return defaultValue;
    }
  };

  // State with Local Guest fallback persistence
  const [studyHistory, setStudyHistory] = useState<{ [key: string]: "known" | "review" | null }>(() => getLocalState("studyHistory", {}));
  const [quizHistory, setQuizHistory] = useState<{ [key: string]: boolean }>(() => getLocalState("quizHistory", {}));
  const [dailyStudyGoal, setDailyStudyGoal] = useState<number>(() => getLocalState("dailyStudyGoal", 30));
  const [todayStudyMinutes, setTodayStudyMinutes] = useState<number>(() => getLocalState("todayStudyMinutes", 0));
  const [totalStudyMinutes, setTotalStudyMinutes] = useState<number>(() => getLocalState("totalStudyMinutes", 0));
  const [dailyMinutesLog, setDailyMinutesLog] = useState<{ [dateKey: string]: number }>(() => getLocalState("dailyMinutesLog", {}));
  const [honeState, setHoneState] = useState<any>(() => getLocalState("honePathwayState", {}));
  const [trickSimulatorState, setTrickSimulatorState] = useState<any>(() => getLocalState("trickSimulatorState", {}));
  const [vaultState, setVaultState] = useState<any>(() => getLocalState("vaultState", {}));
  const [streak, setStreak] = useState<number>(0);
  const [interviewHistory, setInterviewHistory] = useState<any[]>([]);
  const [learningProfile, setLearningProfile] = useState<LearningPathProfile>(() =>
    loadLearningPathProfile(activeCertTrack, getLocalState("dailyStudyGoal", 15))
  );

  // Flag to prevent overwriting cloud state with empty local state on first load
  const [hasLoadedCloudData, setHasLoadedCloudData] = useState<boolean>(false);
  // True only after the cloud copy was loaded successfully. Until then nothing is written back to the
  // cloud, because the in-memory state might be missing data the server still has.
  const cloudWritesAllowedRef = useRef(false);
  const signedInUidRef = useRef<string | null>(null);
  // Changes made since the last successful save to the account (shown on Progress, and checked before sign-out).
  const changeSeqRef = useRef(0);
  const savedSeqRef = useRef(0);
  const [pendingChanges, setPendingChanges] = useState(0);
  // Latest progress, readable from the sign-out hook without re-registering it on every change.
  const latestProgressRef = useRef<any>(null);
  latestProgressRef.current = { totalStudyMinutes, todayStudyMinutes, dailyStudyGoal, studyHistory, quizHistory, dailyMinutesLog, honePathwayState: honeState, trickSimulatorState, vaultState, customFlashcards: customFlashcards.filter((c) => c.ownerUid && c.ownerUid === signedInUidRef.current) };
  useEffect(() => {
    setBeforeSignOut(async (): Promise<SignOutPrep> => {
      const uid = signedInUidRef.current;
      const progressPending = changeSeqRef.current !== savedSeqRef.current;
      // Offline: nothing can reach the account, so only warn when something is actually waiting.
      if (typeof navigator !== "undefined" && navigator.onLine === false) {
        return { saved: false, unsynced: progressPending };
      }
      const memoryOk = await flushWorkforceMemory().catch(() => false);
      if (!uid || !cloudWritesAllowedRef.current || !latestProgressRef.current) return { saved: memoryOk, unsynced: !memoryOk };
      const seqAtSave = changeSeqRef.current;
      const progressOk = await saveProgressToCloud(uid, latestProgressRef.current);
      if (progressOk) savedSeqRef.current = Math.max(savedSeqRef.current, seqAtSave);
      return { saved: progressOk && memoryOk, unsynced: !progressOk || !memoryOk };
    });
    return () => setBeforeSignOut(null);
  }, []);
  const [cloudSyncOk, setCloudSyncOk] = useState<boolean | null>(null);

  // Calculate and update current study streak
  useEffect(() => {
    if (!dailyMinutesLog) return;
    
    const calculateStreak = (log: { [dateKey: string]: number }): number => {
      if (!log || Object.keys(log).length === 0) return 0;

      let currentStreak = 0;
      const today = new Date();
      
      const formatDateString = (d: Date) => {
        const y = d.getFullYear();
        const m = String(d.getMonth() + 1).padStart(2, '0');
        const r = String(d.getDate()).padStart(2, '0');
        return `${y}-${m}-${r}`;
      };

      const todayStr = formatDateString(today);
      const yesterday = new Date(today);
      yesterday.setDate(yesterday.getDate() - 1);
      const yesterdayStr = formatDateString(yesterday);

      const hasActivityToday = (log[todayStr] || 0) > 0;
      const hasActivityYesterday = (log[yesterdayStr] || 0) > 0;

      if (!hasActivityToday && !hasActivityYesterday) {
        return 0;
      }

      let currentCheckDate = new Date(today);
      if (!hasActivityToday && hasActivityYesterday) {
        currentCheckDate = yesterday;
      }

      while (true) {
        const dateStr = formatDateString(currentCheckDate);
        if ((log[dateStr] || 0) > 0) {
          currentStreak++;
          currentCheckDate.setDate(currentCheckDate.getDate() - 1);
        } else {
          break;
        }
      }

      return currentStreak;
    };

    setStreak(calculateStreak(dailyMinutesLog));
  }, [dailyMinutesLog]);

  // Sync today's study minutes with the daily log
  useEffect(() => {
    if (!hasLoadedCloudData) return;
    const todayKey = new Date().toISOString().split('T')[0];
    if (dailyMinutesLog[todayKey] !== todayStudyMinutes) {
      setDailyMinutesLog((prev) => ({
        ...prev,
        [todayKey]: todayStudyMinutes,
      }));
    }
  }, [todayStudyMinutes, hasLoadedCloudData]);

  // Action to download standalone offline companion
  const handleDownloadOfflineCompanion = () => {
    try {
      const htmlString = getOfflineHtmlString();
      const blob = new Blob([htmlString], { type: "text/html;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "aws_clf_c02_offline_study_companion.html";
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error("Could not download companion:", err);
    }
  };

  // Auto-save changes to localStorage for guests when offline/not logged in
  useEffect(() => {
    if (!user && hasLoadedCloudData) {
      try {
        localStorage.setItem("aws_guest_studyHistory_v1", JSON.stringify(studyHistory));
        localStorage.setItem("aws_guest_quizHistory_v1", JSON.stringify(quizHistory));
        localStorage.setItem("aws_guest_dailyStudyGoal_v1", JSON.stringify(dailyStudyGoal));
        localStorage.setItem("aws_guest_todayStudyMinutes_v1", JSON.stringify(todayStudyMinutes));
        localStorage.setItem("aws_guest_totalStudyMinutes_v1", JSON.stringify(totalStudyMinutes));
        localStorage.setItem("aws_guest_dailyMinutesLog_v1", JSON.stringify(dailyMinutesLog));
        localStorage.setItem("aws_guest_honePathwayState_v1", JSON.stringify(honeState));
        localStorage.setItem("aws_guest_trickSimulatorState_v1", JSON.stringify(trickSimulatorState));
        localStorage.setItem("aws_guest_vaultState_v1", JSON.stringify(vaultState));
      } catch (err) {
        console.error("Local storage save error:", err);
      }
    }
  }, [user, hasLoadedCloudData, totalStudyMinutes, todayStudyMinutes, dailyStudyGoal, studyHistory, quizHistory, dailyMinutesLog, honeState, trickSimulatorState, vaultState]);

  // Keep this account's browser copy current (fallback if the cloud cannot be loaded next session).
  useEffect(() => {
    if (user && hasLoadedCloudData) {
      writeUserProgressCache(user.uid, {
        totalStudyMinutes,
        todayStudyMinutes,
        dailyStudyGoal,
        studyHistory,
        quizHistory,
        dailyMinutesLog,
        honePathwayState: honeState,
        trickSimulatorState,
        vaultState,
      });
    }
  }, [user, hasLoadedCloudData, totalStudyMinutes, todayStudyMinutes, dailyStudyGoal, studyHistory, quizHistory, dailyMinutesLog, honeState, trickSimulatorState, vaultState]);

  // While the cloud copy could not be loaded, retry in the background; once it loads, merge it with what
  // the learner did meanwhile (never dropping either side) and re-enable cloud saving.
  useEffect(() => {
    if (!user || !hasLoadedCloudData || cloudSyncOk !== false) return;
    let cancelled = false;
    const retry = window.setInterval(async () => {
      const load = await loadProgressFromCloud();
      if (cancelled || !load.ok) return;
      const cloud = load.data;
      if (cloud) {
        setStudyHistory((prev) => {
          const merged = { ...(cloud.studyHistory || {}) } as { [key: string]: "known" | "review" | null };
          Object.entries(prev).forEach(([k, v]) => { if (v) merged[k] = v; });
          return merged;
        });
        setQuizHistory((prev) => ({ ...(cloud.quizHistory || {}), ...prev }));
        setTotalStudyMinutes((prev) => Math.max(prev, cloud.totalStudyMinutes || 0));
        setDailyMinutesLog((prev) => {
          const merged = { ...(cloud.dailyMinutesLog || {}) } as { [dateKey: string]: number };
          Object.entries(prev).forEach(([k, v]) => { merged[k] = Math.max(merged[k] || 0, v || 0); });
          return merged;
        });
      }
      cloudWritesAllowedRef.current = true;
      setCloudSyncOk(true);
    }, 15000);
    return () => {
      cancelled = true;
      window.clearInterval(retry);
    };
  }, [user, hasLoadedCloudData, cloudSyncOk]);

  // Auto-save changes to cloud when state changes (debounced)
  useEffect(() => {
    if (user && hasLoadedCloudData && cloudSyncOk !== false) {
      changeSeqRef.current += 1;
      setPendingChanges(changeSeqRef.current - savedSeqRef.current);
      const delaySave = setTimeout(async () => {
        if (!cloudWritesAllowedRef.current) return;
        setSyncing(true);
        const seqAtSave = changeSeqRef.current;
        const saved = await handleCloudOperation("saveProgressToCloud-autosave", () => saveProgressToCloud(user.uid, {
          totalStudyMinutes,
          todayStudyMinutes,
          dailyStudyGoal,
          studyHistory,
          quizHistory,
          dailyMinutesLog,
          honePathwayState: honeState,
          trickSimulatorState,
          vaultState,
          customFlashcards: loadAccountCustomFlashcards(user.uid)
        }), false);
        if (saved) {
          savedSeqRef.current = Math.max(savedSeqRef.current, seqAtSave);
          setPendingChanges(changeSeqRef.current - savedSeqRef.current);
          setLastSyncTime(new Date());
        }
        setSyncing(false);
      }, 1000); // Debounce to avoid overloading write rate
      return () => clearTimeout(delaySave);
    }
  }, [user, hasLoadedCloudData, cloudSyncOk, totalStudyMinutes, todayStudyMinutes, dailyStudyGoal, studyHistory, quizHistory, dailyMinutesLog, honeState, trickSimulatorState, vaultState, customFlashcards]);

  // Sync streak to the Global Leaderboard in Firestore
  useEffect(() => {
    if (user && hasLoadedCloudData) {
      syncStreakToLeaderboard(
        user.uid,
        user.displayName,
        user.email,
        user.photoURL,
        streak
      );
    }
  }, [user, hasLoadedCloudData, streak]);

  const handleForceSync = async () => {
    if (!user || syncing || isOffline) return;
    // Cloud copy not loaded yet: saving now could overwrite it. The background retry will sync it.
    if (!cloudWritesAllowedRef.current) return;
    setSyncing(true);
    const seqAtSave = changeSeqRef.current;
    try {
      const saved = await handleCloudOperation("saveProgressToCloud-force",() => saveProgressToCloud(user.uid, {
        totalStudyMinutes,
        todayStudyMinutes,
        dailyStudyGoal,
        studyHistory,
        quizHistory,
        dailyMinutesLog,
        honePathwayState: honeState,
        trickSimulatorState,
        vaultState
        ,customFlashcards: loadAccountCustomFlashcards(user.uid)
      }), false);
      if (saved) {
        savedSeqRef.current = Math.max(savedSeqRef.current, seqAtSave);
        setPendingChanges(changeSeqRef.current - savedSeqRef.current);
        setLastSyncTime(new Date());
      }
    } catch (err) {
      console.error("Force sync failed:", err);
    } finally {
      setSyncing(false);
    }
  };

  // Persist LearningPathProfile locally and sync to Firestore when authenticated
  useEffect(() => {
    saveLearningPathProfile(learningProfile);
    if (user && hasLoadedCloudData && auth.currentUser?.uid === user.uid && !isOffline) {
      const timer = setTimeout(() => {
        syncLearningPathToFirestore(user.uid, {
          placementCompleted: learningProfile.placementCompleted,
          placementScore: learningProfile.placementScore,
          placementAnswers: learningProfile.placementAnswers,
          certTrack: learningProfile.certTrack,
          dailyGoalMinutes: learningProfile.dailyGoalMinutes,
          targetExamDate: learningProfile.targetExamDate,
          weakestDomainId: learningProfile.weakestDomainId,
          dailyPathDate: learningProfile.dailyPathDate,
          completedDailyStepIds: learningProfile.completedDailyStepIds,
          dismissedOnboarding: learningProfile.dismissedOnboarding,
        }).catch(() => {});
      }, 900);
      return () => clearTimeout(timer);
    }
  }, [learningProfile, user, hasLoadedCloudData, isOffline]);

  // Handle daily study goal metrics
  const handleUpdateDailyGoal = (mins: number) => {
    setDailyStudyGoal(mins);
    setLearningProfile((prev) => ({
      ...normalizeDailyPathProfile(prev),
      dailyGoalMinutes: mins,
    }));
  };

  const handleChangeCertTrack = (track: CertTrack) => {
    setActiveCertTrack(track);
    setLearningProfile((prev) => ({
      ...normalizeDailyPathProfile(prev),
      certTrack: track,
    }));
  };

  const handleAddStudyMinutes = (mins: number) => {
    setTodayStudyMinutes((prev) => prev + mins);
    setTotalStudyMinutes((prev) => prev + mins);
  };

  const handleResetStudyMinutes = () => {
    setTodayStudyMinutes(0);
  };

  const handleMarkDailyStepComplete = (stepId: string) => {
    setLearningProfile((prev) => {
      const norm = normalizeDailyPathProfile(prev);
      if (norm.completedDailyStepIds.includes(stepId)) return norm;
      addXP(25, "Daily Guided Path Step");
      return {
        ...norm,
        completedDailyStepIds: [...norm.completedDailyStepIds, stepId],
      };
    });
  };

  const handleToggleDailyStep = (stepId: string) => {
    setLearningProfile((prev) => {
      const norm = normalizeDailyPathProfile(prev);
      const exists = norm.completedDailyStepIds.includes(stepId);
      if (!exists) {
        addXP(25, "Daily Guided Path Step");
      }
      return {
        ...norm,
        completedDailyStepIds: exists
          ? norm.completedDailyStepIds.filter((id) => id !== stepId)
          : [...norm.completedDailyStepIds, stepId],
      };
    });
  };

  const handleCompletePlacement = (updates: {
    certTrack: CertTrack;
    dailyGoalMinutes: number;
    targetExamDate: string;
    placementScore: number;
    placementAnswers: number[];
    weakestDomainId: string;
    mintedRepairCount: number;
  }) => {
    setActiveCertTrack(updates.certTrack);
    setDailyStudyGoal(updates.dailyGoalMinutes);
    setLearningProfile((prev) => ({
      ...normalizeDailyPathProfile(prev),
      placementCompleted: true,
      dismissedOnboarding: true,
      placementScore: updates.placementScore,
      placementAnswers: updates.placementAnswers,
      certTrack: updates.certTrack,
      dailyGoalMinutes: updates.dailyGoalMinutes,
      targetExamDate: updates.targetExamDate,
      weakestDomainId: updates.weakestDomainId,
    }));
    setFsrsRevision((n) => n + 1);
  };

  const handleDismissOnboarding = () => {
    setLearningProfile((prev) => ({
      ...normalizeDailyPathProfile(prev),
      dismissedOnboarding: true,
    }));
  };

  const handleRecordPlacementAnswer = (domainId: string, questionId: string, correct: boolean) => {
    setQuizHistory((prev) => ({ ...prev, [questionId]: correct }));
    dispatchStudyEvent({
      sourceTab: "placement",
      domainId,
      topic: `Placement Check (${questionId})`,
      outcome: correct ? "correct" : "incorrect",
    });
  };

  const handleLaunchDailyStep = (step: DailyPathStep) => {
    triggerHaptic("light");
    if (step.targetChapterId) {
      setBlueprintTargetChapterId(step.targetChapterId);
    }
    if (step.targetDomainId) {
      setSelectedDomainForFlashcards(step.targetDomainId);
    }
    setPrimaryTab(step.targetTab);
    if (step.targetTab === "learn" && (step.targetSubTab === "blueprint" || step.targetSubTab === "visual-architecture" || step.targetSubTab === "vault" || step.targetSubTab === "glossary")) {
      setLearnSubTab(step.targetSubTab);
    } else if (step.targetTab === "practice" && (step.targetSubTab === "smart-review" || step.targetSubTab === "simulator" || step.targetSubTab === "question-bank" || step.targetSubTab === "arcade" || step.targetSubTab === "interview")) {
      setPracticeSubTab(step.targetSubTab);
    } else if (step.targetTab === "tutor" && (step.targetSubTab === "professor" || step.targetSubTab === "swarm")) {
      setTutorSubTab(step.targetSubTab);
    }
    if (mainRef.current) {
      mainRef.current.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  // Unified Cross-Module Professor Drill Launcher
  const launchProfessorDrill = (intent: Omit<ProfessorDrillIntent, "id" | "createdAt">) => {
    triggerHaptic("medium");
    setShowExamConfidenceModal(false);
    setIsTourModalOpen(false);
    setProfessorDrillIntent({
      ...intent,
      id: `drill-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      createdAt: Date.now(),
    });
    handleTabChange("professor");
  };

  const openBlueprintChapter = (chapterId: string) => {
    setBlueprintTargetChapterId(chapterId);
    handleTabChange("blueprint-lesson");
  };

  const openArchitectureScenario = (scenarioId: string) => {
    setArchitectureTargetScenarioId(scenarioId);
    handleTabChange("visual-architecture");
  };

  // Handle flashcard FSRS feedback + Firestore sync + Cross-Aware AI Agent Workforce
  const handleMarkCard = (cardId: string, status: "known" | "review", rating?: FsrsRating) => {
    setStudyHistory((prev) => ({
      ...prev,
      [cardId]: status,
    }));
    const effectiveRating: FsrsRating = rating || (status === "known" ? "good" : "again");
    const nextFsrs = recordFsrsReview(cardId, effectiveRating);
    if (user && auth.currentUser?.uid === user.uid) {
      syncFlashcardFsrsToFirestore(user.uid, nextFsrs).catch(() => {});
    }

    const card = [...customFlashcards, ...initialFlashcards].find((c) => c.id === cardId);
    if (card) {
      dispatchStudyEvent({
        sourceTab: "flashcards",
        domainId: card.domainId,
        topic: card.question.slice(0, 72),
        outcome: status === "known" ? "mastered" : "review",
      });
    }
  };

  // Reset study statistics
  const handleResetStudyHistory = () => {
    if (window.confirm("Are you sure you want to reset all flashcard statistics?")) {
      allowProgressReset();
      setStudyHistory({});
    }
  };

  // Handle quiz submission + auto-mint missed trap FSRS cards + Cross-Aware AI Agent Workforce
  const handleRecordQuizResult = (questionId: string, isCorrect: boolean) => {
    setQuizHistory((prev) => ({
      ...prev,
      [questionId]: isCorrect,
    }));
    const q = trickQuestions.find((item) => item.id === questionId);
    if (q) {
      if (!isCorrect) {
        const correctOpt = q.options.find((opt) => opt.key === q.correctAnswer);
        mintQuizTrapCardIfMissed({
          id: q.id,
          domainId: q.domainId,
          domainName: q.domainName,
          question: q.scenario,
          answer: correctOpt ? `${correctOpt.text} — ${q.correctExplanation}` : q.correctExplanation,
          tip: q.trickAlert || q.correctExplanation,
        });
      }
      dispatchStudyEvent({
        sourceTab: "simulator",
        domainId: q.domainId,
        topic: q.scenario.slice(0, 72),
        outcome: isCorrect ? "correct" : "incorrect",
      });
    }
    handleMarkDailyStepComplete("step-trap-drill");
  };

  // Reset quiz history
  const handleResetQuiz = () => {
    if (window.confirm("Are you sure you want to reset all your quiz answers?")) {
      allowProgressReset();
      setQuizHistory({});
    }
  };

  const handleImportProgress = (study: any, quiz: any) => {
    allowProgressReset();
    setStudyHistory(study);
    setQuizHistory(quiz);
  };

  // Full reset. Readiness reads many stores (vault, architecture studio, game stats, spaced repetition,
  // AI workforce memory and their Firestore copies), so clearing only study/quiz history left a non-zero
  // percentage behind. Clear everything, push the empty state to the cloud, then reload so every
  // in-memory store starts clean.
  const handleClearAllProgress = async () => {
    if (user && !cloudWritesAllowedRef.current) {
      window.alert("Your cloud copy cannot be reached right now, so a reset would only be partial and your progress would come back. Please try again once you are back online.");
      return;
    }
    if (!window.confirm("Reset ALL progress on this account and this device? This clears flashcards, quizzes, study time, streaks, the Distractor Vault, Architecture Studio, game stats, review schedules, AI tutor memory and readiness history. It cannot be undone.")) {
      return;
    }
    const uid = user?.uid ?? null;
    try {
      if (uid && cloudWritesAllowedRef.current) {
        allowProgressReset();
        await saveProgressToCloud(uid, {
          totalStudyMinutes: 0,
          todayStudyMinutes: 0,
          dailyStudyGoal,
          studyHistory: {},
          quizHistory: {},
          dailyMinutesLog: {},
          honePathwayState: {},
          trickSimulatorState: {},
          vaultState: {},
        });
        await clearUserFirestoreProgress(uid);
      }
    } catch (err) {
      console.warn("Cloud reset incomplete (local data is still cleared):", err);
    } finally {
      clearLocalProgress(uid);
      window.location.reload();
    }
  };

  // Switch to Smart Review / Flashcards for a specific domain
  const handleSelectDomainForFlashcards = (domainId: string) => {
    setSelectedDomainForFlashcards(domainId);
    setPrimaryTab("practice");
    setPracticeSubTab("smart-review");
  };

  // Comprehensive Exam Readiness Calculation using official domain weights, FSRS retention & multi-tool metrics
  const allFlashcards = React.useMemo(
    () => [...customFlashcards, ...initialFlashcards],
    [customFlashcards]
  );
  const totalCards = allFlashcards.length;
  const knownCards = Object.values(studyHistory).filter((v) => v === "known").length;
  const correctQuizzes = Object.values(quizHistory).filter((v) => v === true).length;

  // True until the learner's saved progress has loaded: readiness would otherwise flash 0% / "calibrating".
  const progressLoading = authLoading || redirectLoading;

  const readinessReport: ExamConfidenceReport = React.useMemo(
    () =>
      calculateComprehensiveReadiness(
        allFlashcards,
        studyHistory,
        trickQuestions,
        quizHistory,
        totalStudyMinutes,
        streak,
        activeCertTrack,
        workforceMemory
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [allFlashcards, studyHistory, quizHistory, totalStudyMinutes, streak, activeCertTrack, workforceMemory, fsrsRevision]
  );
  const readinessScore = readinessReport.readinessScore;

  const dueReviewCount = React.useMemo(
    () => getDueFlashcardsCount(allFlashcards, studyHistory),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [allFlashcards, studyHistory, fsrsRevision]
  );

  const primaryNavItems: Array<{
    id: PrimaryAppTab;
    label: string;
    icon: React.ComponentType<any>;
    badgeCount?: number;
    tourTarget?: string;
  }> = [
    { id: "today", label: "Today", icon: Compass, tourTarget: "dashboard" },
    { id: "learn", label: "Learn", icon: Building2, tourTarget: "blueprint-lesson" },
    {
      id: "practice",
      label: "Practice",
      icon: Layers,
      badgeCount: dueReviewCount,
      tourTarget: "simulator",
    },
    { id: "tutor", label: "Tutor", icon: Bot, tourTarget: "professor" },
    { id: "progress", label: "Progress", icon: TrendingUp },
  ];

  return (
    <div className={`bg-[#F8FAFC] dark:bg-slate-950 text-slate-900 dark:text-slate-100 h-[100dvh] w-full flex flex-col overflow-hidden font-sans ${darkMode ? "dark" : ""}`}>
      
      {/* Top 3-Zone Navigation Bar (Single Row on Mobile & Desktop) */}
      <header className="border-b border-slate-200/80 dark:border-slate-800/80 px-3 sm:px-6 bg-white/92 dark:bg-slate-900/92 backdrop-blur-xl shrink-0 z-20 pt-[max(0.4rem,env(safe-area-inset-top))] pb-1.5 md:pt-[max(0.55rem,env(safe-area-inset-top))] md:pb-2 relative">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-2 sm:gap-4 min-h-[44px]">
          {/* Zone 1 (Left): Brand */}
          <button
            type="button"
            onClick={() => handleTabChange("today")}
            className="flex items-center gap-2 sm:gap-2.5 shrink-0 cursor-pointer text-left"
          >
            <img
              src="/apple-touch-icon.png"
              alt="CloudMaster"
              className="w-7 h-7 sm:w-8 sm:h-8 rounded-xl border border-slate-200/60 dark:border-slate-700/60 shadow-xs shrink-0 object-cover"
            />
            <span className="font-display font-bold tracking-tight text-sm sm:text-base text-slate-900 dark:text-white whitespace-nowrap shrink-0">
              CloudMaster
            </span>
          </button>

          {/* Zone 2 (Center, Desktop): 5 Primary Destinations */}
          <nav
            aria-label="Primary desktop navigation"
            className="hidden md:flex items-center gap-1 lg:gap-2 shrink-0"
          >
            {primaryNavItems.map((item) => {
              const Icon = item.icon;
              const isActive = primaryTab === item.id;
              return (
                <button
                  key={item.id}
                  data-tour-target={item.tourTarget}
                  onClick={() => handleTabChange(item.id)}
                  aria-current={isActive ? "page" : undefined}
                  className={`relative min-h-[40px] px-3 py-1.5 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer rounded-lg ${
                    isActive
                      ? "text-slate-900 dark:text-white"
                      : "text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100/80 dark:hover:bg-slate-800/70"
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 shrink-0 ${
                      isActive ? "text-[#FF9900]" : "text-slate-400"
                    }`}
                  />
                  <span>{item.label}</span>
                  {typeof item.badgeCount === "number" && item.badgeCount > 0 && (
                    <span className="text-[10px] font-mono font-bold text-amber-600 dark:text-amber-400 tabular-nums">
                      {item.badgeCount}
                    </span>
                  )}
                  {isActive && (
                    <span className="absolute left-3 right-3 -bottom-2 h-0.5 rounded-full bg-[#FF9900]" />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3 (Right): Compact Status + Search + Sync/Account */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              onClick={() => {
                triggerHaptic("light");
                setShowCommandPalette(true);
              }}
              className="flex items-center justify-center gap-1.5 min-h-[38px] min-w-[38px] sm:min-w-0 sm:px-2.5 py-1.5 rounded-xl bg-slate-100/90 dark:bg-slate-800/90 hover:bg-slate-200/80 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 text-xs font-medium transition-colors cursor-pointer border border-slate-200/70 dark:border-slate-700/70 shrink-0"
              title="Quick Jump (⌘K)"
              aria-label="Open Quick Search"
            >
              <Search className="w-3.5 h-3.5 shrink-0" />
              <kbd className="hidden lg:inline-block text-[10px] font-mono text-slate-400 dark:text-slate-500">
                ⌘K
              </kbd>
            </button>

            <button
              type="button"
              onClick={() => {
                triggerHaptic("light");
                setDarkMode((d) => !d);
              }}
              className="flex items-center justify-center min-h-[38px] min-w-[38px] rounded-xl bg-slate-100/90 dark:bg-slate-800/90 hover:bg-slate-200/80 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition-colors cursor-pointer border border-slate-200/70 dark:border-slate-700/70 shrink-0"
              title={darkMode ? "Switch to light mode (Ctrl+Shift+D)" : "Switch to dark mode (Ctrl+Shift+D)"}
              aria-label={darkMode ? "Switch to light mode" : "Switch to dark mode"}
              aria-pressed={darkMode}
            >
              {darkMode ? <Sun className="w-4 h-4 text-amber-500" /> : <Moon className="w-4 h-4 text-indigo-500" />}
            </button>

            <SoundToggle className="flex items-center justify-center min-h-[38px] min-w-[38px] rounded-xl bg-slate-100/90 dark:bg-slate-800/90 hover:bg-slate-200/80 dark:hover:bg-slate-700 transition-colors cursor-pointer border border-slate-200/70 dark:border-slate-700/70 shrink-0" />

            <button
              data-tour-target="agents"
              onClick={() => {
                triggerHaptic("light");
                setShowExamConfidenceModal(true);
              }}
              className="flex items-center gap-1.5 min-h-[38px] px-2.5 py-1.5 rounded-xl bg-slate-100/80 dark:bg-slate-800/80 hover:bg-slate-200/70 dark:hover:bg-slate-700/70 transition-colors cursor-pointer shrink-0 tabular-nums"
              title={
                readinessReport.forecastReady
                  ? "Open Exam Passing Confidence Report"
                  : "Open Exam Passing Confidence Report (forecast still calibrating)"
              }
            >
              <span
                className={`w-2 h-2 rounded-full shrink-0 ${
                  readinessScore >= 80
                    ? "bg-emerald-500"
                    : readinessScore >= 40
                    ? "bg-amber-500"
                    : "bg-slate-400"
                }`}
              />
              <span className="text-xs font-bold text-slate-800 dark:text-slate-100 whitespace-nowrap">
                {progressLoading ? (
                  <span className="cm-skeleton inline-block h-3 w-14 align-middle" aria-label="Loading readiness" />
                ) : (
                  readinessReport.forecastReady ? (
                    <>
                      {readinessScore}%{" "}
                      <span className="hidden sm:inline font-medium text-slate-500 dark:text-slate-400">
                        Ready
                      </span>
                    </>
                  ) : (
                    // Below the evidence minimum a percentage would be a guess, so show unlock progress instead.
                    <>
                      {Math.min(readinessReport.evidencePoints, FORECAST_MIN_EVIDENCE)}/{FORECAST_MIN_EVIDENCE}{" "}
                      <span className="hidden sm:inline font-medium text-slate-500 dark:text-slate-400">
                        to unlock
                      </span>
                    </>
                  )
                )}
              </span>
            </button>

            <div
              className={`hidden sm:flex px-2.5 min-h-[38px] py-1.5 text-xs font-semibold rounded-xl items-center gap-1 shrink-0 tabular-nums ${
                streak >= 3
                  ? "bg-amber-500/10 text-amber-600 dark:text-amber-400"
                  : "bg-slate-100/80 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300"
              }`}
              title={`${streak} Day Study Streak`}
            >
              <Flame
                className={`w-3.5 h-3.5 shrink-0 ${
                  streak >= 7
                    ? "text-rose-500 fill-rose-500"
                    : streak >= 3
                    ? "text-amber-500 fill-amber-500"
                    : "text-slate-400"
                }`}
              />
              <span className="whitespace-nowrap">{streak}d</span>
            </div>

            {authLoading ? (
              <div className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 animate-pulse border border-slate-200 dark:border-slate-750 shrink-0" />
            ) : user ? (
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  onClick={() => {
                    setShowSyncStatsPanel(!showSyncStatsPanel);
                    if (!showSyncStatsPanel) measurePingLatency();
                  }}
                  className="hidden sm:flex items-center gap-1.5 min-h-[38px] px-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-300 cursor-pointer shrink-0"
                  title="Cloud Sync Diagnostics"
                  aria-label="Toggle Cloud Health Dashboard"
                >
                  <CloudLightning
                    className={`w-4 h-4 shrink-0 ${
                      isOffline
                        ? "text-red-500"
                        : syncing || cloudSyncOk === false || pendingChanges > 0
                        ? "text-[#FF9900]"
                        : "text-emerald-500"
                    }`}
                  />
                  <span className="hidden lg:inline text-[11px] font-medium tabular-nums">
                    {syncing ? "Syncing" : isOffline ? "Offline" : cloudSyncOk === false || pendingChanges > 0 ? "Unsaved" : "Synced"}
                  </span>
                </button>

                <div
                  className="flex items-center gap-1.5 bg-slate-100 dark:bg-slate-800 p-1 sm:pl-1.5 sm:pr-2 sm:py-1 rounded-full border border-slate-200 dark:border-slate-700 shrink-0"
                  title={`${user.displayName || "Cloud Learner"} (${user.email || "Anonymous"})`}
                >
                  {user.photoURL ? (
                    <img
                      src={user.photoURL}
                      alt="avatar"
                      referrerPolicy="no-referrer"
                      className="w-6 h-6 sm:w-5 sm:h-5 rounded-full border border-slate-300 dark:border-slate-600 object-cover shrink-0"
                    />
                  ) : (
                    <div className="w-6 h-6 sm:w-5 sm:h-5 rounded-full bg-slate-800 dark:bg-slate-900 text-[#FF9900] flex items-center justify-center font-bold text-[10px] border border-slate-700 dark:border-slate-800 shrink-0 uppercase">
                      {(user.displayName || user.email || "A").charAt(0)}
                    </div>
                  )}
                  <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 max-w-[64px] truncate hidden lg:inline-block">
                    {user.displayName?.split(" ")[0] || (user.isAnonymous ? "Guest" : "Learner")}
                  </span>
                  <button
                    onClick={() => logoutUser()}
                    className="hidden sm:inline-flex p-0.5 text-slate-400 hover:text-red-500 transition-colors shrink-0 cursor-pointer"
                    title="Sign Out"
                  >
                    <LogOut className="w-3 h-3 shrink-0" />
                  </button>
                </div>
              </div>
            ) : (
              <button
                onClick={() => {
                  // Local development (npm run dev:emulator): no Google popup, one-tap test account.
                  (isAuthEmulator ? loginWithDevAccount() : loginWithGoogle()).catch((err) => {
                    console.error("Sign in failed:", err);
                  });
                }}
                className="flex items-center gap-1.5 min-h-[38px] px-2.5 sm:px-3 py-1.5 bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 text-xs font-bold rounded-xl hover:opacity-90 transition-all shadow-xs cursor-pointer shrink-0 whitespace-nowrap"
                title={isAuthEmulator ? "Sign in with the local test account (Auth Emulator)" : "Sign in with Google to sync progress across devices"}
              >
                <UserIcon className="w-3.5 h-3.5 shrink-0 text-[#FF9900] dark:text-slate-950" />
                <span className="hidden xs:inline">Sign In</span>
              </button>
            )}
          </div>
        </div>

        {/* Floating Sync Telemetry Diagnostics Popover (Works on Mobile & Desktop) */}
        {showSyncStatsPanel && (
          <div className="fixed left-3 right-3 md:left-auto md:right-6 top-[calc(4rem+env(safe-area-inset-top))] md:top-16 md:w-72 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-xl z-50 animate-fade-in text-xs space-y-3">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2">
              <span className="font-bold uppercase tracking-wider text-[10px] text-slate-400 dark:text-slate-500">
                Cloud Sync Diagnostics
              </span>
              <button
                onClick={() => setShowSyncStatsPanel(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 font-bold p-1 cursor-pointer"
                aria-label="Close Cloud Sync Diagnostics"
              >
                ✕
              </button>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-slate-500 dark:text-slate-400">Server Latency Ping:</span>
                <div className="flex items-center gap-1.5">
                  {isCheckingPing ? (
                    <span className="text-[10px] font-mono text-amber-500">pinging...</span>
                  ) : pingLatency !== null ? (
                    <span className="font-mono font-bold text-emerald-500 tabular-nums">
                      {pingLatency} ms
                    </span>
                  ) : (
                    <span className="font-mono text-red-500">Timeout</span>
                  )}
                  <button
                    onClick={measurePingLatency}
                    disabled={isCheckingPing}
                    className="p-1 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-600 rounded transition-colors cursor-pointer"
                    title="Measure server response time"
                  >
                    <RefreshCw className={`w-3 h-3 shrink-0 ${isCheckingPing ? "animate-spin" : ""}`} />
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-slate-500 dark:text-slate-400">Network State:</span>
                <span className={`font-bold ${isOffline ? "text-rose-500" : "text-emerald-500"}`}>
                  {isOffline ? "Offline" : "Online"}
                </span>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-slate-500 dark:text-slate-400">Database Engine:</span>
                <span className="font-bold text-slate-700 dark:text-slate-200">
                  PostgreSQL + Firestore
                </span>
              </div>

              <div className="flex flex-col gap-1 pt-2 border-t border-slate-100 dark:border-slate-800">
                <div className="flex items-center justify-between text-[10px]">
                  <span className="text-slate-400">Last Sync Cycle:</span>
                  <span className="font-bold font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                    {lastSyncTime ? lastSyncTime.toLocaleTimeString() : "No saved cycle"}
                  </span>
                </div>
                {user && (
                  <button
                    onClick={() => handleForceSync()}
                    disabled={syncing || isOffline}
                    className="w-full mt-1 bg-slate-900 hover:bg-slate-800 text-[#FF9900] py-2 font-bold text-[11px] rounded-lg transition-all disabled:opacity-50 cursor-pointer"
                  >
                    {syncing ? "Pushing State..." : "Force Re-Sync"}
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </header>

      {/* Offline Alert Banner */}
      {isOffline && (
        <div className="bg-red-50 dark:bg-red-900/30 border-b border-red-200 dark:border-red-900/50 p-2 flex items-center justify-center gap-2 text-red-700 dark:text-red-400 text-xs font-bold shrink-0">
          <AlertTriangle className="w-4 h-4" />
          <span>You are currently offline. Cloud syncing is paused, but you can continue studying using local storage!</span>
        </div>
      )}

      {/* Read-Only Demo Mode Active Banner */}
      {isDemoMode && (
        <div className="bg-amber-50 dark:bg-amber-900/30 border-b border-amber-200 dark:border-amber-900/50 p-2.5 flex items-center justify-between gap-2 text-amber-800 dark:text-amber-400 text-xs font-bold shrink-0 px-4">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-[#FF9900]" />
            <span>⚡ Read-Only Demo Mode Active: {demoModeReason || "Cloud database offline or unavailable. Using cached local data."}</span>
          </div>
          <button
            onClick={() => {
              setIsDemoMode(false);
              setDemoModeReason(null);
            }}
            className="text-[10px] uppercase tracking-wider px-2 py-1 bg-amber-200 dark:bg-amber-800 text-amber-900 dark:text-amber-200 rounded hover:bg-amber-300 transition-colors cursor-pointer"
          >
            Retry Cloud
          </button>
        </div>
      )}

      {/* Redirect Auth Loading feedback */}
      {redirectLoading && (
        <div className="bg-amber-500/10 dark:bg-amber-500/20 border-b border-[#FF9900]/30 p-2.5 flex items-center justify-center gap-2.5 text-amber-800 dark:text-amber-400 text-xs font-bold shrink-0 animate-pulse">
          <RefreshCw className="w-4 h-4 animate-spin text-[#FF9900]" />
          <span>Securing cloud session with Google authentication... Verifying redirect credentials, please hold.</span>
        </div>
      )}

      {/* Iframe Notice Banner for Sign In */}
      {isIframe && !user && (
        <div className="bg-amber-50 dark:bg-amber-900/20 border-b border-amber-200 dark:border-amber-900/40 p-2 flex flex-col sm:flex-row items-center justify-center gap-2 text-amber-800 dark:text-amber-400 text-xs font-bold shrink-0 text-center animate-fade-in">
          <div className="flex items-center gap-1.5">
            <AlertTriangle className="w-4 h-4 text-[#FF9900]" />
            <span>Google Sign-In is restricted inside preview iframes. Please open this app in a new tab to authenticate securely.</span>
          </div>
          <a
            href={window.location.href}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 px-2.5 py-1 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded text-[10px] uppercase tracking-wide transition-all cursor-pointer shadow-sm"
          >
            <ExternalLink className="w-3 h-3" />
            <span>Open App in New Tab</span>
          </a>
        </div>
      )}

      {/* Main Centered Study Stage (5-Tab Architecture) */}
      <main
        ref={mainRef}
        className="flex-1 p-3.5 sm:p-6 pb-24 md:pb-[max(2.5rem,env(safe-area-inset-bottom))] min-h-0 overflow-y-auto touch-scroll"
      >
        <div className="max-w-7xl mx-auto">
          {primaryTab === "today" && (
            <TodayPathView
              profile={learningProfile}
              readinessReport={readinessReport}
              domains={domainsData}
              flashcards={allFlashcards}
              studyHistory={studyHistory}
              todayStudyMinutes={todayStudyMinutes}
              dailyStudyGoal={dailyStudyGoal}
              streak={streak}
              onCompletePlacement={handleCompletePlacement}
              onDismissOnboarding={handleDismissOnboarding}
              onToggleDailyStep={handleToggleDailyStep}
              onLaunchDailyStep={handleLaunchDailyStep}
              onMarkCard={handleMarkCard}
              onAddStudyMinutes={handleAddStudyMinutes}
              onNavigateToTab={handleTabChange}
              onOpenConfidenceHub={() => setShowExamConfidenceModal(true)}
              onLaunchProfessorDrill={launchProfessorDrill}
              onRecordPlacementAnswer={handleRecordPlacementAnswer}
              quizHistory={quizHistory}
              onRecordQuizResult={handleRecordQuizResult}
              progressLoading={progressLoading}
            />
          )}

          <Suspense fallback={<TabSkeleton />}>
          {primaryTab === "learn" && (
            <LearnHubWorkspace
              subTab={learnSubTab}
              onChangeSubTab={setLearnSubTab}
              user={user}
              activeCertTrack={activeCertTrack}
              readinessReport={readinessReport}
              blueprintTargetChapterId={blueprintTargetChapterId}
              architectureTargetScenarioId={architectureTargetScenarioId}
              vaultState={vaultState}
              onSaveVaultState={setVaultState}
              onAddStudyMinutes={(mins) => {
                handleAddStudyMinutes(mins);
                if (learnSubTab === "blueprint") {
                  handleMarkDailyStepComplete("step-blueprint-lesson");
                }
              }}
              onNavigateToTab={handleTabChange}
              onLaunchProfessorDrill={launchProfessorDrill}
              onOpenBlueprintChapter={openBlueprintChapter}
              onOpenArchitectureScenario={openArchitectureScenario}
            />
          )}

          {primaryTab === "practice" && (
            <PracticeHubWorkspace
              subTab={practiceSubTab}
              onChangeSubTab={setPracticeSubTab}
              arcadeMode={arcadeMode}
              onChangeArcadeMode={setArcadeMode}
              dueCount={dueReviewCount}
              user={user}
              aiModelMode={aiModelMode}
              allFlashcards={allFlashcards}
              studyHistory={studyHistory}
              quizHistory={quizHistory}
              selectedDomainForFlashcards={selectedDomainForFlashcards}
              readinessReport={readinessReport}
              readinessScore={readinessScore}
              trickSimulatorState={trickSimulatorState}
              honeState={honeState}
              onSaveTrickState={setTrickSimulatorState}
              onSaveHoneState={setHoneState}
              onMarkCard={handleMarkCard}
              onResetStudyHistory={handleResetStudyHistory}
              onRecordQuizResult={handleRecordQuizResult}
              onResetQuiz={handleResetQuiz}
              onAddStudyMinutes={handleAddStudyMinutes}
              onCompleteDailyStep={handleMarkDailyStepComplete}
              onNavigateToTab={handleTabChange}
              onLaunchProfessorDrill={launchProfessorDrill}
              onOpenConfidenceHub={() => setShowExamConfidenceModal(true)}
            />
          )}

          {primaryTab === "tutor" && (
            <TutorHubWorkspace
              subTab={tutorSubTab}
              onChangeSubTab={setTutorSubTab}
              user={user}
              aiModelMode={aiModelMode}
              studyHistory={studyHistory}
              quizHistory={quizHistory}
              readinessReport={readinessReport}
              professorDrillIntent={professorDrillIntent}
              onConsumeDrillIntent={() => setProfessorDrillIntent(null)}
              onOpenConfidenceHub={() => setShowExamConfidenceModal(true)}
              onNavigateToTab={handleTabChange}
              onAddStudyMinutes={handleAddStudyMinutes}
              onOpenAudioTour={() => setIsTourModalOpen(true)}
              onOpenAudioDrawer={() => setIsDrawerOpen(true)}
            />
          )}

          {primaryTab === "progress" && (
            <ProgressHubWorkspace
                syncState={{ signedIn: Boolean(user && !user.isAnonymous), cloudOk: cloudSyncOk, pendingChanges, lastSaved: lastSyncTime }}
              subTab={progressSubTab}
              onChangeSubTab={setProgressSubTab}
              learningProfile={learningProfile}
              onCompletePlacement={handleCompletePlacement}
              onRecordPlacementAnswer={handleRecordPlacementAnswer}
              domains={domainsData}
              flashcards={allFlashcards}
              studyHistory={studyHistory}
              quizHistory={quizHistory}
              dailyStudyGoal={dailyStudyGoal}
              todayStudyMinutes={todayStudyMinutes}
              totalStudyMinutes={totalStudyMinutes}
              dailyMinutesLog={dailyMinutesLog}
              streak={streak}
              user={user}
              authLoading={authLoading || redirectLoading}
              syncing={syncing}
              redirectError={redirectError}
              redirectSuggestedAction={redirectSuggestedAction}
              redirectErrorGuide={redirectErrorGuide}
              interviewHistory={interviewHistory}
              darkMode={darkMode}
              onToggleDarkMode={() => {
                triggerHaptic("light");
                setDarkMode(!darkMode);
              }}
              hapticsOn={hapticsOn}
              onToggleHaptics={() => {
                const next = !hapticsOn;
                setHapticsEnabled(next);
                setHapticsOn(next);
                if (next) triggerHaptic("success");
              }}
              aiModelMode={aiModelMode}
              onChangeAiModelMode={setAiModelMode}
              activeCertTrack={activeCertTrack}
              onChangeCertTrack={handleChangeCertTrack}
              onUpdateDailyGoal={handleUpdateDailyGoal}
              onAddStudyMinutes={handleAddStudyMinutes}
              onResetStudyMinutes={handleResetStudyMinutes}
              onNavigateToTab={handleTabChange}
              onSelectDomainForFlashcards={handleSelectDomainForFlashcards}
              onOpenConfidenceHub={() => setShowExamConfidenceModal(true)}
              readinessReport={readinessReport}
              onLaunchProfessorDrill={launchProfessorDrill}
              onMarkCard={handleMarkCard}
              onImportProgress={handleImportProgress}
              onClearAllProgress={handleClearAllProgress}
              onAlgorandLogin={handleAlgorandLogin}
              onAlgorandLogout={handleAlgorandLogout}
              onDownloadOfflineCompanion={handleDownloadOfflineCompanion}
              onOpenDeployGuide={() => setShowDeployGuide(true)}
            />
          )}
          </Suspense>
        </div>
      </main>

      {/* Apple iOS-Style Frosted 5-Tab Bottom Bar (Matches Desktop 1:1) */}
      <nav
        aria-label="Primary mobile navigation"
        className="md:hidden border-t border-slate-200/80 dark:border-slate-800/80 bg-white/90 dark:bg-slate-900/90 backdrop-blur-2xl shadow-[0_-4px_20px_-6px_rgba(15,23,42,0.08)] dark:shadow-[0_-4px_24px_-6px_rgba(0,0,0,0.45)] shrink-0 grid grid-cols-5 items-center px-1 z-20 pt-1.5 pb-[max(0.45rem,env(safe-area-inset-bottom))]"
      >
        {primaryNavItems.map((item) => {
          const Icon = item.icon;
          const isActive = primaryTab === item.id;
          return (
            <button
              key={item.id}
              data-tour-target={item.tourTarget}
              onClick={() => handleTabChange(item.id)}
              aria-current={isActive ? "page" : undefined}
              className={`relative flex flex-col items-center justify-center min-w-0 min-h-[44px] py-0.5 transition-colors cursor-pointer ${
                isActive
                  ? "text-amber-600 dark:text-amber-400"
                  : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
              }`}
              title={item.label}
            >
              <span
                className={`relative px-3 py-0.5 rounded-full transition-colors flex items-center justify-center ${
                  isActive ? "bg-amber-500/15" : ""
                }`}
              >
                <Icon className="w-5 h-5 shrink-0" />
                {typeof item.badgeCount === "number" && item.badgeCount > 0 && (
                  <span className="absolute -top-0.5 right-1 w-2 h-2 rounded-full bg-[#FF9900]" />
                )}
              </span>
              <span className="text-[11px] font-medium mt-0.5 leading-none truncate max-w-full">
                {item.label}
              </span>
            </button>
          );
        })}
      </nav>

      {/* Modal 1: 10-Minute Rapid Onboarding Walkthrough */}
      {showQuickStartGuide && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))]">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-sm max-w-2xl w-full p-6 space-y-5 shadow-2xl relative animate-fade-in">
            <button
              onClick={() => setShowQuickStartGuide(false)}
              className="absolute top-4 right-4 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 rounded-sm"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
              <div className="w-10 h-10 bg-amber-500/10 text-amber-500 flex items-center justify-center rounded-sm border border-amber-500/30 shrink-0">
                <Compass className="w-6 h-6" />
              </div>
              <div>
                <h3 className="font-extrabold text-base text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  10-Minute Cloud Practitioner Onboarding
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Master the 4 core workflows of this application in 10 minutes or less.
                </p>
              </div>
            </div>

            {/* Step Progress Bar */}
            <div className="grid grid-cols-4 gap-2">
              {[
                { step: 1, title: "1. Swarm Council", time: "Min 1-3" },
                { step: 2, title: "2. Real Scenarios", time: "Min 4-6" },
                { step: 3, title: "3. Security Audit", time: "Min 7-8" },
                { step: 4, title: "4. ASA Credential", time: "Min 9-10" }
              ].map(s => (
                <button
                  key={s.step}
                  onClick={() => setQuickStartStep(s.step)}
                  className={`p-2 rounded-xs border text-left transition-all cursor-pointer ${
                    quickStartStep === s.step
                      ? "bg-amber-500/10 border-amber-500/50 text-amber-600 dark:text-amber-400"
                      : "bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-500"
                  }`}
                >
                  <span className="block text-[10px] font-black uppercase">{s.time}</span>
                  <span className="block text-[11px] font-bold truncate">{s.title}</span>
                </button>
              ))}
            </div>

            {/* Step Content */}
            <div className="bg-slate-50 dark:bg-slate-950 p-4 rounded-xs border border-slate-200 dark:border-slate-800 space-y-3">
              {quickStartStep === 1 && (
                <div className="space-y-2">
                  <span className="text-xs font-black text-amber-500 uppercase tracking-wider block">
                    Step 1: Consult Your AI Swarm Council (3 mins)
                  </span>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    Meet <strong>Archie</strong> (Solutions Architect), <strong>PennyWise</strong> (FinOps), <strong>Guardian</strong> (Security), and <strong>Trap Master</strong> (Exam Traps). Ask any CLF-C02 question or spawn your own custom AI agent!
                  </p>
                  <button
                    onClick={() => {
                      setShowQuickStartGuide(false);
                      handleTabChange("agents");
                    }}
                    className="px-3 py-1.5 bg-amber-500 hover:bg-amber-600 text-slate-950 font-black text-xs rounded-xs flex items-center gap-1.5 cursor-pointer"
                  >
                    <span>Launch AI Swarm Platform</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {quickStartStep === 2 && (
                <div className="space-y-2">
                  <span className="text-xs font-black text-amber-500 uppercase tracking-wider block">
                    Step 2: Tackle Real Exam Scenarios (3 mins)
                  </span>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    Test your knowledge against real AWS CLF-C02 scenarios with distractor traps and community RLHF voting.
                  </p>
                  <button
                    onClick={() => {
                      setShowQuickStartGuide(false);
                      handleTabChange("simulator");
                    }}
                    className="px-3 py-1.5 bg-amber-500 hover:bg-amber-600 text-slate-950 font-black text-xs rounded-xs flex items-center gap-1.5 cursor-pointer"
                  >
                    <span>Try Exam Simulator</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {quickStartStep === 3 && (
                <div className="space-y-2">
                  <span className="text-xs font-black text-amber-500 uppercase tracking-wider block">
                    Step 3: Run Zero-Trust Security Pen-Test (2 mins)
                  </span>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    Verify application security posture. The Guardian Shield runs rate limiters (120 req/min/IP), anti-XSS filters, and prompt injection guards.
                  </p>
                  <button
                    onClick={() => {
                      setShowQuickStartGuide(false);
                      handleTabChange("agents");
                    }}
                    className="px-3 py-1.5 bg-amber-500 hover:bg-amber-600 text-slate-950 font-black text-xs rounded-xs flex items-center gap-1.5 cursor-pointer"
                  >
                    <span>Run Security Pen-Test Audit</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {quickStartStep === 4 && (
                <div className="space-y-2">
                  <span className="text-xs font-black text-amber-500 uppercase tracking-wider block">
                    Step 4: Mint Web3 Blockchain Credential (2 mins)
                  </span>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    Mint an immutable Solutions Architect credential on Algorand testnet directly inside the Web3 Portal!
                  </p>
                  <button
                    onClick={() => {
                      setShowQuickStartGuide(false);
                      handleTabChange("algorand");
                    }}
                    className="px-3 py-1.5 bg-amber-500 hover:bg-amber-600 text-slate-950 font-black text-xs rounded-xs flex items-center gap-1.5 cursor-pointer"
                  >
                    <span>Open Algorand Web3 Portal</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>

            <div className="flex justify-between items-center pt-2">
              <span className="text-[10px] text-slate-400 font-mono">
                Step {quickStartStep} of 4 • 10-Min Cloud Master Curriculum
              </span>
              <button
                onClick={() => setShowQuickStartGuide(false)}
                className="px-4 py-1.5 bg-slate-900 text-white font-bold text-xs rounded-xs hover:bg-slate-800 cursor-pointer"
              >
                Close Walkthrough
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal 2: Deployment & Hosting Center */}
      {showDeployGuide && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))]">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-sm max-w-2xl w-full p-6 space-y-5 shadow-2xl relative animate-fade-in">
            <button
              onClick={() => setShowDeployGuide(false)}
              className="absolute top-4 right-4 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 rounded-sm"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
              <div className="w-10 h-10 bg-cyan-500/10 text-cyan-500 flex items-center justify-center rounded-sm border border-cyan-500/30 shrink-0">
                <Rocket className="w-6 h-6" />
              </div>
              <div>
                <h3 className="font-extrabold text-base text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  Cloud Deployment & Hosting Center
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Ready to publish this application? Choose your preferred deployment target below.
                </p>
              </div>
            </div>

            {/* Deployment Targets */}
            <div className="space-y-3">
              <div className="bg-slate-50 dark:bg-slate-950 p-3 rounded-xs border border-cyan-800/60 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-black text-xs text-cyan-500 flex items-center gap-1.5 font-mono">
                    <Globe className="w-3.5 h-3.5" />
                    1-CLICK GOOGLE CLOUD RUN (RECOMMENDED)
                  </span>
                  <span className="text-[9px] bg-cyan-950 text-cyan-300 font-bold px-1.5 py-0.5 rounded-xs border border-cyan-800">
                    NATIVE
                  </span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  Deploy directly to Google Cloud Run containers with zero configuration! Click the <strong>"Share / Deploy"</strong> button in the AI Studio top toolbar to generate a shareable HTTPS URL.
                </p>
              </div>

              <div className="bg-slate-50 dark:bg-slate-950 p-3 rounded-xs border border-slate-200 dark:border-slate-800 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-black text-xs text-amber-500 flex items-center gap-1.5 font-mono">
                    <Zap className="w-3.5 h-3.5" />
                    CLOUDFLARE PAGES & WORKERS
                  </span>
                  <span className="text-[9px] bg-amber-950 text-amber-300 font-bold px-1.5 py-0.5 rounded-xs border border-amber-800">
                    EDGE KV
                  </span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  Sub-10ms global delivery with Cloudflare Workers KV cache. Static frontend bundles serve via Cloudflare Pages and backend routes proxy via Cloudflare Workers.
                </p>
              </div>

              <div className="bg-slate-50 dark:bg-slate-950 p-3 rounded-xs border border-slate-200 dark:border-slate-800 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-black text-xs text-emerald-500 flex items-center gap-1.5 font-mono">
                    <Sparkles className="w-3.5 h-3.5" />
                    GEMINI 3.6 FLASH API KEY INTEGRATION
                  </span>
                  <span className="text-[9px] bg-emerald-950 text-emerald-300 font-bold px-1.5 py-0.5 rounded-xs border border-emerald-800">
                    SERVER-SIDE
                  </span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  Gemini API is integrated server-side via Express endpoint <code>/api/gemini/agent-insight</code> using <code>@google/genai</code>. Your API key is configured safely in AI Studio <strong>Settings &gt; Secrets</strong>.
                </p>
              </div>
            </div>

            <div className="flex justify-between items-center pt-2 border-t border-slate-200 dark:border-slate-800">
              <span className="text-[10px] text-slate-400 font-mono">
                Port 3000 • Production Node 22 CommonJS Server Ready
              </span>
              <button
                onClick={() => setShowDeployGuide(false)}
                className="px-4 py-1.5 bg-slate-900 text-white font-bold text-xs rounded-xs hover:bg-slate-800 cursor-pointer"
              >
                Close Deployment Center
              </button>
            </div>
          </div>
        </div>
      )}

      <Suspense fallback={null}>
      {/* Official Exam Passing Confidence Modal */}
      <ExamPassingConfidenceModal
        report={readinessReport}
        isOpen={showExamConfidenceModal}
        loading={progressLoading}
        onClose={() => setShowExamConfidenceModal(false)}
        onNavigateToTab={handleTabChange}
        onLaunchProfessorDrill={launchProfessorDrill}
        dailyStudyGoal={dailyStudyGoal}
        onUpdateDailyGoal={handleUpdateDailyGoal}
        targetExamDate={learningProfile.targetExamDate}
      />

      {/* Spotlight Quick Jump (⌘K) */}
      <CommandPalette
        isOpen={showCommandPalette}
        onClose={() => setShowCommandPalette(false)}
        onNavigateToTab={(tab) => handleTabChange(tab)}
        onSelectDomain={handleSelectDomainForFlashcards}
        domains={domainsData}
        flashcards={initialFlashcards}
        distractors={distractorVault}
      />

      {/* Persistent Frosted-Glass Lesson Audio Player & Library Drawer */}
      <GlobalAudioPlayer />

      {/* Apple App Store AI Audio Tour, Dual-Host Podcasts & Voice Ask Studio */}
      <AIAudioTourStudio
        isOpen={isTourModalOpen}
        onClose={() => setIsTourModalOpen(false)}
        onNavigateToTab={handleTabChange}
        onOpenConfidenceHub={() => setShowExamConfidenceModal(true)}
        onLaunchProfessorDrill={launchProfessorDrill}
      />

      {/* Interactive Docked Spotlight App Tour Guide */}
      <FloatingSpotlightTour />

      {/* Smart Contextual Mobile Virtual AI Agent Bubbles & Live 6-Pillar Mesh */}
      <MobileAgentBubbles
        onNavigateToTab={handleTabChange}
        onOpenConfidenceHub={() => setShowExamConfidenceModal(true)}
        onLaunchProfessorDrill={launchProfessorDrill}
      />

      </Suspense>

      {/* Offline Study Mode Indicator */}
      <OfflineIndicator />
    </div>
  );
}
