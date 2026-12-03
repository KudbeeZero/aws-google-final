import React, { useState } from "react";
import { CheckCircle2, Circle, ChevronDown, ExternalLink, XCircle } from "lucide-react";
import type { Lesson } from "../data/labLessons";

export const LessonBody: React.FC<{ lesson: Lesson }> = ({ lesson }) => (
  <div className="rounded-xl border border-sky-200 dark:border-sky-500/30 bg-sky-50/70 dark:bg-sky-500/10 p-3 space-y-2 text-sm text-slate-700 dark:text-slate-200">
    <p>
      <span className="font-semibold text-slate-900 dark:text-white">What it means: </span>
      {lesson.means}
    </p>
    <p>
      <span className="font-semibold text-slate-900 dark:text-white">Why the exam cares: </span>
      {lesson.why}
    </p>
    <p>
      <span className="font-semibold text-slate-900 dark:text-white">Common trap: </span>
      {lesson.trap}
    </p>
    <div>
      <p className="font-semibold text-slate-900 dark:text-white">Example (different names from your task):</p>
      <pre className="mt-1 rounded-lg bg-slate-900 text-slate-100 p-2.5 text-xs font-mono whitespace-pre-wrap break-all">{lesson.example}</pre>
    </div>
    {lesson.docUrl && (
      <a href={lesson.docUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 min-h-[32px] text-xs font-semibold text-sky-700 dark:text-sky-300 underline">
        AWS docs <ExternalLink className="w-3 h-3" />
      </a>
    )}
  </div>
);

export interface LessonCheck {
  id: string;
  label: string;
  /** Unset before a run. */
  passed?: boolean;
  lesson?: Lesson;
}

/** The checks of a lab, each of which can be opened into its lesson. Opening one never changes a reward. */
export const CheckList: React.FC<{ checks: LessonCheck[] }> = ({ checks }) => {
  const [open, setOpen] = useState("");
  return (
    <ul className="space-y-1" aria-label="Checks">
      {checks.map((c) => {
        const icon =
          c.passed === undefined ? (
            <Circle className="w-4 h-4 text-slate-300 dark:text-slate-600 shrink-0" />
          ) : c.passed ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" aria-label="Passed" />
          ) : (
            <XCircle className="w-4 h-4 text-rose-500 shrink-0" aria-label="Not passed" />
          );
        return (
          <li key={c.id} className="space-y-1.5">
            <div className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-200">
              {icon}
              <span className="flex-1 min-w-0">{c.label}</span>
              {c.lesson && (
                <button
                  type="button"
                  onClick={() => setOpen((v) => (v === c.id ? "" : c.id))}
                  aria-expanded={open === c.id}
                  aria-label={`Learn: ${c.label}`}
                  className="shrink-0 min-h-[44px] px-3 rounded-full inline-flex items-center gap-1 text-xs font-semibold text-sky-700 dark:text-sky-300 hover:bg-sky-50 dark:hover:bg-sky-500/10 cursor-pointer"
                >
                  Learn <ChevronDown className={`w-3.5 h-3.5 transition-transform ${open === c.id ? "rotate-180" : ""}`} />
                </button>
              )}
            </div>
            {open === c.id && c.lesson && <LessonBody lesson={c.lesson} />}
          </li>
        );
      })}
    </ul>
  );
};
