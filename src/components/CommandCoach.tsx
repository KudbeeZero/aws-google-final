import React, { useState } from "react";
import { Blocks, Plus } from "lucide-react";
import { COMMAND_BLOCKS, appendLine, blockReady, cleanBlank, explainScript, type CommandEffect } from "../lib/commandCoach";
import { triggerHaptic } from "../utils/haptics";

const EFFECT: Record<Exclude<CommandEffect, "comment">, { label: string; tone: string }> = {
  looks: { label: "Looks", tone: "bg-sky-100 text-sky-800 dark:bg-sky-500/20 dark:text-sky-200" },
  changes: { label: "Changes", tone: "bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-200" },
  removes: { label: "Removes", tone: "bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-200" },
  unknown: { label: "Unknown", tone: "bg-slate-200 text-slate-800 dark:bg-slate-700 dark:text-slate-100" },
};

const GROUPS = ["Look", "Fix and build", "Remove"] as const;
const chip = "min-h-[44px] px-3 rounded-xl border text-xs font-semibold cursor-pointer";
const chipOff = "border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800";
const chipOn = "border-transparent bg-slate-900 dark:bg-white text-white dark:text-slate-950";

/** Tap a block, fill its blanks, add the line. The learner still chooses which commands solve the task. */
const Builder: React.FC<{ bucket: string; script: string; onChange: (script: string) => void }> = ({ bucket, script, onChange }) => {
  const [open, setOpen] = useState(false);
  const [blockId, setBlockId] = useState("");
  const [values, setValues] = useState<Record<string, string>>({});
  const [added, setAdded] = useState("");
  const block = COMMAND_BLOCKS.find((b) => b.id === blockId);

  const add = (line: string) => {
    triggerHaptic("light");
    onChange(appendLine(script, line));
    setAdded(line);
    setBlockId("");
    setValues({});
  };

  return (
    <div className="space-y-3">
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className={`${chip} ${chipOff} inline-flex items-center gap-2`}>
        <Blocks className="w-4 h-4 text-[#FF9900]" /> {open ? "Close command blocks" : "Tap to build a command"}
      </button>
      {open && (
        <div role="group" aria-label="Command blocks" className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 space-y-3">
          <p className="text-xs text-slate-600 dark:text-slate-300">
            Blocks are filled in for the bucket <code className="font-mono font-semibold">{bucket}</code>. Not every block helps with this task.
          </p>
          {GROUPS.map((g) => (
            <div key={g} className="space-y-1.5">
              <p className="font-mono text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">{g}</p>
              <div className="flex flex-wrap gap-1.5">
                {COMMAND_BLOCKS.filter((b) => b.group === g).map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    aria-pressed={b.blanks.length ? blockId === b.id : undefined}
                    onClick={() => {
                      if (!b.blanks.length) return add(b.build(bucket, {}));
                      setBlockId(blockId === b.id ? "" : b.id);
                      setValues({});
                    }}
                    className={`${chip} ${blockId === b.id ? chipOn : chipOff}`}
                  >
                    {b.label}
                  </button>
                ))}
              </div>
              {block && block.group === g && (
                <div className="rounded-xl border border-[#FF9900]/50 bg-white dark:bg-slate-900 p-3 space-y-3">
                  {block.blanks.map((blank) => (
                    <div key={blank.id} className="space-y-1.5">
                      <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">{blank.label}</p>
                      {blank.options ? (
                        <div role="radiogroup" aria-label={blank.label} className="flex flex-wrap gap-1.5">
                          {blank.options.map((o) => (
                            <button key={o} type="button" role="radio" aria-checked={values[blank.id] === o} onClick={() => setValues((v) => ({ ...v, [blank.id]: o }))} className={`${chip} font-mono ${values[blank.id] === o ? chipOn : chipOff}`}>
                              {o}
                            </button>
                          ))}
                        </div>
                      ) : (
                        <input
                          value={values[blank.id] || ""}
                          onChange={(e) => setValues((v) => ({ ...v, [blank.id]: cleanBlank(e.target.value) }))}
                          aria-label={blank.label}
                          autoCapitalize="off"
                          autoCorrect="off"
                          spellCheck={false}
                          className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 font-mono text-base sm:text-sm text-slate-900 dark:text-slate-100"
                        />
                      )}
                    </div>
                  ))}
                  <button
                    type="button"
                    disabled={!blockReady(block, values)}
                    onClick={() => add(block.build(bucket, values))}
                    className="min-h-[44px] px-4 rounded-xl bg-[#FF9900] text-slate-950 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <Plus className="w-4 h-4" /> Add this line
                  </button>
                </div>
              )}
            </div>
          ))}
          <p aria-live="polite" className="text-xs text-emerald-700 dark:text-emerald-300 break-all">
            {added && `Added: ${added}`}
          </p>
        </div>
      )}
    </div>
  );
};

/** Under an S3 lab editor: what each line will do, in plain words, and blocks to build lines by tapping. */
export const CommandCoach: React.FC<{ script: string; bucket?: string; onChange: (script: string) => void }> = ({ script, bucket, onChange }) => {
  const lines = explainScript(script);
  return (
    <div className="space-y-3">
      {bucket && <Builder bucket={bucket} script={script} onChange={onChange} />}
      {lines.length > 0 && (
        <section aria-label="What your commands do" className="rounded-2xl border border-slate-200 dark:border-slate-800 p-3 space-y-2">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">What your commands do</h3>
          <ol className="space-y-2">
            {lines.map((e, i) => {
              const effect = EFFECT[e.effect as keyof typeof EFFECT];
              return (
                <li key={`${i}-${e.line}`} className="space-y-0.5">
                  <p className="flex items-start gap-2 text-sm text-slate-700 dark:text-slate-200">
                    <span className={`shrink-0 mt-0.5 px-1.5 rounded-md font-mono text-[11px] font-bold ${effect.tone}`}>{effect.label}</span>
                    <span className="min-w-0 break-words">{e.text}</span>
                  </p>
                  {e.warning && <p className="text-xs font-semibold text-rose-700 dark:text-rose-300">Careful: {e.warning}</p>}
                  <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400 truncate" title={e.line}>
                    {e.line}
                  </p>
                </li>
              );
            })}
          </ol>
        </section>
      )}
    </div>
  );
};
