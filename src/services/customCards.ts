// Custom flashcard ownership rules (pure functions, no storage access so the server and the tests can use them).
//
// A custom card is either a GUEST card (ownerUid null or absent: made while signed out, never tied to an account)
// or an ACCOUNT card (ownerUid = the Firebase uid that made it). Rules:
//   - an account's cards sync to that account in the cloud and are removed from this browser on sign-out;
//   - guest cards stay on the device and are never uploaded or attached to an account without the learner choosing;
//   - one account never sees another account's cards, even if a copy was left behind on a shared device.
import type { Flashcard } from "../types";

export const MAX_CUSTOM_CARDS = 200;

const DIFFICULTIES = new Set(["easy", "medium", "hard", "Easy", "Medium", "Hard"]);
const str = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");

/** Server-side clean-up of an uploaded list: bounded count and field sizes, no ownerUid (the account is the owner). */
export function sanitizeCustomFlashcards(input: unknown): Flashcard[] {
  if (!Array.isArray(input)) return [];
  const seen = new Set<string>();
  const out: Flashcard[] = [];
  for (const raw of input) {
    if (out.length >= MAX_CUSTOM_CARDS) break;
    const c: any = raw;
    const id = str(c?.id, 64).replace(/[^a-zA-Z0-9_-]/g, "");
    const question = str(c?.question, 260).trim();
    const answer = str(c?.answer, 520).trim();
    if (!id || !question || !answer || seen.has(id)) continue;
    seen.add(id);
    const card: Flashcard = {
      id,
      domainId: str(c?.domainId, 64).replace(/[^a-zA-Z0-9_-]/g, "") || "cloud-technology",
      question,
      answer,
    };
    const tip = str(c?.awsTip, 320).trim();
    if (tip) card.awsTip = tip;
    if (typeof c?.difficulty === "string" && DIFFICULTIES.has(c.difficulty)) card.difficulty = c.difficulty;
    out.push(card);
  }
  return out;
}

export function parseCustomFlashcards(raw: string | null | undefined): Flashcard[] {
  try {
    return sanitizeCustomFlashcards(JSON.parse(raw || "[]"));
  } catch {
    return [];
  }
}

/** Cards this viewer may see: guest cards plus cards owned by `uid` (nothing owned by anyone else). */
export function visibleCards(cards: Flashcard[], uid: string | null): Flashcard[] {
  return cards.filter((c) => !c.ownerUid || (uid !== null && c.ownerUid === uid));
}

/** What stays in this browser after sign-out: guest cards only. */
export function withoutAccountCards(cards: Flashcard[]): Flashcard[] {
  return cards.filter((c) => !c.ownerUid);
}

/** The cards that belong to `uid`, which is what gets uploaded. */
export function accountCards(cards: Flashcard[], uid: string): Flashcard[] {
  return cards.filter((c) => c.ownerUid === uid);
}

/**
 * Local storage after loading `uid`'s cloud cards: guest cards stay; the cloud copy becomes the account's cards;
 * account cards made here that the cloud does not have yet are kept so nothing unsynced is lost; leftovers owned by
 * a different account are dropped.
 */
export function mergeForSignIn(local: Flashcard[], cloud: Flashcard[], uid: string): Flashcard[] {
  const guest = local.filter((c) => !c.ownerUid);
  const cloudOwned = cloud.map((c) => ({ ...c, ownerUid: uid }));
  const cloudIds = new Set(cloudOwned.map((c) => c.id));
  const unsynced = local.filter((c) => c.ownerUid === uid && !cloudIds.has(c.id));
  return [...unsynced, ...cloudOwned, ...guest];
}
