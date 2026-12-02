import React, { useState } from "react";
import { Loader2, ShieldAlert, Trash2 } from "lucide-react";
import { deleteAccountEverywhere } from "../lib/firebase";
import { clearLocalProgress } from "../services/progressReset";
import { triggerHaptic } from "../utils/haptics";
import { resetAnalyticsId } from "../lib/analytics";

/**
 * Permanent in-app account deletion (App Store guideline 5.1.1(v)). Only shown to signed-in learners.
 * Requires typing DELETE so it cannot be triggered by accident.
 */
export const DeleteAccountCard: React.FC<{ uid: string }> = ({ uid }) => {
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const confirmDelete = async () => {
    if (typed !== "DELETE" || busy) return;
    triggerHaptic("medium");
    setBusy(true);
    setError(null);
    try {
      await deleteAccountEverywhere();
      clearLocalProgress(uid);
      resetAnalyticsId();
      window.location.reload();
    } catch (err: any) {
      setError(err?.message || "Could not delete the account. Nothing was lost; please try again.");
      setBusy(false);
    }
  };

  return (
    <section
      aria-label="Delete account"
      className="rounded-2xl border border-rose-200 dark:border-rose-500/30 bg-rose-50/60 dark:bg-rose-500/5 p-4 sm:p-5 space-y-3"
    >
      <div className="flex items-start gap-3">
        <ShieldAlert className="w-5 h-5 text-rose-500 shrink-0 mt-0.5" />
        <div className="space-y-1">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">Delete account</h3>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            Permanently deletes your sign-in, study progress, readiness history, tutor and interview history, cloud-synced data
            and leaderboard entry. This cannot be undone. Data saved only in this browser is cleared too. If you subscribe to Pro, cancel the subscription in your Apple ID settings first: deleting the account does not cancel it.
          </p>
        </div>
      </div>

      {!open ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="min-h-[44px] px-4 rounded-xl border border-rose-300 dark:border-rose-500/50 text-rose-700 dark:text-rose-300 text-xs font-bold inline-flex items-center gap-1.5 hover:bg-rose-100 dark:hover:bg-rose-500/10 cursor-pointer"
        >
          <Trash2 className="w-4 h-4" /> Delete my account…
        </button>
      ) : (
        <div className="space-y-2">
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200" htmlFor="delete-confirm">
            Type DELETE to confirm
          </label>
          <input
            id="delete-confirm"
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            autoComplete="off"
            className="w-full sm:w-64 min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-sm"
          />
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={confirmDelete}
              disabled={typed !== "DELETE" || busy}
              className="min-h-[44px] px-4 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-40 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:cursor-not-allowed"
            >
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
              Permanently delete
            </button>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                setTyped("");
                setError(null);
              }}
              disabled={busy}
              className="min-h-[44px] px-4 rounded-xl border border-slate-300 dark:border-slate-600 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {error && (
        <p role="alert" className="text-xs font-medium text-rose-700 dark:text-rose-300">
          {error}
        </p>
      )}
    </section>
  );
};
