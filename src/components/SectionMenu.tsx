import React from "react";
import { triggerHaptic } from "../utils/haptics";

interface SectionMenuProps<T extends string> {
  /** Names the navigation for screen readers, e.g. "Practice sections". */
  label: string;
  items: ReadonlyArray<{ id: T; label: string; icon: React.ComponentType<{ className?: string }> }>;
  active: T;
  onSelect: (id: T) => void;
}

/** A hub's section menu. On a phone every section is visible, two by two; from tablet width it is a row that wraps. */
export function SectionMenu<T extends string>({ label, items, active, onSelect }: SectionMenuProps<T>) {
  return (
    <nav aria-label={label} className="grid grid-cols-2 sm:flex sm:flex-wrap sm:items-center gap-1.5 p-1 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl shadow-2xs">
      {items.map((item, i) => {
        const Icon = item.icon;
        const on = active === item.id;
        // An odd last item takes the whole row instead of leaving a hole.
        const alone = items.length % 2 === 1 && i === items.length - 1;
        return (
          <button
            key={item.id}
            type="button"
            aria-current={on ? "page" : undefined}
            onClick={() => {
              triggerHaptic("light");
              onSelect(item.id);
            }}
            className={`min-h-[44px] px-2.5 sm:px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-2 text-left leading-tight sm:whitespace-nowrap transition-colors cursor-pointer tabular-nums ${alone ? "col-span-2 justify-center" : ""} ${
              on ? "bg-slate-900 dark:bg-white text-white dark:text-slate-950" : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            }`}
          >
            <Icon className={`w-4 h-4 shrink-0 ${on ? "text-[#FF9900]" : "text-slate-400"}`} />
            <span className="min-w-0">{item.label}</span>
          </button>
        );
      })}
    </nav>
  );
}
