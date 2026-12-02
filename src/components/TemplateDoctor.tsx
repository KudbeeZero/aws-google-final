import React, { useEffect, useState } from "react";
import { track } from "../lib/analytics";
import { AlertTriangle, CheckCircle2, ExternalLink, FlaskConical, KeyRound, Loader2, Lock, ShieldCheck, Sparkles, Wand2 } from "lucide-react";
import { auth } from "../lib/firebase";
import { triggerHaptic } from "../utils/haptics";
import type { ProfessorDrillIntent } from "../types/studyLoop";

interface Finding {
  level: "Error" | "Warning" | "Informational";
  message: string;
  ruleId: string;
  ruleDescription: string;
  docUrl: string;
  line: number;
  column: number;
  path: string;
}

interface LintResult {
  findings: Finding[];
  counts: { errors: number; warnings: number; informational: number };
  truncated: boolean;
  durationMs: number;
}

export type LintLabKind = "cloudformation" | "iam";

interface TemplateDoctorProps {
  user: any;
  kind?: LintLabKind;
  onLaunchProfessorDrill: (intent: Omit<ProfessorDrillIntent, "id" | "createdAt">) => void;
}

const SAMPLE_TEMPLATE = `AWSTemplateFormatVersion: "2010-09-09"
Description: Static site bucket and a tiny Lambda (contains deliberate mistakes)
Resources:
  SiteBucket:
    Type: AWS::S3::Bucket
    Properties:
      BucketNam: my-study-site
  HelloFunction:
    Type: AWS::Lambda::Function
    Properties:
      Runtime: python3.1
      Handler: index.handler
`;

const SAMPLE_POLICY = `{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "ReadReports",
      "Effect": "Allow",
      "Action": ["s3:GetObjekt", "s3:*"],
      "Resource": "*"
    },
    {
      "Sid": "LaunchWorkers",
      "Effect": "Allow",
      "Action": "iam:PassRole",
      "Resource": "*"
    }
  ]
}
`;

const KINDS = {
  cloudformation: {
    title: "Template Doctor",
    icon: FlaskConical,
    tool: "cfn-lint",
    endpoint: "/api/labs/template-doctor",
    bodyKey: "template",
    statusKey: "templateDoctor",
    intro:
      "Paste a CloudFormation template and a real linter checks it inside a throwaway cloud container. You get the same findings an AWS engineer would, not an AI guess. The sandbox is deleted as soon as the check finishes.",
    inputLabel: "CloudFormation template (YAML or JSON, up to 40 KB)",
    placeholder: 'AWSTemplateFormatVersion: "2010-09-09"\nResources:\n  ...',
    sample: SAMPLE_TEMPLATE,
    action: "Check template",
    cleanText:
      "cfn-lint accepted this template. Try breaking something on purpose (a misspelled property or an old runtime) to see how the checker reports it.",
    topic: "CloudFormation template review",
    pillar: "operational_excellence",
    promptLead: "A real cfn-lint check of my CloudFormation template found",
  },
  iam: {
    title: "IAM Policy Linter",
    icon: KeyRound,
    tool: "parliament",
    endpoint: "/api/labs/iam-policy",
    bodyKey: "policy",
    statusKey: "iamPolicy",
    intro:
      "Paste an IAM policy and parliament, the open-source policy linter, checks it in a throwaway container: unknown actions, resource mismatches, privilege-escalation paths and wildcards that break least privilege.",
    inputLabel: "IAM policy document (JSON, up to 10 KB)",
    placeholder: '{\n  "Version": "2012-10-17",\n  "Statement": [ ... ]\n}',
    sample: SAMPLE_POLICY,
    action: "Check policy",
    cleanText:
      "No problems found. Try widening it on purpose (Action \"s3:*\" or Resource \"*\") to see how least-privilege checks react.",
    topic: "IAM least privilege",
    pillar: "security",
    promptLead: "A real parliament check of my IAM policy found",
  },
} as const;

const LEVEL_STYLES: Record<Finding["level"], string> = {
  Error: "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/10 dark:text-rose-300 dark:border-rose-500/30",
  Warning: "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-500/10 dark:text-amber-300 dark:border-amber-500/30",
  Informational: "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-500/10 dark:text-sky-300 dark:border-sky-500/30",
};

export const TemplateDoctor: React.FC<TemplateDoctorProps> = ({ user, kind = "cloudformation", onLaunchProfessorDrill }) => {
  const cfg = KINDS[kind];
  const Icon = cfg.icon;
  const [input, setInput] = useState("");
  const [available, setAvailable] = useState<boolean | null>(null);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<LintResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setInput("");
    setResult(null);
    setError(null);
    fetch("/api/labs/status")
      .then((r) => (r.ok ? r.json() : {}))
      .then((d: Record<string, unknown>) => !cancelled && setAvailable(Boolean(d[cfg.statusKey])))
      .catch(() => !cancelled && setAvailable(false));
    return () => {
      cancelled = true;
    };
  }, [cfg.statusKey]);

  const signedIn = Boolean(user || auth.currentUser);

  const runCheck = async () => {
    if (running || !input.trim()) return;
    triggerHaptic("medium");
    setRunning(true);
    setError(null);
    setResult(null);
    try {
      const token = await auth.currentUser?.getIdToken().catch(() => null);
      if (!token) throw new Error("Sign in to use the sandbox lab.");
      track("lab_run", { kind: kind === "iam" ? "iam" : "cfn" });
      const res = await fetch(cfg.endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ [cfg.bodyKey]: input }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.message || data?.error || `The lab returned an error (${res.status}).`);
      setResult(data as LintResult);
      triggerHaptic(data?.counts?.errors ? "light" : "medium");
    } catch (err: any) {
      setError(err?.message || "The lab could not run. Please try again.");
    } finally {
      setRunning(false);
    }
  };

  const explainWithProfessor = () => {
    if (!result) return;
    const top = result.findings
      .slice(0, 6)
      .map((f) => `${f.line ? `line ${f.line}: ` : ""}${f.ruleId} ${f.message}`)
      .join("; ");
    onLaunchProfessorDrill({
      sourceTab: "template-doctor",
      topic: cfg.topic,
      pillar: cfg.pillar,
      preferredMode: "socratic",
      summonAgent: "guardian",
      prompt: `${cfg.promptLead}: ${top}. Explain each problem in plain language, say which AWS concept it tests, then quiz me with one checkpoint question.`,
    });
  };

  const gate = !signedIn ? (
    <div className="flex items-start gap-3 rounded-2xl border border-amber-200 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-500/10 p-4 text-sm text-amber-900 dark:text-amber-200">
      <Lock className="w-5 h-5 shrink-0 mt-0.5" />
      <span>Sign in to run checks. Each check starts a private cloud sandbox, so labs are for signed-in learners.</span>
    </div>
  ) : available === false ? (
    <div className="flex items-start gap-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 p-4 text-sm text-slate-600 dark:text-slate-300">
      <FlaskConical className="w-5 h-5 shrink-0 mt-0.5" />
      <span>This lab is not available on this server yet.</span>
    </div>
  ) : null;

  const inputId = `lint-lab-input-${kind}`;

  return (
    <div className="space-y-5">
      <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-5 sm:p-7 space-y-5 shadow-xs">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs font-semibold">
              <ShieldCheck className="w-3.5 h-3.5" /> Isolated sandbox, no network
            </span>
            <span className="px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-xs font-semibold">
              Powered by Upstash Box + {cfg.tool}
            </span>
          </div>
          <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white flex items-center gap-3">
            <Icon className="w-6 h-6 text-[#FF9900] shrink-0" />
            {cfg.title}
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-300 max-w-2xl leading-relaxed">{cfg.intro}</p>
        </div>

        {gate}

        <div className="space-y-3">
          <label htmlFor={inputId} className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            {cfg.inputLabel}
          </label>
          <textarea
            id={inputId}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            spellCheck={false}
            wrap="off"
            autoCapitalize="off"
            autoCorrect="off"
            rows={12}
            placeholder={cfg.placeholder}
            className="w-full rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-mono leading-relaxed p-4 whitespace-pre overflow-x-auto focus:outline-none focus:ring-2 focus:ring-[#FF9900] resize-y"
          />
          <div className="flex flex-col sm:flex-row gap-2">
            <button
              type="button"
              onClick={runCheck}
              disabled={running || !input.trim() || !signedIn || available === false}
              className="min-h-[48px] px-5 rounded-2xl bg-[#FF9900] hover:bg-amber-500 disabled:opacity-50 disabled:cursor-not-allowed text-slate-950 font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
            >
              {running ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" /> Starting sandbox…
                </>
              ) : (
                <>
                  <Wand2 className="w-4 h-4" /> {cfg.action}
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                triggerHaptic("light");
                setInput(cfg.sample);
                setResult(null);
                setError(null);
              }}
              className="min-h-[48px] px-5 rounded-2xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold text-sm cursor-pointer transition-colors"
            >
              Load a broken example
            </button>
          </div>
          {running && (
            <p className="text-xs text-slate-500 dark:text-slate-400" aria-live="polite">
              Spinning up an isolated container and running {cfg.tool}. This usually takes 2 to 10 seconds.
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
              {result.counts.errors === 0 && result.counts.warnings === 0 ? (
                <CheckCircle2 className="w-6 h-6 text-emerald-500" />
              ) : (
                <AlertTriangle className="w-6 h-6 text-amber-500" />
              )}
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                {result.findings.length === 0 ? "No problems found" : `${result.findings.length} finding${result.findings.length === 1 ? "" : "s"}`}
              </h3>
            </div>
            <div className="flex flex-wrap gap-2 text-xs font-semibold">
              <span className={`px-2.5 py-1 rounded-full border ${LEVEL_STYLES.Error}`}>{result.counts.errors} errors</span>
              <span className={`px-2.5 py-1 rounded-full border ${LEVEL_STYLES.Warning}`}>{result.counts.warnings} warnings</span>
              <span className="px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 tabular-nums">{(result.durationMs / 1000).toFixed(1)}s</span>
            </div>
          </div>

          {result.findings.length === 0 ? (
            <p className="text-sm text-slate-600 dark:text-slate-300">{cfg.cleanText}</p>
          ) : (
            <ul className="space-y-2.5">
              {result.findings.map((f, i) => (
                <li key={`${f.ruleId}-${f.line}-${i}`} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3.5 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className={`px-2 py-0.5 rounded-full border font-semibold ${LEVEL_STYLES[f.level]}`}>{f.level}</span>
                    {f.line > 0 && <span className="font-mono text-slate-500 dark:text-slate-400">line {f.line}</span>}
                    {f.ruleId && (
                      <span className="font-mono font-semibold text-slate-700 dark:text-slate-200 break-all">{f.ruleId}</span>
                    )}
                    {/^https:\/\//.test(f.docUrl) && (
                      <a href={f.docUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-sky-600 dark:text-sky-400 hover:underline">
                        rule docs <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                  <p className="text-sm text-slate-800 dark:text-slate-100 leading-snug break-words">{f.message}</p>
                  {f.path && <p className="text-xs font-mono text-slate-500 dark:text-slate-400 break-all">{f.path}</p>}
                </li>
              ))}
            </ul>
          )}
          {result.truncated && <p className="text-xs text-slate-500 dark:text-slate-400">Showing the first 50 findings.</p>}

          {result.findings.length > 0 && (
            <button
              type="button"
              onClick={explainWithProfessor}
              className="min-h-[48px] px-5 rounded-2xl bg-slate-900 dark:bg-white text-white dark:text-slate-950 font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer hover:opacity-90 transition-opacity"
            >
              <Sparkles className="w-4 h-4 text-[#FF9900]" /> Explain these with Professor Cloud
            </button>
          )}
        </section>
      )}
    </div>
  );
};
