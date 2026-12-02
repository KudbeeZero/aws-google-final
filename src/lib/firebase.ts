import type { Flashcard } from "../types";
import { initializeApp, getApps, getApp } from "firebase/app";
import { track } from "./analytics";
import { 
  getAuth,
  connectAuthEmulator,
  GoogleAuthProvider,
  signInWithPopup, 
  signInWithRedirect,
  signOut, 
  onAuthStateChanged,
  User,
  signInAnonymously,
  createUserWithEmailAndPassword,
  sendEmailVerification,
  linkWithCredential,
  EmailAuthProvider,
  signInWithEmailAndPassword,
  updateProfile
} from "firebase/auth";
import { 
  getFirestore, 
  initializeFirestore,
  doc, 
  setDoc, 
  getDoc, 
  getDocFromServer,
  updateDoc,
  deleteDoc,
  collection,
  query,
  where,
  orderBy,
  limit,
  getDocs
} from "firebase/firestore";
import firebaseConfig from "../../firebase-applet-config.json";
import type {
  AgentHandoff,
  AwsPillarId,
  CertTrack,
  SharedAgentMemoryState,
  WorkforceAgentId,
} from "../types/workforce";
import type {
  ArchitectureProgressRecord,
  DistractorProgressRecord,
  FsrsCardRecord,
} from "../types/studyLoop";

// Initialize Firebase
const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();

export const auth = getAuth(app);

// Local development only: route sign-in to the Firebase Auth Emulator (npm run dev:emulator), which
// works on localhost with no Google popup and no Firebase console changes. Production builds never
// include this because import.meta.env.DEV is false there.
const AUTH_EMULATOR_URL: string | undefined = import.meta.env.DEV ? import.meta.env.VITE_AUTH_EMULATOR_URL : undefined;
export const isAuthEmulator = Boolean(AUTH_EMULATOR_URL);
if (AUTH_EMULATOR_URL) {
  connectAuthEmulator(auth, AUTH_EMULATOR_URL, { disableWarnings: true });
}

const databaseId = (firebaseConfig as any).firestoreDatabaseId || "ai-studio-awsgoogle-604aa811-c001-435f-9b8a-79bcde52948d";
let dbInstance: ReturnType<typeof getFirestore>;
try {
  dbInstance = initializeFirestore(app, { ignoreUndefinedProperties: true }, databaseId);
} catch {
  dbInstance = getFirestore(app, databaseId);
}
export const db = dbInstance;
export const googleProvider = new GoogleAuthProvider();

// Validate Connection to Firestore on boot
export async function testConnection(): Promise<boolean> {
  if (typeof window === "undefined") return false;
  try {
    await getDocFromServer(doc(db, "test", "connection"));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes("the client is offline")) {
      console.error("Please check your Firebase configuration (Firestore client is offline).");
    }
    return false;
  }
}

if (typeof window !== "undefined") {
  void testConnection();
}

/**
 * Recursively strips `undefined` values from objects and arrays so Firestore
 * setDoc/updateDoc calls never fail with "Unsupported field value: undefined".
 */
function sanitizeForFirestore<T>(value: T): T {
  if (Array.isArray(value)) {
    return value
      .filter((item) => item !== undefined)
      .map((item) => sanitizeForFirestore(item)) as unknown as T;
  }
  if (value !== null && typeof value === "object") {
    if (value instanceof Date) {
      return value;
    }
    const clean: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        clean[k] = sanitizeForFirestore(v);
      }
    }
    return clean as T;
  }
  return value;
}

export class FirebaseAuthError extends Error {
  code: string;
  suggestedAction?: string;
  errorGuide?: string;

  constructor(code: string, message: string, suggestedAction?: string, errorGuide?: string) {
    super(message);
    this.name = "FirebaseAuthError";
    this.code = code;
    this.suggestedAction = suggestedAction;
    this.errorGuide = errorGuide;
  }
}

export interface AuthDiagnosticResult {
  isIframe: boolean;
  isCustomDomain: boolean;
  hostname: string;
  isFirebaseAppDomain: boolean;
  suggestedAction?: string;
  errorGuide?: string;
}

export const getAuthDiagnostics = (): AuthDiagnosticResult => {
  if (typeof window === "undefined") {
    return { isIframe: false, isCustomDomain: false, hostname: "", isFirebaseAppDomain: false };
  }

  const hostname = window.location.hostname;
  const isIframe = window.self !== window.top;
  
  const standardDomains = [
    "localhost", 
    "127.0.0.1", 
    "firebaseapp.com", 
    "web.app",
    "google.com"
  ];
  
  const isAISPreview = hostname.includes("run.app") || hostname.includes("aistudio");
  const isStandard = standardDomains.some(d => hostname === d || hostname.endsWith("." + d));
  const isCustomDomain = !isStandard && !isAISPreview;
  const isFirebaseAppDomain = hostname.endsWith("firebaseapp.com") || hostname.endsWith("web.app");

  let suggestedAction = undefined;
  let errorGuide = undefined;

  if (isIframe) {
    suggestedAction = "Click 'Open App in New Tab' to bypass iframe sign-in restrictions.";
    errorGuide = "Google Sign-In is blocked inside nested cross-origin iframes by modern browser security policies.";
  } else if (isCustomDomain) {
    suggestedAction = `Add '${hostname}' to your 'Authorized Domains' in the Firebase Console (under Authentication -> Settings -> Authorized Domains).`;
    errorGuide = `The domain '${hostname}' must be authorized in your Firebase Project to allow Google Authentication popups/redirects.`;
  }

  return {
    isIframe,
    isCustomDomain,
    hostname,
    isFirebaseAppDomain,
    suggestedAction,
    errorGuide
  };
};

// Google login helper
export const loginWithGoogle = async () => {
  const isIframe = typeof window !== "undefined" && window.self !== window.top;
  const hostname = typeof window !== "undefined" ? window.location.hostname : "";
  
  try {
    const result = await signInWithPopup(auth, googleProvider);
    track("sign_in_completed", { method: "google" });
    return result.user;
  } catch (error: any) {
    console.error("Firebase Auth sign in popup error details:", error);
    
    const errorCode = error.code || "";
    let suggestedAction = "";
    let errorGuide = "";

    if (errorCode === "auth/unauthorized-domain") {
      suggestedAction = `Add '${hostname}' to the 'Authorized Domains' list in your Firebase Console under Authentication -> Settings.` +
        (hostname === "localhost" || hostname === "127.0.0.1" ? " For local development you can skip this: run 'npm run dev:emulator' and use the Local test account button." : "");
      errorGuide = `The domain '${hostname}' is not authorized to perform Google Sign-In with your current Firebase project settings.`;
      throw new FirebaseAuthError(errorCode, error.message, suggestedAction, errorGuide);
    } else if (errorCode === "auth/popup-blocked") {
      suggestedAction = "Disable popup blockers for this site in your browser address bar or use Email Sign-In instead.";
      errorGuide = "Your browser blocked the Google authentication popup window.";
      throw new FirebaseAuthError(errorCode, error.message, suggestedAction, errorGuide);
    } else if (errorCode === "auth/web-storage-unsupported") {
      suggestedAction = "Enable third-party cookies or disable 'Block third-party cookies' in your browser's privacy/security settings.";
      errorGuide = "Browser local storage or cookie policies are preventing the auth state from being saved.";
      throw new FirebaseAuthError(errorCode, error.message, suggestedAction, errorGuide);
    }

    if (isIframe) {
      throw new Error("Google Sign-In is restricted inside preview iframes. Please open the app in a new tab.");
    }

    // Fallback to redirect if popup is blocked/cancelled and we are not in an iframe
    try {
      await signInWithRedirect(auth, googleProvider);
    } catch (redirectError: any) {
      console.error("Firebase Auth sign in redirect error:", redirectError);
      
      const rCode = redirectError.code || "";
      if (rCode === "auth/unauthorized-domain") {
        suggestedAction = `Add '${hostname}' to the 'Authorized Domains' list in your Firebase Console under Authentication -> Settings.`;
        errorGuide = `The domain '${hostname}' is not authorized to perform Google Sign-In with your current Firebase project settings.`;
        throw new FirebaseAuthError(rCode, redirectError.message, suggestedAction, errorGuide);
      }
      throw redirectError;
    }
  }
};

// Anonymous login helper
export const loginAnonymously = async () => {
  try {
    const result = await signInAnonymously(auth);
    return result.user;
  } catch (error) {
    console.error("Firebase Anonymous login error:", error);
    throw error;
  }
};

// Algorand Pera Wallet login helper
export const loginWithAlgorandPera = async (walletAddress: string) => {
  try {
    const result = await signInAnonymously(auth);
    const displayName = `ALGO (${walletAddress.slice(0, 4)}...${walletAddress.slice(-4)})`;
    await updateProfile(result.user, {
      displayName: displayName
    });
    return result.user;
  } catch (error: any) {
    console.warn("Firebase Anonymous login restricted for Algorand wallet, using local session fallback:", error?.message || error);
    // Fallback user object for Algorand wallet session when Firebase Auth admin-restricted-operation occurs
    const displayName = `ALGO (${walletAddress.slice(0, 4)}...${walletAddress.slice(-4)})`;
    return {
      uid: `algo-wallet-${walletAddress}`,
      email: `${walletAddress.slice(0, 8)}@algorand.testnet`,
      displayName: displayName,
      emailVerified: true,
      isAnonymous: false,
      metadata: {},
      providerData: [],
      refreshToken: "",
      tenantId: null,
      delete: async () => {},
      getIdToken: async () => "mock-token",
      getIdTokenResult: async () => ({ token: "mock-token", authTime: "", issuedAtTime: "", expirationTime: "", signInProvider: null, signInSecondFactor: null, claims: {} }),
      reload: async () => {},
      toJSON: () => ({})
    } as any;
  }
};

// Email registration helper
export const registerWithEmail = async (email: string, password: string) => {
  try {
    // A guest (anonymous) session is upgraded in place so its uid, and the data synced under it, survive.
    // linkWithCredential throws auth/email-already-in-use when the email already has an account; the
    // caller shows "sign in instead" and the guest session stays untouched.
    const guest = auth.currentUser;
    const result = guest?.isAnonymous
      ? await linkWithCredential(guest, EmailAuthProvider.credential(email, password))
      : await createUserWithEmailAndPassword(auth, email, password);
    // firestore.rules only accept writes from verified emails (or anonymous guests), so a new
    // email account needs this link before its Firestore sync works. Postgres sync works meanwhile.
    await sendEmailVerification(result.user).catch((err) => console.warn("Verification email not sent:", err?.code || err));
    track("sign_in_completed", { method: "email_signup" });
    return result.user;
  } catch (error) {
    console.error("Firebase Email registration error:", error);
    throw error;
  }
};

// Email login helper
export const loginWithEmail = async (email: string, password: string) => {
  try {
    const result = await signInWithEmailAndPassword(auth, email, password);
    track("sign_in_completed", { method: "email" });
    return result.user;
  } catch (error) {
    console.error("Firebase Email login error:", error);
    throw error;
  }
};

// One-tap local test account (Auth Emulator only). Creates the account on first use.
export const DEV_ACCOUNT_EMAIL = "learner@cloudmaster.test";
export const loginWithDevAccount = async () => {
  if (!isAuthEmulator) {
    throw new Error("The local test account only works with the Auth Emulator (npm run dev:emulator).");
  }
  const password = "cloudmaster-local-dev";
  try {
    const signedIn = (await signInWithEmailAndPassword(auth, DEV_ACCOUNT_EMAIL, password)).user;
    track("sign_in_completed", { method: "dev" });
    return signedIn;
  } catch (error: any) {
    if (error?.code !== "auth/user-not-found" && error?.code !== "auth/invalid-credential") throw error;
    const created = await createUserWithEmailAndPassword(auth, DEV_ACCOUNT_EMAIL, password);
    await updateProfile(created.user, { displayName: "Local Test Learner" });
    track("sign_in_completed", { method: "dev" });
    return created.user;
  }
};

// The app registers a function that saves the latest progress, so the last seconds of study are not lost on sign-out.
export type SignOutPrep = { saved: boolean; unsynced: boolean };
let beforeSignOut: (() => Promise<SignOutPrep>) | null = null;
export const setBeforeSignOut = (fn: (() => Promise<SignOutPrep>) | null) => {
  beforeSignOut = fn;
};

export const UNSYNCED_SIGN_OUT_MESSAGE = "You have changes that haven't synced. Sign out anyway?";

// Sign out helper
// Resolves false when the learner chose to stay signed in (unsynced changes and they cancelled the warning).
export const logoutUser = async (): Promise<boolean> => {
  try {
    if (beforeSignOut) {
      // Best effort and bounded: a slow network must never trap the learner in a signed-in session.
      const prep = await Promise.race([
        beforeSignOut().catch((): SignOutPrep => ({ saved: false, unsynced: true })),
        new Promise<SignOutPrep>((resolve) => setTimeout(() => resolve({ saved: false, unsynced: true }), 3000)),
      ]);
      // Signing out wipes this browser's copy, so changes that never reached the account would be lost for good.
      if (prep.unsynced && !prep.saved && typeof window !== "undefined" && !window.confirm(UNSYNCED_SIGN_OUT_MESSAGE)) {
        return false;
      }
    }
    await signOut(auth);
    return true;
  } catch (error) {
    console.error("Firebase Signout error:", error);
    throw error;
  }
};

// Sync user study progress to/from firestore
export interface CloudProgress {
  /** The account's own custom flashcards (guest cards are never uploaded). */
  customFlashcards?: Flashcard[];
  totalStudyMinutes: number;
  todayStudyMinutes: number;
  dailyStudyGoal: number;
  studyHistory: { [key: string]: "known" | "review" | null };
  quizHistory: any;
  dailyMinutesLog?: { [dateKey: string]: number };
  algorandWalletAddress?: string;
  honePathwayState?: any;
  trickSimulatorState?: any;
  vaultState?: any;
}

// The server refuses saves that would wipe existing history. A deliberate reset (Reset buttons) calls
// allowProgressReset() so exactly the next save is allowed to shrink it.
let nextSaveMayReset = false;
export const allowProgressReset = () => {
  nextSaveMayReset = true;
};

// Resolves true only when the server stored the progress, so callers can tell "saved" from "still waiting to sync".
export const saveProgressToCloud = async (userId: string, progress: CloudProgress): Promise<boolean> => {
  const allowReset = nextSaveMayReset;
  try {
    const token = await auth.currentUser?.getIdToken();
    if (!token) {
      console.warn("No auth token available for saveProgressToCloud");
      return false;
    }
    const response = await fetch("/api/progress", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${token}`
      },
      body: JSON.stringify(allowReset ? { ...progress, allowReset: true } : progress)
    });
    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }
    if (allowReset) nextSaveMayReset = false;
    return true;
  } catch (error) {
    console.error("Failed to save progress to cloud:", error);
    return false;
  }
};

// Per-account copy of the progress in this browser. Keyed by uid, so two accounts on one device never
// see or merge each other's data. It is only a fallback when the cloud copy cannot be loaded.
const userProgressCacheKey = (uid: string) => `aws_user_${uid}_progress_v1`;

export const readUserProgressCache = (uid: string): CloudProgress | null => {
  try {
    const raw = localStorage.getItem(userProgressCacheKey(uid));
    return raw ? (JSON.parse(raw) as CloudProgress) : null;
  } catch {
    return null;
  }
};

export const writeUserProgressCache = (uid: string, progress: CloudProgress): void => {
  try {
    localStorage.setItem(userProgressCacheKey(uid), JSON.stringify(progress));
  } catch {
    /* storage full or unavailable: the cloud copy is still the source of truth */
  }
};

export type CloudProgressLoad ={ ok: true; data: CloudProgress | null } | { ok: false };

/**
 * Like getProgressFromCloud, but tells "this account has no saved progress yet" ({ ok: true, data: null })
 * apart from "the server could not be reached" ({ ok: false }). Callers must never overwrite the cloud
 * copy after a failed load, or a network blip would wipe the learner's real progress.
 */
export const loadProgressFromCloud = async (): Promise<CloudProgressLoad> => {
  try {
    const token = await auth.currentUser?.getIdToken();
    if (!token) return { ok: false };
    const response = await fetch("/api/progress", { headers: { Authorization: `Bearer ${token}` } });
    if (!response.ok) return { ok: false };
    return { ok: true, data: (await response.json()) ?? null };
  } catch (error) {
    console.warn("Failed to load progress from cloud:", error);
    return { ok: false };
  }
};

export const getProgressFromCloud = async (userId: string): Promise<CloudProgress | null> => {
  try {
    const token = await auth.currentUser?.getIdToken();
    if (!token) {
      console.warn("No auth token available for getProgressFromCloud");
      return null;
    }
    const response = await fetch("/api/progress", {
      headers: {
        "Authorization": `Bearer ${token}`
      }
    });
    if (response.ok) {
      return await response.json();
    }
    return null;
  } catch (error) {
    console.error("Failed to fetch progress from cloud:", error);
    return null;
  }
};

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  const serialized = JSON.stringify(errInfo);
  console.error("Firestore Error: ", serialized);
  throw new Error(serialized);
}

export interface InterviewSessionData {
  scenarioId: string;
  transcript: string;
  scorecard: any;
  createdAt: string;
}

export const getInterviewSessionsFromCloud = async (): Promise<any[]> => {
  try {
    const token = await auth.currentUser?.getIdToken();
    if (!token) {
      console.warn("No auth token available for getInterviewSessionsFromCloud");
      return [];
    }
    const response = await fetch("/api/interview-sessions", {
      headers: {
        "Authorization": `Bearer ${token}`
      }
    });
    if (response.ok) {
      return await response.json();
    }
    return [];
  } catch (error) {
    console.error("Failed to fetch interview sessions from cloud:", error);
    return [];
  }
};

export const saveInterviewSessionToCloud = async (userId: string, sessionId: string, sessionData: InterviewSessionData) => {
  try {
    const token = await auth.currentUser?.getIdToken();
    if (!token) {
      console.warn("No auth token available for saveInterviewSessionToCloud");
      return;
    }
    const response = await fetch("/api/interview-session", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${token}`
      },
      body: JSON.stringify({
        sessionId,
        scenarioId: sessionData.scenarioId,
        transcript: sessionData.transcript,
        scorecard: sessionData.scorecard,
      })
    });
    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }
  } catch (error) {
    console.error("Failed to save interview session to cloud:", error);
  }
};

// --- Active Session Resume API Helpers for Interview Simulator & Socratic Professor ---

export interface ActiveInterviewSessionDoc {
  sessionId: string;
  status: "active" | "completed";
  scenarioId: string;
  currentScenarioIndex: number;
  userResponse: string;
  scorecards: any[];
  transcripts: string[];
  difficultyMode: "Easy" | "Medium" | "Hard";
  updatedAt: string;
  createdAt: string;
}

export const saveActiveInterviewSessionState = async (
  userId: string, 
  sessionId: string, 
  data: Partial<ActiveInterviewSessionDoc>
) => {
  if (!auth.currentUser || auth.currentUser.uid !== userId) return;
  const path = `users/${userId}/interviewSessions/${sessionId}`;
  try {
    const docRef = doc(db, "users", userId, "interviewSessions", sessionId);
    const existingSnap = await getDoc(docRef).catch(() => null);
    const payload = sanitizeForFirestore({
      sessionId,
      status: data.status || "active",
      scenarioId: data.scenarioId || "",
      currentScenarioIndex: data.currentScenarioIndex ?? 0,
      userResponse: data.userResponse || "",
      scorecards: data.scorecards || [],
      transcripts: data.transcripts || [],
      difficultyMode: data.difficultyMode || "Medium",
      updatedAt: new Date().toISOString(),
      ...(existingSnap && existingSnap.exists()
        ? {}
        : { createdAt: data.createdAt || new Date().toISOString() }),
    });
    await setDoc(docRef, payload, { merge: true });
  } catch (error) {
    try {
      handleFirestoreError(error, OperationType.WRITE, path);
    } catch (e) {
      console.warn("Active interview session save skipped:", e);
    }
  }
};

export const getMostRecentActiveInterviewSession = async (userId: string): Promise<ActiveInterviewSessionDoc | null> => {
  if (!auth.currentUser || auth.currentUser.uid !== userId) return null;
  const path = `users/${userId}/interviewSessions`;
  try {
    const colRef = collection(db, "users", userId, "interviewSessions");
    const q = query(colRef, orderBy("updatedAt", "desc"), limit(5));
    const snapshot = await getDocs(q);
    
    let activeDoc: ActiveInterviewSessionDoc | null = null;
    snapshot.forEach((docSnap) => {
      if (activeDoc) return;
      const data = docSnap.data() as ActiveInterviewSessionDoc;
      if (data.status === "active") {
        activeDoc = { ...data, sessionId: docSnap.id };
      }
    });
    return activeDoc;
  } catch (error) {
    try {
      handleFirestoreError(error, OperationType.GET, path);
    } catch {
      return null;
    }
    return null;
  }
};

export const markInterviewSessionCompleted = async (userId: string, sessionId: string) => {
  if (!auth.currentUser || auth.currentUser.uid !== userId) return;
  const path = `users/${userId}/interviewSessions/${sessionId}`;
  try {
    const docRef = doc(db, "users", userId, "interviewSessions", sessionId);
    await setDoc(docRef, {
      sessionId,
      status: "completed",
      updatedAt: new Date().toISOString()
    }, { merge: true });
  } catch (error) {
    try {
      handleFirestoreError(error, OperationType.UPDATE, path);
    } catch (e) {
      console.warn("Mark interview completed skipped:", e);
    }
  }
};

export interface ActiveSocraticSessionDoc {
  sessionId: string;
  status: "active" | "completed";
  messages: any[];
  topic?: string;
  updatedAt: string;
  createdAt: string;
}

export const saveActiveSocraticSessionState = async (
  userId: string, 
  sessionId: string, 
  data: Partial<ActiveSocraticSessionDoc>
) => {
  if (!auth.currentUser || auth.currentUser.uid !== userId) return;
  const path = `users/${userId}/socraticSessions/${sessionId}`;
  try {
    const docRef = doc(db, "users", userId, "socraticSessions", sessionId);
    const existingSnap = await withTimeout(getDoc(docRef), 1500, null as any);
    const boundedMessages = Array.isArray(data.messages) ? data.messages.slice(-80) : [];
    const payload = sanitizeForFirestore({
      sessionId,
      status: data.status || "active",
      messages: boundedMessages,
      topic: data.topic || "General Socratic Study",
      updatedAt: new Date().toISOString(),
      ...(existingSnap && existingSnap.exists()
        ? {}
        : { createdAt: data.createdAt || new Date().toISOString() }),
    });
    await withTimeout(setDoc(docRef, payload, { merge: true }), 2500, null as any);
  } catch (error) {
    try {
      handleFirestoreError(error, OperationType.WRITE, path);
    } catch (e) {
      console.warn("Active Socratic session save skipped:", e);
    }
  }
};

export const getMostRecentActiveSocraticSessionDetailed = async (
  userId: string
): Promise<{ doc: ActiveSocraticSessionDoc | null; error?: string }> => {
  if (!auth.currentUser || auth.currentUser.uid !== userId) {
    return { doc: null };
  }
  const path = `users/${userId}/socraticSessions`;
  try {
    const colRef = collection(db, "users", userId, "socraticSessions");
    const q = query(colRef, orderBy("updatedAt", "desc"), limit(5));
    const snapshot = await Promise.race([
      getDocs(q),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error("Firestore active session query timed out")), 3500)
      ),
    ]);

    let activeDoc: ActiveSocraticSessionDoc | null = null;
    snapshot.forEach((docSnap) => {
      if (activeDoc) return;
      const data = docSnap.data() as ActiveSocraticSessionDoc;
      if (data.status === "active") {
        activeDoc = { ...data, sessionId: docSnap.id };
      }
    });
    return { doc: activeDoc };
  } catch (error: any) {
    const errMsg = error instanceof Error ? error.message : String(error);
    try {
      handleFirestoreError(error, OperationType.GET, path);
    } catch {
      return { doc: null, error: errMsg };
    }
    return { doc: null, error: errMsg };
  }
};

export const getMostRecentActiveSocraticSession = async (userId: string): Promise<ActiveSocraticSessionDoc | null> => {
  const res = await getMostRecentActiveSocraticSessionDetailed(userId);
  return res.doc;
};

export const markSocraticSessionCompleted = async (userId: string, sessionId: string) => {
  if (!auth.currentUser || auth.currentUser.uid !== userId) return;
  const path = `users/${userId}/socraticSessions/${sessionId}`;
  try {
    const docRef = doc(db, "users", userId, "socraticSessions", sessionId);
    await setDoc(docRef, {
      sessionId,
      status: "completed",
      updatedAt: new Date().toISOString()
    }, { merge: true });
  } catch (error) {
    try {
      handleFirestoreError(error, OperationType.UPDATE, path);
    } catch (e) {
      console.warn("Mark Socratic completed skipped:", e);
    }
  }
};

// --- Cross-Aware AI Agent Workforce Dual-DB Firestore Helpers ---

function sanitizeSafeFirestoreId(rawId: string): string {
  const clean = String(rawId || "").replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 128);
  return clean || `doc_${Date.now()}`;
}

export interface WorkforceMemoryFirestoreDoc {
  userId: string;
  activeCertTrack: CertTrack;
  pillarScores: SharedAgentMemoryState["pillarScores"];
  weakConcepts: string[];
  recentEvents: SharedAgentMemoryState["recentEvents"];
  bubblePreferences: SharedAgentMemoryState["bubblePreferences"];
  totalAudioLessonsCompleted: number;
  avgReactionMs: number;
  updatedAt: string;
}

export const getWorkforceMemoryFromFirestore = async (
  userId: string
): Promise<WorkforceMemoryFirestoreDoc | null> => {
  if (!auth.currentUser || auth.currentUser.uid !== userId) return null;
  const safeUid = sanitizeSafeFirestoreId(userId);
  const path = `users/${safeUid}/workforceMemory/state`;
  try {
    const snap = await withTimeout(
      getDoc(doc(db, "users", safeUid, "workforceMemory", "state")),
      1800,
      null as any
    );
    if (snap && snap.exists()) {
      return snap.data() as WorkforceMemoryFirestoreDoc;
    }
    return null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
};

export const saveWorkforceMemoryToFirestore = async (
  userId: string,
  memory: SharedAgentMemoryState
): Promise<string> => {
  if (!auth.currentUser || auth.currentUser.uid !== userId) {
    return new Date().toISOString();
  }
  const safeUid = sanitizeSafeFirestoreId(userId);
  const path = `users/${safeUid}/workforceMemory/state`;
  const nowIso = new Date().toISOString();
  const payload = sanitizeForFirestore({
    userId: safeUid,
    activeCertTrack: memory.activeCertTrack === "SAA-C03" ? "SAA-C03" : "CLF-C02",
    pillarScores: memory.pillarScores,
    weakConcepts: (memory.weakConcepts || []).slice(0, 25).map((c) => String(c).slice(0, 160)),
    recentEvents: (memory.recentEvents || []).slice(0, 40),
    bubblePreferences: {
      muted: Boolean(memory.bubblePreferences?.muted),
      snoozeUntil: memory.bubblePreferences?.snoozeUntil ?? null,
      autoNarrate: Boolean(memory.bubblePreferences?.autoNarrate),
    },
    totalAudioLessonsCompleted: Math.max(0, Math.min(100000, Number(memory.totalAudioLessonsCompleted) || 0)),
    avgReactionMs: Math.max(0, Math.min(120000, Number(memory.avgReactionMs) || 7400)),
    updatedAt: nowIso,
  });
  try {
    await withTimeout(
      setDoc(doc(db, "users", safeUid, "workforceMemory", "state"), payload, { merge: true }),
      2000,
      null as any
    );
    return nowIso;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
};

export const getAgentHandoffsFromFirestore = async (userId: string): Promise<AgentHandoff[]> => {
  if (!auth.currentUser || auth.currentUser.uid !== userId) return [];
  const safeUid = sanitizeSafeFirestoreId(userId);
  const path = `users/${safeUid}/agentHandoffs`;
  try {
    const q = query(
      collection(db, "users", safeUid, "agentHandoffs"),
      orderBy("createdAt", "desc"),
      limit(20)
    );
    const snap = await withTimeout(getDocs(q), 1800, null as any);
    if (!snap || !snap.docs) return [];
    return snap.docs.map((d: any) => {
      const data = d.data();
      return {
        id: String(data.id || d.id),
        fromAgent: data.fromAgent as WorkforceAgentId,
        toAgent: data.toAgent as WorkforceAgentId,
        pillar: data.pillar as AwsPillarId,
        certTrack: (data.certTrack === "SAA-C03" ? "SAA-C03" : "CLF-C02") as CertTrack,
        summary: String(data.summary || ""),
        recommendedTab: String(data.recommendedTab || "question-bank"),
        resolved: Boolean(data.resolved),
        createdAt: String(data.createdAt || new Date().toISOString()),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
};

export const saveAgentHandoffToFirestore = async (
  userId: string,
  handoff: AgentHandoff
): Promise<void> => {
  if (!auth.currentUser || auth.currentUser.uid !== userId) return;
  const safeUid = sanitizeSafeFirestoreId(userId);
  const safeId = sanitizeSafeFirestoreId(handoff.id);
  const path = `users/${safeUid}/agentHandoffs/${safeId}`;
  const payload = sanitizeForFirestore({
    id: safeId,
    userId: safeUid,
    fromAgent: handoff.fromAgent,
    toAgent: handoff.toAgent,
    pillar: handoff.pillar,
    certTrack: handoff.certTrack,
    summary: String(handoff.summary || "Agent handoff").slice(0, 400),
    recommendedTab: String(handoff.recommendedTab || "question-bank").slice(0, 64),
    resolved: Boolean(handoff.resolved),
    createdAt: String(handoff.createdAt || new Date().toISOString()),
  });
  try {
    await withTimeout(
      setDoc(doc(db, "users", safeUid, "agentHandoffs", safeId), payload, { merge: true }),
      2000,
      null as any
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
};

export const resolveAgentHandoffInFirestore = async (
  userId: string,
  handoffId: string
): Promise<void> => {
  if (!auth.currentUser || auth.currentUser.uid !== userId) return;
  const safeUid = sanitizeSafeFirestoreId(userId);
  const safeId = sanitizeSafeFirestoreId(handoffId);
  const path = `users/${safeUid}/agentHandoffs/${safeId}`;
  try {
    const ref = doc(db, "users", safeUid, "agentHandoffs", safeId);
    const snap = await withTimeout(getDoc(ref), 1500, null as any);
    if (snap && snap.exists() && snap.data()?.resolved !== true) {
      await withTimeout(
        updateDoc(ref, {
          resolved: true,
          resolvedAt: new Date().toISOString(),
        }),
        1800,
        null as any
      );
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
};

// --- Podcast Episode Metadata Firestore Sync Helpers ---

export interface PodcastEpisodeFirestoreDoc {
  id: string;
  userId: string;
  title: string;
  topic: string;
  pillar?: string;
  tag?: string;
  lengthPreset: "brief" | "deep";
  durationSeconds: number;
  progressSeconds: number;
  completed: boolean;
  isPinned: boolean;
  audioCacheKey?: string;
  turns?: Array<{ speaker: "Alex" | "Maya" | "Professor Cloud"; text: string; startRatio?: number; endRatio?: number }>;
  createdAt: string;
  lastPlayedAt: string;
}

export const getPodcastEpisodesFromFirestore = async (
  userId: string
): Promise<PodcastEpisodeFirestoreDoc[]> => {
  if (!auth.currentUser || auth.currentUser.uid !== userId) return [];
  const safeUid = sanitizeSafeFirestoreId(userId);
  const path = `users/${safeUid}/podcastEpisodes`;
  try {
    const q = query(
      collection(db, "users", safeUid, "podcastEpisodes"),
      orderBy("lastPlayedAt", "desc"),
      limit(30)
    );
    const snap = await withTimeout(getDocs(q), 1800, null as any);
    if (!snap || !snap.docs) return [];
    return snap.docs.map((d: any) => d.data() as PodcastEpisodeFirestoreDoc);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
};

export const savePodcastEpisodeToFirestore = async (
  userId: string,
  episode: Omit<PodcastEpisodeFirestoreDoc, "userId">
): Promise<void> => {
  if (!auth.currentUser || auth.currentUser.uid !== userId) return;
  const safeUid = sanitizeSafeFirestoreId(userId);
  const safeId = sanitizeSafeFirestoreId(episode.id);
  const path = `users/${safeUid}/podcastEpisodes/${safeId}`;
  try {
    const ref = doc(db, "users", safeUid, "podcastEpisodes", safeId);
    const snap = await withTimeout(getDoc(ref), 1200, null as any);
    if (snap && snap.exists()) {
      await withTimeout(
        updateDoc(
          ref,
          sanitizeForFirestore({
            durationSeconds: Math.max(0, Math.min(3600, Number(episode.durationSeconds) || 0)),
            progressSeconds: Math.max(0, Math.min(3600, Number(episode.progressSeconds) || 0)),
            completed: Boolean(episode.completed),
            isPinned: Boolean(episode.isPinned),
            ...(episode.audioCacheKey ? { audioCacheKey: episode.audioCacheKey.slice(0, 200) } : {}),
            ...(Array.isArray(episode.turns) ? { turns: episode.turns.slice(0, 24) } : {}),
            lastPlayedAt: String(episode.lastPlayedAt || new Date().toISOString()),
          })
        ),
        1800,
        null as any
      );
    } else {
      await withTimeout(
        setDoc(
          ref,
          sanitizeForFirestore({
            id: safeId,
            userId: safeUid,
            title: String(episode.title || "AWS Episode").slice(0, 160),
            topic: String(episode.topic || "AWS Topic").slice(0, 300),
            pillar: episode.pillar ? String(episode.pillar).slice(0, 40) : undefined,
            tag: episode.tag ? String(episode.tag).slice(0, 64) : undefined,
            lengthPreset: episode.lengthPreset === "deep" ? "deep" : "brief",
            durationSeconds: Math.max(0, Math.min(3600, Number(episode.durationSeconds) || 0)),
            progressSeconds: Math.max(0, Math.min(3600, Number(episode.progressSeconds) || 0)),
            completed: Boolean(episode.completed),
            isPinned: Boolean(episode.isPinned),
            audioCacheKey: episode.audioCacheKey ? episode.audioCacheKey.slice(0, 200) : undefined,
            turns: Array.isArray(episode.turns) ? episode.turns.slice(0, 24) : [],
            createdAt: String(episode.createdAt || new Date().toISOString()),
            lastPlayedAt: String(episode.lastPlayedAt || new Date().toISOString()),
          })
        ),
        1800,
        null as any
      );
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
};

export const deletePodcastEpisodeInFirestore = async (
  userId: string,
  episodeId: string
): Promise<void> => {
  if (!auth.currentUser || auth.currentUser.uid !== userId) return;
  const safeUid = sanitizeSafeFirestoreId(userId);
  const safeId = sanitizeSafeFirestoreId(episodeId);
  const path = `users/${safeUid}/podcastEpisodes/${safeId}`;
  try {
    await withTimeout(deleteDoc(doc(db, "users", safeUid, "podcastEpisodes", safeId)), 1500, null as any);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
};

// --- FSRS Flashcard Spaced-Repetition Firestore Sync Helpers ---

export const syncFlashcardFsrsToFirestore = async (
  userId: string,
  record: FsrsCardRecord
): Promise<void> => {
  if (!auth.currentUser || auth.currentUser.uid !== userId) return;
  const safeUid = sanitizeSafeFirestoreId(userId);
  const safeCardId = sanitizeSafeFirestoreId(record.cardId);
  const path = `users/${safeUid}/flashcards/${safeCardId}`;
  const payload = sanitizeForFirestore({
    status: record.status,
    rating: record.rating,
    intervalDays: Math.max(0, Math.min(3650, Number(record.intervalDays) || 0)),
    easeFactor: Math.max(1.1, Math.min(4.0, Number(record.easeFactor) || 2.5)),
    reps: Math.max(0, Math.min(10000, Math.round(Number(record.reps) || 0))),
    lapses: Math.max(0, Math.min(10000, Math.round(Number(record.lapses) || 0))),
    dueAt: String(record.dueAt || new Date().toISOString()).slice(0, 40),
    lastReviewedAt: String(record.lastReviewedAt || new Date().toISOString()).slice(0, 40),
  });
  try {
    await withTimeout(
      setDoc(doc(db, "users", safeUid, "flashcards", safeCardId), payload, { merge: true }),
      1800,
      null as any
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
};

export const getFlashcardsFsrsFromFirestore = async (
  userId: string
): Promise<Record<string, FsrsCardRecord>> => {
  if (!auth.currentUser || auth.currentUser.uid !== userId) return {};
  const safeUid = sanitizeSafeFirestoreId(userId);
  const path = `users/${safeUid}/flashcards`;
  try {
    const q = query(collection(db, "users", safeUid, "flashcards"), limit(200));
    const snap = await withTimeout(getDocs(q), 1800, null as any);
    if (!snap || !snap.docs) return {};
    const out: Record<string, FsrsCardRecord> = {};
    snap.docs.forEach((d: any) => {
      const data = d.data();
      out[d.id] = {
        cardId: d.id,
        status: data.status === "known" || data.status === "review" || data.status === "new" ? data.status : "review",
        rating: data.rating,
        intervalDays: Number(data.intervalDays) || 0,
        easeFactor: Number(data.easeFactor) || 2.5,
        reps: Number(data.reps) || 0,
        lapses: Number(data.lapses) || 0,
        dueAt: String(data.dueAt || new Date().toISOString()),
        lastReviewedAt: String(data.lastReviewedAt || new Date().toISOString()),
      };
    });
    return out;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
};

export const syncArchitectureProgressToFirestore = async (
  userId: string,
  record: ArchitectureProgressRecord
): Promise<void> => {
  if (!auth.currentUser || auth.currentUser.uid !== userId) return;
  const safeUid = sanitizeSafeFirestoreId(userId);
  const safeScenarioId = sanitizeSafeFirestoreId(record.scenarioId);
  const path = `users/${safeUid}/architectureProgress/${safeScenarioId}`;
  try {
    const docRef = doc(db, "users", safeUid, "architectureProgress", safeScenarioId);
    const payload = sanitizeForFirestore({
      scenarioId: safeScenarioId,
      userId: safeUid,
      exploredNodeIds: (record.exploredNodeIds || []).slice(0, 30).map((s) => String(s).slice(0, 64)),
      simulatedFaultsTested: (record.simulatedFaultsTested || []).slice(0, 20).map((s) => String(s).slice(0, 64)),
      enabledGuardrails: (record.enabledGuardrails || []).slice(0, 20).map((s) => String(s).slice(0, 64)),
      challengePassed: Boolean(record.challengePassed),
      ...(typeof record.aiCritiqueScore === "number"
        ? { aiCritiqueScore: Math.max(0, Math.min(100, Math.round(record.aiCritiqueScore))) }
        : {}),
      ...(record.lastCritiqueSummary
        ? { lastCritiqueSummary: String(record.lastCritiqueSummary).slice(0, 500) }
        : {}),
      updatedAt: record.updatedAt || new Date().toISOString(),
    });
    await withTimeout(setDoc(docRef, payload, { merge: true }), 1800, null as any);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
};

export const getArchitectureProgressFromFirestore = async (
  userId: string
): Promise<Record<string, ArchitectureProgressRecord>> => {
  if (!auth.currentUser || auth.currentUser.uid !== userId) return {};
  const safeUid = sanitizeSafeFirestoreId(userId);
  const path = `users/${safeUid}/architectureProgress`;
  try {
    const q = query(collection(db, "users", safeUid, "architectureProgress"), limit(50));
    const snap = await withTimeout(getDocs(q), 1800, null as any);
    if (!snap || !snap.docs) return {};
    const out: Record<string, ArchitectureProgressRecord> = {};
    snap.docs.forEach((d: any) => {
      const data = d.data();
      out[d.id] = {
        scenarioId: data.scenarioId || d.id,
        exploredNodeIds: Array.isArray(data.exploredNodeIds) ? data.exploredNodeIds : [],
        simulatedFaultsTested: Array.isArray(data.simulatedFaultsTested) ? data.simulatedFaultsTested : [],
        enabledGuardrails: Array.isArray(data.enabledGuardrails) ? data.enabledGuardrails : [],
        challengePassed: Boolean(data.challengePassed),
        aiCritiqueScore: typeof data.aiCritiqueScore === "number" ? data.aiCritiqueScore : undefined,
        lastCritiqueSummary: typeof data.lastCritiqueSummary === "string" ? data.lastCritiqueSummary : undefined,
        updatedAt: String(data.updatedAt || new Date().toISOString()),
      };
    });
    return out;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
};

export const syncDistractorProgressToFirestore = async (
  userId: string,
  record: DistractorProgressRecord
): Promise<void> => {
  if (!auth.currentUser || auth.currentUser.uid !== userId) return;
  const safeUid = sanitizeSafeFirestoreId(userId);
  const safePairId = sanitizeSafeFirestoreId(record.pairId);
  const path = `users/${safeUid}/distractorProgress/${safePairId}`;
  const attempts = Math.max(0, Math.min(10000, Math.round(record.aiTrapAttempts || 0)));
  const correct = Math.max(0, Math.min(attempts, Math.round(record.aiTrapCorrect || 0)));
  try {
    const docRef = doc(db, "users", safeUid, "distractorProgress", safePairId);
    const payload = sanitizeForFirestore({
      pairId: safePairId,
      userId: safeUid,
      mastered: Boolean(record.mastered),
      flagged: Boolean(record.flagged),
      aiTrapAttempts: attempts,
      aiTrapCorrect: correct,
      lastPracticedAt: record.lastPracticedAt || new Date().toISOString(),
      updatedAt: record.updatedAt || new Date().toISOString(),
    });
    await withTimeout(setDoc(docRef, payload, { merge: true }), 1800, null as any);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
};

export const getDistractorProgressFromFirestore = async (
  userId: string
): Promise<Record<string, DistractorProgressRecord>> => {
  if (!auth.currentUser || auth.currentUser.uid !== userId) return {};
  const safeUid = sanitizeSafeFirestoreId(userId);
  const path = `users/${safeUid}/distractorProgress`;
  try {
    const q = query(collection(db, "users", safeUid, "distractorProgress"), limit(100));
    const snap = await withTimeout(getDocs(q), 1800, null as any);
    if (!snap || !snap.docs) return {};
    const out: Record<string, DistractorProgressRecord> = {};
    snap.docs.forEach((d: any) => {
      const data = d.data();
      out[d.id] = {
        pairId: data.pairId || d.id,
        mastered: Boolean(data.mastered),
        flagged: Boolean(data.flagged),
        aiTrapAttempts: Number(data.aiTrapAttempts) || 0,
        aiTrapCorrect: Number(data.aiTrapCorrect) || 0,
        lastPracticedAt: typeof data.lastPracticedAt === "string" ? data.lastPracticedAt : undefined,
        updatedAt: String(data.updatedAt || new Date().toISOString()),
      };
    });
    return out;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
};

export interface HonePathwayFirestoreDoc {
  userId: string;
  bypassLocks: boolean;
  dailyGoal: number;
  studyStreak: number;
  streakDays?: Record<string, boolean>;
  votedFeatures?: Record<string, boolean>;
  updatedAt: string;
}

export const syncHonePathwayToFirestore = async (
  userId: string,
  state: Omit<HonePathwayFirestoreDoc, "userId" | "updatedAt">
): Promise<void> => {
  if (!auth.currentUser || auth.currentUser.uid !== userId) return;
  const safeUid = sanitizeSafeFirestoreId(userId);
  const path = `users/${safeUid}/honePathway/state`;
  try {
    const docRef = doc(db, "users", safeUid, "honePathway", "state");
    const payload = sanitizeForFirestore({
      userId: safeUid,
      bypassLocks: Boolean(state.bypassLocks),
      dailyGoal: Math.max(1, Math.min(100, Math.round(state.dailyGoal || 5))),
      studyStreak: Math.max(0, Math.min(3650, Math.round(state.studyStreak || 0))),
      streakDays: state.streakDays || {},
      votedFeatures: state.votedFeatures || {},
      updatedAt: new Date().toISOString(),
    });
    await withTimeout(setDoc(docRef, payload, { merge: true }), 1800, null as any);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
};

export const getHonePathwayFromFirestore = async (
  userId: string
): Promise<HonePathwayFirestoreDoc | null> => {
  if (!auth.currentUser || auth.currentUser.uid !== userId) return null;
  const safeUid = sanitizeSafeFirestoreId(userId);
  const path = `users/${safeUid}/honePathway/state`;
  try {
    const snap = await withTimeout(getDoc(doc(db, "users", safeUid, "honePathway", "state")), 1800, null as any);
    if (!snap || !snap.exists()) return null;
    return snap.data() as HonePathwayFirestoreDoc;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
};

export interface BlueprintProgressFirestoreDoc {
  userId: string;
  completedIds: string[];
  selectedAnswers: Record<string, number>;
  exploredNodeIds: string[];
  claimedQuestIds: string[];
  activePlaylistIds?: string[];
  updatedAt: string;
}

export const syncBlueprintProgressToFirestore = async (
  userId: string,
  state: Omit<BlueprintProgressFirestoreDoc, "userId" | "updatedAt">
): Promise<void> => {
  if (!auth.currentUser || auth.currentUser.uid !== userId) return;
  const safeUid = sanitizeSafeFirestoreId(userId);
  const path = `users/${safeUid}/blueprintProgress/state`;
  try {
    const docRef = doc(db, "users", safeUid, "blueprintProgress", "state");
    const safeSelectedAnswers: Record<string, number> = {};
    Object.entries(state.selectedAnswers || {})
      .slice(0, 30)
      .forEach(([k, v]) => {
        if (typeof v === "number" && Number.isFinite(v)) {
          safeSelectedAnswers[String(k).slice(0, 64)] = Math.max(0, Math.min(10, Math.round(v)));
        }
      });

    const payload = sanitizeForFirestore({
      userId: safeUid,
      completedIds: (state.completedIds || []).slice(0, 30).map((s) => String(s).slice(0, 64)),
      selectedAnswers: safeSelectedAnswers,
      exploredNodeIds: (state.exploredNodeIds || []).slice(0, 100).map((s) => String(s).slice(0, 80)),
      claimedQuestIds: (state.claimedQuestIds || []).slice(0, 30).map((s) => String(s).slice(0, 64)),
      activePlaylistIds: (state.activePlaylistIds || []).slice(0, 20).map((s) => String(s).slice(0, 64)),
      updatedAt: new Date().toISOString(),
    });
    await withTimeout(setDoc(docRef, payload, { merge: true }), 1800, null as any);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
};

export const getBlueprintProgressFromFirestore = async (
  userId: string
): Promise<BlueprintProgressFirestoreDoc | null> => {
  if (!auth.currentUser || auth.currentUser.uid !== userId) return null;
  const safeUid = sanitizeSafeFirestoreId(userId);
  const path = `users/${safeUid}/blueprintProgress/state`;
  try {
    const snap = await withTimeout(getDoc(doc(db, "users", safeUid, "blueprintProgress", "state")), 1800, null as any);
    if (!snap || !snap.exists()) return null;
    const data = snap.data();
    return {
      userId: String(data.userId || safeUid),
      completedIds: Array.isArray(data.completedIds) ? data.completedIds : [],
      selectedAnswers: data.selectedAnswers && typeof data.selectedAnswers === "object" ? data.selectedAnswers : {},
      exploredNodeIds: Array.isArray(data.exploredNodeIds) ? data.exploredNodeIds : [],
      claimedQuestIds: Array.isArray(data.claimedQuestIds) ? data.claimedQuestIds : [],
      activePlaylistIds: Array.isArray(data.activePlaylistIds) ? data.activePlaylistIds : [],
      updatedAt: String(data.updatedAt || new Date().toISOString()),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
};

export interface LearningPathProfileDoc {
  userId: string;
  placementCompleted: boolean;
  placementScore: number;
  placementAnswers?: number[];
  certTrack: "CLF-C02" | "SAA-C03";
  dailyGoalMinutes: number;
  targetExamDate?: string;
  weakestDomainId?: string;
  dailyPathDate: string;
  completedDailyStepIds: string[];
  dismissedOnboarding?: boolean;
  updatedAt: string;
}

export const syncLearningPathToFirestore = async (
  userId: string,
  state: Omit<LearningPathProfileDoc, "userId" | "updatedAt">
): Promise<void> => {
  if (!auth.currentUser || auth.currentUser.uid !== userId) return;
  const safeUid = sanitizeSafeFirestoreId(userId);
  const path = `users/${safeUid}/learningPath/state`;
  try {
    const docRef = doc(db, "users", safeUid, "learningPath", "state");
    const payload = sanitizeForFirestore({
      userId: safeUid,
      placementCompleted: Boolean(state.placementCompleted),
      placementScore: Math.max(0, Math.min(10, Math.round(state.placementScore || 0))),
      placementAnswers: Array.isArray(state.placementAnswers)
        ? state.placementAnswers.slice(0, 10).map((n) => Math.max(-1, Math.min(10, Math.round(Number(n) || 0))))
        : [],
      certTrack: state.certTrack === "SAA-C03" ? "SAA-C03" : "CLF-C02",
      dailyGoalMinutes: Math.max(5, Math.min(240, Math.round(state.dailyGoalMinutes || 15))),
      targetExamDate: String(state.targetExamDate || "").slice(0, 32),
      weakestDomainId: String(state.weakestDomainId || "").slice(0, 64),
      dailyPathDate: String(state.dailyPathDate || new Date().toISOString().split("T")[0]).slice(0, 32),
      completedDailyStepIds: (state.completedDailyStepIds || []).slice(0, 10).map((s) => String(s).slice(0, 64)),
      dismissedOnboarding: Boolean(state.dismissedOnboarding),
      updatedAt: new Date().toISOString(),
    });
    await withTimeout(setDoc(docRef, payload, { merge: true }), 1800, null as any);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
};

export const getLearningPathFromFirestore = async (
  userId: string
): Promise<LearningPathProfileDoc | null> => {
  if (!auth.currentUser || auth.currentUser.uid !== userId) return null;
  const safeUid = sanitizeSafeFirestoreId(userId);
  const path = `users/${safeUid}/learningPath/state`;
  try {
    const snap = await withTimeout(getDoc(doc(db, "users", safeUid, "learningPath", "state")), 1800, null as any);
    if (!snap || !snap.exists()) return null;
    const data = snap.data();
    return {
      userId: String(data.userId || safeUid),
      placementCompleted: Boolean(data.placementCompleted),
      placementScore: Number(data.placementScore) || 0,
      placementAnswers: Array.isArray(data.placementAnswers) ? data.placementAnswers : [],
      certTrack: data.certTrack === "SAA-C03" ? "SAA-C03" : "CLF-C02",
      dailyGoalMinutes: Number(data.dailyGoalMinutes) || 15,
      targetExamDate: typeof data.targetExamDate === "string" ? data.targetExamDate : "",
      weakestDomainId: typeof data.weakestDomainId === "string" ? data.weakestDomainId : "",
      dailyPathDate: String(data.dailyPathDate || new Date().toISOString().split("T")[0]),
      completedDailyStepIds: Array.isArray(data.completedDailyStepIds) ? data.completedDailyStepIds : [],
      dismissedOnboarding: Boolean(data.dismissedOnboarding),
      updatedAt: String(data.updatedAt || new Date().toISOString()),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
};

export interface ConfidenceSnapshotDoc {
  id: string;
  userId: string;
  certTrack: "CLF-C02" | "SAA-C03";
  scaledScore: number;
  readinessScore: number;
  cmi16Score: number;
  passProbability: number;
  weakestDomainId?: string;
  weakestPillarId?: string;
  note?: string;
  createdAt: string;
}

export interface ConfidenceConfigDoc {
  userId: string;
  checklistState: Record<string, boolean>;
  targetBufferScore: number;
  updatedAt: string;
}

export const saveConfidenceSnapshotToFirestore = async (
  userId: string,
  snapshot: Omit<ConfidenceSnapshotDoc, "userId">
): Promise<ConfidenceSnapshotDoc | null> => {
  if (!auth.currentUser || auth.currentUser.uid !== userId) return null;
  const safeUid = sanitizeSafeFirestoreId(userId);
  const safeId = sanitizeSafeFirestoreId(snapshot.id || `snap_${Date.now()}`);
  const path = `users/${safeUid}/confidenceSnapshots/${safeId}`;
  const docPayload: ConfidenceSnapshotDoc = {
    id: safeId,
    userId: safeUid,
    certTrack: snapshot.certTrack === "SAA-C03" ? "SAA-C03" : "CLF-C02",
    scaledScore: Math.max(100, Math.min(1000, Math.round(Number(snapshot.scaledScore) || 100))),
    readinessScore: Math.max(0, Math.min(100, Math.round(Number(snapshot.readinessScore) || 0))),
    cmi16Score: Math.max(0, Math.min(100, Math.round(Number(snapshot.cmi16Score) || 0))),
    passProbability: Math.max(0, Math.min(100, Math.round(Number(snapshot.passProbability) || 0))),
    ...(snapshot.weakestDomainId ? { weakestDomainId: String(snapshot.weakestDomainId).slice(0, 64) } : {}),
    ...(snapshot.weakestPillarId ? { weakestPillarId: String(snapshot.weakestPillarId).slice(0, 64) } : {}),
    ...(snapshot.note ? { note: String(snapshot.note).slice(0, 160) } : {}),
    createdAt: String(snapshot.createdAt || new Date().toISOString()).slice(0, 40),
  };
  try {
    await withTimeout(
      setDoc(doc(db, "users", safeUid, "confidenceSnapshots", safeId), sanitizeForFirestore(docPayload)),
      1800,
      null as any
    );
    return docPayload;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
};

export const getConfidenceSnapshotsFromFirestore = async (
  userId: string
): Promise<ConfidenceSnapshotDoc[]> => {
  if (!auth.currentUser || auth.currentUser.uid !== userId) return [];
  const safeUid = sanitizeSafeFirestoreId(userId);
  const path = `users/${safeUid}/confidenceSnapshots`;
  try {
    const q = query(
      collection(db, "users", safeUid, "confidenceSnapshots"),
      where("userId", "==", safeUid),
      limit(30)
    );
    const snap = await withTimeout(getDocs(q), 1800, null as any);
    if (!snap || !snap.docs) return [];
    const items: ConfidenceSnapshotDoc[] = snap.docs.map((d: any) => {
      const data = d.data();
      return {
        id: String(data.id || d.id),
        userId: String(data.userId || safeUid),
        certTrack: data.certTrack === "SAA-C03" ? "SAA-C03" : "CLF-C02",
        scaledScore: Number(data.scaledScore) || 100,
        readinessScore: Number(data.readinessScore) || 0,
        cmi16Score: Number(data.cmi16Score) || 0,
        passProbability: Number(data.passProbability) || 0,
        weakestDomainId: typeof data.weakestDomainId === "string" ? data.weakestDomainId : undefined,
        weakestPillarId: typeof data.weakestPillarId === "string" ? data.weakestPillarId : undefined,
        note: typeof data.note === "string" ? data.note : undefined,
        createdAt: String(data.createdAt || new Date().toISOString()),
      };
    });
    return items.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
};

export const deleteConfidenceSnapshotInFirestore = async (
  userId: string,
  snapshotId: string
): Promise<void> => {
  if (!auth.currentUser || auth.currentUser.uid !== userId) return;
  const safeUid = sanitizeSafeFirestoreId(userId);
  const safeId = sanitizeSafeFirestoreId(snapshotId);
  const path = `users/${safeUid}/confidenceSnapshots/${safeId}`;
  try {
    await withTimeout(deleteDoc(doc(db, "users", safeUid, "confidenceSnapshots", safeId)), 1500, null as any);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
};

export const saveConfidenceConfigToFirestore = async (
  userId: string,
  config: Omit<ConfidenceConfigDoc, "userId" | "updatedAt">
): Promise<void> => {
  if (!auth.currentUser || auth.currentUser.uid !== userId) return;
  const safeUid = sanitizeSafeFirestoreId(userId);
  const path = `users/${safeUid}/confidenceConfig/state`;
  const cleanChecklist: Record<string, boolean> = {};
  Object.entries(config.checklistState || {})
    .slice(0, 10)
    .forEach(([k, v]) => {
      cleanChecklist[String(k).slice(0, 32)] = Boolean(v);
    });
  try {
    const payload = sanitizeForFirestore({
      userId: safeUid,
      checklistState: cleanChecklist,
      targetBufferScore: Math.max(700, Math.min(950, Math.round(Number(config.targetBufferScore) || 755))),
      updatedAt: new Date().toISOString(),
    });
    await withTimeout(setDoc(doc(db, "users", safeUid, "confidenceConfig", "state"), payload, { merge: true }), 1800, null as any);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
};

export const getConfidenceConfigFromFirestore = async (
  userId: string
): Promise<ConfidenceConfigDoc | null> => {
  if (!auth.currentUser || auth.currentUser.uid !== userId) return null;
  const safeUid = sanitizeSafeFirestoreId(userId);
  const path = `users/${safeUid}/confidenceConfig/state`;
  try {
    const snap = await withTimeout(getDoc(doc(db, "users", safeUid, "confidenceConfig", "state")), 1800, null as any);
    if (!snap || !snap.exists()) return null;
    const data = snap.data();
    return {
      userId: String(data.userId || safeUid),
      checklistState: data.checklistState && typeof data.checklistState === "object" ? data.checklistState : {},
      targetBufferScore: Math.max(700, Math.min(950, Number(data.targetBufferScore) || 755)),
      updatedAt: String(data.updatedAt || new Date().toISOString()),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
};

/**
 * Deletes the learner's synced progress documents in Firestore (flashcards, distractor and architecture
 * progress, confidence snapshots and config, workforce memory, handoffs, blueprint, learning path, hone
 * pathway). Used by "Reset All Progress"; without it these would re-hydrate into the app at next sign-in.
 * Best effort: each delete is time-boxed and failures are swallowed by withTimeout.
 */
export const clearUserFirestoreProgress = async (userId: string, opts: { everything?: boolean } = {}): Promise<void> => {
  if (!auth.currentUser || auth.currentUser.uid !== userId) return;
  const safeUid = sanitizeSafeFirestoreId(userId);
  // `everything` is used by account deletion: it also removes profile, sessions and podcast data.
  const subcollections = [
    "flashcards", "distractorProgress", "architectureProgress", "confidenceSnapshots", "agentHandoffs",
    ...(opts.everything ? ["profile", "interviewSessions", "socraticSessions", "podcastEpisodes"] : []),
  ];
  for (const name of subcollections) {
    const snap = await withTimeout(getDocs(query(collection(db, "users", safeUid, name), limit(500))), 4000, null as any);
    if (!snap || !snap.docs) continue;
    await Promise.all(snap.docs.map((d: any) => withTimeout(deleteDoc(d.ref), 3000, null as any)));
  }
  const singles: Array<[string, string]> = [
    ["workforceMemory", "state"],
    ["honePathway", "state"],
    ["blueprintProgress", "state"],
    ["learningPath", "state"],
    ["confidenceConfig", "state"],
  ];
  await Promise.all(singles.map(([c, d]) => withTimeout(deleteDoc(doc(db, "users", safeUid, c, d)), 3000, null as any)));
};

/**
 * Permanently deletes the signed-in learner: Firestore documents (as the owner), then the server-side
 * rows and the Firebase Auth user (`DELETE /api/account`), then signs out. Throws if the server step
 * fails so the caller can tell the learner nothing was lost. App Store guideline 5.1.1(v).
 */
export const deleteAccountEverywhere = async (): Promise<void> => {
  const user = auth.currentUser;
  if (!user) throw new Error("You are not signed in.");
  const safeUid = sanitizeSafeFirestoreId(user.uid);

  // 1. Firestore (best effort: each delete has a timeout so a slow network cannot block the server step)
  try {
    await clearUserFirestoreProgress(user.uid, { everything: true });
    await withTimeout(deleteDoc(doc(db, "leaderboard", safeUid)), 3000, null as any);
    await withTimeout(deleteDoc(doc(db, "users", safeUid)), 3000, null as any);
  } catch (err) {
    console.warn("Firestore cleanup before account deletion was incomplete:", err);
  }

  // 2. Server rows, leaderboard copy and the Auth user. A fresh token avoids a stale-token failure.
  const token = await user.getIdToken(true);
  const res = await fetch("/api/account", { method: "DELETE", headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body?.error || `Account deletion failed (HTTP ${res.status}).`);
  }

  // 3. Local session
  await signOut(auth).catch(() => {});
};

export interface LeaderboardEntry {
  userId: string;
  displayName: string;
  email: string;
  photoURL: string;
  streak: number;
  updatedAt: string;
}

// Timeout helper to ensure Firestore never hangs client rendering or causes unhandled rejections
function withTimeout<T>(promise: Promise<T>, ms: number, fallbackValue: T): Promise<T> {
  let timer: any;
  const timeoutPromise = new Promise<T>((resolve) => {
    timer = setTimeout(() => resolve(fallbackValue), ms);
  });
  const safePromise = promise
    .then((res) => {
      clearTimeout(timer);
      return res;
    })
    .catch((err) => {
      clearTimeout(timer);
      console.warn("Async promise rejected within withTimeout:", err?.message || err);
      return fallbackValue;
    });

  return Promise.race([
    safePromise,
    timeoutPromise
  ]);
}

export const syncStreakToLeaderboard = async (
  userId: string, 
  displayName: string | null, 
  _email: string | null, 
  photoURL: string | null, 
  streak: number
) => {
  // Never store user email PII in the publicly readable leaderboard
  const safeName = (displayName || "Cloud Learner").trim().slice(0, 80) || "Cloud Learner";
  const payload = {
    userId,
    displayName: safeName,
    email: "",
    photoURL: (photoURL || "").slice(0, 512),
    streak: Math.max(0, Math.min(5000, Math.round(streak))),
    updatedAt: new Date().toISOString()
  };

  // 1. Sync to backend Express API
  try {
    // The server only accepts a verified signed-in user writing their own entry.
    const idToken = auth.currentUser && auth.currentUser.uid === userId ? await auth.currentUser.getIdToken().catch(() => null) : null;
    if (idToken) {
      await fetch("/api/leaderboard", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${idToken}` },
        body: JSON.stringify(payload)
      });
    }
  } catch (apiErr) {
    console.warn("Express leaderboard sync failed (non-fatal):", apiErr);
  }

  // 2. Sync to Firebase Firestore with 1.5s timeout (strictly owner-authenticated)
  if (auth.currentUser && auth.currentUser.uid === userId) {
    try {
      const safeUid = sanitizeSafeFirestoreId(userId);
      const leaderDocRef = doc(db, "leaderboard", safeUid);
      await withTimeout(
        setDoc(leaderDocRef, sanitizeForFirestore({ ...payload, userId: safeUid }), { merge: true }),
        1500,
        null
      );
    } catch (error) {
      console.warn("Firestore leaderboard sync skipped or failed:", error);
    }
  }
};

export const getLeaderboard = async (): Promise<LeaderboardEntry[]> => {
  // Try server API first or in parallel for instant sub-second response
  try {
    const res = await fetch("/api/leaderboard");
    if (res.ok) {
      const serverEntries = await res.json();
      if (Array.isArray(serverEntries) && serverEntries.length > 0) {
        return serverEntries;
      }
    }
  } catch (e) {
    // API fail non-fatal
  }

  // Attempt Firestore query with a strict 1.2 second timeout
  try {
    const leaderboardCol = collection(db, "leaderboard");
    const q = query(leaderboardCol, orderBy("streak", "desc"), limit(25));
    const querySnapshot = await withTimeout(getDocs(q), 1200, null as any);

    if (querySnapshot && querySnapshot.docs) {
      const entries: LeaderboardEntry[] = [];
      querySnapshot.forEach((docSnap: any) => {
        const data = docSnap.data();
        entries.push({
          userId: data.userId || docSnap.id,
          displayName: data.displayName || "Cloud Learner",
          email: "",
          photoURL: data.photoURL || "",
          streak: Number(data.streak) || 0,
          updatedAt: data.updatedAt || ""
        });
      });
      return entries;
    }
  } catch (error) {
    console.warn("Firestore leaderboard query error (using local fallback):", error);
  }

  return [];
};
