// Removes a learner's own Firestore documents. Used by "Reset All Progress" and account deletion.
// Kept apart from firebase.ts so the rules tests can run this exact code against the emulator.
import { collection, deleteDoc, doc, getDocs, limit, query, where, type Firestore } from "firebase/firestore";

const PROGRESS = ["flashcards", "distractorProgress", "architectureProgress", "confidenceSnapshots", "agentHandoffs"];
const ACCOUNT_ONLY = ["profile", "interviewSessions", "socraticSessions", "podcastEpisodes"];
const SINGLES: Array<[string, string]> = [
  ["workforceMemory", "state"],
  ["honePathway", "state"],
  ["blueprintProgress", "state"],
  ["learningPath", "state"],
  ["confidenceConfig", "state"],
];

type Step = <T>(promise: Promise<T>, ms: number, fallback: T) => Promise<T>;

/** `uid` must already be a safe document id. `step` time-boxes each call and swallows its failure. */
export async function clearProgressDocs(db: Firestore, uid: string, step: Step, opts: { everything?: boolean } = {}): Promise<void> {
  for (const name of [...PROGRESS, ...(opts.everything ? ACCOUNT_ONLY : [])]) {
    const all = collection(db, "users", uid, name);
    // Security rules only allow listing snapshots through a query that names the owner.
    const q = name === "confidenceSnapshots" ? query(all, where("userId", "==", uid), limit(500)) : query(all, limit(500));
    const snap = await step(getDocs(q), 4000, null as any);
    if (!snap || !snap.docs) continue;
    await Promise.all(snap.docs.map((d: any) => step(deleteDoc(d.ref), 3000, null as any)));
  }
  await Promise.all(SINGLES.map(([c, d]) => step(deleteDoc(doc(db, "users", uid, c, d)), 3000, null as any)));
}
