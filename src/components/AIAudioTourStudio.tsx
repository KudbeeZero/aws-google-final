import React, { useState, useRef, useEffect, useMemo } from "react";
import {
  Headphones,
  Play,
  Pause,
  Sparkles,
  Radio,
  Compass,
  Mic,
  MicOff,
  Loader2,
  X,
  ArrowRight,
  DownloadCloud,
  CheckCircle2,
  Volume2,
  CloudRain,
  Waves,
  Brain,
  AlertCircle,
  RotateCcw,
  RotateCw,
  SkipBack,
  SkipForward,
  Pin,
  Trash2,
  ListPlus,
  FileDown,
  Users,
  Search,
  Moon,
  ChevronUp,
  ChevronDown,
  LocateFixed,
} from "lucide-react";
import {
  useAudioLesson,
  TOUR_STOPS,
  TourStop,
  AudioLessonItem,
  podcastShowCover,
  tourGuideCover,
} from "../contexts/AudioLessonContext";
import { useAgentWorkforce, inferPillarFromDomainOrTopic } from "../contexts/AgentWorkforceContext";
import { SavedPodcastEpisode } from "../services/audioCacheService";
import { AmbientSoundscapeMode } from "../services/ambientAudioService";
import { ProfessorDrillIntent } from "../types/studyLoop";
import { auth } from "../lib/firebase";
import { triggerHaptic } from "../utils/haptics";

interface AIAudioTourStudioProps {
  isOpen: boolean;
  onClose: () => void;
  onNavigateToTab: (tabKey: string) => void;
  onOpenConfidenceHub: () => void;
  onLaunchProfessorDrill?: (intent: Omit<ProfessorDrillIntent, "id" | "createdAt">) => void;
}

const PODCAST_PRESETS = [
  {
    id: "pod-shared-resp",
    tag: "Domain 1 & 2",
    title: "Shared Responsibility & Security Showdown",
    topic:
      "AWS Shared Responsibility Model (EC2 vs RDS vs S3), IAM Least Privilege, and WAF vs Shield vs GuardDuty exam traps",
  },
  {
    id: "pod-s3-pricing",
    tag: "Domain 3 & 4",
    title: "S3 Storage Tiers & Cloud FinOps Playbook",
    topic:
      "S3 Standard vs Intelligent-Tiering vs Glacier Deep Archive, plus AWS Budgets vs Cost Explorer and EC2 Savings Plans",
  },
  {
    id: "pod-global-ha",
    tag: "Domain 1 & 3",
    title: "Global Infrastructure, Multi-AZ & Serverless",
    topic:
      "AWS Regions, Availability Zones, CloudFront Edge Locations, RTO vs RPO, and EC2 vs AWS Lambda serverless scaling",
  },
  {
    id: "pod-exam-cram",
    tag: "Full Exam",
    title: "60-Second High-Yield CLF-C02 Rapid Cram",
    topic:
      "The top 8 highest-yield AWS CLF-C02 exam service distinctions and keyword shortcuts every candidate must memorize",
  },
];

const AMBIENT_OPTIONS: Array<{ id: AmbientSoundscapeMode; label: string; icon: React.ReactNode }> = [
  { id: "off", label: "Off", icon: <Volume2 className="w-3.5 h-3.5" /> },
  { id: "rain", label: "Soft Rain", icon: <CloudRain className="w-3.5 h-3.5" /> },
  { id: "focus", label: "Deep Focus", icon: <Waves className="w-3.5 h-3.5" /> },
  { id: "alpha", label: "Alpha Wave", icon: <Brain className="w-3.5 h-3.5" /> },
];

const SPEED_OPTIONS = [0.85, 1.0, 1.25, 1.5, 1.75];

function formatClock(seconds: number): string {
  if (!isFinite(seconds) || seconds < 0) return "0:00";
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s < 10 ? "0" : ""}${s}`;
}

export const AIAudioTourStudio: React.FC<AIAudioTourStudioProps> = ({
  isOpen,
  onClose,
  onLaunchProfessorDrill,
}) => {
  const {
    currentLesson,
    queue,
    queueIndex,
    isPlaying,
    isLoading,
    currentTime,
    duration,
    audioSource,
    playbackRate,
    pitch,
    autoPlayNext,
    ambientMode,
    ambientVolume,
    sleepTimerMinutes,
    sleepSecondsRemaining,
    savedEpisodes,
    transcriptSegments,
    activeSegmentIndex,
    tourState,
    playLesson,
    playQueue,
    enqueueLesson,
    playNextLesson,
    removeFromQueue,
    reorderQueue,
    saveAndPlayPodcastEpisode,
    playSavedEpisode,
    togglePinEpisode,
    deleteEpisode,
    togglePlayPause,
    seekTo,
    seekToSegment,
    skipBy,
    skipNext,
    skipPrev,
    setPlaybackRate,
    setPitch,
    setAutoPlayNext,
    setAmbientMode,
    setAmbientVolume,
    setSleepTimerMinutes,
    precacheLessons,
    startSpotlightTour,
    jumpToTourStop,
  } = useAudioLesson();

  const { dispatchStudyEvent, consultCouncil, isConsulting } = useAgentWorkforce();

  // Desktop uses 2-column (Now Playing left, tabs right); mobile switches across 4 clean tabs
  const [rightTab, setRightTab] = useState<"podcasts" | "tour" | "voice_ask">("podcasts");
  const [mobileView, setMobileView] = useState<"now_playing" | "podcasts" | "tour" | "voice_ask">("podcasts");

  // Podcast Producer & Library Filter State
  const [customTopic, setCustomTopic] = useState("");
  const [lengthPreset, setLengthPreset] = useState<"brief" | "deep">("brief");
  const [podcastLoading, setPodcastLoading] = useState(false);
  const [podcastStage, setPodcastStage] = useState<string | null>(null);
  const [podcastError, setPodcastError] = useState<string | null>(null);
  const [podcastSuccessNote, setPodcastSuccessNote] = useState<string | null>(null);
  const [lastPodcastRequest, setLastPodcastRequest] = useState<{
    topic: string;
    title?: string;
    tag?: string;
  } | null>(null);
  const [episodeSearch, setEpisodeSearch] = useState("");
  const [episodeFilter, setEpisodeFilter] = useState<"all" | "pinned" | "unfinished">("all");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [councilNote, setCouncilNote] = useState<{ title: string; answer: string } | null>(null);

  // Artwork fallback state
  const [artworkError, setArtworkError] = useState(false);

  // Transcript auto-scroll vs manual pause state
  const transcriptContainerRef = useRef<HTMLDivElement | null>(null);
  const activeSegmentElRef = useRef<HTMLButtonElement | null>(null);
  const [manualScrollPaused, setManualScrollPaused] = useState(false);
  const programmaticScrollRef = useRef(false);

  // Voice Ask State
  const [isRecording, setIsRecording] = useState(false);
  const [voiceAskBusy, setVoiceAskBusy] = useState(false);
  const [voiceTranscript, setVoiceTranscript] = useState<string | null>(null);
  const [voiceAnswer, setVoiceAnswer] = useState<string | null>(null);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);

  // If Spotlight Tour was expanded into the Studio, show Tour tab automatically
  useEffect(() => {
    if (isOpen && tourState.active) {
      setRightTab("tour");
      setMobileView("now_playing");
    }
  }, [isOpen, tourState.active]);

  // Reset artwork error on track change
  useEffect(() => {
    setArtworkError(false);
    setManualScrollPaused(false);
  }, [currentLesson?.id]);

  // Smoothly center active transcript segment inside container when auto-follow is active
  useEffect(() => {
    if (manualScrollPaused) return;
    const container = transcriptContainerRef.current;
    const activeEl = activeSegmentElRef.current;
    if (!container || !activeEl) return;

    const targetTop =
      activeEl.offsetTop - container.offsetTop - container.clientHeight * 0.32;
    programmaticScrollRef.current = true;
    container.scrollTo({
      top: Math.max(0, targetTop),
      behavior: "smooth",
    });
    const timer = window.setTimeout(() => {
      programmaticScrollRef.current = false;
    }, 350);
    return () => window.clearTimeout(timer);
  }, [activeSegmentIndex, manualScrollPaused]);

  const filteredEpisodes = useMemo(() => {
    return savedEpisodes.filter((ep) => {
      if (episodeFilter === "pinned" && !ep.isPinned) return false;
      if (episodeFilter === "unfinished" && ep.completed) return false;
      if (!episodeSearch.trim()) return true;
      const q = episodeSearch.toLowerCase();
      return (
        ep.title.toLowerCase().includes(q) ||
        ep.topic.toLowerCase().includes(q) ||
        (ep.tag || "").toLowerCase().includes(q)
      );
    });
  }, [savedEpisodes, episodeFilter, episodeSearch]);

  if (!isOpen) return null;

  const tourAudioItems: AudioLessonItem[] = TOUR_STOPS.map((stop) => ({
    id: stop.id,
    title: `${stop.step}. ${stop.title}`,
    module: "Interactive Spotlight Tour",
    subtitle: stop.subtitle,
    text: stop.script,
    artworkSrc: tourGuideCover,
  }));

  const activeArtSrc =
    currentLesson?.artworkSrc ||
    (rightTab === "tour" || mobileView === "tour" ? tourGuideCover : podcastShowCover);

  const remainingSeconds = Math.max(0, (duration || 0) - (currentTime || 0));

  const cycleSpeed = () => {
    triggerHaptic("light");
    const idx = SPEED_OPTIONS.findIndex((s) => Math.abs(s - playbackRate) < 0.05);
    setPlaybackRate(SPEED_OPTIONS[(idx + 1) % SPEED_OPTIONS.length]);
  };

  const handleTranscriptScroll = () => {
    if (programmaticScrollRef.current) return;
    if (isPlaying) {
      setManualScrollPaused(true);
    }
  };

  const formatProducerError = (raw: any): string => {
    const str = typeof raw === "string" ? raw : raw?.message || "";
    if (!str) return "Could not synthesize podcast audio right now. Tap Retry to try again.";
    try {
      const trimmed = str.trim();
      if (trimmed.startsWith("{")) {
        const parsed = JSON.parse(trimmed);
        const msg = parsed?.error?.message || parsed?.message;
        if (typeof msg === "string" && msg.trim()) {
          return msg.trim();
        }
      }
    } catch {
      // use raw string
    }
    return str;
  };

  const handleGeneratePodcast = async (topic: string, title?: string, tag?: string) => {
    const cleanTopic = topic.trim();
    if (!cleanTopic || podcastLoading) return;
    triggerHaptic("medium");
    setPodcastLoading(true);
    setPodcastError(null);
    setPodcastSuccessNote(null);
    setLastPodcastRequest({ topic: cleanTopic, title, tag });
    setPodcastStage(
      lengthPreset === "deep"
        ? "Scripting Alex & Maya Deep Dive (~2m)..."
        : "Scripting Alex & Maya Brief (~60s)..."
    );

    const stageTimer = window.setTimeout(() => {
      setPodcastStage("Synthesizing Gemini 3.8 multi-speaker studio audio...");
    }, 3200);

    try {
      const token = await auth.currentUser?.getIdToken().catch(() => undefined);
      const response = await fetch("/api/audio/podcast", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          topic: cleanTopic,
          title,
          lengthPreset,
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || data.error) {
        throw new Error(formatProducerError(data.error || "Failed to generate podcast episode."));
      }

      const rawTurns = Array.isArray(data.turns) ? data.turns : [];
      const timedTurns = rawTurns.map((t: any, idx: number) => ({
        speaker: t.speaker === "Maya" ? ("Maya" as const) : ("Alex" as const),
        text: String(t.text || ""),
        startRatio:
          typeof t.startRatio === "number" ? t.startRatio : idx / Math.max(1, rawTurns.length),
        endRatio:
          typeof t.endRatio === "number" ? t.endRatio : (idx + 1) / Math.max(1, rawTurns.length),
      }));

      if (!data.audioBase64) {
        throw new Error("Audio engine returned an empty clip. Tap Retry to synthesize again.");
      }

      setPodcastStage("Saving offline to IndexedDB & syncing cloud...");

      const ep = await saveAndPlayPodcastEpisode({
        title: data.title || title || cleanTopic.slice(0, 72),
        topic: cleanTopic,
        pillar: data.pillar || inferPillarFromDomainOrTopic(undefined, cleanTopic),
        tag: tag || (lengthPreset === "deep" ? "Deep Dive" : "Briefing"),
        lengthPreset: data.lengthPreset === "deep" ? "deep" : lengthPreset,
        turns: timedTurns,
        audioBase64: data.audioBase64,
        mimeType: data.mimeType || "audio/wav",
        durationSeconds: typeof data.durationSeconds === "number" ? data.durationSeconds : undefined,
        engine: typeof data.engine === "string" ? data.engine : undefined,
      });

      dispatchStudyEvent({
        sourceTab: "audio-studio",
        pillar: ep.pillar as any,
        topic: ep.title,
        outcome: "audio",
      });

      setPodcastSuccessNote(
        `Produced "${ep.title}" (${formatClock(ep.durationSeconds)}) · Saved offline${
          auth.currentUser ? " + synced to Firestore" : ""
        }`
      );
      setCustomTopic("");
      setMobileView("now_playing");
    } catch (err: any) {
      setPodcastError(formatProducerError(err));
    } finally {
      window.clearTimeout(stageTimer);
      setPodcastLoading(false);
      setPodcastStage(null);
    }
  };

  const handleExportMarkdown = (ep: SavedPodcastEpisode) => {
    triggerHaptic("light");
    const lines = [
      `# ${ep.title}`,
      ``,
      `- **Topic:** ${ep.topic}`,
      `- **Format:** ${ep.lengthPreset === "deep" ? "Deep Dive (~2m)" : "Briefing (~60s)"}`,
      `- **Created:** ${new Date(ep.createdAt).toLocaleString()}`,
      ``,
      `## Transcript`,
      ``,
      ...(ep.turns.length > 0
        ? ep.turns.map((t) => `**${t.speaker}:** ${t.text}\n`)
        : [ep.topic]),
    ].join("\n");

    const blob = new Blob([lines], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${ep.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 48)}.md`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleConsultCouncilForEpisode = async (ep: SavedPodcastEpisode) => {
    triggerHaptic("medium");
    const res = await consultCouncil(
      `Episode review: "${ep.title}". Give me the #1 CLF-C02 exam trap and how to avoid it on: ${ep.topic}`
    );
    setCouncilNote({
      title: `${ep.title} · Council Takeaway`,
      answer: res.councilAnswer,
    });
  };

  const toQueueLesson = (ep: SavedPodcastEpisode): AudioLessonItem => ({
    id: ep.id,
    episodeId: ep.id,
    title: ep.title,
    module: "Dual-Host AI Podcast (Alex & Maya)",
    subtitle: ep.topic,
    text: ep.turns.map((t) => `${t.speaker}: ${t.text}`).join(" ") || ep.topic,
    turns: ep.turns,
    artworkSrc: podcastShowCover,
    lengthPreset: ep.lengthPreset,
    pillar: ep.pillar,
    tag: ep.tag,
  });

  const handleDownloadTourOffline = async () => {
    triggerHaptic("medium");
    await precacheLessons(tourAudioItems, "Interactive Spotlight Tour");
  };

  const handlePlayTourStopInStudio = (stop: TourStop, index: number, launchSpotlight: boolean) => {
    if (launchSpotlight) {
      jumpToTourStop(index);
      return;
    }
    triggerHaptic("light");
    playLesson(
      {
        id: stop.id,
        title: `${stop.step}. ${stop.title}`,
        module: "Interactive Spotlight Tour",
        subtitle: stop.subtitle,
        text: stop.script,
        artworkSrc: tourGuideCover,
      },
      { toggleIfSame: true }
    );
  };

  const startVoiceRecording = async () => {
    setVoiceError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported("audio/webm")
        ? "audio/webm"
        : MediaRecorder.isTypeSupported("audio/mp4")
        ? "audio/mp4"
        : "";
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      audioChunksRef.current = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const recordedBlob = new Blob(audioChunksRef.current, { type: recorder.mimeType || "audio/webm" });
        await processRecordedVoiceQuery(recordedBlob);
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
      triggerHaptic("medium");
    } catch {
      setVoiceError("Microphone access was denied or is unavailable in this browser.");
    }
  };

  const stopVoiceRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      mediaRecorderRef.current.stop();
    }
    setIsRecording(false);
  };

  const processRecordedVoiceQuery = async (blob: Blob) => {
    setVoiceAskBusy(true);
    setVoiceError(null);
    try {
      const base64: string = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => {
          const str = String(reader.result || "");
          resolve(str.includes(",") ? str.split(",")[1] : str);
        };
        reader.onerror = reject;
        reader.readAsDataURL(blob);
      });

      const transcribeRes = await fetch("/api/audio/transcribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ audioBase64: base64, mimeType: blob.type || "audio/webm" }),
      });
      const transData = await transcribeRes.json();
      if (!transcribeRes.ok || transData.error) {
        throw new Error(transData.error || "Transcription failed.");
      }

      const spokenQuery = transData.text;
      if (!spokenQuery) {
        throw new Error("We didn't catch clear speech. Try holding the mic closer and speaking again.");
      }
      setVoiceTranscript(spokenQuery);

      const chatRes = await fetch("/api/gemini/professor-chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          aiModelMode: "fast",
          systemInstruction:
            "You are Professor Cloud in Voice Tour Coach mode for AWS CLF-C02. Answer in 3-4 crisp, natural spoken sentences with zero markdown symbols, giving one clear analogy and one exam keyword tip.",
          contents: [{ role: "user", parts: [{ text: spokenQuery }] }],
        }),
      });
      const chatData = await chatRes.json();
      if (!chatRes.ok || chatData.error) {
        throw new Error(chatData.error || "Professor Cloud could not respond right now.");
      }

      const answer = (chatData.text || "").trim();
      setVoiceAnswer(answer);
      await playLesson({
        id: `voice-ask-${Date.now()}`,
        title: spokenQuery.slice(0, 56),
        module: "Voice Coach Answer",
        text: answer,
        artworkSrc: podcastShowCover,
      });
      dispatchStudyEvent({
        sourceTab: "audio-studio",
        pillar: inferPillarFromDomainOrTopic(undefined, spokenQuery),
        topic: spokenQuery.slice(0, 72),
        outcome: "audio",
      });
    } catch (err: any) {
      let msg = String(err?.message || "Voice coaching failed.");
      const jsonStart = msg.indexOf("{");
      if (jsonStart >= 0) {
        try {
          const parsed = JSON.parse(msg.slice(jsonStart));
          const nested = parsed?.error || parsed;
          if (typeof nested?.message === "string" && nested.message.trim()) {
            msg = nested.message.trim();
          }
        } catch {}
      }
      setVoiceError(msg.length > 200 ? `${msg.slice(0, 197)}...` : msg);
    } finally {
      setVoiceAskBusy(false);
    }
  };

  const engineStatusLabel =
    audioSource === "gemini-podcast"
      ? "Dual-Host Podcast"
      : audioSource === "indexeddb-cache"
      ? "Offline Audio Vault"
      : audioSource === "elevenlabs-api"
      ? "ElevenLabs HD"
      : audioSource === "browser-fallback"
      ? "Device Voice"
      : "Gemini 3.8 Neural";

  const renderNowPlayingStage = () => (
    <div className="flex flex-col h-full bg-[#0B0F19] text-white rounded-2xl border border-white/10 overflow-hidden">
      {/* Cover + Title + Transport */}
      <div className="p-4 sm:p-5 space-y-4 border-b border-white/10 bg-gradient-to-b from-slate-900/90 to-[#0B0F19]">
        <div className="flex items-center gap-4">
          <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl overflow-hidden bg-slate-900 border border-white/15 shadow-lg shrink-0 flex items-center justify-center">
            {!artworkError ? (
              <img
                src={activeArtSrc}
                alt={currentLesson?.title || "CloudMaster Studio Cover"}
                referrerPolicy="no-referrer"
                onError={() => setArtworkError(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <Headphones className="w-8 h-8 text-[#FF9900]" />
            )}
          </div>

          <div className="min-w-0 flex-1 space-y-1">
            <div className="text-[11px] font-medium text-amber-400 truncate">
              {currentLesson ? currentLesson.module : "Apple-Grade Spatial Audio"} · {engineStatusLabel}
            </div>
            <h3 className="text-base sm:text-lg font-bold tracking-tight text-white leading-snug line-clamp-2">
              {currentLesson?.title || "Select an Episode or Launch the Tour"}
            </h3>
            {currentLesson?.subtitle && (
              <p className="text-xs text-slate-400 truncate">{currentLesson.subtitle}</p>
            )}
          </div>
        </div>

        {/* Scrubber + Tabular Elapsed / Negative Remaining Clocks */}
        <div className="space-y-1.5">
          <input
            type="range"
            min={0}
            max={Math.max(1, duration || 1)}
            step={0.5}
            value={Math.min(currentTime, duration || 1)}
            onChange={(e) => seekTo(Number(e.target.value))}
            disabled={!currentLesson}
            className="w-full accent-[#FF9900] cursor-pointer disabled:opacity-40"
            aria-label="Audio playback scrubber"
          />
          <div className="flex items-center justify-between text-[11px] text-slate-400 tabular-nums">
            <span>{formatClock(currentTime)}</span>
            <span>-{formatClock(remainingSeconds)}</span>
          </div>
        </div>

        {/* Primary Transport Deck (44x44 / 48x48 Touch Targets) */}
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={cycleSpeed}
            className="min-h-[44px] min-w-[50px] px-2.5 rounded-xl bg-white/8 hover:bg-white/14 text-xs font-bold text-slate-200 tabular-nums cursor-pointer"
            title="Cycle playback speed"
          >
            {playbackRate}x
          </button>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={skipPrev}
              disabled={!currentLesson || (queueIndex === 0 && currentTime < 3)}
              className="min-w-[44px] min-h-[44px] rounded-xl bg-white/6 hover:bg-white/12 disabled:opacity-30 flex items-center justify-center cursor-pointer"
              aria-label="Previous track"
            >
              <SkipBack className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => skipBy(-15)}
              disabled={!currentLesson}
              className="min-w-[44px] min-h-[44px] rounded-xl bg-white/6 hover:bg-white/12 disabled:opacity-30 flex flex-col items-center justify-center cursor-pointer"
              aria-label="Rewind 15 seconds"
            >
              <RotateCcw className="w-4 h-4" />
              <span className="text-[9px] font-bold leading-none mt-0.5 tabular-nums">15</span>
            </button>
            <button
              type="button"
              onClick={togglePlayPause}
              disabled={!currentLesson}
              className="w-12 h-12 rounded-2xl bg-[#FF9900] hover:bg-amber-400 disabled:opacity-40 text-slate-950 flex items-center justify-center shadow-lg cursor-pointer"
              aria-label={isPlaying ? "Pause audio" : "Play audio"}
            >
              {isLoading ? (
                <Loader2 className="w-5 h-5 animate-spin" />
              ) : isPlaying ? (
                <Pause className="w-5 h-5 fill-current" />
              ) : (
                <Play className="w-5 h-5 fill-current ml-0.5" />
              )}
            </button>
            <button
              type="button"
              onClick={() => skipBy(30)}
              disabled={!currentLesson}
              className="min-w-[44px] min-h-[44px] rounded-xl bg-white/6 hover:bg-white/12 disabled:opacity-30 flex flex-col items-center justify-center cursor-pointer"
              aria-label="Forward 30 seconds"
            >
              <RotateCw className="w-4 h-4" />
              <span className="text-[9px] font-bold leading-none mt-0.5 tabular-nums">30</span>
            </button>
            <button
              type="button"
              onClick={skipNext}
              disabled={!currentLesson || queueIndex >= queue.length - 1}
              className="min-w-[44px] min-h-[44px] rounded-xl bg-white/6 hover:bg-white/12 disabled:opacity-30 flex items-center justify-center cursor-pointer"
              aria-label="Next track"
            >
              <SkipForward className="w-4 h-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              const order: Array<number | null> = [null, 10, 20, 30];
              const idx = order.indexOf(sleepTimerMinutes);
              setSleepTimerMinutes(order[(idx + 1) % order.length]);
            }}
            className={`min-h-[44px] min-w-[50px] px-2.5 rounded-xl text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer tabular-nums ${
              sleepTimerMinutes
                ? "bg-amber-500/20 text-amber-300 border border-amber-500/40"
                : "bg-white/8 hover:bg-white/14 text-slate-300"
            }`}
            title="Cycle Sleep Timer"
          >
            <Moon className="w-3.5 h-3.5 shrink-0" />
            <span>
              {sleepSecondsRemaining !== null
                ? formatClock(sleepSecondsRemaining)
                : sleepTimerMinutes
                ? `${sleepTimerMinutes}m`
                : "Off"}
            </span>
          </button>
        </div>

        {/* Focus Ambience & Voice Pitch Row */}
        <div className="pt-2 border-t border-white/10 space-y-2.5">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-1.5 flex-wrap">
              {AMBIENT_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setAmbientMode(opt.id)}
                  className={`min-h-[34px] px-2.5 rounded-lg text-[11px] font-semibold flex items-center gap-1 cursor-pointer transition-colors ${
                    ambientMode === opt.id
                      ? "bg-[#FF9900] text-slate-950"
                      : "bg-white/6 text-slate-300 hover:bg-white/12"
                  }`}
                >
                  {opt.icon}
                  <span>{opt.label}</span>
                </button>
              ))}
            </div>
            {ambientMode !== "off" && (
              <input
                type="range"
                min={0.05}
                max={0.8}
                step={0.05}
                value={ambientVolume}
                onChange={(e) => setAmbientVolume(Number(e.target.value))}
                className="w-20 accent-[#FF9900] cursor-pointer"
                aria-label="Ambience volume"
              />
            )}
          </div>

          <div className="flex items-center justify-between gap-3 text-[11px] text-slate-400">
            <span className="shrink-0">Pitch · {pitch.toFixed(2)}x</span>
            <input
              type="range"
              min={0.6}
              max={1.5}
              step={0.05}
              value={pitch}
              onChange={(e) => setPitch(Number(e.target.value))}
              className="flex-1 accent-[#FF9900] cursor-pointer"
              aria-label="Voice pitch"
            />
          </div>
        </div>
      </div>

      {/* Live Synced Interactive Transcript */}
      <div className="flex-1 min-h-[220px] flex flex-col overflow-hidden">
        <div className="px-4 py-2.5 border-b border-white/8 flex items-center justify-between gap-2 bg-slate-950/60 shrink-0">
          <span className="text-xs font-bold text-slate-200">Live Synced Transcript</span>
          {manualScrollPaused ? (
            <button
              type="button"
              onClick={() => setManualScrollPaused(false)}
              className="px-2.5 py-1 rounded-lg bg-[#FF9900] text-slate-950 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
            >
              <LocateFixed className="w-3 h-3" />
              <span>Sync to Live</span>
            </button>
          ) : (
            <span className="text-[11px] text-slate-500">Tap any line to seek</span>
          )}
        </div>

        <div
          ref={transcriptContainerRef}
          onScroll={handleTranscriptScroll}
          className="flex-1 overflow-y-auto p-3 sm:p-4 space-y-2 touch-scroll"
        >
          {transcriptSegments.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-500">
              Start an AI Podcast, Guided Tour stop, or Voice Ask response to see live synced captions here.
            </div>
          ) : (
            transcriptSegments.map((seg) => {
              const isActive = seg.index === activeSegmentIndex;
              const speakerColor =
                seg.speaker === "Alex"
                  ? "text-amber-400"
                  : seg.speaker === "Maya"
                  ? "text-cyan-400"
                  : "text-slate-400";

              return (
                <button
                  key={seg.id}
                  ref={isActive ? activeSegmentElRef : null}
                  type="button"
                  onClick={() => seekToSegment(seg.index)}
                  className={`w-full text-left p-2.5 rounded-xl border transition-all cursor-pointer ${
                    isActive
                      ? "bg-[#111827] border-amber-500/45 shadow-sm ring-1 ring-amber-500/20"
                      : "bg-transparent border-transparent hover:bg-white/5 opacity-75 hover:opacity-100"
                  }`}
                >
                  <div className={`text-[10px] font-bold uppercase tracking-wider mb-0.5 ${speakerColor}`}>
                    {seg.speaker}
                  </div>
                  <p className={`text-xs leading-relaxed ${isActive ? "text-white font-medium" : "text-slate-300"}`}>
                    {seg.text}
                  </p>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );

  const renderPodcastsAndQueue = () => (
    <div className="space-y-5">
      {/* Episode Producer Composer */}
      <div className="p-4 sm:p-5 rounded-2xl bg-slate-900/75 border border-white/10 space-y-3.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#FF9900]" />
              Dual-Host Episode Producer (Alex &amp; Maya)
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Synthesized with Gemini 3.8 multi-speaker TTS and persisted offline + cloud.
            </p>
          </div>

          {/* Segmented Length Preset (Brief ~60s vs Deep Dive ~2m) */}
          <div
            role="radiogroup"
            aria-label="Episode length format"
            className="grid grid-cols-2 p-1 rounded-xl bg-slate-950 border border-white/10 w-full sm:w-auto shrink-0 gap-1"
          >
            <button
              type="button"
              role="radio"
              aria-checked={lengthPreset === "brief"}
              disabled={podcastLoading}
              onClick={() => {
                triggerHaptic("light");
                setLengthPreset("brief");
              }}
              className={`min-h-[44px] px-3 py-1.5 rounded-lg text-left sm:text-center cursor-pointer transition-all disabled:opacity-50 ${
                lengthPreset === "brief"
                  ? "bg-[#FF9900] text-slate-950 shadow-sm"
                  : "text-slate-300 hover:text-white hover:bg-white/5"
              }`}
            >
              <div className="text-[11px] font-black leading-tight">Brief ~60s</div>
              <div
                className={`text-[10px] leading-tight mt-0.5 ${
                  lengthPreset === "brief" ? "text-slate-900/80 font-semibold" : "text-slate-500"
                }`}
              >
                6 turns · Fast hook
              </div>
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={lengthPreset === "deep"}
              disabled={podcastLoading}
              onClick={() => {
                triggerHaptic("light");
                setLengthPreset("deep");
              }}
              className={`min-h-[44px] px-3 py-1.5 rounded-lg text-left sm:text-center cursor-pointer transition-all disabled:opacity-50 ${
                lengthPreset === "deep"
                  ? "bg-[#FF9900] text-slate-950 shadow-sm"
                  : "text-slate-300 hover:text-white hover:bg-white/5"
              }`}
            >
              <div className="text-[11px] font-black leading-tight">Deep Dive ~2m</div>
              <div
                className={`text-[10px] leading-tight mt-0.5 ${
                  lengthPreset === "deep" ? "text-slate-900/80 font-semibold" : "text-slate-500"
                }`}
              >
                10–12 turns · Full drill
              </div>
            </button>
          </div>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleGeneratePodcast(customTopic);
          }}
          className="flex flex-col sm:flex-row gap-2"
        >
          <input
            type="text"
            value={customTopic}
            disabled={podcastLoading}
            onChange={(e) => setCustomTopic(e.target.value)}
            placeholder="Topic (e.g., KMS vs CloudHSM, VPC Subnets, Savings Plans)..."
            className="flex-1 min-h-[44px] px-3.5 py-2 rounded-xl bg-slate-950 border border-white/12 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#FF9900]"
          />
          <button
            type="submit"
            disabled={podcastLoading || !customTopic.trim()}
            className="min-h-[44px] px-4 bg-[#FF9900] hover:bg-amber-400 text-slate-950 font-black text-xs rounded-xl shrink-0 flex items-center justify-center gap-1.5 disabled:opacity-40 cursor-pointer"
          >
            {podcastLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Radio className="w-4 h-4" />}
            <span>
              {podcastLoading
                ? "Producing..."
                : lengthPreset === "deep"
                ? "Produce Deep Dive"
                : "Produce Brief"}
            </span>
          </button>
        </form>

        {podcastLoading && podcastStage && (
          <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-400/30 text-amber-200 text-xs flex items-center gap-2.5">
            <Loader2 className="w-4 h-4 animate-spin text-[#FF9900] shrink-0" />
            <span className="font-medium">{podcastStage}</span>
          </div>
        )}

        {podcastSuccessNote && !podcastLoading && !podcastError && (
          <div className="p-3 rounded-xl bg-emerald-950/60 border border-emerald-500/30 text-emerald-200 text-xs flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span className="truncate">{podcastSuccessNote}</span>
            </div>
            <button
              type="button"
              onClick={() => setPodcastSuccessNote(null)}
              className="text-emerald-300/70 hover:text-white cursor-pointer shrink-0"
              aria-label="Dismiss notification"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {podcastError && (
          <div className="p-3 rounded-xl bg-rose-950/60 border border-rose-500/30 text-rose-200 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="flex items-start gap-2 min-w-0">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
              <span className="leading-relaxed break-words">{podcastError}</span>
            </div>
            {lastPodcastRequest && (
              <button
                type="button"
                disabled={podcastLoading}
                onClick={() =>
                  handleGeneratePodcast(
                    lastPodcastRequest.topic,
                    lastPodcastRequest.title,
                    lastPodcastRequest.tag
                  )
                }
                className="min-h-[36px] px-3 py-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/35 border border-rose-400/40 text-white font-bold text-[11px] flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Retry</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Inline Council Insight Banner (Triggered from Saved Episode) */}
      {councilNote && (
        <div className="p-4 rounded-2xl bg-indigo-950/60 border border-indigo-400/30 text-slate-100 space-y-1.5 animate-fade-in">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-indigo-300 flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5" />
              {councilNote.title}
            </span>
            <button
              type="button"
              onClick={() => setCouncilNote(null)}
              className="text-slate-400 hover:text-white cursor-pointer"
              aria-label="Close council takeaway"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <p className="text-xs text-slate-300 leading-relaxed">{councilNote.answer}</p>
        </div>
      )}

      {/* Curated Starters */}
      <div className="space-y-2">
        <div className="text-xs font-bold text-slate-300">Curated One-Tap Episodes</div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {PODCAST_PRESETS.map((ep) => (
            <button
              key={ep.id}
              type="button"
              disabled={podcastLoading}
              onClick={() => handleGeneratePodcast(ep.topic, ep.title, ep.tag)}
              className="text-left p-3.5 rounded-2xl bg-slate-900/60 border border-white/8 hover:border-[#FF9900]/60 transition-all cursor-pointer disabled:opacity-50 group space-y-1"
            >
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-semibold text-amber-400">{ep.tag}</span>
                <span className="text-slate-400 group-hover:text-[#FF9900] flex items-center gap-1 font-semibold">
                  <Play className="w-3 h-3 fill-current" />
                  Produce
                </span>
              </div>
              <div className="text-xs font-bold text-white leading-snug">{ep.title}</div>
              <p className="text-[11px] text-slate-400 line-clamp-2">{ep.topic}</p>
            </button>
          ))}
        </div>
      </div>

      {/* Saved Podcast Episode Library */}
      <div className="space-y-3 pt-2 border-t border-white/10">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="text-xs font-bold text-white">
            Saved Podcast Library · <span className="text-slate-400 tabular-nums">{savedEpisodes.length} episodes</span>
          </div>

          <div className="flex items-center gap-1">
            {(["all", "pinned", "unfinished"] as const).map((filterKey) => (
              <button
                key={filterKey}
                type="button"
                onClick={() => setEpisodeFilter(filterKey)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold capitalize cursor-pointer transition-colors ${
                  episodeFilter === filterKey
                    ? "bg-white/15 text-white"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                {filterKey}
              </button>
            ))}
          </div>
        </div>

        {savedEpisodes.length > 0 && (
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={episodeSearch}
              onChange={(e) => setEpisodeSearch(e.target.value)}
              placeholder="Search saved shows, topics, or pillars..."
              className="w-full min-h-[40px] pl-9 pr-3 py-2 rounded-xl bg-slate-950 border border-white/10 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[#FF9900]"
            />
          </div>
        )}

        {filteredEpisodes.length === 0 ? (
          <div className="p-5 rounded-2xl bg-slate-900/40 border border-dashed border-white/10 text-center text-xs text-slate-400">
            {savedEpisodes.length === 0
              ? "No saved podcast episodes yet. Produce a custom topic or tap a starter above to save your first dual-host episode."
              : "No episodes match your current search or filter."}
          </div>
        ) : (
          <div className="space-y-2.5">
            {filteredEpisodes.map((ep) => {
              const isCurrent = currentLesson?.id === ep.id;
              const pct =
                ep.durationSeconds > 0
                  ? Math.min(100, Math.round((ep.progressSeconds / ep.durationSeconds) * 100))
                  : 0;

              return (
                <div
                  key={ep.id}
                  className={`p-3.5 rounded-2xl border transition-all space-y-2.5 ${
                    isCurrent
                      ? "bg-[#111827] border-amber-500/50"
                      : "bg-slate-900/60 border-white/10 hover:border-white/20"
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 text-[11px] text-slate-400 tabular-nums">
                        <span className="text-amber-400 font-semibold">
                          {ep.lengthPreset === "deep" ? "Deep Dive" : "Briefing"}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{formatClock(ep.durationSeconds)}</span>
                        {ep.completed ? (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-emerald-400 font-semibold">Played</span>
                          </>
                        ) : ep.progressSeconds > 3 ? (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-amber-300">{pct}% done</span>
                          </>
                        ) : null}
                      </div>
                      <h4 className="text-sm font-bold text-white leading-snug mt-0.5 truncate">
                        {ep.title}
                      </h4>
                      <p className="text-[11px] text-slate-400 truncate">{ep.topic}</p>
                    </div>

                    <button
                      type="button"
                      onClick={() => playSavedEpisode(ep)}
                      className="min-h-[44px] px-3.5 rounded-xl bg-[#FF9900] hover:bg-amber-400 text-slate-950 text-xs font-black flex items-center gap-1.5 shrink-0 cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>{ep.progressSeconds > 3 && !ep.completed ? "Resume" : "Play"}</span>
                    </button>
                  </div>

                  {/* Episode Action Bar (Zero window.confirm) */}
                  <div className="flex items-center justify-between gap-1.5 flex-wrap pt-1 border-t border-white/8">
                    <div className="flex items-center gap-1 flex-wrap">
                      <button
                        type="button"
                        onClick={() => playNextLesson(toQueueLesson(ep))}
                        className="min-h-[36px] px-2.5 rounded-lg bg-white/6 hover:bg-white/12 text-[11px] font-semibold text-slate-300 cursor-pointer"
                      >
                        Play Next
                      </button>
                      <button
                        type="button"
                        onClick={() => enqueueLesson(toQueueLesson(ep))}
                        className="min-h-[36px] px-2.5 rounded-lg bg-white/6 hover:bg-white/12 text-[11px] font-semibold text-slate-300 flex items-center gap-1 cursor-pointer"
                      >
                        <ListPlus className="w-3.5 h-3.5" />
                        <span>Queue</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleExportMarkdown(ep)}
                        className="min-h-[36px] px-2.5 rounded-lg bg-white/6 hover:bg-white/12 text-[11px] font-semibold text-slate-300 flex items-center gap-1 cursor-pointer"
                        title="Export transcript as Markdown"
                      >
                        <FileDown className="w-3.5 h-3.5" />
                        <span>.md</span>
                      </button>
                      <button
                        type="button"
                        disabled={isConsulting}
                        onClick={() => handleConsultCouncilForEpisode(ep)}
                        className="min-h-[36px] px-2.5 rounded-lg bg-indigo-500/15 hover:bg-indigo-500/25 text-[11px] font-semibold text-indigo-300 flex items-center gap-1 cursor-pointer disabled:opacity-40"
                      >
                        <Users className="w-3.5 h-3.5" />
                        <span>Consult Council</span>
                      </button>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => togglePinEpisode(ep.id)}
                        className={`min-w-[36px] min-h-[36px] rounded-lg flex items-center justify-center cursor-pointer transition-colors ${
                          ep.isPinned
                            ? "bg-amber-500/20 text-amber-400"
                            : "bg-white/6 text-slate-400 hover:text-white"
                        }`}
                        title={ep.isPinned ? "Unpin episode" : "Pin episode"}
                        aria-label={ep.isPinned ? "Unpin episode" : "Pin episode"}
                      >
                        <Pin className="w-3.5 h-3.5" />
                      </button>

                      {confirmDeleteId === ep.id ? (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              deleteEpisode(ep.id);
                              setConfirmDeleteId(null);
                            }}
                            className="min-h-[36px] px-2.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-bold cursor-pointer"
                          >
                            Delete
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="min-h-[36px] px-2 rounded-lg bg-white/10 text-slate-300 text-[11px] cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(ep.id)}
                          className="min-w-[36px] min-h-[36px] rounded-lg bg-white/6 text-slate-400 hover:text-rose-400 flex items-center justify-center cursor-pointer"
                          title="Delete episode"
                          aria-label={`Delete ${ep.title}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Up Next Commute Queue */}
      <div className="space-y-2.5 pt-2 border-t border-white/10">
        <div className="flex items-center justify-between gap-2">
          <div className="text-xs font-bold text-white tabular-nums">
            Up Next Queue · <span className="text-slate-400">{queue.length} items</span>
          </div>
          <label className="flex items-center gap-2 text-[11px] text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={autoPlayNext}
              onChange={(e) => setAutoPlayNext(e.target.checked)}
              className="accent-[#FF9900]"
            />
            <span>Auto-Advance</span>
          </label>
        </div>

        {queue.length === 0 ? (
          <div className="p-3 rounded-xl bg-slate-900/40 border border-white/8 text-xs text-slate-500 text-center">
            Queue is empty. Tap Queue or Play Next on any episode above.
          </div>
        ) : (
          <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
            {queue.map((item, idx) => {
              const active = idx === queueIndex;
              return (
                <div
                  key={`${item.id}-${idx}`}
                  className={`px-3 py-2 rounded-xl border flex items-center justify-between gap-2 text-xs ${
                    active
                      ? "bg-amber-500/15 border-amber-500/50 text-white"
                      : "bg-slate-900/50 border-white/8 text-slate-300"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => playQueue(queue, idx)}
                    className="flex-1 min-w-0 text-left truncate cursor-pointer font-medium"
                  >
                    <span className="text-slate-500 mr-1.5 tabular-nums">{idx + 1}.</span>
                    <span>{item.title}</span>
                  </button>
                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => reorderQueue(idx, idx - 1)}
                      disabled={idx === 0}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-white disabled:opacity-25 cursor-pointer"
                      aria-label="Move up"
                    >
                      <ChevronUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => reorderQueue(idx, idx + 1)}
                      disabled={idx >= queue.length - 1}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-white disabled:opacity-25 cursor-pointer"
                      aria-label="Move down"
                    >
                      <ChevronDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => removeFromQueue(idx)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 cursor-pointer"
                      aria-label="Remove from queue"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );

  const renderTourSection = () => (
    <div className="space-y-4">
      <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-br from-slate-900 via-[#111827] to-slate-950 border border-white/12 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 min-w-0">
          <img
            src={tourGuideCover}
            alt="CloudMaster Interactive Spotlight Tour"
            referrerPolicy="no-referrer"
            className="w-14 h-14 rounded-2xl object-cover border border-white/15 shrink-0 hidden sm:block"
          />
          <div className="min-w-0">
            <div className="text-[11px] font-semibold text-amber-400">
              5-Stop Interactive Spotlight Tour
            </div>
            <h3 className="text-base font-bold text-white mt-0.5">
              Guided Audio Walkthrough Across Every Module
            </h3>
            <p className="text-xs text-slate-400 mt-1">
              Minimizes into a sleek Spotlight Guide bar while navigating screens and highlighting controls live.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          <button
            type="button"
            onClick={() => startSpotlightTour(0)}
            className="min-h-[44px] px-4 py-2.5 bg-[#FF9900] hover:bg-amber-400 text-slate-950 font-black text-xs rounded-xl flex items-center gap-2 cursor-pointer shadow-md"
          >
            <Compass className="w-4 h-4" />
            <span>Launch Spotlight Tour</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadTourOffline}
            className="min-h-[44px] px-3 py-2.5 bg-white/8 hover:bg-white/14 text-slate-200 font-bold text-xs rounded-xl flex items-center gap-1.5 cursor-pointer border border-white/10"
            title="Cache all 5 tour stops offline"
          >
            <DownloadCloud className="w-4 h-4 text-[#FF9900]" />
            <span>Save Offline</span>
          </button>
        </div>
      </div>

      <div className="space-y-2.5">
        {TOUR_STOPS.map((stop, idx) => {
          const isCurrent = currentLesson?.id === stop.id;
          const stopPlaying = isCurrent && isPlaying;
          const stopLoading = isCurrent && isLoading;

          return (
            <div
              key={stop.id}
              className={`p-4 rounded-2xl border transition-all flex items-center justify-between gap-3 ${
                isCurrent
                  ? "bg-amber-500/12 border-amber-500/50"
                  : "bg-slate-900/60 border-white/10 hover:border-white/20"
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={() => handlePlayTourStopInStudio(stop, idx, false)}
                  className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
                    stopPlaying
                      ? "bg-[#FF9900] text-slate-950"
                      : "bg-slate-800 text-white hover:bg-[#FF9900] hover:text-slate-950"
                  }`}
                  aria-label={stopPlaying ? `Pause ${stop.title}` : `Listen to ${stop.title}`}
                >
                  {stopLoading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : stopPlaying ? (
                    <Pause className="w-4 h-4 fill-current" />
                  ) : (
                    <Play className="w-4 h-4 fill-current ml-0.5" />
                  )}
                </button>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-[11px] text-amber-400 font-semibold tabular-nums">
                    <span>Stop 0{stop.step}</span>
                    <span aria-hidden="true" className="text-slate-500">·</span>
                    <span className="text-slate-400">{stop.duration}</span>
                  </div>
                  <h4 className="text-xs sm:text-sm font-bold text-white truncate mt-0.5">
                    {stop.title}
                  </h4>
                  <p className="text-[11px] text-slate-400 truncate">{stop.subtitle}</p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => handlePlayTourStopInStudio(stop, idx, true)}
                className="shrink-0 min-h-[44px] px-3.5 rounded-xl bg-white/8 hover:bg-[#FF9900] hover:text-slate-950 text-slate-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <span className="hidden sm:inline">Spotlight</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );

  const renderVoiceAskSection = () => (
    <div className="space-y-4">
      <div className="p-6 rounded-2xl bg-gradient-to-br from-slate-900 to-[#0B0F19] text-white border border-white/10 text-center space-y-4">
        <div className="text-[11px] font-semibold text-amber-400">
          Gemini 3.5 Transcribe · Gemini 3.8 Studio Voice
        </div>
        <h3 className="text-base font-bold">Tap & Speak Any AWS Exam Question</h3>
        <p className="text-xs text-slate-400 max-w-md mx-auto">
          Your spoken question is transcribed accurately for AWS terminology, answered aloud automatically, and logged to your Cross-Aware Agent Workforce.
        </p>

        <div className="pt-2">
          <button
            type="button"
            disabled={voiceAskBusy}
            onClick={isRecording ? stopVoiceRecording : startVoiceRecording}
            className={`w-20 h-20 rounded-full mx-auto flex items-center justify-center shadow-xl transition-all cursor-pointer ${
              isRecording
                ? "bg-rose-500 text-white animate-pulse scale-105"
                : "bg-[#FF9900] hover:bg-amber-400 text-slate-950"
            } disabled:opacity-50`}
            aria-label={isRecording ? "Stop recording" : "Start voice question"}
          >
            {voiceAskBusy ? (
              <Loader2 className="w-8 h-8 animate-spin" />
            ) : isRecording ? (
              <MicOff className="w-8 h-8" />
            ) : (
              <Mic className="w-8 h-8" />
            )}
          </button>
          <div className="text-xs font-semibold text-slate-300 mt-3">
            {voiceAskBusy
              ? "Transcribing & synthesizing studio response..."
              : isRecording
              ? "Recording... Tap again to send"
              : "Tap microphone to ask aloud"}
          </div>
        </div>
      </div>

      {voiceError && (
        <div className="p-3.5 rounded-xl bg-rose-950/60 border border-rose-500/30 text-rose-200 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{voiceError}</span>
        </div>
      )}

      {voiceTranscript && (
        <div className="p-4 rounded-2xl bg-slate-900/70 border border-white/10 space-y-3">
          <div>
            <span className="text-[11px] font-semibold text-slate-400">You Asked</span>
            <p className="text-xs font-bold text-white mt-0.5">“{voiceTranscript}”</p>
          </div>
          {voiceAnswer && (
            <div className="pt-2.5 border-t border-white/10 space-y-2.5">
              <span className="text-[11px] font-semibold text-amber-400 flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                Professor Cloud (Narrated)
              </span>
              <p className="text-xs text-slate-300 leading-relaxed mt-1">{voiceAnswer}</p>
              {onLaunchProfessorDrill && (
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic("light");
                    onClose();
                    onLaunchProfessorDrill({
                      topic: voiceTranscript.slice(0, 80),
                      prompt: `Follow up on my spoken question: "${voiceTranscript}". Go deeper with a clear analogy and give me an AWS CLF-C02 exam checkpoint question.`,
                      sourceTab: "audio-studio",
                      preferredMode: "voice",
                    });
                  }}
                  className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-[#FF9900] hover:bg-amber-400 text-slate-950 font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <span>Continue in Professor Cloud</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xl flex items-end md:items-center justify-center p-0 md:p-5 animate-fade-in"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full md:max-w-5xl bg-[#0B0F19]/95 text-white border border-white/12 rounded-t-3xl md:rounded-3xl shadow-[0_28px_80px_-12px_rgba(0,0,0,0.85)] h-[94vh] md:h-[86vh] flex flex-col overflow-hidden pb-[env(safe-area-inset-bottom)]"
      >
        {/* Mobile grab handle */}
        <div className="md:hidden w-10 h-1.5 bg-white/20 rounded-full mx-auto mt-3 shrink-0" />

        {/* Apple Podcasts Dark-Glass Header */}
        <div className="px-4 sm:px-6 py-3.5 border-b border-white/10 flex items-center justify-between gap-3 shrink-0 bg-slate-950/60">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-amber-400 to-[#FF9900] text-slate-950 flex items-center justify-center shrink-0 shadow-md">
              <Headphones className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold tracking-tight text-white truncate">
                AI Tour & Podcast Studio
              </h2>
              <div className="text-[11px] text-slate-400 truncate">
                Gemini 3.8 Neural · Dual-Host Shows · Live Transcript Sync
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] rounded-xl bg-white/8 hover:bg-white/15 text-slate-300 hover:text-white flex items-center justify-center cursor-pointer shrink-0"
            aria-label="Close AI Audio Tour Studio"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mobile Segmented Switcher (Now Playing | Episodes & Queue | Tour | Voice) */}
        <div className="lg:hidden px-4 py-2.5 border-b border-white/10 flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0 bg-slate-950/40">
          {(
            [
              { id: "now_playing", label: "Now Playing" },
              { id: "podcasts", label: "Episodes & Queue" },
              { id: "tour", label: "Spotlight Tour" },
              { id: "voice_ask", label: "Voice Ask" },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setMobileView(item.id)}
              className={`min-h-[38px] px-3 rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer transition-colors ${
                mobileView === item.id
                  ? "bg-[#FF9900] text-slate-950"
                  : "bg-white/6 text-slate-300 hover:text-white"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* Desktop 2-Column Split / Mobile Focused View */}
        <div className="flex-1 min-h-0 overflow-hidden grid grid-cols-1 lg:grid-cols-12">
          {/* Left Stage: Now Playing & Live Synced Transcript */}
          <div
            className={`lg:col-span-5 p-4 sm:p-5 border-r border-white/10 overflow-hidden flex flex-col min-h-0 ${
              mobileView === "now_playing" ? "flex" : "hidden lg:flex"
            }`}
          >
            {renderNowPlayingStage()}
          </div>

          {/* Right Stage: Podcasts/Queue | Spotlight Tour | Voice Ask */}
          <div
            className={`lg:col-span-7 flex flex-col min-h-0 overflow-hidden ${
              mobileView === "now_playing" ? "hidden lg:flex" : "flex"
            }`}
          >
            {/* Desktop Mode Switcher */}
            <div className="hidden lg:flex px-5 py-3 border-b border-white/10 items-center gap-2 shrink-0 bg-slate-950/30">
              <button
                type="button"
                onClick={() => setRightTab("podcasts")}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
                  rightTab === "podcasts"
                    ? "bg-[#FF9900] text-slate-950"
                    : "text-slate-300 hover:bg-white/8 hover:text-white"
                }`}
              >
                <Radio className="w-3.5 h-3.5" />
                <span>Podcasts & Queue</span>
              </button>
              <button
                type="button"
                onClick={() => setRightTab("tour")}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
                  rightTab === "tour"
                    ? "bg-[#FF9900] text-slate-950"
                    : "text-slate-300 hover:bg-white/8 hover:text-white"
                }`}
              >
                <Compass className="w-3.5 h-3.5" />
                <span>Guided Spotlight Tour</span>
              </button>
              <button
                type="button"
                onClick={() => setRightTab("voice_ask")}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
                  rightTab === "voice_ask"
                    ? "bg-[#FF9900] text-slate-950"
                    : "text-slate-300 hover:bg-white/8 hover:text-white"
                }`}
              >
                <Mic className="w-3.5 h-3.5" />
                <span>Hands-Free Voice Ask</span>
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 sm:p-5 touch-scroll">
              {/* Desktop renders by rightTab; Mobile renders by mobileView */}
              <div className="hidden lg:block">
                {rightTab === "podcasts" && renderPodcastsAndQueue()}
                {rightTab === "tour" && renderTourSection()}
                {rightTab === "voice_ask" && renderVoiceAskSection()}
              </div>
              <div className="lg:hidden">
                {mobileView === "podcasts" && renderPodcastsAndQueue()}
                {mobileView === "tour" && renderTourSection()}
                {mobileView === "voice_ask" && renderVoiceAskSection()}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
