import React, { useState, useEffect, useRef } from "react";
import { User } from "firebase/auth";
import {
  Award,
  Flame,
  Sparkles,
  CheckCircle,
  Lock,
  Unlock,
  TrendingUp,
  Database,
  Cpu,
  Layers,
  ThumbsUp,
  FileText,
  Lightbulb,
  X,
  Zap,
  Info,
  Settings,
  Mic,
  Bot,
  ArrowRight,
} from "lucide-react";
import { Flashcard, TrickQuestion } from "../types";
import { ProfessorDrillIntent } from "../types/studyLoop";
import {
  getHonePathwayFromFirestore,
  syncHonePathwayToFirestore,
} from "../lib/firebase";
import { triggerHaptic } from "../utils/haptics";

interface HonePathwayViewProps {
  user?: User | null;
  flashcards: Flashcard[];
  questions: TrickQuestion[];
  studyHistory: { [key: string]: "known" | "review" | null };
  quizHistory: { [key: string]: boolean };
  readinessScore: number;
  onNavigateToTab: (tab: string, domainId?: string) => void;
  onSwitchToSpoken?: () => void;
  onLaunchProfessorDrill?: (intent: Omit<ProfessorDrillIntent, "id" | "createdAt">) => void;
  savedState?: any;
  onSaveState?: (state: any) => void;
}

interface MilestoneLevel {
  id: number;
  title: string;
  subtitle: string;
  domainId: string;
  requiredScore: number;
  icon: React.ReactNode;
  description: string;
  quests: {
    id: string;
    text: string;
    target: number;
    getCurrent: () => number;
    unit: string;
  }[];
}

interface RoadmapFeature {
  id: string;
  title: string;
  tag: string;
  status: "Backlog" | "Planning" | "In Development" | "Beta Live";
  statusColor: string;
  description: string;
  estimatedDelivery: string;
  complexity: "Low" | "Medium" | "High";
  techStack: string[];
  specs: string[];
  initialVotes: number;
}

export const HonePathwayView: React.FC<HonePathwayViewProps> = ({
  user,
  flashcards,
  questions,
  studyHistory,
  quizHistory,
  readinessScore,
  onNavigateToTab,
  onSwitchToSpoken,
  onLaunchProfessorDrill,
  savedState,
  onSaveState,
}) => {
  const [bypassLocks, setBypassLocks] = useState<boolean>(() => {
    if (savedState?.bypassLocks !== undefined) return Boolean(savedState.bypassLocks);
    return localStorage.getItem("hone_bypass_locks") === "true";
  });

  const [dailyGoal, setDailyGoal] = useState<number>(() => {
    if (savedState?.dailyGoal !== undefined) return Number(savedState.dailyGoal) || 5;
    return Number(localStorage.getItem("hone_daily_goal") || "5");
  });

  const [studyStreak, setStudyStreak] = useState<number>(() => {
    if (savedState?.studyStreak !== undefined) return Number(savedState.studyStreak) || 3;
    return Number(localStorage.getItem("hone_streak_days") || "3");
  });

  const [activeLevelTab, setActiveLevelTab] = useState<number>(1);
  const [selectedFeature, setSelectedFeature] = useState<RoadmapFeature | null>(null);

  const [featureVotes, setFeatureVotes] = useState<{ [key: string]: number }>(() => {
    if (savedState?.featureVotes !== undefined) return savedState.featureVotes;
    try {
      const saved = localStorage.getItem("hone_feature_votes_v1");
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });

  const [votedFeatures, setVotedFeatures] = useState<{ [key: string]: boolean }>(() => {
    if (savedState?.votedFeatures !== undefined) return savedState.votedFeatures;
    try {
      const saved = localStorage.getItem("hone_voted_features_v1");
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });

  const [streakDays, setStreakDays] = useState<{ [key: string]: boolean }>(() => {
    if (savedState?.streakDays !== undefined) return savedState.streakDays;
    try {
      const saved = localStorage.getItem("hone_streak_days_checked");
      if (saved) return JSON.parse(saved);
    } catch {}
    return { Mon: true, Tue: true, Wed: true, Thu: false, Fri: false, Sat: false, Sun: false };
  });

  const hydratedRef = useRef<boolean>(false);

  // Hydrate HONE pathway state from Firestore on sign-in
  useEffect(() => {
    if (!user?.uid) return;
    let cancelled = false;
    getHonePathwayFromFirestore(user.uid)
      .then((cloud) => {
        if (cancelled || !cloud) return;
        hydratedRef.current = true;
        if (typeof cloud.bypassLocks === "boolean") setBypassLocks(cloud.bypassLocks);
        if (typeof cloud.dailyGoal === "number") setDailyGoal(cloud.dailyGoal);
        if (typeof cloud.studyStreak === "number") setStudyStreak(cloud.studyStreak);
        if (cloud.streakDays && typeof cloud.streakDays === "object") {
          setStreakDays((prev) => ({ ...prev, ...cloud.streakDays }));
        }
        if (cloud.votedFeatures && typeof cloud.votedFeatures === "object") {
          setVotedFeatures((prev) => ({ ...prev, ...cloud.votedFeatures }));
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [user?.uid]);

  useEffect(() => {
    if (onSaveState) {
      onSaveState({ bypassLocks, dailyGoal, studyStreak, featureVotes, votedFeatures, streakDays });
    }
  }, [bypassLocks, dailyGoal, studyStreak, featureVotes, votedFeatures, streakDays, onSaveState]);

  useEffect(() => {
    try {
      localStorage.setItem("hone_bypass_locks", String(bypassLocks));
      localStorage.setItem("hone_daily_goal", String(dailyGoal));
      localStorage.setItem("hone_streak_days", String(studyStreak));
      localStorage.setItem("hone_feature_votes_v1", JSON.stringify(featureVotes));
      localStorage.setItem("hone_voted_features_v1", JSON.stringify(votedFeatures));
      localStorage.setItem("hone_streak_days_checked", JSON.stringify(streakDays));
    } catch {}

    if (user?.uid) {
      const timer = setTimeout(() => {
        syncHonePathwayToFirestore(user.uid, {
          bypassLocks,
          dailyGoal,
          studyStreak,
          streakDays,
          votedFeatures,
        }).catch(() => {});
      }, 450);
      return () => clearTimeout(timer);
    }
  }, [user?.uid, bypassLocks, dailyGoal, studyStreak, featureVotes, votedFeatures, streakDays]);

  const handleToggleStreakDay = (day: string) => {
    triggerHaptic("light");
    const updated = { ...streakDays, [day]: !streakDays[day] };
    setStreakDays(updated);
    const activeCount = Object.values(updated).filter(Boolean).length;
    setStudyStreak(activeCount);
  };

  const handleVote = (featureId: string) => {
    triggerHaptic("light");
    if (votedFeatures[featureId]) {
      setVotedFeatures((prev) => ({ ...prev, [featureId]: false }));
      setFeatureVotes((prev) => ({ ...prev, [featureId]: Math.max(0, (prev[featureId] || 0) - 1) }));
    } else {
      setVotedFeatures((prev) => ({ ...prev, [featureId]: true }));
      setFeatureVotes((prev) => ({ ...prev, [featureId]: (prev[featureId] || 0) + 1 }));
    }
  };

  const milestoneLevels: MilestoneLevel[] = [
    {
      id: 1,
      title: "Level 1: AWS Foundation & Shared Responsibility",
      subtitle: "Domain 1: Cloud Concepts",
      domainId: "cloud-concepts",
      requiredScore: 0,
      icon: <Layers className="w-5 h-5 text-sky-600 dark:text-sky-400" />,
      description:
        "Master cloud economics, elasticity, CapEx vs OpEx trade-offs, and the strict boundaries of the AWS Shared Responsibility Model.",
      quests: [
        {
          id: "q1_fc",
          text: "Master Domain 1 Flashcards",
          target: 3,
          getCurrent: () => {
            const d1Cards = flashcards.filter((fc) => fc.domainId === "cloud-concepts");
            return d1Cards.filter((fc) => studyHistory[fc.id] === "known").length;
          },
          unit: "cards",
        },
        {
          id: "q1_sim",
          text: "Solve Cloud Concepts simulator scenarios",
          target: 2,
          getCurrent: () => {
            const d1Quests = questions.filter((q) => q.domainId === "cloud-concepts");
            return d1Quests.filter((q) => quizHistory[q.id] === true).length;
          },
          unit: "questions",
        },
      ],
    },
    {
      id: 2,
      title: "Level 2: Guarding the Cloud: Security & Compliance",
      subtitle: "Domain 2: Security & IAM",
      domainId: "security-compliance",
      requiredScore: 15,
      icon: <Award className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />,
      description:
        "Master the highest-weighted CLF-C02 domain: IAM roles, least privilege, MFA enforcement, KMS encryption, Shield, and WAF.",
      quests: [
        {
          id: "q2_fc",
          text: "Master Domain 2 Flashcards",
          target: 4,
          getCurrent: () => {
            const d2Cards = flashcards.filter((fc) => fc.domainId === "security-compliance");
            return d2Cards.filter((fc) => studyHistory[fc.id] === "known").length;
          },
          unit: "cards",
        },
        {
          id: "q2_sim",
          text: "Solve Security & Compliance simulator scenarios",
          target: 3,
          getCurrent: () => {
            const d2Quests = questions.filter((q) => q.domainId === "security-compliance");
            return d2Quests.filter((q) => quizHistory[q.id] === true).length;
          },
          unit: "questions",
        },
      ],
    },
    {
      id: 3,
      title: "Level 3: Core Infrastructure, Compute & Storage",
      subtitle: "Domain 3: Technology & Services",
      domainId: "cloud-technology",
      requiredScore: 35,
      icon: <Cpu className="w-5 h-5 text-amber-600 dark:text-amber-400" />,
      description:
        "Differentiate EC2, Lambda, ECS/Fargate, VPC routing, S3 tiers, EBS vs EFS, and Aurora vs DynamoDB.",
      quests: [
        {
          id: "q3_fc",
          text: "Master Domain 3 Flashcards",
          target: 5,
          getCurrent: () => {
            const d3Cards = flashcards.filter((fc) => fc.domainId === "cloud-technology");
            return d3Cards.filter((fc) => studyHistory[fc.id] === "known").length;
          },
          unit: "cards",
        },
        {
          id: "q3_sim",
          text: "Solve Technology & Services simulator scenarios",
          target: 3,
          getCurrent: () => {
            const d3Quests = questions.filter((q) => q.domainId === "cloud-technology");
            return d3Quests.filter((q) => quizHistory[q.id] === true).length;
          },
          unit: "questions",
        },
      ],
    },
    {
      id: 4,
      title: "Level 4: Billing, Budgets & Cost Allocation",
      subtitle: "Domain 4: Billing & Pricing",
      domainId: "billing-pricing",
      requiredScore: 55,
      icon: <TrendingUp className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />,
      description:
        "Establish financial governance: distinguish AWS Budgets from Cost Explorer, master Support tiers, and leverage consolidated billing.",
      quests: [
        {
          id: "q4_fc",
          text: "Master Domain 4 Flashcards",
          target: 3,
          getCurrent: () => {
            const d4Cards = flashcards.filter((fc) => fc.domainId === "billing-pricing");
            return d4Cards.filter((fc) => studyHistory[fc.id] === "known").length;
          },
          unit: "cards",
        },
        {
          id: "q4_sim",
          text: "Solve Billing & Pricing simulator scenarios",
          target: 2,
          getCurrent: () => {
            const d4Quests = questions.filter((q) => q.domainId === "billing-pricing");
            return d4Quests.filter((q) => quizHistory[q.id] === true).length;
          },
          unit: "questions",
        },
      ],
    },
    {
      id: 5,
      title: "Level 5: Peak Performance & Exam Readiness",
      subtitle: "Comprehensive Final Assessment",
      domainId: "all",
      requiredScore: 75,
      icon: <Zap className="w-5 h-5 text-purple-600 dark:text-purple-400" />,
      description:
        "Synthesize every domain under timed exam pressure and spoken interview drills to clear the CLF-C02 pass mark confidently.",
      quests: [
        {
          id: "q5_readiness",
          text: "Reach Overall Readiness Score",
          target: 80,
          getCurrent: () => readinessScore,
          unit: "%",
        },
        {
          id: "q5_attempts",
          text: "Attempt exam simulator questions",
          target: 10,
          getCurrent: () => Object.keys(quizHistory).length,
          unit: "attempts",
        },
      ],
    },
  ];

  const roadmapFeatures: RoadmapFeature[] = [
    {
      id: "srs",
      title: "FSRS Adaptive Spaced Repetition",
      tag: "Active Recall",
      status: "Beta Live",
      statusColor: "bg-emerald-100 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800",
      description:
        "FSRS-inspired scheduling calculates dynamic stability and ease intervals per card, surfacing weak AWS terms before forgetting occurs.",
      estimatedDelivery: "Live Now",
      complexity: "Medium",
      techStack: ["TypeScript FSRS", "Firestore Sync", "Custom Card Minting"],
      initialVotes: 48,
      specs: [
        "Tracks Again / Hard / Good / Easy confidence ratings per flashcard.",
        "Syncs per-card intervals and due timestamps across devices via Firestore.",
        "Allows 1-tap minting from Distractor Vault traps and HONE interview gaps.",
      ],
    },
    {
      id: "ai-interviewer",
      title: "Spoken AI Technical Screener + Socratic Loop",
      tag: "Voice AI",
      status: "Beta Live",
      statusColor: "bg-amber-100 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800",
      description:
        "Speak answers to real AWS boardroom scenarios, receive spoken follow-up Socratic probes, and escalate missed terms straight to Professor Cloud.",
      estimatedDelivery: "Live Now",
      complexity: "High",
      techStack: ["Express AI Proxy", "AudioLessonContext", "MediaRecorder + Transcribe"],
      initialVotes: 86,
      specs: [
        "Transcribes candidate microphone recordings via /api/audio/transcribe.",
        "Streams persona-aligned follow-up probes via /api/gemini/hone-interview-turn.",
        "Audits architectural rubric scores and mints missing keywords into FSRS.",
      ],
    },
    {
      id: "sandbox-builder",
      title: "Interactive Topology Sandbox & Fault Simulator",
      tag: "Visual Lab",
      status: "Beta Live",
      statusColor: "bg-sky-100 dark:bg-sky-950/50 text-sky-800 dark:text-sky-300 border-sky-200 dark:border-sky-800",
      description:
        "Simulate AZ outages, traffic spikes, and public S3 leaks on live AWS reference topologies with toggleable guardrails and AI critique.",
      estimatedDelivery: "Live Now",
      complexity: "High",
      techStack: ["React SVG Topology", "Guardrail Engine", "Firestore Progress"],
      initialVotes: 52,
      specs: [
        "Injects live fault modes across 3-Tier VPC, Serverless API, and CloudFront OAC blueprints.",
        "Recomputes resilience score dynamically as security & availability guardrails toggle.",
        "Deep-links bidirectionally with Blueprint Lesson chapters and Professor Cloud.",
      ],
    },
    {
      id: "weakness-map",
      title: "Exam Passing Confidence Radar",
      tag: "Telemetry",
      status: "Beta Live",
      statusColor: "bg-emerald-100 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800",
      description:
        "Real-time CLF-C02 domain readiness engine mapping flashcards, simulator accuracy, and weak-spot drills into actionable study prescriptions.",
      estimatedDelivery: "Live Now",
      complexity: "Low",
      techStack: ["Domain Weights", "Audio Briefings", "AI Study Prescriptions"],
      initialVotes: 35,
      specs: [
        "Weights all 4 official AWS CLF-C02 domains dynamically.",
        "Generates hands-free weak-domain audio briefings.",
        "Deep-links straight into Professor Cloud Socratic checkpoints.",
      ],
    },
  ];

  return (
    <div className="space-y-6 pb-10">
      {/* Header Banner */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 rounded-2xl shadow-xs flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div className="space-y-1.5">
          <div className="text-[11px] font-mono font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
            HONE Active Recall Pathway · Firestore Cloud Synced
          </div>
          <h3 className="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white tracking-tight">
            Study Pathway, Quests & Blueprint Specs
          </h3>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 max-w-2xl leading-relaxed">
            Progress through unlockable certification levels via active recall quests, track weekly study blocks, and inspect technical blueprints.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {onSwitchToSpoken && (
            <button
              type="button"
              onClick={() => {
                triggerHaptic("light");
                onSwitchToSpoken();
              }}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-all"
            >
              <Mic className="w-4 h-4" />
              <span>Open Spoken AI Interviewer</span>
            </button>
          )}
          <label className="min-h-[44px] flex items-center gap-2 bg-slate-50 dark:bg-slate-950 hover:bg-slate-100 dark:hover:bg-slate-800 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer transition-all">
            <input
              type="checkbox"
              checked={bypassLocks}
              onChange={(e) => setBypassLocks(e.target.checked)}
              className="rounded text-amber-500 focus:ring-amber-500 border-slate-300 dark:border-slate-600 w-4 h-4"
            />
            <span>Bypass Level Locks</span>
          </label>
        </div>
      </div>

      {/* Grid: Study Streak Tracker & Pathway Progression */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Streaks and Daily Goals (4 cols) */}
        <div className="lg:col-span-4 space-y-6">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 rounded-2xl shadow-xs space-y-4">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-mono font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                Daily Study Pulse
              </h4>
              <Flame className="w-5 h-5 text-rose-500 fill-rose-500" />
            </div>

            <div className="flex items-baseline gap-2">
              <span className="text-4xl font-black font-mono tabular-nums text-slate-900 dark:text-white tracking-tight">
                {studyStreak}
              </span>
              <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
                Day Streak
              </span>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Log daily blocks to cement architectural retention across sessions.
            </p>

            {/* Mon-Sun Streak Grid */}
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
              <div className="flex justify-between items-center mb-2.5">
                <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                  Weekly Study Blocks
                </span>
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic("light");
                    const allChecked = { Mon: true, Tue: true, Wed: true, Thu: true, Fri: true, Sat: true, Sun: true };
                    setStreakDays(allChecked);
                    setStudyStreak(7);
                  }}
                  className="text-xs text-sky-600 dark:text-sky-400 font-bold hover:underline cursor-pointer"
                >
                  Select All
                </button>
              </div>
              <div className="grid grid-cols-7 gap-1.5">
                {Object.keys(streakDays).map((day) => {
                  const checked = streakDays[day];
                  return (
                    <button
                      key={day}
                      type="button"
                      onClick={() => handleToggleStreakDay(day)}
                      className={`min-h-[48px] py-2 rounded-xl border text-[11px] font-bold flex flex-col items-center justify-center transition-all cursor-pointer ${
                        checked
                          ? "bg-rose-500 text-white border-rose-600 shadow-xs"
                          : "bg-slate-50 dark:bg-slate-950 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700"
                      }`}
                      title={`Toggle study block for ${day}`}
                    >
                      <span>{day}</span>
                      <div className={`w-1.5 h-1.5 rounded-full mt-1 ${checked ? "bg-white" : "bg-slate-300 dark:bg-slate-700"}`} />
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Daily Goal Settings */}
            <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
              <div className="flex justify-between items-center text-xs">
                <span className="font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                  <Settings className="w-3.5 h-3.5 text-slate-400" />
                  Daily Study Goal
                </span>
                <span className="font-mono font-bold tabular-nums text-sky-700 dark:text-sky-300 bg-sky-50 dark:bg-sky-950/40 px-2 py-0.5 rounded-lg border border-sky-200 dark:border-sky-800">
                  {dailyGoal} items/day
                </span>
              </div>
              <input
                type="range"
                min="3"
                max="25"
                value={dailyGoal}
                onChange={(e) => setDailyGoal(Number(e.target.value))}
                className="w-full accent-amber-500 cursor-pointer h-2 bg-slate-100 dark:bg-slate-800 rounded-lg"
              />
              <div className="flex justify-between text-[10px] text-slate-500 dark:text-slate-400 font-mono">
                <span>3 Items</span>
                <span>25 Items</span>
              </div>
            </div>
          </div>

          {/* Recall Achievements */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 rounded-2xl shadow-xs space-y-3">
            <h4 className="text-xs font-mono font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-amber-500" />
              Recall Achievements
            </h4>

            <div className="space-y-2.5">
              {[
                { num: "01", title: "Cloud Novice", desc: "Reach 10% readiness score.", unlocked: readinessScore >= 10, tone: "emerald" },
                { num: "02", title: "Shield Bearer", desc: "Reach 40% readiness across domains.", unlocked: readinessScore >= 40, tone: "amber" },
                { num: "03", title: "Cloud Grandmaster", desc: "Achieve 80%+ exam readiness.", unlocked: readinessScore >= 80, tone: "purple" },
              ].map((badge) => (
                <div
                  key={badge.num}
                  className={`flex gap-3 items-center p-3 rounded-xl border transition-all ${
                    badge.unlocked
                      ? "bg-emerald-50/50 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-800/70"
                      : "bg-slate-50 dark:bg-slate-950/50 border-slate-200 dark:border-slate-800 opacity-65"
                  }`}
                >
                  <div
                    className={`w-8 h-8 rounded-lg flex items-center justify-center font-mono font-bold text-xs shrink-0 ${
                      badge.unlocked
                        ? "bg-emerald-600 text-white"
                        : "bg-slate-200 dark:bg-slate-800 text-slate-500 dark:text-slate-400"
                    }`}
                  >
                    {badge.num}
                  </div>
                  <div>
                    <h5 className="text-xs font-bold text-slate-900 dark:text-white">{badge.title}</h5>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">{badge.desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right Column: Progressive Study Pathway (8 cols) */}
        <div className="lg:col-span-8 space-y-6">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs overflow-hidden">
            {/* Level Select Tabs */}
            <div className="flex border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/70 overflow-x-auto">
              {milestoneLevels.map((lvl) => {
                const isUnlocked = bypassLocks || readinessScore >= lvl.requiredScore;
                const isActive = activeLevelTab === lvl.id;
                return (
                  <button
                    key={lvl.id}
                    type="button"
                    onClick={() => {
                      triggerHaptic("light");
                      setActiveLevelTab(lvl.id);
                    }}
                    className={`min-h-[48px] px-4 py-3 border-b-2 text-xs font-bold tracking-tight shrink-0 flex items-center gap-2 transition-all cursor-pointer ${
                      isActive
                        ? "border-amber-500 text-slate-900 dark:text-white bg-white dark:bg-slate-900"
                        : "border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                    }`}
                  >
                    <span>Level {lvl.id}</span>
                    {isUnlocked ? (
                      <Unlock className="w-3.5 h-3.5 text-emerald-500" />
                    ) : (
                      <Lock className="w-3.5 h-3.5 text-rose-400" />
                    )}
                  </button>
                );
              })}
            </div>

            {/* Active Level Detail Workspace */}
            {(() => {
              const selectedLvl = milestoneLevels.find((l) => l.id === activeLevelTab);
              if (!selectedLvl) return null;
              const isUnlocked = bypassLocks || readinessScore >= selectedLvl.requiredScore;

              return (
                <div className="p-5 sm:p-6 relative space-y-5">
                  {!isUnlocked && (
                    <div className="absolute inset-0 bg-slate-100/90 dark:bg-slate-950/90 backdrop-blur-xs flex flex-col items-center justify-center text-center p-6 z-10">
                      <div className="w-12 h-12 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 flex items-center justify-center rounded-xl text-rose-500 mb-3">
                        <Lock className="w-6 h-6" />
                      </div>
                      <h4 className="font-extrabold text-slate-900 dark:text-white text-sm">
                        Level {selectedLvl.id} Locked
                      </h4>
                      <p className="text-xs text-slate-600 dark:text-slate-300 max-w-sm leading-relaxed mt-1">
                        Requires an overall Readiness Score of <strong className="font-mono">{selectedLvl.requiredScore}%</strong> to unlock automatically.
                      </p>
                      <button
                        type="button"
                        onClick={() => setBypassLocks(true)}
                        className="mt-4 min-h-[44px] px-4 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold rounded-xl cursor-pointer transition-all"
                      >
                        Unlock Preview Mode
                      </button>
                    </div>
                  )}

                  <div className="flex gap-4 items-start pb-4 border-b border-slate-100 dark:border-slate-800">
                    <div className="p-3 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl shrink-0">
                      {selectedLvl.icon}
                    </div>
                    <div className="space-y-1">
                      <span className="text-[11px] font-bold text-amber-600 dark:text-amber-400 font-mono uppercase tracking-wider block">
                        {selectedLvl.subtitle}
                      </span>
                      <h4 className="font-extrabold text-slate-900 dark:text-white text-base tracking-tight">
                        {selectedLvl.title}
                      </h4>
                      <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
                        {selectedLvl.description}
                      </p>
                    </div>
                  </div>

                  {/* Quests */}
                  <div className="space-y-3">
                    <h5 className="text-[11px] font-mono font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                      Active Recall Quests · Level {selectedLvl.id}
                    </h5>

                    {selectedLvl.quests.map((quest) => {
                      const current = quest.getCurrent();
                      const target = quest.target;
                      const percent = Math.min(100, Math.round((current / target) * 100));
                      const isDone = current >= target;

                      return (
                        <div
                          key={quest.id}
                          className="p-4 bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                        >
                          <div className="space-y-1">
                            <div className="text-[11px] font-mono font-bold uppercase tracking-wider">
                              <span className={isDone ? "text-emerald-600 dark:text-emerald-400" : "text-sky-600 dark:text-sky-400"}>
                                {isDone ? "Quest Mastered" : "Active Quest"}
                              </span>
                            </div>
                            <h6 className="font-bold text-slate-900 dark:text-white text-xs sm:text-sm">
                              {quest.text}
                            </h6>
                            <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                              {current} / {target} {quest.unit}
                            </p>
                          </div>

                          <div className="flex items-center gap-3 shrink-0">
                            <div className="w-28 bg-slate-200 dark:bg-slate-800 h-2 rounded-full overflow-hidden">
                              <div
                                className={`h-full rounded-full transition-all duration-300 ${
                                  isDone ? "bg-emerald-500" : "bg-sky-500"
                                }`}
                                style={{ width: `${percent}%` }}
                              />
                            </div>
                            <span className="text-xs font-mono font-bold tabular-nums text-slate-700 dark:text-slate-200 w-10 text-right">
                              {percent}%
                            </span>
                            {isDone ? (
                              <CheckCircle className="w-5 h-5 text-emerald-500 shrink-0" />
                            ) : (
                              <div className="w-5 h-5 rounded-full border-2 border-slate-300 dark:border-slate-700 shrink-0" />
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Direct Study Action Buttons */}
                  <div className="p-4 bg-sky-50/70 dark:bg-sky-950/20 border border-sky-200 dark:border-sky-800/70 rounded-xl space-y-3">
                    <div className="flex gap-2.5 items-start">
                      <Info className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0 mt-0.5" />
                      <p className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
                        Launch targeted flashcards, exam traps, or a Socratic drill scoped directly to{" "}
                        <strong>{selectedLvl.subtitle}</strong>.
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => onNavigateToTab("flashcards", selectedLvl.domainId)}
                        className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                      >
                        <span>Practice Domain Flashcards</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onNavigateToTab("simulator")}
                        className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 text-xs font-bold cursor-pointer"
                      >
                        Run Exam Simulator
                      </button>
                      {onLaunchProfessorDrill && (
                        <button
                          type="button"
                          onClick={() =>
                            onLaunchProfessorDrill({
                              sourceTab: "hone",
                              domainId: selectedLvl.domainId === "all" ? undefined : selectedLvl.domainId,
                              topic: selectedLvl.title,
                              preferredMode: "socratic",
                              prompt: `Run a Socratic checkpoint quiz for ${selectedLvl.title} (${selectedLvl.subtitle}) and help me unlock my next mastery level.`,
                            })
                          }
                          className="min-h-[44px] px-4 py-2 rounded-xl border border-amber-300 dark:border-amber-800 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                        >
                          <Bot className="w-3.5 h-3.5 text-amber-500" />
                          <span>Drill with Professor Cloud</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })()}
          </div>
        </div>
      </div>

      {/* Feature Buildout Spec Board */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 rounded-2xl shadow-xs space-y-4">
        <div>
          <div className="text-[11px] font-mono font-bold text-sky-600 dark:text-sky-400 uppercase tracking-wider">
            Interactive Engineering Blueprints
          </div>
          <h3 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white mt-0.5 tracking-tight">
            AWS Study Companion Architecture Specs
          </h3>
          <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
            Inspect how our active recall systems, spoken AI screener, and topology simulator are engineered — and upvote upcoming enhancements.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {roadmapFeatures.map((feat) => {
            const hasVoted = votedFeatures[feat.id] || false;
            const currentVotes = feat.initialVotes + (featureVotes[feat.id] || 0);

            return (
              <div
                key={feat.id}
                className="bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 p-4 rounded-xl flex flex-col justify-between space-y-4"
              >
                <div>
                  <div className="flex justify-between items-center gap-2">
                    <span className="text-[11px] font-bold text-sky-700 dark:text-sky-400 font-mono uppercase">
                      {feat.tag}
                    </span>
                    <span className={`text-[10px] font-bold border px-2 py-0.5 rounded-md ${feat.statusColor}`}>
                      {feat.status}
                    </span>
                  </div>

                  <h4 className="font-extrabold text-slate-900 dark:text-white text-sm mt-2.5 tracking-tight">
                    {feat.title}
                  </h4>

                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-1.5 leading-relaxed line-clamp-4">
                    {feat.description}
                  </p>
                </div>

                <div className="pt-3 border-t border-slate-200/70 dark:border-slate-800 space-y-2.5">
                  <div className="flex justify-between items-center text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                    <span>Release: <strong className="text-slate-800 dark:text-slate-200">{feat.estimatedDelivery}</strong></span>
                    <span>Scope: <strong className="text-slate-800 dark:text-slate-200">{feat.complexity}</strong></span>
                  </div>

                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => handleVote(feat.id)}
                      className={`min-h-[44px] flex-1 flex items-center justify-center gap-1.5 rounded-xl border text-xs font-bold cursor-pointer transition-all ${
                        hasVoted
                          ? "bg-sky-600 text-white border-sky-600"
                          : "bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700"
                      }`}
                    >
                      <ThumbsUp className={`w-3.5 h-3.5 ${hasVoted ? "fill-white" : ""}`} />
                      <span className="font-mono tabular-nums">{currentVotes}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic("light");
                        setSelectedFeature(feat);
                      }}
                      className="min-h-[44px] min-w-[44px] px-3 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:border-amber-400 rounded-xl text-xs font-bold cursor-pointer flex items-center justify-center gap-1"
                      title="Explore Architecture Spec Blueprint"
                    >
                      <FileText className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Spec Blueprint Modal */}
      {selectedFeature && (
        <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4 z-50 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl w-full max-w-2xl max-h-[85vh] overflow-y-auto flex flex-col">
            <div className="px-6 py-4 bg-slate-900 text-white flex justify-between items-center border-b border-slate-800 shrink-0">
              <div className="flex items-center gap-2">
                <Database className="w-4 h-4 text-amber-400" />
                <span className="text-xs font-mono tracking-wider text-slate-300 uppercase font-bold">
                  SPEC BLUEPRINT · {selectedFeature.id.toUpperCase()}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setSelectedFeature(null)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center text-slate-300 hover:text-white rounded-lg cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-5 flex-1 overflow-y-auto">
              <div className="space-y-1.5">
                <span className="text-[11px] font-bold text-sky-600 dark:text-sky-400 font-mono uppercase">
                  {selectedFeature.tag} · {selectedFeature.status}
                </span>
                <h3 className="text-lg font-extrabold text-slate-900 dark:text-white tracking-tight">
                  {selectedFeature.title}
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  {selectedFeature.description}
                </p>
              </div>

              <div className="space-y-2">
                <h4 className="text-[11px] font-mono font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                  Architecture Stack
                </h4>
                <div className="flex flex-wrap gap-1.5">
                  {selectedFeature.techStack.map((tech) => (
                    <span
                      key={tech}
                      className="px-2.5 py-1 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 text-xs font-semibold rounded-lg"
                    >
                      {tech}
                    </span>
                  ))}
                </div>
              </div>

              <div className="space-y-2.5">
                <h4 className="text-[11px] font-mono font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                  <Lightbulb className="w-3.5 h-3.5 text-amber-500" />
                  HONE Engineering Blueprint
                </h4>
                <ul className="space-y-2">
                  {selectedFeature.specs.map((spec, i) => (
                    <li key={i} className="flex gap-2.5 items-start text-xs sm:text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                      <span className="w-5 h-5 rounded-md bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center font-mono font-bold text-[11px] shrink-0 text-slate-600 dark:text-slate-300 mt-0.5">
                        {i + 1}
                      </span>
                      <span>{spec}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="space-y-2">
                <h4 className="text-[11px] font-mono font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                  Reference Implementation Pattern
                </h4>
                <div className="bg-slate-950 rounded-xl p-4 text-[11px] font-mono text-emerald-400 overflow-x-auto leading-relaxed border border-slate-800">
                  {selectedFeature.id === "srs" && (
                    <pre>{`// FSRS Next Review Interval Scheduling
export function scheduleNextReview(stabilityDays: number, rating: "again" | "hard" | "good" | "easy") {
  const multiplier = rating === "again" ? 0.25 : rating === "hard" ? 1.2 : rating === "good" ? 2.1 : 3.0;
  return Math.max(1, Math.round(stabilityDays * multiplier));
}`}</pre>
                  )}
                  {selectedFeature.id === "ai-interviewer" && (
                    <pre>{`// Express Server Proxy Flow: Audio Capture -> Transcribe -> Socratic Follow-up
const transcriptRes = await fetch("/api/audio/transcribe", { method: "POST", body: JSON.stringify({ audioBase64, mimeType }) });
const { text: spokenAnswer } = await transcriptRes.json();

const probeRes = await fetch("/api/gemini/hone-interview-turn", {
  method: "POST",
  body: JSON.stringify({ scenarioTitle, scenarioQuestion, interviewerName, userResponse: spokenAnswer, requiredKeywords }),
});
const { followUpQuestion, targetedGapHint } = await probeRes.json();`}</pre>
                  )}
                  {selectedFeature.id === "sandbox-builder" && (
                    <pre>{`// Live Guardrail & Fault Resilience Evaluation
export function evaluateTopologyResilience(activeFault: FaultType, enabledGuardrails: string[]) {
  const unmitigated = scenario.nodes.filter((n) => n.vulnerableTo?.includes(activeFault) && !enabledGuardrails.includes(n.mitigatedBy));
  return Math.max(25, 100 - unmitigated.length * 25);
}`}</pre>
                  )}
                  {selectedFeature.id === "weakness-map" && (
                    <pre>{`// Weighted CLF-C02 Domain Confidence Aggregation
export function computeDomainWeighting(domainAccuracy: Record<string, number>) {
  return (domainAccuracy["cloud-concepts"] * 0.24) + (domainAccuracy["security-compliance"] * 0.30) +
         (domainAccuracy["cloud-technology"] * 0.34) + (domainAccuracy["billing-pricing"] * 0.12);
}`}</pre>
                  )}
                </div>
              </div>
            </div>

            <div className="px-6 py-4 bg-slate-50 dark:bg-slate-950/70 border-t border-slate-200 dark:border-slate-800 flex justify-end shrink-0">
              <button
                type="button"
                onClick={() => setSelectedFeature(null)}
                className="min-h-[44px] px-5 py-2 bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 font-bold text-xs rounded-xl cursor-pointer"
              >
                Close Blueprint
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
