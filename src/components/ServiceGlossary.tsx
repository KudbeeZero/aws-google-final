import React, { useState } from "react";
import { AlertTriangle, ArrowRight, BookOpen, CheckCircle, ChevronDown, FlaskConical, Search, XCircle } from "lucide-react";
import { GLOSSARY, GLOSSARY_CATEGORIES, GlossaryCategory, GlossaryEntry, choicesFor, entryById, searchGlossary } from "../data/glossary";
import { openTab } from "../lib/openRequests";
import { scrollInMain } from "../lib/scrollInMain";
import { triggerHaptic } from "../utils/haptics";
import { rememberLabTab } from "./SandboxLabs";

const CARD = "bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl";
const pill = (on: boolean) =>
  `min-h-[44px] sm:min-h-[36px] px-2 sm:px-3 rounded-xl text-xs font-semibold leading-tight border cursor-pointer transition-colors ${
    on ? "bg-slate-900 dark:bg-[#FF9900] text-white dark:text-slate-950 border-slate-900 dark:border-[#FF9900]" : "bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-[#FF9900]"
  }`;

const Notes: React.FC<{ entry: GlossaryEntry }> = ({ entry }) => (
  <>
    <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 p-3">
      <h5 className="flex items-center gap-1.5 text-xs font-bold text-amber-800 dark:text-amber-300 mb-1">
        <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" /> Exam trap
      </h5>
      <p className="text-sm text-slate-800 dark:text-slate-200 leading-relaxed">{entry.trap}</p>
    </div>
    <div className="rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 p-3">
      <h5 className="flex items-center gap-1.5 text-xs font-bold text-emerald-800 dark:text-emerald-300 mb-1">
        <CheckCircle className="w-4 h-4 shrink-0" aria-hidden="true" /> Remember
      </h5>
      <p className="text-sm text-slate-800 dark:text-slate-200 leading-relaxed">{entry.remember}</p>
    </div>
  </>
);

const Card: React.FC<{ entry: GlossaryEntry; open: boolean; onToggle: () => void; onCompare: (id: string) => void }> = ({ entry, open, onToggle, onCompare }) => (
  <article id={`glossary-${entry.id}`} className={`${CARD} ${open ? "!border-[#FF9900] md:col-span-2" : ""}`}>
    <button type="button" onClick={onToggle} aria-expanded={open} className="w-full text-left p-4 flex items-start gap-3 cursor-pointer">
      <span className="flex-1 min-w-0 space-y-1">
        <span className="flex flex-wrap items-baseline gap-x-2">
          <span className="text-base font-bold text-slate-900 dark:text-white">{entry.term}</span>
          <span className="text-xs font-semibold text-amber-700 dark:text-[#FF9900]">{entry.category}</span>
        </span>
        <span className="block text-xs text-slate-500 dark:text-slate-400">{entry.name}</span>
        <span className="block text-sm text-slate-700 dark:text-slate-300 leading-relaxed">{entry.what}</span>
      </span>
      <ChevronDown className={`w-5 h-5 text-slate-400 shrink-0 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden="true" />
    </button>
    {open && (
      <div className="px-4 pb-4 space-y-3">
        <Notes entry={entry} />
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">Often confused with</span>
          {entry.compare.map((id) => (
            <button key={id} type="button" onClick={() => onCompare(id)} className={pill(false)}>
              {entryById(id)?.term}
            </button>
          ))}
        </div>
        {entry.lab && (
          <button
            type="button"
            onClick={() => {
              triggerHaptic("medium");
              rememberLabTab(entry.lab!.tab);
              openTab("labs");
            }}
            className="min-h-[44px] px-4 rounded-full bg-[#FF9900] text-slate-950 text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
          >
            <FlaskConical className="w-4 h-4" aria-hidden="true" /> {entry.lab.label}
          </button>
        )}
      </div>
    )}
  </article>
);

interface Round {
  answer: GlossaryEntry;
  choices: GlossaryEntry[];
  picked?: string;
}

/** "Which service is this?" from the entries in the chosen category. Practice only: it changes no score or XP. */
const SelfTest: React.FC<{ pool: GlossaryEntry[] }> = ({ pool }) => {
  const draw = (last?: string): Round => {
    const from = pool.length > 1 ? pool.filter((g) => g.id !== last) : pool;
    const answer = from[Math.floor(Math.random() * from.length)];
    return { answer, choices: choicesFor(answer) };
  };
  const [round, setRound] = useState<Round>(() => draw());
  const [score, setScore] = useState({ right: 0, seen: 0 });
  const done = round.picked !== undefined;
  const right = round.picked === round.answer.id;
  return (
    <section aria-label="Test me" className={`${CARD} p-4 sm:p-5 space-y-3`}>
      <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
        Which service is this? {score.seen > 0 && `${score.right} of ${score.seen} right`}
      </p>
      <p className="text-base font-semibold text-slate-900 dark:text-white leading-relaxed">{round.answer.what}</p>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {round.choices.map((c) => {
          const isAnswer = done && c.id === round.answer.id;
          const isMiss = done && c.id === round.picked && !right;
          return (
            <button
              key={c.id}
              type="button"
              data-choice={c.id}
              disabled={done}
              onClick={() => {
                triggerHaptic("light");
                setRound({ ...round, picked: c.id });
                setScore((s) => ({ right: s.right + (c.id === round.answer.id ? 1 : 0), seen: s.seen + 1 }));
              }}
              className={`min-h-[48px] px-3.5 rounded-xl border-2 text-sm font-semibold text-left flex items-center justify-between gap-2 ${
                isAnswer
                  ? "border-emerald-500 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-900 dark:text-emerald-100"
                  : isMiss
                    ? "border-rose-500 bg-rose-50 dark:bg-rose-950/60 text-rose-900 dark:text-rose-100"
                    : `border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-200 ${done ? "opacity-60" : "hover:border-[#FF9900] cursor-pointer"}`
              }`}
            >
              {c.term}
              {isAnswer && <CheckCircle className="w-5 h-5 text-emerald-500 shrink-0" aria-hidden="true" />}
              {isMiss && <XCircle className="w-5 h-5 text-rose-500 shrink-0" aria-hidden="true" />}
            </button>
          );
        })}
      </div>
      {done && (
        <div className="space-y-3">
          <p role="status" className="text-sm font-bold text-slate-900 dark:text-white">
            {right ? "Correct." : `It is ${round.answer.term}.`}
          </p>
          <Notes entry={round.answer} />
          <button type="button" onClick={() => setRound(draw(round.answer.id))} className="min-h-[44px] w-full sm:w-auto px-5 rounded-xl bg-slate-900 dark:bg-[#FF9900] text-white dark:text-slate-950 text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer">
            Next service <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      )}
    </section>
  );
};

export const ServiceGlossary: React.FC = () => {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<GlossaryCategory | "All">("All");
  const [openId, setOpenId] = useState<string | null>(null);
  const [testing, setTesting] = useState(false);
  const found = searchGlossary(query, category);

  const compare = (id: string) => {
    triggerHaptic("light");
    setQuery("");
    setCategory("All");
    setOpenId(id);
    // Bring the other card into view once the list has redrawn.
    setTimeout(() => scrollInMain(document.getElementById(`glossary-${id}`)), 60);
  };

  return (
    <div className="space-y-3">
      <div className={`${CARD} p-4 sm:p-5 space-y-3`}>
        <div className="flex items-start gap-2.5">
          <BookOpen className="w-5 h-5 text-[#FF9900] shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">Service Glossary</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">{GLOSSARY.length} CLF-C02 services: what each does, its exam trap and what it gets confused with.</p>
          </div>
        </div>
        <div role="group" aria-label="Glossary mode" className="grid grid-cols-2 gap-1.5 sm:flex">
          <button type="button" aria-pressed={!testing} onClick={() => setTesting(false)} className={pill(!testing)}>Look up</button>
          <button type="button" aria-pressed={testing} onClick={() => setTesting(true)} className={pill(testing)}>Test me</button>
        </div>
        {!testing && (
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
            <input
              type="search"
              aria-label="Search services"
              placeholder="Search, for example S3 or firewall"
              value={query}
              onChange={(ev) => setQuery(ev.target.value)}
              className="w-full min-w-0 min-h-[44px] pl-10 pr-3 rounded-xl text-base sm:text-sm bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-[#FF9900]"
            />
          </div>
        )}
        <div role="group" aria-label="Service categories" className="grid grid-cols-3 gap-1.5 sm:flex sm:flex-wrap">
          {(["All", ...GLOSSARY_CATEGORIES] as const).map((c) => (
            <button key={c} type="button" aria-pressed={category === c} onClick={() => setCategory(c)} className={pill(category === c)}>
              {c}
            </button>
          ))}
        </div>
      </div>

      {testing ? (
        <SelfTest key={category} pool={searchGlossary("", category)} />
      ) : found.length === 0 ? (
        <p className={`${CARD} p-6 text-center text-sm text-slate-500 dark:text-slate-400`}>No service matches "{query}" here. Try another word or the All category.</p>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 items-start">
          {found.map((g) => (
            <Card key={g.id} entry={g} open={openId === g.id} onToggle={() => setOpenId(openId === g.id ? null : g.id)} onCompare={compare} />
          ))}
        </div>
      )}
    </div>
  );
};
