// Browser copy of what this learner has cleared in the labs, and which attempts already paid XP here (so a re-poll
// never pays twice). The server is the source of truth; the key is in progressReset's list.
import { useEffect, useState } from "react";
import { auth } from "./firebase";

export const MISSION_LOCAL_KEY = "cm_missions_v1";
const CHANGED = "cm-missions-changed";

export interface LocalMissions {
  cleared: string[];
  paidAttempts: string[];
  /** A submission whose result has not been shown yet (the learner left while it was queued). */
  pending?: { attemptId: string; missionId: string };
}

export const readLocalMissions = (): LocalMissions => {
  try {
    const v = JSON.parse(localStorage.getItem(MISSION_LOCAL_KEY) || "{}");
    return {
      cleared: Array.isArray(v.cleared) ? v.cleared : [],
      paidAttempts: Array.isArray(v.paidAttempts) ? v.paidAttempts : [],
      pending: typeof v.pending?.attemptId === "string" && typeof v.pending?.missionId === "string" ? v.pending : undefined,
    };
  } catch {
    return { cleared: [], paidAttempts: [] };
  }
};

export const writeLocalMissions = (v: LocalMissions) => {
  try {
    localStorage.setItem(MISSION_LOCAL_KEY, JSON.stringify({ cleared: v.cleared.slice(-50), paidAttempts: v.paidAttempts.slice(-100), pending: v.pending }));
    window.dispatchEvent(new Event(CHANGED));
  } catch {
    /* storage unavailable */
  }
};

/** The server's record of cleared labs (it wins over this browser's copy); null for a guest or a failed request. */
export const fetchServerCleared = async (): Promise<string[] | null> => {
  const token = await auth.currentUser?.getIdToken().catch(() => null);
  if (!token) return null;
  const res = await fetch("/api/labs/missions/progress", { headers: { Authorization: `Bearer ${token}` } }).catch(() => null);
  const data = res && res.ok ? await res.json().catch(() => null) : null;
  if (!Array.isArray(data?.progress)) return null;
  const cleared: string[] = data.progress.filter((p: any) => p.cleared).map((p: any) => String(p.missionId));
  writeLocalMissions({ ...readLocalMissions(), cleared });
  return cleared;
};

/** Cleared lab ids, kept current while a run finishes elsewhere on the page. */
export const useClearedLabs = (): string[] => {
  const [cleared, setCleared] = useState<string[]>(() => readLocalMissions().cleared);
  useEffect(() => {
    const refresh = () => setCleared(readLocalMissions().cleared);
    window.addEventListener(CHANGED, refresh);
    return () => window.removeEventListener(CHANGED, refresh);
  }, []);
  return cleared;
};
