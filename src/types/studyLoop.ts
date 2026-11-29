import { AwsPillarId, CertTrack, WorkforceAgentId } from "./workforce";

export type FsrsRating = "again" | "hard" | "good" | "easy";

export interface FsrsCardRecord {
  cardId: string;
  status: "known" | "review" | "new";
  rating?: FsrsRating;
  intervalDays: number;
  easeFactor: number;
  reps: number;
  lapses: number;
  dueAt: string; // ISO timestamp
  lastReviewedAt: string; // ISO timestamp
}

export interface FsrsSummaryMetrics {
  totalTracked: number;
  dueCount: number;
  overdueCount: number;
  lapsedCount: number;
  avgEaseFactor: number;
  durableKnownCount: number;
}

export type ProfessorTeachingMode = "socratic" | "rapid" | "whiteboard" | "distractor" | "voice";

export interface ProfessorDrillIntent {
  id: string;
  sourceTab: string;
  topic: string;
  prompt: string;
  domainId?: string;
  pillar?: AwsPillarId;
  preferredMode?: ProfessorTeachingMode;
  summonAgent?: WorkforceAgentId;
  createdAt: number;
}

export interface WeakDomainBriefingTurn {
  speaker: "Alex" | "Maya" | "Professor Cloud";
  text: string;
  startRatio: number;
  endRatio: number;
}

export interface WeakDomainBriefingCheckpoint {
  prompt: string;
  options: string[];
  correctIndex: number;
  rationale: string;
}

export interface WeakDomainBriefingData {
  id: string;
  title: string;
  certTrack: CertTrack;
  weakestDomain: string;
  weakestPillar: string;
  summaryScript: string;
  turns: WeakDomainBriefingTurn[];
  checkpointQuestion: WeakDomainBriefingCheckpoint;
  audioBase64?: string | null;
  mimeType?: string;
  engine?: string;
  cached?: boolean;
  generatedAt: string;
}

export interface ConfidenceActionStep {
  title: string;
  rationale: string;
  impactPts: number;
  targetTab: string;
  drillTopic?: string;
  recommendedMode?: ProfessorTeachingMode;
}

export interface ConfidencePrescription {
  certTrack: CertTrack;
  projectedGainPts: number;
  focusSummary: string;
  briefingTopic: string;
  actionSteps: ConfidenceActionStep[];
  generatedAt: string;
}

export interface ArchitectureCritiqueResult {
  scenarioId: string;
  overallScore: number;
  resilienceRating: "Hardened" | "Resilient" | "Needs Guardrails" | "Single-Point Risk";
  summary: string;
  singlePointsOfFailure: string[];
  prioritizedFixes: string[];
  wellArchitectedDelta: string;
  recommendedBlueprintChapterId: string;
  recommendedProfessorTopic: string;
  cached?: boolean;
  generatedAt: string;
}

export interface ArchitectureProgressRecord {
  scenarioId: string;
  exploredNodeIds: string[];
  simulatedFaultsTested: string[];
  enabledGuardrails: string[];
  challengePassed: boolean;
  aiCritiqueScore?: number;
  lastCritiqueSummary?: string;
  updatedAt: string;
}

export interface DistractorLiveScenario {
  pairId: string;
  vignette: string;
  options: Array<{
    key: "A" | "B" | "C" | "D";
    label: string;
  }>;
  correctKey: "A" | "B" | "C" | "D";
  trapDissection: string;
  examKeywordCue: string;
  cached?: boolean;
  generatedAt: string;
}

export interface DistractorProgressRecord {
  pairId: string;
  mastered: boolean;
  flagged: boolean;
  aiTrapAttempts: number;
  aiTrapCorrect: number;
  lastPracticedAt?: string;
  updatedAt: string;
}

export interface HoneFollowUpTurn {
  followUpQuestion: string;
  detectedStrengths: string[];
  targetedGapHint: string;
  recommendedProfessorTopic: string;
  generatedAt: string;
}

