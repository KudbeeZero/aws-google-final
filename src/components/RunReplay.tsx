import React, { useState } from "react";
import { CheckCircle2, ChevronLeft, ChevronRight, History, XCircle } from "lucide-react";
import { explainCommand } from "../lib/commandCoach";
import { firstTurn, type Replay } from "../lib/runReplay";
import { triggerHaptic } from "../utils/haptics";

const nav = "min-h-[44px] min-w-[44px] rounded-xl border border-slate-200 dark:border-slate-700 inline-flex items-center justify-center text-slate-700 dark:text-slate-200 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed";

/** Step through a graded run: each command, what AWS replied and which checks it turned green or red. */
export const RunReplay: React.FC<{ replay: Replay; checks: { id: string; label: string }[]; startAt?: number }> = ({ replay, checks, startAt }) => {
  const [at, setAt] = useState(() => startAt ?? firstTurn(replay));
  const index = Math.min(at, replay.steps.length - 1);
  const step = replay.steps[index];
  const said = explainCommand(step.command);
  const go = (i: number) => {
    triggerHaptic("light");
    setAt(i);
  };
  return (
    <section aria-label="Run replay" className="rounded-2xl border border-slate-200 dark:border-slate-800 p-3 sm:p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <History className="w-4 h-4 text-[#FF9900]" /> Replay: what each command did
        </h3>
        <div className="flex items-center gap-1.5">
          <button type="button" aria-label="Previous command" disabled={index === 0} onClick={() => go(index - 1)} className={nav}>
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button type="button" aria-label="Next command" disabled={index === replay.steps.length - 1} onClick={() => go(index + 1)} className={nav}>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>
      <p className="text-xs text-slate-500 dark:text-slate-400">
        Command {index + 1} of {replay.steps.length}. Before your first command, {replay.before.length} of {checks.length} checks passed.
      </p>
      <pre className="rounded-xl bg-slate-950 text-sky-200 p-3 text-xs font-mono whitespace-pre-wrap break-all">$ {step.command}</pre>
      <p className="text-sm text-slate-700 dark:text-slate-200">{said.text}</p>
      <div>
        <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">{step.ok ? "AWS replied" : "AWS refused this command"}</p>
        <pre className={`mt-1 max-h-32 overflow-y-auto touch-scroll rounded-xl bg-slate-100 dark:bg-slate-950 p-2.5 text-xs font-mono whitespace-pre-wrap break-all ${step.ok ? "text-slate-700 dark:text-slate-300" : "text-rose-700 dark:text-rose-300"}`}>
          {step.output.join("\n") || "(no output)"}
        </pre>
      </div>
      <div aria-live="polite" className="space-y-1.5">
        <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
          Checks after this command{!step.turnedGreen.length && !step.turnedRed.length ? ": this line changed no check" : ""}
        </p>
        <ul className="space-y-1">
          {checks.map((c) => {
            const on = step.passing.includes(c.id);
            return (
              <li key={c.id} className="flex items-start gap-2 text-sm text-slate-700 dark:text-slate-200">
                {on ? <CheckCircle2 className="w-4 h-4 mt-0.5 text-emerald-500 shrink-0" aria-label="Passing" /> : <XCircle className="w-4 h-4 mt-0.5 text-rose-500 shrink-0" aria-label="Failing" />}
                <span className="min-w-0">
                  {c.label}{" "}
                {step.turnedGreen.includes(c.id) && <span className="px-1.5 rounded-md bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-200 text-[11px] font-bold whitespace-nowrap">Turned green here</span>}
                {step.turnedRed.includes(c.id) && <span className="px-1.5 rounded-md bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-200 text-[11px] font-bold whitespace-nowrap">Broke here</span>}
                </span>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
};
