import React, { useEffect, useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, Lightbulb, Loader2, ShieldCheck, Wand2, XCircle } from "lucide-react";
import { auth } from "../lib/firebase";
import { triggerHaptic } from "../utils/haptics";
import { collapseDiff, lineDiff } from "../lib/lineDiff";

/** The server sends the first group for a proven fix and `reasons` otherwise. */
interface Fix {
  proven: boolean;
  attempts: number;
  template: string;
  original: string;
  fixed: string[];
  added: string[];
  deletes: string[];
  provider: string;
  reasons: string[];
}

interface Props {
  template: string;
  providers: string[];
  onUse: (template: string) => void;
}

const secondary = "min-h-[48px] px-5 rounded-2xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold text-sm inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed";
const LINE = { same: "text-slate-400", add: "bg-emerald-500/15 text-emerald-200", remove: "bg-rose-500/15 text-rose-200", skip: "text-slate-500 italic" };
const MARK = { same: " ", add: "+", remove: "-", skip: " " };

/** AI help for the checkup. The server only returns a fix that a fresh sandbox checkup has proven. */
export const DoctorAi: React.FC<Props> = ({ template, providers, onUse }) => {
  const [busy, setBusy] = useState<"fix" | "hint" | null>(null);
  const [fix, setFix] = useState<Fix | null>(null);
  const [hints, setHints] = useState<{ tier: number; hint: string; provider: string }[]>([]);
  const [error, setError] = useState("");
  const current = useRef(template);

  // An answer belongs to the exact template it was asked about.
  useEffect(() => {
    current.current = template;
    setFix(null);
    setHints([]);
    setError("");
  }, [template]);

  const ask = async (what: "fix" | "hint") => {
    if (busy) return;
    triggerHaptic("medium");
    setBusy(what);
    setError("");
    const asked = template;
    try {
      const token = await auth.currentUser?.getIdToken().catch(() => null);
      if (!token) throw new Error("Sign in to use AI help.");
      const res = await fetch(what === "fix" ? "/api/labs/template-fix" : "/api/labs/template-hint", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify(what === "fix" ? { template: asked } : { template: asked, tier: hints.length + 1 }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.message || data?.error || `AI help returned an error (${res.status}).`);
      if (current.current !== asked) return;
      if (what === "fix") setFix({ ...data, original: asked });
      else setHints((h) => [...h, data]);
    } catch (err: any) {
      if (current.current === asked) setError(err?.message || "AI help is unavailable. Please try again.");
    } finally {
      setBusy(null);
    }
  };

  return (
    <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-5 sm:p-7 space-y-4 shadow-xs" aria-label="AI help">
      <h3 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
        <ShieldCheck className="w-5 h-5 text-[#FF9900] shrink-0" /> AI proposes, the sandbox proves
      </h3>
      <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
        Pressing a button below sends your template and the check results to {providers.join(" or ")}. Do not include secrets or personal data. AI never grades your work or awards XP.
      </p>
      <div className="flex flex-col sm:flex-row gap-2">
        <button type="button" onClick={() => ask("hint")} disabled={Boolean(busy) || hints.length >= 3} className={secondary}>
          {busy === "hint" ? <Loader2 className="w-4 h-4 animate-spin" /> : <Lightbulb className="w-4 h-4" />}
          {hints.length === 0 ? "Get a hint" : hints.length >= 3 ? "All 3 hints shown" : `Stronger hint (${hints.length + 1} of 3)`}
        </button>
        <button type="button" onClick={() => ask("fix")} disabled={Boolean(busy)} className={secondary}>
          {busy === "fix" ? <Loader2 className="w-4 h-4 animate-spin" /> : <Wand2 className="w-4 h-4" />}
          {busy === "fix" ? "Proposing and proving..." : "Fix it with AI"}
        </button>
      </div>
      {busy === "fix" && (
        <p className="text-xs text-slate-500 dark:text-slate-400" aria-live="polite">
          A proposal is only shown after a fresh sandbox checks it. This can take a minute or two.
        </p>
      )}
      {error && (
        <p role="alert" className="flex items-start gap-3 rounded-2xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/10 p-4 text-sm text-rose-800 dark:text-rose-200">
          <AlertTriangle className="w-5 h-5 shrink-0" /> {error}
        </p>
      )}
      {hints.length > 0 && (
        <ol className="space-y-2" aria-live="polite">
          {hints.map((h) => (
            <li key={h.tier} className="rounded-2xl border border-slate-200 dark:border-slate-800 p-3.5 text-sm text-slate-800 dark:text-slate-100 break-words">
              <span className="block text-xs text-slate-500 dark:text-slate-400">Hint {h.tier} from {h.provider}. AI text, not checked by the sandbox.</span>
              {h.hint}
            </li>
          ))}
        </ol>
      )}
      {fix && !fix.proven && (
        <div role="status" className="space-y-2 text-sm text-slate-700 dark:text-slate-200">
          <p className="flex items-start gap-2 font-semibold text-slate-900 dark:text-white">
            <XCircle className="w-4 h-4 mt-0.5 shrink-0 text-rose-500" /> No fix passed the sandbox after {fix.attempts} attempts, so none is shown.
          </p>
          <ul className="list-disc pl-5 space-y-1">{fix.reasons.map((r, i) => <li key={i} className="break-words">{r}</li>)}</ul>
        </div>
      )}
      {fix && fix.proven && (
        <div role="status" className="space-y-3">
          <p className="flex items-start gap-2 text-sm font-semibold text-slate-900 dark:text-white">
            <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0 text-emerald-500" />
            <span>Proven in the sandbox: no cfn-lint errors and the decided checks pass. Proposed by {fix.provider}, attempt {fix.attempts}.</span>
          </p>
          <ul className="space-y-1 text-sm text-slate-700 dark:text-slate-200">{fix.fixed.map((f) => <li key={f} className="break-words">Fixed: {f}</li>)}</ul>
          {fix.added.length > 0 && <p className="text-sm text-amber-700 dark:text-amber-300 break-words">It also adds: {fix.added.join(", ")}</p>}
          {fix.deletes?.length > 0 && (
            <div className="rounded-2xl border border-rose-300 dark:border-rose-500/40 bg-rose-50 dark:bg-rose-500/10 p-3.5 text-sm text-rose-800 dark:text-rose-200 space-y-1">
              <p className="flex items-start gap-2 font-semibold">
                <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" /> This fix deletes data on a schedule
              </p>
              <ul className="list-disc pl-5">{fix.deletes.map((d) => <li key={d} className="break-words">{d}</li>)}</ul>
              <p>Passing the checks does not mean you can afford to lose it.</p>
            </div>
          )}
          <p className="text-sm text-slate-600 dark:text-slate-300">The sandbox cannot tell whether the template still does what you intended. Read the changes before using them.</p>
          <pre aria-label="Proposed changes" tabIndex={0} className="max-h-96 overflow-auto rounded-2xl bg-slate-950 p-3 font-mono text-xs leading-relaxed">
            {collapseDiff(lineDiff(fix.original, fix.template)).map((l, i) => (
              <span key={i} className={`block w-max min-w-full px-1 ${LINE[l.kind]}`}>{MARK[l.kind]} {l.text}</span>
            ))}
          </pre>
          <button type="button" onClick={() => onUse(fix.template)} className={secondary}>Put this template in the editor</button>
        </div>
      )}
    </section>
  );
};

export default DoctorAi;
