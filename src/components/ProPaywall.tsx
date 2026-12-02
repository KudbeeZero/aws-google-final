import React, { useEffect, useState } from "react";
import { Check, Crown, Loader2, X } from "lucide-react";
import { auth } from "../lib/firebase";
import { getPurchaseProvider, Offering } from "../services/purchases";
import { track } from "../lib/analytics";
import { LegalLinks } from "./LegalLinks";
import { triggerHaptic } from "../utils/haptics";

const FEATURES = [
  "Higher daily limits for the AI tutor (Professor Cloud)",
  "More daily audio lessons and podcasts",
  "More daily Sandbox Lab runs: S3 Lab, IAM Linter and Template Doctor",
  "Everything free today stays free: Daily Run, flashcards, trap questions, readiness",
];

/**
 * Pro paywall. Honest by construction: it shows the store's own price, a clear renewal disclosure, Restore
 * Purchases, and Terms/Privacy links (App Store 3.1.2). When no purchase provider is configured it says so
 * instead of faking a purchase.
 */
export const ProPaywall: React.FC<{ source: string; onClose: () => void; onChanged?: () => void }> = ({ source, onClose, onChanged }) => {
  const provider = getPurchaseProvider();
  const [offerings, setOfferings] = useState<Offering[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    track("paywall_viewed", { source });
    if (provider.isAvailable()) provider.getOfferings().then(setOfferings).catch(() => setOfferings([]));
  }, [provider, source]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const uid = auth.currentUser?.uid || "";

  const buy = async (o: Offering) => {
    setBusy(o.id);
    setMessage(null);
    triggerHaptic("medium");
    try {
      const result = await provider.purchase(o.id, uid);
      if (result === "purchased") {
        setMessage("Thank you! Your Pro access will appear in a moment.");
        onChanged?.();
      }
    } catch (err: any) {
      setMessage(err?.message || "The purchase could not be completed.");
    } finally {
      setBusy(null);
    }
  };

  const restore = async () => {
    setBusy("restore");
    setMessage(null);
    try {
      const r = await provider.restore(uid);
      setMessage(r === "restored" ? "Purchases restored." : "No previous purchases were found for this Apple ID.");
      if (r === "restored") onChanged?.();
    } catch (err: any) {
      setMessage(err?.message || "Could not restore purchases.");
    } finally {
      setBusy(null);
    }
  };

  return (
    <div role="dialog" aria-modal="true" aria-label="CloudMaster Pro" className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm">
      <div className="relative w-full max-w-md max-h-[92vh] overflow-y-auto rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-6 space-y-5 cm-elev-3">
        <button onClick={onClose} aria-label="Close" className="absolute top-3 right-3 w-10 h-10 rounded-full inline-flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer">
          <X className="w-5 h-5" />
        </button>
        <div className="space-y-2 pr-8">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#FF9900]/15 text-[#FF9900] text-xs font-extrabold">
            <Crown className="w-3.5 h-3.5" /> CloudMaster Pro
          </div>
          <h2 className="font-display text-2xl font-extrabold text-slate-900 dark:text-white">Study without limits</h2>
        </div>

        <ul className="space-y-2.5">
          {FEATURES.map((f) => (
            <li key={f} className="flex items-start gap-2.5 text-sm text-slate-700 dark:text-slate-200">
              <Check className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" /> <span>{f}</span>
            </li>
          ))}
        </ul>

        {provider.isAvailable() && offerings.length > 0 ? (
          <div className="space-y-2.5">
            {offerings.map((o) => (
              <button
                key={o.id}
                onClick={() => buy(o)}
                disabled={!!busy}
                className="w-full min-h-[56px] px-4 rounded-2xl bg-[#FF9900] hover:bg-amber-500 disabled:opacity-60 text-slate-950 font-extrabold flex items-center justify-between cm-press cursor-pointer"
              >
                <span>{o.title}{o.trialLabel ? ` · ${o.trialLabel}` : ""}</span>
                <span className="inline-flex items-center gap-2">{busy === o.id && <Loader2 className="w-4 h-4 animate-spin" />}{o.priceLabel}</span>
              </button>
            ))}
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-600 p-4 text-sm text-slate-600 dark:text-slate-300">
            {provider.unavailableReason()}
          </div>
        )}

        {message && <p role="status" className="text-sm font-medium text-slate-800 dark:text-slate-100">{message}</p>}

        <div className="space-y-2 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
          <p>
            Pro is an auto-renewing subscription. Payment is charged to your Apple ID at confirmation of purchase and renews
            automatically unless cancelled at least 24 hours before the end of the current period. Manage or cancel any time in
            your Apple ID account settings.
          </p>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <button onClick={restore} disabled={!!busy} className="underline underline-offset-2 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer">
              {busy === "restore" ? "Restoring…" : "Restore Purchases"}
            </button>
          </div>
          <LegalLinks />
        </div>
      </div>
    </div>
  );
};
