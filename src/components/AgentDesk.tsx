import React, { useEffect, useState } from "react";
import { Check, Copy, Layers, Loader2, Send, Trash2 } from "lucide-react";
import { WORKFORCE_AGENTS } from "../types/workforce";
import { triggerHaptic } from "../utils/haptics";

// Ask one of the agents a question and keep the answers. Notes live in this browser only.

interface DeskAgent {
  /** Kept from earlier versions so saved notes stay attached to their agent. */
  id: string;
  name: string;
  role: string;
  badge: string;
}

const AGENTS: DeskAgent[] = [
  { id: "ag-1", name: "Archie", role: WORKFORCE_AGENTS.archie.role, badge: "Architecture" },
  { id: "ag-2", name: "Guardian", role: WORKFORCE_AGENTS.guardian.role, badge: "Security" },
  { id: "ag-3", name: "PennyWise", role: WORKFORCE_AGENTS.pennywise.role, badge: "FinOps" },
  { id: "ag-4", name: "TrapMaster", role: WORKFORCE_AGENTS.trapmaster.role, badge: "Exam Traps" },
  { id: "ag-5", name: "Alex", role: "Peer Learning & Socratic Mentor", badge: "Peer Study" },
  { id: "ag-6", name: "OpsPulse", role: WORKFORCE_AGENTS.opspulse.role, badge: "Ops Excellence" },
  { id: "ag-7", name: "EcoScale", role: WORKFORCE_AGENTS.ecoscale.role, badge: "Perf & Green" },
];

export interface AgentNote {
  id: string;
  agentId: string;
  agentName: string;
  title: string;
  category: string;
  content: string;
  timestamp: string;
}

const NOTES_KEY = "aws_agent_notes_v1";
/** Sample notes that older versions planted for every learner. */
const SEEDED_NOTES = new Set(["note-1", "note-2", "note-3"]);

const readNotes = (): AgentNote[] => {
  try {
    const saved = JSON.parse(localStorage.getItem(NOTES_KEY) || "[]");
    return Array.isArray(saved) ? saved.filter((n) => n && typeof n.content === "string" && !SEEDED_NOTES.has(n.id)) : [];
  } catch {
    return [];
  }
};

const TEMPLATES = [
  { label: "Serverless design", agent: "ag-1", text: "Design a highly available serverless online shop with AWS Lambda and DynamoDB." },
  { label: "IAM check", agent: "ag-2", text: "Explain IAM roles versus access keys, and least privilege." },
  { label: "Cost comparison", agent: "ag-3", text: "Compare EC2 Spot Instances with Savings Plans." },
];

const card = "rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-5 sm:p-6 shadow-xs space-y-4";
const chip = "min-h-[44px] px-3 rounded-xl text-xs font-semibold cursor-pointer border transition-colors";
const chipOff = "border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800";
const chipOn = "border-transparent bg-slate-900 dark:bg-white text-white dark:text-slate-950";

/** One answer from the shared agent endpoint. Throws when there is no real model answer. */
async function askAgent(agentName: string, agentRole: string, query: string, contextCategory: string): Promise<string> {
  const res = await fetch("/api/gemini/agent-insight", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ agentName, agentRole, query, contextCategory }),
  }).catch(() => null);
  if (!res) throw new Error("The server could not be reached.");
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(data?.error || "The agent could not answer.");
  if (!data?.isRealAi || !data.content) throw new Error("AI is not available on this server right now. Nothing was saved.");
  return String(data.content);
}

export const AgentDesk: React.FC = () => {
  const [agent, setAgent] = useState<DeskAgent>(AGENTS[0]);
  const [prompt, setPrompt] = useState("");
  const [busy, setBusy] = useState<"ask" | "sheet" | null>(null);
  const [error, setError] = useState("");
  const [notes, setNotes] = useState<AgentNote[]>(readNotes);
  const [sheet, setSheet] = useState("");
  const [copied, setCopied] = useState("");

  useEffect(() => {
    try {
      localStorage.setItem(NOTES_KEY, JSON.stringify(notes.slice(0, 50)));
    } catch {
      /* storage unavailable */
    }
  }, [notes]);

  const run = async (what: "ask" | "sheet") => {
    if (busy) return;
    triggerHaptic("medium");
    setBusy(what);
    setError("");
    try {
      if (what === "ask") {
        const query = prompt.trim();
        if (!query) return;
        const content = await askAgent(agent.name, agent.role, query, agent.badge);
        setNotes((prev) => [
          { id: `note-${Date.now()}`, agentId: agent.id, agentName: agent.name, title: query.length > 60 ? `${query.slice(0, 60)}…` : query, category: agent.badge, content, timestamp: new Date().toLocaleDateString() },
          ...prev,
        ]);
        setPrompt("");
      } else {
        const top = notes.slice(0, 5).map((n) => `[${n.category}] ${n.title}: ${n.content}`).join("\n\n").slice(0, 1400);
        setSheet(await askAgent("Chief Architect", "Knowledge Synthesizer", `Turn these notes into a short AWS exam cheat sheet:\n\n${top}`, "Exam Review"));
      }
    } catch (err: any) {
      setError(err?.message || "The agent could not answer.");
    } finally {
      setBusy(null);
    }
  };

  const copy = (note: AgentNote) => {
    void navigator.clipboard
      ?.writeText(`${note.title}\nBy ${note.agentName}\n\n${note.content}`)
      .then(() => {
        setCopied(note.id);
        setTimeout(() => setCopied(""), 2000);
      })
      .catch(() => setError("Copying is not allowed in this browser."));
  };

  return (
    <div className="space-y-4">
      <section aria-label="Ask an agent" className={card}>
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">Ask an agent</h2>
          <p className="text-sm text-slate-600 dark:text-slate-300">Your question goes to Google Gemini. Do not include secrets or personal data.</p>
        </div>
        <div role="radiogroup" aria-label="Agent" className="flex flex-wrap gap-1.5">
          {AGENTS.map((a) => (
            <button key={a.id} type="button" role="radio" aria-checked={agent.id === a.id} onClick={() => setAgent(a)} className={`${chip} ${agent.id === a.id ? chipOn : chipOff}`}>
              {a.name}
            </button>
          ))}
        </div>
        <p className="text-xs text-slate-500 dark:text-slate-400">{agent.role}</p>
        <textarea
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          maxLength={1400}
          aria-label={`Question for ${agent.name}`}
          placeholder={`Ask ${agent.name} a question`}
          className="w-full min-h-[96px] rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3 text-base sm:text-sm text-slate-900 dark:text-slate-100"
        />
        <div className="flex flex-wrap gap-1.5">
          {TEMPLATES.map((t) => (
            <button
              key={t.label}
              type="button"
              className={`${chip} ${chipOff}`}
              onClick={() => {
                setAgent(AGENTS.find((a) => a.id === t.agent)!);
                setPrompt(t.text);
              }}
            >
              {t.label}
            </button>
          ))}
        </div>
        <button type="button" onClick={() => run("ask")} disabled={!prompt.trim() || busy !== null} className="min-h-[48px] w-full sm:w-auto px-5 rounded-2xl bg-[#FF9900] hover:bg-amber-500 text-slate-950 font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed">
          {busy === "ask" ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />} {busy === "ask" ? "Asking…" : `Ask ${agent.name}`}
        </button>
        {error && (
          <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">
            {error}
          </p>
        )}
      </section>

      {notes.length > 0 && (
        <section aria-label="Saved notes" className={card}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">Saved notes ({notes.length})</h2>
            <button type="button" onClick={() => run("sheet")} disabled={busy !== null} className={`${chip} ${chipOff} inline-flex items-center gap-2 disabled:opacity-50`}>
              {busy === "sheet" ? <Loader2 className="w-4 h-4 animate-spin" /> : <Layers className="w-4 h-4" />} Make a cheat sheet
            </button>
          </div>
          {sheet && (
            <div className="rounded-2xl bg-slate-950 text-slate-100 p-4 space-y-2">
              <p className="font-mono text-xs text-[#FF9900]">AI cheat sheet from your newest notes. Check it against AWS docs.</p>
              <pre className="text-xs font-mono whitespace-pre-wrap break-words">{sheet}</pre>
              <button type="button" className="min-h-[44px] text-xs font-semibold underline cursor-pointer" onClick={() => setSheet("")}>
                Close
              </button>
            </div>
          )}
          <ul className="space-y-3">
            {notes.map((note) => (
              <li key={note.id} className="rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-slate-900 dark:text-white break-words">{note.title}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {note.agentName} · {note.timestamp}
                    </p>
                  </div>
                  <div className="flex shrink-0">
                    <button type="button" aria-label="Copy note" onClick={() => copy(note)} className="w-11 h-11 inline-flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer">
                      {copied === note.id ? <Check className="w-4 h-4 text-emerald-500" /> : <Copy className="w-4 h-4" />}
                    </button>
                    <button type="button" aria-label="Delete note" onClick={() => setNotes((prev) => prev.filter((n) => n.id !== note.id))} className="w-11 h-11 inline-flex items-center justify-center rounded-xl text-slate-500 hover:text-rose-600 hover:bg-rose-500/10 cursor-pointer">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
                <p className="text-sm text-slate-700 dark:text-slate-200 whitespace-pre-line break-words">{note.content}</p>
                <div className="flex flex-wrap gap-1.5">
                  {AGENTS.slice(1, 4)
                    .filter((a) => a.id !== note.agentId)
                    .map((a) => (
                      <button
                        key={a.id}
                        type="button"
                        className={`${chip} ${chipOff}`}
                        onClick={() => {
                          setAgent(a);
                          setPrompt(`Review ${note.agentName}'s note "${note.title}" from a ${a.badge} point of view and suggest what to add.`);
                          document.querySelector('[aria-label="Ask an agent"]')?.scrollIntoView({ block: "start" });
                        }}
                      >
                        Ask {a.name} to review
                      </button>
                    ))}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
};
