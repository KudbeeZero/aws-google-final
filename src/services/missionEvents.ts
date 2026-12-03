// Live Box: a short, capped list of events per mission attempt, so the learner can watch the sandbox work.
// Events only REPORT what the grader did; they never decide anything. With Redis the list is shared by every
// server instance (a QStash job may grade on another instance than the one the learner polls); without Redis
// it lives in this process.
import { appendToList, isRedisRateStoreConfigured, readList } from "./rateStore";

export type MissionEventType =
  | "queued"
  | "box_ready"
  | "running"
  | "step"
  | "check"
  | "grading"
  | "explaining"
  | "done"
  | "failed";

export interface MissionEvent {
  seq: number;
  at: number; // ms since epoch
  type: MissionEventType;
  text?: string; // a command, a status line or output (already cleaned)
  ok?: boolean; // for step and check
  id?: string; // check id
  passing?: string[]; // on a command step: check ids that passed right after it
  before?: string[]; // on the first command step: check ids that passed before it
}

const cleanIds = (ids: unknown[]) => ids.slice(0, 12).map((i) => cleanLine(i).slice(0, 64));

export const MAX_EVENTS = 200;
export const EVENT_TTL_MS = 10 * 60_000;
export const MAX_LINE_CHARS = 160;
export const MAX_OUTPUT_LINES = 6; // per step, so one noisy command cannot fill the list

// eslint-disable-next-line no-control-regex
const ANSI = /\u001b\[[0-9;?]*[ -/]*[@-~]|\u001b[@-_]/g;
// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u0008\u000b-\u001f\u007f]/g;

/** Box output is untrusted text: strip escape codes and control characters, cap length. Shown as plain text only. */
export function cleanLine(raw: unknown): string {
  const text = String(raw ?? "").replace(ANSI, "").replace(CONTROL, "").replace(/\s+$/, "");
  return text.length > MAX_LINE_CHARS ? `${text.slice(0, MAX_LINE_CHARS - 1)}…` : text;
}

/** The first non-empty lines of a command's output, cleaned, at most MAX_OUTPUT_LINES (+ a "more" marker). */
export function outputLines(raw: unknown): string[] {
  const lines = String(raw ?? "")
    .split(/\r?\n/)
    .map(cleanLine)
    .filter((l) => l.trim());
  if (lines.length <= MAX_OUTPUT_LINES) return lines;
  return [...lines.slice(0, MAX_OUTPUT_LINES), `… ${lines.length - MAX_OUTPUT_LINES} more lines`];
}

// ---------------------------------------------------------------- storage

export interface EventStore {
  append(attemptId: string, value: string): Promise<number | null>;
  read(attemptId: string, from: number): Promise<string[] | null>;
}

const keyFor = (attemptId: string) => `mission:ev:${attemptId}`;

/** In-process store: used without Redis, and as a fallback if Redis is unreachable. */
export function memoryStore(now: () => number = Date.now): EventStore {
  const lists = new Map<string, { items: string[]; expires: number }>();
  const sweep = () => {
    const t = now();
    for (const [k, v] of lists) if (v.expires < t) lists.delete(k);
  };
  return {
    async append(attemptId, value) {
      sweep();
      const entry = lists.get(attemptId) ?? { items: [], expires: 0 };
      if (entry.items.length >= MAX_EVENTS) return -1;
      entry.items.push(value);
      entry.expires = now() + EVENT_TTL_MS;
      lists.set(attemptId, entry);
      return entry.items.length - 1;
    },
    async read(attemptId, from) {
      sweep();
      return (lists.get(attemptId)?.items ?? []).slice(Math.max(0, from));
    },
  };
}

const memory = memoryStore();
const redisStore: EventStore = {
  append: (id, v) => appendToList(keyFor(id), v, MAX_EVENTS, EVENT_TTL_MS),
  read: (id, from) => readList(keyFor(id), from),
};

let storeOverride: EventStore | null = null;
/** Tests only. */
export const setEventStoreForTests = (s: EventStore | null) => {
  storeOverride = s;
};

const activeStore = (): EventStore => storeOverride ?? (isRedisRateStoreConfigured() ? redisStore : memory);

// ---------------------------------------------------------------- API

/** Records one event. Never throws: Live Box is a view, and grading must not fail because of it. */
export async function emitMissionEvent(attemptId: string, event: Omit<MissionEvent, "seq" | "at">): Promise<void> {
  try {
    const body: Omit<MissionEvent, "seq"> = { at: Date.now(), type: event.type };
    if (event.text !== undefined) body.text = cleanLine(event.text);
    if (event.ok !== undefined) body.ok = Boolean(event.ok);
    if (event.id !== undefined) body.id = cleanLine(event.id).slice(0, 64);
    if (Array.isArray(event.passing)) body.passing = cleanIds(event.passing);
    if (Array.isArray(event.before)) body.before = cleanIds(event.before);
    const value = JSON.stringify(body);
    const store = activeStore();
    const idx = await store.append(attemptId, value);
    if (idx === null && store !== memory) await memory.append(attemptId, value);
  } catch {
    // ignore: the attempt row still holds the final result
  }
}

/** Events with seq >= `after`. */
export async function readMissionEvents(attemptId: string, after: number): Promise<MissionEvent[]> {
  const from = Number.isFinite(after) && after > 0 ? Math.floor(after) : 0;
  const store = activeStore();
  let raw = await store.read(attemptId, from).catch(() => null);
  if (raw === null && store !== memory) raw = await memory.read(attemptId, from);
  const out: MissionEvent[] = [];
  (raw ?? []).forEach((r, i) => {
    try {
      out.push({ seq: from + i, ...(JSON.parse(r) as Omit<MissionEvent, "seq">) });
    } catch {
      // skip a damaged entry
    }
  });
  return out;
}

export const isFinalEvent = (e: MissionEvent) => e.type === "done" || e.type === "failed";

/**
 * Long-poll: waits up to `waitMs` for events at or after `after`, checking every `intervalMs`. Returns as soon as
 * there is anything new, or an empty list when the time is up.
 */
export async function waitForMissionEvents(
  attemptId: string,
  after: number,
  waitMs: number,
  intervalMs = 500,
  isClosed: () => boolean = () => false,
): Promise<MissionEvent[]> {
  const deadline = Date.now() + Math.max(0, waitMs);
  for (;;) {
    const events = await readMissionEvents(attemptId, after);
    if (events.length || Date.now() >= deadline || isClosed()) return events;
    await new Promise((r) => setTimeout(r, intervalMs));
  }
}

/** Turns a lab result into the step events the learner sees (commands for the S3 lab, a summary for linters). */
export function stepEventsFor(lab: "s3" | "iam" | "template", labResult: any): Omit<MissionEvent, "seq" | "at">[] {
  const out: Omit<MissionEvent, "seq" | "at">[] = [];
  if (lab === "s3") {
    const steps = Array.isArray(labResult?.steps) ? labResult.steps.slice(0, 20) : [];
    for (const [i, s] of steps.entries()) {
      const command: Omit<MissionEvent, "seq" | "at"> = { type: "step", text: `$ ${String(s?.command ?? "")}`, ok: Boolean(s?.ok) };
      if (Array.isArray(s?.passing)) command.passing = s.passing;
      if (i === 0 && Array.isArray(labResult?.baseline)) command.before = labResult.baseline;
      out.push(command);
      const lines = outputLines(s?.output);
      // A silent command (a setting that was never set, or a successful change) must not look like a stall.
      for (const line of lines.length ? lines : ["(no output)"]) out.push({ type: "step", text: line });
    }
    return out;
  }
  const tool = lab === "iam" ? "parliament policy.json" : "cfn-lint template.txt";
  const counts = labResult?.counts ?? {};
  const errors = Number(counts.errors ?? 0);
  out.push({ type: "step", text: `$ ${tool}`, ok: errors === 0 });
  out.push({ type: "step", text: `${errors} errors, ${Number(counts.warnings ?? 0)} warnings, ${Number(counts.informational ?? 0)} notes` });
  for (const f of Array.isArray(labResult?.findings) ? labResult.findings.slice(0, 5) : []) {
    out.push({ type: "step", text: `${String(f?.level ?? "")} ${String(f?.ruleId ?? "")}: ${String(f?.message ?? "")}` });
  }
  return out;
}
