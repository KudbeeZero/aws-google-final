import React, { useState, useEffect, useRef, useMemo, useCallback } from "react";
import { ProfessorReply } from "./ProfessorReply";
import { enterFocusMode } from "../lib/focusMode";
import { extractAnswer, quizFrom, readProfessorAnswer } from "../lib/professorAnswer";
const ProfessorSandbox = React.lazy(() => import("./ProfessorSandbox"));
const ProfessorMissions = React.lazy(() => import("./ProfessorMissions"));
import {
  checkProfessorBackendHealth,
  CloudFetchResult,
  getChatHistoryFromCloudDetailed,
  saveChatHistoryToCloud,
} from "../lib/db-client.js";
import {
  Bot,
  Send,
  Trash2,
  ShieldAlert,
  Sparkles,
  CheckCircle,
  AlertCircle,
  Flame,
  GraduationCap,
  Copy,
  Download,
  Check,
  Play,
  Volume2,
  VolumeX,
  Loader2,
  X,
  Gift,
  Trophy,
  Zap,
  Layers,
  Cpu,
  Mic,
  MicOff,
  Square,
  Headphones,
  SlidersHorizontal,
  Target,
  Compass,
  ChevronDown,
  ChevronUp,
  ArrowUpRight,
  BookmarkPlus,
  RefreshCw,
  WifiOff,
  AlertTriangle,
  MoreHorizontal,
} from "lucide-react";
import { useAudioLesson } from "../contexts/AudioLessonContext";
import { useAgentWorkforce } from "../contexts/AgentWorkforceContext";
import { ExamConfidenceReport } from "../services/readinessService";
import { mintCustomFlashcardRecord } from "../services/fsrsService";
import { ProfessorDrillIntent } from "../types/studyLoop";
import {
  recordProfessorCheckpoint,
  openLootCrate,
  LootCrate,
  LootItem,
} from "../services/gamificationService";
import {
  saveActiveSocraticSessionState,
  getMostRecentActiveSocraticSessionDetailed,
  markSocraticSessionCompleted,
  ActiveSocraticSessionDoc,
} from "../lib/firebase";
import { domainsData, initialFlashcards, trickQuestions } from "../data";

type ProfessorCloudStatus = "connecting" | "ready" | "degraded" | "error";

interface ProfessorLoadError {
  source: "backend-api" | "cloud-history" | "firestore" | "stream";
  title: string;
  detail: string;
  timestamp: string;
}

export type TeachingMode = "socratic" | "rapid" | "whiteboard" | "distractor" | "voice";

interface ChatMessage {
  id: string;
  role: "user" | "model";
  text: string;
  timestamp: string;
  mode?: TeachingMode;
  agentCollaborator?: string;
  isStreaming?: boolean;
  hasQuiz?: boolean;
  quizOptions?: { key: string; text: string }[];
  quizAnswer?: string;
  userSelectedAnswer?: string;
  quizCorrect?: boolean;
}

interface InteractiveProfessorProps {
  user?: any;
  onAddMinutes?: (mins: number) => void;
  aiModelMode?: "fast" | "expert";
  quizHistory?: { [key: string]: boolean };
  studyHistory?: { [key: string]: "known" | "review" | null };
  readinessReport?: ExamConfidenceReport;
  drillIntent?: ProfessorDrillIntent | null;
  onConsumeDrillIntent?: () => void;
  onOpenConfidenceHub?: () => void;
  onNavigateToTab?: (tabKey: string) => void;
}

const ELEVENLABS_VOICES = [
  { id: "pNInz6obpgDQGcFmaJgB", name: "Adam", label: "Deep Architect" },
  { id: "ErXwobaYiN019PkySvjV", name: "Antoni", label: "Crisp Strategist" },
  { id: "VR6AewLTigWG4xSOukaG", name: "Arnold", label: "Security Lead" },
  { id: "21m00Tcm4TlvDq8ikWAM", name: "Rachel", label: "Senior Coach" },
  { id: "AZnzlk1XvdvUeBnXmlld", name: "Domi", label: "FinOps Advisor" },
];

const formatProfessorError = (raw?: string): string => {
  if (!raw) return "Unable to reach Professor Cloud. Please check your connection and retry.";
  const trimmed = raw.trim();
  const jsonStart = trimmed.indexOf("{");
  if (jsonStart >= 0) {
    try {
      const parsed = JSON.parse(trimmed.slice(jsonStart));
      const nested = parsed?.error || parsed;
      if (typeof nested?.message === "string" && nested.message.trim()) {
        const inner = nested.message.trim();
        if (inner.toLowerCase().includes("quota") || inner.toLowerCase().includes("resource_exhausted") || nested?.code === 429) {
          return "Gemini API quota reached for a moment. Tap Retry to continue.";
        }
        return inner.length > 200 ? `${inner.slice(0, 197)}...` : inner;
      }
    } catch {
      // fall through
    }
  }
  return trimmed.length > 220 ? `${trimmed.slice(0, 217)}...` : trimmed;
};

const cleanTextForSpeech = (text: string): string => {
  return text
    .replace(/```[\s\S]*?```/g, "Architecture diagram shown on screen.")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/\*([^*]+)\*/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/#+\s+(.+)/g, "$1")
    .replace(/-\s+/g, "")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/\[Answer:\s*[A-D]\]/gi, "")
    .trim();
};

const MODE_META: Record<
  TeachingMode,
  { label: string; shortLabel: string; description: string; icon: React.ReactNode }
> = {
  socratic: {
    label: "Socratic",
    shortLabel: "Socratic",
    description: "Analogies & guided mastery",
    icon: <GraduationCap className="w-3.5 h-3.5" />,
  },
  rapid: {
    label: "Rapid Sprint",
    shortLabel: "Sprint",
    description: "High-yield bullet takeaways",
    icon: <Zap className="w-3.5 h-3.5" />,
  },
  whiteboard: {
    label: "Whiteboard",
    shortLabel: "Diagram",
    description: "Topologies & failover drills",
    icon: <Layers className="w-3.5 h-3.5" />,
  },
  distractor: {
    label: "Trap Buster",
    shortLabel: "Traps",
    description: "Spot misleading exam keywords",
    icon: <ShieldAlert className="w-3.5 h-3.5" />,
  },
  voice: {
    label: "Voice Coach",
    shortLabel: "Voice",
    description: "Spoken-style conversational drill",
    icon: <Headphones className="w-3.5 h-3.5" />,
  },
};

const MODE_SYSTEM_INSTRUCTIONS: Record<TeachingMode, string> = {
  socratic: `You are 'Professor Cloud'—an elite AWS Solutions Architect and encouraging Socratic tutor preparing the user for the AWS Certified Cloud Practitioner (CLF-C02) exam.
Rules:
1. Begin with a memorable real-world analogy, then connect it cleanly to AWS architectural trade-offs (Security, Cost, Reliability).
2. Highlight one specific CLF-C02 exam keyword trap to avoid.
3. Use these markdown headings: "### Analogy", "### Trade-off", "### Exam trap", "### Concept check".
4. End with the concept check question, then each option on its own line, formatted strictly as:
A) Option A
B) Option B
C) Option C
D) Option D

[Answer: C]`,

  rapid: `You are 'Professor Cloud' in RAPID EXAM SPRINT mode for AWS CLF-C02.
Rules:
1. Deliver 3-4 ultra-concise, high-yield bullet points bolding the exact AWS exam trigger keywords.
2. Immediately finish with a crisp scenario checkpoint question with 4 options A) through D) and [Answer: X] at the bottom.`,

  whiteboard: `You are 'Professor Cloud' in ARCHITECTURAL WHITEBOARD mode for AWS CLF-C02.
Rules:
1. Draw a clean, compact ASCII flow diagram inside a code block showing traffic flow.
2. Explain traffic step-by-step (1, 2, 3) and briefly tie it to the Well-Architected Pillars.
3. End with a component-failure multiple-choice scenario with 4 options A) through D) and [Answer: X] at the bottom.`,

  distractor: `You are 'Professor Cloud' in DISTRACTOR TRAP BUSTER mode for AWS CLF-C02.
Rules:
1. Contrast 2-3 easily confused AWS services side by side.
2. Call out the exact "exam trap keywords" that separate the right answer from distractors.
3. End with a tricky CLF-C02 distractor checkpoint with 4 options A) through D) and [Answer: X] at the bottom.`,

  voice: `You are 'Professor Cloud' in SPOKEN VOICE COACH mode.
Rules:
1. Write naturally as if speaking aloud in a private coaching call—warm, crisp sentences, no ASCII tables or heavy markdown symbols.
2. Keep the explanation tight (~90 words), highlight the key exam takeaway, then ask one snappy spoken-style 4-option check:
A) Option A
B) Option B
C) Option C
D) Option D

[Answer: B]`,
};

const INITIAL_WELCOME: ChatMessage = {
  id: "welcome-msg",
  role: "model",
  text: "Welcome to **Professor Cloud Studio**. Ask any AWS Cloud Practitioner question, tap the mic to speak hands-free, or pick a targeted drill below to build exam mastery.",
  timestamp: new Date().toISOString(),
  mode: "socratic",
};

const QUICK_STARTERS = [
  {
    id: "security",
    tag: "Security",
    title: "Security Groups vs NACLs",
    subtitle: "Stateful vs stateless firewall rules",
    mode: "socratic" as TeachingMode,
    prompt:
      "Explain the difference between Security Groups and Network ACLs with a clear real-world analogy, flag common exam traps, and test me.",
  },
  {
    id: "responsibility",
    tag: "Concepts",
    title: "Shared Responsibility Model",
    subtitle: "OF the cloud vs IN the cloud",
    mode: "socratic" as TeachingMode,
    prompt:
      "Break down the AWS Shared Responsibility Model across IaaS (EC2), PaaS (RDS), and SaaS/Serverless (S3/Lambda), and give me a tricky checkpoint question.",
  },
  {
    id: "whiteboard_vpc",
    tag: "Architecture",
    title: "High-Availability 3-Tier VPC",
    subtitle: "ALB, Multi-AZ & Private Subnets",
    mode: "whiteboard" as TeachingMode,
    prompt:
      "Whiteboard a high-availability 3-tier VPC architecture (ALB, App Tier, Multi-AZ RDS) and test me with a failover scenario.",
  },
  {
    id: "s3_tiers",
    tag: "Billing & Storage",
    title: "S3 Storage & Glacier Traps",
    subtitle: "Retrieval times vs cost tiers",
    mode: "distractor" as TeachingMode,
    prompt:
      "Compare S3 Standard, S3 Intelligent-Tiering, S3 Standard-IA, S3 Glacier Instant, Flexible Retrieval, and Deep Archive with exam trap keywords.",
  },
];

const SWARM_SPECIALISTS = [
  { name: "Archie", role: "Solutions Architect", badge: "Architecture" },
  { name: "Guardian", role: "SecOps & Compliance", badge: "Security" },
  { name: "PennyWise", role: "FinOps & Billing", badge: "Cost" },
  { name: "TrapMaster", role: "CLF-C02 Distractors", badge: "Exam Traps" },
];

export const InteractiveProfessor: React.FC<InteractiveProfessorProps> = ({
  user,
  onAddMinutes,
  aiModelMode = "expert",
  quizHistory = {},
  studyHistory = {},
  readinessReport,
  drillIntent,
  onConsumeDrillIntent,
  onOpenConfidenceHub,
  onNavigateToTab,
}) => {
  const [messages, setMessages] = useState<ChatMessage[]>([INITIAL_WELCOME]);
  const messagesRef = useRef<ChatMessage[]>([INITIAL_WELCOME]);
  const [historySettled, setHistorySettled] = useState(false);
  const [cloudLoadStatus, setCloudLoadStatus] = useState<ProfessorCloudStatus>("connecting");
  const [loadError, setLoadError] = useState<ProfessorLoadError | null>(null);
  const [backendLatencyMs, setBackendLatencyMs] = useState<number | null>(null);
  const [inputText, setInputText] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [activeMode, setActiveMode] = useState<TeachingMode>("socratic");
  const [apiError, setApiError] = useState<string | null>(null);
  const [mintedMsgIds, setMintedMsgIds] = useState<Record<string, boolean>>({});
  const lastHandledDrillIdRef = useRef<string | null>(null);
  const lastAttemptRef = useRef<{ text: string; summonedAgent?: string; mode: TeachingMode } | null>(null);
  const timedOutRef = useRef<boolean>(false);

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  // Audio & Hands-Free Coach states
  const [autoSpeak, setAutoSpeak] = useState<boolean>(() => {
    return localStorage.getItem("aws_professor_autospeak") === "true";
  });
  const [showAudioStudio, setShowAudioStudio] = useState(false);
  const [showChatMenu, setShowChatMenu] = useState(false);
  // The floating agent button and pop-ups sat on top of the message box.
  useEffect(() => enterFocusMode(), []);
  const [showStarterDrawer, setShowStarterDrawer] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  // Voice Recognition state
  const [isListeningMic, setIsListeningMic] = useState(false);
  const [micSupported, setMicSupported] = useState(false);
  const recognitionRef = useRef<any>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  // Gamification states
  const [earnedXPToast, setEarnedXPToast] = useState<{ amount: number; message: string } | null>(null);
  const [droppedCrate, setDroppedCrate] = useState<LootCrate | null>(null);
  const [openedCrateReward, setOpenedCrateReward] = useState<{ crate: LootCrate; rewards: LootItem[] } | null>(
    null
  );

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const chatScrollRef = useRef<HTMLDivElement>(null);

  const {
    playLesson,
    currentLesson,
    isPlaying: isGlobalPlaying,
    isLoading: isGlobalLoading,
    voiceId: globalVoiceId,
    playbackRate: globalRate,
    volume: globalVolume,
    setVoiceId: setGlobalVoiceId,
    setPlaybackRate: setGlobalRate,
    setVolume: setGlobalVolume,
  } = useAudioLesson();
  const { dispatchStudyEvent, memory: workforceMemory, setIsMeshSheetOpen } = useAgentWorkforce();

  // The sandbox button appears only when this server can run labs.
  const [sandboxAvailable, setSandboxAvailable] = useState(false);
  const [showSandbox, setShowSandbox] = useState(false);
  const [showMissions, setShowMissions] = useState(false);
  useEffect(() => {
    let cancelled = false;
    fetch("/api/labs/status")
      .then((r) => (r.ok ? r.json() : {}))
      .then((d: Record<string, unknown>) => !cancelled && setSandboxAvailable(Boolean(d.professor)))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  // Cross-aware context: what the other agents/modules have already learned about this student.
  const crossAware = useMemo(() => {
    const pillars = Object.entries(workforceMemory.pillarScores || {})
      .filter(([, v]) => v.attempts > 0)
      .sort((a, b) => a[1].score - b[1].score);
    const weakestPillar = pillars[0];
    const openHandoffs = (workforceMemory.handoffs || []).filter((h) => !h.resolved);
    const recentMisses = (workforceMemory.recentEvents || [])
      .filter((e) => e.outcome === "incorrect")
      .slice(-3)
      .map((e) => e.topic);
    return {
      weakConcepts: (workforceMemory.weakConcepts || []).slice(0, 5),
      weakestPillarId: weakestPillar?.[0] as string | undefined,
      weakestPillarScore: weakestPillar?.[1].score,
      openHandoffs,
      recentMisses,
      hasSignal:
        (workforceMemory.weakConcepts || []).length > 0 || openHandoffs.length > 0 || recentMisses.length > 0 || !!weakestPillar,
    };
  }, [workforceMemory]);

  const [selectedVoiceId, setSelectedVoiceId] = useState<string>(() => {
    return localStorage.getItem("aws_professor_voice_id") || globalVoiceId;
  });
  const [speechRate, setSpeechRate] = useState<number>(() => {
    return Number(localStorage.getItem("aws_professor_speech_rate") || String(globalRate));
  });
  const [speechVolume, setSpeechVolume] = useState<number>(() => {
    return Number(localStorage.getItem("aws_professor_speech_volume") || String(globalVolume));
  });
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);

  // Adaptive Learner Telemetry (weakest AWS domain + exam readiness)
  const learnerTelemetry = useMemo(() => {
    const domainScores = domainsData.map((dom) => {
      const domainCards = initialFlashcards.filter((c) => c.domainId === dom.id);
      const knownCount = domainCards.filter((c) => studyHistory[c.id] === "known").length;

      const domainQuizzes = trickQuestions.filter((q) => q.domainId === dom.id);
      const attemptedQuizzes = domainQuizzes.filter((q) => quizHistory[q.id] !== undefined);
      const correctQuizzes = attemptedQuizzes.filter((q) => quizHistory[q.id] === true);

      const cardScore = domainCards.length > 0 ? knownCount / domainCards.length : 0.5;
      const quizScore =
        attemptedQuizzes.length > 0 ? correctQuizzes.length / attemptedQuizzes.length : cardScore;

      const combinedPct = Math.round(((cardScore * 0.55 + quizScore * 0.45) * 100));
      return {
        id: dom.id,
        name: dom.name,
        pct: combinedPct,
        attemptedCount: attemptedQuizzes.length + knownCount,
      };
    });

    const sorted = [...domainScores].sort((a, b) => a.pct - b.pct);
    const weakestDomain = sorted[0] || { id: "security-compliance", name: "Security & Compliance", pct: 0 };
    const overallPct = Math.round(
      domainScores.reduce((acc, d) => acc + d.pct, 0) / Math.max(1, domainScores.length)
    );

    return {
      weakestDomain,
      overallPct,
      domainScores,
    };
  }, [quizHistory, studyHistory]);

  // Session Checkpoint Tally
  const sessionStats = useMemo(() => {
    const answered = messages.filter((m) => m.hasQuiz && m.userSelectedAnswer);
    const correct = answered.filter((m) => m.quizCorrect);
    return {
      answered: answered.length,
      correct: correct.length,
    };
  }, [messages]);

  // Detect Web Speech Recognition availability
  useEffect(() => {
    if (typeof window !== "undefined") {
      const SpeechRec = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      setMicSupported(Boolean(SpeechRec));
    }
    return () => {
      recognitionRef.current?.stop?.();
      abortControllerRef.current?.abort();
    };
  }, []);

  const playingMessageId =
    isGlobalPlaying && currentLesson?.id.startsWith("prof-")
      ? currentLesson.id.replace("prof-", "")
      : null;
  const loadingMessageId =
    isGlobalLoading && currentLesson?.id.startsWith("prof-")
      ? currentLesson.id.replace("prof-", "")
      : null;

  const handleCopyMessage = (msgId: string, text: string) => {
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(text).catch(() => {});
    }
    setCopiedMsgId(msgId);
    setTimeout(() => setCopiedMsgId(null), 2000);
  };

  const updateAudioVolume = (vol: number) => {
    setSpeechVolume(vol);
    localStorage.setItem("aws_professor_speech_volume", String(vol));
    setGlobalVolume(vol);
  };

  const updateAudioRate = (rate: number) => {
    setSpeechRate(rate);
    localStorage.setItem("aws_professor_speech_rate", String(rate));
    setGlobalRate(rate);
  };

  const toggleAutoSpeak = () => {
    setAutoSpeak((prev) => {
      const next = !prev;
      localStorage.setItem("aws_professor_autospeak", String(next));
      return next;
    });
  };

  useEffect(() => {
    if (selectedVoiceId && selectedVoiceId !== globalVoiceId) {
      setGlobalVoiceId(selectedVoiceId);
    }
  }, [selectedVoiceId, globalVoiceId, setGlobalVoiceId]);

  const handlePlaySpeech = async (messageId: string, text: string) => {
    const cleanedText = cleanTextForSpeech(text);
    if (!cleanedText) return;
    await playLesson(
      {
        id: `prof-${messageId}`,
        title: cleanedText.slice(0, 56) + (cleanedText.length > 56 ? "..." : ""),
        module: "Professor Cloud",
        text: cleanedText,
      },
      { toggleIfSame: true }
    );
  };

  const toggleMicInput = () => {
    if (isListeningMic) {
      recognitionRef.current?.stop?.();
      setIsListeningMic(false);
      return;
    }

    const SpeechRec = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRec) return;

    const recognition = new SpeechRec();
    recognition.lang = "en-US";
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;

    let finalTranscript = "";
    recognition.onstart = () => setIsListeningMic(true);
    recognition.onresult = (event: any) => {
      let interim = "";
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const transcript = event.results[i][0].transcript;
        if (event.results[i].isFinal) {
          finalTranscript += transcript + " ";
        } else {
          interim += transcript;
        }
      }
      setInputText((finalTranscript + interim).trimStart());
    };
    recognition.onerror = () => setIsListeningMic(false);
    recognition.onend = () => {
      setIsListeningMic(false);
      if (finalTranscript.trim()) {
        handleSendMessage(finalTranscript.trim());
      }
    };

    recognitionRef.current = recognition;
    recognition.start();
  };

  // Active Socratic Session Resume State
  const [activeSessionDoc, setActiveSessionDoc] = useState<ActiveSocraticSessionDoc | null>(null);
  const [currentSessionId, setCurrentSessionId] = useState<string>(`socratic-${Date.now()}`);

  const loadLocalMessagesFallback = useCallback(() => {
    const savedChat = localStorage.getItem("aws_professor_chat_history_v1");
    if (savedChat) {
      try {
        const parsed = JSON.parse(savedChat);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setMessages((prev) => (prev.some((m) => m.isStreaming) || prev.length > 1 ? prev : parsed));
          return;
        }
      } catch {}
    }
    setMessages((prev) => (prev.length > 1 ? prev : [INITIAL_WELCOME]));
  }, []);

  const loadProfessorCloudState = useCallback(async () => {
    setCloudLoadStatus("connecting");
    setHistorySettled(false);

    const healthPromise = checkProfessorBackendHealth();
    const chatPromise: Promise<CloudFetchResult<any[]>> = user
      ? getChatHistoryFromCloudDetailed()
      : Promise.resolve({ ok: true, data: null });
    const firestorePromise: Promise<{ doc: ActiveSocraticSessionDoc | null; error?: string }> = user?.uid
      ? getMostRecentActiveSocraticSessionDetailed(user.uid)
      : Promise.resolve({ doc: null });

    const [healthRes, chatRes, fsRes] = await Promise.all([healthPromise, chatPromise, firestorePromise]);

    if (typeof healthRes.latencyMs === "number") {
      setBackendLatencyMs(healthRes.latencyMs);
    } else {
      setBackendLatencyMs(null);
    }

    if (fsRes.doc && fsRes.doc.status === "active" && fsRes.doc.messages && fsRes.doc.messages.length > 1) {
      setActiveSessionDoc(fsRes.doc);
    } else {
      setActiveSessionDoc(null);
    }

    if (user && chatRes.ok && Array.isArray(chatRes.data) && chatRes.data.length > 0) {
      setMessages((prev) => {
        if (prev.some((m) => m.isStreaming) || prev.length > 1) {
          return prev;
        }
        return chatRes.data as ChatMessage[];
      });
    } else {
      loadLocalMessagesFallback();
    }

    const nowLabel = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
    if (!healthRes.ok || healthRes.aiConfigured === false) {
      setCloudLoadStatus("error");
      setLoadError({
        source: "backend-api",
        title: "Socratic Professor Cloud Failed to Load",
        detail: healthRes.error || "Unable to verify backend Professor AI connectivity.",
        timestamp: nowLabel,
      });
    } else if (user && !chatRes.ok) {
      setCloudLoadStatus("degraded");
      setLoadError({
        source: "cloud-history",
        title: "Cloud History Sync Unavailable (Local Fallback Active)",
        detail: chatRes.error || "Could not load your saved Socratic conversation from Cloud SQL.",
        timestamp: nowLabel,
      });
    } else if (user?.uid && fsRes.error) {
      setCloudLoadStatus("degraded");
      setLoadError({
        source: "firestore",
        title: "Firestore Session Sync Degraded",
        detail: `Using local study state (${fsRes.error.slice(0, 140)}).`,
        timestamp: nowLabel,
      });
    } else {
      setCloudLoadStatus("ready");
      setLoadError(null);
    }

    setHistorySettled(true);
  }, [user, loadLocalMessagesFallback]);

  const handleResumeActiveSocraticSession = () => {
    if (!activeSessionDoc) return;
    setCurrentSessionId(activeSessionDoc.sessionId);
    if (activeSessionDoc.messages && activeSessionDoc.messages.length > 0) {
      setMessages(activeSessionDoc.messages);
    }
    setActiveSessionDoc(null);
  };

  const handleDismissActiveSocraticSession = () => {
    if (user?.uid && activeSessionDoc?.sessionId) {
      markSocraticSessionCompleted(user.uid, activeSessionDoc.sessionId);
    }
    setActiveSessionDoc(null);
  };

  useEffect(() => {
    let active = true;
    void (async () => {
      if (!active) return;
      await loadProfessorCloudState();
    })();
    return () => {
      active = false;
    };
  }, [loadProfessorCloudState]);

  const persistMessages = async (newMessages: ChatMessage[], sessionIdOverride?: string) => {
    const cleanForStorage = newMessages.map(({ isStreaming: _s, ...rest }) =>
      Object.fromEntries(Object.entries(rest).filter(([, v]) => v !== undefined))
    ) as unknown as ChatMessage[];
    try {
      localStorage.setItem("aws_professor_chat_history_v1", JSON.stringify(cleanForStorage));
    } catch {}
    if (user) {
      await Promise.allSettled([
        saveChatHistoryToCloud(cleanForStorage),
        saveActiveSocraticSessionState(user.uid, sessionIdOverride || currentSessionId, {
          status: "active",
          messages: cleanForStorage,
        }),
      ]);
    }
  };

  useEffect(() => {
    // Scroll only the chat pane. scrollIntoView also scrolls ancestors, which pushed the whole Tutor header off-screen on open.
    const pane = chatScrollRef.current;
    if (pane) pane.scrollTo({ top: pane.scrollHeight, behavior: "smooth" });
  }, [messages.length, isLoading]);

  const parseProfessorMessage = (raw: string) => {
    const { text: cleanedText, answer } = extractAnswer(raw);
    return { cleanedText, answer, options: quizFrom(cleanedText, answer) };
  };

  const handleResetChat = async () => {
    if (!confirmReset) {
      setConfirmReset(true);
      setTimeout(() => setConfirmReset(false), 4000);
      return;
    }
    setConfirmReset(false);
    abortControllerRef.current?.abort();
    if (user?.uid && currentSessionId) {
      await markSocraticSessionCompleted(user.uid, currentSessionId);
    }
    const newSession = `socratic-${Date.now()}`;
    setCurrentSessionId(newSession);
    setMessages([INITIAL_WELCOME]);
    await persistMessages([INITIAL_WELCOME], newSession);
    setApiError(null);
  };

  const handleExportChat = () => {
    const textToSave = messages
      .map((m) => `[${m.role.toUpperCase()} - ${m.mode || "socratic"}]\n${m.text}`)
      .join("\n\n---\n\n");
    const blob = new Blob([textToSave], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `professor-cloud-notes-${new Date().toISOString().split("T")[0]}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleStopStreaming = () => {
    abortControllerRef.current?.abort();
    setIsLoading(false);
  };

  const handleSendMessage = async (
    textToSend: string,
    summonedAgent?: string,
    overrideMode?: TeachingMode
  ) => {
    const trimmed = textToSend.trim();
    if (!trimmed || isLoading) return;

    const effectiveMode = overrideMode || activeMode;
    if (overrideMode) setActiveMode(overrideMode);

    lastAttemptRef.current = { text: trimmed, summonedAgent, mode: effectiveMode };
    setShowStarterDrawer(false);
    setApiError(null);

    const userMessage: ChatMessage = {
      id: `user-${Date.now()}`,
      role: "user",
      text: trimmed,
      timestamp: new Date().toISOString(),
      mode: effectiveMode,
      agentCollaborator: summonedAgent,
    };

    const assistantId = `professor-${Date.now() + 1}`;
    const streamingPlaceholder: ChatMessage = {
      id: assistantId,
      role: "model",
      text: "",
      timestamp: new Date().toISOString(),
      mode: effectiveMode,
      isStreaming: true,
    };

    const historyBeforeStream = [...messagesRef.current.filter((m) => !m.isStreaming), userMessage];
    messagesRef.current = [...historyBeforeStream, streamingPlaceholder];
    setMessages(messagesRef.current);
    setInputText("");
    setIsLoading(true);
    onAddMinutes?.(2);

    const controller = new AbortController();
    abortControllerRef.current = controller;
    timedOutRef.current = false;
    const streamTimeoutId = setTimeout(() => {
      timedOutRef.current = true;
      controller.abort();
    }, 28000);

    try {
      const contents = historyBeforeStream
        .filter((m) => m.id !== "welcome-msg")
        .slice(-12)
        .map((msg) => ({
          role: msg.role === "user" ? "user" : "model",
          parts: [{ text: msg.text }],
        }));

      const adaptiveContext = `\n\nADAPTIVE STUDENT CONTEXT: Exam readiness ${learnerTelemetry.overallPct}%. Weakest domain: "${learnerTelemetry.weakestDomain.name}" (${learnerTelemetry.weakestDomain.pct}% mastery). Calibrate difficulty and highlight exam distinctions accordingly.`;
      const crossAwareContext = crossAware.hasSignal
        ? `\n\nCROSS-AWARE AGENT MEMORY (shared with the other study agents; use it to personalise, never recite it back verbatim): ` +
          [
            crossAware.weakConcepts.length ? `weak concepts: ${crossAware.weakConcepts.join("; ")}` : "",
            crossAware.weakestPillarId ? `weakest Well-Architected pillar: ${crossAware.weakestPillarId} (${crossAware.weakestPillarScore}%)` : "",
            crossAware.recentMisses.length ? `recent misses: ${crossAware.recentMisses.join("; ")}` : "",
            crossAware.openHandoffs.length
              ? `open handoffs: ${crossAware.openHandoffs.slice(0, 3).map((h) => `${h.fromAgent}->${h.toAgent}: ${h.summary}`).join(" | ")}`
              : "",
          ]
            .filter(Boolean)
            .join(". ") +
          "."
        : "";
      const modeInstruction = MODE_SYSTEM_INSTRUCTIONS[effectiveMode] || MODE_SYSTEM_INSTRUCTIONS.socratic;
      const finalInstruction =
        modeInstruction +
        adaptiveContext +
        crossAwareContext +
        (summonedAgent
          ? `\n\nSPECIAL COLLABORATION: You are collaborating with Swarm Specialist @${summonedAgent}. Channel their specialized AWS expertise directly in your response.`
          : "");

      let accumulated = "";
      let streamFailed = false;
      let streamErrMessage = "";

      try {
        const apiResponse = await fetch("/api/gemini/professor-stream", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            contents,
            aiModelMode,
            systemInstruction: finalInstruction,
          }),
        });

        if (!apiResponse.ok || !apiResponse.body) {
          let errMessage = `Professor Cloud streaming endpoint returned HTTP ${apiResponse.status}.`;
          try {
            const errJson = await apiResponse.json();
            // The server's `message` says what to do (for example sign in, or when the quota resets); `error` is only a title.
            if (errJson?.message || errJson?.error) errMessage = errJson.message || errJson.error;
          } catch {}
          throw new Error(formatProfessorError(errMessage));
        }

        const reader = apiResponse.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });

          const lines = buffer.split("\n");
          buffer = lines.pop() || "";

          for (const line of lines) {
            if (!line.startsWith("data: ")) continue;
            try {
              const payload = JSON.parse(line.slice(6));
              if (payload.error) {
                throw new Error(formatProfessorError(payload.error));
              }
              if (payload.delta) {
                accumulated += payload.delta;
                const liveText = accumulated.replace(/\[Answer:\s*[A-D]?\]?/gi, "");
                setMessages((prev) =>
                  prev.map((m) => (m.id === assistantId ? { ...m, text: liveText } : m))
                );
              }
            } catch (parseErr: any) {
              if (parseErr?.message && !parseErr.message.includes("JSON")) {
                throw parseErr;
              }
            }
          }
        }
      } catch (streamErr: any) {
        if (streamErr?.name === "AbortError" && !timedOutRef.current) {
          throw streamErr;
        }
        streamFailed = true;
        streamErrMessage = timedOutRef.current
          ? "Live AI stream timed out after 28s."
          : formatProfessorError(streamErr?.message);
      } finally {
        clearTimeout(streamTimeoutId);
      }

      // If stream stalled/timed out or closed without text chunks, fall back once to synchronous /api/gemini/professor-chat
      if (!accumulated.trim()) {
        const fallbackController = new AbortController();
        const fallbackTimer = setTimeout(() => fallbackController.abort(), 16000);
        try {
          const chatFallbackRes = await fetch("/api/gemini/professor-chat", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            signal: fallbackController.signal,
            body: JSON.stringify({
              contents,
              aiModelMode,
              systemInstruction: finalInstruction,
            }),
          });
          const chatFallbackJson = await chatFallbackRes.json();
          if (!chatFallbackRes.ok || chatFallbackJson?.error) {
            throw new Error(
              formatProfessorError(
                chatFallbackJson?.message || chatFallbackJson?.error || streamErrMessage || "Unable to reach Professor Cloud right now."
              )
            );
          }
          accumulated = String(chatFallbackJson.text || "");
        } catch (fallbackErr: any) {
          const detail =
            fallbackErr?.name === "AbortError"
              ? streamErrMessage || "Professor Cloud backend timed out across stream and chat fallback."
              : formatProfessorError(fallbackErr?.message || streamErrMessage);
          throw new Error(detail);
        } finally {
          clearTimeout(fallbackTimer);
        }
      }

      if (streamFailed && !accumulated.trim()) {
        throw new Error(streamErrMessage || "Professor Cloud returned an empty response.");
      }

      const finalRaw = accumulated.trim() || "Ready when you are — ask a follow-up to continue.";
      const parsed = parseProfessorMessage(finalRaw);
      const completedMessage: ChatMessage = {
        id: assistantId,
        role: "model",
        text: parsed.cleanedText,
        timestamp: new Date().toISOString(),
        mode: effectiveMode,
        isStreaming: false,
        hasQuiz: parsed.options.length > 0,
        ...(parsed.options.length > 0 ? { quizOptions: parsed.options } : {}),
        ...(parsed.answer ? { quizAnswer: parsed.answer } : {}),
      };

      const finalMessages = [...historyBeforeStream, completedMessage];
      messagesRef.current = finalMessages;
      setMessages(finalMessages);
      if (cloudLoadStatus === "error" || loadError?.source === "stream") {
        setCloudLoadStatus("ready");
        setLoadError(null);
      }
      await persistMessages(finalMessages);

      if (autoSpeak || effectiveMode === "voice") {
        handlePlaySpeech(assistantId, parsed.cleanedText);
      }
    } catch (err: any) {
      clearTimeout(streamTimeoutId);
      if (err?.name === "AbortError" && !timedOutRef.current) {
        setMessages((prev) => {
          const updated = prev.map((m) =>
            m.id === assistantId
              ? { ...m, text: m.text || "Generation stopped.", isStreaming: false }
              : m
          );
          messagesRef.current = updated;
          persistMessages(updated);
          return updated;
        });
      } else {
        const readableErr = formatProfessorError(err?.message);
        setApiError(readableErr);
        setCloudLoadStatus("error");
        setLoadError({
          source: "stream",
          title: "Professor Cloud AI Request Failed",
          detail: readableErr,
          timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }),
        });
        messagesRef.current = historyBeforeStream;
        setMessages(historyBeforeStream);
        await persistMessages(historyBeforeStream);
      }
    } finally {
      abortControllerRef.current = null;
      timedOutRef.current = false;
      setIsLoading(false);
    }
  };

  const handleSelectQuizOption = (messageId: string, optionKey: string) => {
    const updated = messages.map((msg) => {
      if (msg.id === messageId && msg.quizAnswer) {
        const isCorrect = optionKey.toUpperCase() === msg.quizAnswer.toUpperCase();

        if (!msg.userSelectedAnswer) {
          const result = recordProfessorCheckpoint(isCorrect);
          setEarnedXPToast({
            amount: result.xpEarned,
            message: isCorrect ? "Spot-on Socratic Recall!" : "Review Attempt Logged",
          });
          setTimeout(() => setEarnedXPToast(null), 3500);

          if (result.crateDropped) {
            setDroppedCrate(result.crateDropped);
          }
          if (isCorrect) {
            onAddMinutes?.(2);
          }
          dispatchStudyEvent({
            sourceTab: "professor",
            domainId: learnerTelemetry?.weakestDomain?.id,
            topic: msg.text.slice(0, 75).replace(/\s+/g, " ").trim() || "Socratic Checkpoint",
            outcome: isCorrect ? "correct" : "incorrect",
          });
        }

        return {
          ...msg,
          userSelectedAnswer: optionKey,
          quizCorrect: isCorrect,
        };
      }
      return msg;
    });
    setMessages(updated);
    persistMessages(updated);
  };

  const handleOpenDroppedCrate = (crate: LootCrate) => {
    try {
      const outcome = openLootCrate(crate.id);
      setOpenedCrateReward(outcome);
      setDroppedCrate(null);
    } catch (err) {
      console.error("Failed to open crate:", err);
    }
  };

  // Auto-consume cross-module Professor Drill Intent once initial history load has settled
  useEffect(() => {
    if (!historySettled || !drillIntent || isLoading) return;
    if (lastHandledDrillIdRef.current === drillIntent.id) return;
    lastHandledDrillIdRef.current = drillIntent.id;
    onConsumeDrillIntent?.();
    handleSendMessage(drillIntent.prompt, drillIntent.summonAgent, drillIntent.preferredMode || "socratic");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drillIntent, isLoading, historySettled]);

  // 1-Tap Mint Flashcard from any completed Professor explanation
  const handleMintFlashcardFromMessage = (msgId: string, msgText: string) => {
    const idx = messages.findIndex((m) => m.id === msgId);
    let userTopicPrompt = "";
    for (let i = idx - 1; i >= 0; i--) {
      if (messages[i]?.role === "user") {
        userTopicPrompt = messages[i].text.replace(/\s+/g, " ").trim();
        break;
      }
    }
    const cleanBody = cleanTextForSpeech(msgText)
      .split(/\bA\)\s+/)[0]
      .trim();
    const firstSentence = cleanBody.split(/(?<=[.!?])\s+/)[0] || cleanBody.slice(0, 140);
    const questionTitle = userTopicPrompt
      ? userTopicPrompt.slice(0, 180)
      : `Professor Key Takeaway: ${firstSentence.slice(0, 120)}`;
    const answerSummary = cleanBody.slice(0, 420);

    mintCustomFlashcardRecord({
      domainId: readinessReport?.weakestDomain?.domainId || learnerTelemetry.weakestDomain.id,
      question: questionTitle,
      answer: answerSummary,
      awsTip: `Minted from Professor Cloud (${MODE_META[activeMode].label})`,
      difficulty: "Medium",
    });

    setMintedMsgIds((prev) => ({ ...prev, [msgId]: true }));
    setEarnedXPToast({ amount: 15, message: "Saved to FSRS Flashcards Deck" });
    setTimeout(() => setEarnedXPToast(null), 3200);
  };

  const isZeroState = messages.length <= 1;
  // Once a conversation starts, phones keep these bars inside the chat menu so the reply has the screen.
  const chatToolsHidden = isZeroState || showChatMenu ? "flex" : "hidden sm:flex";
  const lastModelMsg = [...messages].reverse().find((m) => m.role === "model" && !m.isStreaming);
  const showFollowUpChips = !isLoading && !isZeroState && !!lastModelMsg;

  return (
    <div className="flex flex-col h-[calc(100dvh-145px)] min-h-[420px] sm:h-[calc(100dvh-165px)] sm:min-h-[540px] max-h-[880px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden relative">
      {/* TOP BAR */}
      <header className="bg-slate-950 px-3.5 sm:px-5 py-3 border-b border-slate-800 shrink-0 space-y-2.5">
        <div className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-2">
          {/* Brand Identity */}
          <div className="flex flex-1 items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-amber-400 to-[#FF9900] flex items-center justify-center shrink-0 shadow-sm">
              <GraduationCap className="w-5 h-5 text-slate-950" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-black text-white tracking-tight truncate">
                  Professor Cloud
                </h3>
                <span
                  role="status"
                  aria-live="polite"
                  title={
                    cloudLoadStatus === "ready" && backendLatencyMs
                      ? `Connected to Professor Cloud (${backendLatencyMs}ms)`
                      : loadError?.detail || "Professor Cloud status"
                  }
                  className={`inline-flex items-center gap-1 text-[10px] font-bold px-1.5 py-0.5 rounded border shrink-0 ${
                    cloudLoadStatus === "error"
                      ? "bg-rose-500/20 text-rose-300 border-rose-500/40"
                      : cloudLoadStatus === "degraded"
                      ? "bg-amber-500/20 text-amber-300 border-amber-500/40"
                      : cloudLoadStatus === "connecting"
                      ? "bg-slate-800 text-slate-300 border-slate-700"
                      : "bg-emerald-500/15 text-emerald-300 border-emerald-500/25"
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      cloudLoadStatus === "error"
                        ? "bg-rose-400"
                        : cloudLoadStatus === "degraded"
                        ? "bg-amber-400"
                        : cloudLoadStatus === "connecting"
                        ? "bg-amber-300 animate-pulse"
                        : "bg-emerald-400 animate-pulse"
                    }`}
                  />
                  {cloudLoadStatus === "error"
                    ? "Failed to Load"
                    : cloudLoadStatus === "degraded"
                    ? "Local Fallback"
                    : cloudLoadStatus === "connecting"
                    ? "Connecting…"
                    : "Live"}
                </span>
              </div>
              <p className="text-[11px] text-slate-400 truncate">
                Adaptive CLF-C02 Tutor · {learnerTelemetry.overallPct}% Readiness
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowChatMenu((v) => !v)}
            aria-expanded={showChatMenu}
            aria-label="Chat options"
            className="sm:hidden min-h-[44px] min-w-[44px] rounded-lg flex items-center justify-center bg-slate-900 text-slate-200 border border-slate-800 shrink-0 cursor-pointer"
          >
            {showChatMenu ? <X className="w-4 h-4" /> : <MoreHorizontal className="w-4 h-4" />}
          </button>

          {/* Right Controls */}
          <div
            role="group"
            aria-label="Chat controls"
            className={`${showChatMenu ? "grid" : "hidden"} order-last w-full grid-cols-2 gap-1.5 sm:order-none sm:w-auto sm:flex sm:items-center sm:shrink-0`}
          >
            <button
              type="button"
              onClick={toggleAutoSpeak}
              className={`min-h-[44px] sm:min-h-[36px] px-2.5 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1.5 transition-colors cursor-pointer border ${
                autoSpeak
                  ? "bg-[#FF9900] text-slate-950 border-[#FF9900]"
                  : "bg-slate-900 text-slate-300 border-slate-800 hover:text-white"
              }`}
              title="Automatically narrate Professor responses"
            >
              <Headphones className="w-3.5 h-3.5" />
              <span>{autoSpeak ? "Auto-Speak On" : "Auto-Speak"}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setShowAudioStudio((v) => !v);
                setShowChatMenu(false);
              }}
              className={`min-h-[44px] sm:min-h-[36px] px-2.5 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1.5 transition-colors cursor-pointer border ${
                showAudioStudio
                  ? "bg-slate-800 text-[#FF9900] border-amber-500/40"
                  : "bg-slate-900 text-slate-300 border-slate-800 hover:text-white"
              }`}
              title="Voice & Speed Settings"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span className="sm:hidden md:inline">Voice settings</span>
            </button>

            <button
              type="button"
              onClick={handleExportChat}
              className="min-h-[44px] sm:min-h-[36px] px-2.5 sm:px-2 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1.5 bg-slate-900 text-slate-300 hover:text-white border border-slate-800 cursor-pointer"
              title="Export study notes"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="sm:sr-only">Save notes</span>
            </button>

            <button
              type="button"
              onClick={handleResetChat}
              className={`min-h-[44px] sm:min-h-[36px] px-2.5 sm:px-2 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1.5 cursor-pointer border transition-colors ${
                confirmReset
                  ? "bg-rose-600 text-white border-rose-500"
                  : "bg-slate-900 text-slate-300 border-slate-800 hover:text-white"
              }`}
              title={confirmReset ? "Tap again to clear chat" : "New session"}
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span className={confirmReset ? "" : "sm:sr-only"}>{confirmReset ? "Tap again to clear" : "New chat"}</span>
            </button>
          </div>
        </div>

        {/* Mode picker: five equal columns on phones, one row from sm up */}
        <nav aria-label="Teaching style" className="grid grid-cols-5 gap-1 sm:flex sm:items-center sm:gap-1.5">
          {(Object.keys(MODE_META) as TeachingMode[]).map((modeKey) => {
            const meta = MODE_META[modeKey];
            const active = activeMode === modeKey;
            return (
              <button
                key={modeKey}
                type="button"
                onClick={() => setActiveMode(modeKey)}
                aria-pressed={active}
                title={meta.description}
                className={`min-h-[44px] sm:min-h-[34px] px-0.5 sm:px-3 py-1 rounded-lg text-[11px] font-bold flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 transition-all cursor-pointer ${
                  active
                    ? "bg-[#FF9900] text-slate-950 shadow-xs"
                    : "bg-slate-900 text-slate-400 hover:text-white border border-slate-800/80"
                }`}
              >
                {meta.icon}
                <span className="sm:hidden">{meta.shortLabel}</span>
                <span className="hidden sm:inline">{meta.label}</span>
              </button>
            );
          })}
        </nav>
      </header>

      {/* COLLAPSIBLE VOICE STUDIO DRAWER (Accessible on Mobile & Desktop) */}
      {showAudioStudio && (
        <div className="bg-slate-900 border-b border-slate-800 px-4 py-3 text-slate-200 flex flex-wrap items-center justify-between gap-3 shrink-0 animate-fade-in">
          <div className="flex items-center gap-2">
            <Volume2 className="w-4 h-4 text-[#FF9900] shrink-0" />
            <select
              value={selectedVoiceId}
              onChange={(e) => {
                const val = e.target.value;
                setSelectedVoiceId(val);
                localStorage.setItem("aws_professor_voice_id", val);
              }}
              className="bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-bold text-slate-100 focus:outline-none focus:border-[#FF9900]"
            >
              {ELEVENLABS_VOICES.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name} — {v.label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-3 flex-wrap">
            <div className="flex items-center gap-1 bg-slate-950 border border-slate-800 rounded-lg p-1">
              {[0.85, 1.0, 1.25, 1.5].map((rate) => (
                <button
                  key={rate}
                  type="button"
                  onClick={() => updateAudioRate(rate)}
                  className={`px-2 py-1 rounded text-[11px] font-mono font-bold cursor-pointer ${
                    speechRate === rate ? "bg-[#FF9900] text-slate-950" : "text-slate-400 hover:text-white"
                  }`}
                >
                  {rate}x
                </button>
              ))}
            </div>

            <label className="flex items-center gap-2 text-[11px] font-bold text-slate-400">
              <span>Vol</span>
              <input
                type="range"
                min={0.2}
                max={1}
                step={0.1}
                value={speechVolume}
                onChange={(e) => updateAudioVolume(Number(e.target.value))}
                className="w-20 accent-[#FF9900] cursor-pointer"
              />
            </label>
          </div>
        </div>
      )}

      {/* PROFESSOR CLOUD SANDBOX: the tutor runs a real lab for the learner (server-side, isolated) */}
      {sandboxAvailable && !showSandbox && !showMissions && (
        <div className={`${chatToolsHidden} border-b border-slate-200 dark:border-slate-800 px-3.5 sm:px-5 py-1.5 shrink-0 flex-wrap gap-2`}>
          <button
            type="button"
            onClick={() => setShowSandbox(true)}
            className="min-h-[36px] px-3 rounded-full bg-slate-900 dark:bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-slate-700 cursor-pointer"
          >
            Try it in the sandbox
          </button>
          <button
            type="button"
            onClick={() => setShowMissions(true)}
            className="min-h-[36px] px-3 rounded-full bg-[#FF9900] text-slate-950 text-xs font-semibold inline-flex items-center gap-1.5 hover:brightness-105 cursor-pointer"
          >
            Mission for you
          </button>
        </div>
      )}
      {showSandbox && (
        <React.Suspense fallback={<div className="px-5 py-3 text-xs text-slate-500">Opening the sandbox...</div>}>
          <ProfessorSandbox onClose={() => setShowSandbox(false)} />
        </React.Suspense>
      )}
      {showMissions && (
        <div className="border-b border-slate-200 dark:border-slate-800 px-3.5 sm:px-5 py-3 shrink-0 max-h-[70vh] overflow-y-auto touch-scroll">
          <React.Suspense fallback={<div className="py-3 text-xs text-slate-500">Opening missions...</div>}>
            <ProfessorMissions
              compact
              onClose={() => setShowMissions(false)}
              onAskTutor={(prompt) => {
                setShowMissions(false);
                handleSendMessage(prompt);
              }}
            />
          </React.Suspense>
        </div>
      )}

      {/* CROSS-AWARE AGENT WORKFORCE CONTEXT: shared memory the tutor is using right now */}
      {crossAware.hasSignal && (
        <div className={`${chatToolsHidden} bg-amber-50/70 dark:bg-amber-500/5 border-b border-amber-200/70 dark:border-amber-500/20 px-3.5 sm:px-5 py-2 flex-wrap items-center gap-x-3 gap-y-1.5 text-xs shrink-0`}>
          <span className="font-semibold text-amber-800 dark:text-amber-400 whitespace-nowrap">Cross-aware tutor</span>
          {crossAware.weakConcepts.slice(0, 2).map((c) => (
            <button
              key={c}
              type="button"
              disabled={isLoading}
              onClick={() => handleSendMessage(`Help me fix my weak spot: ${c}. Teach it concisely, then check me with one question.`)}
              className="min-h-[32px] max-w-[14rem] truncate px-2.5 rounded-full bg-white dark:bg-slate-800 border border-amber-200 dark:border-amber-500/30 text-slate-700 dark:text-slate-200 hover:border-[#FF9900] cursor-pointer disabled:opacity-50"
              title={`Drill weak spot: ${c}`}
            >
              {c}
            </button>
          ))}
          {crossAware.openHandoffs.length > 0 && (
            <button
              type="button"
              onClick={() => setIsMeshSheetOpen(true)}
              className="min-h-[32px] px-2.5 rounded-full bg-slate-900 dark:bg-[#FF9900] text-white dark:text-slate-950 font-semibold cursor-pointer whitespace-nowrap"
            >
              {crossAware.openHandoffs.length} open handoff{crossAware.openHandoffs.length === 1 ? "" : "s"}
            </button>
          )}
          <span className="text-slate-500 dark:text-slate-400 hidden sm:inline">Your other study agents' findings shape these answers.</span>
        </div>
      )}

      {/* COMPACT ADAPTIVE TELEMETRY + CMI-16 CLOUD READINESS CONTEXT BAR */}
      <div className={`${chatToolsHidden} bg-slate-50 dark:bg-slate-900/70 border-b border-slate-200 dark:border-slate-800 px-3.5 sm:px-5 py-2 flex-wrap items-center justify-between gap-2 text-[11px] shrink-0`}>
        <button
          type="button"
          onClick={() =>
            handleSendMessage(
              `Drill me on my weakest AWS ${readinessReport?.certTrack || "CLF-C02"} domain right now: ${readinessReport?.weakestDomain?.name || learnerTelemetry.weakestDomain.name}. Give me a concise mastery lesson and a tough checkpoint question.`,
              "archie"
            )
          }
          disabled={isLoading}
          className="flex items-center gap-1.5 text-slate-700 dark:text-slate-300 hover:text-[#FF9900] font-semibold truncate cursor-pointer disabled:opacity-50"
          title="Tap to drill your weakest domain"
        >
          <Target className="w-3.5 h-3.5 text-[#FF9900] shrink-0" />
          <span className="truncate">
            Gap: <strong className="font-bold">{readinessReport?.weakestPillar?.shortName || learnerTelemetry.weakestDomain.name}</strong>{" "}
            <span className="font-mono tabular-nums">
              ({readinessReport?.weakestPillar?.score ?? learnerTelemetry.weakestDomain.pct}%)
            </span>
          </span>
          <ArrowUpRight className="w-3 h-3 text-slate-400 shrink-0" />
        </button>

        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 min-w-0 font-mono text-[10px] font-bold text-slate-500 dark:text-slate-400">
          {readinessReport && (
            <button
              type="button"
              onClick={onOpenConfidenceHub}
              className="hover:text-[#FF9900] transition-colors cursor-pointer tabular-nums"
              title="Open Exam Passing Confidence Hub"
            >
              {readinessReport.forecastReady ? `Score ${readinessReport.scaledScore}/1000` : "Forecast calibrating"}
            </button>
          )}
          {readinessReport && readinessReport.dueFlashcardsCount > 0 && onNavigateToTab && (
            <button
              type="button"
              onClick={() => onNavigateToTab("flashcards")}
              className="text-amber-600 dark:text-amber-400 hover:underline cursor-pointer tabular-nums"
              title="Review overdue FSRS flashcards"
            >
              · {readinessReport.dueFlashcardsCount} Cards Due
            </button>
          )}
          {sessionStats.answered > 0 && (
            <span className="text-emerald-600 dark:text-emerald-400 tabular-nums">
              · {sessionStats.correct}/{sessionStats.answered} Checkpoints
            </span>
          )}
        </div>
      </div>

      {/* Floating XP Toast */}
      {earnedXPToast && (
        <div className="absolute top-28 right-4 z-40 bg-slate-900 border border-[#FF9900] text-white px-3.5 py-2 rounded-xl shadow-xl flex items-center gap-2.5 animate-fade-in">
          <div className="p-1 bg-[#FF9900] text-slate-950 rounded-full">
            <Zap className="w-3.5 h-3.5" />
          </div>
          <div>
            <div className="text-xs font-black text-amber-400">+{earnedXPToast.amount} XP</div>
            <div className="text-[10px] text-slate-300">{earnedXPToast.message}</div>
          </div>
        </div>
      )}

      {/* Reward Chest Alert */}
      {droppedCrate && (
        <div className="bg-gradient-to-r from-purple-950 via-indigo-950 to-slate-950 border-b border-purple-500/40 px-4 py-2.5 text-white flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <Gift className="w-4 h-4 text-amber-400 shrink-0" />
            <span className="text-xs font-bold truncate">
              Reward Chest: {droppedCrate.title}
            </span>
          </div>
          <button
            type="button"
            onClick={() => handleOpenDroppedCrate(droppedCrate)}
            className="px-3 py-1.5 bg-[#FF9900] text-slate-950 font-black text-xs rounded-lg shrink-0 cursor-pointer"
          >
            Open Chest
          </button>
        </div>
      )}

      {/* Opened Chest Modal */}
      {openedCrateReward && (
        <div className="absolute inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-amber-500/40 p-5 rounded-2xl max-w-sm w-full text-center space-y-4 shadow-2xl text-white relative">
            <button
              type="button"
              onClick={() => setOpenedCrateReward(null)}
              className="absolute top-3 right-3 text-slate-400 hover:text-white p-1"
            >
              <X className="w-4 h-4" />
            </button>
            <div className="w-12 h-12 bg-amber-500/20 text-[#FF9900] rounded-xl flex items-center justify-center mx-auto">
              <Trophy className="w-6 h-6" />
            </div>
            <h3 className="text-base font-black text-[#FF9900]">Reward Unlocked</h3>
            {openedCrateReward.rewards.map((r, i) => (
              <div key={i} className="bg-slate-950 p-3 rounded-xl border border-slate-800 text-left space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-white">
                    {r.icon} {r.name}
                  </span>
                  <span className="text-[10px] font-mono uppercase text-amber-400 font-bold">
                    {r.rarity}
                  </span>
                </div>
                <p className="text-[11px] text-slate-400">{r.description}</p>
              </div>
            ))}
            <button
              type="button"
              onClick={() => setOpenedCrateReward(null)}
              className="w-full py-2.5 bg-[#FF9900] text-slate-950 font-black text-xs rounded-xl cursor-pointer"
            >
              Collect Reward
            </button>
          </div>
        </div>
      )}

      {/* Explicit Socratic Professor Load / Connectivity Error State Indicator */}
      {loadError && (
        <div
          role="alert"
          data-testid="professor-load-error-indicator"
          className={`border-b px-3.5 sm:px-5 py-3 flex flex-wrap items-center justify-between gap-3 shrink-0 ${
            cloudLoadStatus === "error"
              ? "bg-rose-50 dark:bg-rose-950/60 border-rose-200 dark:border-rose-800/80 text-rose-900 dark:text-rose-100"
              : "bg-amber-50 dark:bg-amber-950/50 border-amber-200 dark:border-amber-800/80 text-amber-950 dark:text-amber-100"
          }`}
        >
          <div className="flex items-start gap-2.5 min-w-0 flex-1">
            {cloudLoadStatus === "error" ? (
              <WifiOff className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            )}
            <div className="min-w-0 space-y-0.5">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs font-black tracking-tight">{loadError.title}</span>
                <span
                  className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded uppercase ${
                    cloudLoadStatus === "error"
                      ? "bg-rose-200/70 dark:bg-rose-900/80 text-rose-800 dark:text-rose-200"
                      : "bg-amber-200/70 dark:bg-amber-900/80 text-amber-900 dark:text-amber-200"
                  }`}
                >
                  {loadError.source === "backend-api"
                    ? "Backend API"
                    : loadError.source === "cloud-history"
                    ? "Cloud Sync"
                    : loadError.source === "firestore"
                    ? "Firestore"
                    : "AI Stream"}
                </span>
                <span className="text-[10px] font-mono opacity-70">{loadError.timestamp}</span>
              </div>
              <p className="text-[11px] opacity-90 break-words leading-snug">{loadError.detail}</p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void loadProfessorCloudState()}
              disabled={cloudLoadStatus === "connecting"}
              className={`min-h-[34px] px-3 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 ${
                cloudLoadStatus === "error"
                  ? "bg-rose-600 hover:bg-rose-500 text-white"
                  : "bg-amber-500 hover:bg-amber-400 text-slate-950"
              }`}
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${cloudLoadStatus === "connecting" ? "animate-spin" : ""}`}
              />
              <span>Retry Connection</span>
            </button>
            <button
              type="button"
              onClick={() => setLoadError(null)}
              className="min-h-[34px] px-2.5 py-1 rounded-lg text-[11px] font-bold border border-current/20 hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Resume Active Cloud Session Banner */}
      {activeSessionDoc && (
        <div className="bg-amber-500/10 border-b border-amber-500/25 px-4 py-2 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <Play className="w-3.5 h-3.5 fill-amber-400 text-amber-400 shrink-0" />
            <p className="text-xs text-slate-700 dark:text-slate-200 truncate">
              Resume previous session ({activeSessionDoc.messages?.length || 0} messages)
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleDismissActiveSocraticSession}
              className="text-xs text-slate-500 hover:text-slate-900 dark:hover:text-white font-bold px-2 py-1 cursor-pointer"
            >
              Dismiss
            </button>
            <button
              type="button"
              onClick={handleResumeActiveSocraticSession}
              className="px-3 py-1 bg-[#FF9900] text-slate-950 font-black text-xs rounded-lg cursor-pointer"
            >
              Resume
            </button>
          </div>
        </div>
      )}

      {/* CONVERSATION STREAM */}
      <div ref={chatScrollRef} className="flex-1 overflow-y-auto px-3.5 sm:px-5 py-4 space-y-5 bg-slate-50/70 dark:bg-slate-950 touch-scroll">
        {messages.map((msg) => {
          // Read from the saved text, so older chats get the same layout and buttons.
          const quizOptions = msg.role === "model" && !msg.isStreaming ? quizFrom(msg.text, msg.quizAnswer) : [];
          const reply = msg.role === "model" ? readProfessorAnswer(msg.text, quizOptions.length > 0) : null;
          return (
          <div
            key={msg.id}
            className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}
          >
            <div
              className={`sm:max-w-[82%] flex gap-2.5 min-w-0 ${
                msg.role === "user" ? "flex-row-reverse max-w-[88%]" : "flex-row w-full"
              }`}
            >
              {/* Compact Avatar (hidden on phones, where the text needs the width) */}
              <div
                className={`hidden sm:flex w-7 h-7 rounded-lg items-center justify-center shrink-0 mt-0.5 ${
                  msg.role === "user"
                    ? "bg-slate-900 dark:bg-slate-800 text-white"
                    : "bg-[#FF9900]/15 text-[#FF9900] border border-[#FF9900]/30"
                }`}
              >
                {msg.role === "user" ? (
                  <span className="text-[9px] font-black">YOU</span>
                ) : (
                  <Bot className="w-4 h-4" />
                )}
              </div>

              <div className="space-y-2.5 min-w-0 flex-1">
                <div
                  className={`px-3.5 sm:px-4 py-3 rounded-2xl text-sm sm:text-[13px] leading-relaxed break-words ${
                    msg.role === "user"
                      ? "bg-slate-900 dark:bg-slate-800 text-white rounded-tr-xs"
                      : "bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100 rounded-tl-xs shadow-2xs"
                  }`}
                >
                  {msg.role === "user" ? (
                    <span className="whitespace-pre-wrap font-medium">{msg.text}</span>
                  ) : msg.isStreaming && !msg.text ? (
                    <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400 text-xs font-medium py-0.5">
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-[#FF9900]" />
                      <span>Professor Cloud is thinking...</span>
                    </div>
                  ) : (
                    <ProfessorReply answer={reply!} streaming={msg.isStreaming} />
                  )}
                </div>

                {/* Audio + Copy Action Bar */}
                {msg.role === "model" && !msg.isStreaming && msg.text && (
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handlePlaySpeech(msg.id, msg.text)}
                      disabled={loadingMessageId === msg.id}
                      className={`min-h-[40px] sm:min-h-0 text-[11px] font-bold px-2.5 py-1 rounded-lg flex items-center gap-1.5 cursor-pointer border transition-colors ${
                        playingMessageId === msg.id
                          ? "bg-[#FF9900] text-slate-950 border-[#FF9900]"
                          : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-[#FF9900]/50"
                      }`}
                    >
                      {loadingMessageId === msg.id ? (
                        <Loader2 className="w-3 h-3 animate-spin text-[#FF9900]" />
                      ) : playingMessageId === msg.id ? (
                        <VolumeX className="w-3 h-3" />
                      ) : (
                        <Volume2 className="w-3 h-3" />
                      )}
                      <span>{playingMessageId === msg.id ? "Stop" : "Listen"}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleCopyMessage(msg.id, msg.text)}
                      className="min-h-[40px] sm:min-h-0 text-[11px] font-bold px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-800 hover:text-slate-900 dark:hover:text-white flex items-center gap-1 cursor-pointer"
                    >
                      {copiedMsgId === msg.id ? (
                        <>
                          <Check className="w-3 h-3 text-emerald-500" />
                          <span className="text-emerald-500">Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" />
                          <span>Copy</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => handleMintFlashcardFromMessage(msg.id, msg.text)}
                      className={`min-h-[40px] sm:min-h-0 text-[11px] font-bold px-2.5 py-1 rounded-lg border flex items-center gap-1 cursor-pointer transition-colors ${
                        mintedMsgIds[msg.id]
                          ? "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800"
                          : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-[#FF9900]/60"
                      }`}
                      title="Save takeaway directly to FSRS Flashcards Deck"
                    >
                      {mintedMsgIds[msg.id] ? (
                        <>
                          <Check className="w-3 h-3" />
                          <span>Saved to Deck</span>
                        </>
                      ) : (
                        <>
                          <BookmarkPlus className="w-3 h-3 text-[#FF9900]" />
                          <span>Mint Flashcard</span>
                        </>
                      )}
                    </button>
                  </div>
                )}

                {/* INTERACTIVE CHECKPOINT QUIZ */}
                {quizOptions.length > 0 && (
                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-5 rounded-2xl space-y-3.5 shadow-xs">
                    <div className="flex items-center justify-between gap-3 text-xs font-bold uppercase tracking-wider">
                      <span className="flex items-center gap-2 text-amber-700 dark:text-[#FF9900]">
                        <span className="w-7 h-7 rounded-lg bg-amber-100 dark:bg-amber-500/15 flex items-center justify-center shrink-0">
                          <Flame className="w-4 h-4" />
                        </span>
                        Active Recall Check
                      </span>
                      <span className="px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-500/30 tabular-nums">
                        +50 XP
                      </span>
                    </div>

                    <div className="grid grid-cols-1 gap-2">
                      {quizOptions.map((opt, optIdx) => {
                        const isSelected = msg.userSelectedAnswer === opt.key;
                        const isAnswerCorrect = opt.key === msg.quizAnswer;
                        const showResult = !!msg.userSelectedAnswer;

                        let buttonStyle =
                          "bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 hover:border-[#FF9900] hover:bg-amber-50/60 dark:hover:bg-amber-500/5 active:scale-[0.99]";
                        let chipStyle =
                          "bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300";
                        if (showResult) {
                          if (isAnswerCorrect) {
                            buttonStyle = "bg-emerald-50 dark:bg-emerald-950/60 border-emerald-500 text-emerald-900 dark:text-emerald-100 font-semibold";
                            chipStyle = "bg-emerald-500 border-emerald-500 text-white";
                          } else if (isSelected) {
                            buttonStyle = "bg-rose-50 dark:bg-rose-950/60 border-rose-500 text-rose-900 dark:text-rose-100 font-semibold";
                            chipStyle = "bg-rose-500 border-rose-500 text-white";
                          } else {
                            buttonStyle = "bg-slate-50 dark:bg-slate-950/40 border-slate-200 dark:border-slate-900 text-slate-400 dark:text-slate-500 opacity-60";
                          }
                        }

                        return (
                          <button
                            key={`${msg.id}-${opt.key}-${optIdx}`}
                            type="button"
                            disabled={showResult}
                            onClick={() => handleSelectQuizOption(msg.id, opt.key)}
                            className={`w-full min-h-[48px] text-left px-3.5 py-3 rounded-xl border-2 text-sm font-medium transition-all flex items-center gap-3 ${buttonStyle} ${
                              !showResult && "cursor-pointer"
                            }`}
                          >
                            <span className={`w-7 h-7 rounded-lg text-xs font-bold flex items-center justify-center shrink-0 border transition-colors ${chipStyle}`}>
                              {opt.key}
                            </span>
                            <span className="leading-snug flex-1 min-w-0 break-words">{opt.text}</span>
                            {showResult && isAnswerCorrect && <CheckCircle className="w-5 h-5 text-emerald-500 shrink-0" />}
                            {showResult && isSelected && !isAnswerCorrect && <AlertCircle className="w-5 h-5 text-rose-500 shrink-0" />}
                          </button>
                        );
                      })}
                    </div>

                    {msg.userSelectedAnswer && (
                      <div
                        className={`p-3.5 rounded-xl text-sm flex flex-wrap items-center justify-between gap-x-3 gap-y-2 ${
                          msg.quizCorrect
                            ? "bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 text-emerald-800 dark:text-emerald-300"
                            : "bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 text-rose-800 dark:text-rose-300"
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          {msg.quizCorrect ? (
                            <CheckCircle className="w-4 h-4 text-emerald-400 shrink-0" />
                          ) : (
                            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                          )}
                          <span className="font-semibold">
                            {msg.quizCorrect
                              ? "Correct! +50 XP earned."
                              : `Answer is ${msg.quizAnswer}.`}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            handleSendMessage(
                              `Explain concisely why ${msg.quizAnswer} is right and why the other options are AWS CLF-C02 distractors.`
                            )
                          }
                          disabled={isLoading}
                          className="min-h-[44px] px-3 -my-1 text-xs font-bold underline underline-offset-2 hover:opacity-80 shrink-0 cursor-pointer disabled:opacity-50"
                        >
                          Why?
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
          );
        })}

        {/* ZERO-STATE STUDY STARTERS & SWARM GALLERY */}
        {(isZeroState || showStarterDrawer) && (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-4 shadow-2xs">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Compass className="w-4 h-4 text-[#FF9900]" />
                <h4 className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-slate-100">
                  High-Yield Study Starters
                </h4>
              </div>
              {showStarterDrawer && (
                <button
                  type="button"
                  onClick={() => setShowStarterDrawer(false)}
                  className="text-xs text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                >
                  Hide
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {QUICK_STARTERS.map((starter) => (
                <button
                  key={starter.id}
                  type="button"
                  disabled={isLoading}
                  onClick={() => handleSendMessage(starter.prompt, undefined, starter.mode)}
                  className="text-left p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 hover:border-[#FF9900] transition-all cursor-pointer group"
                >
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#FF9900] font-mono">
                    {starter.tag}
                  </span>
                  <div className="text-xs font-bold text-slate-900 dark:text-white mt-0.5 group-hover:text-[#FF9900] transition-colors">
                    {starter.title}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    {starter.subtitle}
                  </div>
                </button>
              ))}
            </div>

            <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 font-mono mb-2 flex items-center gap-1.5">
                <Cpu className="w-3 h-3 text-[#FF9900]" />
                Co-Teach with Specialist Agents
              </div>
              <div className="flex flex-wrap gap-1.5">
                {SWARM_SPECIALISTS.map((agent) => (
                  <button
                    key={agent.name}
                    type="button"
                    disabled={isLoading}
                    onClick={() =>
                      handleSendMessage(
                        `@${agent.name} (${agent.role}): Give me your #1 AWS CLF-C02 exam rule in ${agent.badge} and test me on it.`,
                        agent.name
                      )
                    }
                    className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-[#FF9900] hover:text-slate-950 transition-colors cursor-pointer"
                  >
                    @{agent.name} · {agent.badge}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {apiError && (
          <div className="bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 p-3.5 rounded-xl text-xs flex items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0">
              <AlertCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <div className="font-bold">Connection Notice</div>
                <p className="text-rose-700 dark:text-rose-300 mt-0.5 break-words">{apiError}</p>
              </div>
            </div>
            {lastAttemptRef.current && (
              <button
                type="button"
                disabled={isLoading}
                onClick={() => {
                  const attempt = lastAttemptRef.current;
                  if (attempt) {
                    handleSendMessage(attempt.text, attempt.summonedAgent, attempt.mode);
                  }
                }}
                className="shrink-0 min-h-[38px] px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Retry</span>
              </button>
            )}
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* SMART COMPOSER + FOLLOW-UP BAR */}
      <div className="bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 px-3.5 sm:px-5 py-3 space-y-2.5 shrink-0">
        {showFollowUpChips && (
          <div role="group" aria-label="Follow-up ideas" className="grid grid-cols-4 gap-1.5 sm:flex sm:items-center">
            <button
              type="button"
              onClick={() => setShowStarterDrawer((v) => !v)}
              className="min-h-[44px] sm:min-h-0 justify-center leading-tight px-1 sm:px-2.5 py-1 rounded-lg text-[11px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 flex items-center gap-1 cursor-pointer"
            >
              <Sparkles className="hidden sm:block w-3 h-3 text-[#FF9900]" />
              <span>Topics</span>
              {showStarterDrawer ? <ChevronDown className="w-3 h-3" /> : <ChevronUp className="w-3 h-3" />}
            </button>

            {[
              { label: "Explain simpler", prompt: "Explain that concept in simpler everyday terms with a quick analogy." },
              { label: "Harder question", prompt: "Give me a harder CLF-C02 scenario question on this exact topic." },
              { label: "Exam traps", prompt: "What sneaky distractor keywords does AWS use on the exam for this topic?" },
            ].map((chip) => (
              <button
                key={chip.label}
                type="button"
                onClick={() => handleSendMessage(chip.prompt)}
                className="min-h-[44px] sm:min-h-0 leading-tight px-1 sm:px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:border-[#FF9900] transition-colors cursor-pointer"
              >
                {chip.label}
              </button>
            ))}
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSendMessage(inputText);
          }}
          className="flex items-center gap-2"
        >
          {micSupported && (
            <button
              type="button"
              onClick={toggleMicInput}
              disabled={isLoading}
              className={`min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center transition-all cursor-pointer border shrink-0 ${
                isListeningMic
                  ? "bg-rose-500 text-white border-rose-500 animate-pulse"
                  : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:text-[#FF9900]"
              }`}
              title={isListeningMic ? "Stop listening" : "Speak question hands-free"}
            >
              {isListeningMic ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            </button>
          )}

          <input
            id="professor-chat-input"
            type="text"
            disabled={isLoading}
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            placeholder={
              isListeningMic
                ? "Listening... speak your AWS question"
                : `Ask Professor Cloud (${MODE_META[activeMode].shortLabel})...`
            }
            className="flex-1 min-w-0 min-h-[44px] px-3.5 py-2 border border-slate-200 dark:border-slate-700 text-sm sm:text-xs rounded-xl focus:outline-none focus:ring-2 focus:ring-[#FF9900] bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 disabled:opacity-60 font-medium"
          />

          {isLoading ? (
            <button
              type="button"
              onClick={handleStopStreaming}
              className="min-h-[44px] px-3.5 bg-rose-600 hover:bg-rose-500 text-white text-xs font-black rounded-xl shrink-0 flex items-center gap-1.5 cursor-pointer shadow-xs"
              title="Stop streaming"
            >
              <Square className="w-3.5 h-3.5 fill-current" />
              <span className="hidden sm:inline">Stop</span>
            </button>
          ) : (
            <button
              type="submit"
              id="professor-chat-submit-btn"
              disabled={!inputText.trim()}
              className="min-h-[44px] px-4 bg-[#FF9900] hover:bg-amber-500 text-slate-950 text-xs font-black rounded-xl shrink-0 flex items-center gap-1.5 transition-all disabled:opacity-40 cursor-pointer shadow-xs"
            >
              <span className="hidden sm:inline">Send</span>
              <Send className="w-4 h-4" />
            </button>
          )}
        </form>
      </div>
    </div>
  );
};
