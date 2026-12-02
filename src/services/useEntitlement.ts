import { useEffect, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "../lib/firebase";

export interface EntitlementState {
  loading: boolean;
  plan: "free" | "pro";
  proUntil: string | null;
  /** True when the server is actually gating features behind Pro (PRO_GATING=on). */
  gating: boolean;
}

const FREE: EntitlementState = { loading: false, plan: "free", proUntil: null, gating: false };

/** The signed-in learner's plan, as reported by the server. Guests and failures read as free. */
export function useEntitlement(): EntitlementState & { refresh: () => void } {
  const [state, setState] = useState<EntitlementState>({ ...FREE, loading: true });
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const load = async (signedIn: boolean) => {
      if (!signedIn) {
        if (!cancelled) setState(FREE);
        return;
      }
      try {
        const token = await auth.currentUser?.getIdToken();
        const res = await fetch("/api/entitlements", { headers: { Authorization: `Bearer ${token}` } });
        if (!res.ok) throw new Error(String(res.status));
        const data = await res.json();
        if (!cancelled) setState({ loading: false, plan: data.plan === "pro" ? "pro" : "free", proUntil: data.proUntil ?? null, gating: !!data.gating });
      } catch {
        if (!cancelled) setState(FREE);
      }
    };
    const unsub = onAuthStateChanged(auth, (u) => void load(Boolean(u)));
    return () => {
      cancelled = true;
      unsub();
    };
  }, [tick]);

  return { ...state, refresh: () => setTick((t) => t + 1) };
}
