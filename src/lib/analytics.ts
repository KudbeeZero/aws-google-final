// Anonymous product analytics (P5). Events carry a random per-device id and never the account id, email or any
// free text. Nothing is sent when the learner opted out or the browser sends Do Not Track.
import type { EventName } from "../services/analyticsEvents";

const ANON_KEY = "cm_anon_id_v1";
const OPTOUT_KEY = "cm_analytics_optout_v1";
const FLUSH_MS = 4000;
const MAX_BATCH = 20;

type Queued = { name: EventName; props?: Record<string, string | number | boolean> };
let queue: Queued[] = [];
let timer: number | null = null;
const listeners = new Set<(optedOut: boolean) => void>();

const base = (((import.meta as any).env?.VITE_API_BASE_URL as string | undefined) || "").replace(/\/+$/, "");

export function isAnalyticsOptedOut(): boolean {
  try {
    if (typeof navigator !== "undefined" && (navigator.doNotTrack === "1" || (window as any).doNotTrack === "1")) return true;
    return localStorage.getItem(OPTOUT_KEY) === "1";
  } catch {
    return false;
  }
}

export function setAnalyticsOptOut(optedOut: boolean): void {
  try {
    if (optedOut) localStorage.setItem(OPTOUT_KEY, "1");
    else localStorage.removeItem(OPTOUT_KEY);
  } catch {
    // preference only lasts this session if storage is blocked
  }
  if (optedOut) {
    queue = []; // drop anything not yet sent
    resetAnalyticsId();
  }
  listeners.forEach((fn) => fn(optedOut));
}

export function subscribeAnalyticsOptOut(fn: (optedOut: boolean) => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/** New random id; used on opt-out and account deletion so past events can no longer be tied to this device. */
export function resetAnalyticsId(): void {
  try {
    localStorage.removeItem(ANON_KEY);
  } catch {
    // nothing to clear
  }
}

function anonId(): string {
  try {
    let id = localStorage.getItem(ANON_KEY);
    if (!id) {
      id = (crypto.randomUUID ? crypto.randomUUID() : `${Date.now().toString(16)}-${Math.random().toString(16).slice(2)}-0000`).toLowerCase();
      localStorage.setItem(ANON_KEY, id);
    }
    return id;
  } catch {
    return "";
  }
}

function flush(useBeacon = false): void {
  if (timer !== null) {
    window.clearTimeout(timer);
    timer = null;
  }
  if (!queue.length || isAnalyticsOptedOut()) {
    queue = [];
    return;
  }
  const id = anonId();
  if (!id) {
    queue = [];
    return;
  }
  const batch = queue.splice(0, MAX_BATCH);
  const body = JSON.stringify({ anonId: id, events: batch });
  const url = base + "/api/events";
  try {
    if (useBeacon && navigator.sendBeacon) {
      navigator.sendBeacon(url, new Blob([body], { type: "application/json" }));
    } else {
      fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body, keepalive: true }).catch(() => {});
    }
  } catch {
    // analytics must never throw into the app
  }
  if (queue.length) timer = window.setTimeout(() => flush(), FLUSH_MS);
}

/** Record an event. Safe to call anywhere: it no-ops when opted out and never throws. */
export function track(name: EventName, props?: Record<string, string | number | boolean>): void {
  try {
    if (typeof window === "undefined" || isAnalyticsOptedOut()) return;
    queue.push({ name, props });
    if (queue.length >= MAX_BATCH) flush();
    else if (timer === null) timer = window.setTimeout(() => flush(), FLUSH_MS);
  } catch {
    // never break the app for analytics
  }
}

if (typeof window !== "undefined") {
  // Send what is left when the tab is hidden or closed.
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") flush(true);
  });
  window.addEventListener("pagehide", () => flush(true));
}
