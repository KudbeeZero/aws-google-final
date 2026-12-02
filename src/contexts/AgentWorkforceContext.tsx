import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from "react";
import {
  CertTrack,
  AwsPillarId,
  WorkforceAgentId,
  SharedAgentMemoryState,
  StudyMemoryEvent,
  AgentHandoff,
  SmartBubbleNotification,
  AWS_SIX_PILLARS,
  WORKFORCE_AGENTS,
} from "../types/workforce";
import {
  auth,
  getWorkforceMemoryFromFirestore,
  saveWorkforceMemoryToFirestore,
  getAgentHandoffsFromFirestore,
  saveAgentHandoffToFirestore,
  resolveAgentHandoffInFirestore,
} from "../lib/firebase";

const STORAGE_KEY = "cloudmaster_agent_workforce_memory_v1";

// Lets sign-out push a pending (debounced) memory sync before the local copy is wiped.
let flushPendingSync: (() => Promise<boolean>) | null = null;
// Resolves true when nothing was pending or the pending sync reached the cloud.
export const flushWorkforceMemory = async (): Promise<boolean> => (flushPendingSync ? flushPendingSync() : true);

const createInitialPillarScores = (): SharedAgentMemoryState["pillarScores"] => ({
  operational_excellence: { attempts: 0, correct: 0, score: 58 },
  security: { attempts: 0, correct: 0, score: 62 },
  reliability: { attempts: 0, correct: 0, score: 60 },
  performance_efficiency: { attempts: 0, correct: 0, score: 59 },
  cost_optimization: { attempts: 0, correct: 0, score: 61 },
  sustainability: { attempts: 0, correct: 0, score: 52 },
});

const createDefaultMemory = (): SharedAgentMemoryState => ({
  activeCertTrack: "CLF-C02",
  pillarScores: createInitialPillarScores(),
  weakConcepts: [],
  recentEvents: [],
  handoffs: [
    {
      id: "init-handoff-1",
      fromAgent: "archie",
      toAgent: "guardian",
      pillar: "security",
      certTrack: "CLF-C02",
      summary: "All 7 specialist agents are synchronized across the 6 AWS Well-Architected Pillars. Answer a question or explore a card to trigger live coaching.",
      recommendedTab: "question-bank",
      resolved: false,
      createdAt: new Date().toISOString(),
    },
  ],
  bubblePreferences: {
    muted: false,
    snoozeUntil: null,
    autoNarrate: false,
  },
  totalAudioLessonsCompleted: 0,
  avgReactionMs: 7400,
  lastSyncedAt: null,
});

export function inferPillarFromDomainOrTopic(domainId?: string, topic?: string): AwsPillarId {
  const hay = `${domainId || ""} ${topic || ""}`.toLowerCase();
  if (hay.includes("sustain") || hay.includes("carbon") || hay.includes("graviton") || hay.includes("green")) {
    return "sustainability";
  }
  if (hay.includes("cost") || hay.includes("billing") || hay.includes("pricing") || hay.includes("budget") || hay.includes("savings") || hay.includes("spot") || hay.includes("saa-cost")) {
    return "cost_optimization";
  }
  if (hay.includes("security") || hay.includes("iam") || hay.includes("kms") || hay.includes("waf") || hay.includes("shield") || hay.includes("guardduty") || hay.includes("saa-secure")) {
    return "security";
  }
  if (hay.includes("ops") || hay.includes("cloudformation") || hay.includes("config") || hay.includes("cloudwatch") || hay.includes("systems manager") || hay.includes("automation")) {
    return "operational_excellence";
  }
  if (hay.includes("perf") || hay.includes("cloudfront") || hay.includes("dax") || hay.includes("elasticache") || hay.includes("latency") || hay.includes("accelerator") || hay.includes("saa-performant")) {
    return "performance_efficiency";
  }
  return "reliability";
}

function getLeadAgentForPillar(pillar: AwsPillarId): WorkforceAgentId {
  const def = AWS_SIX_PILLARS.find((p) => p.id === pillar);
  return def ? def.leadAgent : "archie";
}

function getPeerHandoffAgent(lead: WorkforceAgentId, outcome: StudyMemoryEvent["outcome"]): WorkforceAgentId {
  if (outcome === "incorrect" || outcome === "review") {
    return lead === "trapmaster" ? "professor" : "trapmaster";
  }
  return lead === "professor" ? "archie" : "professor";
}

export interface CouncilConsultResponse {
  leadAgent: WorkforceAgentId;
  handoffToAgent: WorkforceAgentId;
  pillar: AwsPillarId;
  headline: string;
  councilAnswer: string;
  handoffSummary: string;
  audioScript: string;
  recommendedTab: string;
  fallback?: boolean;
}

export type WorkforceSyncStatus = "cloud" | "partial" | "offline";

interface AgentWorkforceContextValue {
  memory: SharedAgentMemoryState;
  activeCertTrack: CertTrack;
  setActiveCertTrack: (track: CertTrack) => void;
  activeBubble: SmartBubbleNotification | null;
  isMeshSheetOpen: boolean;
  setIsMeshSheetOpen: (open: boolean) => void;
  dispatchStudyEvent: (input: {
    sourceTab: string;
    pillar?: AwsPillarId;
    domainId?: string;
    topic: string;
    outcome: StudyMemoryEvent["outcome"];
    reactionMs?: number;
    certTrack?: CertTrack;
    customAudioScript?: string;
  }) => void;
  dismissBubble: () => void;
  snoozeBubbles: (minutes: number) => void;
  toggleMuteBubbles: () => void;
  resolveHandoff: (handoffId: string) => void;
  triggerPillarBubble: (pillar: AwsPillarId) => void;
  consultCouncil: (prompt: string) => Promise<CouncilConsultResponse>;
  isConsulting: boolean;
  isSyncingMemory: boolean;
  syncStatus: WorkforceSyncStatus;
}

const AgentWorkforceContext = createContext<AgentWorkforceContextValue | null>(null);

export const AgentWorkforceProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [memory, setMemory] = useState<SharedAgentMemoryState>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          ...createDefaultMemory(),
          ...parsed,
          pillarScores: { ...createInitialPillarScores(), ...(parsed.pillarScores || {}) },
          bubblePreferences: { ...createDefaultMemory().bubblePreferences, ...(parsed.bubblePreferences || {}) },
        };
      }
    } catch {}
    return createDefaultMemory();
  });

  const [activeBubble, setActiveBubble] = useState<SmartBubbleNotification | null>(null);
  const [isMeshSheetOpen, setIsMeshSheetOpen] = useState(false);
  const [isConsulting, setIsConsulting] = useState(false);
  const [isSyncingMemory, setIsSyncingMemory] = useState(false);
  const [syncStatus, setSyncStatus] = useState<WorkforceSyncStatus>("offline");

  const lastBubbleShownAtRef = useRef<number>(0);
  const syncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingHandoffRef = useRef<AgentHandoff | null>(null);
  const memoryRef = useRef<SharedAgentMemoryState>(memory);
  memoryRef.current = memory;

  // Persist locally on every update (guaranteed offline fallback)
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(memory));
    } catch {}
  }, [memory]);

  // Dual-DB load & timestamp-based reconciliation (PostgreSQL Cloud SQL + Firestore)
  useEffect(() => {
    const unsubscribe = auth.onAuthStateChanged(async (user) => {
      if (!user) {
        setSyncStatus("offline");
        return;
      }
      try {
        const token = await user.getIdToken();
        const [sqlRes, fsMemRes, fsHandoffsRes] = await Promise.allSettled([
          fetch("/api/workforce/memory", {
            headers: { Authorization: `Bearer ${token}` },
          }).then((r) => (r.ok ? r.json() : null)),
          getWorkforceMemoryFromFirestore(user.uid),
          getAgentHandoffsFromFirestore(user.uid),
        ]);

        const sqlData = sqlRes.status === "fulfilled" ? sqlRes.value : null;
        const sqlOk = Boolean(sqlData && !sqlData.fallback);
        const fsMem = fsMemRes.status === "fulfilled" ? fsMemRes.value : null;
        const fsOk = fsMemRes.status === "fulfilled";
        const fsHandoffs = fsHandoffsRes.status === "fulfilled" ? fsHandoffsRes.value : [];

        setSyncStatus(sqlOk && fsOk ? "cloud" : sqlOk || fsOk ? "partial" : "offline");

        const sqlMem = sqlData?.memory || null;
        const sqlHandoffs: AgentHandoff[] = Array.isArray(sqlData?.handoffs) ? sqlData.handoffs : [];

        const sqlTs = sqlMem?.lastSyncedAt ? Date.parse(sqlMem.lastSyncedAt) || 0 : 0;
        const fsTs = fsMem?.updatedAt ? Date.parse(fsMem.updatedAt) || 0 : 0;

        // Events recorded as a guest exist only in this browser: push them to the account after the merge.
        const pushLocalMemory = () => window.setTimeout(() => scheduleCloudSync(memoryRef.current), 1500);

        if (!sqlMem && !fsMem && fsHandoffs.length === 0 && sqlHandoffs.length === 0) {
          pushLocalMemory();
          return;
        }

        setMemory((prev) => {
          const prevTs = prev.lastSyncedAt ? Date.parse(prev.lastSyncedAt) || 0 : 0;
          const primary =
            fsTs >= sqlTs && fsMem
              ? {
                  cert: fsMem.activeCertTrack,
                  scores: fsMem.pillarScores,
                  weak: fsMem.weakConcepts,
                  events: fsMem.recentEvents,
                  prefs: fsMem.bubblePreferences,
                  audioCount: fsMem.totalAudioLessonsCompleted,
                  reactionMs: fsMem.avgReactionMs,
                  ts: fsMem.updatedAt,
                }
              : sqlMem
              ? {
                  cert: sqlMem.activeCertTrack,
                  scores: sqlMem.pillarScores,
                  weak: sqlMem.weakConcepts,
                  events: sqlMem.recentEvents,
                  prefs: sqlMem.bubblePreferences,
                  audioCount: sqlMem.totalAudioLessonsCompleted,
                  reactionMs: sqlMem.avgReactionMs,
                  ts: sqlMem.lastSyncedAt,
                }
              : null;

          // Merge events from all sources, deduplicated by id
          const eventMap = new Map<string, StudyMemoryEvent>();
          for (const ev of [
            ...(prev.recentEvents || []),
            ...(sqlMem?.recentEvents || []),
            ...(fsMem?.recentEvents || []),
          ]) {
            if (ev?.id && !eventMap.has(ev.id)) {
              eventMap.set(ev.id, ev);
            }
          }
          const mergedEvents = Array.from(eventMap.values())
            .sort((a, b) => (Date.parse(b.timestamp) || 0) - (Date.parse(a.timestamp) || 0))
            .slice(0, 40);

          // Merge handoffs across local, SQL, and Firestore; resolution wins
          const handoffMap = new Map<string, AgentHandoff>();
          const insertHandoff = (h: AgentHandoff) => {
            if (!h?.summary) return;
            const key = h.summary.trim().toLowerCase();
            const existing = handoffMap.get(key);
            if (!existing) {
              handoffMap.set(key, h);
            } else {
              handoffMap.set(key, {
                ...existing,
                id: /^\d+$/.test(h.id) ? h.id : existing.id,
                resolved: existing.resolved || h.resolved,
              });
            }
          };
          for (const h of [...sqlHandoffs, ...fsHandoffs, ...(prev.handoffs || [])]) {
            insertHandoff(h);
          }
          const mergedHandoffs = Array.from(handoffMap.values())
            .sort((a, b) => (Date.parse(b.createdAt) || 0) - (Date.parse(a.createdAt) || 0))
            .slice(0, 20);

          // If local state is strictly newer than both remote sources, keep local pillar scores
          const usePrimary = primary && Math.max(sqlTs, fsTs) >= prevTs;

          return {
            ...prev,
            activeCertTrack: (usePrimary && primary?.cert === "SAA-C03"
              ? "SAA-C03"
              : usePrimary && primary?.cert === "CLF-C02"
              ? "CLF-C02"
              : prev.activeCertTrack) as CertTrack,
            pillarScores:
              usePrimary && primary?.scores
                ? { ...prev.pillarScores, ...primary.scores }
                : prev.pillarScores,
            weakConcepts:
              usePrimary && Array.isArray(primary?.weak) && primary.weak.length > 0
                ? primary.weak
                : Array.from(new Set([...(prev.weakConcepts || []), ...(primary?.weak || [])])).slice(0, 20),
            recentEvents: mergedEvents.length > 0 ? mergedEvents : prev.recentEvents,
            handoffs: mergedHandoffs.length > 0 ? mergedHandoffs : prev.handoffs,
            bubblePreferences:
              usePrimary && primary?.prefs
                ? { ...prev.bubblePreferences, ...primary.prefs }
                : prev.bubblePreferences,
            totalAudioLessonsCompleted: Math.max(
              prev.totalAudioLessonsCompleted || 0,
              Number(sqlMem?.totalAudioLessonsCompleted) || 0,
              Number(fsMem?.totalAudioLessonsCompleted) || 0
            ),
            avgReactionMs:
              usePrimary && typeof primary?.reactionMs === "number" && primary.reactionMs > 0
                ? primary.reactionMs
                : prev.avgReactionMs,
            lastSyncedAt: primary?.ts || prev.lastSyncedAt || new Date().toISOString(),
          };
        });
        pushLocalMemory();
      } catch {
        setSyncStatus("offline");
      }
    });
    return () => unsubscribe();
  }, []);

  const scheduleCloudSync = useCallback((nextMem: SharedAgentMemoryState, newHandoff?: AgentHandoff) => {
    if (newHandoff) pendingHandoffRef.current = newHandoff;
    if (syncTimerRef.current) clearTimeout(syncTimerRef.current);

    const doSync = async (): Promise<boolean> => {
      const user = auth.currentUser;
      if (!user) {
        setSyncStatus("offline");
        return false;
      }
      let reached = false;
      try {
        setIsSyncingMemory(true);
        const token = await user.getIdToken();
        const handoffToSend = pendingHandoffRef.current;
        pendingHandoffRef.current = null;

        const [sqlRes, fsRes] = await Promise.allSettled([
          fetch("/api/workforce/memory", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              activeCertTrack: nextMem.activeCertTrack,
              pillarScores: nextMem.pillarScores,
              weakConcepts: nextMem.weakConcepts,
              recentEvents: nextMem.recentEvents.slice(0, 30),
              bubblePreferences: nextMem.bubblePreferences,
              totalAudioLessonsCompleted: nextMem.totalAudioLessonsCompleted,
              avgReactionMs: nextMem.avgReactionMs,
              newHandoff: handoffToSend || undefined,
            }),
          }).then((r) => (r.ok ? r.json() : null)),
          (async () => {
            const fsTs = await saveWorkforceMemoryToFirestore(user.uid, nextMem);
            if (handoffToSend) {
              await saveAgentHandoffToFirestore(user.uid, handoffToSend);
            }
            return fsTs;
          })(),
        ]);

        const sqlData = sqlRes.status === "fulfilled" ? sqlRes.value : null;
        const sqlOk = Boolean(sqlData?.saved);
        const fsOk = fsRes.status === "fulfilled";
        setSyncStatus(sqlOk && fsOk ? "cloud" : sqlOk || fsOk ? "partial" : "offline");
        reached = sqlOk || fsOk;

        const syncedAt =
          sqlData?.syncedAt ||
          (fsRes.status === "fulfilled" ? fsRes.value : null) ||
          new Date().toISOString();

        setMemory((curr) => ({
          ...curr,
          handoffs:
            handoffToSend && sqlData?.savedHandoffId
              ? curr.handoffs.map((h) =>
                  h.id === handoffToSend.id ? { ...h, id: sqlData.savedHandoffId } : h
                )
              : curr.handoffs,
          lastSyncedAt: syncedAt,
        }));
      } catch {
        setSyncStatus("offline");
      } finally {
        setIsSyncingMemory(false);
      }
      return reached;
    };
    flushPendingSync = async () => {
      if (!syncTimerRef.current) return true;
      clearTimeout(syncTimerRef.current);
      syncTimerRef.current = null;
      return doSync();
    };
    syncTimerRef.current = setTimeout(doSync, 1000);
  }, []);

  const setActiveCertTrack = useCallback(
    (track: CertTrack) => {
      setMemory((prev) => {
        if (prev.activeCertTrack === track) return prev;
        const next: SharedAgentMemoryState = {
          ...prev,
          activeCertTrack: track,
        };
        scheduleCloudSync(next);
        return next;
      });
    },
    [scheduleCloudSync]
  );

  const canShowContextualBubble = useCallback((prefs: SharedAgentMemoryState["bubblePreferences"]) => {
    if (prefs.muted) return false;
    if (prefs.snoozeUntil && Date.now() < prefs.snoozeUntil) return false;
    // Gentle cooldown so mobile bubbles never feel spammy (minimum 18s between nudges)
    if (Date.now() - lastBubbleShownAtRef.current < 18000) return false;
    return true;
  }, []);

  const dispatchStudyEvent = useCallback(
    (input: {
      sourceTab: string;
      pillar?: AwsPillarId;
      domainId?: string;
      topic: string;
      outcome: StudyMemoryEvent["outcome"];
      reactionMs?: number;
      certTrack?: CertTrack;
      customAudioScript?: string;
    }) => {
      const pillar = input.pillar || inferPillarFromDomainOrTopic(input.domainId, input.topic);
      const track = input.certTrack || memory.activeCertTrack;
      const leadAgent = getLeadAgentForPillar(pillar);
      const peerAgent = getPeerHandoffAgent(leadAgent, input.outcome);
      const pillarDef = AWS_SIX_PILLARS.find((p) => p.id === pillar)!;
      const leadProfile = WORKFORCE_AGENTS[leadAgent];
      const peerProfile = WORKFORCE_AGENTS[peerAgent];

      const event: StudyMemoryEvent = {
        id: `evt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        timestamp: new Date().toISOString(),
        sourceTab: input.sourceTab,
        certTrack: track,
        pillar,
        domainId: input.domainId,
        topic: input.topic.slice(0, 120),
        outcome: input.outcome,
        reactionMs: input.reactionMs,
      };

      let createdHandoff: AgentHandoff | undefined;

      setMemory((prev) => {
        const currentStat = prev.pillarScores[pillar] || { attempts: 0, correct: 0, score: 55 };
        const isScored = input.outcome === "correct" || input.outcome === "incorrect" || input.outcome === "mastered" || input.outcome === "review";
        const isPositive = input.outcome === "correct" || input.outcome === "mastered";

        const nextAttempts = isScored ? currentStat.attempts + 1 : currentStat.attempts;
        const nextCorrect = isPositive ? currentStat.correct + 1 : currentStat.correct;

        let nextScore = currentStat.score;
        if (input.outcome === "correct" || input.outcome === "mastered") {
          nextScore = Math.min(100, Math.round(currentStat.score + (100 - currentStat.score) * 0.14 + 2));
        } else if (input.outcome === "incorrect" || input.outcome === "review") {
          nextScore = Math.max(20, currentStat.score - 5);
        } else if (input.outcome === "explored" || input.outcome === "audio") {
          nextScore = Math.min(100, currentStat.score + 2);
        }

        const weakConcepts = [...prev.weakConcepts];
        if ((input.outcome === "incorrect" || input.outcome === "review") && !weakConcepts.includes(input.topic)) {
          weakConcepts.unshift(input.topic);
        } else if (isPositive) {
          const idx = weakConcepts.indexOf(input.topic);
          if (idx >= 0) weakConcepts.splice(idx, 1);
        }

        const nextHandoffs = [...prev.handoffs];
        if (input.outcome === "incorrect" || input.outcome === "review") {
          createdHandoff = {
            id: `ho-${Date.now()}`,
            fromAgent: leadAgent,
            toAgent: peerAgent,
            pillar,
            certTrack: track,
            summary: `${leadProfile.name} flagged "${input.topic.slice(0, 56)}" (${pillarDef.shortName}) and handed off a targeted drill to ${peerProfile.name}.`,
            recommendedTab: input.sourceTab === "question-bank" ? "vault" : "question-bank",
            resolved: false,
            createdAt: new Date().toISOString(),
          };
          nextHandoffs.unshift(createdHandoff);
        }

        const nextAvgReaction =
          input.reactionMs && input.reactionMs > 400 && input.reactionMs < 60000
            ? Math.round(prev.avgReactionMs * 0.75 + input.reactionMs * 0.25)
            : prev.avgReactionMs;

        const nextState: SharedAgentMemoryState = {
          ...prev,
          pillarScores: {
            ...prev.pillarScores,
            [pillar]: { attempts: nextAttempts, correct: nextCorrect, score: nextScore },
          },
          weakConcepts: weakConcepts.slice(0, 20),
          recentEvents: [event, ...prev.recentEvents].slice(0, 40),
          handoffs: nextHandoffs.slice(0, 20),
          totalAudioLessonsCompleted:
            input.outcome === "audio" ? prev.totalAudioLessonsCompleted + 1 : prev.totalAudioLessonsCompleted,
          avgReactionMs: nextAvgReaction,
        };

        // Decide whether to pop a smart contextual virtual bubble
        if (canShowContextualBubble(prev.bubblePreferences)) {
          if (input.outcome === "incorrect" || input.outcome === "review") {
            lastBubbleShownAtRef.current = Date.now();
            setActiveBubble({
              id: `bub-${Date.now()}`,
              agentId: leadAgent,
              handoffFromAgent: peerAgent,
              pillar,
              certTrack: track,
              headline: `${leadProfile.name} spotted a ${pillarDef.shortName} gap`,
              message: `${pillarDef.designPrinciples[0]} is the anchor here. ${peerProfile.name} queued a quick ${track} reinforcement drill for you.`,
              audioScript:
                input.customAudioScript ||
                `${leadProfile.name} here on the ${pillarDef.name} Pillar. Remember ${pillarDef.designPrinciples[0]} and key services like ${pillarDef.keyServices.slice(0, 3).join(", ")}. Tap Drill This whenever you are ready.`,
              actionLabel: "Drill This Pillar",
              actionTab: "question-bank",
              createdAt: Date.now(),
            });
          } else if (isPositive && nextCorrect > 0 && nextCorrect % 3 === 0) {
            lastBubbleShownAtRef.current = Date.now();
            setActiveBubble({
              id: `bub-${Date.now()}`,
              agentId: leadAgent,
              pillar,
              certTrack: track,
              headline: `${pillarDef.shortName} Pillar leveled up to ${nextScore}%`,
              message: `Clean streak on ${track}. Your CMI-16 readiness projection just climbed—keep building momentum.`,
              audioScript:
                input.customAudioScript ||
                `Nice work! ${leadProfile.name} updated your ${pillarDef.name} Pillar to ${nextScore} percent inside your 16-area exam confidence projection.`,
              actionLabel: "Open CMI-16 Hub",
              actionTab: "confidence-hub",
              createdAt: Date.now(),
            });
          }
        }

        scheduleCloudSync(nextState, createdHandoff);
        return nextState;
      });
    },
    [memory.activeCertTrack, canShowContextualBubble, scheduleCloudSync]
  );

  const triggerPillarBubble = useCallback(
    (pillar: AwsPillarId) => {
      const def = AWS_SIX_PILLARS.find((p) => p.id === pillar)!;
      const lead = WORKFORCE_AGENTS[def.leadAgent];
      lastBubbleShownAtRef.current = Date.now();
      setActiveBubble({
        id: `bub-manual-${Date.now()}`,
        agentId: def.leadAgent,
        pillar,
        certTrack: memory.activeCertTrack,
        headline: `${def.name} Pillar Briefing`,
        message: `${def.summary} Core services: ${def.keyServices.slice(0, 4).join(", ")}.`,
        audioScript: `${lead.name} with your ${def.name} Pillar briefing. ${def.summary} On your ${memory.activeCertTrack} exam, watch for ${def.keyServices.slice(0, 4).join(", ")}.`,
        actionLabel: `Practice ${def.shortName}`,
        actionTab: "question-bank",
        createdAt: Date.now(),
      });
    },
    [memory.activeCertTrack]
  );

  const dismissBubble = useCallback(() => setActiveBubble(null), []);

  const snoozeBubbles = useCallback(
    (minutes: number) => {
      setActiveBubble(null);
      setMemory((prev) => {
        const next: SharedAgentMemoryState = {
          ...prev,
          bubblePreferences: {
            ...prev.bubblePreferences,
            snoozeUntil: Date.now() + minutes * 60 * 1000,
          },
        };
        scheduleCloudSync(next);
        return next;
      });
    },
    [scheduleCloudSync]
  );

  const toggleMuteBubbles = useCallback(() => {
    setActiveBubble(null);
    setMemory((prev) => {
      const nextMuted = !prev.bubblePreferences.muted;
      const next: SharedAgentMemoryState = {
        ...prev,
        bubblePreferences: {
          ...prev.bubblePreferences,
          muted: nextMuted,
          snoozeUntil: nextMuted ? null : prev.bubblePreferences.snoozeUntil,
        },
      };
      scheduleCloudSync(next);
      return next;
    });
  }, [scheduleCloudSync]);

  const resolveHandoff = useCallback(
    (handoffId: string) => {
      const matched = memoryRef.current.handoffs.find((h) => h.id === handoffId);
      setMemory((prev) => {
        const next: SharedAgentMemoryState = {
          ...prev,
          handoffs: prev.handoffs.map((h) => (h.id === handoffId ? { ...h, resolved: true } : h)),
        };
        scheduleCloudSync(next);
        return next;
      });

      const user = auth.currentUser;
      if (user) {
        user
          .getIdToken()
          .then((token) =>
            Promise.allSettled([
              fetch(`/api/workforce/handoffs/${encodeURIComponent(handoffId)}/resolve`, {
                method: "POST",
                headers: {
                  "Content-Type": "application/json",
                  Authorization: `Bearer ${token}`,
                },
                body: JSON.stringify({ summary: matched?.summary || "" }),
              }),
              resolveAgentHandoffInFirestore(user.uid, handoffId),
            ])
          )
          .catch(() => {});
      }
    },
    [scheduleCloudSync]
  );

  const consultCouncil = useCallback(
    async (prompt: string): Promise<CouncilConsultResponse> => {
      setIsConsulting(true);
      try {
        const currentMem = memoryRef.current;
        const headers: Record<string, string> = { "Content-Type": "application/json" };
        if (auth.currentUser) {
          try {
            const token = await auth.currentUser.getIdToken();
            if (token) headers.Authorization = `Bearer ${token}`;
          } catch {}
        }

        const res = await fetch("/api/workforce/consult", {
          method: "POST",
          headers,
          body: JSON.stringify({
            prompt,
            certTrack: currentMem.activeCertTrack,
            sharedContext: {
              pillarScores: currentMem.pillarScores,
              weakConcepts: currentMem.weakConcepts.slice(0, 6),
              recentEvents: currentMem.recentEvents.slice(0, 5),
            },
          }),
        });
        const data = await res.json();
        const leadAgent = (WORKFORCE_AGENTS[data.leadAgent as WorkforceAgentId] ? data.leadAgent : "archie") as WorkforceAgentId;
        const handoffToAgent = (WORKFORCE_AGENTS[data.handoffToAgent as WorkforceAgentId] ? data.handoffToAgent : "guardian") as WorkforceAgentId;
        const pillar = (AWS_SIX_PILLARS.some((p) => p.id === data.pillar) ? data.pillar : "security") as AwsPillarId;

        const result: CouncilConsultResponse = {
          leadAgent,
          handoffToAgent,
          pillar,
          headline: data.headline || "AI Workforce Council Insight",
          councilAnswer: data.councilAnswer || "Align your architecture with the 6 AWS Well-Architected Pillars.",
          handoffSummary: data.handoffSummary || "Peer specialist queued a targeted follow-up.",
          audioScript: data.audioScript || data.councilAnswer || "Council briefing ready.",
          recommendedTab: data.recommendedTab || "question-bank",
          fallback: data.fallback,
        };

        const newHandoff: AgentHandoff = {
          id: data.handoffId ? String(data.handoffId) : `ho-consult-${Date.now()}`,
          fromAgent: leadAgent,
          toAgent: handoffToAgent,
          pillar,
          certTrack: currentMem.activeCertTrack,
          summary: result.handoffSummary,
          recommendedTab: result.recommendedTab,
          resolved: false,
          createdAt: new Date().toISOString(),
        };

        setMemory((prev) => {
          const next = {
            ...prev,
            handoffs: [newHandoff, ...prev.handoffs].slice(0, 20),
          };
          // If server already persisted the Cloud SQL handoff row, sync memory + Firestore without duplicate SQL insert
          scheduleCloudSync(next, data.handoffId ? undefined : newHandoff);
          return next;
        });

        if (data.handoffId && auth.currentUser) {
          saveAgentHandoffToFirestore(auth.currentUser.uid, newHandoff).catch(() => {});
        }

        lastBubbleShownAtRef.current = Date.now();
        setActiveBubble({
          id: `bub-consult-${Date.now()}`,
          agentId: leadAgent,
          handoffFromAgent: handoffToAgent,
          pillar,
          certTrack: currentMem.activeCertTrack,
          headline: result.headline,
          message: result.councilAnswer.slice(0, 190),
          audioScript: result.audioScript,
          actionLabel: "Open Drill",
          actionTab: result.recommendedTab,
          createdAt: Date.now(),
        });

        return result;
      } finally {
        setIsConsulting(false);
      }
    },
    [scheduleCloudSync]
  );

  return (
    <AgentWorkforceContext.Provider
      value={{
        memory,
        activeCertTrack: memory.activeCertTrack,
        setActiveCertTrack,
        activeBubble,
        isMeshSheetOpen,
        setIsMeshSheetOpen,
        dispatchStudyEvent,
        dismissBubble,
        snoozeBubbles,
        toggleMuteBubbles,
        resolveHandoff,
        triggerPillarBubble,
        consultCouncil,
        isConsulting,
        isSyncingMemory,
        syncStatus,
      }}
    >
      {children}
    </AgentWorkforceContext.Provider>
  );
};

export function useAgentWorkforce() {
  const ctx = useContext(AgentWorkforceContext);
  if (!ctx) {
    throw new Error("useAgentWorkforce must be used within AgentWorkforceProvider");
  }
  return ctx;
}
