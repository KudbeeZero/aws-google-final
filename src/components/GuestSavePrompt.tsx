import React, { useEffect, useState } from "react";
import { Cloud, Loader2, ShieldCheck, Smartphone, X, FlaskConical } from "lucide-react";
import { onAuthStateChanged } from "firebase/auth";
import { auth, isAuthEmulator, loginWithDevAccount, loginWithGoogle } from "../lib/firebase";
import { triggerHaptic } from "../utils/haptics";
import { LegalLinks } from "./LegalLinks";

const DISMISSED_KEY = "aws_guest_prompt_dismissed_v1";

const readDismissed = (): boolean => {
  try {
    return localStorage.getItem(DISMISSED_KEY) === "1";
  } catch {
    return false;
  }
};

/**
 * First-run nudge for guests: explains what signing in adds and offers one-tap sign-in. Guests keep
 * full access; progress is saved in this browser either way. Dismissal is a per-viewer convenience.
 */
export const GuestSavePrompt: React.FC = () => {
  const [signedIn, setSignedIn] = useState<boolean>(() => Boolean(auth.currentUser));
  const [dismissed, setDismissed] = useState<boolean>(readDismissed);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => onAuthStateChanged(auth, (u) => setSignedIn(Boolean(u))), []);

  if (signedIn || dismissed) return null;

  const signIn = async () => {
    triggerHaptic("medium");
    setBusy(true);
    setError(null);
    try {
      await (isAuthEmulator ? loginWithDevAccount() : loginWithGoogle());
    } catch (err: any) {
      setError(err?.suggestedAction || err?.message || "Sign-in did not complete. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const dismiss = () => {
    triggerHaptic("light");
    setDismissed(true);
    try {
      localStorage.setItem(DISMISSED_KEY, "1");
    } catch {
      /* convenience only */
    }
  };

  return (
    <section
      aria-label="Save your progress"
      className="relative rounded-3xl border border-amber-200 dark:border-amber-500/30 bg-amber-50/70 dark:bg-amber-500/10 p-4 sm:p-6 shadow-xs"
    >
      <button
        type="button"
        onClick={dismiss}
        aria-label="Dismiss"
        className="absolute top-2 right-2 min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-xl text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white cursor-pointer"
      >
        <X className="w-4 h-4" />
      </button>

      <div className="flex flex-col lg:flex-row lg:items-center gap-4 lg:gap-8 pr-10">
        <div className="space-y-2 min-w-0 flex-1">
          <h2 className="font-display text-base sm:text-xl font-bold text-slate-900 dark:text-white tracking-tight">
            Keep your progress, on every device
          </h2>
          <p className="sm:hidden text-sm text-slate-700 dark:text-slate-300 leading-snug">
            Guest progress lives in this browser. Sign in to back it up for free.
          </p>
          <p className="hidden sm:block text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
            You are studying as a guest. Your progress is saved in this browser. Sign in to back it up and keep your readiness score, streak and review schedule if you switch devices or clear your browser.
          </p>
          <ul className="hidden sm:flex flex-wrap gap-x-5 gap-y-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
            <li className="inline-flex items-center gap-1.5"><Cloud className="w-3.5 h-3.5 text-[#FF9900]" /> Cloud backup</li>
            <li className="inline-flex items-center gap-1.5"><Smartphone className="w-3.5 h-3.5 text-[#FF9900]" /> Sync across devices</li>
            <li className="inline-flex items-center gap-1.5"><FlaskConical className="w-3.5 h-3.5 text-[#FF9900]" /> Hands-on sandbox labs</li>
            <li className="inline-flex items-center gap-1.5"><ShieldCheck className="w-3.5 h-3.5 text-[#FF9900]" /> Free, no card needed</li>
          </ul>
        </div>

        <div className="flex flex-row lg:flex-col gap-2 shrink-0">
          <button
            type="button"
            onClick={signIn}
            disabled={busy}
            className="min-h-[48px] flex-1 px-4 sm:px-5 rounded-2xl bg-[#FF9900] hover:bg-amber-500 disabled:opacity-60 text-slate-950 font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
          >
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
            {isAuthEmulator ? "Sign in with test account" : "Continue with Google"}
          </button>
          <button
            type="button"
            onClick={dismiss}
            className="min-h-[48px] px-4 sm:px-5 rounded-2xl border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 hover:bg-white/70 dark:hover:bg-slate-800 font-semibold text-sm cursor-pointer transition-colors"
          >
            Maybe later
          </button>
        </div>
      </div>

      <LegalLinks className="mt-3" />

      {error && (
        <p role="alert" className="mt-3 text-xs font-medium text-rose-700 dark:text-rose-300">
          {error}
        </p>
      )}
    </section>
  );
};
