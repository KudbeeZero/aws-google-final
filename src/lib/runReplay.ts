// Run replay: which checks each command turned green or red. The states are measured by the sandbox after every
// command; this only compares neighbouring states. Pure.
import type { LiveBoxEvent } from "../components/LiveBox";

export interface ReplayStep {
  command: string;
  ok: boolean;
  output: string[];
  passing: string[];
  turnedGreen: string[];
  turnedRed: string[];
}

export interface Replay {
  before: string[];
  steps: ReplayStep[];
}

interface Raw {
  command: string;
  ok: boolean;
  output: string[];
  passing?: string[];
}

/** Null unless the sandbox recorded a starting state and a state after every command. Nothing is filled in. */
function build(before: string[] | undefined, raw: Raw[]): Replay | null {
  if (!before || !raw.length || raw.some((s) => !s.passing)) return null;
  let last = before;
  const steps = raw.map((s): ReplayStep => {
    const passing = s.passing!;
    const step = { ...s, passing, turnedGreen: passing.filter((id) => !last.includes(id)), turnedRed: last.filter((id) => !passing.includes(id)) };
    last = passing;
    return step;
  });
  return { before, steps };
}

export const scriptLines = (script: string): string[] =>
  script
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith("#"));

/** From the Live Box events of a mission run. `submitted` restores commands that the event list cut short. */
export function replayFromEvents(events: LiveBoxEvent[], submitted = ""): Replay | null {
  const raw: Raw[] = [];
  let before: string[] | undefined;
  let current: Raw | undefined;
  const lines = scriptLines(submitted);
  for (const e of events) {
    if (e.type !== "step") {
      current = undefined;
    } else if (e.passing) {
      const shown = (e.text || "").replace(/^\$ /, "");
      const full = lines[raw.length];
      current = { command: full && full.startsWith(shown.replace(/…$/, "")) ? full : shown, ok: e.ok !== false, output: [], passing: e.passing };
      before = before || e.before;
      raw.push(current);
    } else if (current && e.text) {
      current.output.push(e.text);
    }
  }
  return build(before, raw);
}

/** From the S3 Lab's direct result. */
export function replayFromResult(result: { baseline?: string[]; steps: { command: string; ok: boolean; output: string; passing?: string[] }[] }): Replay | null {
  return build(
    result.baseline,
    result.steps.map((s) => ({ command: s.command, ok: s.ok, output: s.output ? s.output.split(/\r?\n/) : [], passing: s.passing })),
  );
}

/** Where a replay starts: the first command that changed a check, else the first command. */
export const firstTurn = (replay: Replay): number => Math.max(0, replay.steps.findIndex((s) => s.turnedGreen.length || s.turnedRed.length));
