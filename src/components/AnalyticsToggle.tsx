import React, { useEffect, useState } from "react";
import { BarChart3 } from "lucide-react";
import { isAnalyticsOptedOut, setAnalyticsOptOut, subscribeAnalyticsOptOut } from "../lib/analytics";

/** Preferences switch for anonymous usage statistics. Off means nothing is queued or sent. */
export const AnalyticsToggle: React.FC = () => {
  const [optedOut, setOptedOut] = useState(() => isAnalyticsOptedOut());
  useEffect(() => subscribeAnalyticsOptOut(setOptedOut), []);
  const on = !optedOut;
  return (
    <div className="flex items-start gap-3 rounded-2xl border border-slate-200 dark:border-slate-700 p-4">
      <BarChart3 className="w-5 h-5 text-[#FF9900] shrink-0 mt-0.5" />
      <div className="flex-1 space-y-1">
        <div className="text-sm font-bold text-slate-900 dark:text-white">Share anonymous usage statistics</div>
        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
          Counts of things like screens opened and Daily Runs finished, with a random device ID that is never linked to your
          account, email or answers. Helps us improve the app. Turning this off stops all of it and resets the ID.
        </p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-label="Share anonymous usage statistics"
        onClick={() => setAnalyticsOptOut(on)}
        className={`relative shrink-0 w-12 h-7 rounded-full transition-colors cursor-pointer ${on ? "bg-emerald-500" : "bg-slate-300 dark:bg-slate-600"}`}
      >
        <span className={`absolute top-0.5 left-0.5 w-6 h-6 rounded-full bg-white shadow transition-transform ${on ? "translate-x-5" : ""}`} />
      </button>
    </div>
  );
};
