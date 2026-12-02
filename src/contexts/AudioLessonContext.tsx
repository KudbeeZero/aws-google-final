import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useRef,
  useCallback,
  useMemo,
} from "react";
import {
  getCachedAudioBlob,
  getCachedAudioBlobByKey,
  saveCachedAudioBlob,
  touchCachedAudioPlayed,
  getAudioMemorySync,
  getAudioMemoryState,
  saveAudioMemoryState,
  listCachedLessons,
  deleteCachedLesson,
  clearAudioCache,
  getCacheStats,
  getCacheKey,
  listPodcastEpisodes,
  savePodcastEpisode,
  updatePodcastEpisodeProgress,
  togglePinPodcastEpisode,
  deletePodcastEpisode,
  base64ToBlob,
  CachedAudioRecord,
  PersistentLessonResume,
  SavedPodcastEpisode,
  PodcastTurn,
} from "../services/audioCacheService";
import { ambientAudioEngine, AmbientSoundscapeMode } from "../services/ambientAudioService";
import { triggerHaptic } from "../utils/haptics";
import { useAgentWorkforce, inferPillarFromDomainOrTopic } from "./AgentWorkforceContext";
import {
  auth,
  getPodcastEpisodesFromFirestore,
  savePodcastEpisodeToFirestore,
  deletePodcastEpisodeInFirestore,
} from "../lib/firebase";
import podcastShowCover from "../assets/images/podcast_show_cover_1795913390544.jpg";
import tourGuideCover from "../assets/images/tour_guide_cover_1795913391071.jpg";

export { podcastShowCover, tourGuideCover };

export interface ElevenLabsVoiceOption {
  id: string;
  geminiVoice: string;
  name: string;
  role: string;
  style: string;
}

export const ELEVENLABS_VOICES: ElevenLabsVoiceOption[] = [
  { id: "pNInz6obpgDQGcFmaJgB", geminiVoice: "Charon", name: "Adam", role: "Lead Cloud Architect", style: "Clear & Authoritative" },
  { id: "ErXwobaYiN019PkySvjV", geminiVoice: "Puck", name: "Antoni", role: "Solutions Strategist", style: "Crisp & Analytical" },
  { id: "VR6AewLTigWG4xSOukaG", geminiVoice: "Fenrir", name: "Arnold", role: "Security Auditor", style: "Deep & Focused" },
  { id: "21m00Tcm4TlvDq8ikWAM", geminiVoice: "Kore", name: "Rachel", role: "Senior AWS Coach", style: "Warm & Conversational" },
  { id: "AZnzlk1XvdvUeBnXmlld", geminiVoice: "Zephyr", name: "Domi", role: "FinOps Advisor", style: "Energetic & Concise" },
  { id: "EXAVITQu4vr4xnSDxMaL", geminiVoice: "Aoede", name: "Bella", role: "Executive Mentor", style: "Bright & Expressive" },
  { id: "TxGEqnHWrfWFTfGW9XjX", geminiVoice: "Charon", name: "Josh", role: "Enterprise Specialist", style: "Deep & Reassuring" },
  { id: "yoZ06aMxZJJ28mfd3POQ", geminiVoice: "Puck", name: "Sam", role: "Dynamic Trainer", style: "Clear & Action-Oriented" },
  { id: "JBFqnCBsd6RMkjVDRZzb", geminiVoice: "Fenrir", name: "George", role: "Principal Fellow", style: "Articulate & Experienced" },
];

export interface TourStop {
  id: string;
  step: number;
  title: string;
  subtitle: string;
  duration: string;
  tabKey: string;
  tourTargetKey: "dashboard" | "blueprint-lesson" | "professor" | "simulator" | "agents";
  isConfidenceHub?: boolean;
  script: string;
}

export const TOUR_STOPS: TourStop[] = [
  {
    id: "ai-tour-stop-1",
    step: 1,
    title: "Welcome & Command Dashboard",
    subtitle: "Live Mastery Rings & Daily Study Goal",
    duration: "0:35",
    tabKey: "dashboard",
    tourTargetKey: "dashboard",
    script:
      "Welcome to CloudMaster, your studio-grade companion for the AWS Certified Cloud Practitioner exam. Right here on your Command Dashboard, Recharts tracks your domain mastery, quiz accuracy, and daily study rhythm in real time. Every flashcard, simulation, and audio lesson syncs across Firestore and Cloud SQL so you always know exactly where to focus next.",
  },
  {
    id: "ai-tour-stop-2",
    step: 2,
    title: "CLF-C02 Blueprint Masterclass",
    subtitle: "10 Interactive Chapters with Synced Diagrams",
    duration: "0:40",
    tabKey: "blueprint-lesson",
    tourTargetKey: "blueprint-lesson",
    script:
      "Next stop is the Blueprint Masterclass. Instead of memorizing two hundred disconnected AWS acronyms, you learn AWS like a digital skyscraper, moving from Availability Zones and Well-Architected pillars to Security, Pricing, and FinOps. Tap Listen on any chapter to play studio neural audio, or save the entire deck offline for your commute.",
  },
  {
    id: "ai-tour-stop-3",
    step: 3,
    title: "Professor Cloud AI Tutor Studio",
    subtitle: "Streaming Socratic Coaching & Auto-Speak",
    duration: "0:40",
    tabKey: "professor",
    tourTargetKey: "professor",
    script:
      "Step three is Professor Cloud, your adaptive Socratic AI mentor powered by Gemini 4. It automatically inspects your weakest AWS domain, streams clear analogies and architecture whiteboards live, and quizzes you with active-recall checkpoints. Turn on Auto-Speak to study hands-free with your headphones.",
  },
  {
    id: "ai-tour-stop-4",
    step: 4,
    title: "Exam Simulator & Distractor Vault",
    subtitle: "Beat Sneaky CLF-C02 Keyword Traps",
    duration: "0:35",
    tabKey: "simulator",
    tourTargetKey: "simulator",
    script:
      "Now let's sharpen your exam instincts. In the Exam Simulator and Distractor Vault, you drill real-world AWS scenarios designed to expose common traps—like Security Groups versus Network ACLs, or AWS Budgets versus Cost Explorer—building instant pattern recognition before test day.",
  },
  {
    id: "ai-tour-stop-5",
    step: 5,
    title: "Cross-Aware AI Workforce & Confidence Hub",
    subtitle: "6-Pillar Agent Mesh & 700-Point Predictor",
    duration: "0:38",
    tabKey: "dashboard",
    tourTargetKey: "agents",
    isConfidenceHub: true,
    script:
      "Finally, your Cross-Aware AI Agent Workforce links all seven specialist coaches across your study modules, while the Confidence Hub projects your scaled score against AWS's official seven-hundred passing mark. Walk into exam day knowing you are ready to pass.",
  },
];

export interface TranscriptSegment {
  id: string;
  index: number;
  speaker: "Alex" | "Maya" | "Narrator" | "Professor Cloud";
  text: string;
  startRatio: number;
  endRatio: number;
}

export interface AudioLessonItem {
  id: string;
  title: string;
  module: string;
  text: string;
  domainId?: string;
  subtitle?: string;
  turns?: PodcastTurn[];
  episodeId?: string;
  artworkSrc?: string;
  lengthPreset?: "brief" | "deep";
  pillar?: string;
  tag?: string;
}

export type AudioPlaybackSource =
  | "indexeddb-cache"
  | "gemini-neural"
  | "gemini-podcast"
  | "elevenlabs-api"
  | "browser-fallback"
  | null;

export interface ElevenLabsServerStatus {
  configured: boolean;
  geminiAudioConfigured?: boolean;
  elevenLabsConfigured?: boolean;
  primaryEngine?: string;
  cloudflareEdgeHeaders?: boolean;
  sdkInstalled: boolean;
  cliInstalled: boolean;
  cachedClips: number;
  totalCacheBytes: number;
}

export interface TourNavigationHandlers {
  onNavigateToTab: (tabKey: string) => void;
  onOpenConfidenceHub: () => void;
  onCloseConfidenceHub?: () => void;
}

export interface TourControllerState {
  active: boolean;
  spotlightVisible: boolean;
  stopIndex: number;
  totalStops: number;
  currentStop: TourStop | null;
}

interface AudioLessonContextValue {
  currentLesson: AudioLessonItem | null;
  queue: AudioLessonItem[];
  queueIndex: number;
  isPlaying: boolean;
  isLoading: boolean;
  currentTime: number;
  duration: number;
  audioSource: AudioPlaybackSource;
  voiceId: string;
  playbackRate: number;
  pitch: number;
  volume: number;
  autoPlayNext: boolean;
  ambientMode: AmbientSoundscapeMode;
  ambientVolume: number;
  sleepTimerMinutes: number | null;
  sleepSecondsRemaining: number | null;
  listenedLessonIds: string[];
  resumableLesson: PersistentLessonResume | null;
  cachedLessons: Omit<CachedAudioRecord, "audioBase64">[];
  savedEpisodes: SavedPodcastEpisode[];
  cacheStats: { count: number; sizeBytes: number };
  serverStatus: ElevenLabsServerStatus | null;
  isDrawerOpen: boolean;
  isTourModalOpen: boolean;
  isPlayerDismissed: boolean;
  precacheProgress: { active: boolean; done: number; total: number; label: string } | null;
  transcriptSegments: TranscriptSegment[];
  activeSegmentIndex: number;
  tourState: TourControllerState;
  setIsDrawerOpen: (open: boolean) => void;
  setIsTourModalOpen: (open: boolean) => void;
  setIsPlayerDismissed: (dismissed: boolean) => void;
  playLesson: (lesson: AudioLessonItem, options?: { startTime?: number; toggleIfSame?: boolean }) => Promise<void>;
  playAudioBlob: (lesson: AudioLessonItem, blob: Blob, sourceLabel?: AudioPlaybackSource, startTime?: number) => Promise<void>;
  playCachedRecord: (record: { key: string; title: string; module: string; text?: string; textPreview?: string; domainId?: string; lessonId?: string }) => Promise<void>;
  playQueue: (lessons: AudioLessonItem[], startIndex?: number) => Promise<void>;
  enqueueLesson: (lesson: AudioLessonItem) => void;
  playNextLesson: (lesson: AudioLessonItem) => void;
  removeFromQueue: (index: number) => void;
  reorderQueue: (fromIdx: number, toIdx: number) => void;
  saveAndPlayPodcastEpisode: (input: {
    title: string;
    topic: string;
    pillar: string;
    tag?: string;
    lengthPreset: "brief" | "deep";
    turns: PodcastTurn[];
    audioBase64: string;
    mimeType?: string;
    durationSeconds?: number;
    engine?: string;
  }) => Promise<SavedPodcastEpisode>;
  playSavedEpisode: (episode: SavedPodcastEpisode, options?: { restart?: boolean }) => Promise<void>;
  togglePinEpisode: (episodeId: string) => Promise<void>;
  deleteEpisode: (episodeId: string) => Promise<void>;
  refreshEpisodes: () => Promise<void>;
  previewVoice: (voiceId: string) => Promise<void>;
  resumeLastLesson: () => Promise<void>;
  togglePlayPause: () => void;
  pauseAudio: () => void;
  stopAudio: () => void;
  seekTo: (seconds: number) => void;
  seekToSegment: (segmentIndex: number) => void;
  skipBy: (deltaSeconds: number) => void;
  skipNext: () => void;
  skipPrev: () => void;
  setVoiceId: (id: string) => void;
  setPlaybackRate: (rate: number) => void;
  setPitch: (pitch: number) => void;
  setVolume: (vol: number) => void;
  setAutoPlayNext: (auto: boolean) => void;
  setAmbientMode: (mode: AmbientSoundscapeMode) => void;
  setAmbientVolume: (vol: number) => void;
  setSleepTimerMinutes: (minutes: number | null) => void;
  precacheLessons: (lessons: AudioLessonItem[], label?: string) => Promise<{ cached: number; skipped: number; failed: number }>;
  removeCachedLesson: (cacheKey: string) => Promise<void>;
  clearAllAudioCache: () => Promise<void>;
  refreshAudioLibrary: () => Promise<void>;
  registerTourNavigation: (handlers: TourNavigationHandlers) => void;
  startSpotlightTour: (startIndex?: number) => Promise<void>;
  nextTourStop: () => Promise<void>;
  prevTourStop: () => Promise<void>;
  jumpToTourStop: (index: number) => Promise<void>;
  expandTourStudio: () => void;
  exitSpotlightTour: () => void;
}

const QUEUE_STORAGE_KEY = "aws_clf_c02_audio_queue_v1";

const AudioLessonContext = createContext<AudioLessonContextValue | null>(null);

export function cleanTextForSpeech(raw: string): string {
  return raw
    .replace(/[*_`#>-]/g, " ")
    .replace(/\[(.*?)\]\(.*?\)/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

function buildTranscriptSegments(lesson: AudioLessonItem | null): TranscriptSegment[] {
  if (!lesson) return [];
  if (Array.isArray(lesson.turns) && lesson.turns.length > 0) {
    const weights = lesson.turns.map((t) => Math.max(4, t.text.split(/\s+/).length));
    const total = weights.reduce((s, w) => s + w, 0) || 1;
    let cursor = 0;
    return lesson.turns.map((turn, idx) => {
      const computedStart = cursor / total;
      cursor += weights[idx];
      const computedEnd = idx === lesson.turns!.length - 1 ? 1 : cursor / total;
      return {
        id: `${lesson.id}-turn-${idx}`,
        index: idx,
        speaker: turn.speaker,
        text: turn.text,
        startRatio: typeof turn.startRatio === "number" ? turn.startRatio : computedStart,
        endRatio: typeof turn.endRatio === "number" ? turn.endRatio : computedEnd,
      };
    });
  }

  const cleaned = cleanTextForSpeech(lesson.text || "");
  if (!cleaned) return [];
  const rawSentences = cleaned
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const sentences = rawSentences.length > 0 ? rawSentences : [cleaned];
  const weights = sentences.map((s) => Math.max(4, s.split(/\s+/).length));
  const total = weights.reduce((s, w) => s + w, 0) || 1;
  let cursor = 0;

  return sentences.map((sentence, idx) => {
    const startRatio = cursor / total;
    cursor += weights[idx];
    const endRatio = idx === sentences.length - 1 ? 1 : cursor / total;
    return {
      id: `${lesson.id}-seg-${idx}`,
      index: idx,
      speaker: "Narrator",
      text: sentence,
      startRatio,
      endRatio,
    };
  });
}

function inferDefaultArtwork(lesson: AudioLessonItem | null): string {
  if (!lesson) return podcastShowCover;
  if (lesson.artworkSrc) return lesson.artworkSrc;
  if (lesson.id.startsWith("ai-tour-stop") || lesson.module.toLowerCase().includes("tour")) {
    return tourGuideCover;
  }
  return podcastShowCover;
}

export const AudioLessonProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { dispatchStudyEvent } = useAgentWorkforce();
  const initialMemory = getAudioMemorySync();

  const [currentLesson, setCurrentLesson] = useState<AudioLessonItem | null>(
    initialMemory.lastLesson
      ? {
          id: initialMemory.lastLesson.id,
          title: initialMemory.lastLesson.title,
          module: initialMemory.lastLesson.module,
          text: initialMemory.lastLesson.text,
          domainId: initialMemory.lastLesson.domainId,
          subtitle: initialMemory.lastLesson.subtitle,
          artworkSrc: initialMemory.lastLesson.id.startsWith("ai-tour-stop") ? tourGuideCover : podcastShowCover,
        }
      : null
  );
  const [queue, setQueue] = useState<AudioLessonItem[]>(() => {
    try {
      const raw = localStorage.getItem(QUEUE_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {}
    return initialMemory.lastLesson
      ? [
          {
            id: initialMemory.lastLesson.id,
            title: initialMemory.lastLesson.title,
            module: initialMemory.lastLesson.module,
            text: initialMemory.lastLesson.text,
            domainId: initialMemory.lastLesson.domainId,
            subtitle: initialMemory.lastLesson.subtitle,
          },
        ]
      : [];
  });
  const [queueIndex, setQueueIndex] = useState<number>(0);

  const [isPlaying, setIsPlaying] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [currentTime, setCurrentTime] = useState<number>(initialMemory.lastLesson?.currentTime || 0);
  const [duration, setDuration] = useState<number>(initialMemory.lastLesson?.duration || 0);
  const [audioSource, setAudioSource] = useState<AudioPlaybackSource>(null);

  const [voiceId, setVoiceIdState] = useState<string>(initialMemory.voiceId);
  const [playbackRate, setPlaybackRateState] = useState<number>(initialMemory.playbackRate);
  const [pitch, setPitchState] = useState<number>(initialMemory.pitch || 1.0);
  const [volume, setVolumeState] = useState<number>(initialMemory.volume);
  const [autoPlayNext, setAutoPlayNextState] = useState<boolean>(initialMemory.autoPlayNext);
  const [ambientMode, setAmbientModeState] = useState<AmbientSoundscapeMode>("off");
  const [ambientVolume, setAmbientVolumeState] = useState<number>(0.25);
  const [sleepTimerMinutes, setSleepTimerMinutesState] = useState<number | null>(null);
  const [sleepSecondsRemaining, setSleepSecondsRemaining] = useState<number | null>(null);

  const [listenedLessonIds, setListenedLessonIds] = useState<string[]>(initialMemory.listenedLessonIds);
  const [resumableLesson, setResumableLesson] = useState<PersistentLessonResume | null>(initialMemory.lastLesson);

  const [cachedLessons, setCachedLessons] = useState<Omit<CachedAudioRecord, "audioBase64">[]>([]);
  const [savedEpisodes, setSavedEpisodes] = useState<SavedPodcastEpisode[]>([]);
  const [cacheStats, setCacheStats] = useState<{ count: number; sizeBytes: number }>({ count: 0, sizeBytes: 0 });
  const [serverStatus, setServerStatus] = useState<ElevenLabsServerStatus | null>(null);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [isTourModalOpen, setIsTourModalOpen] = useState(false);
  const [isPlayerDismissed, setIsPlayerDismissed] = useState(false);
  const [precacheProgress, setPrecacheProgress] = useState<{
    active: boolean;
    done: number;
    total: number;
    label: string;
  } | null>(null);

  // Interactive Spotlight App Tour State
  const [tourState, setTourState] = useState<TourControllerState>({
    active: false,
    spotlightVisible: false,
    stopIndex: 0,
    totalStops: TOUR_STOPS.length,
    currentStop: null,
  });

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const objectUrlRef = useRef<string | null>(null);
  const fallbackTimerRef = useRef<number | null>(null);
  const lastMemoryPersistRef = useRef<number>(0);
  const lastEpisodePersistRef = useRef<number>(0);
  const lastCompletedAudioDispatchRef = useRef<string | null>(null);
  const tourNavRef = useRef<TourNavigationHandlers | null>(null);

  const stateRef = useRef({
    currentLesson,
    queue,
    queueIndex,
    voiceId,
    playbackRate,
    pitch,
    volume,
    autoPlayNext,
    listenedLessonIds,
    currentTime,
    duration,
    tourState,
  });
  stateRef.current = {
    currentLesson,
    queue,
    queueIndex,
    voiceId,
    playbackRate,
    pitch,
    volume,
    autoPlayNext,
    listenedLessonIds,
    currentTime,
    duration,
    tourState,
  };

  // Persist Up Next queue locally
  useEffect(() => {
    try {
      localStorage.setItem(QUEUE_STORAGE_KEY, JSON.stringify(queue.slice(0, 30)));
    } catch {}
  }, [queue]);

  const refreshEpisodes = useCallback(async () => {
    const localList = await listPodcastEpisodes();
    setSavedEpisodes(localList);

    const uid = auth.currentUser?.uid;
    if (uid) {
      try {
        const cloudDocs = await getPodcastEpisodesFromFirestore(uid);
        if (cloudDocs && cloudDocs.length > 0) {
          const map = new Map<string, SavedPodcastEpisode>();
          localList.forEach((ep) => map.set(ep.id, ep));
          for (const cd of cloudDocs) {
            const existing = map.get(cd.id);
            if (!existing || cd.lastPlayedAt > existing.lastPlayedAt) {
              const mergedEp: SavedPodcastEpisode = {
                id: cd.id,
                title: cd.title,
                topic: cd.topic,
                pillar: cd.pillar || inferPillarFromDomainOrTopic(undefined, cd.topic),
                tag: cd.tag,
                lengthPreset: cd.lengthPreset === "deep" ? "deep" : "brief",
                turns: Array.isArray(cd.turns) && cd.turns.length > 0
                  ? cd.turns.map((t, idx) => ({
                      speaker: t.speaker === "Maya" ? "Maya" : "Alex",
                      text: t.text,
                      startRatio: typeof t.startRatio === "number" ? t.startRatio : idx / Math.max(1, cd.turns!.length),
                      endRatio: typeof t.endRatio === "number" ? t.endRatio : (idx + 1) / Math.max(1, cd.turns!.length),
                    }))
                  : existing?.turns || [],
                audioCacheKey: cd.audioCacheKey || existing?.audioCacheKey || "",
                durationSeconds: cd.durationSeconds || existing?.durationSeconds || 0,
                progressSeconds: cd.progressSeconds ?? existing?.progressSeconds ?? 0,
                completed: Boolean(cd.completed || existing?.completed),
                isPinned: Boolean(cd.isPinned || existing?.isPinned),
                createdAt: cd.createdAt || existing?.createdAt || new Date().toISOString(),
                lastPlayedAt: cd.lastPlayedAt || existing?.lastPlayedAt || new Date().toISOString(),
              };
              map.set(cd.id, mergedEp);
              savePodcastEpisode(mergedEp);
            }
          }
          const sorted = Array.from(map.values()).sort(
            (a, b) => Number(b.isPinned) - Number(a.isPinned) || b.lastPlayedAt.localeCompare(a.lastPlayedAt)
          );
          setSavedEpisodes(sorted);
        }
      } catch {
        // non-fatal Firestore read skip
      }
    }
  }, []);

  const refreshAudioLibrary = useCallback(async () => {
    const [list, stats] = await Promise.all([listCachedLessons(), getCacheStats()]);
    setCachedLessons(list);
    setCacheStats(stats);
    try {
      const res = await fetch("/api/audio/status");
      if (res.ok) {
        const data = await res.json();
        setServerStatus(data);
      }
    } catch {
      // offline
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    getAudioMemoryState().then((mem) => {
      if (!mounted) return;
      setVoiceIdState(mem.voiceId);
      setPlaybackRateState(mem.playbackRate);
      setPitchState(mem.pitch ?? 1.0);
      setVolumeState(mem.volume);
      setAutoPlayNextState(mem.autoPlayNext);
      setListenedLessonIds(mem.listenedLessonIds || []);
      if (mem.lastLesson) {
        setResumableLesson(mem.lastLesson);
        setCurrentLesson((prev) =>
          prev || {
            id: mem.lastLesson!.id,
            title: mem.lastLesson!.title,
            module: mem.lastLesson!.module,
            text: mem.lastLesson!.text,
            domainId: mem.lastLesson!.domainId,
            subtitle: mem.lastLesson!.subtitle,
            artworkSrc: mem.lastLesson!.id.startsWith("ai-tour-stop") ? tourGuideCover : podcastShowCover,
          }
        );
        setCurrentTime((prev) => prev || mem.lastLesson!.currentTime || 0);
        setDuration((prev) => prev || mem.lastLesson!.duration || 0);
      }
    });
    refreshAudioLibrary();
    refreshEpisodes();

    const unsub = auth.onAuthStateChanged((user) => {
      if (user && mounted) {
        refreshEpisodes();
      }
    });

    return () => {
      mounted = false;
      unsub();
    };
  }, [refreshAudioLibrary, refreshEpisodes]);

  const cleanupCurrentAudio = useCallback(() => {
    if (fallbackTimerRef.current !== null) {
      window.clearInterval(fallbackTimerRef.current);
      fallbackTimerRef.current = null;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.onended = null;
      audioRef.current.ontimeupdate = null;
      audioRef.current.onloadedmetadata = null;
      audioRef.current.onerror = null;
      audioRef.current = null;
    }
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      cleanupCurrentAudio();
      ambientAudioEngine.setMode("off");
    };
  }, [cleanupCurrentAudio]);

  // Sleep Timer Countdown
  useEffect(() => {
    if (sleepSecondsRemaining === null) return;
    if (sleepSecondsRemaining <= 0) {
      cleanupCurrentAudio();
      setIsPlaying(false);
      setAmbientModeState("off");
      ambientAudioEngine.setMode("off");
      setSleepTimerMinutesState(null);
      setSleepSecondsRemaining(null);
      return;
    }
    const timer = window.setInterval(() => {
      setSleepSecondsRemaining((prev) => (prev !== null ? Math.max(0, prev - 1) : null));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [sleepSecondsRemaining, cleanupCurrentAudio]);

  const persistResumeSnapshot = useCallback(
    (lesson: AudioLessonItem, posSeconds: number, totalSeconds: number, force = false) => {
      const now = Date.now();
      if (!force && now - lastMemoryPersistRef.current < 1800) return;
      lastMemoryPersistRef.current = now;
      const snapshot: PersistentLessonResume = {
        id: lesson.id,
        title: lesson.title,
        module: lesson.module,
        text: lesson.text,
        voiceId: stateRef.current.voiceId,
        domainId: lesson.domainId,
        subtitle: lesson.subtitle,
        currentTime: Math.max(0, posSeconds),
        duration: Math.max(0, totalSeconds),
        updatedAt: now,
      };
      setResumableLesson(snapshot);
      saveAudioMemoryState({ lastLesson: snapshot });

      // Update saved podcast episode progress periodically
      if (lesson.episodeId && (force || now - lastEpisodePersistRef.current > 3500)) {
        lastEpisodePersistRef.current = now;
        updatePodcastEpisodeProgress(lesson.episodeId, posSeconds, totalSeconds, false).then((updated) => {
          if (updated) {
            setSavedEpisodes((prev) => prev.map((e) => (e.id === updated.id ? updated : e)));
            if (force && auth.currentUser?.uid) {
              savePodcastEpisodeToFirestore(auth.currentUser.uid, updated).catch(() => {});
            }
          }
        });
      }
    },
    []
  );

  const emitAudioCompletedEvent = useCallback(
    (lesson: AudioLessonItem, totalSeconds: number) => {
      const dedupeKey = `${lesson.id}:${Math.floor(Date.now() / 4000)}`;
      if (lastCompletedAudioDispatchRef.current === dedupeKey) return;
      lastCompletedAudioDispatchRef.current = dedupeKey;

      dispatchStudyEvent({
        sourceTab: "audio-studio",
        pillar: (lesson.pillar as any) || inferPillarFromDomainOrTopic(lesson.domainId, lesson.title),
        domainId: lesson.domainId,
        topic: lesson.title,
        outcome: "audio",
      });

      if (lesson.episodeId) {
        updatePodcastEpisodeProgress(lesson.episodeId, totalSeconds, totalSeconds, true).then((updated) => {
          if (updated) {
            setSavedEpisodes((prev) => prev.map((e) => (e.id === updated.id ? updated : e)));
            if (auth.currentUser?.uid) {
              savePodcastEpisodeToFirestore(auth.currentUser.uid, updated).catch(() => {});
            }
          }
        });
      }
    },
    [dispatchStudyEvent]
  );

  const markLessonCompletedInMemory = useCallback(
    (lesson: AudioLessonItem, totalSeconds = 0) => {
      setListenedLessonIds((prev) => {
        if (prev.includes(lesson.id)) return prev;
        const next = [lesson.id, ...prev].slice(0, 500);
        saveAudioMemoryState({ listenedLessonIds: next });
        return next;
      });
      emitAudioCompletedEvent(lesson, totalSeconds);
    },
    [emitAudioCompletedEvent]
  );

  const updateMediaSession = useCallback(
    (lesson: AudioLessonItem, playing: boolean, cur = 0, dur = 0) => {
      if (typeof navigator === "undefined" || !("mediaSession" in navigator)) return;
      try {
        const activeVoice = ELEVENLABS_VOICES.find((v) => v.id === stateRef.current.voiceId);
        const artSrc = inferDefaultArtwork(lesson);
        navigator.mediaSession.metadata = new MediaMetadata({
          title: lesson.title,
          artist: lesson.turns?.length
            ? "Alex & Maya · CloudMaster Dual-Host Studio"
            : `${activeVoice?.name || "CloudMaster"} · Google Gemini 3.8 Neural Studio`,
          album: lesson.module,
          artwork: [
            { src: artSrc, sizes: "512x512", type: "image/jpeg" },
            { src: "/pwa-192x192.png", sizes: "192x192", type: "image/png" },
          ],
        });
        navigator.mediaSession.playbackState = playing ? "playing" : "paused";
        if (dur > 0 && "setPositionState" in navigator.mediaSession) {
          navigator.mediaSession.setPositionState({
            duration: dur,
            playbackRate: stateRef.current.playbackRate,
            position: Math.min(cur, dur),
          });
        }
      } catch {
        // MediaSession unsupported
      }
    },
    []
  );

  const navigateForTourStop = useCallback((stop: TourStop) => {
    const nav = tourNavRef.current;
    if (!nav) return;
    if (stop.isConfidenceHub) {
      nav.onNavigateToTab(stop.tabKey);
      nav.onOpenConfidenceHub();
    } else {
      nav.onCloseConfidenceHub?.();
      nav.onNavigateToTab(stop.tabKey);
    }
  }, []);

  // Automatically keep tourState stopIndex and screen navigation in sync when tour stops play/auto-advance
  useEffect(() => {
    if (!tourState.active || !currentLesson) return;
    const matchedIdx = TOUR_STOPS.findIndex((s) => s.id === currentLesson.id);
    if (matchedIdx !== -1 && matchedIdx !== tourState.stopIndex) {
      const stop = TOUR_STOPS[matchedIdx];
      setTourState((prev) => ({
        ...prev,
        stopIndex: matchedIdx,
        currentStop: stop,
      }));
      navigateForTourStop(stop);
    }
  }, [currentLesson, tourState.active, tourState.stopIndex, navigateForTourStop]);

  const playWithSpeechFallback = useCallback(
    (lesson: AudioLessonItem, cleanedText: string, onAdvance: () => void) => {
      setAudioSource("browser-fallback");
      const wordCount = Math.max(1, cleanedText.split(/\s+/).length);
      const estimatedSeconds = Math.max(3, Math.round(wordCount / 2.5 / stateRef.current.playbackRate));
      setDuration(estimatedSeconds);
      setCurrentTime(0);
      setIsLoading(false);
      setIsPlaying(true);
      updateMediaSession(lesson, true, 0, estimatedSeconds);
      persistResumeSnapshot(lesson, 0, estimatedSeconds, true);

      if (typeof window === "undefined" || !("speechSynthesis" in window)) {
        setIsPlaying(false);
        return;
      }

      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(cleanedText);
      utterance.rate = stateRef.current.playbackRate;
      utterance.pitch = stateRef.current.pitch || 1.0;
      utterance.volume = stateRef.current.volume;
      const voices = window.speechSynthesis.getVoices();
      const preferred =
        voices.find((v) => v.lang.startsWith("en") && (v.name.includes("Samantha") || v.name.includes("Natural") || v.name.includes("Google"))) ||
        voices.find((v) => v.lang.startsWith("en"));
      if (preferred) utterance.voice = preferred;

      const startedAt = Date.now();
      fallbackTimerRef.current = window.setInterval(() => {
        const elapsed = Math.min(estimatedSeconds, (Date.now() - startedAt) / 1000);
        setCurrentTime(elapsed);
        persistResumeSnapshot(lesson, elapsed, estimatedSeconds);
      }, 400);

      utterance.onend = () => {
        if (fallbackTimerRef.current !== null) {
          window.clearInterval(fallbackTimerRef.current);
          fallbackTimerRef.current = null;
        }
        setCurrentTime(estimatedSeconds);
        setIsPlaying(false);
        markLessonCompletedInMemory(lesson, estimatedSeconds);
        persistResumeSnapshot(lesson, 0, estimatedSeconds, true);
        onAdvance();
      };

      utterance.onerror = () => {
        if (fallbackTimerRef.current !== null) {
          window.clearInterval(fallbackTimerRef.current);
          fallbackTimerRef.current = null;
        }
        setIsPlaying(false);
      };

      window.speechSynthesis.speak(utterance);
    },
    [markLessonCompletedInMemory, persistResumeSnapshot, updateMediaSession]
  );

  const attachAndPlayBlob = useCallback(
    async (
      lesson: AudioLessonItem,
      blob: Blob,
      source: AudioPlaybackSource,
      startTime: number,
      onAdvance: () => void,
      fallbackText?: string
    ) => {
      const url = URL.createObjectURL(blob);
      objectUrlRef.current = url;
      const audio = new Audio(url);
      audio.playbackRate = stateRef.current.playbackRate;
      audio.volume = stateRef.current.volume;
      audioRef.current = audio;

      audio.onloadedmetadata = () => {
        const dur = isFinite(audio.duration) ? audio.duration : 0;
        setDuration(dur);
        if (startTime > 0 && startTime < Math.max(0, dur - 1)) {
          audio.currentTime = startTime;
          setCurrentTime(startTime);
        } else {
          setCurrentTime(0);
        }
        persistResumeSnapshot(lesson, audio.currentTime, dur, true);
        updateMediaSession(lesson, true, audio.currentTime, dur);
      };

      audio.ontimeupdate = () => {
        const cur = audio.currentTime || 0;
        const dur = isFinite(audio.duration) ? audio.duration : 0;
        setCurrentTime(cur);
        if (dur > 0) setDuration(dur);
        persistResumeSnapshot(lesson, cur, dur);
      };

      audio.onplay = () => {
        setIsLoading(false);
        setIsPlaying(true);
        setAudioSource(source);
        updateMediaSession(lesson, true, audio.currentTime, isFinite(audio.duration) ? audio.duration : 0);
      };

      audio.onpause = () => {
        setIsPlaying(false);
        const cur = audio.currentTime || 0;
        const dur = isFinite(audio.duration) ? audio.duration : 0;
        persistResumeSnapshot(lesson, cur, dur, true);
        updateMediaSession(lesson, false, cur, dur);
      };

      audio.onended = () => {
        setIsPlaying(false);
        const dur = isFinite(audio.duration) ? audio.duration : 0;
        setCurrentTime(dur);
        markLessonCompletedInMemory(lesson, dur);
        persistResumeSnapshot(lesson, 0, dur, true);
        onAdvance();
      };

      audio.onerror = () => {
        if (fallbackText) {
          playWithSpeechFallback(lesson, fallbackText, onAdvance);
        } else {
          setIsLoading(false);
          setIsPlaying(false);
        }
      };

      await audio.play();
    },
    [markLessonCompletedInMemory, persistResumeSnapshot, playWithSpeechFallback, updateMediaSession]
  );

  const playInternalLesson = useCallback(
    async (lesson: AudioLessonItem, startTime = 0, activeQueue?: AudioLessonItem[], activeIdx?: number) => {
      cleanupCurrentAudio();
      setIsPlayerDismissed(false);
      const enrichedLesson: AudioLessonItem = {
        ...lesson,
        artworkSrc: lesson.artworkSrc || inferDefaultArtwork(lesson),
      };
      setCurrentLesson(enrichedLesson);
      if (activeQueue) setQueue(activeQueue);
      if (typeof activeIdx === "number") setQueueIndex(activeIdx);

      const cleanedText = cleanTextForSpeech(enrichedLesson.text);
      if (!cleanedText) return;

      setIsLoading(true);
      const targetVoice = stateRef.current.voiceId;

      const handleAutoAdvance = () => {
        const { autoPlayNext: auto, queue: q, queueIndex: idx, tourState: tState } = stateRef.current;
        if (auto && q.length > 1 && idx + 1 < q.length) {
          const nextIdx = idx + 1;
          playInternalLesson(q[nextIdx], 0, q, nextIdx);
        } else if (tState.active && idx + 1 >= q.length) {
          setTourState((prev) => ({ ...prev, spotlightVisible: prev.spotlightVisible }));
        }
      };

      try {
        // 1. Check client IndexedDB persistent audio vault first
        let blob = await getCachedAudioBlob(cleanedText, targetVoice);
        let source: AudioPlaybackSource = "indexeddb-cache";

        if (blob) {
          touchCachedAudioPlayed(cleanedText, targetVoice);
        } else {
          // 2. Fetch via Unified Neural Audio Proxy
          const response = await fetch("/api/audio/tts", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              text: cleanedText,
              voiceId: targetVoice,
            }),
          });

          if (!response.ok) {
            throw new Error(`TTS unavailable (${response.status})`);
          }

          const engineHeader = response.headers.get("X-Audio-Engine") || "";
          blob = await response.blob();
          source = engineHeader.includes("elevenlabs") ? "elevenlabs-api" : "gemini-neural";

          saveCachedAudioBlob(cleanedText, targetVoice, blob, {
            lessonId: enrichedLesson.id,
            title: enrichedLesson.title,
            module: enrichedLesson.module,
            domainId: enrichedLesson.domainId,
            mimeType: blob.type || (source === "gemini-neural" ? "audio/wav" : "audio/mpeg"),
            engine: engineHeader || source,
          }).then(() => {
            refreshAudioLibrary();
          });
        }

        await attachAndPlayBlob(enrichedLesson, blob, source, startTime, handleAutoAdvance, cleanedText);
      } catch {
        playWithSpeechFallback(enrichedLesson, cleanedText, handleAutoAdvance);
      }
    },
    [attachAndPlayBlob, cleanupCurrentAudio, playWithSpeechFallback, refreshAudioLibrary]
  );

  const playAudioBlob = useCallback(
    async (
      lesson: AudioLessonItem,
      blob: Blob,
      sourceLabel: AudioPlaybackSource = "gemini-podcast",
      startTime = 0
    ) => {
      cleanupCurrentAudio();
      setIsPlayerDismissed(false);
      const enrichedLesson: AudioLessonItem = {
        ...lesson,
        artworkSrc: lesson.artworkSrc || inferDefaultArtwork(lesson),
      };
      setCurrentLesson(enrichedLesson);
      setQueue((prev) => {
        const existsIdx = prev.findIndex((item) => item.id === enrichedLesson.id);
        if (existsIdx !== -1) {
          setQueueIndex(existsIdx);
          return prev;
        }
        setQueueIndex(0);
        return [enrichedLesson, ...prev.slice(0, 14)];
      });
      setIsLoading(true);

      const cleanedText = cleanTextForSpeech(enrichedLesson.text);
      saveCachedAudioBlob(cleanedText || enrichedLesson.title, stateRef.current.voiceId, blob, {
        lessonId: enrichedLesson.id,
        title: enrichedLesson.title,
        module: enrichedLesson.module,
        domainId: enrichedLesson.domainId,
        mimeType: blob.type || "audio/wav",
        engine: sourceLabel || "gemini-podcast",
      }).then(() => refreshAudioLibrary());

      const handleAutoAdvance = () => {
        const { autoPlayNext: auto, queue: q, queueIndex: idx } = stateRef.current;
        if (auto && q.length > 1 && idx + 1 < q.length) {
          const nextIdx = idx + 1;
          playInternalLesson(q[nextIdx], 0, q, nextIdx);
        }
      };

      try {
        await attachAndPlayBlob(enrichedLesson, blob, sourceLabel, startTime, handleAutoAdvance, cleanedText);
      } catch {
        setIsLoading(false);
        setIsPlaying(false);
      }
    },
    [attachAndPlayBlob, cleanupCurrentAudio, playInternalLesson, refreshAudioLibrary]
  );

  const saveAndPlayPodcastEpisode = useCallback(
    async (input: {
      title: string;
      topic: string;
      pillar: string;
      tag?: string;
      lengthPreset: "brief" | "deep";
      turns: PodcastTurn[];
      audioBase64: string;
      mimeType?: string;
      durationSeconds?: number;
      engine?: string;
    }): Promise<SavedPodcastEpisode> => {
      const episodeId = `ep-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
      const transcriptSummary = input.turns.map((t) => `${t.speaker}: ${t.text}`).join(" ") || input.topic;
      const cleanedText = cleanTextForSpeech(transcriptSummary);
      const podcastVoiceKey = `dual-host-${input.lengthPreset}`;
      const cacheKey = getCacheKey(cleanedText || input.title, podcastVoiceKey);
      const wavBlob = base64ToBlob(input.audioBase64, input.mimeType || "audio/wav");

      await saveCachedAudioBlob(cleanedText || input.title, podcastVoiceKey, wavBlob, {
        lessonId: episodeId,
        title: input.title,
        module: "Dual-Host AI Podcast (Alex & Maya)",
        mimeType: input.mimeType || "audio/wav",
        engine: input.engine || "gemini-3.8-flash-tts",
      });

      const resolvedDurationSeconds =
        typeof input.durationSeconds === "number" && input.durationSeconds > 0
          ? Math.round(input.durationSeconds)
          : Math.max(18, Math.round(cleanedText.split(/\s+/).length / 2.6));

      const nowIso = new Date().toISOString();
      const episode: SavedPodcastEpisode = {
        id: episodeId,
        title: input.title,
        topic: input.topic,
        pillar: input.pillar || inferPillarFromDomainOrTopic(undefined, input.topic),
        tag: input.tag || (input.lengthPreset === "deep" ? "Deep Dive" : "Briefing"),
        lengthPreset: input.lengthPreset,
        turns: input.turns,
        audioCacheKey: cacheKey,
        durationSeconds: resolvedDurationSeconds,
        progressSeconds: 0,
        completed: false,
        isPinned: false,
        createdAt: nowIso,
        lastPlayedAt: nowIso,
      };

      await savePodcastEpisode(episode);
      setSavedEpisodes((prev) => [episode, ...prev.filter((e) => e.id !== episode.id)]);

      if (auth.currentUser?.uid) {
        savePodcastEpisodeToFirestore(auth.currentUser.uid, episode).catch(() => {});
      }

      const lessonItem: AudioLessonItem = {
        id: episodeId,
        episodeId,
        title: input.title,
        module: "Dual-Host AI Podcast (Alex & Maya)",
        subtitle: input.topic,
        text: transcriptSummary,
        turns: input.turns,
        artworkSrc: podcastShowCover,
        lengthPreset: input.lengthPreset,
        pillar: episode.pillar,
        tag: episode.tag,
      };

      await playAudioBlob(lessonItem, wavBlob, "gemini-podcast", 0);
      return episode;
    },
    [playAudioBlob]
  );

  const playSavedEpisode = useCallback(
    async (episode: SavedPodcastEpisode, options?: { restart?: boolean }) => {
      triggerHaptic("light");
      const transcriptSummary = episode.turns.map((t) => `${t.speaker}: ${t.text}`).join(" ") || episode.topic;
      const startAt =
        !options?.restart &&
        episode.progressSeconds > 2 &&
        episode.durationSeconds > 5 &&
        episode.progressSeconds < episode.durationSeconds - 2
          ? episode.progressSeconds
          : 0;

      const lessonItem: AudioLessonItem = {
        id: episode.id,
        episodeId: episode.id,
        title: episode.title,
        module: "Dual-Host AI Podcast (Alex & Maya)",
        subtitle: episode.topic,
        text: transcriptSummary,
        turns: episode.turns,
        artworkSrc: podcastShowCover,
        lengthPreset: episode.lengthPreset,
        pillar: episode.pillar,
        tag: episode.tag,
      };

      const cached = episode.audioCacheKey
        ? await getCachedAudioBlobByKey(episode.audioCacheKey)
        : null;

      if (cached?.blob) {
        await playAudioBlob(lessonItem, cached.blob, "indexeddb-cache", startAt);
        return;
      }

      // Re-synthesize cleanly from persisted turns if synced across devices & cache locally offline
      setIsLoading(true);
      try {
        const token = await auth.currentUser?.getIdToken().catch(() => undefined);
        const res = await fetch("/api/audio/podcast", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({
            topic: episode.topic,
            title: episode.title,
            lengthPreset: episode.lengthPreset,
            turns: episode.turns,
          }),
        });
        const data = await res.json();
        if (res.ok && data.audioBase64) {
          const blob = base64ToBlob(data.audioBase64, data.mimeType || "audio/wav");
          const cleanedText = cleanTextForSpeech(transcriptSummary);
          const podcastVoiceKey = `dual-host-${episode.lengthPreset}`;
          const newCacheKey = getCacheKey(cleanedText || episode.title, podcastVoiceKey);

          await saveCachedAudioBlob(cleanedText || episode.title, podcastVoiceKey, blob, {
            lessonId: episode.id,
            title: episode.title,
            module: "Dual-Host AI Podcast (Alex & Maya)",
            mimeType: data.mimeType || "audio/wav",
            engine: data.engine || "gemini-3.8-flash-tts",
          });

          const updatedEpisode: SavedPodcastEpisode = {
            ...episode,
            audioCacheKey: newCacheKey,
            durationSeconds:
              typeof data.durationSeconds === "number" && data.durationSeconds > 0
                ? Math.round(data.durationSeconds)
                : episode.durationSeconds,
            lastPlayedAt: new Date().toISOString(),
          };
          await savePodcastEpisode(updatedEpisode);
          setSavedEpisodes((prev) => prev.map((e) => (e.id === episode.id ? updatedEpisode : e)));
          if (auth.currentUser?.uid) {
            savePodcastEpisodeToFirestore(auth.currentUser.uid, updatedEpisode).catch(() => {});
          }

          await playAudioBlob(lessonItem, blob, "gemini-podcast", startAt);
          return;
        }
      } catch {
        // fall back to speech synthesis below
      }
      await playInternalLesson(lessonItem, startAt);
    },
    [playAudioBlob, playInternalLesson]
  );

  const togglePinEpisode = useCallback(async (episodeId: string) => {
    triggerHaptic("light");
    const updated = await togglePinPodcastEpisode(episodeId);
    if (updated) {
      setSavedEpisodes((prev) =>
        prev
          .map((ep) => (ep.id === episodeId ? updated : ep))
          .sort((a, b) => Number(b.isPinned) - Number(a.isPinned) || b.lastPlayedAt.localeCompare(a.lastPlayedAt))
      );
      if (auth.currentUser?.uid) {
        savePodcastEpisodeToFirestore(auth.currentUser.uid, updated).catch(() => {});
      }
    }
  }, []);

  const deleteEpisode = useCallback(async (episodeId: string) => {
    triggerHaptic("medium");
    await deletePodcastEpisode(episodeId);
    setSavedEpisodes((prev) => prev.filter((ep) => ep.id !== episodeId));
    if (auth.currentUser?.uid) {
      deletePodcastEpisodeInFirestore(auth.currentUser.uid, episodeId).catch(() => {});
    }
  }, []);

  const togglePlayPause = useCallback(() => {
    triggerHaptic("light");
    const lesson = stateRef.current.currentLesson;
    if (!lesson) return;

    if (audioRef.current) {
      if (audioRef.current.paused) {
        audioRef.current.play().catch(() => {});
      } else {
        audioRef.current.pause();
      }
      return;
    }

    if (isPlaying) {
      cleanupCurrentAudio();
      setIsPlaying(false);
    } else {
      playInternalLesson(lesson, stateRef.current.currentTime);
    }
  }, [cleanupCurrentAudio, isPlaying, playInternalLesson]);

  const pauseAudio = useCallback(() => {
    if (audioRef.current && !audioRef.current.paused) {
      audioRef.current.pause();
    } else {
      cleanupCurrentAudio();
      setIsPlaying(false);
    }
  }, [cleanupCurrentAudio]);

  const stopAudio = useCallback(() => {
    cleanupCurrentAudio();
    setIsPlaying(false);
    setIsLoading(false);
    setCurrentTime(0);
    if (stateRef.current.currentLesson) {
      persistResumeSnapshot(stateRef.current.currentLesson, 0, stateRef.current.duration, true);
    }
  }, [cleanupCurrentAudio, persistResumeSnapshot]);

  const playLesson = useCallback(
    async (lesson: AudioLessonItem, options?: { startTime?: number; toggleIfSame?: boolean }) => {
      triggerHaptic("light");
      const sameLesson = stateRef.current.currentLesson?.id === lesson.id;
      if (options?.toggleIfSame && sameLesson && (isPlaying || isLoading)) {
        if (audioRef.current) {
          audioRef.current.pause();
        } else {
          stopAudio();
        }
        return;
      }
      if (options?.toggleIfSame && sameLesson && audioRef.current && audioRef.current.paused) {
        await audioRef.current.play().catch(() => {});
        return;
      }
      await playInternalLesson(lesson, options?.startTime ?? 0, [lesson], 0);
    },
    [isLoading, isPlaying, playInternalLesson, stopAudio]
  );

  const playQueue = useCallback(
    async (lessons: AudioLessonItem[], startIndex = 0) => {
      if (!lessons.length) return;
      triggerHaptic("medium");
      const safeIdx = Math.max(0, Math.min(startIndex, lessons.length - 1));
      await playInternalLesson(lessons[safeIdx], 0, lessons, safeIdx);
    },
    [playInternalLesson]
  );

  const enqueueLesson = useCallback((lesson: AudioLessonItem) => {
    triggerHaptic("light");
    setQueue((prev) => {
      const filtered = prev.filter((item) => item.id !== lesson.id);
      return [...filtered, lesson].slice(0, 30);
    });
  }, []);

  const playNextLesson = useCallback((lesson: AudioLessonItem) => {
    triggerHaptic("light");
    setQueue((prev) => {
      const idx = stateRef.current.queueIndex;
      const filtered = prev.filter((item) => item.id !== lesson.id);
      const insertAt = Math.min(filtered.length, Math.max(0, idx + 1));
      const next = [...filtered];
      next.splice(insertAt, 0, lesson);
      return next.slice(0, 30);
    });
  }, []);

  const removeFromQueue = useCallback((index: number) => {
    triggerHaptic("light");
    setQueue((prev) => {
      if (index < 0 || index >= prev.length) return prev;
      const next = prev.filter((_, i) => i !== index);
      setQueueIndex((curIdx) => {
        if (index < curIdx) return Math.max(0, curIdx - 1);
        if (curIdx >= next.length) return Math.max(0, next.length - 1);
        return curIdx;
      });
      return next;
    });
  }, []);

  const reorderQueue = useCallback((fromIdx: number, toIdx: number) => {
    triggerHaptic("light");
    setQueue((prev) => {
      if (
        fromIdx < 0 ||
        toIdx < 0 ||
        fromIdx >= prev.length ||
        toIdx >= prev.length ||
        fromIdx === toIdx
      ) {
        return prev;
      }
      const next = [...prev];
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, moved);
      const curId = stateRef.current.currentLesson?.id;
      if (curId) {
        const newIdx = next.findIndex((i) => i.id === curId);
        if (newIdx !== -1) setQueueIndex(newIdx);
      }
      return next;
    });
  }, []);

  const playCachedRecord = useCallback(
    async (record: { key: string; title: string; module: string; text?: string; textPreview?: string; domainId?: string; lessonId?: string }) => {
      triggerHaptic("light");
      const cached = await getCachedAudioBlobByKey(record.key);
      if (cached?.blob) {
        const item: AudioLessonItem = {
          id: cached.record.lessonId || cached.record.key,
          title: cached.record.title,
          module: cached.record.module,
          domainId: cached.record.domainId,
          text: cached.record.text || cached.record.textPreview,
        };
        await playAudioBlob(item, cached.blob, "indexeddb-cache");
      } else {
        const item: AudioLessonItem = {
          id: record.lessonId || record.key,
          title: record.title,
          module: record.module,
          domainId: record.domainId,
          text: record.text || record.textPreview || record.title,
        };
        await playLesson(item);
      }
    },
    [playAudioBlob, playLesson]
  );

  const previewVoice = useCallback(
    async (vId: string) => {
      triggerHaptic("light");
      const target = ELEVENLABS_VOICES.find((v) => v.id === vId) || ELEVENLABS_VOICES[0];
      const previewText = `Hello, I'm ${target.name}, your ${target.role}. Ready for your AWS training.`;

      const previewLesson: AudioLessonItem = {
        id: `voice-preview-${target.id}`,
        title: `${target.name} · Voice Sample`,
        module: "Voice Audition",
        text: previewText,
      };

      setVoiceIdState(target.id);
      saveAudioMemoryState({ voiceId: target.id });

      try {
        const res = await fetch("/api/audio/tts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            text: previewText,
            voiceId: target.id,
          }),
        });
        if (res.ok) {
          const blob = await res.blob();
          await playAudioBlob(previewLesson, blob, "elevenlabs-api");
          return;
        }
      } catch {}

      playWithSpeechFallback(previewLesson, previewText, () => {});
    },
    [playAudioBlob, playWithSpeechFallback]
  );

  const resumeLastLesson = useCallback(async () => {
    const resume = resumableLesson;
    if (!resume) return;
    triggerHaptic("light");
    const item: AudioLessonItem = {
      id: resume.id,
      title: resume.title,
      module: resume.module,
      text: resume.text,
      domainId: resume.domainId,
      subtitle: resume.subtitle,
    };
    const startAt = resume.duration > 3 && resume.currentTime < resume.duration - 2 ? resume.currentTime : 0;
    await playInternalLesson(item, startAt, [item], 0);
  }, [playInternalLesson, resumableLesson]);

  const seekTo = useCallback(
    (seconds: number) => {
      const clamped = Math.max(0, Math.min(seconds, stateRef.current.duration || seconds));
      setCurrentTime(clamped);
      if (audioRef.current && isFinite(audioRef.current.duration)) {
        audioRef.current.currentTime = clamped;
      }
      if (stateRef.current.currentLesson) {
        persistResumeSnapshot(stateRef.current.currentLesson, clamped, stateRef.current.duration, true);
      }
    },
    [persistResumeSnapshot]
  );

  const transcriptSegments = useMemo(
    () => buildTranscriptSegments(currentLesson),
    [currentLesson]
  );

  const activeSegmentIndex = useMemo(() => {
    if (transcriptSegments.length === 0) return -1;
    if (!duration || duration <= 0) return 0;
    const ratio = Math.max(0, Math.min(1, currentTime / duration));
    const idx = transcriptSegments.findIndex(
      (seg) => ratio >= seg.startRatio && ratio < seg.endRatio
    );
    if (idx !== -1) return idx;
    return ratio >= 0.99 ? transcriptSegments.length - 1 : 0;
  }, [transcriptSegments, currentTime, duration]);

  const seekToSegment = useCallback(
    (segmentIndex: number) => {
      const seg = transcriptSegments[segmentIndex];
      if (!seg) return;
      triggerHaptic("light");
      const dur = stateRef.current.duration || 0;
      if (dur > 0) {
        seekTo(seg.startRatio * dur);
      }
    },
    [transcriptSegments, seekTo]
  );

  const skipBy = useCallback(
    (deltaSeconds: number) => {
      triggerHaptic("light");
      seekTo(stateRef.current.currentTime + deltaSeconds);
    },
    [seekTo]
  );

  const skipNext = useCallback(() => {
    const { queue: q, queueIndex: idx } = stateRef.current;
    if (idx + 1 < q.length) {
      triggerHaptic("light");
      playInternalLesson(q[idx + 1], 0, q, idx + 1);
    }
  }, [playInternalLesson]);

  const skipPrev = useCallback(() => {
    const { queue: q, queueIndex: idx, currentTime: cur } = stateRef.current;
    if (cur > 3 && audioRef.current) {
      audioRef.current.currentTime = 0;
      setCurrentTime(0);
      return;
    }
    if (idx > 0) {
      triggerHaptic("light");
      playInternalLesson(q[idx - 1], 0, q, idx - 1);
    }
  }, [playInternalLesson]);

  // Spotlight Tour Controller Methods
  const registerTourNavigation = useCallback((handlers: TourNavigationHandlers) => {
    tourNavRef.current = handlers;
  }, []);

  const buildTourAudioItems = useCallback((): AudioLessonItem[] => {
    return TOUR_STOPS.map((stop) => ({
      id: stop.id,
      title: `${stop.step}. ${stop.title}`,
      module: "Interactive Spotlight Tour",
      subtitle: stop.subtitle,
      text: stop.script,
      artworkSrc: tourGuideCover,
      pillar: stop.tourTargetKey === "agents" ? "operational_excellence" : undefined,
    }));
  }, []);

  const jumpToTourStop = useCallback(
    async (index: number) => {
      const clampedIdx = Math.max(0, Math.min(TOUR_STOPS.length - 1, index));
      const stop = TOUR_STOPS[clampedIdx];
      triggerHaptic("medium");
      setIsTourModalOpen(false);
      setIsDrawerOpen(false);
      setTourState({
        active: true,
        spotlightVisible: true,
        stopIndex: clampedIdx,
        totalStops: TOUR_STOPS.length,
        currentStop: stop,
      });
      navigateForTourStop(stop);
      const items = buildTourAudioItems();
      await playInternalLesson(items[clampedIdx], 0, items, clampedIdx);
    },
    [buildTourAudioItems, navigateForTourStop, playInternalLesson]
  );

  const startSpotlightTour = useCallback(
    async (startIndex = 0) => {
      await jumpToTourStop(startIndex);
    },
    [jumpToTourStop]
  );

  const nextTourStop = useCallback(async () => {
    const nextIdx = Math.min(TOUR_STOPS.length - 1, stateRef.current.tourState.stopIndex + 1);
    await jumpToTourStop(nextIdx);
  }, [jumpToTourStop]);

  const prevTourStop = useCallback(async () => {
    const prevIdx = Math.max(0, stateRef.current.tourState.stopIndex - 1);
    await jumpToTourStop(prevIdx);
  }, [jumpToTourStop]);

  const expandTourStudio = useCallback(() => {
    triggerHaptic("light");
    setTourState((prev) => ({
      ...prev,
      spotlightVisible: false,
    }));
    setIsTourModalOpen(true);
  }, []);

  const exitSpotlightTour = useCallback(() => {
    triggerHaptic("light");
    tourNavRef.current?.onCloseConfidenceHub?.();
    setTourState({
      active: false,
      spotlightVisible: false,
      stopIndex: 0,
      totalStops: TOUR_STOPS.length,
      currentStop: null,
    });
    pauseAudio();
  }, [pauseAudio]);

  useEffect(() => {
    if (typeof navigator === "undefined" || !("mediaSession" in navigator)) return;
    try {
      navigator.mediaSession.setActionHandler("play", () => togglePlayPause());
      navigator.mediaSession.setActionHandler("pause", () => pauseAudio());
      navigator.mediaSession.setActionHandler("nexttrack", () => skipNext());
      navigator.mediaSession.setActionHandler("previoustrack", () => skipPrev());
      navigator.mediaSession.setActionHandler("seekbackward", (d) =>
        seekTo(stateRef.current.currentTime - (d?.seekOffset || 15))
      );
      navigator.mediaSession.setActionHandler("seekforward", (d) =>
        seekTo(stateRef.current.currentTime + (d?.seekOffset || 15))
      );
    } catch {
      // ignore unsupported MediaSession actions
    }
  }, [pauseAudio, seekTo, skipNext, skipPrev, togglePlayPause]);

  const setVoiceId = useCallback((id: string) => {
    setVoiceIdState(id);
    saveAudioMemoryState({ voiceId: id });
  }, []);

  const setPlaybackRate = useCallback((rate: number) => {
    const clamped = Math.min(2.0, Math.max(0.75, rate));
    setPlaybackRateState(clamped);
    if (audioRef.current) {
      audioRef.current.playbackRate = clamped;
    }
    saveAudioMemoryState({ playbackRate: clamped });
  }, []);

  const setPitch = useCallback((newPitch: number) => {
    const clamped = Math.max(0.6, Math.min(1.5, Number(newPitch.toFixed(2))));
    setPitchState(clamped);
    saveAudioMemoryState({ pitch: clamped });
    triggerHaptic("light");
  }, []);

  const setVolume = useCallback((vol: number) => {
    const clamped = Math.min(1.0, Math.max(0.0, vol));
    setVolumeState(clamped);
    if (audioRef.current) {
      audioRef.current.volume = clamped;
    }
    saveAudioMemoryState({ volume: clamped });
  }, []);

  const setAutoPlayNext = useCallback((auto: boolean) => {
    setAutoPlayNextState(auto);
    saveAudioMemoryState({ autoPlayNext: auto });
  }, []);

  const setAmbientMode = useCallback((mode: AmbientSoundscapeMode) => {
    triggerHaptic("light");
    setAmbientModeState(mode);
    ambientAudioEngine.setMode(mode);
  }, []);

  const setAmbientVolume = useCallback((vol: number) => {
    const clamped = Math.max(0, Math.min(1, vol));
    setAmbientVolumeState(clamped);
    ambientAudioEngine.setVolume(clamped);
  }, []);

  const setSleepTimerMinutes = useCallback((minutes: number | null) => {
    triggerHaptic("light");
    setSleepTimerMinutesState(minutes);
    setSleepSecondsRemaining(minutes ? minutes * 60 : null);
  }, []);

  const precacheLessons = useCallback(
    async (lessons: AudioLessonItem[], label = "Lesson Deck") => {
      const targetVoice = stateRef.current.voiceId;
      let cached = 0;
      let skipped = 0;
      let failed = 0;

      setPrecacheProgress({ active: true, done: 0, total: lessons.length, label });

      for (let i = 0; i < lessons.length; i++) {
        const lesson = lessons[i];
        const cleaned = cleanTextForSpeech(lesson.text);
        if (!cleaned) {
          skipped++;
          setPrecacheProgress({ active: true, done: i + 1, total: lessons.length, label });
          continue;
        }

        const existing = await getCachedAudioBlob(cleaned, targetVoice);
        if (existing) {
          skipped++;
          setPrecacheProgress({ active: true, done: i + 1, total: lessons.length, label });
          continue;
        }

        try {
          const response = await fetch("/api/audio/tts", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ text: cleaned, voiceId: targetVoice }),
          });
          if (!response.ok) {
            failed++;
            if (response.status === 400 || response.status === 401) {
              setPrecacheProgress({ active: false, done: i + 1, total: lessons.length, label });
              await refreshAudioLibrary();
              return { cached, skipped, failed };
            }
          } else {
            const blob = await response.blob();
            await saveCachedAudioBlob(cleaned, targetVoice, blob, {
              lessonId: lesson.id,
              title: lesson.title,
              module: lesson.module,
              domainId: lesson.domainId,
              mimeType: blob.type || "audio/wav",
              engine: response.headers.get("X-Audio-Engine") || "gemini-neural",
            });
            cached++;
          }
        } catch {
          failed++;
        }

        setPrecacheProgress({ active: true, done: i + 1, total: lessons.length, label });
      }

      setPrecacheProgress(null);
      await refreshAudioLibrary();
      return { cached, skipped, failed };
    },
    [refreshAudioLibrary]
  );

  const removeCachedLesson = useCallback(
    async (cacheKey: string) => {
      await deleteCachedLesson(cacheKey);
      await refreshAudioLibrary();
    },
    [refreshAudioLibrary]
  );

  const clearAllAudioCache = useCallback(async () => {
    await clearAudioCache();
    await refreshAudioLibrary();
  }, [refreshAudioLibrary]);

  return (
    <AudioLessonContext.Provider
      value={{
        currentLesson,
        queue,
        queueIndex,
        isPlaying,
        isLoading,
        currentTime,
        duration,
        audioSource,
        voiceId,
        playbackRate,
        pitch,
        volume,
        autoPlayNext,
        ambientMode,
        ambientVolume,
        sleepTimerMinutes,
        sleepSecondsRemaining,
        listenedLessonIds,
        resumableLesson,
        cachedLessons,
        savedEpisodes,
        cacheStats,
        serverStatus,
        isDrawerOpen,
        isTourModalOpen,
        isPlayerDismissed,
        precacheProgress,
        transcriptSegments,
        activeSegmentIndex,
        tourState,
        setIsDrawerOpen,
        setIsTourModalOpen,
        setIsPlayerDismissed,
        playLesson,
        playAudioBlob,
        playCachedRecord,
        playQueue,
        enqueueLesson,
        playNextLesson,
        removeFromQueue,
        reorderQueue,
        saveAndPlayPodcastEpisode,
        playSavedEpisode,
        togglePinEpisode,
        deleteEpisode,
        refreshEpisodes,
        previewVoice,
        resumeLastLesson,
        togglePlayPause,
        pauseAudio,
        stopAudio,
        seekTo,
        seekToSegment,
        skipBy,
        skipNext,
        skipPrev,
        setVoiceId,
        setPlaybackRate,
        setPitch,
        setVolume,
        setAutoPlayNext,
        setAmbientMode,
        setAmbientVolume,
        setSleepTimerMinutes,
        precacheLessons,
        removeCachedLesson,
        clearAllAudioCache,
        refreshAudioLibrary,
        registerTourNavigation,
        startSpotlightTour,
        nextTourStop,
        prevTourStop,
        jumpToTourStop,
        expandTourStudio,
        exitSpotlightTour,
      }}
    >
      {children}
    </AudioLessonContext.Provider>
  );
};

export function useAudioLesson(): AudioLessonContextValue {
  const ctx = useContext(AudioLessonContext);
  if (!ctx) {
    throw new Error("useAudioLesson must be used inside <AudioLessonProvider>");
  }
  return ctx;
}
