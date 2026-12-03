// The study-minutes log is keyed by the learner's own calendar day. Everything that reads or writes it uses
// these helpers: a UTC key would move evening study to the next day in the Americas.

export type MinutesLog = Record<string, number>;

export function dayKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function daysAgo(n: number, from: Date = new Date()): Date {
  const d = new Date(from);
  d.setDate(d.getDate() - n);
  return d;
}

export const minutesOn = (log: MinutesLog | undefined, date: Date = new Date()): number => log?.[dayKey(date)] || 0;

/** Adds to (or, with `set`, replaces) one day's minutes. Days are never filled in from other days. */
export function withMinutes(log: MinutesLog, minutes: number, options: { set?: boolean; date?: Date } = {}): MinutesLog {
  const key = dayKey(options.date);
  return { ...log, [key]: Math.max(0, options.set ? minutes : (log[key] || 0) + minutes) };
}

/** Consecutive days with study, ending today, or yesterday if today has none yet. */
export function currentStreak(log: MinutesLog | undefined, now: Date = new Date()): number {
  let offset = minutesOn(log, now) > 0 ? 0 : 1;
  let streak = 0;
  while (minutesOn(log, daysAgo(offset, now)) > 0) {
    streak++;
    offset++;
  }
  return streak;
}
