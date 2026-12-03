import React, { useCallback, useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, RefreshCw, XCircle } from "lucide-react";
import type { PublicStatus, ServiceStatus } from "../services/systemStatus";

export interface SyncState {
  signedIn: boolean;
  /** False when the account could not be loaded, null while unknown. */
  cloudOk: boolean | null;
  pendingChanges: number;
  lastSaved: Date | null;
}

const LABELS: Record<string, string> = {
  app: "App server",
  database: "Progress database",
  signIn: "Google sign-in",
  cloudSync: "Cloud sync",
  aiTutor: "AI tutor",
  voice: "Voice narration",
  sandbox: "Lab sandbox",
  rateLimits: "Usage limits",
  analytics: "Analytics",
};

const LOOK: Record<ServiceStatus, { text: string; color: string; Icon: React.ComponentType<{ className?: string }> }> = {
  ok: { text: "OK", color: "text-emerald-600 dark:text-emerald-400", Icon: CheckCircle2 },
  degraded: { text: "Degraded", color: "text-amber-600 dark:text-amber-400", Icon: AlertTriangle },
  down: { text: "Down", color: "text-rose-600 dark:text-rose-400", Icon: XCircle },
};

export function syncMessage(sync: SyncState): string {
  if (!sync.signedIn) return "Guest: progress is saved only on this device.";
  if (sync.cloudOk === false) return "Can't reach your account. Recent changes are only on this device.";
  if (sync.cloudOk === null) return "Checking your account...";
  if (sync.pendingChanges > 0) return `${sync.pendingChanges} ${sync.pendingChanges === 1 ? "change" : "changes"} waiting to sync`;
  return "All changes saved";
}

const Badge: React.FC<{ status: ServiceStatus }> = ({ status }) => {
  const { text, color, Icon } = LOOK[status];
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-bold ${color}`}>
      <Icon className="w-4 h-4" />
      {text}
    </span>
  );
};

export default function SystemStatus({ sync }: { sync: SyncState }) {
  const [report, setReport] = useState<PublicStatus | null>(null);
  const [failed, setFailed] = useState(false);
  const [checking, setChecking] = useState(false);
  const [checkedAt, setCheckedAt] = useState<Date | null>(null);

  const check = useCallback(async () => {
    setChecking(true);
    try {
      const res = await fetch("/api/system-status", { signal: AbortSignal.timeout(10_000) });
      if (!res.ok) throw new Error("status unavailable");
      setReport((await res.json()) as PublicStatus);
      setFailed(false);
    } catch {
      setReport(null);
      setFailed(true);
    }
    setCheckedAt(new Date());
    setChecking(false);
  }, []);

  useEffect(() => {
    void check();
  }, [check]);

  return (
    <section aria-labelledby="system-status-title" className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-5 sm:p-6 space-y-4 shadow-xs">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 id="system-status-title" className="text-lg font-bold text-slate-900 dark:text-white">System Status</h2>
          <p data-testid="sync-state" className="text-sm text-slate-600 dark:text-slate-300">
            {syncMessage(sync)}
            {sync.signedIn && sync.lastSaved ? ` · Last saved ${sync.lastSaved.toLocaleTimeString()}` : ""}
          </p>
        </div>
        <button
          onClick={() => void check()}
          disabled={checking}
          className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-950 text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
        >
          <RefreshCw className={`w-4 h-4 ${checking ? "animate-spin" : ""}`} />
          {checking ? "Checking..." : "Run check"}
        </button>
      </div>

      <div aria-live="polite">
        {failed && <p className="text-sm text-rose-600 dark:text-rose-400">Couldn't reach the server. Check your connection and run the check again.</p>}
        {report && (
          <ul className="grid gap-2 sm:grid-cols-2">
            {Object.entries(report.services).map(([id, status]) => (
              <li key={id} data-testid={`status-${id}`} className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200/80 dark:border-slate-800 px-4 py-3">
                <span className="text-sm font-semibold text-slate-800 dark:text-slate-100">{LABELS[id] || id}</span>
                <Badge status={status} />
              </li>
            ))}
          </ul>
        )}
      </div>

      {checkedAt && (
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Asked at {checkedAt.toLocaleTimeString()}. Results can be up to 5 minutes old. These checks confirm a service answers, not that every feature works.
        </p>
      )}
    </section>
  );
}
