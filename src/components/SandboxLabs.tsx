import React, { Suspense, useState } from "react";
import { Database, KeyRound, ShieldAlert, Stethoscope, Target } from "lucide-react";
import { TemplateDoctor } from "./TemplateDoctor";
import { S3Lab } from "./S3Lab";
import { Skeleton } from "./Skeleton";
import { triggerHaptic } from "../utils/haptics";
import { ProCard } from "./ProCard";
import type { ProfessorDrillIntent } from "../types/studyLoop";

const ProfessorMissions = React.lazy(() => import("./ProfessorMissions"));
const TemplateDoctorPro = React.lazy(() => import("./TemplateDoctorPro"));

type LabId = "incidents" | "missions" | "s3" | "iam" | "cloudformation";

const LABS: { id: LabId; label: string; icon: React.ElementType }[] = [
  { id: "cloudformation", label: "Template Doctor", icon: Stethoscope },
  { id: "incidents", label: "Incidents", icon: ShieldAlert },
  { id: "missions", label: "Missions", icon: Target },
  { id: "s3", label: "S3 Lab", icon: Database },
  { id: "iam", label: "IAM Linter", icon: KeyRound },
];

const LAB_KEY = "aws_sandbox_lab_tab_v1";

/** Which lab the Labs tab opens on next (per-viewer convenience only). */
export const rememberLabTab = (id: LabId) => {
  try {
    localStorage.setItem(LAB_KEY, id);
  } catch {
    /* per-viewer convenience only */
  }
};

interface SandboxLabsProps {
  user: any;
  onLaunchProfessorDrill: (intent: Omit<ProfessorDrillIntent, "id" | "createdAt">) => void;
}

/** Hands-on labs that run in isolated Upstash Box sandboxes. */
export const SandboxLabs: React.FC<SandboxLabsProps> = ({ user, onLaunchProfessorDrill }) => {
  const [lab, setLab] = useState<LabId>(() => {
    try {
      const saved = localStorage.getItem(LAB_KEY) as LabId | null;
      return saved && LABS.some((l) => l.id === saved) ? saved : "incidents";
    } catch {
      return "incidents";
    }
  });

  const pick = (id: LabId) => {
    triggerHaptic("light");
    setLab(id);
    rememberLabTab(id);
  };

  return (
    <div className="space-y-4">
      <ProCard variant="banner" signedIn={Boolean(user?.uid) && !user?.isAnonymous} />
      <div role="tablist" aria-label="Sandbox labs" className="grid grid-cols-2 sm:grid-cols-5 gap-1 p-1 rounded-2xl bg-slate-100 dark:bg-slate-800/70">
        {LABS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={lab === id}
            onClick={() => pick(id)}
            className={`min-h-[44px] rounded-xl px-2 text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
              lab === id
                ? "bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-xs"
                : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
            }`}
          >
            <Icon className="w-4 h-4 shrink-0" />
            <span className="truncate">{label}</span>
          </button>
        ))}
      </div>
      {lab === "missions" || lab === "incidents" ? (
        <Suspense fallback={<Skeleton className="h-96 w-full rounded-3xl" />}>
          <ProfessorMissions
            key={lab}
            kind={lab === "incidents" ? "incident" : "mission"}
            onAskTutor={(prompt) =>
              onLaunchProfessorDrill({ sourceTab: "mission", topic: "Professor Cloud Mission", preferredMode: "socratic", summonAgent: "professor", prompt })
            }
          />
        </Suspense>
      ) : lab === "s3" ? (
        <S3Lab user={user} onLaunchProfessorDrill={onLaunchProfessorDrill} />
      ) : lab === "iam" ? (
        <TemplateDoctor user={user} onLaunchProfessorDrill={onLaunchProfessorDrill} />
      ) : (
        <Suspense fallback={<Skeleton className="h-96 w-full rounded-3xl" />}>
          <TemplateDoctorPro user={user} onLaunchProfessorDrill={onLaunchProfessorDrill} />
        </Suspense>
      )}
    </div>
  );
};
