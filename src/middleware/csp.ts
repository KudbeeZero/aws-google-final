// Content Security Policy. Enforced in production; report-only elsewhere, because the Vite dev server opens its own
// websocket that the policy does not list. CSP_MODE=report rolls production back without a code change.
// public/_headers carries the same policy, enforced, for the static front end on Cloudflare Pages.

/** Directives needed by the app, Google sign-in and Firebase (Auth, Firestore). */
const DIRECTIVES: Record<string, string[]> = {
  "default-src": ["'self'"],
  // apis.google.com and gstatic serve the Google sign-in helper that Firebase Auth loads.
  "script-src": ["'self'", "'unsafe-inline'", "https://apis.google.com", "https://www.gstatic.com"],
  "style-src": ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
  "font-src": ["'self'", "data:", "https://fonts.gstatic.com"],
  "img-src": ["'self'", "data:", "blob:", "https:"],
  "media-src": ["'self'", "data:", "blob:"],
  "connect-src": [
    "'self'",
    "https://*.googleapis.com",
    "https://*.google.com",
    "https://*.firebaseapp.com",
    "https://*.firebaseio.com",
    "wss://*.firebaseio.com",
    "https://testnet-api.algonode.cloud",
    "https://api.coingecko.com",
    // The service worker caches the web fonts, and its own fetches are checked against connect-src.
    "https://fonts.gstatic.com",
  ],
  // The Firebase auth handler iframe and the Google account chooser.
  "frame-src": ["'self'", "https://*.firebaseapp.com", "https://accounts.google.com", "https://apis.google.com"],
  "worker-src": ["'self'", "blob:"],
  "manifest-src": ["'self'"],
  "object-src": ["'none'"],
  "base-uri": ["'self'"],
  "form-action": ["'self'"],
  "frame-ancestors": ["'none'"],
};

export const CSP_REPORT_PATH = "/api/csp-report";

export function buildCsp(options: { reportPath?: string; extraConnect?: string[] } = {}): string {
  const parts = Object.entries(DIRECTIVES).map(([name, values]) => {
    const all = name === "connect-src" ? [...values, ...(options.extraConnect || [])] : values;
    return `${name} ${all.join(" ")}`;
  });
  if (options.reportPath) parts.push(`report-uri ${options.reportPath}`);
  return parts.join("; ");
}

export type CspMode = "report" | "enforce" | "off";

/** An explicit "enforce", "report" or "off" wins; anything else enforces in production and only reports elsewhere. */
export function cspMode(value: string | undefined, production = false): CspMode {
  if (value === "enforce" || value === "report" || value === "off") return value;
  return production ? "enforce" : "report";
}

export function cspHeader(env: { CSP_MODE?: string; NODE_ENV?: string; FIREBASE_AUTH_EMULATOR_HOST?: string }): [string, string] | null {
  const mode = cspMode(env.CSP_MODE, env.NODE_ENV === "production");
  if (mode === "off") return null;
  // The local Auth Emulator is plain HTTP on another port; allow it outside production only.
  const emulator = env.NODE_ENV !== "production" && env.FIREBASE_AUTH_EMULATOR_HOST ? [`http://${env.FIREBASE_AUTH_EMULATOR_HOST}`] : [];
  const value = buildCsp({ reportPath: CSP_REPORT_PATH, extraConnect: emulator });
  return [mode === "enforce" ? "Content-Security-Policy" : "Content-Security-Policy-Report-Only", value];
}

const origin = (v: unknown) => {
  if (typeof v !== "string" || !v) return "unknown";
  try {
    const u = new URL(v);
    return u.origin === "null" ? u.protocol : u.origin;
  } catch {
    return v.replace(/[^a-z-]/gi, "").slice(0, 20) || "unknown";
  }
};

/** What is safe to log from a violation report: the directive and the blocked origin. No paths, queries or user data. */
export function summariseCspReport(body: unknown): { directive: string; blocked: string } | null {
  const report = (body as any)?.["csp-report"];
  if (!report || typeof report !== "object") return null;
  const directive = String(report["effective-directive"] || report["violated-directive"] || "").trim().split(/\s+/)[0].replace(/[^a-z-]/g, "").slice(0, 40);
  if (!directive) return null;
  return { directive, blocked: origin(report["blocked-uri"]) };
}
