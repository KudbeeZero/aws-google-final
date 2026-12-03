import React, { useState, lazy, Suspense } from "react";
import {
  AlertTriangle,
  BookOpen,
  Bot,
  Briefcase,
  Building2,
  Coins,
  Compass,
  Cpu,
  Crown,
  Database,
  Download,
  Headphones,
  HelpCircle,
  Layers,
  Moon,
  Radio,
  Rocket,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Sun,
  TrendingUp,
  Trophy,
  Volume2,
  VolumeX,
  Zap,
} from "lucide-react";
import { domainsData, distractorVault, trickQuestions } from "../data";
import { DomainData, Flashcard } from "../types";
import { ExamConfidenceReport } from "../services/readinessService";
import {
  LearnSubTab,
  LearningPathProfile,
  PracticeSubTab,
  ProgressSubTab,
  TutorSubTab,
} from "../services/learningPathService";
import { FsrsRating, ProfessorDrillIntent } from "../types/studyLoop";
import type { SyncState } from "./SystemStatus";
import type { CertTrack } from "../types/workforce";
import { BlueprintLessonView } from "./BlueprintLessonView";
import { VisualArchitectureLearning } from "./VisualArchitectureLearning";
import { TheDistractorVault } from "./TheDistractorVault";
import { FirstTimeTools } from "./FirstTimeTools";
import { SmartReviewQueueView } from "./SmartReviewQueueView";
import { FlashcardDeck } from "./FlashcardDeck";
import { TrickQuestionSimulator } from "./TrickQuestionSimulator";
import { AIQuestionBankView } from "./AIQuestionBankView";
import { LightningRushArena } from "./LightningRushArena";
import { ScenarioMatcher } from "./ScenarioMatcher";
import { NewAgeSlotMachine } from "./NewAgeSlotMachine";
import { SLOT_GAMES_ENABLED } from "../lib/flags";
import { TechnicalInterviewSimulator } from "./TechnicalInterviewSimulator";
import { InteractiveProfessor } from "./InteractiveProfessor";
import { DashboardView } from "./DashboardView";
import { ExamConfidenceHub } from "./ExamConfidenceHub";
import { StorageHub } from "./StorageHub";
import { Skeleton } from "./Skeleton";
import { DeleteAccountCard } from "./DeleteAccountCard";
import { LegalLinks } from "./LegalLinks";
import { AnalyticsToggle } from "./AnalyticsToggle";
import { ProCard } from "./ProCard";

// Heavy, rarely-first views load on demand (the Algorand SDK alone is several hundred KB).
const WarRoom = lazy(() => import("./WarRoom"));
const AgentDesk = lazy(() => import("./AgentDesk").then((m) => ({ default: m.AgentDesk })));
const RewardChests = lazy(() => import("./RewardChests").then((m) => ({ default: m.RewardChests })));
const SystemStatus = lazy(() => import("./SystemStatus"));
const AlgorandPortal = lazy(() => import("./AlgorandPortal").then((m) => ({ default: m.AlgorandPortal })));
const LazyFallback = () => <Skeleton className="h-72 w-full rounded-3xl" />;
import { PlacementOnboardingCard } from "./PlacementOnboardingCard";
import { PWAInstallButton } from "./PWAInstallButton";
import { triggerHaptic } from "../utils/haptics";

/* -------------------------------------------------------------------------- */
/* 1. LEARN HUB                                                               */
/* -------------------------------------------------------------------------- */

interface LearnHubWorkspaceProps {
  subTab: LearnSubTab;
  onChangeSubTab: (sub: LearnSubTab) => void;
  user: any;
  activeCertTrack: CertTrack;
  readinessReport: ExamConfidenceReport;
  blueprintTargetChapterId?: string;
  architectureTargetScenarioId?: string;
  vaultState: any;
  onSaveVaultState: (s: any) => void;
  onAddStudyMinutes: (mins: number) => void;
  onNavigateToTab: (tab: string, domainId?: string) => void;
  onLaunchProfessorDrill: (intent: Omit<ProfessorDrillIntent, "id" | "createdAt">) => void;
  onOpenBlueprintChapter: (chapterId: string) => void;
  onOpenArchitectureScenario: (scenarioId: string) => void;
}

export const LearnHubWorkspace: React.FC<LearnHubWorkspaceProps> = ({
  subTab,
  onChangeSubTab,
  user,
  activeCertTrack,
  readinessReport,
  blueprintTargetChapterId,
  architectureTargetScenarioId,
  vaultState,
  onSaveVaultState,
  onAddStudyMinutes,
  onNavigateToTab,
  onLaunchProfessorDrill,
  onOpenBlueprintChapter,
  onOpenArchitectureScenario,
}) => {
  const items: Array<{ id: LearnSubTab; label: string; icon: React.ComponentType<any> }> = [
    { id: "blueprint", label: "Blueprint Masterclass", icon: Building2 },
    { id: "visual-architecture", label: "Visual Architecture", icon: Layers },
    { id: "vault", label: "Distractor Vault", icon: HelpCircle },
    { id: "glossary", label: "Service Glossary", icon: BookOpen },
  ];

  return (
    <div className="space-y-5">
      <nav aria-label="Learn sections" className="grid grid-cols-2 sm:flex sm:items-center gap-1.5 p-1 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl sm:overflow-x-auto shadow-2xs">
        {items.map((item) => {
          const Icon = item.icon;
          const active = subTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => {
                triggerHaptic("light");
                onChangeSubTab(item.id);
              }}
              aria-current={active ? "page" : undefined}
              className={`min-h-[44px] px-2.5 sm:px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-2 text-left leading-tight sm:whitespace-nowrap sm:shrink-0 transition-colors cursor-pointer ${
                active
                  ? "bg-slate-900 dark:bg-white text-white dark:text-slate-950"
                  : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              }`}
            >
              <Icon className={`w-4 h-4 shrink-0 ${active ? "text-[#FF9900]" : "text-slate-400"}`} />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {subTab === "blueprint" && (
        <BlueprintLessonView
          user={user}
          onAddMinutes={onAddStudyMinutes}
          onNavigateToTab={onNavigateToTab}
          readinessReport={readinessReport}
          onLaunchProfessorDrill={onLaunchProfessorDrill}
          initialChapterId={blueprintTargetChapterId}
          onOpenArchitectureScenario={onOpenArchitectureScenario}
        />
      )}

      {subTab === "visual-architecture" && (
        <VisualArchitectureLearning
          user={user}
          certTrack={activeCertTrack}
          initialScenarioId={architectureTargetScenarioId}
          onOpenBlueprintChapter={onOpenBlueprintChapter}
          onLaunchProfessorDrill={onLaunchProfessorDrill}
          onNavigateToTab={onNavigateToTab}
        />
      )}

      {subTab === "vault" && (
        <TheDistractorVault
          vaultItems={distractorVault}
          user={user}
          certTrack={activeCertTrack}
          savedState={vaultState}
          onSaveState={onSaveVaultState}
          onLaunchProfessorDrill={onLaunchProfessorDrill}
        />
      )}

      {subTab === "glossary" && (
        <FirstTimeTools
          onNavigateToTab={onNavigateToTab}
          onSelectDomain={(domainId) => onNavigateToTab("flashcards", domainId)}
        />
      )}
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 2. PRACTICE HUB                                                            */
/* -------------------------------------------------------------------------- */

interface PracticeHubWorkspaceProps {
  subTab: PracticeSubTab;
  onChangeSubTab: (sub: PracticeSubTab) => void;
  arcadeMode: "lightning-rush" | "matching" | "slots";
  onChangeArcadeMode: (mode: "lightning-rush" | "matching" | "slots") => void;
  dueCount: number;
  user: any;
  aiModelMode: "fast" | "expert";
  allFlashcards: Flashcard[];
  studyHistory: Record<string, "known" | "review" | null>;
  quizHistory: Record<string, boolean>;
  selectedDomainForFlashcards: string;
  readinessReport: ExamConfidenceReport;
  readinessScore: number;
  trickSimulatorState: any;
  honeState: any;
  onSaveTrickState: (s: any) => void;
  onSaveHoneState: (s: any) => void;
  onMarkCard: (cardId: string, status: "known" | "review", rating?: FsrsRating) => void;
  onResetStudyHistory: () => void;
  onRecordQuizResult: (questionId: string, isCorrect: boolean) => void;
  onResetQuiz: () => void;
  onAddStudyMinutes: (mins: number) => void;
  onCompleteDailyStep: (stepId: string) => void;
  onNavigateToTab: (tab: string, domainId?: string) => void;
  onLaunchProfessorDrill: (intent: Omit<ProfessorDrillIntent, "id" | "createdAt">) => void;
  onOpenConfidenceHub: () => void;
}

export const PracticeHubWorkspace: React.FC<PracticeHubWorkspaceProps> = ({
  subTab,
  onChangeSubTab,
  arcadeMode,
  onChangeArcadeMode,
  dueCount,
  user,
  aiModelMode,
  allFlashcards,
  studyHistory,
  quizHistory,
  selectedDomainForFlashcards,
  readinessReport,
  readinessScore,
  trickSimulatorState,
  honeState,
  onSaveTrickState,
  onSaveHoneState,
  onMarkCard,
  onResetStudyHistory,
  onRecordQuizResult,
  onResetQuiz,
  onAddStudyMinutes,
  onCompleteDailyStep,
  onNavigateToTab,
  onLaunchProfessorDrill,
  onOpenConfidenceHub,
}) => {
  const [showFullDeckView, setShowFullDeckView] = useState(false);

  const items: Array<{ id: PracticeSubTab; label: string; icon: React.ComponentType<any> }> = [
    { id: "smart-review", label: `Smart Review (${dueCount})`, icon: Layers },
    { id: "simulator", label: "Exam Simulator", icon: AlertTriangle },
    { id: "question-bank", label: "AI Question Bank", icon: ShieldCheck },
    { id: "arcade", label: "Speed Arcade", icon: Zap },
    { id: "interview", label: "HONE Interview", icon: Briefcase },
  ];

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-1.5 p-1 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl overflow-x-auto shadow-2xs">
        {items.map((item) => {
          const Icon = item.icon;
          const active = subTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => {
                triggerHaptic("light");
                if (item.id === "smart-review") {
                  setShowFullDeckView(false);
                }
                onChangeSubTab(item.id);
              }}
              className={`min-h-[44px] px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer tabular-nums ${
                active
                  ? "bg-slate-900 dark:bg-white text-white dark:text-slate-950"
                  : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              }`}
            >
              <Icon className={`w-4 h-4 shrink-0 ${active ? "text-[#FF9900]" : "text-slate-400"}`} />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {subTab === "smart-review" &&
        (showFullDeckView ? (
          <div className="space-y-4">
            <div className="flex items-center justify-between bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl px-4 py-2.5">
              <span className="text-xs text-slate-600 dark:text-slate-300 font-medium">
                Browsing Full Flashcard Library
              </span>
              <button
                onClick={() => setShowFullDeckView(false)}
                className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#FF9900] text-slate-950 text-xs font-bold cursor-pointer"
              >
                Back to FSRS Smart Queue
              </button>
            </div>
            <FlashcardDeck
              flashcards={allFlashcards}
              domains={domainsData}
              studyHistory={studyHistory}
              quizHistory={quizHistory}
              onMarkCard={onMarkCard}
              onResetStudyHistory={onResetStudyHistory}
              initialDomainId={selectedDomainForFlashcards}
              readinessReport={readinessReport}
              onLaunchProfessorDrill={onLaunchProfessorDrill}
              onOpenConfidenceHub={onOpenConfidenceHub}
            />
          </div>
        ) : (
          <SmartReviewQueueView
            flashcards={allFlashcards}
            domains={domainsData}
            studyHistory={studyHistory}
            weakestDomainId={readinessReport.weakestDomain?.domainId}
            onMarkCard={onMarkCard}
            onAddStudyMinutes={onAddStudyMinutes}
            onCompleteDailyStep={onCompleteDailyStep}
            onOpenFullDeck={() => setShowFullDeckView(true)}
            onLaunchSimulator={() => onChangeSubTab("simulator")}
            onLaunchProfessorDrill={onLaunchProfessorDrill}
          />
        ))}

      {subTab === "simulator" && (
        <TrickQuestionSimulator
          questions={trickQuestions}
          quizHistory={quizHistory}
          onRecordResult={onRecordQuizResult}
          onResetQuiz={onResetQuiz}
          savedState={trickSimulatorState}
          onSaveState={onSaveTrickState}
          onLaunchProfessorDrill={onLaunchProfessorDrill}
        />
      )}

      {subTab === "question-bank" && (
        <AIQuestionBankView
          onRecordQuizResult={onRecordQuizResult}
          onAddStudyMinutes={onAddStudyMinutes}
        />
      )}

      {subTab === "arcade" && (
        <div className="space-y-4">
          <div className="flex items-center gap-2 p-1 bg-slate-100 dark:bg-slate-900/90 border border-slate-200/80 dark:border-slate-800 rounded-xl w-fit max-w-full overflow-x-auto">
            {[
              { id: "lightning-rush" as const, label: "Lightning Blitz 60s", icon: Sparkles },
              { id: "matching" as const, label: "Scenario Matcher", icon: Zap },
              ...(SLOT_GAMES_ENABLED ? [{ id: "slots" as const, label: "Architecture Slots", icon: Crown }] : []),
            ].map((mode) => {
              const Icon = mode.icon;
              const active = arcadeMode === mode.id;
              return (
                <button
                  key={mode.id}
                  onClick={() => {
                    triggerHaptic("light");
                    onChangeArcadeMode(mode.id);
                  }}
                  className={`min-h-[40px] px-3.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    active
                      ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-2xs"
                      : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 text-[#FF9900]" />
                  <span>{mode.label}</span>
                </button>
              );
            })}
          </div>

          {arcadeMode === "lightning-rush" && <LightningRushArena />}
          {arcadeMode === "matching" && <ScenarioMatcher />}
          {SLOT_GAMES_ENABLED && arcadeMode === "slots" && <NewAgeSlotMachine />}
        </div>
      )}

      {subTab === "interview" && (
        <TechnicalInterviewSimulator
          aiModelMode={aiModelMode}
          user={user}
          flashcards={allFlashcards}
          questions={trickQuestions}
          studyHistory={studyHistory}
          quizHistory={quizHistory}
          readinessScore={readinessScore}
          honeState={honeState}
          onSaveHoneState={onSaveHoneState}
          onLaunchProfessorDrill={onLaunchProfessorDrill}
          onNavigateToTab={onNavigateToTab}
        />
      )}
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 3. TUTOR HUB                                                               */
/* -------------------------------------------------------------------------- */

interface TutorHubWorkspaceProps {
  subTab: TutorSubTab;
  onChangeSubTab: (sub: TutorSubTab) => void;
  user: any;
  aiModelMode: "fast" | "expert";
  studyHistory: Record<string, "known" | "review" | null>;
  quizHistory: Record<string, boolean>;
  readinessReport: ExamConfidenceReport;
  professorDrillIntent: ProfessorDrillIntent | null;
  onConsumeDrillIntent: () => void;
  onOpenConfidenceHub: () => void;
  onNavigateToTab: (tab: string) => void;
  onAddStudyMinutes: (mins: number) => void;
  onOpenAudioTour: () => void;
  onOpenAudioDrawer: () => void;
}

export const TutorHubWorkspace: React.FC<TutorHubWorkspaceProps> = ({
  subTab,
  onChangeSubTab,
  user,
  aiModelMode,
  studyHistory,
  quizHistory,
  readinessReport,
  professorDrillIntent,
  onConsumeDrillIntent,
  onOpenConfidenceHub,
  onNavigateToTab,
  onAddStudyMinutes,
  onOpenAudioTour,
  onOpenAudioDrawer,
}) => {
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 p-1.5 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl shadow-2xs">
        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-1.5 min-w-0 w-full sm:w-auto">
          {[
            { id: "professor" as const, label: "Professor Cloud AI", icon: Bot },
            { id: "swarm" as const, label: "War Room", icon: Cpu },
          ].map((item) => {
            const Icon = item.icon;
            const active = subTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => {
                  triggerHaptic("light");
                  onChangeSubTab(item.id);
                }}
                className={`min-h-[44px] px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? "bg-slate-900 dark:bg-white text-white dark:text-slate-950"
                    : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${active ? "text-[#FF9900]" : "text-slate-400"}`} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => {
              triggerHaptic("light");
              onOpenAudioTour();
            }}
            className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-amber-500/12 hover:bg-amber-500/20 text-amber-700 dark:text-amber-300 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Radio className="w-3.5 h-3.5 text-[#FF9900]" />
            <span>AI Audio Tour & Podcasts</span>
          </button>

          <button
            onClick={() => {
              triggerHaptic("light");
              onOpenAudioDrawer();
            }}
            className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Headphones className="w-3.5 h-3.5" />
            <span>Audio Library</span>
          </button>
        </div>
      </div>

      {subTab === "swarm" ? (
        <Suspense fallback={<LazyFallback />}>
          <div className="space-y-4">
            <WarRoom onNavigateToTab={onNavigateToTab} />
            <AgentDesk />
            <RewardChests />
          </div>
        </Suspense>
      ) : (
        <InteractiveProfessor
          user={user}
          onAddMinutes={onAddStudyMinutes}
          aiModelMode={aiModelMode}
          quizHistory={quizHistory}
          studyHistory={studyHistory}
          readinessReport={readinessReport}
          drillIntent={professorDrillIntent}
          onConsumeDrillIntent={onConsumeDrillIntent}
          onOpenConfidenceHub={onOpenConfidenceHub}
          onNavigateToTab={onNavigateToTab}
        />
      )}
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 4. PROGRESS & STUDIO HUB                                                   */
/* -------------------------------------------------------------------------- */

interface ProgressHubWorkspaceProps {
  subTab: ProgressSubTab;
  onChangeSubTab: (sub: ProgressSubTab) => void;
  learningProfile: LearningPathProfile;
  onCompletePlacement: (updates: {
    certTrack: CertTrack;
    dailyGoalMinutes: number;
    targetExamDate: string;
    placementScore: number;
    placementAnswers: number[];
    weakestDomainId: string;
    mintedRepairCount: number;
  }) => void;
  onRecordPlacementAnswer?: (domainId: string, questionId: string, correct: boolean) => void;
  domains: DomainData[];
  flashcards: Flashcard[];
  studyHistory: Record<string, "known" | "review" | null>;
  quizHistory: Record<string, boolean>;
  dailyStudyGoal: number;
  todayStudyMinutes: number;
  totalStudyMinutes: number;
  dailyMinutesLog: Record<string, number>;
  streak: number;
  user: any;
  authLoading: boolean;
  syncing: boolean;
  redirectError?: string | null;
  redirectSuggestedAction?: string | null;
  redirectErrorGuide?: string | null;
  interviewHistory: any[];
  darkMode: boolean;
  onToggleDarkMode: () => void;
  hapticsOn: boolean;
  onToggleHaptics: () => void;
  aiModelMode: "fast" | "expert";
  onChangeAiModelMode: (mode: "fast" | "expert") => void;
  activeCertTrack: CertTrack;
  onChangeCertTrack: (track: CertTrack) => void;
  onUpdateDailyGoal: (mins: number) => void;
  onAddStudyMinutes: (mins: number) => void;
  onResetStudyMinutes: () => void;
  onNavigateToTab: (tab: string) => void;
  onSelectDomainForFlashcards: (domainId: string) => void;
  onOpenConfidenceHub: () => void;
  readinessReport: ExamConfidenceReport;
  onLaunchProfessorDrill?: (intent: Omit<ProfessorDrillIntent, "id" | "createdAt">) => void;
  onMarkCard: (cardId: string, status: "known" | "review", rating?: FsrsRating) => void;
  onImportProgress: (study: any, quiz: any) => void;
  onClearAllProgress: () => void;
  onAlgorandLogin: (walletAddress: string, displayName: string) => Promise<void>;
  onAlgorandLogout: () => Promise<void>;
  onDownloadOfflineCompanion: () => void;
  onOpenDeployGuide: () => void;
  syncState: SyncState;
}

export const ProgressHubWorkspace: React.FC<ProgressHubWorkspaceProps> = ({
  subTab,
  onChangeSubTab,
  learningProfile,
  onCompletePlacement,
  onRecordPlacementAnswer,
  domains,
  flashcards,
  studyHistory,
  quizHistory,
  dailyStudyGoal,
  todayStudyMinutes,
  totalStudyMinutes,
  dailyMinutesLog,
  streak,
  user,
  authLoading,
  syncing,
  redirectError,
  redirectSuggestedAction,
  redirectErrorGuide,
  interviewHistory,
  darkMode,
  onToggleDarkMode,
  hapticsOn,
  onToggleHaptics,
  aiModelMode,
  onChangeAiModelMode,
  activeCertTrack,
  onChangeCertTrack,
  onUpdateDailyGoal,
  onAddStudyMinutes,
  onResetStudyMinutes,
  onNavigateToTab,
  onSelectDomainForFlashcards,
  onOpenConfidenceHub,
  readinessReport,
  onLaunchProfessorDrill,
  onMarkCard,
  onImportProgress,
  onClearAllProgress,
  onAlgorandLogin,
  onAlgorandLogout,
  onDownloadOfflineCompanion,
  onOpenDeployGuide,
  syncState,
}) => {
  const [showPlacementFlow, setShowPlacementFlow] = useState(false);

  const items: Array<{ id: ProgressSubTab; label: string; icon: React.ComponentType<any> }> = [
    { id: "confidence", label: "Confidence Hub", icon: Trophy },
    { id: "readiness", label: "Readiness & Analytics", icon: TrendingUp },
    { id: "backup", label: "Cloud Sync & Backups", icon: Database },
    { id: "algorand", label: "Web3 Credentials", icon: Coins },
    { id: "preferences", label: "Goals & Studio Settings", icon: SlidersHorizontal },
  ];

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-1.5 p-1 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl overflow-x-auto shadow-2xs">
        {items.map((item) => {
          const Icon = item.icon;
          const active = subTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => {
                triggerHaptic("light");
                onChangeSubTab(item.id);
              }}
              className={`min-h-[44px] px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                active
                  ? "bg-slate-900 dark:bg-white text-white dark:text-slate-950"
                  : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              }`}
            >
              <Icon className={`w-4 h-4 shrink-0 ${active ? "text-[#FF9900]" : "text-slate-400"}`} />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {subTab === "confidence" && (
        <ExamConfidenceHub
          report={readinessReport}
          variant="embedded"
          onNavigateToTab={onNavigateToTab}
          onLaunchProfessorDrill={onLaunchProfessorDrill}
          dailyStudyGoal={dailyStudyGoal}
          onUpdateDailyGoal={onUpdateDailyGoal}
          targetExamDate={learningProfile.targetExamDate}
          loading={authLoading}
        />
      )}

      {subTab === "readiness" && (
        <DashboardView
          domains={domains}
          flashcards={flashcards}
          studyHistory={studyHistory}
          quizHistory={quizHistory}
          totalQuizCount={trickQuestions.length}
          engineReadiness={readinessReport.readinessScore}
          calibrating={!readinessReport.forecastReady}
          onNavigateToTab={onNavigateToTab}
          onSelectDomainForFlashcards={onSelectDomainForFlashcards}
          dailyStudyGoal={dailyStudyGoal}
          todayStudyMinutes={todayStudyMinutes}
          totalStudyMinutes={totalStudyMinutes}
          onUpdateDailyGoal={onUpdateDailyGoal}
          onAddStudyMinutes={onAddStudyMinutes}
          onResetStudyMinutes={onResetStudyMinutes}
          user={user}
          authLoading={authLoading}
          syncing={syncing}
          dailyMinutesLog={dailyMinutesLog}
          streak={streak}
          redirectError={redirectError}
          redirectSuggestedAction={redirectSuggestedAction}
          redirectErrorGuide={redirectErrorGuide}
          interviewHistory={interviewHistory}
          onOpenExamConfidenceModal={onOpenConfidenceHub}
          onMarkCard={onMarkCard}
        />
      )}

      {subTab === "backup" && (
        <div className="space-y-5">
          <Suspense fallback={<LazyFallback />}>
            <SystemStatus sync={syncState} />
          </Suspense>
          <StorageHub
            studyHistory={studyHistory}
            quizHistory={quizHistory}
            onImportProgress={onImportProgress}
            onClearAll={onClearAllProgress}
          />
        </div>
      )}

      {subTab === "algorand" && (
        <Suspense fallback={<LazyFallback />}>
          <AlgorandPortal
            user={user}
            onAlgorandLogin={onAlgorandLogin}
            onAlgorandLogout={onAlgorandLogout}
            currentStreak={streak}
          />
        </Suspense>
      )}

      {subTab === "preferences" && (
        <div className="space-y-5">
          {showPlacementFlow && (
            <PlacementOnboardingCard
              profile={learningProfile}
              forceOpen
              onCloseForceOpen={() => setShowPlacementFlow(false)}
              onCompletePlacement={(updates) => {
                onCompletePlacement(updates);
                setShowPlacementFlow(false);
              }}
              onRecordPlacementAnswer={onRecordPlacementAnswer}
            />
          )}

          <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-6 space-y-6 shadow-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-4">
              <div>
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                  Calibration & Studio Preferences
                </h2>
                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                  Manage your target AWS track, daily minutes, AI tutor depth, and offline companion export.
                </p>
              </div>
              <button
                onClick={() => {
                  triggerHaptic("medium");
                  setShowPlacementFlow(true);
                }}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-[#FF9900] hover:bg-amber-500 text-slate-950 text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
              >
                <Compass className="w-4 h-4" />
                <span>Re-run 60s Placement</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {/* Cert Track & Daily Goal */}
              <div className="rounded-2xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/70 dark:border-slate-800 p-5 space-y-4">
                <div className="text-sm font-bold text-slate-900 dark:text-white">
                  Exam Track & Daily Goal
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {(["CLF-C02", "SAA-C03"] as const).map((track) => (
                    <button
                      key={track}
                      onClick={() => {
                        triggerHaptic("light");
                        onChangeCertTrack(track);
                      }}
                      className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs font-bold transition-colors cursor-pointer ${
                        activeCertTrack === track
                          ? "border-[#FF9900] bg-amber-500/10 text-amber-700 dark:text-amber-300"
                          : "border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300"
                      }`}
                    >
                      {track}
                    </button>
                  ))}
                </div>

                <div className="space-y-1.5">
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    Daily Study Commitment
                  </span>
                  <div className="grid grid-cols-3 gap-2">
                    {[5, 15, 30].map((mins) => (
                      <button
                        key={mins}
                        onClick={() => {
                          triggerHaptic("light");
                          onUpdateDailyGoal(mins);
                        }}
                        className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs font-semibold tabular-nums transition-colors cursor-pointer ${
                          dailyStudyGoal === mins
                            ? "border-slate-900 dark:border-white bg-slate-900 dark:bg-white text-white dark:text-slate-950"
                            : "border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300"
                        }`}
                      >
                        {mins} min
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Appearance, Haptics & AI Tutor Depth */}
              <div className="rounded-2xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/70 dark:border-slate-800 p-5 space-y-4">
                <div className="text-sm font-bold text-slate-900 dark:text-white">
                  Device & AI Tutor Controls
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    onClick={onToggleDarkMode}
                    className="min-h-[44px] px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {darkMode ? <Sun className="w-4 h-4 text-amber-500" /> : <Moon className="w-4 h-4 text-indigo-500" />}
                    <span>{darkMode ? "Light Mode" : "Dark Mode"}</span>
                  </button>

                  <button
                    onClick={onToggleHaptics}
                    className="min-h-[44px] px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {hapticsOn ? <Volume2 className="w-4 h-4 text-emerald-500" /> : <VolumeX className="w-4 h-4 text-slate-400" />}
                    <span>{hapticsOn ? "Haptics On" : "Haptics Muted"}</span>
                  </button>
                </div>

                <div className="space-y-1.5">
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    Professor Cloud Mode
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    {[
                      { id: "fast" as const, label: "Fast Coach" },
                      { id: "expert" as const, label: "Deep Socratic" },
                    ].map((m) => (
                      <button
                        key={m.id}
                        onClick={() => {
                          triggerHaptic("light");
                          onChangeAiModelMode(m.id);
                        }}
                        className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                          aiModelMode === m.id
                            ? "border-[#FF9900] bg-amber-500/10 text-amber-700 dark:text-amber-300"
                            : "border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300"
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <PWAInstallButton variant="card" />
              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={onDownloadOfflineCompanion}
                  className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <Download className="w-4 h-4 text-[#FF9900]" />
                  <span>Export Standalone HTML</span>
                </button>
                <button
                  onClick={onOpenDeployGuide}
                  className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <Rocket className="w-4 h-4 text-cyan-500" />
                  <span>Deploy Guide</span>
                </button>
              </div>
            </div>
          </div>

          <ProCard signedIn={Boolean(user?.uid) && !user?.isAnonymous} />

          <AnalyticsToggle />

          {user?.uid && <DeleteAccountCard uid={user.uid} />}

          <LegalLinks disclaimer className="px-1" />
        </div>
      )}
    </div>
  );
};
