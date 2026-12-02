export type LootRarity = "common" | "rare" | "epic" | "legendary" | "mythic";

export interface LootItem {
  id: string;
  name: string;
  rarity: LootRarity;
  type: "xp_boost" | "badge" | "token" | "cheat_sheet" | "swarm_artifact";
  description: string;
  icon: string;
  value?: number;
  obtainedAt: string;
}

export interface LootCrate {
  id: string;
  title: string;
  rarity: LootRarity;
  tier: string;
  source: string;
  isOpened: boolean;
  openedAt?: string;
  contents?: LootItem[];
}

export interface SwarmBounty {
  id: string;
  agentId: string;
  agentName: string;
  agentEmoji: string;
  title: string;
  task: string;
  xpReward: number;
  crateRarity: LootRarity;
  isCompleted: boolean;
  completedAt?: string;
}

export interface GameSessionMetric {
  id: string;
  mode: "blitz_rush" | "trap_simulator" | "scenario_match" | "distractor_defense" | "new_age_slots";
  title: string;
  timestamp: string;
  score: number;
  accuracy: number; // percentage (0-100)
  questionsAttempted: number;
  questionsCorrect: number;
  maxStreak: number;
  avgResponseTimeMs: number;
  hintsUsed: number;
  lifelinesUsed: number;
  xpEarned: number;
  domainBreakdown?: Record<string, { attempted: number; correct: number }>;
}

export interface ExtendedGameMetrics {
  totalGamesPlayed: number;
  totalQuestionsAnswered: number;
  totalQuestionsCorrect: number;
  overallAccuracy: number;
  allTimeHighStreak: number;
  allTimeHighScore: number;
  fastestAnswerTimeMs: number;
  avgAnswerTimeMs: number;
  totalHintsUsed: number;
  totalLifelinesUsed: number;
  freezeLifelinesCount: number;
  fiftyFiftyCount: number;
  agentWhisperCount: number;
  streakShieldCount: number;
  domainStats: Record<string, { correct: number; total: number; name: string }>;
  recentSessions: GameSessionMetric[];
  ratingTier: "Novice" | "Apprentice" | "Specialist" | "Master" | "Cloud Grandmaster";
}

export interface GamificationProfile {
  xp: number;
  level: number;
  streakDays: number;
  cratesInventory: LootCrate[];
  unlockedBadges: string[];
  unlockedArtifacts: LootItem[];
  xpMultiplier: number;
  multiplierExpiresAt?: string;
  totalCheckpointsAnswered: number;
  totalCheckpointsCorrect: number;
  lastDailyClaimDate?: string;
  completedBountyIds: string[];
  swarmBounties: SwarmBounty[];
  // Enhanced Game Metrics and Lifelines state
  gameMetrics?: ExtendedGameMetrics;
}

const STORAGE_KEY = "aws_gamification_v2";

const RARITY_COLORS: Record<LootRarity, { border: string; bg: string; text: string; glow: string }> = {
  common: { border: "border-slate-500", bg: "bg-slate-800", text: "text-slate-300", glow: "shadow-slate-500/20" },
  rare: { border: "border-blue-500", bg: "bg-blue-950", text: "text-blue-400", glow: "shadow-blue-500/30" },
  epic: { border: "border-purple-500", bg: "bg-purple-950", text: "text-purple-400", glow: "shadow-purple-500/30" },
  legendary: { border: "border-amber-500", bg: "bg-amber-950", text: "text-amber-400", glow: "shadow-amber-500/40" },
  mythic: { border: "border-pink-500", bg: "bg-pink-950", text: "text-pink-400", glow: "shadow-pink-500/50" }
};

export { RARITY_COLORS };

export const DEFAULT_SWARM_BOUNTIES: SwarmBounty[] = [
  {
    id: "bounty-1",
    agentId: "ag-1",
    agentName: "Archie",
    agentEmoji: "🏗️",
    title: "Multi-AZ VPC Resilience Audit",
    task: "Design active-passive multi-region failover strategy with Route 53 latency routing and Aurora Global Database replication with RPO < 1 min.",
    xpReward: 250,
    crateRarity: "rare",
    isCompleted: false
  },
  {
    id: "bounty-2",
    agentId: "ag-2",
    agentName: "Guardian",
    agentEmoji: "🛡️",
    title: "Zero-Trust IAM Policy & KMS Audit",
    task: "Identify least-privilege violations across IAM user policies and enforce AWS KMS Customer Managed Keys (CMK) with automated annual rotation.",
    xpReward: 300,
    crateRarity: "epic",
    isCompleted: false
  },
  {
    id: "bounty-3",
    agentId: "ag-3",
    agentName: "PennyWise",
    agentEmoji: "💰",
    title: "Compute FinOps: Spot vs Savings Plans",
    task: "Calculate 3-year Compute Savings Plans vs Spot Fleet instance pricing for asynchronous batch video encoding with 60% budget reduction.",
    xpReward: 200,
    crateRarity: "rare",
    isCompleted: false
  },
  {
    id: "bounty-4",
    agentId: "ag-4",
    agentName: "TrapMaster",
    agentEmoji: "⚡",
    title: "Anti-Distractor: VPC Endpoints vs NAT Gateway",
    task: "Dissect why Gateway VPC Endpoints are free for S3/DynamoDB while Interface VPC Endpoints (PrivateLink) and NAT Gateways incur hourly + data processing charges.",
    xpReward: 350,
    crateRarity: "legendary",
    isCompleted: false
  },
  {
    id: "bounty-5",
    agentId: "ag-5",
    agentName: "Alex",
    agentEmoji: "🤝",
    title: "Socratic Peer Active Recall Sprint",
    task: "Explain the AWS Shared Responsibility Model distinctions for RDS vs EC2 database hosting in plain English with a real-world metaphor.",
    xpReward: 150,
    crateRarity: "common",
    isCompleted: false
  }
];

// Calculate level based on XP (every 500 XP = 1 Level)
export const calculateLevel = (xp: number): number => {
  return Math.max(1, Math.floor(xp / 500) + 1);
};

export const getXPForNextLevel = (xp: number): { currentLevelXP: number; maxLevelXP: number; percentage: number } => {
  const currentLevel = calculateLevel(xp);
  const currentLevelBaseXP = (currentLevel - 1) * 500;
  const currentLevelXP = xp - currentLevelBaseXP;
  const maxLevelXP = 500;
  const percentage = Math.min(100, Math.round((currentLevelXP / maxLevelXP) * 100));
  return { currentLevelXP, maxLevelXP, percentage };
};

// A new learner starts with nothing: no XP, no streak, no history. Leagues rank by XP, so any free starting
// value would be unfair, and invented games or accuracy would feed the readiness engine with evidence nobody earned.
export const DEFAULT_GAME_METRICS: ExtendedGameMetrics = {
  totalGamesPlayed: 0,
  totalQuestionsAnswered: 0,
  totalQuestionsCorrect: 0,
  overallAccuracy: 0,
  allTimeHighStreak: 0,
  allTimeHighScore: 0,
  fastestAnswerTimeMs: 0,
  avgAnswerTimeMs: 0,
  totalHintsUsed: 0,
  totalLifelinesUsed: 0,
  freezeLifelinesCount: 2,
  fiftyFiftyCount: 3,
  agentWhisperCount: 2,
  streakShieldCount: 1,
  domainStats: {
    "cloud-concepts": { correct: 0, total: 0, name: "Cloud Concepts (24%)" },
    "security-compliance": { correct: 0, total: 0, name: "Security & Compliance (30%)" },
    "cloud-technology": { correct: 0, total: 0, name: "Cloud Technology & Services (34%)" },
    "billing-pricing": { correct: 0, total: 0, name: "Billing, Pricing & Support (12%)" }
  },
  recentSessions: [],
  ratingTier: "Novice"
};

const DEFAULT_PROFILE: GamificationProfile = {
  xp: 0,
  level: 1,
  streakDays: 0,
  cratesInventory: [],
  unlockedBadges: ["Cloud Initiate"],
  unlockedArtifacts: [],
  xpMultiplier: 1.0,
  totalCheckpointsAnswered: 0,
  totalCheckpointsCorrect: 0,
  completedBountyIds: [],
  swarmBounties: DEFAULT_SWARM_BOUNTIES,
  gameMetrics: DEFAULT_GAME_METRICS
};

/** A fresh copy every time, so earning XP can never modify the shared default. */
export const freshGamificationProfile = (): GamificationProfile => JSON.parse(JSON.stringify(DEFAULT_PROFILE));

// Earlier builds seeded every new profile with invented activity. These are those exact seeded amounts.
const SEEDED = {
  xp: 350, checkpoints: 4, checkpointsCorrect: 3, games: 6, answered: 48, correct: 41, streak: 8, score: 2450,
  fastest: 1420, hints: 5, lifelines: 3,
  domains: { "cloud-concepts": [12, 14], "security-compliance": [11, 13], "cloud-technology": [10, 12], "billing-pricing": [8, 9] } as Record<string, [number, number]>,
};
const isSeedSession = (s: { id?: string }) => typeof s?.id === "string" && s.id.startsWith("sess-init-");

/**
 * Removes the old invented starting data from a stored profile. An untouched seeded profile becomes a fresh one
 * (0 XP). A learner with any real activity keeps every XP point and chest; only the invented statistics are
 * subtracted. Safe to run repeatedly: once the seeded sessions are gone it changes nothing.
 */
export const stripSeededDefaults = (profile: any): any => {
  const metrics = profile?.gameMetrics;
  const sessions: any[] = Array.isArray(metrics?.recentSessions) ? metrics.recentSessions : [];
  if (!sessions.some(isSeedSession)) return profile;
  const real = sessions.filter((s) => !isSeedSession(s));
  const untouched =
    real.length === 0 &&
    profile.xp === SEEDED.xp &&
    profile.totalCheckpointsAnswered === SEEDED.checkpoints &&
    (profile.completedBountyIds || []).length === 0;
  if (untouched) return { ...freshGamificationProfile(), swarmBounties: profile.swarmBounties || DEFAULT_SWARM_BOUNTIES };

  const less = (value: unknown, seeded: number) => Math.max(0, (Number(value) || 0) - seeded);
  const answered = less(metrics.totalQuestionsAnswered, SEEDED.answered);
  const correct = Math.min(answered, less(metrics.totalQuestionsCorrect, SEEDED.correct));
  const best = (key: string) => real.reduce((m, s) => Math.max(m, Number(s?.[key]) || 0), 0);
  const times = real.map((s) => Number(s?.avgResponseTimeMs) || 0).filter((n) => n > 0);
  const domainStats = JSON.parse(JSON.stringify(metrics.domainStats || {}));
  for (const [key, [c, n]] of Object.entries(SEEDED.domains)) {
    if (domainStats[key]) {
      domainStats[key].total = less(domainStats[key].total, n);
      domainStats[key].correct = Math.min(domainStats[key].total, less(domainStats[key].correct, c));
    }
  }
  const games = less(metrics.totalGamesPlayed, SEEDED.games);
  const overallAccuracy = answered > 0 ? Math.round((correct / answered) * 100) : 0;
  const highStreak = metrics.allTimeHighStreak === SEEDED.streak ? best("maxStreak") : metrics.allTimeHighStreak || 0;
  const checkpoints = less(profile.totalCheckpointsAnswered, SEEDED.checkpoints);
  return {
    ...profile,
    totalCheckpointsAnswered: checkpoints,
    totalCheckpointsCorrect: Math.min(checkpoints, less(profile.totalCheckpointsCorrect, SEEDED.checkpointsCorrect)),
    unlockedBadges: checkpoints === 0 ? (profile.unlockedBadges || []).filter((b: string) => b !== "First Socratic Drill") : profile.unlockedBadges,
    gameMetrics: {
      ...metrics,
      totalGamesPlayed: games,
      totalQuestionsAnswered: answered,
      totalQuestionsCorrect: correct,
      overallAccuracy,
      allTimeHighStreak: highStreak,
      allTimeHighScore: metrics.allTimeHighScore === SEEDED.score ? best("score") : metrics.allTimeHighScore || 0,
      fastestAnswerTimeMs: metrics.fastestAnswerTimeMs === SEEDED.fastest ? (times.length ? Math.min(...times) : 0) : metrics.fastestAnswerTimeMs || 0,
      totalHintsUsed: less(metrics.totalHintsUsed, SEEDED.hints),
      totalLifelinesUsed: less(metrics.totalLifelinesUsed, SEEDED.lifelines),
      domainStats,
      recentSessions: real,
      ratingTier: calculateRatingTier(overallAccuracy, games, highStreak),
    },
  };
};

// Event emitter subscribers
type GamificationListener = (profile: GamificationProfile) => void;
const listeners: Set<GamificationListener> = new Set();

export const subscribeGamification = (listener: GamificationListener): (() => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

const notifyListeners = (profile: GamificationProfile) => {
  listeners.forEach((fn) => {
    try {
      fn(profile);
    } catch (err) {
      console.error("Gamification listener error:", err);
    }
  });
};

export const getGamificationProfile = (): GamificationProfile => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return freshGamificationProfile();
    const stored = JSON.parse(raw);
    const parsed = stripSeededDefaults(stored);
    if (parsed !== stored) localStorage.setItem(STORAGE_KEY, JSON.stringify(parsed));
    const base = freshGamificationProfile();
    return {
      ...base,
      ...parsed,
      swarmBounties: parsed.swarmBounties && parsed.swarmBounties.length > 0 ? parsed.swarmBounties : base.swarmBounties,
      gameMetrics: parsed.gameMetrics ? { ...base.gameMetrics, ...parsed.gameMetrics } : base.gameMetrics,
      level: calculateLevel(parsed.xp || 0)
    };
  } catch {
    return freshGamificationProfile();
  }
};

export const saveGamificationProfile = (profile: GamificationProfile): void => {
  try {
    profile.level = calculateLevel(profile.xp);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
    notifyListeners(profile);
  } catch (err) {
    console.error("Error saving gamification profile:", err);
  }
};

export const addXP = (amount: number, source: string): { newXP: number; newLevel: number; leveledUp: boolean; bonusCrate?: LootCrate } => {
  const profile = getGamificationProfile();
  const oldLevel = calculateLevel(profile.xp);
  
  // Check active multiplier
  let finalMultiplier = profile.xpMultiplier || 1.0;
  if (profile.multiplierExpiresAt && new Date(profile.multiplierExpiresAt) < new Date()) {
    finalMultiplier = 1.0;
    profile.xpMultiplier = 1.0;
  }

  const earnedXP = Math.round(amount * finalMultiplier);
  profile.xp += earnedXP;
  const newLevel = calculateLevel(profile.xp);
  const leveledUp = newLevel > oldLevel;

  let bonusCrate: LootCrate | undefined;
  if (leveledUp) {
    bonusCrate = {
      id: `crate-lvl-${newLevel}-${Date.now()}`,
      title: `Level ${newLevel} Mastery Chest`,
      rarity: newLevel >= 5 ? "legendary" : newLevel >= 3 ? "epic" : "rare",
      tier: `Level ${newLevel} Reward`,
      source: `Ranked up to Level ${newLevel}`,
      isOpened: false
    };
    profile.cratesInventory.unshift(bonusCrate);
    profile.unlockedBadges.push(`Level ${newLevel} Cloud Veteran`);
  }

  saveGamificationProfile(profile);
  return { newXP: profile.xp, newLevel, leveledUp, bonusCrate };
};

export const awardLootCrate = (rarity: LootRarity, title: string, source: string): LootCrate => {
  const profile = getGamificationProfile();
  const newCrate: LootCrate = {
    id: `crate-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
    title,
    rarity,
    tier: rarity.toUpperCase(),
    source,
    isOpened: false
  };

  profile.cratesInventory.unshift(newCrate);
  saveGamificationProfile(profile);
  return newCrate;
};


// One fixed reward per chest rarity (no random draw), so contents can be shown before opening.
const REWARD_POOL: Record<LootRarity, LootItem[]> = {
  common: [
    { id: "item-xp-100", name: "+100 Exam XP Surge", rarity: "common", type: "xp_boost", description: "Instantly adds 100 XP to your Cloud Practitioner rank.", icon: "⚡", value: 100, obtainedAt: new Date().toISOString() },
    { id: "item-tip-s3", name: "S3 Lifecycle Cheat Card", rarity: "common", type: "cheat_sheet", description: "Quick reference card: Standard -> IA (30 days) -> Glacier (90 days) -> Deep Archive (180 days).", icon: "📦", obtainedAt: new Date().toISOString() }
  ],
  rare: [
    { id: "item-xp-250", name: "+250 Exam XP Burst", rarity: "rare", type: "xp_boost", description: "Adds 250 XP towards your next mastery rank.", icon: "⚡", value: 250, obtainedAt: new Date().toISOString() },
    { id: "item-badge-arch", name: "Archie's Blueprint Key", rarity: "rare", type: "swarm_artifact", description: "Architectural clearance token unlocked from Agent Archie.", icon: "🏗️", obtainedAt: new Date().toISOString() },
    { id: "item-mult-15", name: "1.5x XP Multiplier (24 Hours)", rarity: "rare", type: "xp_boost", description: "Boosts all session study XP by 50% for 24 hours.", icon: "🔥", value: 1.5, obtainedAt: new Date().toISOString() }
  ],
  epic: [
    { id: "item-xp-500", name: "+500 Exam XP Mega-Burst", rarity: "epic", type: "xp_boost", description: "Massive 500 XP surge straight into your profile.", icon: "🌟", value: 500, obtainedAt: new Date().toISOString() },
    { id: "item-badge-secops", name: "Guardian's Zero-Trust Shield", rarity: "epic", type: "badge", description: "Exclusive SecOps artifact certifying mastery over KMS and WAF.", icon: "🛡️", obtainedAt: new Date().toISOString() },
    { id: "item-mult-20", name: "2.0x Double XP Boost (24 Hours)", rarity: "epic", type: "xp_boost", description: "Doubles all quiz and professor study XP.", icon: "🚀", value: 2.0, obtainedAt: new Date().toISOString() }
  ],
  legendary: [
    { id: "item-xp-1000", name: "+1000 Mythic Exam XP", rarity: "legendary", type: "xp_boost", description: "Instant 1,000 XP mastery jump!", icon: "👑", value: 1000, obtainedAt: new Date().toISOString() },
    { id: "item-algo-token", name: "Algorand ASA Study Token (TestNet)", rarity: "legendary", type: "token", description: "Blockchain-verified study achievement token on Algorand TestNet.", icon: "💎", obtainedAt: new Date().toISOString() },
    { id: "item-trap-slayer", name: "TrapMaster's Anti-Distractor Ring", rarity: "legendary", type: "swarm_artifact", description: "Bypasses all exam trick wording traps with +100% confidence.", icon: "⚡", obtainedAt: new Date().toISOString() }
  ],
  mythic: [
    { id: "item-xp-2000", name: "+2000 Godlike Knowledge Core", rarity: "mythic", type: "xp_boost", description: "Unprecedented 2,000 XP leap into elite tier!", icon: "🌌", value: 2000, obtainedAt: new Date().toISOString() },
    { id: "item-title-guru", name: "Title: Master of the Swarm", rarity: "mythic", type: "badge", description: "Ultimate achievement title unlocked for your candidate profile.", icon: "🏆", obtainedAt: new Date().toISOString() }
  ]
};

const rewardFor = (rarity: LootRarity): LootItem => (REWARD_POOL[rarity] || REWARD_POOL.common)[0];

/** What a chest of this rarity contains, for display before it is opened. */
export const previewCrateReward = (rarity: LootRarity): LootItem => rewardFor(rarity);

// Opens a reward chest and grants its fixed reward
export const openLootCrate = (crateId: string): { crate: LootCrate; rewards: LootItem[]; xpEarned: number } => {
  const profile = getGamificationProfile();
  const crateIdx = profile.cratesInventory.findIndex((c) => c.id === crateId);
  
  if (crateIdx === -1) {
    throw new Error("Reward chest not found in inventory");
  }

  const crate = profile.cratesInventory[crateIdx];
  if (crate.isOpened && crate.contents) {
    return { crate, rewards: crate.contents, xpEarned: 0 };
  }

  // Skill-based, not a draw: every chest of a rarity holds the same reward, shown before it is opened.
  const picked = { ...rewardFor(crate.rarity), obtainedAt: new Date().toISOString() };
  
  let xpEarned = 0;
  if (picked.type === "xp_boost" && picked.value && picked.value >= 50) {
    xpEarned = picked.value;
    profile.xp += xpEarned;
  } else if (picked.type === "xp_boost" && picked.value && picked.value <= 3.0) {
    profile.xpMultiplier = picked.value;
    const expires = new Date();
    expires.setHours(expires.getHours() + 24);
    profile.multiplierExpiresAt = expires.toISOString();
  }

  if (picked.type === "badge" || picked.type === "swarm_artifact") {
    if (!profile.unlockedBadges.includes(picked.name)) {
      profile.unlockedBadges.push(picked.name);
    }
    profile.unlockedArtifacts.unshift(picked);
  }

  crate.isOpened = true;
  crate.openedAt = new Date().toISOString();
  crate.contents = [picked];

  profile.cratesInventory[crateIdx] = crate;
  saveGamificationProfile(profile);

  return { crate, rewards: [picked], xpEarned };
};

export const claimDailyCrate = (): { success: boolean; crate?: LootCrate; message: string } => {
  const profile = getGamificationProfile();
  const todayStr = new Date().toISOString().split("T")[0];

  if (profile.lastDailyClaimDate === todayStr) {
    return {
      success: false,
      message: "You have already claimed today's daily reward chest! Check back tomorrow for your next reward."
    };
  }

  const crate = awardLootCrate("rare", "Daily Reward Chest", "Daily Login Reward");
  profile.lastDailyClaimDate = todayStr;
  profile.streakDays = (profile.streakDays || 0) + 1;
  saveGamificationProfile(profile);

  return {
    success: true,
    crate,
    message: `🎉 Daily Reward Chest claimed! You are on a ${profile.streakDays}-Day study streak!`
  };
};

export const recordProfessorCheckpoint = (isCorrect: boolean): { xpEarned: number; crateDropped?: LootCrate } => {
  const profile = getGamificationProfile();
  profile.totalCheckpointsAnswered += 1;
  
  let xpEarned = isCorrect ? 50 : 15;
  if (isCorrect) {
    profile.totalCheckpointsCorrect += 1;
  }

  // Persist the counters first: awardLootCrate and addXP re-read the profile from storage.
  saveGamificationProfile(profile);

  // Skill-based, predictable reward: every 5th correct checkpoint earns a Reward Chest (no random drop).
  let crateDropped: LootCrate | undefined;
  if (isCorrect && profile.totalCheckpointsCorrect % 5 === 0) {
    crateDropped = awardLootCrate("rare", "Professor's Socratic Reward Chest", "5 correct Socratic checkpoints");
  }

  addXP(xpEarned, isCorrect ? "Socratic Checkpoint Victory" : "Socratic Practice Attempt");
  return { xpEarned, crateDropped };
};

// Calculate user rating tier based on overall accuracy and high streak
export const calculateRatingTier = (accuracy: number, gamesPlayed: number, maxStreak: number): ExtendedGameMetrics["ratingTier"] => {
  if (gamesPlayed >= 15 && accuracy >= 90 && maxStreak >= 10) return "Cloud Grandmaster";
  if (gamesPlayed >= 10 && accuracy >= 85 && maxStreak >= 7) return "Master";
  if (gamesPlayed >= 5 && accuracy >= 75) return "Specialist";
  if (gamesPlayed >= 2) return "Apprentice";
  return "Novice";
};

// Record comprehensive game session metrics
export const recordGameSessionMetric = (
  sessionData: Omit<GameSessionMetric, "id" | "timestamp">
): { updatedMetrics: ExtendedGameMetrics; profile: GamificationProfile } => {
  const profile = getGamificationProfile();
  const metrics: ExtendedGameMetrics = profile.gameMetrics || freshGamificationProfile().gameMetrics!;

  const session: GameSessionMetric = {
    ...sessionData,
    id: `sess-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
    timestamp: new Date().toISOString()
  };

  // Update aggregated game metrics
  metrics.totalGamesPlayed += 1;
  metrics.totalQuestionsAnswered += session.questionsAttempted;
  metrics.totalQuestionsCorrect += session.questionsCorrect;
  metrics.overallAccuracy = Math.round((metrics.totalQuestionsCorrect / Math.max(1, metrics.totalQuestionsAnswered)) * 100);
  metrics.allTimeHighStreak = Math.max(metrics.allTimeHighStreak, session.maxStreak);
  metrics.allTimeHighScore = Math.max(metrics.allTimeHighScore, session.score);
  
  if (session.avgResponseTimeMs > 0) {
    if (metrics.avgAnswerTimeMs === 0) {
      metrics.avgAnswerTimeMs = session.avgResponseTimeMs;
    } else {
      metrics.avgAnswerTimeMs = Math.round((metrics.avgAnswerTimeMs + session.avgResponseTimeMs) / 2);
    }
  }

  if (session.avgResponseTimeMs > 0 && (metrics.fastestAnswerTimeMs === 0 || session.avgResponseTimeMs < metrics.fastestAnswerTimeMs)) {
    metrics.fastestAnswerTimeMs = session.avgResponseTimeMs;
  }

  metrics.totalHintsUsed += session.hintsUsed;
  metrics.totalLifelinesUsed += session.lifelinesUsed;

  // Merge domain breakdowns if available
  if (session.domainBreakdown) {
    Object.entries(session.domainBreakdown).forEach(([domainKey, data]) => {
      if (metrics.domainStats[domainKey]) {
        metrics.domainStats[domainKey].correct += data.correct;
        metrics.domainStats[domainKey].total += data.attempted;
      }
    });
  }

  // Prepend session to recent history (keep up to 20)
  metrics.recentSessions = [session, ...(metrics.recentSessions || [])].slice(0, 20);
  metrics.ratingTier = calculateRatingTier(metrics.overallAccuracy, metrics.totalGamesPlayed, metrics.allTimeHighStreak);

  profile.gameMetrics = metrics;
  saveGamificationProfile(profile);

  return { updatedMetrics: metrics, profile };
};

// Lifeline consumption
export const consumeLifeline = (
  type: "freeze" | "fiftyFifty" | "agentWhisper" | "streakShield"
): { success: boolean; remaining: number } => {
  const profile = getGamificationProfile();
  const metrics = profile.gameMetrics || freshGamificationProfile().gameMetrics!;

  let currentCount = 0;
  if (type === "freeze") currentCount = metrics.freezeLifelinesCount || 0;
  else if (type === "fiftyFifty") currentCount = metrics.fiftyFiftyCount || 0;
  else if (type === "agentWhisper") currentCount = metrics.agentWhisperCount || 0;
  else if (type === "streakShield") currentCount = metrics.streakShieldCount || 0;

  if (currentCount <= 0) {
    return { success: false, remaining: 0 };
  }

  if (type === "freeze") metrics.freezeLifelinesCount = currentCount - 1;
  else if (type === "fiftyFifty") metrics.fiftyFiftyCount = currentCount - 1;
  else if (type === "agentWhisper") metrics.agentWhisperCount = currentCount - 1;
  else if (type === "streakShield") metrics.streakShieldCount = currentCount - 1;

  metrics.totalLifelinesUsed += 1;
  profile.gameMetrics = metrics;
  saveGamificationProfile(profile);

  return { success: true, remaining: currentCount - 1 };
};

// Lifeline replenishment
export const replenishLifelines = (
  type: "freeze" | "fiftyFifty" | "agentWhisper" | "streakShield",
  count: number = 1
): number => {
  const profile = getGamificationProfile();
  const metrics = profile.gameMetrics || freshGamificationProfile().gameMetrics!;

  if (type === "freeze") metrics.freezeLifelinesCount = (metrics.freezeLifelinesCount || 0) + count;
  else if (type === "fiftyFifty") metrics.fiftyFiftyCount = (metrics.fiftyFiftyCount || 0) + count;
  else if (type === "agentWhisper") metrics.agentWhisperCount = (metrics.agentWhisperCount || 0) + count;
  else if (type === "streakShield") metrics.streakShieldCount = (metrics.streakShieldCount || 0) + count;

  profile.gameMetrics = metrics;
  saveGamificationProfile(profile);

  return type === "freeze" ? metrics.freezeLifelinesCount
    : type === "fiftyFifty" ? metrics.fiftyFiftyCount
    : type === "agentWhisper" ? metrics.agentWhisperCount
    : metrics.streakShieldCount;
};


/**
 * Completes a swarm bounty once. The caller must have a linked wallet (enforced in the UI);
 * returns ok:false when the bounty is unknown or already completed, so it can not be farmed.
 */
export const completeSwarmBounty = (
  bountyId: string
): { ok: boolean; bounty?: SwarmBounty; crate?: LootCrate; rewards?: LootItem[] } => {
  const profile = getGamificationProfile();
  const bounty = profile.swarmBounties.find((b) => b.id === bountyId);
  if (!bounty || bounty.isCompleted) return { ok: false };
  bounty.isCompleted = true;
  bounty.completedAt = new Date().toISOString();
  saveGamificationProfile(profile);
  addXP(bounty.xpReward, `${bounty.agentName} Bounty Completed`);
  const crate = awardLootCrate(
    bounty.crateRarity,
    `${bounty.agentName}'s ${bounty.title}`,
    `Earned by solving ${bounty.agentName}'s Swarm Bounty.`
  );
  const opened = openLootCrate(crate.id);
  return { ok: true, bounty, crate, rewards: opened.rewards };
};
