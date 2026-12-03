import React, { Suspense, useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, ExternalLink, FlaskConical, HelpCircle, Loader2, Lock, Rocket, Sparkles, Stethoscope, XCircle } from "lucide-react";
import { auth } from "../lib/firebase";
import { track } from "../lib/analytics";
import { triggerHaptic } from "../utils/haptics";
import { AWS_SIX_PILLARS } from "../types/workforce";
import { compareCheckups, type CheckupLike, type RuleResult, type TemplateReview } from "../lib/templateReview";
import { LessonBody } from "./CheckLesson";
import { ruleLesson } from "../data/labLessons";
import { Skeleton } from "./Skeleton";
import type { ProfessorDrillIntent } from "../types/studyLoop";

const ProfessorMissions = React.lazy(() => import("./ProfessorMissions"));
const DoctorAi = React.lazy(() => import("./DoctorAi"));

interface Finding {
  level: "Error" | "Warning" | "Informational";
  message: string;
  ruleId: string;
  docUrl: string;
  line: number;
  path: string;
}

interface Checkup extends CheckupLike {
  findings: Finding[];
  counts: { errors: number; warnings: number; informational: number };
  truncated: boolean;
  durationMs: number;
  review: TemplateReview | null;
}

interface Rehearsal {
  created: boolean;
  status: string;
  reason: string;
  resources: { logicalId: string; type: string; physicalId: string; verified: boolean | null }[];
  durationMs: number;
}

interface Props {
  user: any;
  onLaunchProfessorDrill: (intent: Omit<ProfessorDrillIntent, "id" | "createdAt">) => void;
}

const SAMPLE = `AWSTemplateFormatVersion: "2010-09-09"
Description: A small app with deliberate mistakes
Resources:
  SiteBucket:
    Type: AWS::S3::Bucket
    Properties:
      AccessControl: PublicRead
  AppLogs:
    Type: AWS::Logs::LogGroup
    Properties:
      LogGroupName: /cm/sample
  AdminRole:
    Type: AWS::IAM::Role
    Properties:
      AssumeRolePolicyDocument:
        Version: "2012-10-17"
        Statement:
          - Effect: Allow
            Principal:
              Service: lambda.amazonaws.com
            Action: sts:AssumeRole
      Policies:
        - PolicyName: everything
          PolicyDocument:
            Version: "2012-10-17"
            Statement:
              - Effect: Allow
                Action: "*"
                Resource: "*"
`;

const LEVEL: Record<Finding["level"], string> = {
  Error: "text-rose-700 dark:text-rose-300",
  Warning: "text-amber-700 dark:text-amber-300",
  Informational: "text-sky-700 dark:text-sky-300",
};

const card = "rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-5 sm:p-7 space-y-4 shadow-xs";
const secondary = "min-h-[48px] px-5 rounded-2xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold text-sm inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed";
const pillarName = (id: string) => AWS_SIX_PILLARS.find((p) => p.id === id)?.shortName || id;

const RuleRow: React.FC<{ r: RuleResult }> = ({ r }) => (
  <li className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3.5 space-y-1.5">
    <p className="flex items-start gap-2 text-sm font-semibold text-slate-900 dark:text-white">
      {r.status === "fail" ? <XCircle className="w-4 h-4 mt-0.5 shrink-0 text-rose-500" /> : r.status === "pass" ? <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0 text-emerald-500" /> : <HelpCircle className="w-4 h-4 mt-0.5 shrink-0 text-slate-400" />}
      <span className="min-w-0 break-words">
        <span className="font-mono text-xs uppercase mr-1.5">{r.status === "unknown" ? "can't tell" : r.status}</span>
        {r.resource}: {r.title}
      </span>
    </p>
    {r.status !== "pass" && (
      <>
        <p className="text-sm text-slate-600 dark:text-slate-300 leading-snug">{r.status === "unknown" ? "This value is only known at deploy time, so it is not scored." : r.why}</p>
        {r.status === "fail" && <p className="text-sm text-slate-800 dark:text-slate-100 leading-snug">Fix: {r.fix}</p>}
      </>
    )}
    {r.status === "fail" && ruleLesson(r.ruleId) && (
      <details className="text-sm">
        <summary className="min-h-[44px] flex items-center text-xs font-semibold text-sky-700 dark:text-sky-300 cursor-pointer">Show an example and the trap</summary>
        <LessonBody lesson={ruleLesson(r.ruleId)!} />
      </details>
    )}
    <p className="flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
      <span>{pillarName(r.pillar)}</span>
      <a href={r.docUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-sky-600 dark:text-sky-400 hover:underline">
        AWS docs <ExternalLink className="w-3 h-3" />
      </a>
    </p>
  </li>
);

/** Template Doctor: a checkup of the learner's own CloudFormation, a practice deploy, and fixed challenges. */
export const TemplateDoctorPro: React.FC<Props> = ({ user, onLaunchProfessorDrill }) => {
  const [input, setInput] = useState("");
  const [available, setAvailable] = useState<{ checkup: boolean; rehearsal: boolean; ai: string[] } | null>(null);
  const [running, setRunning] = useState<"checkup" | "rehearsal" | null>(null);
  const [checkup, setCheckup] = useState<Checkup | null>(null);
  const [previous, setPrevious] = useState<Checkup | null>(null);
  const [rehearsal, setRehearsal] = useState<Rehearsal | null>(null);
  const [error, setError] = useState("");
  const [showPassed, setShowPassed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/labs/status")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d && !cancelled && setAvailable({ checkup: Boolean(d.templateDoctor), rehearsal: Boolean(d.s3Lab), ai: d.doctorAi?.enabled ? d.doctorAi.providers : [] }))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const signedIn = Boolean(user || auth.currentUser);

  const run = async (what: "checkup" | "rehearsal") => {
    if (running || !input.trim()) return;
    triggerHaptic("medium");
    setRunning(what);
    setError("");
    try {
      const token = await auth.currentUser?.getIdToken().catch(() => null);
      if (!token) throw new Error("Sign in to use the sandbox.");
      track("lab_run", { kind: "cfn" });
      const res = await fetch(what === "checkup" ? "/api/labs/template-doctor" : "/api/labs/template-rehearsal", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ template: input }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.message || data?.error || `The sandbox returned an error (${res.status}).`);
      if (what === "rehearsal") setRehearsal(data as Rehearsal);
      else {
        setPrevious(checkup);
        setCheckup(data as Checkup);
        setRehearsal(null);
      }
    } catch (err: any) {
      setError(err?.message || "The sandbox could not run. Please try again.");
    } finally {
      setRunning(null);
    }
  };

  const loadSample = () => {
    triggerHaptic("light");
    setInput(SAMPLE);
    setCheckup(null);
    setPrevious(null);
    setRehearsal(null);
    setError("");
  };

  const review = checkup?.review;
  const failed = review?.results.filter((r) => r.status !== "pass") || [];
  const passed = review?.results.filter((r) => r.status === "pass") || [];
  const change = checkup && previous ? compareCheckups(previous, checkup) : null;

  const askProfessor = () => {
    if (!checkup) return;
    const top = [
      ...failed.filter((r) => r.status === "fail").map((r) => `${r.resource}: ${r.title} (failed)`),
      ...checkup.findings.map((f) => `${f.ruleId} ${f.message}`),
    ]
      .slice(0, 6)
      .join("; ");
    onLaunchProfessorDrill({
      sourceTab: "template-doctor",
      topic: "CloudFormation template review",
      pillar: failed[0]?.pillar || "operational_excellence",
      preferredMode: "socratic",
      summonAgent: "guardian",
      prompt: `A sandbox checkup of my CloudFormation template found: ${top}. Explain each problem in plain language, say which AWS concept it tests, then quiz me with one checkpoint question.`,
    });
  };

  return (
    <div className="space-y-4">
      <section className={card}>
        <div className="space-y-1.5">
          <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white flex items-center gap-3">
            <Stethoscope className="w-6 h-6 text-[#FF9900] shrink-0" /> Template Doctor
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-300 max-w-2xl leading-relaxed">
            Paste CloudFormation. A private, offline sandbox runs a real linter and fixed checks mapped to the Well-Architected pillars, and can deploy your stack into a mock AWS. No AI decides the result, and nothing touches a real account.
          </p>
        </div>

        {!signedIn ? (
          <p className="flex items-start gap-3 rounded-2xl border border-amber-200 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-500/10 p-4 text-sm text-amber-900 dark:text-amber-200">
            <Lock className="w-5 h-5 shrink-0" /> Sign in to run a checkup. Each one starts a private cloud sandbox.
          </p>
        ) : available && !available.checkup ? (
          <p className="flex items-start gap-3 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 text-sm text-slate-600 dark:text-slate-300">
            <FlaskConical className="w-5 h-5 shrink-0" /> The sandbox is not configured on this server.
          </p>
        ) : null}

        <label className="block space-y-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">CloudFormation template (YAML or JSON, up to 40 KB)</span>
          <textarea
            id="lint-lab-input-cloudformation"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            spellCheck={false}
            wrap="off"
            autoCapitalize="off"
            autoCorrect="off"
            rows={12}
            placeholder={'AWSTemplateFormatVersion: "2010-09-09"\nResources:\n  ...'}
            className="w-full rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-mono text-[13px] leading-relaxed p-4 whitespace-pre overflow-x-auto focus:outline-none focus:ring-2 focus:ring-[#FF9900] resize-y"
          />
        </label>
        <div className="flex flex-col sm:flex-row sm:flex-wrap gap-2">
          <button
            type="button"
            onClick={() => run("checkup")}
            disabled={Boolean(running) || !input.trim() || !signedIn || available?.checkup === false}
            className="min-h-[48px] px-5 rounded-2xl bg-[#FF9900] hover:bg-amber-500 disabled:opacity-50 disabled:cursor-not-allowed text-slate-950 font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            {running === "checkup" ? <Loader2 className="w-4 h-4 animate-spin" /> : <Stethoscope className="w-4 h-4" />}
            {running === "checkup" ? "Examining..." : checkup ? "Check again" : "Run checkup"}
          </button>
          <button type="button" onClick={() => run("rehearsal")} disabled={Boolean(running) || !input.trim() || !signedIn || available?.rehearsal === false} className={secondary}>
            {running === "rehearsal" ? <Loader2 className="w-4 h-4 animate-spin" /> : <Rocket className="w-4 h-4" />}
            {running === "rehearsal" ? "Deploying to the mock..." : "Practice deploy"}
          </button>
          <button type="button" onClick={loadSample} className={secondary}>
            Load a sick example
          </button>
        </div>
        {running && (
          <p className="text-xs text-slate-500 dark:text-slate-400" aria-live="polite">
            Starting a fresh offline sandbox. This usually takes 5 to 30 seconds.
          </p>
        )}
        {error && (
          <p role="alert" className="flex items-start gap-3 rounded-2xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/10 p-4 text-sm text-rose-800 dark:text-rose-200">
            <AlertTriangle className="w-5 h-5 shrink-0" /> {error}
          </p>
        )}
      </section>

      {checkup && (
        <section className={card} aria-label="Checkup results" aria-live="polite">
          <h3 className="text-lg font-bold text-slate-900 dark:text-white">Checkup</h3>
          {change && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-1 text-sm text-slate-700 dark:text-slate-200">
              <p className="font-semibold text-slate-900 dark:text-white">
                Since your last checkup: {change.fixed.length} fixed, {change.remaining} remaining, {change.added.length} new
              </p>
              {change.fixed.slice(0, 8).map((t) => (
                <p key={t} className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0 text-emerald-500" /> <span className="min-w-0 break-words">Fixed: {t}</span>
                </p>
              ))}
              {change.added.slice(0, 8).map((t) => (
                <p key={t} className="flex items-start gap-2">
                  <XCircle className="w-4 h-4 mt-0.5 shrink-0 text-rose-500" /> <span className="min-w-0 break-words">New: {t}</span>
                </p>
              ))}
            </div>
          )}

          {review ? (
            <dl className="grid grid-cols-2 sm:grid-cols-3 gap-2" aria-label="Score by pillar">
              {review.pillars.map((p) => (
                <div key={p.pillar} className="rounded-2xl border border-slate-200 dark:border-slate-800 p-3">
                  <dt className="text-xs text-slate-500 dark:text-slate-400">{pillarName(p.pillar)}</dt>
                  <dd className="mt-1">
                    {p.score === null ? (
                      <span className="text-sm font-semibold text-slate-400">Not assessed</span>
                    ) : (
                      <>
                        <span className="font-mono text-xl font-bold tabular-nums text-slate-900 dark:text-white">{p.score}%</span>
                        <span className="ml-2 text-xs text-slate-500 dark:text-slate-400">
                          {p.passed} of {p.passed + p.failed}
                        </span>
                        <span className="mt-2 block h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden" aria-hidden="true">
                          <span className={`block h-full ${p.score === 100 ? "bg-emerald-500" : p.score >= 50 ? "bg-amber-500" : "bg-rose-500"}`} style={{ width: `${p.score}%` }} />
                        </span>
                      </>
                    )}
                  </dd>
                </div>
              ))}
            </dl>
          ) : (
            <p className="text-sm text-slate-700 dark:text-slate-200">The template could not be read as CloudFormation, so the pillar checks did not run. The linter's findings are below.</p>
          )}
          {review && <p className="text-xs text-slate-500 dark:text-slate-400">The score covers only this lab's fixed checks. It is not an AWS Well-Architected review.</p>}

          {failed.length > 0 && <ul className="space-y-2.5">{failed.map((r) => <RuleRow key={`${r.ruleId}-${r.resource}`} r={r} />)}</ul>}
          {passed.length > 0 && (
            <>
              <button type="button" onClick={() => setShowPassed((v) => !v)} className={secondary} aria-expanded={showPassed}>
                {showPassed ? "Hide" : "Show"} {passed.length} passing check{passed.length === 1 ? "" : "s"}
              </button>
              {showPassed && <ul className="space-y-2.5">{passed.map((r) => <RuleRow key={`${r.ruleId}-${r.resource}`} r={r} />)}</ul>}
            </>
          )}

          <h4 className="text-sm font-bold text-slate-900 dark:text-white">
            cfn-lint: {checkup.counts.errors} errors, {checkup.counts.warnings} warnings <span className="font-normal text-slate-500">({(checkup.durationMs / 1000).toFixed(1)}s)</span>
          </h4>
          <ul className="space-y-2">
            {checkup.findings.map((f, i) => (
              <li key={`${f.ruleId}-${f.line}-${i}`} className="text-sm text-slate-800 dark:text-slate-100 break-words">
                <span className={`font-semibold ${LEVEL[f.level]}`}>{f.level}</span> <span className="font-mono text-xs">{f.line > 0 ? `line ${f.line} ` : ""}{f.ruleId}</span> {f.message}
              </li>
            ))}
          </ul>
          {checkup.truncated && <p className="text-xs text-slate-500">Showing the first 50 findings.</p>}
          {(failed.some((r) => r.status === "fail") || checkup.findings.length > 0) && (
            <button type="button" onClick={askProfessor} className="min-h-[48px] px-5 rounded-2xl bg-slate-900 dark:bg-white text-white dark:text-slate-950 font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer">
              <Sparkles className="w-4 h-4 text-[#FF9900]" /> Explain these with Professor Cloud
            </button>
          )}
        </section>
      )}

      {checkup && signedIn && available && available.ai.length > 0 && (failed.some((r) => r.status === "fail") || checkup.counts.errors > 0) && (
        <Suspense fallback={<Skeleton className="h-40 w-full rounded-3xl" />}>
          <DoctorAi
            template={input}
            providers={available.ai}
            onUse={(text) => {
              setInput(text);
              setRehearsal(null);
              setError("");
              document.getElementById("lint-lab-input-cloudformation")?.scrollIntoView({ block: "center" });
            }}
          />
        </Suspense>
      )}

      {rehearsal && (
        <section className={card} aria-label="Practice deploy" aria-live="polite">
          <h3 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
            {rehearsal.created ? <CheckCircle2 className="w-5 h-5 text-emerald-500" /> : <XCircle className="w-5 h-5 text-rose-500" />}
            {rehearsal.created ? "The mock AWS created your stack" : "The mock AWS did not create your stack"}
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">A mock is not real AWS: it can accept things AWS would reject, and it does not copy every service or setting.</p>
          {rehearsal.reason && <p className="text-sm font-mono text-slate-700 dark:text-slate-200 break-words">{rehearsal.reason}</p>}
          <ul className="space-y-2">
            {rehearsal.resources.map((r) => (
              <li key={r.logicalId} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-950 text-slate-100 p-3 font-mono text-xs space-y-0.5">
                <p className="font-bold text-emerald-300 break-all">{r.logicalId}</p>
                <p className="break-all text-slate-400">{r.type}</p>
                {r.physicalId && <p className="break-all">{r.physicalId}</p>}
                <p className="text-slate-400">{r.verified === true ? "Found in the mock account" : r.verified === false ? "Listed in the stack, but not found in the mock account" : "Listed in the stack (existence not checked)"}</p>
              </li>
            ))}
          </ul>
        </section>
      )}

      <Suspense fallback={<Skeleton className="h-96 w-full rounded-3xl" />}>
        <ProfessorMissions
          kind="doctor"
          onAskTutor={(prompt) => onLaunchProfessorDrill({ sourceTab: "mission", topic: "Template Doctor challenge", preferredMode: "socratic", summonAgent: "professor", prompt })}
        />
      </Suspense>
    </div>
  );
};

export default TemplateDoctorPro;
