import React, { useState } from "react";
import { Beaker, CheckCircle2, Loader2, Play, X, XCircle } from "lucide-react";
import { auth } from "../lib/firebase";
import { track } from "../lib/analytics";
import { useAgentWorkforce } from "../contexts/AgentWorkforceContext";

const IDEAS = [
  "Make an S3 bucket for audit logs with versioning turned on",
  "Check an IAM policy that lets an app read one S3 bucket",
  "Lint a CloudFormation template for an encrypted S3 bucket",
];

type Plan =
  | { lab: "s3"; challengeId: string; commands: string[]; intro: string }
  | { lab: "iam"; policy: string; intro: string }
  | { lab: "template"; template: string; intro: string };

interface LabReply {
  plan: Plan;
  result: any;
  explanation: string;
  ranIn: "agent" | "throwaway";
}

/**
 * Professor Cloud runs a real lab for the learner: it picks one of the sandbox labs, fills in its input, runs it
 * in the server's isolated lab box and explains the result. The outcome feeds the shared study memory.
 */
export const ProfessorSandbox: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const { dispatchStudyEvent } = useAgentWorkforce();
  const [goal, setGoal] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [reply, setReply] = useState<LabReply | null>(null);

  const run = async (text: string) => {
    const g = text.trim();
    if (!g || busy) return;
    setBusy(true);
    setError("");
    setReply(null);
    try {
      const token = await auth.currentUser?.getIdToken().catch(() => null);
      if (!token) throw new Error("Sign in to use the sandbox.");
      track("lab_run", { kind: "professor" });
      const res = await fetch("/api/labs/professor", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ goal: g }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || "The sandbox could not run that.");
      setReply(data as LabReply);
      const r = (data as LabReply).result;
      const ok = (data as LabReply).plan.lab === "s3" ? Boolean(r?.passed) : (r?.counts?.errors || 0) === 0;
      dispatchStudyEvent({
        sourceTab: "sandbox",
        domainId: (data as LabReply).plan.lab === "iam" ? "security-compliance" : "cloud-technology",
        topic: `Sandbox lab: ${(data as LabReply).plan.intro}`.slice(0, 72),
        outcome: ok ? "correct" : "incorrect",
      });
    } catch (e: any) {
      setError(e?.message || "The sandbox could not run that.");
    } finally {
      setBusy(false);
    }
  };

  const signedIn = Boolean(auth.currentUser);

  return (
    <section aria-label="Professor Cloud sandbox" className="border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3.5 sm:px-5 py-3 space-y-3 text-sm">
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-bold text-slate-900 dark:text-white inline-flex items-center gap-2">
          <Beaker className="w-4 h-4 text-[#FF9900]" /> Try it in the sandbox
        </h3>
        <button type="button" onClick={onClose} aria-label="Close the sandbox" className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-xl text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer">
          <X className="w-4 h-4" />
        </button>
      </div>

      {!signedIn ? (
        <p className="text-slate-600 dark:text-slate-300">Sign in to use the sandbox. Professor Cloud runs real checks in an isolated lab for you.</p>
      ) : (
        <>
          <p className="text-slate-600 dark:text-slate-300">Say what you want to practise. Professor Cloud runs it in an isolated lab (no internet, no real AWS account) and explains the result.</p>
          <div className="flex flex-wrap gap-1.5">
            {IDEAS.map((idea) => (
              <button key={idea} type="button" disabled={busy} onClick={() => { setGoal(idea); void run(idea); }} className="min-h-[36px] px-3 rounded-full border border-slate-200 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-200 hover:border-[#FF9900] cursor-pointer disabled:opacity-50">
                {idea}
              </button>
            ))}
          </div>
          <form onSubmit={(e) => { e.preventDefault(); void run(goal); }} className="flex flex-col sm:flex-row gap-2">
            <input value={goal} onChange={(e) => setGoal(e.target.value)} maxLength={500} placeholder="For example: block public access on a bucket" aria-label="What to practise" className="flex-1 min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-slate-900 dark:text-white" />
            <button type="submit" disabled={busy || !goal.trim()} className="min-h-[44px] px-4 rounded-xl bg-[#FF9900] text-slate-950 font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50">
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />} Run
            </button>
          </form>
        </>
      )}

      {busy && <p className="text-slate-500 dark:text-slate-400" role="status">Professor Cloud is running the lab. This can take up to a minute.</p>}
      {error && <p className="text-rose-600 dark:text-rose-400" role="alert">{error}</p>}

      {reply && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-700 p-3 space-y-2.5" data-testid="sandbox-result">
          <p className="text-slate-800 dark:text-slate-100">{reply.plan.intro}</p>
          <pre className="text-xs bg-slate-50 dark:bg-slate-950 rounded-xl p-2.5 overflow-x-auto whitespace-pre-wrap text-slate-700 dark:text-slate-300">
            {reply.plan.lab === "s3" ? reply.plan.commands.join("\n") : reply.plan.lab === "iam" ? reply.plan.policy : reply.plan.template}
          </pre>
          {reply.plan.lab === "s3" ? (
            <ul className="space-y-1">
              {(reply.result?.checks || []).map((c: any) => (
                <li key={c.id} className="flex items-start gap-2">
                  {c.passed ? <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" /> : <XCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />}
                  <span className="text-slate-700 dark:text-slate-200">{c.label}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-slate-700 dark:text-slate-200">
              {reply.result?.counts?.errors || 0} errors · {reply.result?.counts?.warnings || 0} warnings · {reply.result?.counts?.informational || 0} notes
            </p>
          )}
          <p className="text-slate-800 dark:text-slate-100">{reply.explanation}</p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">Ran in {reply.ranIn === "agent" ? "Professor Cloud's lab box" : "a one-time lab box"}.</p>
        </div>
      )}
    </section>
  );
};

export default ProfessorSandbox;
