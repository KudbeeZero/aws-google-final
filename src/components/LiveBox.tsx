import React, { useEffect, useRef } from "react";
import { CheckCircle2, Loader2, Terminal, XCircle } from "lucide-react";
import { playCue } from "../utils/sfx";

export interface LiveBoxEvent {
  seq: number;
  at: number;
  type: "queued" | "box_ready" | "running" | "step" | "check" | "grading" | "explaining" | "done" | "failed";
  text?: string;
  ok?: boolean;
  id?: string;
  passing?: string[];
  before?: string[];
}

const STAGES: { key: LiveBoxEvent["type"][]; label: string }[] = [
  { key: ["queued"], label: "Queued" },
  { key: ["box_ready"], label: "Sandbox awake" },
  { key: ["running", "step"], label: "Running" },
  { key: ["grading", "check", "explaining"], label: "Grading" },
  { key: ["done", "failed"], label: "Done" },
];

const stageIndex = (events: LiveBoxEvent[]) => {
  let idx = -1;
  for (const e of events) {
    const i = STAGES.findIndex((s) => s.key.includes(e.type));
    if (i > idx) idx = i;
  }
  return idx;
};

/**
 * Live Box: the learner watches their mission run in the real sandbox. Everything here is plain text from the
 * server's event list (cleaned there); nothing is rendered as HTML. The grade itself comes from the attempt.
 */
const LiveBox: React.FC<{ events: LiveBoxEvent[]; live: boolean }> = ({ events, live }) => {
  const scroller = useRef<HTMLDivElement>(null);
  const cued = useRef(new Set<number>());
  const stage = stageIndex(events);

  useEffect(() => {
    const el = scroller.current;
    if (el) el.scrollTop = el.scrollHeight; // only this pane scrolls, never the page
    for (const e of events) {
      if (cued.current.has(e.seq)) continue;
      cued.current.add(e.seq);
      if (e.type === "check") playCue(e.ok ? "correct" : "wrong");
      if (e.type === "done" && e.ok) playCue("finish");
    }
  }, [events]);

  return (
    <div className="rounded-2xl overflow-hidden border border-slate-800 bg-slate-950 text-slate-100 shadow-lg" aria-label="Live sandbox">
      <div className="flex items-center justify-between gap-3 px-3 py-2 border-b border-slate-800 bg-slate-900">
        <span className="flex items-center gap-2 text-xs font-semibold tracking-wide uppercase text-slate-300">
          <Terminal className="w-3.5 h-3.5 text-[#FF9900]" /> Live sandbox
          {live && (
            <span className="relative flex h-2 w-2" aria-hidden="true">
              <span className="motion-safe:animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-400" />
            </span>
          )}
        </span>
        <ol className="flex items-center gap-1" aria-label="Progress">
          {STAGES.map((s, i) => (
            <li
              key={s.label}
              title={s.label}
              aria-current={i === stage ? "step" : undefined}
              className={`h-1.5 rounded-full transition-all motion-reduce:transition-none ${
                i < stage ? "w-4 bg-emerald-400" : i === stage ? "w-6 bg-[#FF9900]" : "w-3 bg-slate-700"
              }`}
            >
              <span className="sr-only">{s.label}</span>
            </li>
          ))}
        </ol>
      </div>
      <div ref={scroller} role="log" aria-live="polite" className="max-h-64 overflow-y-auto touch-scroll px-3 py-2 font-mono text-[12.5px] leading-relaxed space-y-0.5">
        {events.length === 0 && (
          <p className="flex items-center gap-2 text-slate-400">
            <Loader2 className="w-3.5 h-3.5 motion-safe:animate-spin" /> Connecting to the sandbox…
          </p>
        )}
        {events.map((e) => {
          if (e.type === "check") {
            return (
              <p key={e.seq} className={`flex items-center gap-2 motion-safe:animate-[fadeIn_.25s_ease-out] ${e.ok ? "text-emerald-300" : "text-rose-300"}`}>
                {e.ok ? <CheckCircle2 className="w-3.5 h-3.5 shrink-0" /> : <XCircle className="w-3.5 h-3.5 shrink-0" />}
                <span>
                  <span className="font-bold">{e.ok ? "PASS" : "FAIL"}</span> {e.text}
                </span>
              </p>
            );
          }
          if (e.type === "step") {
            const isCommand = (e.text || "").startsWith("$ ");
            return (
              <p key={e.seq} className={`whitespace-pre-wrap break-words ${isCommand ? (e.ok === false ? "text-amber-300" : "text-sky-300") : "text-slate-400 pl-3"}`}>
                {e.text}
              </p>
            );
          }
          const tone = e.type === "failed" ? "text-rose-300" : e.type === "done" ? (e.ok ? "text-emerald-300 font-semibold" : "text-amber-300 font-semibold") : "text-slate-300";
          return (
            <p key={e.seq} className={tone}>
              <span className="text-slate-500">›</span> {e.text}
            </p>
          );
        })}
        {live && events.length > 0 && <span className="inline-block w-2 h-3.5 bg-slate-300 motion-safe:animate-pulse align-middle" aria-hidden="true" />}
      </div>
    </div>
  );
};

export default LiveBox;
