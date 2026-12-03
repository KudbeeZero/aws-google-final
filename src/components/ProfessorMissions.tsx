import React, { Suspense, lazy, useEffect, useMemo, useRef, useState } from "react";
import { CheckCircle2, Lightbulb, Loader2, MessageCircle, Play, ShieldAlert, Stethoscope, Target, Trophy, X, XCircle } from "lucide-react";
import { auth } from "../lib/firebase";
import { track } from "../lib/analytics";
import { triggerHaptic } from "../utils/haptics";
import { addXP } from "../services/gamificationService";
import { useAgentWorkforce } from "../contexts/AgentWorkforceContext";
import { countFixSteps, pickMission, weakestPillarOf } from "../services/missions";
import { MISSIONS, missionKind, type Mission, type MissionKind } from "../data/missions";
import { readLocalMissions, writeLocalMissions, fetchServerCleared } from "../lib/missionLocal";
import { peekLabRequest, clearLabRequest, peekProof, clearProof } from "../lib/openRequests";
import { ProofBanner } from "./ProofBanner";
import { scrollInMain } from "../lib/scrollInMain";
import { Skeleton } from "./Skeleton";
import { CheckList } from "./CheckLesson";
import { CommandCoach } from "./CommandCoach";
import { RunReplay } from "./RunReplay";
import { replayFromEvents } from "../lib/runReplay";
import { labBucket, lessonFor } from "../data/labLessons";
import { enterFocusMode } from "../lib/focusMode";
import type { LiveBoxEvent } from "./LiveBox";

const LiveBox = lazy(() => import("./LiveBox"));

interface AttemptView {
  attemptId: string;
  status: "queued" | "running" | "done" | "failed";
  passed: boolean | null;
  checks: { id: string; label: string; passed: boolean }[];
  xpAwarded: number;
  explanation: string | null;
  error: string | null;
}

const POLL_LIMIT_MS = 150_000;
const LAB_LABEL: Record<Mission["lab"], string> = { s3: "S3 (mock, AWS CLI)", iam: "IAM policy", template: "CloudFormation" };

const KIND_WORDS: Record<MissionKind, { title: string; intro: string; one: string; done: string; report: string; submit: string }> = {
  mission: {
    title: "Professor Cloud Missions",
    intro: "Real tasks, graded by fixed checks in an isolated sandbox. Professor Cloud explains anything that did not pass.",
    one: "Mission",
    done: "Cleared",
    report: "Report",
    submit: "Submit mission",
  },
  incident: {
    title: "Break-and-Fix Incidents",
    intro: "The sandbox starts broken. Investigate, repair it in as few changes as you can, and watch the checks turn green. Every run starts from the same broken state.",
    one: "Incident",
    done: "Resolved",
    report: "Incident report",
    submit: "Run my fix",
  },
  doctor: {
    title: "Heal a sick template",
    intro: "Each template below has real problems. Edit it until every fixed check passes. The sandbox grades it, and XP is paid on the first clear.",
    one: "Template challenge",
    done: "Healed",
    report: "Diagnosis",
    submit: "Submit healed template",
  },
};

export interface ProfessorMissionsProps {
  /** Build missions (default), break-and-fix incidents or Template Doctor challenges. */
  kind?: MissionKind;
  /** Compact layout inside the tutor panel. */
  compact?: boolean;
  onClose?: () => void;
  /** Hands a fixed follow-up prompt to the tutor chat (built only from check labels, never learner input). */
  onAskTutor?: (prompt: string) => void;
}

/**
 * Professor Cloud Missions: a fixed hands-on task picked from the learner's weakest pillar, graded on the server
 * by fixed checks in the sandbox, explained by the tutor. The XP reward is shown before starting and paid once.
 */
export const ProfessorMissions: React.FC<ProfessorMissionsProps> = ({ kind = "mission", compact = false, onClose, onAskTutor }) => {
  const isIncident = kind === "incident";
  const words = KIND_WORDS[kind];
  const Icon = isIncident ? ShieldAlert : kind === "doctor" ? Stethoscope : Target;
  const list = useMemo(() => MISSIONS.filter((m) => missionKind(m) === kind), [kind]);
  const { dispatchStudyEvent, memory } = useAgentWorkforce();
  const [available, setAvailable] = useState<boolean | null>(null);
  const [cleared, setCleared] = useState<string[]>(() => readLocalMissions().cleared);
  const recommended = useMemo(() => pickMission({ weakestPillar: weakestPillarOf(memory?.pillarScores as any), cleared, kind }), [memory?.pillarScores, cleared, kind]);
  // A lab another screen asked for (the War Room) opens selected; the request is used once.
  const [missionId, setMissionId] = useState<string>(() => {
    const asked = peekLabRequest();
    return asked && list.some((m) => m.id === asked) ? asked : recommended.id;
  });
  const rootRef = useRef<HTMLElement>(null);
  // Set when this lab was opened from a missed question.
  const [missed] = useState(() => {
    const p = peekProof();
    return p && list.some((m) => m.id === p.missionId) ? p : null;
  });
  useEffect(() => {
    const asked = peekLabRequest();
    if (!asked || !list.some((m) => m.id === asked)) return;
    // Wait so the page's own scroll-to-top on a tab change has run first. The request is dropped only once it has
    // been shown (development mode runs this effect twice).
    const timer = setTimeout(() => {
      scrollInMain(rootRef.current);
      clearLabRequest();
      clearProof();
    }, 400);
    return () => clearTimeout(timer);
  }, []);
  const mission = MISSIONS.find((m) => m.id === missionId) || recommended;
  const [input, setInput] = useState<string>(mission.starter);
  const [showHints, setShowHints] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState<AttemptView | null>(null);
  const [liveEvents, setLiveEvents] = useState<LiveBoxEvent[]>([]);
  const [watching, setWatching] = useState(false);
  const cancelled = useRef(false);
  // True when the graded run changed nothing (only look-around commands), so the result can say so.
  const [lookedOnly, setLookedOnly] = useState(false);
  const resultRef = useRef<HTMLDivElement>(null);
  // What was actually submitted, so the replay can show whole commands (event lines are cut short).
  const [ranInput, setRanInput] = useState("");
  // The result sits below the terminal: bring it into view so a finished run never looks like it just stopped.
  useEffect(() => {
    if (attempt?.status === "done") resultRef.current?.scrollIntoView({ block: "nearest" });
  }, [attempt]);
  // A run is a full-attention moment: keep ambient pop-ups quiet while the sandbox works.
  useEffect(() => (busy ? enterFocusMode() : undefined), [busy]);

  useEffect(() => {
    cancelled.current = false;
    fetch("/api/labs/missions")
      .then((r) => (r.ok ? r.json() : null))
      // A failed or rate-limited request leaves it unknown: never claim the sandbox is not configured without being told so.
      .then((d) => d && !cancelled.current && setAvailable(Boolean(d.available)))
      .catch(() => {});
    // The server's record wins over this browser's copy (another device may have cleared a mission).
    (async () => {
      const serverCleared = await fetchServerCleared();
      if (cancelled.current || !serverCleared) return;
      setCleared(serverCleared);
      const token = await auth.currentUser?.getIdToken().catch(() => null);
      if (!token) return;
      // Pick up a result that finished after the learner left, so its XP and study record are not lost.
      const pending = readLocalMissions().pending;
      const target = pending && list.find((m) => m.id === pending.missionId);
      if (!pending || !target) return;
      const r = await fetch(`/api/labs/missions/attempts/${encodeURIComponent(pending.attemptId)}`, { headers: { Authorization: `Bearer ${token}` } }).catch(() => null);
      if (cancelled.current || !r) return;
      if (r.status === 404) return writeLocalMissions({ ...readLocalMissions(), pending: undefined });
      const view = r.ok ? ((await r.json().catch(() => null)) as AttemptView | null) : null;
      if (!view) return;
      setMissionId(target.id);
      setInput(target.starter);
      if (view.status === "done" || view.status === "failed") return finish(view, target);
      // Still waiting: watch it again (and start it if no queue is grading it; the server ignores a second start).
      setBusy(true);
      try {
        const final = await watchAttempt(pending.attemptId, token, view.status === "queued");
        if (final) finish(final, target);
      } finally {
        if (!cancelled.current) setBusy(false);
      }
    })();
    return () => {
      cancelled.current = true;
    };
  }, []);

  const choose = (id: string) => {
    if (busy) return;
    const next = MISSIONS.find((m) => m.id === id);
    if (!next) return;
    triggerHaptic("light");
    setMissionId(id);
    setInput(next.starter);
    setAttempt(null);
    setLiveEvents([]);
    setError("");
    setShowHints(false);
  };

  /**
   * Live Box: long-polls the attempt's events until the run is final, then reads the graded attempt.
   * With `start`, it also starts inline grading (no queue): that request stays open while the sandbox works.
   */
  const watchAttempt = async (attemptId: string, token: string, start: boolean): Promise<AttemptView | null> => {
    const authHeader = { Authorization: `Bearer ${token}` };
    setLiveEvents([]);
    setWatching(true);
    let runError = "";
    const run = start
      ? fetch(`/api/labs/missions/attempts/${attemptId}/run`, { method: "POST", headers: authHeader })
          .then(async (r) => {
            if (!r.ok && r.status !== 409) runError = (await r.json().catch(() => null))?.error || "Grading failed. Please try again.";
          })
          .catch(() => {
            runError = "Lost the connection to the sandbox.";
          })
      : Promise.resolve();
    try {
      let after = 0;
      let final = false;
      const started = Date.now();
      while (!cancelled.current && !final && Date.now() - started < POLL_LIMIT_MS) {
        const r = await fetch(`/api/labs/missions/attempts/${attemptId}/events?after=${after}`, { headers: authHeader }).catch(() => null);
        if (!r || !r.ok) {
          if (runError) break;
          await new Promise((resolve) => setTimeout(resolve, 1500));
          continue;
        }
        const data = await r.json().catch(() => null);
        const events: LiveBoxEvent[] = Array.isArray(data?.events) ? data.events : [];
        if (events.length) {
          after = events[events.length - 1].seq + 1;
          setLiveEvents((prev) => [...prev, ...events].slice(-200));
        }
        final = data?.status === "final";
        if (!final && runError) break;
      }
      await run;
      const r = await fetch(`/api/labs/missions/attempts/${attemptId}`, { headers: authHeader }).catch(() => null);
      const view = r && r.ok ? ((await r.json().catch(() => null)) as AttemptView | null) : null;
      if (view && (view.status === "done" || view.status === "failed")) {
        if (view.status === "failed") setError(view.error || "The sandbox could not grade this attempt. Please try again.");
        return view;
      }
      if (!cancelled.current) setError(runError || "Grading is taking longer than usual. Open this mission again in a minute to see the result.");
      return null;
    } finally {
      if (!cancelled.current) setWatching(false);
    }
  };

  const finish = (view: AttemptView, mission: Mission) => {
    setAttempt(view);
    if (view.status !== "done") return writeLocalMissions({ ...readLocalMissions(), pending: undefined });
    const passed = view.passed === true;
    track("mission_result", { mission: mission.id, passed });
    dispatchStudyEvent({
      sourceTab: "mission",
      pillar: mission.pillar,
      domainId: mission.domainId,
      topic: `Mission: ${mission.title}`,
      outcome: passed ? "mastered" : "incorrect",
    } as any);
    const local = readLocalMissions();
    if (view.xpAwarded > 0 && !local.paidAttempts.includes(view.attemptId)) {
      addXP(view.xpAwarded, `Mission: ${mission.title}`);
      local.paidAttempts.push(view.attemptId);
    }
    if (passed && !local.cleared.includes(mission.id)) local.cleared.push(mission.id);
    local.pending = undefined;
    writeLocalMissions(local);
    if (passed) {
      setCleared(local.cleared);
      triggerHaptic("success");
    }
  };

  const submit = async () => {
    if (busy || !input.trim()) return;
    triggerHaptic("medium");
    setBusy(true);
    setError("");
    setAttempt(null);
    setLiveEvents([]);
    setRanInput(input);
    setLookedOnly(mission.lab === "s3" && countFixSteps(input) === 0);
    try {
      const token = await auth.currentUser?.getIdToken().catch(() => null);
      if (!token) throw new Error("Sign in to play missions.");
      track("mission_submit", { mission: mission.id });
      const res = await fetch(`/api/labs/missions/${mission.id}/submit`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ input }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.message || data?.error || `The mission could not start (${res.status}).`);
      const attemptId = String(data.attemptId || "");
      writeLocalMissions({ ...readLocalMissions(), pending: { attemptId, missionId: mission.id } });
      // Inline (no queue): this page starts the grading. Queued: QStash starts it. Either way, watch it live.
      const view = await watchAttempt(attemptId, token, data.via === "inline");
      if (view && !cancelled.current) finish(view, mission);
    } catch (err: any) {
      setError(err?.message || "The mission could not run. Please try again.");
    } finally {
      if (!cancelled.current) setBusy(false);
    }
  };

  const askTutor = () => {
    if (!attempt || !onAskTutor) return;
    const failed = attempt.checks.filter((c) => !c.passed).map((c) => c.label);
    onAskTutor(
      attempt.passed
        ? `I just cleared the mission "${mission.title}". Quiz me with two exam-style questions on why these settings matter.`
        : `In the mission "${mission.title}" these checks failed: ${failed.join("; ")}. Give me one hint at a time without writing the answer, then check my understanding with one question.`,
    );
  };

  const isCleared = cleared.includes(mission.id);
  const replay = attempt?.status === "done" && mission.lab === "s3" ? replayFromEvents(liveEvents, ranInput) : null;
  const pad = compact ? "p-4" : "p-5 sm:p-7";

  return (
    <section ref={rootRef} className={`rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 ${pad} space-y-4 shadow-xs scroll-mt-4`} aria-label={words.title}>
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1">
          <h2 className={`font-display ${compact ? "text-lg" : "text-2xl sm:text-3xl"} font-bold tracking-tight text-slate-900 dark:text-white flex items-center gap-2`}>
            <Icon className={`w-5 h-5 shrink-0 ${isIncident ? "text-rose-500" : "text-[#FF9900]"}`} />
            {words.title}
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-300 max-w-2xl leading-relaxed">
            {words.intro}
          </p>
        </div>
        {onClose && (
          <button type="button" onClick={onClose} aria-label="Close missions" className="min-h-[44px] min-w-[44px] rounded-full inline-flex items-center justify-center text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      {missed && missed.missionId === mission.id && <ProofBanner missed={missed} passed={attempt?.status === "done" && attempt.passed === true} />}

      <div className={`grid grid-cols-1 ${compact ? "" : "sm:grid-cols-3"} gap-2`} role="radiogroup" aria-label={words.one}>
        {list.map((m) => {
          const active = m.id === mission.id;
          const done = cleared.includes(m.id);
          return (
            <button
              key={m.id}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => choose(m.id)}
              className={`min-h-[44px] text-left rounded-2xl border px-3 py-2.5 cursor-pointer transition-colors ${
                active ? "border-[#FF9900] bg-amber-50/60 dark:bg-amber-500/10" : "border-slate-200 dark:border-slate-700 hover:border-slate-400"
              }`}
            >
              <span className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-slate-900 dark:text-white">{m.title}</span>
                {done ? <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" aria-label="Cleared" /> : null}
              </span>
              <span className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                <span>{LAB_LABEL[m.lab]}</span>
                <span aria-hidden="true">·</span>
                <span className="font-semibold text-[#c27400] dark:text-[#FF9900]">{done ? words.done : `+${m.xp} XP on first clear`}</span>
                {m.id === recommended.id && !done && <span className="px-1.5 rounded-full bg-slate-900 text-white dark:bg-white dark:text-slate-900">For you</span>}
              </span>
            </button>
          );
        })}
      </div>

      {mission.symptom && (
        <div className="rounded-2xl border border-rose-200 dark:border-rose-500/30 bg-rose-50/70 dark:bg-rose-500/10 p-4 space-y-1">
          <p className="font-mono text-xs font-bold text-rose-600 dark:text-rose-400 flex items-center gap-2">
            <span className={`w-2 h-2 rounded-full ${isCleared ? "bg-emerald-500" : "bg-rose-500 motion-safe:animate-pulse"}`} />
            {isCleared ? `${words.report} (you ${words.done.toLowerCase()} this one)` : words.report}
          </p>
          <p className="text-sm font-semibold text-slate-900 dark:text-white">{mission.symptom}</p>
          {mission.par !== undefined && !isCleared && (
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Bonus: +{mission.parBonusXp} XP if your first successful fix uses {mission.par} changing commands or fewer.
            </p>
          )}
        </div>
      )}

      <div className="space-y-2">
        <p className="text-sm text-slate-800 dark:text-slate-100 leading-relaxed">{mission.scenario}</p>
        <p className="text-xs text-slate-500 dark:text-slate-400">{mission.examTie}</p>
        <CheckList
          key={mission.id}
          checks={mission.checks.map((c) => ({
            ...c,
            passed: attempt?.status === "done" ? attempt.checks.find((x) => x.id === c.id)?.passed : undefined,
            lesson: lessonFor(mission, c.id),
          }))}
        />
      </div>

      <label className="block">
        <span className="sr-only">{mission.lab === "s3" ? "Your AWS CLI commands" : "Your answer"}</span>
        <textarea
          key={mission.id}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          spellCheck={false}
          rows={Math.max(compact ? 7 : 10, Math.min(16, mission.starter.split("\n").length + 1))}
          className="w-full rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3 font-mono text-[13px] leading-relaxed text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#FF9900]/60"
        />
      </label>

      {mission.lab === "s3" && <CommandCoach key={mission.id} script={input} bucket={labBucket(mission.s3ChallengeId)} onChange={setInput} />}

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={submit}
          disabled={busy || available === false || !input.trim()}
          className="min-h-[44px] px-5 rounded-full bg-[#FF9900] text-slate-950 text-sm font-bold inline-flex items-center gap-2 hover:brightness-105 disabled:opacity-50 cursor-pointer"
        >
          {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
          {busy ? "Running in the sandbox..." : isCleared ? "Run again (practice)" : words.submit}
        </button>
        <button
          type="button"
          onClick={() => setShowHints((v) => !v)}
          className="min-h-[44px] px-4 rounded-full border border-slate-200 dark:border-slate-700 text-sm font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-2 cursor-pointer"
        >
          <Lightbulb className="w-4 h-4" /> {showHints ? "Hide hints" : "Hints"}
        </button>
        {mission.par !== undefined && (
          <span className={`ml-auto font-mono text-xs tabular-nums ${countFixSteps(input) <= mission.par ? "text-emerald-600 dark:text-emerald-400" : "text-amber-600 dark:text-amber-400"}`}>
            changes: {countFixSteps(input)} of {mission.par}
          </span>
        )}
      </div>
      {available === false && <p className="text-xs text-slate-500">The sandbox is not configured on this server, so missions cannot be graded here.</p>}
      {showHints && (
        <ul className="list-disc pl-5 space-y-1 text-sm text-slate-600 dark:text-slate-300">
          {mission.hints.map((h) => (
            <li key={h}>{h}</li>
          ))}
        </ul>
      )}

      {error && (
        <p role="alert" className="text-sm text-rose-600 dark:text-rose-400">
          {error}
        </p>
      )}

      {(watching || liveEvents.length > 0) && (
        <Suspense fallback={<Skeleton className="h-40 w-full rounded-2xl" />}>
          <LiveBox events={liveEvents} live={watching} />
        </Suspense>
      )}

      {attempt?.status === "done" && (
        <div
          ref={resultRef}
          role="status"
          className={`rounded-2xl border p-4 space-y-2 ${
            attempt.passed ? "border-emerald-200 bg-emerald-50/70 dark:border-emerald-500/30 dark:bg-emerald-500/10" : "border-amber-200 bg-amber-50/70 dark:border-amber-500/30 dark:bg-amber-500/10"
          }`}
        >
          <p className="font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            {attempt.passed ? <Trophy className="w-4 h-4 text-emerald-600" /> : <XCircle className="w-4 h-4 text-amber-600" />}
            {attempt.passed ? (attempt.xpAwarded > 0 ? `Mission cleared: +${attempt.xpAwarded} XP` : "Mission cleared again (XP is paid on the first clear only)") : "Not yet: the run finished, some checks did not pass"}
          </p>
          {!attempt.passed && lookedOnly && (
            <p className="text-sm font-semibold text-slate-900 dark:text-white">Your commands only looked around, so nothing changed. Add the commands that fix it and run again.</p>
          )}
          {attempt.explanation && <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">{attempt.explanation}</p>}
          {onAskTutor && (
            <button type="button" onClick={askTutor} className="min-h-[40px] px-3 rounded-full bg-slate-900 dark:bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer">
              <MessageCircle className="w-3.5 h-3.5" /> {attempt.passed ? "Quiz me on this" : "Ask Professor Cloud for a hint"}
            </button>
          )}
        </div>
      )}

      {replay && <RunReplay key={attempt!.attemptId} replay={replay} checks={mission.checks} />}
    </section>
  );
};

export default ProfessorMissions;
