import React from "react";
import { ArrowRight, ShieldAlert } from "lucide-react";
import { useAgentWorkforce } from "../contexts/AgentWorkforceContext";
import { useClearedLabs } from "../lib/missionLocal";
import { labProgress, pickMission, weakestPillarOf } from "../services/missions";
import { triggerHaptic } from "../utils/haptics";
import { rememberLabTab } from "./SandboxLabs";

/** Today's way into the labs: the next open incident, chosen from the learner's weakest pillar. */
export const LabsSpotlight: React.FC<{ onOpen: () => void }> = ({ onOpen }) => {
  const { memory } = useAgentWorkforce();
  const cleared = useClearedLabs();
  const progress = labProgress(cleared);
  const allResolved = progress.incidents.cleared === progress.incidents.total;
  const next = pickMission({ weakestPillar: weakestPillarOf(memory?.pillarScores as any), cleared, kind: allResolved ? "mission" : "incident" });
  const done = cleared.includes(next.id);
  return (
    <button
      type="button"
      onClick={() => {
        triggerHaptic("light");
        rememberLabTab(next.kind === "incident" ? "incidents" : "missions");
        onOpen();
      }}
      className="w-full text-left rounded-3xl bg-slate-950 text-white border border-slate-800 p-5 sm:p-6 flex items-center gap-4 cursor-pointer hover:border-[#FF9900]/70 transition-colors"
    >
      <span className="w-12 h-12 rounded-2xl bg-rose-500/15 text-rose-400 inline-flex items-center justify-center shrink-0">
        <ShieldAlert className="w-6 h-6" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-mono text-xs text-rose-400">{done ? "Cloud Labs" : next.kind === "incident" ? "Open incident" : "Next lab mission"}</span>
        <span className="block font-display text-lg sm:text-xl font-bold tracking-tight">{done ? "Every lab is cleared. Practise any of them again." : next.title}</span>
        {!done && (
          <span className="block text-sm text-slate-300">
            +{next.xp} XP on first clear{next.parBonusXp ? `, +${next.parBonusXp} if fixed in ${next.par} changes` : ""}
          </span>
        )}
      </span>
      <ArrowRight className="w-5 h-5 text-[#FF9900] shrink-0" />
    </button>
  );
};
