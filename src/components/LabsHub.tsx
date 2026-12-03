import React, { useEffect } from "react";
import { FlaskConical, ShieldAlert, Stethoscope, Target, Zap } from "lucide-react";
import { SandboxLabs } from "./SandboxLabs";
import { LabTour } from "./LabTour";
import { useClearedLabs } from "../lib/missionLocal";
import { labProgress } from "../services/missions";
import { enterFocusMode } from "../lib/focusMode";
import type { ProfessorDrillIntent } from "../types/studyLoop";

interface LabsHubProps {
  user: any;
  onLaunchProfessorDrill: (intent: Omit<ProfessorDrillIntent, "id" | "createdAt">) => void;
}

/** The Labs tab: real sandbox work, with progress counted only from labs the server graded as cleared. */
export const LabsHub: React.FC<LabsHubProps> = ({ user, onLaunchProfessorDrill }) => {
  const p = labProgress(useClearedLabs());
  // Reading a lesson or typing a fix needs the whole screen: ambient agent pop-ups stay quiet in Labs.
  useEffect(() => enterFocusMode(), []);
  const stats = [
    { icon: ShieldAlert, label: "Incidents resolved", value: `${p.incidents.cleared} of ${p.incidents.total}` },
    { icon: Stethoscope, label: "Templates healed", value: `${p.doctor.cleared} of ${p.doctor.total}` },
    { icon: Target, label: "Missions cleared", value: `${p.missions.cleared} of ${p.missions.total}` },
    { icon: Zap, label: "XP still to earn", value: `up to ${p.xpLeft}` },
  ];
  return (
    <div className="space-y-4">
      <header className="rounded-3xl bg-slate-950 text-white border border-slate-800 p-5 sm:p-7 space-y-4">
        <div className="space-y-1.5">
          <p className="font-mono text-xs text-emerald-400 flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-400 motion-safe:animate-pulse" /> real sandbox, graded by fixed checks
          </p>
          <h1 className="font-display text-2xl sm:text-4xl font-bold tracking-tight flex items-center gap-2.5">
            <FlaskConical className="w-6 h-6 sm:w-8 sm:h-8 text-[#FF9900] shrink-0" /> Cloud Labs
          </h1>
          <p className="text-sm text-slate-300 max-w-2xl leading-relaxed">Fix a broken account, build one correctly, or check a policy. You watch your own commands run.</p>
        </div>
        <dl className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {stats.map(({ icon: Icon, label, value }) => (
            <div key={label} className="rounded-2xl bg-white/5 border border-white/10 p-3">
              <dt className="text-[11px] sm:text-xs text-slate-400 flex items-center gap-1.5">
                <Icon className="w-3.5 h-3.5 shrink-0" /> <span className="leading-tight">{label}</span>
              </dt>
              <dd className="mt-1 font-mono text-sm sm:text-xl font-bold tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
        <LabTour />
      </header>
      <SandboxLabs user={user} onLaunchProfessorDrill={onLaunchProfessorDrill} />
    </div>
  );
};

export default LabsHub;
