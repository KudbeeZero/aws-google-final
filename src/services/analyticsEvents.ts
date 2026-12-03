// Shared allowlist for anonymous analytics (P5). The server rejects anything not listed here, so free text
// (questions, answers, emails) can never be stored through the events endpoint.

export const EVENT_NAMES = [
  "app_open",
  "first_win_answered",
  "daily_run_started",
  "daily_run_completed",
  "boss_fight_started",
  "boss_fight_finished",
  "sign_in_completed",
  "tab_viewed",
  "lab_run",
  "mission_submit",
  "mission_result",
  "paywall_viewed",
] as const;
export type EventName = (typeof EVENT_NAMES)[number];

/** Allowed prop keys per event; values must be a boolean, a finite number or a short [a-z0-9_-] string. */
export const EVENT_PROPS: Record<EventName, readonly string[]> = {
  app_open: [],
  first_win_answered: ["correct"],
  daily_run_started: [],
  daily_run_completed: ["correct", "total", "stars", "maxCombo"],
  boss_fight_started: ["domain"],
  boss_fight_finished: ["domain", "outcome", "correct"],
  sign_in_completed: ["method"],
  tab_viewed: ["tab"],
  lab_run: ["kind"],
  mission_submit: ["mission"],
  mission_result: ["mission", "passed"],
  paywall_viewed: ["source"],
};

const SAFE_STRING = /^[a-zA-Z0-9_-]{1,32}$/;

/** Returns the cleaned props or null if the event name is unknown. Unknown or unsafe props are dropped. */
export function sanitizeEvent(name: unknown, props: unknown): { name: EventName; props: Record<string, string | number | boolean> } | null {
  if (typeof name !== "string" || !(EVENT_NAMES as readonly string[]).includes(name)) return null;
  const allowed = EVENT_PROPS[name as EventName];
  const out: Record<string, string | number | boolean> = {};
  if (props && typeof props === "object") {
    for (const key of allowed) {
      const v = (props as Record<string, unknown>)[key];
      if (typeof v === "boolean") out[key] = v;
      else if (typeof v === "number" && Number.isFinite(v)) out[key] = Math.max(-1e6, Math.min(1e6, v));
      else if (typeof v === "string" && SAFE_STRING.test(v)) out[key] = v;
    }
  }
  return { name: name as EventName, props: out };
}

export const ANON_ID_PATTERN = /^[a-f0-9-]{16,64}$/;
