import React, { useState, useEffect, useMemo, useRef, useCallback } from "react";
import {
  Building2,
  Globe,
  ShieldCheck,
  LifeBuoy,
  TrendingUp,
  Layers,
  CheckCircle2,
  Play,
  Pause,
  DownloadCloud,
  Headphones,
  ArrowRight,
  RotateCcw,
  Sparkles,
  Clock,
  AlertTriangle,
  Lock,
  Cpu,
  Zap,
  ChevronRight,
  Award,
  BookOpen,
  Bot,
  Radio,
  Loader2,
  AlignLeft,
  HardDrive,
  Network,
  Eye,
  Target,
  Gift,
  ListMusic,
} from "lucide-react";
import { useAudioLesson, AudioLessonItem } from "../contexts/AudioLessonContext";
import { useAgentWorkforce } from "../contexts/AgentWorkforceContext";
import { addXP, awardLootCrate } from "../services/gamificationService";
import { base64ToBlob } from "../services/audioCacheService";
import { ExamConfidenceReport } from "../services/readinessService";
import { ProfessorDrillIntent, WeakDomainBriefingData } from "../types/studyLoop";
import { triggerHaptic } from "../utils/haptics";
import {
  BLUEPRINT_CHAPTERS,
  buildAdaptiveBlueprintPlaylist,
  evaluateBlueprintQuests,
  EvaluatedBlueprintQuest,
} from "../data/blueprintChapters";
import { BlueprintDiagramStage } from "./BlueprintDiagramStage";
import {
  auth,
  getBlueprintProgressFromFirestore,
  syncBlueprintProgressToFirestore,
} from "../lib/firebase";

interface BlueprintLessonViewProps {
  user?: any;
  onAddMinutes?: (mins: number) => void;
  onNavigateToTab?: (tab: string) => void;
  readinessReport?: ExamConfidenceReport;
  onLaunchProfessorDrill?: (intent: Omit<ProfessorDrillIntent, "id" | "createdAt">) => void;
  initialChapterId?: string;
  onOpenArchitectureScenario?: (scenarioId: string) => void;
}

const STORAGE_KEY = "aws_clf_c02_blueprint_lesson_v1";

const REGION_FACTORS = [
  {
    id: "compliance",
    label: "1. Compliance & Data Residency",
    metric: "Legal Priority #1",
    cueIndex: 3,
    summary:
      "Strict national or industry regulations (GDPR, HIPAA, sovereign healthcare/finance laws) dictate which country or geographic boundary data may never leave.",
    examCue:
      "When a question says 'data must reside strictly within country X', choose Region selection for Compliance first—even over lower price.",
  },
  {
    id: "latency",
    label: "2. Latency & User Proximity",
    metric: "Speed Priority",
    cueIndex: 2,
    summary:
      "Deploy Regions physically closest to your end-user clusters to minimize round-trip network milliseconds (complemented by CloudFront edge locations for static/cached assets).",
    examCue:
      "When users in Tokyo complain of slow dynamic API responses from us-east-1, launch in ap-northeast-1.",
  },
  {
    id: "services",
    label: "3. Service & Feature Availability",
    metric: "Capability Check",
    cueIndex: 0,
    summary:
      "Not every newly released AWS service or specialized GPU/AI instance family is immediately available in all 30+ global Regions.",
    examCue:
      "Verify target Region supports required managed services (e.g., Bedrock, specialized RDS engines) before provisioning.",
  },
  {
    id: "pricing",
    label: "4. Regional Pricing Differences",
    metric: "FinOps Tie-Breaker",
    cueIndex: 3,
    summary:
      "Taxation, local real estate, and utility energy costs vary globally—for instance, us-east-1 often costs less per compute hour than sa-east-1 (São Paulo).",
    examCue:
      "If compliance, latency, and services are already satisfied, pick the lower-cost Region to optimize spend.",
  },
];

const DR_TIERS = [
  {
    id: "backup",
    name: "Backup & Restore",
    rto: "Hours",
    rpo: "Hours",
    cost: "$",
    cueIndex: 2,
    detail:
      "Cheapest option: snapshots stored in Amazon S3; infrastructure rebuilt only after a disaster.",
  },
  {
    id: "pilot",
    name: "Pilot Light",
    rto: "10s of Mins",
    rpo: "Minutes",
    cost: "$$",
    cueIndex: 1,
    detail:
      "Core database replicates live; compute stays off or minimal until failover scales it up.",
  },
  {
    id: "warm",
    name: "Warm Standby",
    rto: "Minutes",
    rpo: "Seconds–Mins",
    cost: "$$$",
    cueIndex: 1,
    detail:
      "Scaled-down copy of full production always running; scales rapidly on traffic shift.",
  },
  {
    id: "active",
    name: "Multi-Site Active-Active",
    rto: "Near Zero",
    rpo: "Near Zero",
    cost: "$$$$",
    cueIndex: 3,
    detail:
      "Full production running simultaneously in multiple Regions behind Route 53; highest cost, tightest RTO/RPO.",
  },
];

const SUPPORT_TIERS = [
  {
    tier: "Basic",
    sla: "No Technical SLA",
    scope: "Account, billing & service health checks only",
    highlight: false,
  },
  {
    tier: "Developer",
    sla: "Business Hours (< 12h / 24h)",
    scope: "Experimentation & non-production; 1 primary contact via web/email",
    highlight: false,
  },
  {
    tier: "Business",
    sla: "< 1 Hour (Production Down)",
    scope:
      "Minimum tier for production; 24/7 phone/chat/email + full Trusted Advisor checks",
    highlight: false,
  },
  {
    tier: "Enterprise",
    sla: "< 5 Minutes (Business-Critical)",
    scope:
      "Mission-critical SLA (< 5 min unified operations response) + dedicated TAM + Incident Management",
    highlight: true,
  },
];

const COMPUTE_MODELS = [
  {
    id: "ec2",
    name: "Amazon EC2",
    control: "Full OS & Kernel",
    scaling: "Auto Scaling Groups (Minutes)",
    billing: "Per Hour / Sec · Spot / Savings",
    cueIndex: 0,
    fit: "Custom OS kernels, legacy licensed apps, or jobs running longer than 15 minutes.",
  },
  {
    id: "fargate",
    name: "ECS / EKS + Fargate",
    control: "Docker Container Task",
    scaling: "Task Elastic (Seconds–Min)",
    billing: "vCPU + Memory per Second",
    cueIndex: 1,
    fit: "Microservices packaged in containers with zero EC2 worker node patching.",
  },
  {
    id: "lambda",
    name: "AWS Lambda",
    control: "Function Code Only",
    scaling: "Event-Driven (Milliseconds)",
    billing: "Requests + GB-Second (0 Idle)",
    cueIndex: 3,
    fit: "Event-triggered APIs, S3 file processors, and burst workloads under 15 minutes.",
  },
];

const GOVERNANCE_TOOLS = [
  {
    id: "cloudwatch",
    name: "Amazon CloudWatch",
    question: "Is CPU spiking or are HTTP 5xx errors rising right now?",
    cueIndex: 0,
    scope: "Real-time metrics, application logs, dashboards, and threshold alarms.",
  },
  {
    id: "cloudtrail",
    name: "AWS CloudTrail",
    question: "Who terminated that EC2 instance and from which IP address?",
    cueIndex: 1,
    scope: "Immutable API audit log covering Console, CLI, and SDK calls across AWS.",
  },
  {
    id: "config",
    name: "AWS Config",
    question: "Was this S3 bucket encrypted or public yesterday at 2 PM?",
    cueIndex: 2,
    scope: "Tracks configuration snapshots over time and flags non-compliant resource drift.",
  },
  {
    id: "advisor",
    name: "AWS Trusted Advisor",
    question: "Are there idle RDS DBs, open port 22 rules, or quota warnings?",
    cueIndex: 3,
    scope: "Real-time best-practice audits across Cost, Performance, Security, Fault Tolerance, and Limits.",
  },
];

const CHAPTER_TO_ARCH_SCENARIO: Record<string, { id: string; label: string }> = {
  "blueprint-ch-1": { id: "3-tier-vpc", label: "3-Tier High-Availability VPC" },
  "blueprint-ch-2": { id: "3-tier-vpc", label: "3-Tier High-Availability VPC" },
  "blueprint-ch-3": { id: "cloudfront-s3", label: "CloudFront Edge + Private S3 OAC" },
  "blueprint-ch-4": { id: "cloudfront-s3", label: "CloudFront Edge + Private S3 OAC" },
  "blueprint-ch-5": { id: "serverless-api", label: "Serverless Event-Driven API" },
  "blueprint-ch-6": { id: "serverless-api", label: "Serverless Event-Driven API" },
  "blueprint-ch-7": { id: "serverless-api", label: "Serverless Event-Driven API" },
  "blueprint-ch-8": { id: "cloudfront-s3", label: "CloudFront Edge + Private S3 OAC" },
  "blueprint-ch-9": { id: "3-tier-vpc", label: "3-Tier High-Availability VPC" },
  "blueprint-ch-10": { id: "cloudfront-s3", label: "CloudFront Edge + Private S3 OAC" },
};

interface StoredBlueprintState {
  completedIds: string[];
  selectedAnswers: Record<string, number>;
  exploredNodeIds: string[];
  claimedQuestIds: string[];
}

function loadLocalBlueprintState(): StoredBlueprintState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return { completedIds: [], selectedAnswers: {}, exploredNodeIds: [], claimedQuestIds: [] };
    }
    const parsed = JSON.parse(raw);
    return {
      completedIds: Array.isArray(parsed.completedIds) ? parsed.completedIds : [],
      selectedAnswers:
        parsed.selectedAnswers && typeof parsed.selectedAnswers === "object"
          ? parsed.selectedAnswers
          : {},
      exploredNodeIds: Array.isArray(parsed.exploredNodeIds) ? parsed.exploredNodeIds : [],
      claimedQuestIds: Array.isArray(parsed.claimedQuestIds) ? parsed.claimedQuestIds : [],
    };
  } catch {
    return { completedIds: [], selectedAnswers: {}, exploredNodeIds: [], claimedQuestIds: [] };
  }
}

export const BlueprintLessonView: React.FC<BlueprintLessonViewProps> = ({
  user,
  onAddMinutes,
  onNavigateToTab,
  readinessReport,
  onLaunchProfessorDrill,
  initialChapterId,
  onOpenArchitectureScenario,
}) => {
  const {
    currentLesson,
    isPlaying,
    isLoading,
    playLesson,
    playAudioBlob,
    playQueue,
    precacheLessons,
    precacheProgress,
    listenedLessonIds,
    transcriptSegments,
    activeSegmentIndex,
    seekToSegment,
    currentTime,
    duration,
  } = useAudioLesson();
  const { activeCertTrack, memory: workforceMemory, dispatchStudyEvent } = useAgentWorkforce();

  const initialState = useMemo(() => loadLocalBlueprintState(), []);
  const [activeIndex, setActiveIndex] = useState<number>(0);
  const [completedIds, setCompletedIds] = useState<string[]>(initialState.completedIds);
  const [selectedAnswers, setSelectedAnswers] = useState<Record<string, number>>(
    initialState.selectedAnswers
  );
  const [exploredNodeIds, setExploredNodeIds] = useState<string[]>(
    initialState.exploredNodeIds
  );
  const [claimedQuestIds, setClaimedQuestIds] = useState<string[]>(
    initialState.claimedQuestIds
  );

  // Chapter-specific interactive lab states (Chapters 01-10)
  const [selectedRegionFactor, setSelectedRegionFactor] = useState<string>("compliance");
  const [selectedDrTier, setSelectedDrTier] = useState<string>("pilot");
  const [incidentStep, setIncidentStep] = useState<number>(0);
  const [economicsView, setEconomicsView] = useState<"opex" | "capex">("opex");
  const [capstoneStage, setCapstoneStage] = useState<number>(0);
  const [selectedComputeId, setSelectedComputeId] = useState<string>("fargate");
  const [lifecycleDay, setLifecycleDay] = useState<number>(45);
  const [vpcPathMode, setVpcPathMode] = useState<"public" | "nat" | "endpoint">("endpoint");
  const [selectedGovToolId, setSelectedGovToolId] = useState<string>("cloudtrail");
  const [externalDiagramCueIndex, setExternalDiagramCueIndex] = useState<number | null>(null);

  const [xpToast, setXpToast] = useState<string | null>(null);
  const [showTranscript, setShowTranscript] = useState<boolean>(true);
  const [manualScrollPaused, setManualScrollPaused] = useState<boolean>(false);
  const [showQuestsDrawer, setShowQuestsDrawer] = useState<boolean>(false);
  // Phones only: the playlist and quests start folded so the chapter menu is near the top.
  const [showExtras, setShowExtras] = useState<boolean>(false);
  const transcriptContainerRef = useRef<HTMLDivElement | null>(null);
  const activeSegRef = useRef<HTMLButtonElement | null>(null);
  const programmaticScrollRef = useRef<boolean>(false);
  const pendingSeekSegmentRef = useRef<{ chapterId: string; segmentIndex: number } | null>(null);
  const hasHydratedCloudRef = useRef<boolean>(false);

  const [briefingLoading, setBriefingLoading] = useState<boolean>(false);
  const [briefingError, setBriefingError] = useState<string | null>(null);
  const [activeBriefing, setActiveBriefing] = useState<WeakDomainBriefingData | null>(null);
  const [briefingAnswerIdx, setBriefingAnswerIdx] = useState<number | null>(null);

  useEffect(() => {
    if (!initialChapterId) return;
    const idx = BLUEPRINT_CHAPTERS.findIndex((c) => c.id === initialChapterId);
    if (idx >= 0) {
      setActiveIndex(idx);
      setExternalDiagramCueIndex(null);
    }
  }, [initialChapterId]);

  const activeChapter = BLUEPRINT_CHAPTERS[activeIndex];
  const linkedArchTarget =
    CHAPTER_TO_ARCH_SCENARIO[activeChapter.id] || CHAPTER_TO_ARCH_SCENARIO["blueprint-ch-1"];

  const chapterAudioItems: AudioLessonItem[] = useMemo(
    () =>
      BLUEPRINT_CHAPTERS.map((ch) => ({
        id: ch.id,
        title: `Blueprint ${ch.number}: ${ch.shortTitle}`,
        module: "AWS CLF-C02 Blueprint",
        subtitle: ch.title,
        text: ch.audioScript,
        domainId: ch.domainId,
        pillar: ch.pillarId,
      })),
    []
  );

  // Build Adaptive Weak-Spot Playlist & evaluate Blueprint Quests dynamically
  const adaptivePlaylist = useMemo(
    () =>
      buildAdaptiveBlueprintPlaylist({
        readinessReport,
        completedIds,
        listenedLessonIds,
        weakConcepts: workforceMemory?.weakConcepts || [],
      }),
    [readinessReport, completedIds, listenedLessonIds, workforceMemory?.weakConcepts]
  );

  const playlistChapterIds = useMemo(
    () => adaptivePlaylist.chapters.map((c) => c.id),
    [adaptivePlaylist]
  );

  const blueprintQuests: EvaluatedBlueprintQuest[] = useMemo(
    () =>
      evaluateBlueprintQuests({
        playlist: adaptivePlaylist,
        completedIds,
        listenedLessonIds,
        exploredNodeIds,
        claimedQuestIds,
      }),
    [adaptivePlaylist, completedIds, listenedLessonIds, exploredNodeIds, claimedQuestIds]
  );

  const eligibleQuestsCount = blueprintQuests.filter((q) => q.isEligible).length;

  // Hydrate BlueprintProgress from Firestore once when authenticated
  const resolvedUid = user?.uid || auth.currentUser?.uid;
  useEffect(() => {
    if (!resolvedUid) return;
    let active = true;
    (async () => {
      try {
        const cloud = await getBlueprintProgressFromFirestore(resolvedUid);
        if (!active || !cloud) {
          hasHydratedCloudRef.current = true;
          return;
        }
        setCompletedIds((prev) => Array.from(new Set([...prev, ...cloud.completedIds])));
        setSelectedAnswers((prev) => ({ ...cloud.selectedAnswers, ...prev }));
        setExploredNodeIds((prev) => Array.from(new Set([...prev, ...cloud.exploredNodeIds])));
        setClaimedQuestIds((prev) => Array.from(new Set([...prev, ...cloud.claimedQuestIds])));
      } catch {
        // Silent local fallback preserved
      } finally {
        hasHydratedCloudRef.current = true;
      }
    })();
    return () => {
      active = false;
    };
  }, [resolvedUid]);

  // Persist locally & sync to Firestore on state changes
  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          completedIds,
          selectedAnswers,
          exploredNodeIds,
          claimedQuestIds,
        })
      );
    } catch {
      // Ignore storage quota issues
    }

    if (!resolvedUid || !hasHydratedCloudRef.current) return;
    const timer = window.setTimeout(() => {
      syncBlueprintProgressToFirestore(resolvedUid, {
        completedIds,
        selectedAnswers,
        exploredNodeIds,
        claimedQuestIds,
        activePlaylistIds: playlistChapterIds,
      }).catch(() => {
        // Offline / fallback resilient
      });
    }, 550);
    return () => window.clearTimeout(timer);
  }, [
    resolvedUid,
    completedIds,
    selectedAnswers,
    exploredNodeIds,
    claimedQuestIds,
    playlistChapterIds,
  ]);

  const activeAudioItem = chapterAudioItems[activeIndex];
  const isThisChapterActive = currentLesson?.id === activeAudioItem.id;
  const isThisChapterPlaying = isThisChapterActive && isPlaying;
  const isThisChapterLoading = isThisChapterActive && isLoading;

  // Execute deferred segment seek after starting chapter audio from a diagram node click
  useEffect(() => {
    const pending = pendingSeekSegmentRef.current;
    if (!pending) return;
    if (
      currentLesson?.id === pending.chapterId &&
      duration > 0 &&
      transcriptSegments.length > 0
    ) {
      pendingSeekSegmentRef.current = null;
      seekToSegment(pending.segmentIndex);
    }
  }, [currentLesson?.id, duration, transcriptSegments.length, seekToSegment]);

  // Follow audio queue automatically when playing Full Lesson or Adaptive Playlist
  useEffect(() => {
    if (!currentLesson?.id) return;
    const playingIdx = BLUEPRINT_CHAPTERS.findIndex((c) => c.id === currentLesson.id);
    if (playingIdx >= 0 && playingIdx !== activeIndex && isPlaying) {
      setActiveIndex(playingIdx);
      setExternalDiagramCueIndex(null);
    }
  }, [currentLesson?.id, isPlaying]);

  const isChapterDone = completedIds.includes(activeChapter.id);
  const selectedOpt = selectedAnswers[activeChapter.id];
  const isCorrect = selectedOpt === activeChapter.question.correctIndex;
  const completionPct = Math.round(
    (completedIds.length / BLUEPRINT_CHAPTERS.length) * 100
  );

  const showToast = useCallback((msg: string) => {
    setXpToast(msg);
    window.setTimeout(() => setXpToast(null), 3000);
  }, []);

  const handleExploreNode = useCallback((compositeNodeId: string) => {
    setExploredNodeIds((prev) =>
      prev.includes(compositeNodeId) ? prev : [...prev, compositeNodeId]
    );
  }, []);

  const handleStartChapterAudioAtSegment = useCallback(
    async (segmentIndex: number) => {
      pendingSeekSegmentRef.current = {
        chapterId: activeAudioItem.id,
        segmentIndex,
      };
      await playLesson(activeAudioItem);
    },
    [activeAudioItem, playLesson]
  );

  const handleAnswerSelect = (optIdx: number) => {
    triggerHaptic("light");
    setSelectedAnswers((prev) => ({ ...prev, [activeChapter.id]: optIdx }));
    const chapterCorrect = optIdx === activeChapter.question.correctIndex;
    dispatchStudyEvent({
      sourceTab: "blueprint-lesson",
      domainId: activeChapter.domainId,
      pillar: activeChapter.pillarId,
      topic: `Blueprint ${activeChapter.number}: ${activeChapter.shortTitle}`,
      outcome: chapterCorrect ? "correct" : "incorrect",
    });

    if (chapterCorrect && !completedIds.includes(activeChapter.id)) {
      triggerHaptic("success");
      setCompletedIds((prev) => [...prev, activeChapter.id]);
      addXP(40, `Blueprint ${activeChapter.number}: ${activeChapter.shortTitle}`);
      onAddMinutes?.(2);
      showToast(`+40 XP · Chapter ${activeChapter.number} Mastered`);
    } else if (!chapterCorrect) {
      triggerHaptic("error");
    }
  };

  const handleToggleManualComplete = () => {
    triggerHaptic("light");
    if (isChapterDone) {
      setCompletedIds((prev) => prev.filter((id) => id !== activeChapter.id));
    } else {
      setCompletedIds((prev) => [...prev, activeChapter.id]);
      addXP(20, `Completed Blueprint ${activeChapter.number}`);
      onAddMinutes?.(2);
      showToast(`+20 XP · Marked Chapter ${activeChapter.number} Complete`);
      dispatchStudyEvent({
        sourceTab: "blueprint-lesson",
        domainId: activeChapter.domainId,
        pillar: activeChapter.pillarId,
        topic: `Blueprint ${activeChapter.number}: ${activeChapter.shortTitle}`,
        outcome: "mastered",
      });
    }
  };

  const handleClaimQuest = (quest: EvaluatedBlueprintQuest) => {
    if (!quest.isEligible || quest.isClaimed) return;
    triggerHaptic("success");
    setClaimedQuestIds((prev) => [...prev, quest.id]);
    addXP(quest.xpReward, `Blueprint Quest: ${quest.title}`);
    if (quest.crateRarity) {
      awardLootCrate(
        quest.crateRarity,
        `${quest.title} Chest`,
        "Blueprint Adaptive Quests"
      );
    }
    showToast(
      `+${quest.xpReward} XP${quest.crateRarity ? ` + ${quest.crateRarity.toUpperCase()} Chest` : ""} Claimed`
    );
  };

  const handlePlayAdaptivePlaylist = () => {
    triggerHaptic("medium");
    const items = adaptivePlaylist.chapters
      .map((ch) => chapterAudioItems.find((a) => a.id === ch.id))
      .filter(Boolean) as AudioLessonItem[];
    if (items.length > 0) {
      const firstIdx = BLUEPRINT_CHAPTERS.findIndex((c) => c.id === items[0].id);
      if (firstIdx >= 0) setActiveIndex(firstIdx);
      playQueue(items, 0);
      showToast(`Playing ${adaptivePlaylist.targetTitle}`);
    }
  };

  // Auto-scroll active transcript segment when synced
  useEffect(() => {
    if (!showTranscript || manualScrollPaused) return;
    if (!activeSegRef.current || !transcriptContainerRef.current) return;
    programmaticScrollRef.current = true;
    activeSegRef.current.scrollIntoView({ behavior: "smooth", block: "nearest" });
    const timer = window.setTimeout(() => {
      programmaticScrollRef.current = false;
    }, 320);
    return () => window.clearTimeout(timer);
  }, [activeSegmentIndex, showTranscript, manualScrollPaused]);

  const handleTranscriptScroll = () => {
    if (programmaticScrollRef.current) return;
    if (isPlaying) {
      setManualScrollPaused(true);
    }
  };

  const isBriefingLessonActive = Boolean(
    activeBriefing && currentLesson?.id === activeBriefing.id
  );

  // Generate & play personalized Hands-Free AI Professor Weak-Domain Briefing
  const handlePlayWeakDomainBriefing = async () => {
    if (briefingLoading) return;
    triggerHaptic("medium");
    setBriefingLoading(true);
    setBriefingError(null);
    setBriefingAnswerIdx(null);

    try {
      const weakestDomain =
        readinessReport?.weakestDomain?.name || "Security and Compliance";
      const weakestPillar = readinessReport?.weakestPillar?.name || "Security";
      const res = await fetch("/api/audio/weak-spot-briefing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          certTrack: activeCertTrack,
          weakestDomain,
          weakestPillar,
          scaledScore: readinessReport?.scaledScore || 640,
          streakDays: readinessReport?.streakDays || 1,
          weakConcepts: workforceMemory?.weakConcepts || [],
        }),
      });
      const data = await res.json();
      if (!res.ok || data.error) {
        throw new Error(data.error || "Unable to synthesize weak-domain briefing.");
      }

      const briefing: WeakDomainBriefingData = data;
      setActiveBriefing(briefing);
      setShowTranscript(true);
      setManualScrollPaused(false);

      const lessonItem: AudioLessonItem = {
        id: briefing.id,
        title: briefing.title,
        module: `AI Professor Briefing · ${briefing.weakestPillar}`,
        subtitle: briefing.weakestDomain,
        text: briefing.summaryScript,
        turns: briefing.turns,
        pillar: weakestPillar,
      };

      if (briefing.audioBase64) {
        const blob = base64ToBlob(
          briefing.audioBase64,
          briefing.mimeType || "audio/wav"
        );
        await playAudioBlob(lessonItem, blob, "gemini-neural");
      } else {
        await playLesson(lessonItem);
      }

      dispatchStudyEvent({
        sourceTab: "blueprint-lesson",
        pillar: (readinessReport?.weakestPillar?.id as any) || "security",
        topic: briefing.title,
        outcome: "audio",
      });
      onAddMinutes?.(2);
    } catch (err: any) {
      setBriefingError(
        err?.message || "Could not launch weak-domain audio briefing."
      );
    } finally {
      setBriefingLoading(false);
    }
  };

  const handleSelectBriefingCheckpoint = (idx: number) => {
    if (!activeBriefing || briefingAnswerIdx !== null) return;
    setBriefingAnswerIdx(idx);
    const correct = idx === activeBriefing.checkpointQuestion.correctIndex;
    triggerHaptic(correct ? "success" : "error");
    if (correct) {
      addXP(50, `Briefing Checkpoint: ${activeBriefing.weakestPillar}`);
      showToast("+50 XP · Weak-Domain Briefing Verified");
    }
    dispatchStudyEvent({
      sourceTab: "blueprint-lesson",
      pillar: (readinessReport?.weakestPillar?.id as any) || "security",
      topic: activeBriefing.checkpointQuestion.prompt.slice(0, 72),
      outcome: correct ? "correct" : "incorrect",
    });
  };

  const getChapterIcon = (idx: number) => {
    switch (idx) {
      case 0:
        return Globe;
      case 1:
        return Building2;
      case 2:
        return ShieldCheck;
      case 3:
        return LifeBuoy;
      case 4:
        return TrendingUp;
      case 5:
        return Layers;
      case 6:
        return Cpu;
      case 7:
        return HardDrive;
      case 8:
        return Network;
      default:
        return Eye;
    }
  };

  const activeFactorObj =
    REGION_FACTORS.find((f) => f.id === selectedRegionFactor) || REGION_FACTORS[0];
  const activeDrObj =
    DR_TIERS.find((t) => t.id === selectedDrTier) || DR_TIERS[1];
  const activeComputeObj =
    COMPUTE_MODELS.find((c) => c.id === selectedComputeId) || COMPUTE_MODELS[1];
  const activeGovObj =
    GOVERNANCE_TOOLS.find((g) => g.id === selectedGovToolId) || GOVERNANCE_TOOLS[1];

  const lifecycleTierInfo = useMemo(() => {
    if (lifecycleDay < 30) {
      return {
        tier: "S3 Standard",
        costIndex: "$0.023 / GB",
        retrieval: "Millisecond Instant Access",
        cueIndex: 2,
      };
    }
    if (lifecycleDay < 90) {
      return {
        tier: "S3 Standard-IA",
        costIndex: "$0.0125 / GB",
        retrieval: "Millisecond + Small Retrieval Fee",
        cueIndex: 2,
      };
    }
    if (lifecycleDay < 180) {
      return {
        tier: "S3 Glacier Flexible",
        costIndex: "$0.0036 / GB",
        retrieval: "Minutes to Hours Retrieval",
        cueIndex: 3,
      };
    }
    return {
      tier: "S3 Glacier Deep Archive",
      costIndex: "$0.00099 / GB",
      retrieval: "12 to 48 Hours Compliance Archive",
      cueIndex: 3,
    };
  }, [lifecycleDay]);

  return (
    <div className="space-y-6 pb-8 animate-fade-in">
      {/* Floating XP confirmation toast */}
      {xpToast && (
        <div className="fixed bottom-24 right-5 z-40 px-4 py-2.5 rounded-xl bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 text-xs font-bold shadow-xl flex items-center gap-2 border border-amber-500/40 animate-fade-in">
          <Sparkles className="w-4 h-4 text-amber-400 dark:text-slate-950 shrink-0" />
          <span>{xpToast}</span>
        </div>
      )}

      {/* Top Studio Header Card */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-6 shadow-xs space-y-4 sm:space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-amber-600 dark:text-amber-400">
              <Building2 className="w-3.5 h-3.5" />
              <span>Featured Audio + Visual Lesson</span>
              <span aria-hidden="true" className="hidden sm:inline">·</span>
              <span className="text-slate-500 dark:text-slate-400 tabular-nums">
                12m 45s Curriculum · 10 Synced Chapters
              </span>
            </div>
            <h2 className="text-lg sm:text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight">
              AWS CLF-C02 Blueprint: The Digital Skyscraper
            </h2>
            <p className="hidden sm:block text-sm text-slate-600 dark:text-slate-300 max-w-2xl leading-relaxed">
              Master Cloud Foundations, Serverless Compute, S3 Lifecycle, VPC Private Endpoints, and Governance through interactive SVG blueprints synced in real time with studio audio narration.
            </p>
          </div>

          {/* Primary Audio Actions */}
          <div className="grid grid-cols-2 sm:flex sm:flex-wrap sm:items-center gap-2 sm:gap-2.5 shrink-0">
            <button
              onClick={() => {
                triggerHaptic("medium");
                playQueue(chapterAudioItems, 0);
              }}
              className="col-span-2 justify-center min-h-[44px] px-4 py-2.5 rounded-xl bg-[#FF9900] hover:bg-amber-600 text-slate-950 text-xs font-extrabold flex items-center gap-2 transition-all shadow-sm cursor-pointer whitespace-nowrap"
            >
              <Headphones className="w-4 h-4" />
              <span>Play All 10 Chapters</span>
            </button>

            <button
              onClick={handlePlayWeakDomainBriefing}
              disabled={briefingLoading}
              className="justify-center min-h-[44px] px-3 sm:px-3.5 py-2 sm:py-2.5 rounded-xl bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 dark:hover:bg-slate-700 disabled:opacity-60 text-white text-xs font-extrabold flex items-center gap-2 border border-slate-700 transition-colors cursor-pointer leading-tight sm:whitespace-nowrap"
            >
              {briefingLoading ? (
                <Loader2 className="w-4 h-4 animate-spin text-[#FF9900]" />
              ) : (
                <Radio className="w-4 h-4 text-[#FF9900]" />
              )}
              <span>
                {briefingLoading
                  ? "Synthesizing Briefing..."
                  : `AI Briefing${readinessReport?.weakestPillar ? ` (${readinessReport.weakestPillar.shortName})` : ""}`}
              </span>
            </button>

            <button
              onClick={() => {
                triggerHaptic("light");
                precacheLessons(chapterAudioItems, "AWS CLF-C02 Blueprint (10 Ch)");
              }}
              disabled={precacheProgress?.active}
              className="justify-center min-h-[44px] px-3 sm:px-3.5 py-2 sm:py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-60 text-slate-800 dark:text-slate-100 text-xs font-bold flex items-center gap-2 border border-slate-200 dark:border-slate-700 transition-colors cursor-pointer leading-tight sm:whitespace-nowrap"
            >
              <DownloadCloud className="w-4 h-4 text-sky-500" />
              <span>
                {precacheProgress?.active
                  ? `Caching ${precacheProgress.done}/${precacheProgress.total}...`
                  : "Cache All Offline"}
              </span>
            </button>
          </div>
        </div>

        {/* Adaptive Weak-Spot Playlist & Daily Blueprint Quests Strip */}
        <button
          type="button"
          onClick={() => {
            triggerHaptic("light");
            setShowExtras((v) => !v);
          }}
          aria-expanded={showExtras}
          aria-controls="blueprint-extras"
          className="sm:hidden w-full min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center justify-between gap-2 cursor-pointer"
        >
          <span className="flex items-center gap-2">
            <Target className="w-4 h-4 text-[#FF9900] shrink-0" /> Playlist and quests
          </span>
          <span className="text-amber-600 dark:text-amber-400">
            {showExtras ? "Hide" : eligibleQuestsCount > 0 ? `${eligibleQuestsCount} ready to claim` : "Show"}
          </span>
        </button>
        <div id="blueprint-extras" className={`${showExtras ? "grid" : "hidden"} sm:grid pt-4 border-t border-slate-100 dark:border-slate-800 grid-cols-1 xl:grid-cols-12 gap-4 items-stretch`}>
          {/* Adaptive Playlist */}
          <div className="xl:col-span-7 p-4 rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 flex flex-col justify-between gap-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="space-y-0.5">
                <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold text-amber-600 dark:text-amber-400">
                  <Target className="w-3.5 h-3.5 shrink-0" />
                  <span>Adaptive Weak-Spot Playlist</span>
                  <span aria-hidden="true" className="text-slate-400">
                    ·
                  </span>
                  <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    {adaptivePlaylist.totalDurationLabel} · {adaptivePlaylist.completedCount}/
                    {adaptivePlaylist.chapters.length} Mastered
                  </span>
                </div>
                <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                  {adaptivePlaylist.targetTitle}
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  {adaptivePlaylist.targetReason}
                </p>
              </div>

              <button
                type="button"
                onClick={handlePlayAdaptivePlaylist}
                className="min-h-[42px] px-3.5 py-2 rounded-lg bg-slate-900 dark:bg-[#FF9900] hover:bg-slate-800 dark:hover:bg-amber-400 text-white dark:text-slate-950 text-xs font-extrabold flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors whitespace-nowrap self-start sm:self-center"
              >
                <ListMusic className="w-3.5 h-3.5" />
                <span>Play Gap-Fix Playlist</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {adaptivePlaylist.chapters.map((ch, idx) => {
                const isSelected = ch.id === activeChapter.id;
                const isDone = completedIds.includes(ch.id);
                return (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => {
                      triggerHaptic("light");
                      const targetIdx = BLUEPRINT_CHAPTERS.findIndex((c) => c.id === ch.id);
                      if (targetIdx >= 0) {
                        setActiveIndex(targetIdx);
                        setExternalDiagramCueIndex(null);
                      }
                    }}
                    className={`min-h-[44px] px-3 py-2 rounded-lg border text-left transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                      isSelected
                        ? "bg-white dark:bg-slate-900 border-amber-500 text-slate-900 dark:text-white"
                        : "bg-white/80 dark:bg-slate-900/70 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-amber-400"
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-[10px] font-mono font-bold text-slate-400 tabular-nums">
                        Step {idx + 1} · CH {ch.number}
                      </div>
                      <div className="text-xs font-bold truncate">{ch.shortTitle}</div>
                    </div>
                    {isDone ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                    ) : (
                      <Play className="w-3 h-3 text-[#FF9900] shrink-0" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Daily Blueprint Quests Summary + Expandable Rewards */}
          <div className="xl:col-span-5 p-4 rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 flex flex-col justify-between gap-3">
            <div className="flex items-center justify-between gap-2">
              <div className="space-y-0.5">
                <div className="flex items-center gap-1.5 text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                  <Gift className="w-3.5 h-3.5 shrink-0" />
                  <span>Blueprint Mastery Quests</span>
                  {eligibleQuestsCount > 0 && (
                    <>
                      <span aria-hidden="true" className="text-slate-400">
                        ·
                      </span>
                      <span className="text-amber-600 dark:text-amber-400 font-extrabold tabular-nums">
                        {eligibleQuestsCount} Ready to Claim
                      </span>
                    </>
                  )}
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  Earn bonus XP and reward chests by completing adaptive chapters & diagram cues.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowQuestsDrawer((v) => !v)}
                className="min-h-[36px] px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer shrink-0 whitespace-nowrap"
              >
                {showQuestsDrawer ? "Hide Details" : "View Quests"}
              </button>
            </div>

            <div className="space-y-2">
              {(showQuestsDrawer ? blueprintQuests : blueprintQuests.slice(0, 2)).map((quest) => {
                const pct = Math.min(
                  100,
                  Math.round((quest.currentCount / Math.max(1, quest.targetCount)) * 100)
                );
                return (
                  <div
                    key={quest.id}
                    className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center justify-between gap-2 text-xs font-bold text-slate-900 dark:text-white">
                        <span className="truncate">{quest.title}</span>
                        <span className="font-mono text-[11px] text-amber-600 dark:text-amber-400 tabular-nums shrink-0">
                          {quest.currentCount}/{quest.targetCount}
                        </span>
                      </div>
                      {showQuestsDrawer && (
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                          {quest.description}
                        </p>
                      )}
                      <div className="h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-[#FF9900] rounded-full transition-all"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>

                    {quest.isClaimed ? (
                      <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 shrink-0">
                        Claimed
                      </span>
                    ) : quest.isEligible ? (
                      <button
                        type="button"
                        onClick={() => handleClaimQuest(quest)}
                        className="min-h-[34px] px-2.5 py-1 rounded-md bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-extrabold shrink-0 cursor-pointer whitespace-nowrap"
                      >
                        Claim +{quest.xpReward} XP
                      </button>
                    ) : (
                      <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
                        +{quest.xpReward} XP
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Lesson Mastery Progress Bar */}
        <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 flex-1">
            <div className="flex-1 h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-[#FF9900] to-emerald-500 transition-all duration-500 rounded-full"
                style={{ width: `${completionPct}%` }}
              />
            </div>
            <span className="text-xs font-bold text-slate-700 dark:text-slate-200 tabular-nums shrink-0">
              {completedIds.length} / {BLUEPRINT_CHAPTERS.length} Mastered ({completionPct}%)
            </span>
          </div>
          {completedIds.length === BLUEPRINT_CHAPTERS.length && (
            <div className="flex items-center gap-2 text-xs font-bold text-emerald-600 dark:text-emerald-400">
              <Award className="w-4 h-4" />
              <span>All 10 Blueprints Mastered — Exam Ready</span>
            </div>
          )}
        </div>

        {/* Briefing Error */}
        {briefingError && (
          <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300 flex items-center justify-between gap-2">
            <span>{briefingError}</span>
            <button
              type="button"
              onClick={handlePlayWeakDomainBriefing}
              className="px-2.5 py-1 rounded-lg bg-rose-600 text-white font-bold cursor-pointer shrink-0"
            >
              Retry
            </button>
          </div>
        )}

        {/* Active AI Professor Weak-Domain Briefing Checkpoint Card */}
        {activeBriefing && (
          <div className="p-4 rounded-xl bg-slate-950 text-white border border-slate-800 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <div className="text-[11px] font-mono text-amber-400 font-semibold">
                  Hands-Free AI Professor Briefing · {activeBriefing.weakestPillar}
                </div>
                <h4 className="text-sm font-bold text-white mt-0.5">{activeBriefing.title}</h4>
              </div>
              {onLaunchProfessorDrill && (
                <button
                  type="button"
                  onClick={() =>
                    onLaunchProfessorDrill({
                      sourceTab: "blueprint-lesson",
                      topic: activeBriefing.weakestDomain,
                      preferredMode: "socratic",
                      prompt: `Following up on my Weak-Domain Briefing on "${activeBriefing.weakestDomain}" (${activeBriefing.weakestPillar}): break down the #1 AWS exam distinction and give me a practice trap question.`,
                    })
                  }
                  className="min-h-[38px] px-3 py-1.5 rounded-lg bg-[#FF9900] text-slate-950 text-xs font-extrabold flex items-center gap-1.5 cursor-pointer self-start sm:self-auto"
                >
                  <Bot className="w-3.5 h-3.5" />
                  <span>Ask Professor Cloud</span>
                </button>
              )}
            </div>

            <div className="p-3.5 rounded-xl bg-slate-900 border border-slate-800 space-y-2.5">
              <div className="flex items-center justify-between text-[11px] font-mono">
                <span className="text-amber-400 font-bold">AUDIO CHECKPOINT (+50 XP)</span>
                <span className="text-slate-400">{activeBriefing.weakestDomain}</span>
              </div>
              <p className="text-xs font-semibold text-slate-100 leading-relaxed">
                {activeBriefing.checkpointQuestion.prompt}
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {activeBriefing.checkpointQuestion.options.map((opt, idx) => {
                  const chosen = briefingAnswerIdx === idx;
                  const right = idx === activeBriefing.checkpointQuestion.correctIndex;
                  const revealed = briefingAnswerIdx !== null;
                  let cls =
                    "bg-slate-950 border-slate-800 text-slate-200 hover:border-amber-500/60";
                  if (revealed) {
                    if (right)
                      cls = "bg-emerald-950/90 border-emerald-500 text-emerald-200 font-bold";
                    else if (chosen)
                      cls = "bg-rose-950/90 border-rose-500 text-rose-200 font-bold";
                    else cls = "bg-slate-950/50 border-slate-900 text-slate-500 opacity-60";
                  }
                  return (
                    <button
                      key={idx}
                      type="button"
                      disabled={revealed}
                      onClick={() => handleSelectBriefingCheckpoint(idx)}
                      className={`min-h-[44px] p-2.5 rounded-lg border text-left text-xs transition-all cursor-pointer ${cls}`}
                    >
                      {opt}
                    </button>
                  );
                })}
              </div>
              {briefingAnswerIdx !== null && (
                <p className="text-[11px] text-slate-300 leading-relaxed pt-1">
                  {activeBriefing.checkpointQuestion.rationale}
                </p>
              )}
            </div>
          </div>
        )}
      </div>

      {/* 10-Chapter Navigation Stepper Grid */}
      <nav aria-label="Blueprint chapters" className="grid grid-cols-2 sm:grid-cols-5 gap-2 sm:gap-2.5">
        {BLUEPRINT_CHAPTERS.map((ch, idx) => {
          const IconComp = getChapterIcon(idx);
          const isActive = idx === activeIndex;
          const done = completedIds.includes(ch.id);
          const listened = listenedLessonIds.includes(ch.id);
          const isNowPlaying = currentLesson?.id === ch.id && isPlaying;
          const isGapPick = playlistChapterIds.includes(ch.id);

          return (
            <button
              key={ch.id}
              onClick={() => {
                triggerHaptic("light");
                setActiveIndex(idx);
                setExternalDiagramCueIndex(null);
              }}
              aria-current={isActive ? "step" : undefined}
              className={`min-h-[56px] sm:min-h-[72px] px-3 py-2 sm:p-3 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                isActive
                  ? "bg-slate-900 dark:bg-slate-800 border-amber-500 text-white shadow-md"
                  : done
                  ? "bg-emerald-50/70 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-800/70 text-slate-800 dark:text-slate-100 hover:border-emerald-400"
                  : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-700"
              }`}
            >
              <div className="flex items-center justify-between w-full gap-1">
                <span
                  className={`text-[10px] font-mono font-bold tabular-nums truncate ${
                    isActive ? "text-amber-400" : "text-slate-400"
                  }`}
                >
                  CH {ch.number}
                  {isGapPick && !done ? " · Gap" : ""}
                </span>
                <div className="flex items-center gap-1 shrink-0">
                  {isNowPlaying && <Headphones className="w-3.5 h-3.5 text-amber-400" />}
                  {!isNowPlaying && listened && (
                    <Headphones
                      className={`w-3 h-3 ${isActive ? "text-sky-300" : "text-sky-500"}`}
                    />
                  )}
                  {done ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                  ) : (
                    <IconComp
                      className={`w-3.5 h-3.5 ${
                        isActive ? "text-amber-400" : "text-slate-400"
                      }`}
                    />
                  )}
                </div>
              </div>
              <div className="text-xs font-bold leading-tight mt-1 sm:mt-1.5 truncate">
                {ch.shortTitle}
              </div>
            </button>
          );
        })}
      </nav>

      {/* Main Active Chapter Two-Zone Sandbox Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left/Center Interactive Visual Stage (7 cols) */}
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 shadow-xs space-y-5">
          {/* Chapter Header + Audio Trigger */}
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-4">
            <div className="space-y-1">
              <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-1.5">
                <span className="text-amber-600 dark:text-amber-400 font-bold">
                  Chapter {activeChapter.number}
                </span>
                <span aria-hidden="true">·</span>
                <span>{activeChapter.analogy}</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{activeChapter.durationLabel}</span>
              </div>
              <h3 className="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white tracking-tight">
                {activeChapter.title}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">
                {activeChapter.domainTag}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {onOpenArchitectureScenario && (
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic("light");
                    onOpenArchitectureScenario(linkedArchTarget.id);
                  }}
                  title={`Inspect ${linkedArchTarget.label} in the live topology sandbox`}
                  className="min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all cursor-pointer border bg-sky-50 dark:bg-sky-950/30 hover:bg-sky-100 dark:hover:bg-sky-950/50 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-800 whitespace-nowrap"
                >
                  <Layers className="w-4 h-4 shrink-0" />
                  <span>Full Sandbox</span>
                </button>
              )}

              <button
                onClick={() => {
                  triggerHaptic("light");
                  playLesson(activeAudioItem, { toggleIfSame: true });
                }}
                className={`min-h-[44px] px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all shrink-0 cursor-pointer border whitespace-nowrap ${
                  isThisChapterPlaying
                    ? "bg-amber-500 text-slate-950 border-amber-500 shadow-sm"
                    : "bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 border-slate-200 dark:border-slate-700"
                }`}
              >
                {isThisChapterLoading ? (
                  <span>Loading Audio...</span>
                ) : isThisChapterPlaying ? (
                  <>
                    <Pause className="w-4 h-4" />
                    <span>Pause Chapter</span>
                  </>
                ) : (
                  <>
                    <Play className="w-4 h-4" />
                    <span>Listen to Chapter</span>
                  </>
                )}
              </button>
            </div>
          </div>

          <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
            {activeChapter.summary}
          </p>

          {/* LIVE AUDIO-SYNCED INTERACTIVE SVG BLUEPRINT STAGE */}
          <BlueprintDiagramStage
            chapter={activeChapter}
            isChapterAudioActive={isThisChapterActive}
            isChapterAudioPlaying={isThisChapterPlaying}
            activeSegmentIndex={activeSegmentIndex}
            exploredNodeIds={exploredNodeIds}
            onExploreNode={handleExploreNode}
            onSeekToSegment={seekToSegment}
            onStartChapterAudioAtSegment={handleStartChapterAudioAtSegment}
            externalHighlightedCueIndex={externalDiagramCueIndex}
          />

          {/* Interactive Tap-to-Seek Synced Audio Transcript */}
          {(() => {
            const chapterSegments =
              currentLesson?.id === activeAudioItem.id || isBriefingLessonActive
                ? transcriptSegments
                : activeChapter.audioScript
                    .split(/(?<=[.!?])\s+/)
                    .map((s) => s.trim())
                    .filter(Boolean)
                    .map((text, idx, arr) => ({
                      id: `${activeChapter.id}-preview-${idx}`,
                      index: idx,
                      speaker: "Narrator" as const,
                      text,
                      startRatio: idx / Math.max(1, arr.length),
                      endRatio: (idx + 1) / Math.max(1, arr.length),
                    }));
            const liveAudioMatchesChapter =
              currentLesson?.id === activeAudioItem.id || isBriefingLessonActive;

            return (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 overflow-hidden">
                <div className="px-3.5 py-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setShowTranscript((v) => !v)}
                    className="flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-100 cursor-pointer"
                  >
                    <AlignLeft className="w-3.5 h-3.5 text-[#FF9900]" />
                    <span>
                      {isBriefingLessonActive
                        ? "Live Synced Briefing Transcript"
                        : `Synced Chapter ${activeChapter.number} Transcript`}
                    </span>
                    {liveAudioMatchesChapter && duration > 0 && (
                      <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        · {Math.floor(currentTime)}s / {Math.floor(duration)}s
                      </span>
                    )}
                  </button>

                  <div className="flex items-center gap-2">
                    {manualScrollPaused && liveAudioMatchesChapter && (
                      <button
                        type="button"
                        onClick={() => {
                          setManualScrollPaused(false);
                          activeSegRef.current?.scrollIntoView({
                            behavior: "smooth",
                            block: "nearest",
                          });
                        }}
                        className="px-2 py-1 rounded-md bg-amber-500 text-slate-950 text-[10px] font-extrabold cursor-pointer"
                      >
                        Sync to Live
                      </button>
                    )}
                    {onLaunchProfessorDrill && (
                      <button
                        type="button"
                        onClick={() =>
                          onLaunchProfessorDrill({
                            sourceTab: "blueprint-lesson",
                            topic: `${activeChapter.shortTitle}: ${activeChapter.domainTag}`,
                            preferredMode: "socratic",
                            prompt: `I'm studying Blueprint Chapter ${activeChapter.number} (${activeChapter.title}). Give me a crisp Socratic walk-through of the trickiest AWS exam trade-off here and quiz me.`,
                          })
                        }
                        className="px-2.5 py-1 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-[#FF9900] text-[11px] font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1 cursor-pointer"
                      >
                        <Bot className="w-3 h-3 text-[#FF9900]" />
                        <span>Ask Professor</span>
                      </button>
                    )}
                  </div>
                </div>

                {showTranscript && (
                  <div
                    ref={transcriptContainerRef}
                    onScroll={handleTranscriptScroll}
                    className="max-h-44 overflow-y-auto p-2.5 space-y-1.5 touch-scroll"
                  >
                    {chapterSegments.map((seg) => {
                      const isActiveSeg =
                        liveAudioMatchesChapter && activeSegmentIndex === seg.index;
                      return (
                        <button
                          key={seg.id}
                          ref={isActiveSeg ? activeSegRef : undefined}
                          type="button"
                          onClick={async () => {
                            triggerHaptic("light");
                            setManualScrollPaused(false);
                            if (!liveAudioMatchesChapter) {
                              await handleStartChapterAudioAtSegment(seg.index);
                            } else {
                              seekToSegment(seg.index);
                            }
                          }}
                          className={`w-full text-left px-3 py-2 rounded-lg text-xs leading-relaxed transition-colors cursor-pointer flex items-start gap-2.5 ${
                            isActiveSeg
                              ? "bg-amber-500/15 dark:bg-amber-500/20 text-slate-900 dark:text-white font-semibold border border-amber-500/40"
                              : "text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-900 border border-transparent"
                          }`}
                        >
                          <span className="text-[10px] font-mono tabular-nums text-amber-600 dark:text-amber-400 shrink-0 mt-0.5">
                            {String(seg.index + 1).padStart(2, "0")}
                          </span>
                          <span className="flex-1">{seg.text}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })()}

          {/* Key Takeaways List */}
          <div className="space-y-2 pt-1">
            <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Blueprint Key Takeaways
            </h4>
            <ul className="space-y-2">
              {activeChapter.keyTakeaways.map((point, idx) => (
                <li
                  key={idx}
                  className="flex items-start gap-2.5 text-xs sm:text-sm text-slate-700 dark:text-slate-200 leading-relaxed"
                >
                  <ChevronRight className="w-4 h-4 text-[#FF9900] shrink-0 mt-0.5" />
                  <span>{point}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Right Column: Interactive Control Lab + Chapter Mastery Check (5 cols) */}
        <div className="lg:col-span-5 space-y-5">
          {/* CHAPTER-SPECIFIC INTERACTIVE PARAMETER EXPLORER */}
          {activeIndex === 0 && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs space-y-3">
              <div className="text-xs font-extrabold uppercase tracking-wider text-slate-900 dark:text-amber-300">
                Interactive Region Selection Lab (4 Factors)
              </div>
              <div className="grid grid-cols-2 gap-2">
                {REGION_FACTORS.map((f) => (
                  <button
                    key={f.id}
                    onClick={() => {
                      triggerHaptic("light");
                      setSelectedRegionFactor(f.id);
                      setExternalDiagramCueIndex(f.cueIndex);
                    }}
                    className={`min-h-[44px] px-3 py-2 rounded-lg text-xs font-bold text-left border transition-all cursor-pointer ${
                      selectedRegionFactor === f.id
                        ? "bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 border-slate-900 dark:border-amber-500"
                        : "bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-amber-400"
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1.5">
                <div className="flex items-center justify-between text-xs font-bold text-slate-900 dark:text-white">
                  <span>{activeFactorObj.label}</span>
                  <span className="text-amber-600 dark:text-amber-400 font-mono">
                    {activeFactorObj.metric}
                  </span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {activeFactorObj.summary}
                </p>
                <p className="text-[11px] font-semibold text-sky-700 dark:text-sky-400 pt-1">
                  Exam Rule: {activeFactorObj.examCue}
                </p>
              </div>
            </div>
          )}

          {activeIndex === 1 && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-extrabold uppercase tracking-wider text-slate-800 dark:text-slate-100">
                  Interactive RTO vs. RPO Tier Lab
                </span>
                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  RPO = Data Loss · RTO = Downtime
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {DR_TIERS.map((tier) => (
                  <button
                    key={tier.id}
                    onClick={() => {
                      triggerHaptic("light");
                      setSelectedDrTier(tier.id);
                      setExternalDiagramCueIndex(tier.cueIndex);
                    }}
                    className={`min-h-[44px] px-2.5 py-2 rounded-lg text-xs font-bold border transition-all cursor-pointer ${
                      selectedDrTier === tier.id
                        ? "bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 border-slate-900 dark:border-amber-500"
                        : "bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-amber-400"
                    }`}
                  >
                    {tier.name}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                  <div className="text-[10px] uppercase text-slate-400 font-bold">RTO</div>
                  <div className="text-xs font-extrabold text-amber-600 dark:text-amber-400 tabular-nums mt-0.5">
                    {activeDrObj.rto}
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                  <div className="text-[10px] uppercase text-slate-400 font-bold">RPO</div>
                  <div className="text-xs font-extrabold text-sky-600 dark:text-sky-400 tabular-nums mt-0.5">
                    {activeDrObj.rpo}
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                  <div className="text-[10px] uppercase text-slate-400 font-bold">Cost</div>
                  <div className="text-xs font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums mt-0.5">
                    {activeDrObj.cost}
                  </div>
                </div>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {activeDrObj.detail}
              </p>
            </div>
          )}

          {activeIndex === 2 && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold uppercase tracking-wider text-slate-900 dark:text-amber-300">
                  Incident Automation Stepper
                </span>
                <button
                  onClick={() => {
                    triggerHaptic("light");
                    const next = (incidentStep + 1) % 3;
                    setIncidentStep(next);
                    setExternalDiagramCueIndex(next === 0 ? 2 : next === 1 ? 2 : 3);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 text-[11px] font-bold cursor-pointer"
                >
                  Step Pipeline →
                </button>
              </div>
              <div className="space-y-2">
                {[
                  {
                    stage: "1. Detect",
                    svc: "CloudWatch / EventBridge",
                    cue: 2,
                    desc: "Spots latency spikes, error thresholds, or unauthorized API calls instantly.",
                  },
                  {
                    stage: "2. Centralize",
                    svc: "AWS Incident Manager",
                    cue: 2,
                    desc: "Aggregates alarms, activates response plans, and alerts responders cleanly.",
                  },
                  {
                    stage: "3. Respond",
                    svc: "SSM Automation Runbook",
                    cue: 3,
                    desc: "Executes pre-approved remediation scripts automatically, cutting MTTR.",
                  },
                ].map((node, idx) => (
                  <button
                    key={node.stage}
                    onClick={() => {
                      triggerHaptic("light");
                      setIncidentStep(idx);
                      setExternalDiagramCueIndex(node.cue);
                    }}
                    className={`w-full p-3 rounded-xl border text-left transition-all cursor-pointer ${
                      incidentStep === idx
                        ? "bg-slate-900 dark:bg-slate-800 border-amber-500 text-white shadow-xs"
                        : "bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300"
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs font-extrabold">
                      <span className="text-amber-500">{node.stage}</span>
                      <span>{node.svc}</span>
                    </div>
                    <p
                      className={`text-[11px] mt-1 leading-snug ${
                        incidentStep === idx
                          ? "text-slate-300"
                          : "text-slate-500 dark:text-slate-400"
                      }`}
                    >
                      {node.desc}
                    </p>
                  </button>
                ))}
              </div>
            </div>
          )}

          {activeIndex === 3 && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold uppercase tracking-wider text-slate-800 dark:text-slate-100">
                  AWS Support Plan SLA Matrix
                </span>
                <span className="text-[11px] font-mono text-amber-600 dark:text-amber-400 font-bold">
                  Tap Row to Sync
                </span>
              </div>
              <div className="space-y-2">
                {SUPPORT_TIERS.map((row, idx) => (
                  <button
                    key={row.tier}
                    type="button"
                    onClick={() => {
                      triggerHaptic("light");
                      setExternalDiagramCueIndex(idx);
                    }}
                    className={`w-full text-left p-3 rounded-xl border transition-all cursor-pointer ${
                      row.highlight
                        ? "bg-amber-50/70 dark:bg-amber-950/20 border-amber-300 dark:border-amber-700"
                        : "bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 hover:border-amber-400"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs font-extrabold text-slate-900 dark:text-white">
                      <span>{row.tier}</span>
                      <span className="font-mono text-amber-600 dark:text-amber-400 tabular-nums">
                        {row.sla}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-1">
                      {row.scope}
                    </p>
                  </button>
                ))}
              </div>
            </div>
          )}

          {activeIndex === 4 && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-extrabold uppercase tracking-wider text-slate-900 dark:text-amber-300">
                  CapEx vs. Variable Cloud OpEx
                </span>
                <div className="inline-flex rounded-lg bg-slate-100 dark:bg-slate-950 p-1 border border-slate-200 dark:border-slate-800">
                  <button
                    onClick={() => {
                      setEconomicsView("opex");
                      setExternalDiagramCueIndex(0);
                    }}
                    className={`px-3 py-1.5 rounded-md text-[11px] font-bold cursor-pointer ${
                      economicsView === "opex"
                        ? "bg-emerald-500 text-slate-950"
                        : "text-slate-500 dark:text-slate-400"
                    }`}
                  >
                    Cloud OpEx
                  </button>
                  <button
                    onClick={() => {
                      setEconomicsView("capex");
                      setExternalDiagramCueIndex(2);
                    }}
                    className={`px-3 py-1.5 rounded-md text-[11px] font-bold cursor-pointer ${
                      economicsView === "capex"
                        ? "bg-rose-500 text-white"
                        : "text-slate-500 dark:text-slate-400"
                    }`}
                  >
                    Legacy CapEx
                  </button>
                </div>
              </div>
              <p className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
                {economicsView === "opex"
                  ? "Variable Operational Expense (OpEx): Pay only for resources actively consumed. Combine Savings Plans (baseline) + On-Demand (spikes) + Spot (stateless batch up to 90% off)."
                  : "Fixed Capital Expense (CapEx): Guess maximum traffic three years ahead, spend millions upfront on physical racks, and pay depreciation whether servers run at 95% or 8% utilization."}
              </p>
            </div>
          )}

          {activeIndex === 5 && (
            <div className="bg-slate-950 text-slate-100 border border-slate-800 rounded-2xl p-5 shadow-xs space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-extrabold uppercase tracking-wider text-amber-400">
                  Live Stress Event Stepper
                </span>
                <button
                  onClick={() => {
                    triggerHaptic("medium");
                    const next = (capstoneStage + 1) % 3;
                    setCapstoneStage(next);
                    setExternalDiagramCueIndex(next);
                  }}
                  className="min-h-[38px] px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
                >
                  <Zap className="w-3.5 h-3.5" />
                  <span>Step ({capstoneStage + 1}/3)</span>
                </button>
              </div>
              {[
                {
                  title: "T+00s · Traffic Surge",
                  badge: "Economics + Reliability",
                  body: "Auto Scaling provisions multi-AZ compute on demand under variable OpEx.",
                },
                {
                  title: "T+12s · Bad Deployment",
                  badge: "Operations + RTO",
                  body: "CloudWatch detects rising HTTP 5xx alarms and fires Automated Rollback in seconds.",
                },
                {
                  title: "T+45s · Critical Escalation",
                  badge: "Security + Support",
                  body: "Incident Manager runs SSM diagnostics while Enterprise Support (< 5 min SLA) joins triage.",
                },
              ].map((ev, idx) => (
                <button
                  key={ev.title}
                  type="button"
                  onClick={() => {
                    setCapstoneStage(idx);
                    setExternalDiagramCueIndex(idx);
                  }}
                  className={`w-full text-left p-3 rounded-xl border transition-all cursor-pointer ${
                    capstoneStage === idx
                      ? "bg-slate-900 border-amber-400"
                      : "bg-slate-900/40 border-slate-800 opacity-65 hover:opacity-100"
                  }`}
                >
                  <div className="text-[10px] font-mono font-bold text-amber-400">{ev.badge}</div>
                  <div className="text-xs font-bold text-white mt-0.5">{ev.title}</div>
                  <p className="text-[11px] text-slate-300 mt-1 leading-snug">{ev.body}</p>
                </button>
              ))}
            </div>
          )}

          {activeIndex === 6 && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs space-y-3">
              <div className="text-xs font-extrabold uppercase tracking-wider text-slate-900 dark:text-amber-300">
                Interactive Compute Abstraction Comparator
              </div>
              <div className="grid grid-cols-3 gap-2">
                {COMPUTE_MODELS.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      triggerHaptic("light");
                      setSelectedComputeId(m.id);
                      setExternalDiagramCueIndex(m.cueIndex);
                    }}
                    className={`min-h-[44px] px-2.5 py-2 rounded-lg text-xs font-bold border transition-all cursor-pointer ${
                      selectedComputeId === m.id
                        ? "bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 border-slate-900 dark:border-amber-500"
                        : "bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-amber-400"
                    }`}
                  >
                    {m.name.replace("Amazon ", "").replace("AWS ", "")}
                  </button>
                ))}
              </div>
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2 text-xs">
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">Control Level</span>
                  <span className="font-bold text-slate-900 dark:text-white">{activeComputeObj.control}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">Scale Speed</span>
                  <span className="font-bold text-sky-600 dark:text-sky-400">{activeComputeObj.scaling}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">Billing Model</span>
                  <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">{activeComputeObj.billing}</span>
                </div>
                <p className="text-slate-600 dark:text-slate-300 pt-1 border-t border-slate-200/70 dark:border-slate-800">
                  {activeComputeObj.fit}
                </p>
              </div>
            </div>
          )}

          {activeIndex === 7 && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold uppercase tracking-wider text-slate-900 dark:text-amber-300">
                  S3 Lifecycle Age Simulator
                </span>
                <span className="text-xs font-mono font-bold text-amber-600 dark:text-amber-400 tabular-nums">
                  Object Age: {lifecycleDay} Days
                </span>
              </div>
              <label className="block space-y-1.5">
                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Slide object retention age (Days 0 → 240) to trigger automatic tier transitions:
                </span>
                <input
                  type="range"
                  min={0}
                  max={240}
                  step={5}
                  value={lifecycleDay}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    setLifecycleDay(val);
                    setExternalDiagramCueIndex(val >= 90 ? 3 : 2);
                  }}
                  className="w-full accent-[#FF9900] cursor-pointer"
                />
              </label>
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1.5 text-xs">
                <div className="flex items-center justify-between font-bold text-slate-900 dark:text-white">
                  <span>{lifecycleTierInfo.tier}</span>
                  <span className="font-mono text-emerald-600 dark:text-emerald-400 tabular-nums">
                    {lifecycleTierInfo.costIndex}
                  </span>
                </div>
                <p className="text-slate-600 dark:text-slate-300">
                  Retrieval Profile: {lifecycleTierInfo.retrieval}
                </p>
              </div>
            </div>
          )}

          {activeIndex === 8 && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs space-y-3">
              <div className="text-xs font-extrabold uppercase tracking-wider text-slate-900 dark:text-amber-300">
                Interactive VPC Packet Path Inspector
              </div>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { id: "public" as const, label: "Public ALB", cue: 1 },
                  { id: "nat" as const, label: "NAT Egress", cue: 3 },
                  { id: "endpoint" as const, label: "S3 Endpoint", cue: 4 },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      triggerHaptic("light");
                      setVpcPathMode(opt.id);
                      setExternalDiagramCueIndex(opt.cue);
                    }}
                    className={`min-h-[44px] px-2.5 py-2 rounded-lg text-xs font-bold border transition-all cursor-pointer ${
                      vpcPathMode === opt.id
                        ? "bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 border-slate-900 dark:border-amber-500"
                        : "bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 leading-relaxed">
                {vpcPathMode === "public"
                  ? "Route 53 & CloudFront filter edge requests before forwarding HTTPS traffic through the Internet Gateway into your Public Subnet ALB."
                  : vpcPathMode === "nat"
                  ? "Private instances have zero public IPs; outbound OS updates route through a NAT Gateway ($/hr + $/GB), blocking inbound connections."
                  : "Gateway VPC Endpoints (free for S3 & DynamoDB) keep massive data transfers completely internal to the private AWS network—saving NAT processing fees."}
              </p>
            </div>
          )}

          {activeIndex === 9 && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs space-y-3">
              <div className="text-xs font-extrabold uppercase tracking-wider text-slate-900 dark:text-amber-300">
                Audit & Observability Question Matcher
              </div>
              <div className="grid grid-cols-2 gap-2">
                {GOVERNANCE_TOOLS.map((tool) => (
                  <button
                    key={tool.id}
                    type="button"
                    onClick={() => {
                      triggerHaptic("light");
                      setSelectedGovToolId(tool.id);
                      setExternalDiagramCueIndex(tool.cueIndex);
                    }}
                    className={`min-h-[44px] px-3 py-2 rounded-lg text-xs font-bold text-left border transition-all cursor-pointer ${
                      selectedGovToolId === tool.id
                        ? "bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 border-slate-900 dark:border-amber-500"
                        : "bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800"
                    }`}
                  >
                    {tool.name.replace("Amazon ", "").replace("AWS ", "")}
                  </button>
                ))}
              </div>
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1.5 text-xs">
                <div className="font-bold text-slate-900 dark:text-white">{activeGovObj.name}</div>
                <p className="text-amber-700 dark:text-amber-300 font-semibold">
                  Exam Clue: "{activeGovObj.question}"
                </p>
                <p className="text-slate-600 dark:text-slate-300">{activeGovObj.scope}</p>
              </div>
            </div>
          )}

          {/* Chapter Mastery Check Quiz */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 shadow-xs space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-[#FF9900]" />
                <span className="text-xs font-extrabold uppercase tracking-wider text-slate-800 dark:text-slate-100">
                  Chapter {activeChapter.number} Mastery Check
                </span>
              </div>
              <span className="text-[11px] font-bold text-amber-600 dark:text-amber-400 tabular-nums">
                +40 XP Reward
              </span>
            </div>

            <p className="text-sm font-semibold text-slate-900 dark:text-white leading-relaxed">
              {activeChapter.question.prompt}
            </p>

            <div className="space-y-2">
              {activeChapter.question.options.map((opt, idx) => {
                const chosen = selectedOpt === idx;
                const rightOption = idx === activeChapter.question.correctIndex;
                let styleClass =
                  "bg-slate-50 dark:bg-slate-950/60 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:border-amber-400";

                if (selectedOpt !== undefined) {
                  if (rightOption) {
                    styleClass =
                      "bg-emerald-50 dark:bg-emerald-950/30 border-emerald-500 text-emerald-900 dark:text-emerald-200 font-semibold";
                  } else if (chosen) {
                    styleClass =
                      "bg-rose-50 dark:bg-rose-950/30 border-rose-500 text-rose-900 dark:text-rose-200";
                  }
                }

                return (
                  <button
                    key={idx}
                    onClick={() => handleAnswerSelect(idx)}
                    className={`w-full min-h-[44px] p-3 rounded-xl border text-left text-xs leading-snug transition-all cursor-pointer flex items-start gap-2.5 ${styleClass}`}
                  >
                    <span className="font-mono font-bold text-slate-400 shrink-0 mt-0.5">
                      {String.fromCharCode(65 + idx)}.
                    </span>
                    <span>{opt}</span>
                  </button>
                );
              })}
            </div>

            {selectedOpt !== undefined && (
              <div
                className={`p-3.5 rounded-xl border text-xs leading-relaxed ${
                  isCorrect
                    ? "bg-emerald-50/70 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200"
                    : "bg-amber-50/70 dark:bg-amber-950/20 border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200"
                }`}
              >
                <div className="font-extrabold mb-1">
                  {isCorrect
                    ? "Correct · Architectural Rationale:"
                    : "Review Blueprint Principle:"}
                </div>
                <p>{activeChapter.question.rationale}</p>
              </div>
            )}

            <div className="pt-2 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 dark:border-slate-800">
              <button
                onClick={handleToggleManualComplete}
                className={`min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors cursor-pointer flex items-center gap-1.5 ${
                  isChapterDone
                    ? "bg-emerald-500/15 border-emerald-500 text-emerald-700 dark:text-emerald-300"
                    : "bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300"
                }`}
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{isChapterDone ? "Chapter Mastered" : "Mark Complete"}</span>
              </button>

              {activeIndex < BLUEPRINT_CHAPTERS.length - 1 ? (
                <button
                  onClick={() => {
                    triggerHaptic("light");
                    setActiveIndex((i) => Math.min(BLUEPRINT_CHAPTERS.length - 1, i + 1));
                    setExternalDiagramCueIndex(null);
                  }}
                  className="min-h-[40px] px-4 py-1.5 rounded-lg bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
                >
                  <span>Next Chapter</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              ) : (
                <button
                  onClick={() => {
                    triggerHaptic("light");
                    setActiveIndex(0);
                    setExternalDiagramCueIndex(null);
                  }}
                  className="min-h-[40px] px-3.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Restart Blueprint</span>
                </button>
              )}
            </div>
          </div>

          {/* Drill Next CTA Card */}
          {onNavigateToTab && (
            <div className="bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-3">
              <div className="text-xs font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                Reinforce This Blueprint
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  onClick={() => onNavigateToTab("flashcards")}
                  className="min-h-[44px] p-3 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 hover:border-[#FF9900] text-left transition-all cursor-pointer"
                >
                  <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-white">
                    <BookOpen className="w-3.5 h-3.5 text-blue-500" />
                    <span>Flashcards</span>
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    Active recall deck
                  </div>
                </button>

                <button
                  onClick={() => onNavigateToTab("simulator")}
                  className="min-h-[44px] p-3 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 hover:border-[#FF9900] text-left transition-all cursor-pointer"
                >
                  <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-white">
                    <Cpu className="w-3.5 h-3.5 text-[#FF9900]" />
                    <span>Exam Simulator</span>
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    Scenario traps
                  </div>
                </button>
              </div>
              {onLaunchProfessorDrill && (
                <button
                  type="button"
                  onClick={() =>
                    onLaunchProfessorDrill({
                      sourceTab: "blueprint-lesson",
                      topic: activeChapter.title,
                      preferredMode: "socratic",
                      prompt: `Quiz me on Blueprint Chapter ${activeChapter.number}: ${activeChapter.title}. Focus on the key takeaways: ${activeChapter.keyTakeaways.slice(0, 2).join(" | ")}`,
                    })
                  }
                  className="w-full min-h-[44px] p-3 rounded-xl bg-slate-900 dark:bg-[#FF9900] text-white dark:text-slate-950 font-extrabold text-xs flex items-center justify-center gap-2 cursor-pointer transition-opacity hover:opacity-95"
                >
                  <Bot className="w-4 h-4" />
                  <span>Drill Chapter {activeChapter.number} with Professor Cloud</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
