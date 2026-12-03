import React, { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { onAuthStateChanged } from "firebase/auth";
import {
  Trophy,
  Sparkles,
  CheckCircle2,
  TrendingUp,
  Target,
  Zap,
  ArrowRight,
  Headphones,
  X,
  Layers,
  CreditCard,
  ShieldAlert,
  Vault,
  Puzzle,
  Bot,
  Gamepad2,
  Clock,
  Check,
  BarChart3,
  Globe,
  ShieldCheck,
  Radio,
  RefreshCw,
  Loader2,
  SlidersHorizontal,
  BookmarkPlus,
  Trash2,
  Copy,
  Search,
  RotateCcw,
  AlertTriangle,
  Calendar,
} from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Cell,
  ReferenceLine,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  Radar,
  AreaChart,
  Area,
} from "recharts";
import {
  ExamConfidenceReport,
  FORECAST_MIN_EVIDENCE,
  ConfidenceCheckpointItem,
  simulateWhatIfConfidence,
  loadLocalConfidenceSnapshots,
  saveLocalConfidenceSnapshots,
  loadLocalConfidenceConfig,
  saveLocalConfidenceConfig,
} from "../services/readinessService";
import { useAgentWorkforce } from "../contexts/AgentWorkforceContext";
import { useAudioLesson, AudioLessonItem } from "../contexts/AudioLessonContext";
import { base64ToBlob } from "../services/audioCacheService";
import {
  AwsPillarId,
  GlobalBenchmarkSnapshot,
  WORKFORCE_AGENTS,
  AWS_SIX_PILLARS,
} from "../types/workforce";
import {
  ConfidenceActionStep,
  ConfidencePrescription,
  ProfessorDrillIntent,
  WeakDomainBriefingData,
} from "../types/studyLoop";
import {
  auth,
  saveConfidenceSnapshotToFirestore,
  getConfidenceSnapshotsFromFirestore,
  deleteConfidenceSnapshotInFirestore,
  saveConfidenceConfigToFirestore,
  getConfidenceConfigFromFirestore,
} from "../lib/firebase";
import { triggerHaptic } from "../utils/haptics";

export interface ExamConfidenceHubProps {
  report: ExamConfidenceReport;
  variant?: "embedded" | "modal";
  onClose?: () => void;
  onNavigateToTab: (tabKey: string) => void;
  onLaunchProfessorDrill?: (intent: Omit<ProfessorDrillIntent, "id" | "createdAt">) => void;
  dailyStudyGoal?: number;
  onUpdateDailyGoal?: (mins: number) => void;
  targetExamDate?: string;
  /** True while the learner's saved progress is still loading: show placeholders, not "0 of 15". */
  loading?: boolean;
}

const TARGET_BUFFER_OPTIONS = [
  { score: 720, label: "720 · Safe Pass" },
  { score: 755, label: "755 · Recommended" },
  { score: 800, label: "800 · High Margin" },
  { score: 850, label: "850 · Distinction" },
];

const READINESS_CHECKLIST_ITEMS = [
  {
    id: "item1",
    label: "Clear all 4 weighted Exam Domains above 75% mastery",
    sub: "Balances Security (30%), Technology (34%), Concepts (24%), and Billing (12%).",
  },
  {
    id: "item2",
    label: "Master 8+ look-alike traps inside The Distractor Vault",
    sub: "Eliminates WAF vs Shield, DAX vs ElastiCache, and EBS vs EFS traps.",
  },
  {
    id: "item3",
    label: "Complete 2+ interactive Visual Architecture fault scenarios",
    sub: "Solidifies VPC Multi-AZ, Serverless SQS decoupling, and CloudFront caching.",
  },
  {
    id: "item4",
    label: "Verify calm test-day pacing with Lightning Blitz (1,200+ pts)",
    sub: "65 questions in 90 minutes requires steady 80-second scenario triage.",
  },
];

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 180) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function describeArc(cx: number, cy: number, r: number, startAngle: number, endAngle: number) {
  const start = polarToCartesian(cx, cy, r, startAngle);
  const end = polarToCartesian(cx, cy, r, endAngle);
  const largeArc = endAngle - startAngle <= 180 ? "0" : "1";
  return `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${r} ${r} 0 ${largeArc} 1 ${end.x.toFixed(2)} ${end.y.toFixed(2)}`;
}

export const ExamConfidenceHub: React.FC<ExamConfidenceHubProps> = ({
  report,
  variant = "embedded",
  onClose,
  onNavigateToTab,
  onLaunchProfessorDrill,
  dailyStudyGoal = 20,
  onUpdateDailyGoal,
  targetExamDate,
  loading = false,
}) => {
  const [activeTab, setActiveTab] = useState<"overview" | "pillars" | "matrix16" | "roadmap">(
    "overview"
  );
  const { activeCertTrack, setActiveCertTrack, triggerPillarBubble, memory } = useAgentWorkforce();
  const { playLesson, playAudioBlob, currentLesson, isPlaying } = useAudioLesson();

  const [benchmarks, setBenchmarks] = useState<GlobalBenchmarkSnapshot | null>(null);
  const [prescription, setPrescription] = useState<ConfidencePrescription | null>(null);
  const [prescriptionLoading, setPrescriptionLoading] = useState(false);
  const [prescriptionError, setPrescriptionError] = useState<string | null>(null);
  const prescriptionCacheRef = useRef<Record<string, ConfidencePrescription>>({});

  const [weakBriefingLoading, setWeakBriefingLoading] = useState(false);
  const [weakBriefingError, setWeakBriefingError] = useState<string | null>(null);
  const [activeWeakBriefingId, setActiveWeakBriefingId] = useState<string | null>(null);

  // Cloud + Local Checkpoints & Checklist Config
  const [checkpoints, setCheckpoints] = useState<ConfidenceCheckpointItem[]>(() =>
    loadLocalConfidenceSnapshots()
  );
  const [checkpointSaving, setCheckpointSaving] = useState(false);
  const [checkpointSavedNotice, setCheckpointSavedNotice] = useState(false);
  const [checkpointNote, setCheckpointNote] = useState("");

  const [checklistState, setChecklistState] = useState<Record<string, boolean>>(
    () => loadLocalConfidenceConfig(report.passingThreshold).checklistState
  );
  const [targetBufferScore, setTargetBufferScore] = useState<number>(
    () => loadLocalConfidenceConfig(report.passingThreshold).targetBufferScore
  );

  // What-If Pass Simulator State
  const [domainOverrides, setDomainOverrides] = useState<Record<string, number>>({});
  const [simDailyMinutes, setSimDailyMinutes] = useState<number>(dailyStudyGoal || 20);
  const [appliedPaceFeedback, setAppliedPaceFeedback] = useState(false);

  // 16-Area Matrix Filters
  const [matrixFilter, setMatrixFilter] = useState<
    "all" | "priority_gap" | "pillar" | "domain" | "skill"
  >("all");
  const [matrixQuery, setMatrixQuery] = useState("");
  const [matrixSortWeakest, setMatrixSortWeakest] = useState(true);

  // Copy Summary Feedback
  const [copiedSummary, setCopiedSummary] = useState(false);

  useEffect(() => {
    setSimDailyMinutes(dailyStudyGoal || 20);
  }, [dailyStudyGoal]);

  // Reset domain overrides cleanly when track changes
  useEffect(() => {
    setDomainOverrides({});
  }, [report.certTrack]);

  // Firebase restores the session asynchronously, so auth.currentUser is null on first render.
  // Track the signed-in uid reactively so cloud hydration runs as soon as auth is ready.
  const [authUid, setAuthUid] = useState<string | null>(() => auth.currentUser?.uid ?? null);
  useEffect(() => onAuthStateChanged(auth, (u) => setAuthUid(u?.uid ?? null)), []);

  // Load Firestore checkpoints & config + global cohort benchmarks
  useEffect(() => {
    let cancelled = false;

    const hydrate = async () => {
      try {
        const res = await fetch(
          `/api/projections/global-benchmarks?certTrack=${encodeURIComponent(
            report.certTrack
          )}&scaledScore=${report.scaledScore}`
        );
        if (res.ok && !cancelled) {
          const data = await res.json();
          setBenchmarks(data);
        }
      } catch {}

      const user = authUid && auth.currentUser?.uid === authUid ? auth.currentUser : null;
      if (user) {
        try {
          const [cloudSnaps, cloudCfg, token] = await Promise.all([
            getConfidenceSnapshotsFromFirestore(user.uid),
            getConfidenceConfigFromFirestore(user.uid),
            user.getIdToken().catch(() => null),
          ]);

          // Guest/offline checkpoints that never reached the cloud: push them up after sign-in.
          if (!cancelled) {
            const cloudIds = new Set(cloudSnaps.map((s) => s.id));
            loadLocalConfidenceSnapshots()
              .filter((s) => !cloudIds.has(s.id))
              .slice(-30)
              .forEach((s) => saveConfidenceSnapshotToFirestore(user.uid, s).catch(() => {}));
          }

          if (!cancelled && cloudSnaps.length > 0) {
            const localSnaps = loadLocalConfidenceSnapshots();
            const mergedMap = new Map<string, ConfidenceCheckpointItem>();
            localSnaps.forEach((s) => mergedMap.set(s.id, s));
            cloudSnaps.forEach((s) => mergedMap.set(s.id, s));
            const merged = Array.from(mergedMap.values())
              .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
              .slice(-30);
            setCheckpoints(merged);
            saveLocalConfidenceSnapshots(merged);
          }

          const localCfg = loadLocalConfidenceConfig(report.passingThreshold);
          const cloudIsNewer = !localCfg.updatedAt || String(cloudCfg?.updatedAt || "") >= localCfg.updatedAt;
          if (!cancelled && cloudCfg && cloudIsNewer) {
            setChecklistState(cloudCfg.checklistState);
            setTargetBufferScore(cloudCfg.targetBufferScore);
            saveLocalConfidenceConfig({
              checklistState: cloudCfg.checklistState,
              targetBufferScore: cloudCfg.targetBufferScore,
              updatedAt: cloudCfg.updatedAt,
            });
          }

          if (token) {
            await fetch("/api/projections/cmi16", {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${token}`,
              },
              body: JSON.stringify({
                certTrack: report.certTrack,
                overallScore: report.cmi16Score,
                scaledScore: report.scaledScore,
                passProbability: report.passProbability,
                dimensions: report.dimensions16,
              }),
            }).catch(() => {});
          }
        } catch {}
      }
    };

    hydrate();
    return () => {
      cancelled = true;
    };
  }, [authUid, report.certTrack, report.scaledScore, report.cmi16Score, report.passProbability, report.dimensions16]);

  // Fetch AI Study Prescription
  const fetchPrescription = useCallback(
    async (forceRefresh = false) => {
      const cacheKey = `${report.certTrack}_${report.cmi16Score}_${report.weakestPillar?.id || "none"}`;
      if (!forceRefresh && prescriptionCacheRef.current[cacheKey]) {
        setPrescription(prescriptionCacheRef.current[cacheKey]);
        return;
      }

      setPrescriptionLoading(true);
      setPrescriptionError(null);
      try {
        const res = await fetch("/api/gemini/confidence-prescription", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            certTrack: report.certTrack,
            scaledScore: report.scaledScore,
            passingThreshold: report.passingThreshold,
            readinessScore: report.readinessScore,
            weakestDomain: report.weakestDomain?.name || "Security & Compliance",
            weakestPillar: report.weakestPillar?.name || "Security",
            weakestSkill:
              [...report.dimensions16]
                .filter((d) => d.group === "skill")
                .sort((a, b) => a.score - b.score)[0]?.name || "Active Recall Retention",
            dueCardsCount: report.dueFlashcardsCount,
            weakConcepts: memory.weakConcepts.slice(0, 5),
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || "Failed to generate AI study prescription");
        }
        prescriptionCacheRef.current[cacheKey] = data;
        setPrescription(data);
      } catch (err: any) {
        setPrescriptionError(err.message || "Prescription temporarily unavailable");
      } finally {
        setPrescriptionLoading(false);
      }
    },
    [
      report.certTrack,
      report.cmi16Score,
      report.scaledScore,
      report.passingThreshold,
      report.readinessScore,
      report.weakestDomain,
      report.weakestPillar,
      report.dimensions16,
      report.dueFlashcardsCount,
      memory.weakConcepts,
    ]
  );

  useEffect(() => {
    fetchPrescription(false);
  }, [fetchPrescription]);

  const handleToggleChecklist = async (id: string) => {
    triggerHaptic("light");
    const next = { ...checklistState, [id]: !checklistState[id] };
    setChecklistState(next);
    const updatedAt = new Date().toISOString();
    saveLocalConfidenceConfig({
      checklistState: next,
      targetBufferScore,
      updatedAt,
    });
    const user = auth.currentUser;
    if (user) {
      saveConfidenceConfigToFirestore(user.uid, {
        checklistState: next,
        targetBufferScore,
      }).catch(() => {});
    }
  };

  const handleChangeTargetBuffer = async (newScore: number) => {
    triggerHaptic("light");
    setTargetBufferScore(newScore);
    const updatedAt = new Date().toISOString();
    saveLocalConfidenceConfig({
      checklistState,
      targetBufferScore: newScore,
      updatedAt,
    });
    const user = auth.currentUser;
    if (user) {
      saveConfidenceConfigToFirestore(user.uid, {
        checklistState,
        targetBufferScore: newScore,
      }).catch(() => {});
    }
  };

  const handleSaveCheckpoint = async () => {
    if (checkpointSaving) return;
    triggerHaptic("medium");
    setCheckpointSaving(true);
    const nowIso = new Date().toISOString();
    const id = `snap_${Date.now()}`;
    const newCheckpoint: ConfidenceCheckpointItem = {
      id,
      certTrack: report.certTrack,
      scaledScore: report.scaledScore,
      readinessScore: report.readinessScore,
      cmi16Score: report.cmi16Score,
      passProbability: report.passProbability,
      weakestDomainId: report.weakestDomain?.domainId,
      weakestPillarId: report.weakestPillar?.id,
      note:
        checkpointNote.trim().slice(0, 160) ||
        `${report.certTrack} checkpoint · ${report.weakestDomain?.name.split("(")[0].trim() || "Baseline"}`,
      createdAt: nowIso,
    };

    const nextList = [...checkpoints, newCheckpoint].slice(-30);
    setCheckpoints(nextList);
    saveLocalConfidenceSnapshots(nextList);
    setCheckpointNote("");

    const user = auth.currentUser;
    if (user) {
      await saveConfidenceSnapshotToFirestore(user.uid, newCheckpoint).catch(() => {});
    }

    setCheckpointSaving(false);
    setCheckpointSavedNotice(true);
    setTimeout(() => setCheckpointSavedNotice(false), 2400);
  };

  const handleDeleteCheckpoint = async (id: string) => {
    triggerHaptic("light");
    const nextList = checkpoints.filter((c) => c.id !== id);
    setCheckpoints(nextList);
    saveLocalConfidenceSnapshots(nextList);
    const user = auth.currentUser;
    if (user) {
      await deleteConfidenceSnapshotInFirestore(user.uid, id).catch(() => {});
    }
  };

  const handleLaunchAction = (tabKey: string) => {
    triggerHaptic("medium");
    if (variant === "modal" && onClose) {
      onClose();
    }
    onNavigateToTab(tabKey);
  };

  const handleStepAction = (step: ConfidenceActionStep) => {
    if (step.targetTab === "professor" && onLaunchProfessorDrill) {
      triggerHaptic("medium");
      if (variant === "modal" && onClose) onClose();
      onLaunchProfessorDrill({
        sourceTab: "confidence-hub",
        topic: step.drillTopic || step.title,
        prompt: step.rationale,
        preferredMode: step.recommendedMode || "socratic",
      });
      return;
    }
    handleLaunchAction(step.targetTab);
  };

  const handleFixPillarWithProfessor = (pillarId: AwsPillarId, name: string, score: number) => {
    triggerHaptic("medium");
    if (onLaunchProfessorDrill) {
      if (variant === "modal" && onClose) onClose();
      onLaunchProfessorDrill({
        sourceTab: "confidence-hub",
        topic: `${name} (${score}%)`,
        prompt: `Lift ${name} from ${score}% toward exam-ready mastery on ${report.certTrack}.`,
        pillar: pillarId,
        preferredMode: "socratic",
      });
      return;
    }
    handleLaunchAction("professor");
  };

  const handlePlayCouncilBriefing = () => {
    triggerHaptic("medium");
    const lesson: AudioLessonItem = {
      id: `cmi16-briefing-${report.certTrack}`,
      title: `CMI-16 ${report.certTrack} Council Briefing`,
      module: "Confidence Hub",
      domainId: report.weakestDomain?.domainId || "cloud-concepts",
      subtitle: `${report.certTrack} Readiness`,
      text: report.councilAudioBriefing,
    };
    playLesson(lesson);
  };

  const handlePlayWeakDomainBriefing = async (pillarId?: AwsPillarId, pillarLabel?: string) => {
    const targetPillar =
      pillarId || (report.weakestPillar?.id as AwsPillarId) || "security";
    const pillarDef = AWS_SIX_PILLARS.find((p) => p.id === targetPillar);
    const targetName =
      pillarLabel ||
      report.weakestPillar?.name ||
      pillarDef?.shortName ||
      "Security";
    const briefingKey = `${report.certTrack}-${targetPillar}`;

    setWeakBriefingLoading(true);
    setWeakBriefingError(null);
    setActiveWeakBriefingId(briefingKey);
    triggerHaptic("medium");

    try {
      const res = await fetch("/api/audio/weak-spot-briefing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          certTrack: report.certTrack,
          weakestDomain: report.weakestDomain?.name || "Security and Compliance",
          weakestPillar: targetName,
          scaledScore: report.scaledScore,
          streakDays: report.streakDays,
          weakConcepts: memory.weakConcepts.slice(0, 5),
        }),
      });
      const data: WeakDomainBriefingData & { error?: string } = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to generate weak-domain briefing");
      }

      const lesson: AudioLessonItem = {
        id: `weak-briefing-${briefingKey}`,
        title: data.title || `Targeted Coach: ${targetName}`,
        module: "Weak-Domain Coach",
        domainId: report.weakestDomain?.domainId || "security-compliance",
        subtitle: `${report.certTrack} · ${targetName}`,
        text: data.summaryScript,
        turns: data.turns,
      };

      if (data.audioBase64) {
        const blob = base64ToBlob(data.audioBase64, data.mimeType || "audio/wav");
        await playAudioBlob(lesson, blob);
      } else {
        playLesson(lesson);
      }
    } catch (err: any) {
      setWeakBriefingError(err.message || "Audio briefing failed");
      const fallbackLesson: AudioLessonItem = {
        id: `weak-briefing-fb-${briefingKey}`,
        title: `Targeted Coach: ${targetName}`,
        module: "Weak-Domain Coach",
        domainId: report.weakestDomain?.domainId || "security-compliance",
        subtitle: `${report.certTrack} · ${targetName}`,
        text: report.councilAudioBriefing,
      };
      playLesson(fallbackLesson);
    } finally {
      setWeakBriefingLoading(false);
    }
  };

  // Simulated What-If Outcome
  const simResult = useMemo(
    () =>
      simulateWhatIfConfidence(
        report,
        domainOverrides,
        simDailyMinutes,
        targetBufferScore
      ),
    [report, domainOverrides, simDailyMinutes, targetBufferScore]
  );

  const hasSimulationEdits = useMemo(
    () =>
      report.domainDetails.some(
        (d) =>
          typeof domainOverrides[d.domainId] === "number" &&
          domainOverrides[d.domainId] !== d.score
      ) || simDailyMinutes !== (dailyStudyGoal || 20),
    [report.domainDetails, domainOverrides, simDailyMinutes, dailyStudyGoal]
  );

  // Days until scheduled exam date (if configured)
  const daysToExam = useMemo(() => {
    if (!targetExamDate) return null;
    const ms = Date.parse(`${targetExamDate}T23:59:59`);
    if (Number.isNaN(ms)) return null;
    return Math.max(0, Math.ceil((ms - Date.now()) / 86_400_000));
  }, [targetExamDate]);

  // Trajectory Chart Series (Saved Checkpoints for current track + Live Now point)
  const trajectoryData = useMemo(() => {
    const trackSnaps = checkpoints.filter((c) => c.certTrack === report.certTrack);
    const points = trackSnaps.map((snap) => {
      const d = new Date(snap.createdAt);
      const label = Number.isNaN(d.getTime())
        ? "Saved"
        : d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
      return {
        label,
        scaledScore: snap.scaledScore,
        passOdds: snap.passProbability,
        cmi16: snap.cmi16Score,
        isLive: false,
      };
    });
    points.push({
      label: "Now",
      scaledScore: report.scaledScore,
      passOdds: report.passProbability,
      cmi16: report.cmi16Score,
      isLive: true,
    });
    return points;
  }, [checkpoints, report.certTrack, report.scaledScore, report.passProbability, report.cmi16Score]);

  // 16-Area Filtered & Sorted Matrix
  const filteredDimensions16 = useMemo(() => {
    const q = matrixQuery.trim().toLowerCase();
    const list = report.dimensions16.filter((dim) => {
      if (matrixFilter === "priority_gap" && dim.status !== "priority_gap") return false;
      if (
        (matrixFilter === "pillar" || matrixFilter === "domain" || matrixFilter === "skill") &&
        dim.group !== matrixFilter
      ) {
        return false;
      }
      if (!q) return true;
      return (
        dim.name.toLowerCase().includes(q) ||
        dim.shortName.toLowerCase().includes(q) ||
        dim.insight.toLowerCase().includes(q)
      );
    });
    if (!matrixSortWeakest) return list;
    return [...list].sort((a, b) => a.score - b.score);
  }, [report.dimensions16, matrixFilter, matrixQuery, matrixSortWeakest]);

  // Chart data
  const domainChartData = report.domainDetails.map((d) => ({
    name: `D${d.number}: ${d.name.split("(")[0].trim().slice(0, 16)}`,
    score: d.score,
    weight: `${Math.round(d.weight * 100)}%`,
    fullName: d.name,
  }));

  // Cohort numbers come only from real learners (the server returns ready:false below its minimum cohort).
  const cohortReady = benchmarks?.ready === true;
  const cohortNeeds = benchmarks && !benchmarks.ready ? Math.max(0, benchmarks.minCohort - benchmarks.sampleSize) : null;
  const pillarDimensions = report.dimensions16.filter((d) => d.group === "pillar");
  const radarData = pillarDimensions.map((p) => ({
    subject: p.shortName,
    candidate: p.score,
    target: p.target,
    cohort: cohortReady ? benchmarks?.pillarAverages?.[p.id as AwsPillarId] : undefined,
  }));
  const hasCohortRadar = radarData.some((d) => typeof d.cohort === "number");

  const getToolIcon = (iconName: string) => {
    switch (iconName) {
      case "CreditCard":
        return <CreditCard className="w-4 h-4 text-sky-500" />;
      case "ShieldAlert":
        return <ShieldAlert className="w-4 h-4 text-rose-500" />;
      case "Vault":
        return <Vault className="w-4 h-4 text-amber-500" />;
      case "Puzzle":
        return <Puzzle className="w-4 h-4 text-amber-500" />;
      case "Bot":
        return <Bot className="w-4 h-4 text-emerald-500" />;
      case "Gamepad2":
        return <Gamepad2 className="w-4 h-4 text-orange-500" />;
      case "Zap":
        return <Zap className="w-4 h-4 text-amber-500" />;
      default:
        return <Layers className="w-4 h-4 text-slate-400" />;
    }
  };

  // SVG Gauge Angles (0 deg = left 100 pts, 180 deg = right 1000 pts)
  const scoreToAngle = (score: number) => {
    const clamped = Math.max(100, Math.min(1000, score));
    return ((clamped - 100) / 900) * 180;
  };
  const passAngle = scoreToAngle(report.passingThreshold);
  const bufferAngle = scoreToAngle(targetBufferScore);
  const currentAngle = scoreToAngle(report.scaledScore);
  const simAngle = scoreToAngle(simResult.simulatedScaledScore);

  const gaugeCx = 130;
  const gaugeCy = 122;
  const gaugeR = 96;

  const passTickOuter = polarToCartesian(gaugeCx, gaugeCy, gaugeR + 10, passAngle);
  const passTickInner = polarToCartesian(gaugeCx, gaugeCy, gaugeR - 10, passAngle);
  const bufferTickOuter = polarToCartesian(gaugeCx, gaugeCy, gaugeR + 8, bufferAngle);
  const bufferTickInner = polarToCartesian(gaugeCx, gaugeCy, gaugeR - 8, bufferAngle);

  const marginPts = report.scaledScore - report.passingThreshold;
  const verdictStroke =
    report.scaledScore >= targetBufferScore
      ? "#059669"
      : report.scaledScore >= report.passingThreshold
        ? "#D97706"
        : "#E11D48";

  const handleCopySummary = () => {
    const summaryText = [
      `CloudMaster ${report.certTrack} Exam Readiness Brief`,
      `Projected Score: ${report.scaledScore}/1000 (Pass Bar: ${report.passingThreshold} · Buffer Goal: ${targetBufferScore})`,
      `Pass Probability: ${report.passProbability}% · CMI-16 Index: ${report.cmi16Score}%`,
      `Strongest Pillar: ${report.strongestPillar?.name || "N/A"} (${report.strongestPillar?.score || 0}%)`,
      `Top Priority Gap: ${report.weakestPillar?.name || "N/A"} (${report.weakestPillar?.score || 0}%)`,
      `Study Streak: ${report.streakDays} days · Total Study: ${report.totalStudyMinutes} min`,
    ].join("\n");
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(summaryText).catch(() => {});
    }
    triggerHaptic("success");
    setCopiedSummary(true);
    setTimeout(() => setCopiedSummary(false), 2200);
  };

  const isCouncilPlaying =
    isPlaying && currentLesson?.id === `cmi16-briefing-${report.certTrack}`;

  const containerShellClass =
    variant === "modal"
      ? "bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-3xl w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden shadow-2xl"
      : "bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl w-full flex flex-col overflow-hidden shadow-xs";

  return (
    <div className={containerShellClass}>
      {/* Top Header */}
      <header className="px-5 sm:px-7 py-5 border-b border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-950 flex flex-col lg:flex-row lg:items-center justify-between gap-4 shrink-0">
        <div className="space-y-1.5 min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900 dark:text-white">
              <Trophy className="w-4 h-4 text-[#FF9900] shrink-0" />
              <span>Exam Passing Confidence Hub</span>
            </span>
            <span>·</span>
            <span className="font-mono tabular-nums">{report.certTrack}</span>
            <span>·</span>
            <span className="font-mono tabular-nums">Pass Bar {report.passingThreshold}/1000</span>
            {daysToExam !== null && (
              <>
                <span>·</span>
                <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                  <Calendar className="w-3.5 h-3.5 text-slate-400" />
                  <span>{daysToExam}d to exam</span>
                </span>
              </>
            )}
          </div>
          {loading ? (
            <div className="space-y-3 max-w-md" aria-busy="true" aria-label="Loading your progress">
              <div className="cm-skeleton h-7 w-72 max-w-full" />
              <div className="cm-skeleton h-2 w-full" />
              <div className="cm-skeleton h-4 w-full" />
            </div>
          ) : report.forecastReady ? (
            <>
              <h2 className="text-xl sm:text-2xl font-display font-bold tracking-tight text-slate-900 dark:text-white text-balance">
                {report.confidenceLabel} —{" "}
                <span className="font-mono tabular-nums">{report.scaledScore}/1000</span> Projected
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 max-w-3xl">
                {report.confidenceDescription}
              </p>
            </>
          ) : (
            <>
              <h2 className="text-xl sm:text-2xl font-display font-bold tracking-tight text-slate-900 dark:text-white text-balance">
                {FORECAST_MIN_EVIDENCE - report.evidencePoints === 1
                  ? "One more answer unlocks your forecast"
                  : `${Math.max(0, FORECAST_MIN_EVIDENCE - report.evidencePoints)} more answers unlock your forecast`}
              </h2>
              <div className="flex items-center gap-3 max-w-md">
                <div
                  className="flex-1 h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden"
                  role="progressbar"
                  aria-valuemin={0}
                  aria-valuemax={FORECAST_MIN_EVIDENCE}
                  aria-valuenow={Math.min(FORECAST_MIN_EVIDENCE, report.evidencePoints)}
                  aria-label="Progress toward unlocking the pass forecast"
                >
                  <div
                    className="h-full rounded-full bg-[#FF9900] transition-all duration-500"
                    style={{ width: `${Math.min(100, (report.evidencePoints / FORECAST_MIN_EVIDENCE) * 100)}%` }}
                  />
                </div>
                <span className="font-mono text-xs font-semibold tabular-nums text-slate-600 dark:text-slate-300 shrink-0">
                  {Math.min(report.evidencePoints, FORECAST_MIN_EVIDENCE)} of {FORECAST_MIN_EVIDENCE}
                </span>
              </div>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 max-w-3xl">
                Flashcards, practice questions, mastered traps and passed blueprints all count. Until then a projected score would only be a guess, so your scaled score, pass odds and 16-area breakdown stay locked. Progress is saved, so this carries across sessions.
              </p>
            </>
          )}
        </div>

        {/* Controls */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {/* Cert Track Segmented Toggle */}
          <div className="inline-flex items-center rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-1">
            {(["CLF-C02", "SAA-C03"] as const).map((track) => {
              const active = activeCertTrack === track;
              return (
                <button
                  key={track}
                  onClick={() => {
                    triggerHaptic("light");
                    setActiveCertTrack(track);
                  }}
                  className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-semibold font-mono tabular-nums whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    active
                      ? "bg-slate-900 dark:bg-white text-white dark:text-slate-950"
                      : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                  }`}
                >
                  {track}
                </button>
              );
            })}
          </div>

          <button
            onClick={handleSaveCheckpoint}
            disabled={checkpointSaving}
            className="min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
          >
            {checkpointSavedNotice ? (
              <>
                <Check className="w-4 h-4 text-emerald-500" />
                <span>Checkpoint Saved</span>
              </>
            ) : (
              <>
                <BookmarkPlus className="w-4 h-4 text-[#FF9900]" />
                <span>Save Checkpoint</span>
              </>
            )}
          </button>

          <button
            onClick={() => handlePlayWeakDomainBriefing()}
            disabled={weakBriefingLoading}
            className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[#FF9900] hover:bg-amber-500 text-slate-950 text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
          >
            {weakBriefingLoading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Radio className="w-4 h-4" />
            )}
            <span>AI Gap Briefing</span>
          </button>

          <button
            onClick={handlePlayCouncilBriefing}
            className="min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Headphones className="w-4 h-4 text-indigo-500" />
            <span>{isCouncilPlaying ? "Playing Council" : "Council Audio"}</span>
          </button>

          {variant === "modal" && onClose && (
            <button
              onClick={onClose}
              aria-label="Close Confidence Hub"
              className="min-h-[44px] min-w-[44px] rounded-xl border border-slate-200 dark:border-slate-800 text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center justify-center shrink-0 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>
      </header>

      {weakBriefingError && (
        <div className="px-6 py-2 bg-amber-50 dark:bg-amber-950/30 border-b border-amber-200 dark:border-amber-900/50 text-xs text-amber-800 dark:text-amber-200 flex items-center gap-2 shrink-0">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
          <span>{weakBriefingError} — playing standard council briefing instead.</span>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="px-3 sm:px-7 py-2.5 border-b border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 grid grid-cols-2 sm:flex sm:flex-wrap sm:items-center gap-2 shrink-0">
        {(
          [
            { id: "overview", label: "Pass Gauge & What-If Simulator", icon: TrendingUp },
            { id: "pillars", label: "6 AWS Pillars", icon: ShieldCheck },
            { id: "matrix16", label: "16-Area Matrix", icon: BarChart3 },
            { id: "roadmap", label: "Test-Day Plan & Checkpoints", icon: Target },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => {
                triggerHaptic("light");
                setActiveTab(tab.id);
              }}
              className={`min-h-[44px] sm:min-h-[40px] px-2.5 sm:px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-2 text-left leading-tight sm:whitespace-nowrap transition-colors cursor-pointer ${
                active
                  ? "bg-slate-900 dark:bg-white text-white dark:text-slate-950"
                  : "text-slate-600 dark:text-slate-400 hover:bg-white dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              <Icon className={`w-4 h-4 shrink-0 ${active ? "text-[#FF9900]" : "text-slate-400"}`} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Main Content */}
      <div
        className={`p-5 sm:p-7 space-y-6 ${
          variant === "modal" ? "overflow-y-auto flex-1 touch-scroll" : ""
        }`}
      >
        {/* Locked state: the gauge, pass odds, cohort rank and what-if simulator are all derived from the
            same few answers, so none of them is shown until there is enough evidence. */}
        {activeTab === "overview" && loading && (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 p-6 sm:p-8 space-y-4" aria-busy="true" aria-label="Loading your progress">
            <div className="cm-skeleton h-6 w-64 max-w-full mx-auto" />
            <div className="cm-skeleton h-4 w-96 max-w-full mx-auto" />
            <div className="cm-skeleton h-12 w-56 mx-auto rounded-2xl" />
          </div>
        )}

        {activeTab === "overview" && !loading && !report.forecastReady && (
          <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950/60 p-6 sm:p-8 text-center space-y-4">
            <div className="mx-auto w-12 h-12 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-center">
              <Target className="w-6 h-6 text-[#FF9900]" />
            </div>
            <div className="space-y-1.5">
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">Your scaled score is on its way</h3>
              <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
                Scaled score, pass probability, cohort rank and the what-if simulator unlock together once you have {FORECAST_MIN_EVIDENCE} answers on record. You are at {Math.min(report.evidencePoints, FORECAST_MIN_EVIDENCE)}.
              </p>
            </div>
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => handleLaunchAction("flashcards")}
                className="min-h-[48px] px-5 rounded-2xl bg-[#FF9900] hover:bg-amber-500 text-slate-950 font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <CreditCard className="w-4 h-4" /> Study flashcards
              </button>
              <button
                type="button"
                onClick={() => handleLaunchAction("simulator")}
                className="min-h-[48px] px-5 rounded-2xl border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800 font-semibold text-sm inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <ShieldAlert className="w-4 h-4" /> Try practice questions
              </button>
            </div>
          </div>
        )}

        {/* TAB 1: OVERVIEW + SVG SCORE GAUGE + WHAT-IF PASS SIMULATOR + TRAJECTORY */}
        {activeTab === "overview" && !loading && report.forecastReady && (
          <div className="space-y-6">
            {/* Row 1: Calibrated SVG Pass Gauge + 4 KPI Metrics */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
              {/* SVG Gauge Panel */}
              <div className="lg:col-span-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-5 flex flex-col items-center justify-between">
                <div className="w-full flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    Scaled Score Gauge
                  </span>
                  <span className="font-mono tabular-nums">100 — 1000 Scale</span>
                </div>

                <div className="relative w-full max-w-[275px] my-1">
                  <svg viewBox="0 0 260 152" className="w-full h-auto overflow-visible">
                    {/* Track Arc */}
                    <path
                      d={describeArc(gaugeCx, gaugeCy, gaugeR, 0, 180)}
                      fill="none"
                      stroke="currentColor"
                      className="text-slate-200 dark:text-slate-800"
                      strokeWidth="16"
                      strokeLinecap="round"
                    />

                    {/* Simulated Ghost Extension (when What-If improves score) */}
                    {hasSimulationEdits && simAngle > currentAngle && (
                      <path
                        d={describeArc(gaugeCx, gaugeCy, gaugeR, currentAngle, simAngle)}
                        fill="none"
                        stroke="#FF9900"
                        strokeOpacity="0.45"
                        strokeWidth="16"
                        strokeLinecap="round"
                        strokeDasharray="4 4"
                      />
                    )}

                    {/* Current Score Arc */}
                    <path
                      d={describeArc(gaugeCx, gaugeCy, gaugeR, 0, Math.max(4, currentAngle))}
                      fill="none"
                      stroke={verdictStroke}
                      strokeWidth="16"
                      strokeLinecap="round"
                    />

                    {/* Official Pass Mark Line (700 or 720) */}
                    <line
                      x1={passTickInner.x}
                      y1={passTickInner.y}
                      x2={passTickOuter.x}
                      y2={passTickOuter.y}
                      stroke="#0f172a"
                      className="dark:stroke-white"
                      strokeWidth="2.5"
                    />
                    <text
                      x={passTickOuter.x}
                      y={passTickOuter.y - 6}
                      textAnchor="middle"
                      className="fill-slate-700 dark:fill-slate-300 text-[9px] font-mono font-bold"
                    >
                      {report.passingThreshold}
                    </text>

                    {/* Custom Target Buffer Mark */}
                    {targetBufferScore > report.passingThreshold && (
                      <>
                        <line
                          x1={bufferTickInner.x}
                          y1={bufferTickInner.y}
                          x2={bufferTickOuter.x}
                          y2={bufferTickOuter.y}
                          stroke="#059669"
                          strokeWidth="2"
                          strokeDasharray="2 2"
                        />
                        <text
                          x={bufferTickOuter.x + 8}
                          y={bufferTickOuter.y - 4}
                          textAnchor="middle"
                          className="fill-emerald-600 dark:fill-emerald-400 text-[9px] font-mono font-semibold"
                        >
                          {targetBufferScore}
                        </text>
                      </>
                    )}

                    {/* Scale endpoints */}
                    <text
                      x={gaugeCx - gaugeR}
                      y={gaugeCy + 18}
                      textAnchor="middle"
                      className="fill-slate-400 text-[10px] font-mono"
                    >
                      100
                    </text>
                    <text
                      x={gaugeCx + gaugeR}
                      y={gaugeCy + 18}
                      textAnchor="middle"
                      className="fill-slate-400 text-[10px] font-mono"
                    >
                      1000
                    </text>
                  </svg>

                  {/* Center Numeric Readout */}
                  <div className="absolute inset-x-0 bottom-4 flex flex-col items-center text-center pointer-events-none">
                    <div className="text-3xl sm:text-4xl font-display font-bold font-mono tabular-nums text-slate-900 dark:text-white leading-none">
                      {report.scaledScore}
                    </div>
                    <div className="text-[11px] font-semibold mt-1 text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                      {marginPts >= 0 ? (
                        <span className="text-emerald-600 dark:text-emerald-400">
                          +{marginPts} pts above pass line
                        </span>
                      ) : (
                        <span className="text-rose-600 dark:text-rose-400">
                          {Math.abs(marginPts)} pts to pass line
                        </span>
                      )}
                    </div>
                    {hasSimulationEdits && simResult.scaledDelta !== 0 && (
                      <div className="text-[11px] font-mono font-bold tabular-nums text-amber-600 dark:text-amber-400 mt-0.5">
                        Sim: {simResult.simulatedScaledScore} (
                        {simResult.scaledDelta > 0 ? `+${simResult.scaledDelta}` : simResult.scaledDelta})
                      </div>
                    )}
                  </div>
                </div>

                {/* Margin & Buffer Quick Strip */}
                <div className="w-full pt-3 border-t border-slate-200/80 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                  <span>
                    Buffer Goal:{" "}
                    <strong className="font-mono tabular-nums text-slate-800 dark:text-slate-200">
                      {targetBufferScore}
                    </strong>
                  </span>
                  <span className="font-mono tabular-nums">
                    {simResult.daysToTargetBuffer === 0
                      ? "Goal reached"
                      : `~${simResult.daysToTargetBuffer}d at ${simDailyMinutes}m/day`}
                  </span>
                </div>
              </div>

              {/* Right: 4-Metric Bento Grid + Verdict Summary */}
              <div className="lg:col-span-7 grid grid-cols-2 gap-3.5">
                <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-950/50 p-4 flex flex-col justify-between">
                  <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                    <span>Pass Probability</span>
                    <CheckCircle2
                      className={`w-4 h-4 ${
                        report.passProbability >= 75 ? "text-emerald-500" : "text-amber-500"
                      }`}
                    />
                  </div>
                  <div className="mt-2">
                    <div className="text-3xl font-display font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                      {report.passProbability}%
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                      {report.estimatedDaysToReady === 0
                        ? "Safe margin cleared above pass line"
                        : `~${report.estimatedDaysToReady} days to 755 buffer`}
                    </p>
                  </div>
                </div>

                <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-950/50 p-4 flex flex-col justify-between">
                  <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                    <span>CMI-16 Composite</span>
                    <Sparkles className="w-4 h-4 text-[#FF9900]" />
                  </div>
                  <div className="mt-2">
                    <div className="text-3xl font-display font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                      {report.cmi16Score}%
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                      6 Pillars · 4 Domains · 6 Skills
                    </p>
                  </div>
                </div>

                <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-950/50 p-4 flex flex-col justify-between">
                  <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                    <span>Global Cohort Rank</span>
                    <Globe className="w-4 h-4 text-indigo-500" />
                  </div>
                  <div className="mt-2">
                    <div className="text-3xl font-display font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                      {cohortReady ? `Top ${Math.max(1, 100 - (benchmarks!.userPercentile ?? 0))}%` : "—"}
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-mono tabular-nums">
                      {cohortReady
                        ? `Cohort avg ${benchmarks!.avgScaledScore} · ${benchmarks!.sampleSize} learners`
                        : cohortNeeds !== null
                        ? `Unlocks at ${benchmarks!.minCohort} learners (${benchmarks!.sampleSize} so far)`
                        : "Checking cohort data"}
                    </p>
                  </div>
                </div>

                <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-950/50 p-4 flex flex-col justify-between">
                  <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                    <span>Highest-ROI Target</span>
                    <Target className="w-4 h-4 text-rose-500" />
                  </div>
                  <div className="mt-2">
                    <div className="text-lg sm:text-xl font-display font-bold text-slate-900 dark:text-white truncate">
                      {simResult.highestLeverageDomain?.name ||
                        report.weakestPillar?.shortName ||
                        "Balanced"}
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-mono tabular-nums">
                      {simResult.highestLeverageDomain
                        ? `+10% here adds ~+${simResult.highestLeverageDomain.gainPerTenPct} pts`
                        : "All domains tracking steadily"}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Row 2: Interactive "What-If Pass Score Simulator" */}
            <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-5 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200/80 dark:border-slate-800 pb-4">
                <div>
                  <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                    <SlidersHorizontal className="w-4 h-4 text-[#FF9900]" />
                    <span>Interactive What-If Pass Score Simulator</span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Drag any domain weight or daily pace to preview how targeted drills lift your {report.certTrack} scaled score and timeline.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {hasSimulationEdits && (
                    <button
                      onClick={() => {
                        triggerHaptic("light");
                        setDomainOverrides({});
                        setSimDailyMinutes(dailyStudyGoal || 20);
                      }}
                      className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Reset</span>
                    </button>
                  )}
                  {simResult.highestLeverageDomain && (
                    <button
                      onClick={() =>
                        handleFixPillarWithProfessor(
                          (report.weakestPillar?.id as AwsPillarId) || "security",
                          simResult.highestLeverageDomain!.name,
                          simResult.highestLeverageDomain!.currentScore
                        )
                      }
                      className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-950 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                    >
                      <span>Drill Biggest Lever</span>
                      <ArrowRight className="w-3.5 h-3.5 text-[#FF9900]" />
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                {/* Domain Sliders + Daily Pace Slider */}
                <div className="lg:col-span-7 space-y-3.5">
                  {simResult.domainOutcomes.map((dom) => (
                    <div key={dom.domainId} className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs gap-2">
                        <span className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                          {dom.name}{" "}
                          <span className="text-slate-400 font-mono tabular-nums font-normal">
                            · {dom.weightPct}% weight
                          </span>
                        </span>
                        <div className="flex items-center gap-2 font-mono tabular-nums shrink-0">
                          <span className="text-slate-400">{dom.baselineScore}%</span>
                          <span className="text-slate-400">→</span>
                          <span
                            className={`font-bold ${
                              dom.simulatedScore >= 75
                                ? "text-emerald-600 dark:text-emerald-400"
                                : "text-slate-900 dark:text-white"
                            }`}
                          >
                            {dom.simulatedScore}%
                          </span>
                          {dom.deltaScore !== 0 && (
                            <span
                              className={
                                dom.deltaScore > 0
                                  ? "text-emerald-600 dark:text-emerald-400"
                                  : "text-rose-500"
                              }
                            >
                              ({dom.deltaScore > 0 ? `+${dom.deltaScore}` : dom.deltaScore}%)
                            </span>
                          )}
                        </div>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={dom.simulatedScore}
                        aria-label={`Simulate mastery for ${dom.name}`}
                        onChange={(e) => {
                          const val = Number(e.target.value);
                          setDomainOverrides((prev) => ({ ...prev, [dom.domainId]: val }));
                        }}
                        className="w-full h-2 rounded-lg appearance-none bg-slate-200 dark:bg-slate-800 accent-[#FF9900] cursor-pointer"
                      />
                    </div>
                  ))}

                  {/* Daily Study Pace Slider */}
                  <div className="pt-2 border-t border-slate-200/70 dark:border-slate-800 space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-800 dark:text-slate-200 inline-flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 text-slate-400" />
                        <span>Daily Study Commitment</span>
                      </span>
                      <span className="font-mono tabular-nums font-bold text-slate-900 dark:text-white">
                        {simDailyMinutes} min/day
                      </span>
                    </div>
                    <div className="flex items-center gap-3">
                      <input
                        type="range"
                        min={5}
                        max={60}
                        step={5}
                        value={simDailyMinutes}
                        aria-label="Simulate daily study minutes"
                        onChange={(e) => setSimDailyMinutes(Number(e.target.value))}
                        className="flex-1 h-2 rounded-lg appearance-none bg-slate-200 dark:bg-slate-800 accent-emerald-600 cursor-pointer"
                      />
                      {onUpdateDailyGoal && simDailyMinutes !== dailyStudyGoal && (
                        <button
                          onClick={() => {
                            triggerHaptic("success");
                            onUpdateDailyGoal(simDailyMinutes);
                            setAppliedPaceFeedback(true);
                            setTimeout(() => setAppliedPaceFeedback(false), 2000);
                          }}
                          className="min-h-[34px] px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          {appliedPaceFeedback ? "Goal Applied" : "Apply Goal"}
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Live Simulation Output Panel */}
                <div className="lg:col-span-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 space-y-4">
                  <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                    <span>Simulated Exam Projection</span>
                    <span className="font-mono tabular-nums">Target {targetBufferScore}</span>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        Simulated Score
                      </div>
                      <div className="text-2xl font-display font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-0.5">
                        {simResult.simulatedScaledScore}
                        {simResult.scaledDelta !== 0 && (
                          <span
                            className={`text-xs ml-1.5 ${
                              simResult.scaledDelta > 0 ? "text-emerald-600 dark:text-emerald-400" : "text-rose-500"
                            }`}
                          >
                            {simResult.scaledDelta > 0 ? `+${simResult.scaledDelta}` : simResult.scaledDelta}
                          </span>
                        )}
                      </div>
                    </div>

                    <div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        Simulated Pass Odds
                      </div>
                      <div className="text-2xl font-display font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-0.5">
                        {simResult.simulatedPassProbability}%
                        {simResult.passProbabilityDelta !== 0 && (
                          <span
                            className={`text-xs ml-1.5 ${
                              simResult.passProbabilityDelta > 0
                                ? "text-emerald-600 dark:text-emerald-400"
                                : "text-rose-500"
                            }`}
                          >
                            {simResult.passProbabilityDelta > 0
                              ? `+${simResult.passProbabilityDelta}%`
                              : `${simResult.passProbabilityDelta}%`}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-1.5 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500 dark:text-slate-400">CMI-16 Simulated</span>
                      <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                        {simResult.simulatedCmi16Score}%
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500 dark:text-slate-400">
                        Est. Days to {targetBufferScore} Buffer
                      </span>
                      <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                        {simResult.daysToTargetBuffer === 0
                          ? "Cleared"
                          : `${simResult.daysToTargetBuffer} days`}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Row 3: Confidence Score Trajectory + AI Study Prescription */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Trajectory Chart */}
              <div className="lg:col-span-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-950/50 p-5 flex flex-col justify-between space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      Confidence Score Trajectory
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Saved checkpoints toward the {report.passingThreshold} pass line
                    </p>
                  </div>
                  <button
                    onClick={handleSaveCheckpoint}
                    className="min-h-[34px] px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
                  >
                    + Log Point
                  </button>
                </div>

                <div className="h-[190px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart
                      data={trajectoryData}
                      margin={{ top: 10, right: 12, left: -18, bottom: 0 }}
                    >
                      <defs>
                        <linearGradient id="confScoreGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#FF9900" stopOpacity={0.35} />
                          <stop offset="95%" stopColor="#FF9900" stopOpacity={0.02} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} strokeOpacity={0.18} />
                      <XAxis dataKey="label" tick={{ fontSize: 10, fill: "#64748b" }} />
                      <YAxis domain={[100, 1000]} tick={{ fontSize: 10, fill: "#64748b" }} />
                      <ReferenceLine
                        y={report.passingThreshold}
                        stroke="#059669"
                        strokeDasharray="4 4"
                      />
                      <Tooltip
                        contentStyle={{
                          borderRadius: "12px",
                          fontSize: "12px",
                          backgroundColor: "#0f172a",
                          color: "#f8fafc",
                          border: "1px solid #334155",
                        }}
                      />
                      <Area
                        type="monotone"
                        dataKey="scaledScore"
                        name="Scaled Score"
                        stroke="#FF9900"
                        strokeWidth={2.5}
                        fill="url(#confScoreGrad)"
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>

                <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center justify-between pt-1">
                  <span className="font-mono tabular-nums">
                    {checkpoints.filter((c) => c.certTrack === report.certTrack).length} saved{" "}
                    {report.certTrack} snapshots
                  </span>
                  <button
                    onClick={() => setActiveTab("roadmap")}
                    className="font-semibold text-amber-600 dark:text-amber-400 hover:underline cursor-pointer"
                  >
                    Manage Ledger →
                  </button>
                </div>
              </div>

              {/* AI Study Prescription */}
              <div className="lg:col-span-7 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-950/50 p-5 space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-[#FF9900]" />
                      <span>AI Study Prescription</span>
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Highest-ROI actions calibrated to your weakest CMI-16 scores
                    </p>
                  </div>
                  <button
                    onClick={() => fetchPrescription(true)}
                    disabled={prescriptionLoading}
                    className="min-h-[34px] px-3 py-1 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${prescriptionLoading ? "animate-spin" : ""}`}
                    />
                    <span>Refresh</span>
                  </button>
                </div>

                {prescriptionLoading && !prescription ? (
                  <div className="py-10 flex items-center justify-center gap-2 text-xs text-slate-500">
                    <Loader2 className="w-4 h-4 animate-spin text-[#FF9900]" />
                    <span>Computing highest-ROI exam path...</span>
                  </div>
                ) : prescriptionError && !prescription ? (
                  <div className="text-xs text-rose-500 py-4">{prescriptionError}</div>
                ) : prescription ? (
                  <div className="space-y-3">
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      {prescription.focusSummary}
                    </p>
                    <div className="space-y-2">
                      {prescription.actionSteps.map((step, idx) => {
                        return (
                          <div
                            key={`${step.title}-${idx}`}
                            className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                          >
                            <div className="space-y-0.5 min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                                <span className="font-bold text-slate-900 dark:text-white">
                                  {step.title}
                                </span>
                                <span className="text-slate-400">·</span>
                                <span className="font-mono tabular-nums text-emerald-600 dark:text-emerald-400 font-semibold">
                                  +{step.impactPts} pts
                                </span>
                              </div>
                              <p className="text-xs text-slate-500 dark:text-slate-400">
                                {step.rationale}
                              </p>
                            </div>
                            <button
                              onClick={() => handleStepAction(step)}
                              className="min-h-[38px] px-3 py-1.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-950 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              <span>Launch</span>
                              <ArrowRight className="w-3.5 h-3.5 text-[#FF9900]" />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ) : null}
              </div>
            </div>

            {/* Row 4: 6-Pillar Radar vs Cohort + Official Domain Mastery BarChart */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-950/50 p-5">
                <div className="flex items-center justify-between mb-2">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      {hasCohortRadar ? "6-Pillar Mastery vs. Global Cohort" : "6-Pillar Mastery"}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {hasCohortRadar
                        ? "Your score compared against other learners"
                        : "Your score across the six Well-Architected pillars. Cohort comparison appears once enough learners have joined."}
                    </p>
                  </div>
                </div>
                <div className="h-[245px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <RadarChart outerRadius="70%" data={radarData}>
                      <PolarGrid strokeOpacity={0.22} />
                      <PolarAngleAxis
                        dataKey="subject"
                        tick={{ fontSize: 10, fill: "#64748b", fontWeight: 600 }}
                      />
                      <PolarRadiusAxis domain={[0, 100]} tick={false} axisLine={false} />
                      <Radar
                        name="You"
                        dataKey="candidate"
                        stroke="#FF9900"
                        fill="#FF9900"
                        fillOpacity={0.32}
                      />
                      {hasCohortRadar && (
                        <Radar
                          name="Global Avg"
                          dataKey="cohort"
                          stroke="#10b981"
                          fill="#10b981"
                          fillOpacity={0.14}
                        />
                      )}
                      <Tooltip
                        contentStyle={{
                          borderRadius: "12px",
                          fontSize: "12px",
                          backgroundColor: "#0f172a",
                          color: "#f8fafc",
                          border: "1px solid #334155",
                        }}
                      />
                    </RadarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-950/50 p-5">
                <div className="flex items-center justify-between mb-2">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      Official Weighted Exam Domains
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      75% dashed line marks reliable passing competence per domain
                    </p>
                  </div>
                </div>
                <div className="h-[245px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={domainChartData}
                      layout="vertical"
                      margin={{ top: 5, right: 20, left: 10, bottom: 5 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" horizontal={false} strokeOpacity={0.18} />
                      <XAxis type="number" domain={[0, 100]} tick={{ fontSize: 10, fill: "#64748b" }} />
                      <YAxis
                        type="category"
                        dataKey="name"
                        width={126}
                        tick={{ fontSize: 10, fill: "#64748b", fontWeight: 600 }}
                      />
                      <Tooltip
                        contentStyle={{
                          borderRadius: "12px",
                          fontSize: "12px",
                          backgroundColor: "#0f172a",
                          color: "#f8fafc",
                          border: "1px solid #334155",
                        }}
                        formatter={(value: any) => [`${value}% Mastery`, "Readiness"]}
                      />
                      <ReferenceLine x={75} stroke="#059669" strokeDasharray="4 4" />
                      <Bar dataKey="score" radius={[0, 6, 6, 0]} barSize={22}>
                        {domainChartData.map((entry, idx) => (
                          <Cell
                            key={`dom-${idx}`}
                            fill={
                              entry.score >= 75
                                ? "#059669"
                                : entry.score >= 55
                                  ? "#D97706"
                                  : "#E11D48"
                            }
                          />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: 6 AWS WELL-ARCHITECTED PILLARS */}
        {activeTab === "pillars" && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {pillarDimensions.map((dim) => {
                const pillarMeta = AWS_SIX_PILLARS.find((p) => p.id === dim.id);
                const agent = WORKFORCE_AGENTS[pillarMeta?.leadAgent || "archie"];
                const cohortAvg = cohortReady ? benchmarks?.pillarAverages?.[dim.id as AwsPillarId] : undefined;
                const isGap = dim.score < dim.target;
                const isBriefingThis =
                  activeWeakBriefingId === `${report.certTrack}-${dim.id}` && weakBriefingLoading;

                return (
                  <div
                    key={dim.id}
                    className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-950/60 p-5 flex flex-col justify-between space-y-4"
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="text-xs text-slate-500 dark:text-slate-400">
                            <span>{agent.name}</span>
                            <span> · </span>
                            <span>{agent.role}</span>
                          </div>
                          <h4 className="text-base font-bold text-slate-900 dark:text-white mt-0.5">
                            {dim.name}
                          </h4>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="text-2xl font-display font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                            {dim.score}%
                          </div>
                          <div className="text-[11px] font-mono tabular-nums text-slate-400">
                            Target {dim.target}%
                          </div>
                        </div>
                      </div>

                      <div className="h-2 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
                            isGap ? "bg-amber-500" : "bg-emerald-500"
                          }`}
                          style={{ width: `${dim.score}%` }}
                        />
                      </div>

                      {typeof cohortAvg === "number" && (
                        <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                          <span>Global avg: {cohortAvg}%</span>
                          <span>
                            {dim.score >= cohortAvg
                              ? `+${dim.score - cohortAvg}% vs cohort`
                              : `${dim.score - cohortAvg}% vs cohort`}
                          </span>
                        </div>
                      )}

                      <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                        {dim.insight}
                      </p>

                      <div className="text-xs text-slate-500 dark:text-slate-400 pt-1">
                        <span className="font-semibold text-slate-700 dark:text-slate-300">
                          Core Services:{" "}
                        </span>
                        {(pillarMeta?.keyServices || []).slice(0, 4).join(" · ")}
                      </div>
                    </div>

                    <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-2">
                      <button
                        onClick={() =>
                          handlePlayWeakDomainBriefing(dim.id as AwsPillarId, dim.name)
                        }
                        disabled={isBriefingThis}
                        className="min-h-[38px] px-3 py-1.5 rounded-xl bg-amber-500/10 hover:bg-amber-500/20 text-amber-700 dark:text-amber-300 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                      >
                        {isBriefingThis ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Headphones className="w-3.5 h-3.5" />
                        )}
                        <span>Audio Coach</span>
                      </button>

                      <button
                        onClick={() =>
                          handleFixPillarWithProfessor(
                            dim.id as AwsPillarId,
                            dim.name,
                            dim.score
                          )
                        }
                        className="min-h-[38px] px-3 py-1.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-950 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                      >
                        <span>Fix with Professor</span>
                        <ArrowRight className="w-3.5 h-3.5 text-[#FF9900]" />
                      </button>

                      <button
                        onClick={() => {
                          triggerPillarBubble(dim.id as AwsPillarId);
                          handleLaunchAction("question-bank");
                        }}
                        className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
                      >
                        Practice Bank
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 3: SEARCHABLE & FILTERABLE 16-AREA CMI DIAGNOSTIC MATRIX */}
        {activeTab === "matrix16" && (
          <div className="space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: "all", label: `All 16 (${report.dimensions16.length})` },
                    {
                      id: "priority_gap",
                      label: `Priority Gaps (${
                        report.dimensions16.filter((d) => d.status === "priority_gap").length
                      })`,
                    },
                    { id: "pillar", label: "6 Pillars" },
                    { id: "domain", label: "4 Domains" },
                    { id: "skill", label: "6 Exam Skills" },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    onClick={() => setMatrixFilter(f.id)}
                    className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                      matrixFilter === f.id
                        ? "bg-slate-900 dark:bg-white text-white dark:text-slate-950"
                        : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2">
                <div className="relative flex-1 sm:w-56">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={matrixQuery}
                    onChange={(e) => setMatrixQuery(e.target.value)}
                    placeholder="Filter 16 dimensions..."
                    className="w-full min-h-[38px] pl-8 pr-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#FF9900]"
                  />
                </div>
                <button
                  onClick={() => setMatrixSortWeakest((prev) => !prev)}
                  className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {matrixSortWeakest ? "Weakest First" : "Default Order"}
                </button>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 divide-y divide-slate-200/70 dark:divide-slate-800 overflow-hidden bg-white dark:bg-slate-950/50">
              {filteredDimensions16.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                  No dimensions match the active filter.
                </div>
              ) : (
                filteredDimensions16.map((dim) => {
                  const statusMeta =
                    dim.status === "mastered"
                      ? { label: "Mastered", color: "text-emerald-600 dark:text-emerald-400" }
                      : dim.status === "proficient"
                        ? { label: "Proficient", color: "text-emerald-600 dark:text-emerald-400" }
                        : dim.status === "developing"
                          ? { label: "Developing", color: "text-amber-600 dark:text-amber-400" }
                          : { label: "Priority Gap", color: "text-rose-600 dark:text-rose-400" };

                  return (
                    <div
                      key={dim.id}
                      className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="space-y-1.5 flex-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-bold text-slate-900 dark:text-white">
                            {dim.name}
                          </span>
                          <span className="text-slate-400">·</span>
                          <span className="text-slate-500 dark:text-slate-400 capitalize">
                            {dim.group}
                          </span>
                          <span className="text-slate-400">·</span>
                          <span className={`font-semibold ${statusMeta.color}`}>
                            {statusMeta.label}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400">{dim.insight}</p>
                        <div className="flex items-center gap-3 pt-1">
                          <div className="h-1.5 flex-1 max-w-xs bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full ${
                                dim.score >= dim.target
                                  ? "bg-emerald-500"
                                  : dim.score >= 55
                                    ? "bg-amber-500"
                                    : "bg-rose-500"
                              }`}
                              style={{ width: `${dim.score}%` }}
                            />
                          </div>
                          <span className="text-xs font-mono tabular-nums font-bold text-slate-800 dark:text-slate-200">
                            {dim.score}% / {dim.target}%
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          onClick={() =>
                            handleFixPillarWithProfessor(
                              (dim.group === "pillar"
                                ? dim.id
                                : report.weakestPillar?.id || "security") as AwsPillarId,
                              dim.name,
                              dim.score
                            )
                          }
                          className="min-h-[38px] px-3 py-1.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-950 text-xs font-semibold whitespace-nowrap cursor-pointer"
                        >
                          Drill Topic
                        </button>
                        <button
                          onClick={() => handleLaunchAction(dim.recommendedTab)}
                          className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                        >
                          <span>Open Module</span>
                          <ArrowRight className="w-3.5 h-3.5 text-[#FF9900]" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* TAB 4: TEST-DAY PLAN, CHECKLIST & FIRESTORE CHECKPOINT LEDGER */}
        {activeTab === "roadmap" && (
          <div className="space-y-6">
            {/* Test-Day Checklist + Target Buffer Calibration + Copy Brief */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-7 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-950/60 p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      Test-Day Readiness Checklist
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Synced to your cloud workspace for final exam sign-off
                    </p>
                  </div>
                  <button
                    onClick={handleCopySummary}
                    className="min-h-[36px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                  >
                    {copiedSummary ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-500" />
                        <span>Copied Brief</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5 text-[#FF9900]" />
                        <span>Copy Summary Brief</span>
                      </>
                    )}
                  </button>
                </div>

                <div className="space-y-2.5">
                  {READINESS_CHECKLIST_ITEMS.map((item) => {
                    const checked = Boolean(checklistState[item.id]);
                    return (
                      <button
                        key={item.id}
                        onClick={() => handleToggleChecklist(item.id)}
                        className={`w-full text-left p-3.5 rounded-xl border flex items-start gap-3 transition-colors cursor-pointer ${
                          checked
                            ? "border-emerald-500/40 bg-emerald-50/50 dark:bg-emerald-950/20"
                            : "border-slate-200/80 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-900"
                        }`}
                      >
                        <span
                          className={`mt-0.5 w-5 h-5 rounded-md border flex items-center justify-center shrink-0 ${
                            checked
                              ? "bg-emerald-600 border-emerald-600 text-white"
                              : "border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                          }`}
                        >
                          {checked && <Check className="w-3.5 h-3.5" />}
                        </span>
                        <span className="min-w-0">
                          <span
                            className={`block text-xs font-semibold ${
                              checked
                                ? "line-through text-slate-500 dark:text-slate-400"
                                : "text-slate-900 dark:text-white"
                            }`}
                          >
                            {item.label}
                          </span>
                          <span className="block text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                            {item.sub}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Target Buffer Selector */}
                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
                  <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                    Personal Scaled Score Buffer Goal
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {TARGET_BUFFER_OPTIONS.map((opt) => {
                      const active = targetBufferScore === opt.score;
                      return (
                        <button
                          key={opt.score}
                          onClick={() => handleChangeTargetBuffer(opt.score)}
                          className={`min-h-[38px] px-2.5 py-1.5 rounded-xl border text-xs font-mono font-semibold tabular-nums whitespace-nowrap cursor-pointer transition-colors ${
                            active
                              ? "border-[#FF9900] bg-amber-500/10 text-amber-700 dark:text-amber-300"
                              : "border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-900"
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Confidence Checkpoint Ledger */}
              <div className="lg:col-span-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-950/60 p-5 flex flex-col justify-between space-y-4">
                <div className="space-y-3">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      Confidence Checkpoint Ledger
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Record milestone scores before & after study sprints
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      maxLength={120}
                      value={checkpointNote}
                      onChange={(e) => setCheckpointNote(e.target.value)}
                      placeholder="Optional note (e.g. Post-VPC drill)"
                      className="flex-1 min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#FF9900]"
                    />
                    <button
                      onClick={handleSaveCheckpoint}
                      disabled={checkpointSaving}
                      className="min-h-[40px] px-3.5 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-950 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {checkpointSaving ? "Saving..." : "Log Now"}
                    </button>
                  </div>

                  <div className="max-h-[260px] overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                    {checkpoints.length === 0 ? (
                      <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                        No checkpoints saved yet. Log your current {report.scaledScore}/1000 baseline to track progress over time.
                      </div>
                    ) : (
                      [...checkpoints].reverse().map((cp) => (
                        <div
                          key={cp.id}
                          className="py-2.5 flex items-center justify-between gap-2 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 font-mono tabular-nums">
                              <span className="font-bold text-slate-900 dark:text-white">
                                {cp.scaledScore}/1000
                              </span>
                              <span className="text-slate-400">·</span>
                              <span className="text-emerald-600 dark:text-emerald-400">
                                {cp.passProbability}% pass
                              </span>
                              <span className="text-slate-400">·</span>
                              <span className="text-slate-500">{cp.certTrack}</span>
                            </div>
                            <div className="text-slate-500 dark:text-slate-400 truncate mt-0.5">
                              {cp.note ||
                                new Date(cp.createdAt).toLocaleDateString(undefined, {
                                  month: "short",
                                  day: "numeric",
                                  hour: "2-digit",
                                  minute: "2-digit",
                                })}
                            </div>
                          </div>
                          <button
                            onClick={() => handleDeleteCheckpoint(cp.id)}
                            aria-label="Delete checkpoint"
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 shrink-0 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Study Tool Ecosystem Progress Matrix */}
            <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-950/60 p-5 space-y-4">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Study Station Mastery Contributions
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Launch any station below to accelerate your CMI-16 composite
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {report.toolsChecklist.map((tool) => (
                  <div
                    key={tool.id}
                    className="rounded-xl border border-slate-200/80 dark:border-slate-800 p-4 flex flex-col justify-between gap-3 bg-slate-50/50 dark:bg-slate-900/50"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <div className="p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shrink-0">
                          {getToolIcon(tool.iconName)}
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                            {tool.name}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                            {tool.statusLabel}
                          </div>
                        </div>
                      </div>
                      <span className="font-mono tabular-nums text-xs font-bold text-slate-800 dark:text-slate-200 shrink-0">
                        {tool.progressPercent}%
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-3">
                      <div className="h-1.5 flex-1 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
                            tool.completed ? "bg-emerald-500" : "bg-[#FF9900]"
                          }`}
                          style={{ width: `${tool.progressPercent}%` }}
                        />
                      </div>
                      <button
                        onClick={() => handleLaunchAction(tool.tabKey)}
                        className="text-xs font-semibold text-amber-600 dark:text-amber-400 hover:underline inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <span>Open</span>
                        <ArrowRight className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
