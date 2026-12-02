import { accountCards, mergeForSignIn, visibleCards } from "./customCards";
import { Flashcard } from "../types";
import { FsrsCardRecord, FsrsRating, FsrsSummaryMetrics } from "../types/studyLoop";

const FSRS_STORAGE_KEY = "aws_fsrs_schedule_v1";
export const CUSTOM_FLASHCARDS_KEY = "aws_custom_flashcards_v2";

// Who is signed in right now (set by App on every auth change). New custom cards are stamped with it, and
// loadCustomFlashcards() hides cards owned by any other account.
let customCardOwner: string | null = null;
export function setCustomCardOwner(uid: string | null): void {
  if (customCardOwner === uid) return;
  customCardOwner = uid;
  try {
    window.dispatchEvent(new CustomEvent(CUSTOM_FLASHCARDS_UPDATED_EVENT));
  } catch {
    /* no window (tests) */
  }
}
export const CUSTOM_FLASHCARDS_UPDATED_EVENT = "aws_flashcards_updated";
export const FSRS_UPDATED_EVENT = "aws_fsrs_updated";

const MIN_EASE = 1.3;
const MAX_EASE = 3.5;

export function loadFsrsSchedules(): Record<string, FsrsCardRecord> {
  try {
    const raw = localStorage.getItem(FSRS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export function saveFsrsSchedules(schedules: Record<string, FsrsCardRecord>): void {
  try {
    localStorage.setItem(FSRS_STORAGE_KEY, JSON.stringify(schedules));
    window.dispatchEvent(new CustomEvent(FSRS_UPDATED_EVENT));
  } catch (e) {
    console.warn("Failed to persist FSRS schedule locally:", e);
  }
}

export function formatIntervalLabel(intervalDays: number): string {
  if (intervalDays <= 0.02) return "10m";
  if (intervalDays < 0.9) {
    const hours = Math.max(1, Math.round(intervalDays * 24));
    return `${hours}h`;
  }
  const rounded = Math.round(intervalDays);
  if (rounded === 1) return "1d";
  if (rounded < 30) return `${rounded}d`;
  const months = Math.max(1, Math.round(rounded / 30));
  return `${months}mo`;
}

export function computeNextFsrsState(
  prev: FsrsCardRecord | undefined,
  cardId: string,
  rating: FsrsRating,
  nowMs: number = Date.now()
): FsrsCardRecord {
  const prevEase = prev?.easeFactor ?? 2.5;
  const prevInterval = prev?.intervalDays ?? 0;
  const prevReps = prev?.reps ?? 0;
  const prevLapses = prev?.lapses ?? 0;

  let easeFactor = prevEase;
  let intervalDays = prevInterval;
  let reps = prevReps;
  let lapses = prevLapses;
  let status: "known" | "review" = "known";

  if (rating === "again") {
    status = "review";
    reps = 0;
    lapses = prevLapses + 1;
    easeFactor = Math.max(MIN_EASE, Number((prevEase - 0.2).toFixed(2)));
    intervalDays = 0.007; // ~10 minutes
  } else if (rating === "hard") {
    status = prevReps === 0 ? "review" : "known";
    reps = prevReps + 1;
    easeFactor = Math.max(MIN_EASE, Number((prevEase - 0.12).toFixed(2)));
    intervalDays =
      prevReps === 0
        ? 0.5 // 12 hours
        : Math.max(1, Number((Math.max(1, prevInterval) * 1.25).toFixed(1)));
  } else if (rating === "good") {
    status = "known";
    reps = prevReps + 1;
    if (prevReps === 0) {
      intervalDays = 1;
    } else if (prevReps === 1) {
      intervalDays = 3;
    } else {
      intervalDays = Math.min(365, Math.max(3, Math.round(prevInterval * prevEase)));
    }
  } else {
    // easy
    status = "known";
    reps = prevReps + 1;
    easeFactor = Math.min(MAX_EASE, Number((prevEase + 0.15).toFixed(2)));
    if (prevReps === 0) {
      intervalDays = 4;
    } else if (prevReps === 1) {
      intervalDays = 7;
    } else {
      intervalDays = Math.min(365, Math.max(5, Math.round(prevInterval * prevEase * 1.3)));
    }
  }

  const dueAt = new Date(nowMs + intervalDays * 86_400_000).toISOString();
  const lastReviewedAt = new Date(nowMs).toISOString();

  return {
    cardId,
    status,
    rating,
    intervalDays,
    easeFactor,
    reps,
    lapses,
    dueAt,
    lastReviewedAt,
  };
}

export function previewFsrsIntervals(
  prev: FsrsCardRecord | undefined,
  cardId: string
): Record<FsrsRating, string> {
  return {
    again: formatIntervalLabel(computeNextFsrsState(prev, cardId, "again").intervalDays),
    hard: formatIntervalLabel(computeNextFsrsState(prev, cardId, "hard").intervalDays),
    good: formatIntervalLabel(computeNextFsrsState(prev, cardId, "good").intervalDays),
    easy: formatIntervalLabel(computeNextFsrsState(prev, cardId, "easy").intervalDays),
  };
}

export function recordFsrsReview(
  cardId: string,
  rating: FsrsRating,
  nowMs: number = Date.now()
): FsrsCardRecord {
  const schedules = loadFsrsSchedules();
  const next = computeNextFsrsState(schedules[cardId], cardId, rating, nowMs);
  schedules[cardId] = next;
  saveFsrsSchedules(schedules);
  return next;
}

export function isCardDueForReview(
  cardId: string,
  schedules: Record<string, FsrsCardRecord>,
  studyHistory: Record<string, "known" | "review" | null>,
  nowMs: number = Date.now()
): boolean {
  const rec = schedules[cardId];
  const legacyStatus = studyHistory[cardId];

  if (rec) {
    if (rec.status === "review") return true;
    const dueMs = Date.parse(rec.dueAt);
    if (!Number.isNaN(dueMs) && dueMs <= nowMs) return true;
    return false;
  }

  // Fallback for legacy cards without FSRS record: "review" or unseen cards are due
  return legacyStatus === "review" || !legacyStatus;
}

export function getDueFlashcardsCount(
  cards: Flashcard[],
  studyHistory: Record<string, "known" | "review" | null>,
  schedules?: Record<string, FsrsCardRecord>
): number {
  const activeSchedules = schedules ?? loadFsrsSchedules();
  const nowMs = Date.now();
  return cards.filter((c) => isCardDueForReview(c.id, activeSchedules, studyHistory, nowMs)).length;
}

export function getFsrsSummaryMetrics(
  cards: Flashcard[],
  studyHistory: Record<string, "known" | "review" | null>,
  schedules?: Record<string, FsrsCardRecord>
): FsrsSummaryMetrics {
  const activeSchedules = schedules ?? loadFsrsSchedules();
  const nowMs = Date.now();
  let dueCount = 0;
  let overdueCount = 0;
  let lapsedCount = 0;
  let easeSum = 0;
  let trackedCount = 0;
  let durableKnownCount = 0;

  for (const card of cards) {
    const rec = activeSchedules[card.id];
    const legacy = studyHistory[card.id];
    if (rec) {
      trackedCount++;
      easeSum += rec.easeFactor;
      if (rec.lapses > 0) lapsedCount++;
      const dueMs = Date.parse(rec.dueAt);
      const isOverdue = !Number.isNaN(dueMs) && dueMs <= nowMs;
      if (rec.status === "review" || isOverdue) {
        dueCount++;
        if (isOverdue) overdueCount++;
      } else if (rec.status === "known") {
        durableKnownCount++;
      }
    } else {
      if (legacy === "known") {
        durableKnownCount++;
      } else {
        dueCount++;
      }
    }
  }

  return {
    totalTracked: trackedCount,
    dueCount,
    overdueCount,
    lapsedCount,
    avgEaseFactor: trackedCount > 0 ? Number((easeSum / trackedCount).toFixed(2)) : 2.5,
    durableKnownCount,
  };
}

export function loadCustomFlashcards(): Flashcard[] {
  try {
    const raw = localStorage.getItem(CUSTOM_FLASHCARDS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? visibleCards(parsed, customCardOwner) : [];
  } catch {
    return [];
  }
}

/** Everything in storage, including cards owned by other accounts: only for code that must preserve them. */
function loadAllStoredCustomFlashcards(): Flashcard[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(CUSTOM_FLASHCARDS_KEY) || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

/** The signed-in account's own cards (what gets uploaded). Guest cards are never included. */
export function loadAccountCustomFlashcards(uid: string): Flashcard[] {
  return accountCards(loadAllStoredCustomFlashcards(), uid);
}

/** After loading `uid`'s cloud cards: keep guest cards, adopt the cloud copy, drop other accounts' leftovers. */
export function applySignInCustomCards(uid: string, cloud: Flashcard[]): void {
  const merged = mergeForSignIn(loadAllStoredCustomFlashcards(), cloud, uid);
  try {
    localStorage.setItem(CUSTOM_FLASHCARDS_KEY, JSON.stringify(merged));
    window.dispatchEvent(new CustomEvent(CUSTOM_FLASHCARDS_UPDATED_EVENT));
  } catch {
    /* storage unavailable: cards stay in the cloud copy */
  }
}

export function mintCustomFlashcardRecord(card: Omit<Flashcard, "id"> & { id?: string }): Flashcard {
  const existing = loadCustomFlashcards();
  const cleanQuestion = card.question.trim().slice(0, 260);
  const normalizedQ = cleanQuestion.toLowerCase();

  // Deduplicate by near-exact question match
  const found = existing.find((c) => c.question.trim().toLowerCase() === normalizedQ);
  if (found) {
    const schedules = loadFsrsSchedules();
    schedules[found.id] = computeNextFsrsState(schedules[found.id], found.id, "again");
    saveFsrsSchedules(schedules);
    return found;
  }

  const created: Flashcard = {
    id: card.id || `minted-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    domainId: card.domainId || "cloud-technology",
    question: cleanQuestion,
    answer: card.answer.trim().slice(0, 520),
    awsTip: (card.awsTip || "Verified AWS exam takeaway minted into your FSRS Active Recall deck.").trim().slice(0, 320),
    difficulty: card.difficulty || "Medium",
    ownerUid: customCardOwner,
  };

  try {
    localStorage.setItem(CUSTOM_FLASHCARDS_KEY, JSON.stringify([created, ...loadAllStoredCustomFlashcards()]));
    // Queue immediately as due for review
    const schedules = loadFsrsSchedules();
    schedules[created.id] = {
      cardId: created.id,
      status: "review",
      rating: "again",
      intervalDays: 0,
      easeFactor: 2.5,
      reps: 0,
      lapses: 0,
      dueAt: new Date().toISOString(),
      lastReviewedAt: new Date().toISOString(),
    };
    saveFsrsSchedules(schedules);
    window.dispatchEvent(new CustomEvent(CUSTOM_FLASHCARDS_UPDATED_EVENT, { detail: created }));
  } catch (e) {
    console.warn("Failed to persist minted flashcard:", e);
  }

  return created;
}

export interface PrioritizedFsrsQueueResult {
  orderedDueCards: Flashcard[];
  overdueCards: Flashcard[];
  mintedTrapCards: Flashcard[];
  weakDomainCards: Flashcard[];
  dueNowCount: number;
  overdueCount: number;
  lapsedCount: number;
  mintedTrapCount: number;
}

/**
 * Ranks due cards into an intelligent Apple-caliber Smart Review Queue:
 * 1) Overdue / Lapsed cards first
 * 2) Auto-minted repair cards from missed Simulator/Placement traps
 * 3) Weakest-domain due cards
 * 4) Remaining due / unseen cards
 */
export function getPrioritizedFsrsQueue(
  cards: Flashcard[],
  studyHistory: Record<string, "known" | "review" | null>,
  weakestDomainId?: string,
  schedules?: Record<string, FsrsCardRecord>,
  nowMs: number = Date.now()
): PrioritizedFsrsQueueResult {
  const activeSchedules = schedules ?? loadFsrsSchedules();
  const dueEntries: Array<{
    card: Flashcard;
    priorityTier: number;
    dueMs: number;
    isOverdue: boolean;
    isMinted: boolean;
    isLapsed: boolean;
  }> = [];

  for (const card of cards) {
    if (!isCardDueForReview(card.id, activeSchedules, studyHistory, nowMs)) continue;
    const rec = activeSchedules[card.id];
    const parsedDue = rec?.dueAt ? Date.parse(rec.dueAt) : nowMs;
    const dueMs = Number.isNaN(parsedDue) ? nowMs : parsedDue;
    const isLapsed = Boolean(rec && rec.lapses > 0);
    const isOverdue = Boolean(rec && (rec.status === "review" || dueMs <= nowMs));
    const isMinted = card.id.startsWith("trap-mint-") || card.id.startsWith("minted-") || card.id.startsWith("placement-");

    let priorityTier = 4;
    if (isLapsed || (rec?.status === "review")) {
      priorityTier = 1;
    } else if (isMinted) {
      priorityTier = 2;
    } else if (isOverdue && weakestDomainId && card.domainId === weakestDomainId) {
      priorityTier = 3;
    } else if (weakestDomainId && card.domainId === weakestDomainId) {
      priorityTier = 3;
    }

    dueEntries.push({
      card,
      priorityTier,
      dueMs,
      isOverdue,
      isMinted,
      isLapsed,
    });
  }

  dueEntries.sort((a, b) => {
    if (a.priorityTier !== b.priorityTier) return a.priorityTier - b.priorityTier;
    return a.dueMs - b.dueMs;
  });

  const orderedDueCards = dueEntries.map((e) => e.card);
  const overdueCards = dueEntries.filter((e) => e.isOverdue || e.isLapsed).map((e) => e.card);
  const mintedTrapCards = dueEntries.filter((e) => e.isMinted).map((e) => e.card);
  const weakDomainCards = weakestDomainId
    ? dueEntries.filter((e) => e.card.domainId === weakestDomainId).map((e) => e.card)
    : [];

  return {
    orderedDueCards,
    overdueCards,
    mintedTrapCards,
    weakDomainCards,
    dueNowCount: orderedDueCards.length,
    overdueCount: overdueCards.length,
    lapsedCount: dueEntries.filter((e) => e.isLapsed).length,
    mintedTrapCount: mintedTrapCards.length,
  };
}

export function mintQuizTrapCardIfMissed(input: {
  id: string;
  domainId: string;
  domainName?: string;
  question: string;
  answer: string;
  tip?: string;
}): Flashcard {
  return mintCustomFlashcardRecord({
    id: `trap-mint-${input.id}`,
    domainId: input.domainId || "cloud-technology",
    question: `${input.domainName ? `${input.domainName}: ` : ""}${input.question.slice(0, 210)}`,
    answer: input.answer.slice(0, 480),
    awsTip: input.tip || "Auto-queued into your Smart Review Queue after a missed practice check.",
    difficulty: "Hard",
  });
}
