import React, { useEffect } from "react";
import { ArrowRight, FlaskConical } from "lucide-react";
import { proofFor } from "../data/missToProof";
import { missionKind } from "../data/missions";
import { openTab, requestProof, type MissedQuestion } from "../lib/openRequests";
import { triggerHaptic } from "../utils/haptics";
import { enterFocusMode } from "../lib/focusMode";
import { rememberLabTab } from "./SandboxLabs";

/** Shown under a wrong answer when a lab can show the right one. Renders nothing for any other question. */
export const ProofOffer: React.FC<MissedQuestion & { onOpen?: () => void }> = ({ onOpen, ...missed }) => {
  const found = proofFor(missed.questionKey);
  // A pop-up appears right after a miss and covered this card on phones: keep them quiet while it is shown.
  const shown = Boolean(found);
  useEffect(() => (shown ? enterFocusMode() : undefined), [shown]);
  if (!found) return null;
  const { proof, mission } = found;
  const open = () => {
    triggerHaptic("medium");
    const kind = missionKind(mission);
    rememberLabTab(kind === "incident" ? "incidents" : kind === "doctor" ? "cloudformation" : "missions");
    requestProof(mission.id, missed);
    onOpen?.();
    openTab("labs");
  };
  return (
    <section aria-label="Prove it in a lab" className="w-full text-left rounded-2xl border-2 border-[#FF9900]/60 bg-amber-50 dark:bg-slate-900 p-4 space-y-2">
      <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
        <FlaskConical className="w-4 h-4 text-[#FF9900] shrink-0" /> Prove it in a lab: {mission.title}
      </h3>
      <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">{proof.proves}</p>
      <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">{proof.notCovered} Running it needs sign-in.</p>
      <button type="button" onClick={open} className="min-h-[44px] px-4 rounded-full bg-[#FF9900] text-slate-950 text-sm font-bold inline-flex items-center gap-2 cursor-pointer">
        Open the lab <ArrowRight className="w-4 h-4" />
      </button>
    </section>
  );
};
