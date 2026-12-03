import React from "react";
import Markdown from "react-markdown";
import { ArrowLeftRight, ShieldAlert, Target } from "lucide-react";
import { AnswerSection, ProfessorAnswer, keepLineBreaks } from "../lib/professorAnswer";

const Text: React.FC<{ body: string }> = ({ body }) => (
  <div className="markdown-body break-words">
    <Markdown>{keepLineBreaks(body)}</Markdown>
  </div>
);

const CALLOUTS = {
  tradeoff: { icon: ArrowLeftRight, label: "Trade-off", box: "bg-sky-50 dark:bg-sky-950/40 border-sky-200 dark:border-sky-900", head: "text-sky-800 dark:text-sky-300" },
  trap: { icon: ShieldAlert, label: "Exam trap", box: "bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-800", head: "text-amber-800 dark:text-amber-300" },
  check: { icon: Target, label: "Concept check", box: "bg-slate-50 dark:bg-slate-950/60 border-slate-300 dark:border-slate-700", head: "text-slate-800 dark:text-slate-200" },
};

const Section: React.FC<{ section: AnswerSection }> = ({ section }) => {
  if (section.kind === "text") {
    return (
      <section>
        {section.title && <h4 className="text-sm font-bold text-slate-900 dark:text-white mb-1">{section.title}</h4>}
        {section.body && <Text body={section.body} />}
      </section>
    );
  }
  const c = CALLOUTS[section.kind];
  const Icon = c.icon;
  return (
    <section aria-label={c.label} className={`rounded-xl border p-3 ${c.box}`}>
      <h4 className={`flex items-start gap-1.5 text-xs font-bold mb-1.5 ${c.head}`}>
        <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
        <span>{section.title || c.label}</span>
      </h4>
      {section.body && <Text body={section.body} />}
    </section>
  );
};

/** A tutor reply as separate blocks. The answer choices are drawn by the quiz card under it. */
export const ProfessorReply: React.FC<{ answer: ProfessorAnswer; streaming?: boolean }> = ({ answer, streaming }) => (
  <div className="space-y-3">
    {answer.sections.map((s, i) => (
      <Section key={i} section={s} />
    ))}
    {streaming && <span className="inline-block w-1.5 h-3.5 bg-[#FF9900] animate-pulse align-middle rounded-xs" />}
    {!streaming && answer.citations.length > 0 && (
      <p className="text-[11px] text-slate-500 dark:text-slate-400">Cites knowledge note {answer.citations.join(", ")}</p>
    )}
  </div>
);
