import React from "react";
import { ArrowLeft, CheckCircle2, Target } from "lucide-react";
import { openTab, requestQuestion, type MissedQuestion } from "../lib/openRequests";
import { proofFor } from "../data/missToProof";
import { triggerHaptic } from "../utils/haptics";

/** At the top of a lab opened from a missed question: what was missed, and once the lab passes, the way back. */
export const ProofBanner: React.FC<{ missed: MissedQuestion; passed: boolean }> = ({ missed, passed }) => {
  const found = proofFor(missed.questionKey);
  if (!found) return null;
  const back = () => {
    triggerHaptic("medium");
    requestQuestion(missed.questionKey);
    openTab(missed.from);
  };
  return (
    <section
      aria-label="Your missed question"
      className={`rounded-2xl border-2 p-4 space-y-2 ${passed ? "border-emerald-500 bg-emerald-50 dark:bg-emerald-500/10" : "border-[#FF9900]/60 bg-amber-50 dark:bg-amber-500/10"}`}
    >
      <p aria-live="polite" className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
        {passed ? <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" /> : <Target className="w-4 h-4 text-[#FF9900] shrink-0" />}
        {passed ? "Proven by your own run" : "You missed a question. Prove the answer here."}
      </p>
      <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed line-clamp-3">{missed.scenario}</p>
      <p className="text-sm text-slate-800 dark:text-slate-100 leading-relaxed">
        <span className="font-semibold">Right answer:</span> {missed.answer}
      </p>
      <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
        {passed ? found.proof.notCovered : `${found.proof.proves} ${found.proof.notCovered}`}
      </p>
      <button
        type="button"
        onClick={back}
        className={`min-h-[44px] px-4 rounded-full text-sm font-bold inline-flex items-center gap-2 cursor-pointer ${
          passed ? "bg-emerald-600 text-white" : "border border-slate-300 dark:border-slate-600 text-slate-800 dark:text-slate-100"
        }`}
      >
        <ArrowLeft className="w-4 h-4" /> {passed ? "Try the question again" : "Back to the question"}
      </button>
    </section>
  );
};
