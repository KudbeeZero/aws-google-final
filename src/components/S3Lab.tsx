import React, { useEffect, useState } from "react";
import { track } from "../lib/analytics";
import { AlertTriangle, CheckCircle2, Circle, Database, Lightbulb, Loader2, Lock, Play, ShieldCheck, Sparkles, XCircle } from "lucide-react";
import { auth } from "../lib/firebase";
import { triggerHaptic } from "../utils/haptics";
import { S3_LAB_CHALLENGES, S3_LAB_SEED_FILE } from "../data/s3Labs";
import { CheckList } from "./CheckLesson";
import { CommandCoach } from "./CommandCoach";
import { RunReplay } from "./RunReplay";
import { replayFromResult } from "../lib/runReplay";
import { labBucket, s3Lesson } from "../data/labLessons";
import type { ProfessorDrillIntent } from "../types/studyLoop";

interface S3LabResult {
  challengeId: string;
  baseline?: string[];
  steps: { command: string; ok: boolean; output: string; passing?: string[] }[];
  checks: { id: string; label: string; passed: boolean }[];
  passed: boolean;
  durationMs: number;
}

interface S3LabProps {
  user: any;
  onLaunchProfessorDrill: (intent: Omit<ProfessorDrillIntent, "id" | "createdAt">) => void;
}

const PASSED_KEY = "aws_s3_lab_passed_v1";

const readPassed = (): Record<string, boolean> => {
  try {
    return JSON.parse(localStorage.getItem(PASSED_KEY) || "{}") || {};
  } catch {
    return {};
  }
};

export const S3Lab: React.FC<S3LabProps> = ({ user, onLaunchProfessorDrill }) => {
  const [challengeId, setChallengeId] = useState(S3_LAB_CHALLENGES[0].id);
  const [commands, setCommands] = useState("");
  const [available, setAvailable] = useState<boolean | null>(null);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<S3LabResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showHints, setShowHints] = useState(false);
  const [passed, setPassed] = useState<Record<string, boolean>>(readPassed);

  const challenge = S3_LAB_CHALLENGES.find((c) => c.id === challengeId) || S3_LAB_CHALLENGES[0];
  const signedIn = Boolean(user || auth.currentUser);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/labs/status")
      .then((r) => (r.ok ? r.json() : {}))
      .then((d: Record<string, unknown>) => !cancelled && setAvailable(Boolean(d.s3Lab)))
      .catch(() => !cancelled && setAvailable(false));
    return () => {
      cancelled = true;
    };
  }, []);

  const pickChallenge = (id: string) => {
    triggerHaptic("light");
    setChallengeId(id);
    setCommands("");
    setResult(null);
    setError(null);
    setShowHints(false);
  };

  const run = async () => {
    if (running || !commands.trim()) return;
    triggerHaptic("medium");
    setRunning(true);
    setError(null);
    setResult(null);
    try {
      const token = await auth.currentUser?.getIdToken().catch(() => null);
      if (!token) throw new Error("Sign in to use the sandbox lab.");
      track("lab_run", { kind: "s3" });
      const res = await fetch("/api/labs/s3", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ challengeId, commands }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.message || data?.error || `The lab returned an error (${res.status}).`);
      setResult(data as S3LabResult);
      if (data?.passed) {
        const next = { ...readPassed(), [challengeId]: true };
        try {
          localStorage.setItem(PASSED_KEY, JSON.stringify(next));
        } catch {
          /* storage unavailable: progress stays in memory */
        }
        setPassed(next);
        triggerHaptic("success");
      }
    } catch (err: any) {
      setError(err?.message || "The lab could not run. Please try again.");
    } finally {
      setRunning(false);
    }
  };

  const askProfessor = () => {
    if (!result) return;
    const failed = result.checks.filter((c) => !c.passed).map((c) => c.label).join("; ");
    const errors = result.steps.filter((s) => !s.ok).slice(0, 3).map((s) => `${s.command} -> ${s.output.slice(0, 160)}`).join(" | ");
    onLaunchProfessorDrill({
      sourceTab: "template-doctor",
      topic: `Amazon S3 hands-on: ${challenge.title}`,
      pillar: "security",
      preferredMode: "socratic",
      summonAgent: "guardian",
      prompt: result.passed
        ? `I just completed the S3 lab "${challenge.title}" with real AWS CLI commands. Quiz me with two exam-style questions on why these settings matter.`
        : `In the S3 lab "${challenge.title}" these checks failed: ${failed || "none"}. Command errors: ${errors || "none"}. Give me a hint for the next command without writing it for me, then explain the exam concept.`,
    });
  };

  return (
    <div className="space-y-5">
      <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-5 sm:p-7 space-y-5 shadow-xs">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs font-semibold">
              <ShieldCheck className="w-3.5 h-3.5" /> Mock S3, nothing touches a real AWS account
            </span>
            <span className="px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-xs font-semibold">
              Powered by Upstash Box + AWS CLI + moto
            </span>
          </div>
          <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white flex items-center gap-3">
            <Database className="w-6 h-6 text-[#FF9900] shrink-0" />
            S3 Hands-On Lab
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-300 max-w-2xl leading-relaxed">
            Type real <code className="font-mono">aws s3</code> and <code className="font-mono">aws s3api</code> commands. Each run starts a fresh mock S3 in a throwaway container, runs your commands, and grades the buckets you built.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2" role="radiogroup" aria-label="S3 lab challenge">
          {S3_LAB_CHALLENGES.map((c) => {
            const active = c.id === challengeId;
            return (
              <button
                key={c.id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => pickChallenge(c.id)}
                className={`min-h-[56px] text-left rounded-2xl border px-4 py-3 cursor-pointer transition-colors ${
                  active
                    ? "border-[#FF9900] bg-amber-50 dark:bg-amber-500/10"
                    : "border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                }`}
              >
                <span className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">{c.level}</span>
                  {passed[c.id] && <CheckCircle2 className="w-4 h-4 text-emerald-500" aria-label="Completed" />}
                </span>
                <span className="block text-sm font-bold text-slate-900 dark:text-white">{c.title}</span>
              </button>
            );
          })}
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 space-y-2">
          <p className="text-sm font-semibold text-slate-900 dark:text-white">{challenge.brief}</p>
          <p className="text-xs text-slate-500 dark:text-slate-400">{challenge.examTie}</p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            A file named <code className="font-mono">{S3_LAB_SEED_FILE}</code> is ready in the working folder. One command per line, up to 15.
          </p>
          <button
            type="button"
            onClick={() => setShowHints((v) => !v)}
            aria-expanded={showHints}
            className="min-h-[44px] inline-flex items-center gap-1.5 text-xs font-semibold text-sky-700 dark:text-sky-400 cursor-pointer"
          >
            <Lightbulb className="w-4 h-4" /> {showHints ? "Hide the answer" : "Stuck? Show the answer"}
          </button>
          {showHints && (
            <pre className="text-xs font-mono whitespace-pre-wrap break-all rounded-xl bg-slate-900 text-slate-100 p-3">{challenge.hints.join("\n")}</pre>
          )}
        </div>

        <div className="space-y-1">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">What gets checked</h3>
          <CheckList key={challengeId} checks={challenge.checks.map((c) => ({ id: c.id, label: c.label, lesson: s3Lesson(challengeId, c.id) }))} />
        </div>

        {!signedIn ? (
          <div className="flex items-start gap-3 rounded-2xl border border-amber-200 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-500/10 p-4 text-sm text-amber-900 dark:text-amber-200">
            <Lock className="w-5 h-5 shrink-0 mt-0.5" />
            <span>Sign in to run the lab. Each run starts a private cloud sandbox, so labs are for signed-in learners.</span>
          </div>
        ) : available === false ? (
          <div className="flex items-start gap-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 p-4 text-sm text-slate-600 dark:text-slate-300">
            <Database className="w-5 h-5 shrink-0 mt-0.5" />
            <span>The S3 lab is not available on this server yet.</span>
          </div>
        ) : null}

        <div className="space-y-3">
          <label htmlFor="s3-lab-input" className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Your commands
          </label>
          <textarea
            id="s3-lab-input"
            value={commands}
            onChange={(e) => setCommands(e.target.value)}
            spellCheck={false}
            wrap="off"
            autoCapitalize="off"
            autoCorrect="off"
            rows={7}
            placeholder={"aws s3 mb s3://...\naws s3api ..."}
            className="w-full rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-950 text-emerald-200 font-mono leading-relaxed p-4 whitespace-pre overflow-x-auto focus:outline-none focus:ring-2 focus:ring-[#FF9900] resize-y"
          />
          <CommandCoach key={challengeId} script={commands} bucket={labBucket(challengeId)} onChange={setCommands} />
          <button
            type="button"
            onClick={run}
            disabled={running || !commands.trim() || !signedIn || available === false}
            className="w-full sm:w-auto min-h-[48px] px-5 rounded-2xl bg-[#FF9900] hover:bg-amber-500 disabled:opacity-50 disabled:cursor-not-allowed text-slate-950 font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
          >
            {running ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" /> Running in sandbox…
              </>
            ) : (
              <>
                <Play className="w-4 h-4" /> Run commands
              </>
            )}
          </button>
          {running && (
            <p className="text-xs text-slate-500 dark:text-slate-400" aria-live="polite">
              Starting a mock S3 and running your commands. This usually takes 5 to 20 seconds.
            </p>
          )}
        </div>

        {error && (
          <div role="alert" className="flex items-start gap-3 rounded-2xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/10 p-4 text-sm text-rose-800 dark:text-rose-200">
            <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}
      </section>

      {result && (
        <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-5 sm:p-7 space-y-4 shadow-xs" aria-live="polite">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              {result.passed ? <CheckCircle2 className="w-6 h-6 text-emerald-500" /> : <AlertTriangle className="w-6 h-6 text-amber-500" />}
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                {result.passed ? "Challenge complete" : `${result.checks.filter((c) => c.passed).length} of ${result.checks.length} checks passed`}
              </h3>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-xs font-semibold tabular-nums">
              {(result.durationMs / 1000).toFixed(1)}s
            </span>
          </div>

          <ul className="space-y-1.5">
            {result.checks.map((c) => (
              <li key={c.id} className="flex items-center gap-2 text-sm text-slate-800 dark:text-slate-100">
                {c.passed ? <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" /> : <Circle className="w-4 h-4 text-slate-400 shrink-0" />}
                {c.label}
              </li>
            ))}
          </ul>

          {replayFromResult(result) && <RunReplay replay={replayFromResult(result)!} checks={result.checks} />}

          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Terminal</p>
            <div className="rounded-2xl bg-slate-950 p-3 space-y-2.5 overflow-x-auto">
              {result.steps.map((s, i) => (
                <div key={i} className="font-mono text-xs space-y-1">
                  <div className="flex items-start gap-1.5 text-slate-100">
                    {s.ok ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" /> : <XCircle className="w-3.5 h-3.5 text-rose-400 shrink-0 mt-0.5" />}
                    <span className="break-all">$ {s.command}</span>
                  </div>
                  {s.output && <pre className={`whitespace-pre-wrap break-all pl-5 ${s.ok ? "text-slate-400" : "text-rose-300"}`}>{s.output}</pre>}
                </div>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={askProfessor}
            className="min-h-[48px] px-5 rounded-2xl bg-slate-900 dark:bg-white text-white dark:text-slate-950 font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer hover:opacity-90 transition-opacity"
          >
            <Sparkles className="w-4 h-4 text-[#FF9900]" /> {result.passed ? "Quiz me on this with Professor Cloud" : "Get a hint from Professor Cloud"}
          </button>
        </section>
      )}
    </div>
  );
};
