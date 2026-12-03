import type { CertTrack } from "../types/workforce";
import type { ExamConfidenceReport } from "./readinessService";
import type { FsrsSummaryMetrics } from "../types/studyLoop";
import type { BlueprintChapter } from "../data/blueprintChapters";

export const LEARNING_PATH_STORAGE_KEY = "aws_learning_path_profile_v1";
export const LEARNING_PATH_UPDATED_EVENT = "aws_learning_path_updated";

export type PrimaryAppTab = "today" | "learn" | "labs" | "practice" | "tutor" | "progress";
export type LearnSubTab = "blueprint" | "visual-architecture" | "vault" | "glossary";
export type PracticeSubTab = "smart-review" | "simulator" | "question-bank" | "arcade" | "interview";
export type TutorSubTab = "professor" | "audio" | "swarm";
export type ProgressSubTab = "confidence" | "readiness" | "backup" | "algorand" | "preferences";

export interface LearningPathProfile {
  placementCompleted: boolean;
  placementScore: number; // 0 - 5
  placementAnswers: number[];
  certTrack: CertTrack;
  dailyGoalMinutes: number; // 5 | 15 | 30 | custom
  targetExamDate: string; // YYYY-MM-DD or ""
  weakestDomainId: string;
  dailyPathDate: string; // YYYY-MM-DD
  completedDailyStepIds: string[];
  dismissedOnboarding: boolean;
  updatedAt: string;
}

export interface PlacementQuestion {
  id: string;
  domainId: string;
  domainLabel: string;
  prompt: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  repairQuestion: string;
  repairAnswer: string;
  repairTip: string;
}

export const PLACEMENT_QUESTIONS: PlacementQuestion[] = [
  {
    id: "pl-shared-resp",
    domainId: "cloud-concepts",
    domainLabel: "Cloud Concepts",
    prompt: "Under the AWS Shared Responsibility Model, which task belongs strictly to the customer rather than AWS?",
    options: [
      "Patching the underlying EC2 hypervisor host",
      "Encrypting customer data and configuring guest OS firewalls",
      "Physical biometric security of Availability Zone facilities",
      "Decommissioning failed physical storage drives",
    ],
    correctIndex: 1,
    explanation: "AWS owns security OF the cloud (physical buildings, hypervisors, hardware). Customers own security IN the cloud (guest OS patching, IAM rules, data encryption).",
    repairQuestion: "Who secures the guest operating system and S3 data encryption in AWS?",
    repairAnswer: "The customer owns security IN the cloud: guest OS patching, IAM policies, security groups, and client/server encryption choices.",
    repairTip: "Remember: OF = AWS physical/host infrastructure; IN = Customer data, OS, and IAM.",
  },
  {
    id: "pl-security-ddos",
    domainId: "security-compliance",
    domainLabel: "Security & Compliance",
    prompt: "Which service inspects Layer 7 HTTP requests to block SQL injection and cross-site scripting before traffic reaches your Application Load Balancer?",
    options: [
      "AWS Shield Standard",
      "AWS WAF",
      "Amazon Inspector",
      "AWS CloudTrail",
    ],
    correctIndex: 1,
    explanation: "AWS WAF operates at Layer 7 (HTTP/HTTPS) to block SQLi, XSS, and bad IPs. AWS Shield protects Layers 3/4 against network DDoS floods.",
    repairQuestion: "AWS WAF vs. AWS Shield: Which blocks Layer 7 SQL injection attacks?",
    repairAnswer: "AWS WAF filters Layer 7 HTTP/HTTPS traffic (SQLi, XSS). AWS Shield defends Layers 3/4 against volumetric DDoS floods.",
    repairTip: "WAF = Web Application Layer 7 rules; Shield = Network DDoS defense.",
  },
  {
    id: "pl-storage-tiers",
    domainId: "cloud-technology",
    domainLabel: "Cloud Technology",
    prompt: "You need an EC2 instance's boot volume in a single Availability Zone with consistent low-latency block storage. Which service should you choose?",
    options: [
      "Amazon S3 Standard",
      "Amazon EBS",
      "Amazon EFS",
      "Amazon S3 Glacier Deep Archive",
    ],
    correctIndex: 1,
    explanation: "Amazon EBS provides persistent block storage attached to an EC2 instance inside a single Availability Zone—ideal for OS boot drives and transactional disks.",
    repairQuestion: "EBS vs. EFS vs. S3: Which provides AZ-scoped block storage for an EC2 boot disk?",
    repairAnswer: "Amazon EBS delivers persistent block storage inside a single Availability Zone, whereas EFS is Multi-AZ shared NFS and S3 is regional object storage.",
    repairTip: "EBS = Block hard drive (single AZ); EFS = Multi-AZ Linux file share; S3 = HTTP Object store.",
  },
  {
    id: "pl-serverless-decouple",
    domainId: "cloud-technology",
    domainLabel: "Cloud Technology",
    prompt: "A spike in user uploads is overwhelming your order processing workers. Which AWS service decouples requests reliably so no orders are lost?",
    options: [
      "Amazon SQS",
      "Amazon CloudWatch",
      "AWS Direct Connect",
      "Amazon Route 53",
    ],
    correctIndex: 0,
    explanation: "Amazon SQS is a fully managed message queue that buffers traffic spikes and decouples producers from consumer workers cleanly.",
    repairQuestion: "Which AWS managed service buffers bursty jobs and decouples microservices?",
    repairAnswer: "Amazon SQS (Simple Queue Service) stores messages durably between decoupled producers and workers so sudden spikes never drop work.",
    repairTip: "See 'decouple' or 'buffer spikes' -> think SQS queue (pull) or SNS pub/sub (push).",
  },
  {
    id: "pl-billing-budgets",
    domainId: "billing-pricing",
    domainLabel: "Billing & Pricing",
    prompt: "You want an automatic email alert BEFORE your monthly AWS spend crosses $150 based on forecasted usage. Which service solves this?",
    options: [
      "AWS Cost Explorer",
      "AWS Budgets",
      "AWS Cost and Usage Report",
      "AWS Trusted Advisor",
    ],
    correctIndex: 1,
    explanation: "AWS Budgets triggers proactive alerts when actual or forecasted cost/usage crosses your threshold. Cost Explorer is for visual historical trend analysis.",
    repairQuestion: "AWS Budgets vs. Cost Explorer: Which triggers proactive forecasted spend alerts?",
    repairAnswer: "AWS Budgets sets spending thresholds and sends proactive email/SNS notifications on actual or forecasted spend; Cost Explorer visualizes past/projected graphs.",
    repairTip: "Forecasted alert threshold = AWS Budgets. Historical cost chart = Cost Explorer.",
  },
];

export function getTodayDateString(): string {
  return new Date().toISOString().split("T")[0];
}

export function getDefaultTargetExamDate(daysOut: number = 30): string {
  const d = new Date();
  d.setDate(d.getDate() + daysOut);
  return d.toISOString().split("T")[0];
}

export function createDefaultLearningPathProfile(
  certTrack: CertTrack = "CLF-C02",
  dailyGoalMinutes: number = 15
): LearningPathProfile {
  return {
    placementCompleted: false,
    placementScore: 0,
    placementAnswers: [],
    certTrack,
    dailyGoalMinutes,
    targetExamDate: getDefaultTargetExamDate(30),
    weakestDomainId: certTrack === "SAA-C03" ? "saa-secure" : "security-compliance",
    dailyPathDate: getTodayDateString(),
    completedDailyStepIds: [],
    dismissedOnboarding: false,
    updatedAt: new Date().toISOString(),
  };
}

export function normalizeDailyPathProfile(profile: LearningPathProfile): LearningPathProfile {
  const today = getTodayDateString();
  if (profile.dailyPathDate === today) {
    return profile;
  }
  return {
    ...profile,
    dailyPathDate: today,
    completedDailyStepIds: [],
    updatedAt: new Date().toISOString(),
  };
}

export function loadLearningPathProfile(
  fallbackTrack: CertTrack = "CLF-C02",
  fallbackGoal: number = 15
): LearningPathProfile {
  try {
    const raw = localStorage.getItem(LEARNING_PATH_STORAGE_KEY);
    if (!raw) return createDefaultLearningPathProfile(fallbackTrack, fallbackGoal);
    const parsed = JSON.parse(raw) as Partial<LearningPathProfile>;
    const merged: LearningPathProfile = {
      ...createDefaultLearningPathProfile(fallbackTrack, fallbackGoal),
      ...parsed,
      certTrack: parsed.certTrack === "SAA-C03" ? "SAA-C03" : "CLF-C02",
      dailyGoalMinutes:
        typeof parsed.dailyGoalMinutes === "number" && parsed.dailyGoalMinutes >= 5
          ? parsed.dailyGoalMinutes
          : fallbackGoal,
      completedDailyStepIds: Array.isArray(parsed.completedDailyStepIds)
        ? parsed.completedDailyStepIds
        : [],
      placementAnswers: Array.isArray(parsed.placementAnswers) ? parsed.placementAnswers : [],
    };
    return normalizeDailyPathProfile(merged);
  } catch {
    return createDefaultLearningPathProfile(fallbackTrack, fallbackGoal);
  }
}

export function saveLearningPathProfile(profile: LearningPathProfile): LearningPathProfile {
  const normalized = normalizeDailyPathProfile({
    ...profile,
    updatedAt: new Date().toISOString(),
  });
  try {
    localStorage.setItem(LEARNING_PATH_STORAGE_KEY, JSON.stringify(normalized));
    window.dispatchEvent(new CustomEvent(LEARNING_PATH_UPDATED_EVENT, { detail: normalized }));
  } catch (e) {
    console.warn("Failed to store learning path locally:", e);
  }
  return normalized;
}

export function getExamCountdownDays(targetExamDate?: string): number | null {
  if (!targetExamDate) return null;
  const targetMs = Date.parse(`${targetExamDate}T23:59:59`);
  if (Number.isNaN(targetMs)) return null;
  const diffDays = Math.ceil((targetMs - Date.now()) / 86_400_000);
  return Math.max(0, diffDays);
}

export interface DailyPathStep {
  id: string;
  order: number;
  title: string;
  subtitle: string;
  reason: string;
  estMinutes: number;
  xpReward: number;
  targetTab: PrimaryAppTab;
  targetSubTab: string;
  targetChapterId?: string;
  targetDomainId?: string;
  completed: boolean;
}

export function buildDailyGuidedPath(
  profile: LearningPathProfile,
  readinessReport: ExamConfidenceReport,
  fsrsMetrics: FsrsSummaryMetrics,
  adaptiveChapters: BlueprintChapter[]
): DailyPathStep[] {
  const completedSet = new Set(normalizeDailyPathProfile(profile).completedDailyStepIds);
  const weakDomain = readinessReport.weakestDomain;
  const weakPillar = readinessReport.weakestPillar;
  const topChapter = adaptiveChapters[0];

  const dueCount = fsrsMetrics.dueCount;
  const overdueCount = fsrsMetrics.overdueCount;

  const step1Subtitle =
    dueCount > 0
      ? `Clear ${Math.min(8, dueCount)} scheduled cards${overdueCount > 0 ? ` · ${overdueCount} priority` : ""}`
      : "Run a quick 5-card durability sweep";

  const step2Title = topChapter
    ? `Blueprint ${topChapter.number}: ${topChapter.shortTitle}`
    : "Blueprint Architecture Lesson";
  const step2Subtitle = weakPillar
    ? `Synced audio & diagram targets ${weakPillar.shortName}`
    : "Interactive SVG blueprint with live audio cues";

  const step3Title = weakDomain
    ? `${weakDomain.name.split("(")[0].trim()} Trap Drill`
    : "Exam Scenario Trap Drill";
  const step3Subtitle = weakDomain
    ? `Currently ${weakDomain.score}% mastery · Practice 3 high-yield questions`
    : "Spot AWS look-alike distractors cleanly";

  return [
    {
      id: "step-fsrs-review",
      order: 1,
      title: "Smart Review Queue",
      subtitle: step1Subtitle,
      reason: "Spaced repetition locks high-yield definitions before they fade.",
      estMinutes: 3,
      xpReward: 50,
      targetTab: "practice",
      targetSubTab: "smart-review",
      targetDomainId: weakDomain?.domainId,
      completed: completedSet.has("step-fsrs-review"),
    },
    {
      id: "step-blueprint-lesson",
      order: 2,
      title: step2Title,
      subtitle: step2Subtitle,
      reason: "Recommended by your Adaptive Weak-Spot Playlist.",
      estMinutes: 2,
      xpReward: 40,
      targetTab: "learn",
      targetSubTab: "blueprint",
      targetChapterId: topChapter?.id || "blueprint-ch-1",
      completed: completedSet.has("step-blueprint-lesson"),
    },
    {
      id: "step-trap-drill",
      order: 3,
      title: step3Title,
      subtitle: step3Subtitle,
      reason: "Raises scenario accuracy in your highest-leverage exam domain.",
      estMinutes: 3,
      xpReward: 60,
      targetTab: "practice",
      targetSubTab: "simulator",
      targetDomainId: weakDomain?.domainId,
      completed: completedSet.has("step-trap-drill"),
    },
    {
      id: "step-socratic-check",
      order: 4,
      title: "Socratic Voice Checkpoint",
      subtitle: weakPillar
        ? `Defend ${weakPillar.shortName} trade-offs with Professor Cloud`
        : "Explain today's core AWS concept aloud",
      reason: "Active verbal defense catches conceptual gaps early.",
      estMinutes: 2,
      xpReward: 50,
      targetTab: "tutor",
      targetSubTab: "professor",
      targetDomainId: weakDomain?.domainId,
      completed: completedSet.has("step-socratic-check"),
    },
  ];
}

export interface PassForecastSummary {
  scaledScore: number;
  passingThreshold: number;
  passProbability: number;
  daysUntilExam: number | null;
  gapPoints: number;
  estimatedDaysToReady: number;
  statusText: string;
  statusTone: "ready" | "near" | "building";
  headline: string;
  topDomainForecasts: Array<{
    domainId: string;
    label: string;
    weightPct: number;
    score: number;
    target: number;
  }>;
}

export function calculatePassForecast(
  report: ExamConfidenceReport,
  profile: LearningPathProfile
): PassForecastSummary {
  const daysUntilExam = getExamCountdownDays(profile.targetExamDate);
  const gapPoints = Math.max(0, report.passingThreshold - report.scaledScore);

  let statusTone: PassForecastSummary["statusTone"] = "building";
  let statusText = "▲ CLOSING GAP";
  let headline = `${gapPoints} scaled pts below the ${report.passingThreshold} ${report.certTrack} pass line`;

  if (report.scaledScore >= report.passingThreshold + 40) {
    statusTone = "ready";
    statusText = "● PASS READY";
    headline = `+${report.scaledScore - report.passingThreshold} pts above the ${report.passingThreshold} ${report.certTrack} passing bar`;
  } else if (report.scaledScore >= report.passingThreshold - 25) {
    statusTone = "near";
    statusText = "◆ NEAR PASS LINE";
    headline = `Within striking range of ${report.passingThreshold} — finish today's path to build margin`;
  }

  return {
    scaledScore: report.scaledScore,
    passingThreshold: report.passingThreshold,
    passProbability: report.passProbability,
    daysUntilExam,
    gapPoints,
    estimatedDaysToReady: report.estimatedDaysToReady,
    statusText,
    statusTone,
    headline,
    topDomainForecasts: report.domainDetails.map((d) => ({
      domainId: d.domainId,
      label: d.name.replace(/\s*\(\d+%\)$/, ""),
      weightPct: Math.round(d.weight * 100),
      score: d.score,
      target: 75,
    })),
  };
}

/**
 * Resolves any legacy flat tab ID (from deep links, CommandPalette, or agents)
 * into our streamlined 5-tab architecture + matching sub-view.
 */
export function resolveTabRoute(tabKey: string): {
  primaryTab: PrimaryAppTab;
  learnSubTab?: LearnSubTab;
  practiceSubTab?: PracticeSubTab;
  arcadeMode?: "lightning-rush" | "matching" | "slots";
  tutorSubTab?: TutorSubTab;
  progressSubTab?: ProgressSubTab;
} {
  switch (tabKey) {
    case "today":
    case "dashboard":
      return { primaryTab: "today" };

    case "learn":
    case "blueprint-lesson":
      return { primaryTab: "learn", learnSubTab: "blueprint" };
    case "visual-architecture":
      return { primaryTab: "learn", learnSubTab: "visual-architecture" };
    case "vault":
      return { primaryTab: "learn", learnSubTab: "vault" };
    case "glossary":
      return { primaryTab: "learn", learnSubTab: "glossary" };

    case "labs":
    case "template-doctor":
      return { primaryTab: "labs" };

    case "practice":
    case "smart-review":
    case "flashcards":
      return { primaryTab: "practice", practiceSubTab: "smart-review" };
    case "simulator":
      return { primaryTab: "practice", practiceSubTab: "simulator" };
    case "question-bank":
      return { primaryTab: "practice", practiceSubTab: "question-bank" };
    case "lightning-rush":
      return { primaryTab: "practice", practiceSubTab: "arcade", arcadeMode: "lightning-rush" };
    case "matching":
      return { primaryTab: "practice", practiceSubTab: "arcade", arcadeMode: "matching" };
    case "slots":
      return { primaryTab: "practice", practiceSubTab: "arcade", arcadeMode: "slots" };
    case "interview":
      return { primaryTab: "practice", practiceSubTab: "interview" };

    case "tutor":
    case "professor":
      return { primaryTab: "tutor", tutorSubTab: "professor" };
    case "agents":
      return { primaryTab: "tutor", tutorSubTab: "swarm" };

    case "progress":
    case "confidence-hub":
    case "confidence":
      return { primaryTab: "progress", progressSubTab: "confidence" };
    case "readiness":
      return { primaryTab: "progress", progressSubTab: "readiness" };
    case "backup":
      return { primaryTab: "progress", progressSubTab: "backup" };
    case "algorand":
      return { primaryTab: "progress", progressSubTab: "algorand" };

    default:
      return { primaryTab: "today" };
  }
}
