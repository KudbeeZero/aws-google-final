import React, { useState } from "react";
import { PlayCircle, X } from "lucide-react";
import { LAB_EXAMPLE } from "../data/labExample";
import { replayFromResult } from "../lib/runReplay";
import { RunReplay } from "./RunReplay";
import { triggerHaptic } from "../utils/haptics";

const replay = replayFromResult(LAB_EXAMPLE);

/** "Show me how it works": a recorded run anyone can step through. Nothing runs, nothing is graded, no sign-in. */
export const LabTour: React.FC = () => {
  const [open, setOpen] = useState(false);
  if (!replay) return null;
  const toggle = () => {
    triggerHaptic("light");
    setOpen((v) => !v);
  };
  return (
    <div className="space-y-3">
      <button type="button" onClick={toggle} aria-expanded={open} className="min-h-[44px] px-4 rounded-xl bg-white/10 border border-white/20 text-sm font-bold text-white inline-flex items-center gap-2 cursor-pointer hover:bg-white/15">
        {open ? <X className="w-4 h-4" /> : <PlayCircle className="w-4 h-4 text-[#FF9900]" />} {open ? "Close the example" : "Show me how it works"}
      </button>
      {open && (
        <section aria-label="Lab tour" className="rounded-2xl bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 p-3 sm:p-4 space-y-3">
          <p className="inline-block px-2 rounded-md bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-200 font-mono text-[11px] font-bold uppercase">Recorded example</p>
          <p className="text-sm text-slate-700 dark:text-slate-200">
            The incident: customer files in a bucket are public. This is a real run in a throwaway sandbox with a mock AWS account. Use the arrows to see what each of its {replay.steps.length} commands did.
          </p>
          <ol className="list-decimal pl-5 space-y-1 text-sm text-slate-700 dark:text-slate-200">
            <li>Look first: read the policy to find what is open.</li>
            <li>Remove the statement that lets everyone in.</li>
            <li>Block public access so it cannot happen again.</li>
          </ol>
          <RunReplay replay={replay} checks={LAB_EXAMPLE.checks} startAt={0} />
          <p className="text-xs text-slate-500 dark:text-slate-400">Watching earns no XP. To fix one yourself, sign in and pick an incident below.</p>
        </section>
      )}
    </div>
  );
};
