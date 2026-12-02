// Firestore security rules, run against the local emulator (npm run test:rules). Nothing live is touched.
// The sample documents mirror what the write helpers in src/lib/firebase.ts send.
import { readFileSync } from "node:fs";
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from "@firebase/rules-unit-testing";
import { collection, deleteDoc, doc, getDoc, getDocs, limit, query, setDoc, updateDoc, where, type Firestore } from "firebase/firestore";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { clearProgressDocs } from "../../src/lib/firestoreCleanup";

let env: RulesTestEnvironment;
const NOW = "2026-01-01T00:00:00.000Z";

beforeAll(async () => {
  env = await initializeTestEnvironment({ projectId: "demo-cloudmaster", firestore: { rules: readFileSync("firestore.rules", "utf8") } });
});
afterAll(async () => env?.cleanup());
beforeEach(async () => env.clearFirestore());

const verified = (uid: string) => env.authenticatedContext(uid, { email_verified: true, firebase: { sign_in_provider: "google.com" } }).firestore() as unknown as Firestore;
const anonymousUser = (uid: string) => env.authenticatedContext(uid, { firebase: { sign_in_provider: "anonymous" } }).firestore() as unknown as Firestore;
const unverified = (uid: string) => env.authenticatedContext(uid, { email_verified: false, firebase: { sign_in_provider: "password" } }).firestore() as unknown as Firestore;
const signedOut = () => env.unauthenticatedContext().firestore() as unknown as Firestore;
const seed = (path: string, data: object) => env.withSecurityRulesDisabled(async (ctx) => setDoc(doc(ctx.firestore() as unknown as Firestore, path), data));
const count = async (path: string) => {
  let n = 0;
  await env.withSecurityRulesDisabled(async (ctx) => {
    n = (await getDocs(collection(ctx.firestore() as unknown as Firestore, path))).size;
  });
  return n;
};

interface Case {
  name: string;
  id: string;
  valid: Record<string, unknown>;
  /** A change the rules must refuse. */
  invalid: Record<string, unknown>;
}

const U = "alice";
const CASES: Case[] = [
  { name: "profile", id: "main", valid: { totalStudyMinutes: 10, updatedAt: NOW }, invalid: { totalStudyMinutes: -1 } },
  { name: "flashcards", id: "fc-1", valid: { status: "known", rating: "good", intervalDays: 1, easeFactor: 2.5, reps: 1, lapses: 0, dueAt: NOW, lastReviewedAt: NOW }, invalid: { status: "mastered" } },
  { name: "interviewSessions", id: "s1", valid: { sessionId: "s1", status: "active", scenarioId: "x", currentScenarioIndex: 0, userResponse: "", scorecards: [], transcripts: [], difficultyMode: "Medium", updatedAt: NOW, createdAt: NOW }, invalid: { userResponse: "x".repeat(40001) } },
  { name: "socraticSessions", id: "s1", valid: { sessionId: "s1", status: "active", messages: [], topic: "IAM", updatedAt: NOW, createdAt: NOW }, invalid: { messages: Array(121).fill("m") } },
  { name: "workforceMemory", id: "state", valid: { userId: U, activeCertTrack: "CLF-C02", pillarScores: {}, weakConcepts: [], recentEvents: [], bubblePreferences: { muted: false, snoozeUntil: null, autoNarrate: false }, totalAudioLessonsCompleted: 0, avgReactionMs: 7400, updatedAt: NOW }, invalid: { userId: "bob" } },
  { name: "agentHandoffs", id: "h1", valid: { id: "h1", userId: U, fromAgent: "archie", toAgent: "guardian", pillar: "security", certTrack: "CLF-C02", summary: "Review IAM", recommendedTab: "question-bank", resolved: false, createdAt: NOW }, invalid: { fromAgent: "intruder" } },
  { name: "podcastEpisodes", id: "e1", valid: { id: "e1", userId: U, title: "S3", topic: "Storage", lengthPreset: "brief", durationSeconds: 60, progressSeconds: 0, completed: false, isPinned: false, turns: [], createdAt: NOW, lastPlayedAt: NOW }, invalid: { durationSeconds: 3601 } },
  { name: "architectureProgress", id: "vpc", valid: { scenarioId: "vpc", userId: U, exploredNodeIds: [], simulatedFaultsTested: [], enabledGuardrails: [], challengePassed: false, updatedAt: NOW }, invalid: { aiCritiqueScore: 101 } },
  { name: "distractorProgress", id: "v-1", valid: { pairId: "v-1", userId: U, mastered: false, flagged: false, aiTrapAttempts: 2, aiTrapCorrect: 1, lastPracticedAt: NOW, updatedAt: NOW }, invalid: { aiTrapCorrect: 3 } },
  { name: "honePathway", id: "state", valid: { userId: U, bypassLocks: false, dailyGoal: 5, studyStreak: 0, streakDays: {}, votedFeatures: {}, updatedAt: NOW }, invalid: { studyStreak: 4000 } },
  { name: "blueprintProgress", id: "state", valid: { userId: U, completedIds: [], selectedAnswers: {}, exploredNodeIds: [], claimedQuestIds: [], activePlaylistIds: [], updatedAt: NOW }, invalid: { completedIds: Array(31).fill("a") } },
  { name: "learningPath", id: "state", valid: { userId: U, placementCompleted: true, placementScore: 5, placementAnswers: [], certTrack: "CLF-C02", dailyGoalMinutes: 15, targetExamDate: "", weakestDomainId: "", dailyPathDate: "2026-01-01", completedDailyStepIds: [], dismissedOnboarding: false, updatedAt: NOW }, invalid: { placementScore: 11 } },
  { name: "confidenceSnapshots", id: "snap1", valid: { id: "snap1", userId: U, certTrack: "CLF-C02", scaledScore: 700, readinessScore: 60, cmi16Score: 50, passProbability: 55, createdAt: NOW }, invalid: { scaledScore: 1001 } },
  { name: "confidenceConfig", id: "state", valid: { userId: U, checklistState: {}, targetBufferScore: 755, updatedAt: NOW }, invalid: { targetBufferScore: 600 } },
];

it("has a case for every collection under users/", () => {
  const rules = readFileSync("firestore.rules", "utf8");
  const inRules = [...rules.matchAll(/^ {6}match \/(\w+)\/\{/gm)].map((m) => m[1]).sort();
  expect(CASES.map((c) => c.name).sort()).toEqual(inRules);
});

describe.each(CASES)("users/{uid}/$name", ({ name, id, valid, invalid }) => {
  const path = `users/${U}/${name}/${id}`;

  it("lets the owner create, read and delete", async () => {
    const db = verified(U);
    await assertSucceeds(setDoc(doc(db, path), valid));
    await assertSucceeds(getDoc(doc(db, path)));
    await assertSucceeds(deleteDoc(doc(db, path)));
  });

  it("refuses another learner and a signed-out visitor", async () => {
    await seed(path, valid);
    for (const db of [verified("bob"), signedOut()]) {
      await assertFails(getDoc(doc(db, path)));
      await assertFails(getDocs(collection(db, `users/${U}/${name}`)));
      await assertFails(setDoc(doc(db, path), valid));
      await assertFails(deleteDoc(doc(db, path)));
    }
  });

  it("refuses invalid and unknown fields on create and on update", async () => {
    const db = verified(U);
    await assertFails(setDoc(doc(db, path), { ...valid, ...invalid }));
    await assertFails(setDoc(doc(db, path), { ...valid, isAdmin: true }));
    await seed(path, valid);
    await assertFails(updateDoc(doc(db, path), invalid));
    await assertFails(updateDoc(doc(db, path), { isAdmin: true }));
  });

  it("refuses writes from an email account that has not verified its address", async () => {
    await assertFails(setDoc(doc(unverified(U), path), valid));
  });
});

describe("one-way and fixed fields", () => {
  it("locks a completed session", async () => {
    const path = `users/${U}/socraticSessions/s1`;
    await seed(path, { sessionId: "s1", status: "completed", updatedAt: NOW, createdAt: NOW });
    await assertFails(updateDoc(doc(verified(U), path), { status: "active" }));
  });

  it("lets a handoff be resolved once and not rewritten", async () => {
    const path = `users/${U}/agentHandoffs/h1`;
    await seed(path, CASES.find((c) => c.name === "agentHandoffs")!.valid);
    await assertFails(updateDoc(doc(verified(U), path), { summary: "changed" }));
    await assertSucceeds(updateDoc(doc(verified(U), path), { resolved: true, resolvedAt: NOW }));
    await assertFails(updateDoc(doc(verified(U), path), { resolved: false }));
  });

  it("never lets a saved snapshot be edited", async () => {
    const path = `users/${U}/confidenceSnapshots/snap1`;
    await seed(path, CASES.find((c) => c.name === "confidenceSnapshots")!.valid);
    await assertFails(updateDoc(doc(verified(U), path), { readinessScore: 99 }));
  });
});

describe("root documents", () => {
  it("never allows writing users/{uid} itself", async () => {
    await assertFails(setDoc(doc(verified(U), `users/${U}`), { anything: 1 }));
  });

  it("denies collections that have no rule", async () => {
    await assertFails(getDoc(doc(verified(U), "test/connection")));
    await assertFails(setDoc(doc(verified(U), "admin/config"), { a: 1 }));
  });
});

describe("leaderboard", () => {
  const entry = { userId: U, displayName: "Alice", email: "", photoURL: "https://example.test/a.png", streak: 3, updatedAt: NOW };

  it("is publicly readable and writable only by its verified owner", async () => {
    await assertSucceeds(setDoc(doc(verified(U), `leaderboard/${U}`), entry));
    await assertSucceeds(getDocs(query(collection(signedOut(), "leaderboard"), limit(25))));
    await assertFails(setDoc(doc(verified("bob"), `leaderboard/${U}`), entry));
  });

  it("refuses anonymous and unverified accounts", async () => {
    await assertFails(setDoc(doc(anonymousUser(U), `leaderboard/${U}`), entry));
    await assertFails(setDoc(doc(unverified(U), `leaderboard/${U}`), entry));
  });

  it("never stores an email, a non-https picture or an impossible streak", async () => {
    for (const bad of [{ email: "a@example.test" }, { photoURL: "javascript:alert(1)" }, { streak: 5001 }]) {
      await assertFails(setDoc(doc(verified(U), `leaderboard/${U}`), { ...entry, ...bad }));
    }
  });
});

describe("clearing a learner's documents (reset and account deletion)", () => {
  const step = async <T,>(promise: Promise<T>, _ms: number, fallback: T) => promise.catch(() => fallback);
  const seedAll = () => Promise.all(CASES.map((c) => seed(`users/${U}/${c.name}/${c.id}`, c.valid)));

  it("listing snapshots needs a query that names the owner", async () => {
    await seed(`users/${U}/confidenceSnapshots/snap1`, CASES.find((c) => c.name === "confidenceSnapshots")!.valid);
    const all = collection(verified(U), `users/${U}/confidenceSnapshots`);
    await assertFails(getDocs(query(all, limit(500))));
    await assertSucceeds(getDocs(query(all, where("userId", "==", U), limit(500))));
  });

  it("account deletion leaves nothing behind", async () => {
    await seedAll();
    await clearProgressDocs(verified(U), U, step, { everything: true });
    const left: string[] = [];
    for (const c of CASES) if (await count(`users/${U}/${c.name}`)) left.push(c.name);
    expect(left).toEqual([]);
  });

  it("a progress reset keeps sessions, profile and podcasts", async () => {
    await seedAll();
    await clearProgressDocs(verified(U), U, step);
    const left: string[] = [];
    for (const c of CASES) if (await count(`users/${U}/${c.name}`)) left.push(c.name);
    expect(left.sort()).toEqual(["interviewSessions", "podcastEpisodes", "profile", "socraticSessions"]);
  });
});
