import React, { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, Check, CheckCircle2, Circle, Loader2, Sparkles, X } from "lucide-react";
import { useAgentWorkforce } from "../contexts/AgentWorkforceContext";
import { fetchServerCleared, useClearedLabs } from "../lib/missionLocal";
import { requestDrill, requestLab } from "../lib/openRequests";
import { buildWarRoom, labNoun, whyQuery, MIN_RESULTS, STATUS_LABEL, type PillarRoom, type PillarStatus } from "../lib/warRoom";
import { missionKind, type Mission } from "../data/missions";
import { WORKFORCE_AGENTS, type AwsPillarId } from "../types/workforce";
import { triggerHaptic } from "../utils/haptics";
import { rememberLabTab } from "./SandboxLabs";

const TONE: Record<PillarStatus, { text: string; ring: string; border: string; dot: string }> = {
  not_assessed: { text: "text-slate-400", ring: "text-slate-600", border: "border-slate-700 border-dashed", dot: "bg-slate-500" },
  early: { text: "text-sky-300", ring: "text-sky-400", border: "border-sky-500/50", dot: "bg-sky-400" },
  needs_work: { text: "text-rose-300", ring: "text-rose-400", border: "border-rose-500/60", dot: "bg-rose-400" },
  building: { text: "text-amber-300", ring: "text-amber-400", border: "border-amber-500/50", dot: "bg-amber-400" },
  proven: { text: "text-emerald-300", ring: "text-emerald-400", border: "border-emerald-500/60", dot: "bg-emerald-400" },
};

/** Node centres on the desktop map, in percent, clockwise from the top (same order as the pillars). */
const SPOTS: [number, number][] = [
  [50, 12],
  [82, 31],
  [82, 69],
  [50, 88],
  [18, 69],
  [18, 31],
];

const card = "rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-5 sm:p-6 shadow-xs";
const primary = "min-h-[48px] px-5 rounded-2xl bg-[#FF9900] hover:bg-amber-500 text-slate-950 font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer text-left";
const secondary = "min-h-[44px] px-4 rounded-2xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold text-sm inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed";

const evidenceLine = (p: PillarRoom) =>
  [p.results ? `${p.correct}/${p.results} correct` : "no answers yet", p.labs.length ? `${p.clearedLabs.length}/${p.labs.length} labs` : "no lab yet"].join(" · ");

const Ring: React.FC<{ p: PillarRoom }> = ({ p }) => {
  const c = 2 * Math.PI * 18;
  return (
    <span className="relative inline-flex w-11 h-11 shrink-0 items-center justify-center">
      <svg viewBox="0 0 44 44" className="absolute inset-0 -rotate-90" aria-hidden="true">
        <circle cx="22" cy="22" r="18" fill="none" strokeWidth="4" className="stroke-white/10" strokeDasharray={p.accuracy === null ? "3 4" : undefined} />
        {p.accuracy !== null && p.accuracy > 0 && (
          <circle cx="22" cy="22" r="18" fill="none" strokeWidth="4" strokeLinecap="round" stroke="currentColor" className={TONE[p.status].ring} strokeDasharray={`${c * p.accuracy} ${c}`} />
        )}
      </svg>
      <span className="font-mono text-xs font-bold text-white">{WORKFORCE_AGENTS[p.agentId].initials}</span>
    </span>
  );
};

const AskWhy: React.FC<{ p: PillarRoom; certTrack: string }> = ({ p, certTrack }) => {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [answer, setAnswer] = useState("");
  const [error, setError] = useState("");
  const query = whyQuery(p, certTrack);

  const send = async () => {
    if (busy) return;
    triggerHaptic("light");
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/gemini/agent-insight", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ agentName: p.agentName, agentRole: WORKFORCE_AGENTS[p.agentId].role, query, contextCategory: p.name }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error || "The agent could not answer.");
      // A canned stand-in reply is not an explanation of this learner's results.
      if (!data?.isRealAi || !data.content) throw new Error("AI is not available on this server right now. The suggestion above comes from fixed rules and still stands.");
      setAnswer(String(data.content));
    } catch (err: any) {
      setError(err?.message === "Failed to fetch" ? "The server could not be reached." : err?.message || "The agent could not answer.");
    } finally {
      setBusy(false);
    }
  };

  if (!open) {
    return (
      <button type="button" className={secondary} onClick={() => setOpen(true)}>
        <Sparkles className="w-4 h-4 text-[#FF9900]" /> Ask {p.agentName} why
      </button>
    );
  }
  return (
    <div className="w-full space-y-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4">
      <p className="text-sm text-slate-700 dark:text-slate-200">This exact text goes to Google Gemini. Nothing else about you is added to it.</p>
      <pre className="text-xs font-mono whitespace-pre-wrap break-words text-slate-600 dark:text-slate-300">{query}</pre>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={primary} onClick={send} disabled={busy}>
          {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />} {busy ? "Asking…" : "Send to Google Gemini"}
        </button>
        <button type="button" className={secondary} onClick={() => setOpen(false)}>
          Cancel
        </button>
      </div>
      {error && (
        <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">
          {error}
        </p>
      )}
      {answer && (
        <div role="status" className="space-y-1.5 border-t border-slate-200 dark:border-slate-800 pt-3">
          <p className="font-mono text-xs text-slate-500 dark:text-slate-400">AI explanation from {p.agentName}. It can be wrong, and it changes no score.</p>
          <p className="text-sm whitespace-pre-line break-words text-slate-800 dark:text-slate-100">{answer}</p>
        </div>
      )}
    </div>
  );
};

/** The six pillar agents over the learner's own evidence: what is proven, what is weak, and the next thing to do. */
export const WarRoom: React.FC<{ onNavigateToTab: (tab: string) => void }> = ({ onNavigateToTab }) => {
  const { memory, resolveHandoff } = useAgentWorkforce();
  const cleared = useClearedLabs();
  const room = useMemo(() => buildWarRoom({ memory, cleared }), [memory, cleared]);
  const [picked, setPicked] = useState<AwsPillarId | null>(null);
  const selected = room.pillars.find((p) => p.id === picked) || room.focus;
  const detailRef = useRef<HTMLElement>(null);

  // A signed-in learner may have cleared labs on another device.
  useEffect(() => {
    void fetchServerCleared();
  }, []);

  const openLab = (m: Mission) => {
    triggerHaptic("medium");
    const kind = missionKind(m);
    rememberLabTab(kind === "incident" ? "incidents" : kind === "doctor" ? "cloudformation" : "missions");
    requestLab(m.id);
    onNavigateToTab("labs");
  };

  const act = (p: PillarRoom) => {
    const lab = p.labs.find((m) => m.id === p.next.missionId);
    if (p.next.kind === "lab" && lab) return openLab(lab);
    triggerHaptic("medium");
    requestDrill(p.id);
    onNavigateToTab("question-bank");
  };

  const pick = (id: AwsPillarId) => {
    triggerHaptic("light");
    setPicked(id);
    // On a phone the detail sits below the cards: bring it into view.
    if (window.matchMedia("(max-width: 767px)").matches) requestAnimationFrame(() => detailRef.current?.scrollIntoView({ block: "start", behavior: "smooth" }));
  };

  const events = (memory.recentEvents || []).slice(0, 8);

  return (
    <div className="space-y-4">
      <section aria-label="System map" className="rounded-3xl bg-slate-950 text-white border border-slate-800 p-4 sm:p-6 space-y-4">
        <header className="space-y-1.5">
          <p className="font-mono text-xs text-emerald-400">your account, seen by six pillar agents</p>
          <h1 className="font-display text-2xl sm:text-4xl font-bold tracking-tight">War Room</h1>
          <p className="text-sm text-slate-300 max-w-2xl leading-relaxed">Only your own answers and labs colour this map. {MIN_RESULTS} scored results are needed before a pillar is judged.</p>
        </header>
        <div className="grid grid-cols-2 gap-2 md:block md:relative md:h-[470px]">
          <svg className="hidden md:block absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            {room.pillars.map((p, i) => (
              <line key={p.id} x1="50" y1="50" x2={SPOTS[i][0]} y2={SPOTS[i][1]} stroke="currentColor" strokeWidth="1.5" vectorEffect="non-scaling-stroke" strokeDasharray={p.status === "not_assessed" ? "4 6" : undefined} className={TONE[p.status].ring} />
            ))}
          </svg>
          <div className="col-span-2 md:absolute md:left-1/2 md:top-1/2 md:-translate-x-1/2 md:-translate-y-1/2 md:w-40 md:h-40 rounded-2xl md:rounded-full bg-slate-900 border border-slate-700 flex md:flex-col items-center justify-center gap-2 md:gap-0.5 p-3 text-center">
            <p className="font-mono text-2xl md:text-3xl font-bold tabular-nums">{room.assessed}/6</p>
            <p className="text-xs text-slate-300">pillars assessed</p>
            <p className="text-xs text-emerald-300">{room.proven} proven</p>
          </div>
          {room.pillars.map((p, i) => (
            <button
              key={p.id}
              type="button"
              aria-pressed={selected.id === p.id}
              onClick={() => pick(p.id)}
              // Positions are variables so they apply only to the desktop map, never to the phone grid.
              style={{ "--x": `${SPOTS[i][0]}%`, "--y": `${SPOTS[i][1]}%` } as React.CSSProperties}
              className={`relative min-h-[112px] md:min-h-[96px] md:absolute md:left-[var(--x)] md:top-[var(--y)] md:w-52 md:-translate-x-1/2 md:-translate-y-1/2 rounded-2xl border bg-slate-900 hover:bg-slate-800 p-3 text-left cursor-pointer flex flex-col md:flex-row md:items-center gap-2 transition-colors ${TONE[p.status].border} ${selected.id === p.id ? "ring-2 ring-white/70" : ""}`}
            >
              <Ring p={p} />
              <span className="min-w-0">
                <span className="block text-sm font-bold leading-tight">{p.shortName}</span>
                <span className={`block text-xs font-semibold ${TONE[p.status].text}`}>{STATUS_LABEL[p.status]}</span>
                <span className="block font-mono text-[11px] text-slate-400 leading-tight">{evidenceLine(p)}</span>
              </span>
              {room.focus.id === p.id && <span className="absolute -top-2 right-2 rounded-full bg-[#FF9900] text-slate-950 text-[10px] font-bold px-2 py-0.5">Next</span>}
            </button>
          ))}
        </div>
      </section>

      <section aria-label="Do this next" className="rounded-3xl bg-slate-950 text-white border border-[#FF9900]/60 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center gap-4">
        <div className="min-w-0 flex-1 space-y-1">
          <p className="font-mono text-xs text-[#FF9900]">
            Do this next · {room.focus.agentName}, {room.focus.shortName}
          </p>
          <p className="text-sm text-slate-200 leading-relaxed">{room.focus.next.reason}</p>
        </div>
        <button type="button" className={`${primary} py-2`} onClick={() => act(room.focus)}>
          {room.focus.next.label} <ArrowRight className="w-4 h-4 shrink-0" />
        </button>
      </section>

      <section ref={detailRef} aria-label="Pillar detail" className={`${card} space-y-4 scroll-mt-4`}>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">{selected.name}</h2>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              {selected.agentName}, {WORKFORCE_AGENTS[selected.agentId].role}
            </p>
          </div>
          <span className="inline-flex items-center gap-2 rounded-full border border-slate-200 dark:border-slate-700 px-3 py-1 text-sm font-semibold text-slate-800 dark:text-slate-100">
            <span className={`w-2 h-2 rounded-full ${TONE[selected.status].dot}`} /> {STATUS_LABEL[selected.status]}
          </span>
        </div>
        <p className="text-sm text-slate-700 dark:text-slate-200">
          {selected.results ? `${selected.correct} correct of ${selected.results} scored results (${Math.round(selected.accuracy! * 100)}%).` : "No scored results yet."}{" "}
          {selected.labs.length ? `${selected.clearedLabs.length} of ${selected.labs.length} labs cleared.` : "There is no hands-on lab for this pillar yet."}
        </p>

        {selected.labs.length > 0 && (
          <ul className="space-y-2">
            {selected.labs.map((m) => {
              const done = selected.clearedLabs.includes(m.id);
              return (
                <li key={m.id}>
                  <button type="button" onClick={() => openLab(m)} className="w-full min-h-[52px] rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 hover:border-[#FF9900]/70 p-3 flex items-center gap-3 text-left cursor-pointer">
                    {done ? <CheckCircle2 className="w-5 h-5 shrink-0 text-emerald-500" /> : <Circle className="w-5 h-5 shrink-0 text-slate-400" />}
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold text-slate-900 dark:text-white">{m.title}</span>
                      <span className="block text-xs text-slate-500 dark:text-slate-400">{done ? `Cleared ${labNoun(m)}` : `Open ${labNoun(m)} · +${m.xp} XP on first clear`}</span>
                    </span>
                    <ArrowRight className="w-4 h-4 shrink-0 text-[#FF9900]" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        {selected.weakTopics.length > 0 && (
          <div className="space-y-1.5">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">Last answered wrong</h3>
            <ul className="flex flex-wrap gap-1.5">
              {selected.weakTopics.map((t) => (
                <li key={t} className="rounded-xl bg-rose-500/10 text-rose-800 dark:text-rose-200 text-xs font-medium px-2.5 py-1 break-words">
                  {t}
                </li>
              ))}
            </ul>
          </div>
        )}

        {selected.handoffs.length > 0 && (
          <div className="space-y-1.5">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">Open handoffs</h3>
            <ul className="space-y-2">
              {selected.handoffs.slice(0, 3).map((h) => (
                <li key={h.id} className="rounded-2xl border border-slate-200 dark:border-slate-800 p-3 flex items-start gap-3">
                  <p className="min-w-0 flex-1 text-sm text-slate-700 dark:text-slate-200 break-words">{h.summary}</p>
                  <button type="button" className={secondary} onClick={() => resolveHandoff(h.id)}>
                    <Check className="w-4 h-4" /> Done
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          <button type="button" className={secondary} onClick={() => act(selected)}>
            {selected.next.label} <ArrowRight className="w-4 h-4 shrink-0" />
          </button>
          <AskWhy key={selected.id} p={selected} certTrack={memory.activeCertTrack} />
        </div>
      </section>

      <section aria-label="Recent evidence" className={`${card} space-y-3`}>
        <h2 className="text-lg font-bold text-slate-900 dark:text-white">Recent evidence</h2>
        {events.length === 0 ? (
          <p className="text-sm text-slate-600 dark:text-slate-300">Nothing yet. Answer a question or run a lab and it shows up here.</p>
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {events.map((e) => {
              const good = e.outcome === "correct" || e.outcome === "mastered";
              const bad = e.outcome === "incorrect" || e.outcome === "review";
              return (
                <li key={e.id} className="py-2.5 flex items-start gap-3">
                  {good ? <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0 text-emerald-500" /> : bad ? <X className="w-4 h-4 mt-0.5 shrink-0 text-rose-500" /> : <Circle className="w-4 h-4 mt-0.5 shrink-0 text-slate-400" />}
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm text-slate-800 dark:text-slate-100 break-words">{e.topic}</span>
                    <span className="block text-xs text-slate-500 dark:text-slate-400">
                      {room.pillars.find((p) => p.id === e.pillar)?.shortName} · {good ? "got it" : bad ? "missed" : "looked at, not scored"} · {new Date(e.timestamp).toLocaleDateString()}
                    </span>
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
};

export default WarRoom;
