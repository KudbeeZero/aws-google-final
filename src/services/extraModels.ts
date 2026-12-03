// Extra explainer models (Inception Mercury, xAI Grok) behind the same guardrails as Gemini. SERVER-SIDE ONLY:
// keys never leave the server and never enter a box. These models only ever write explanations of fixed check
// results; they never grade, never choose a command, and (until the privacy policy names them) are never sent
// the learner's own text.
import crypto from "node:crypto";
import { withGuardrails } from "./aiGuard.js";

const clean = (v: string | undefined) => v?.replace(/^"|"$/g, "") || undefined;

export interface ExtraProvider {
  id: "inception" | "xai";
  url: string;
  model: string;
  key: string;
}

/** Configured providers in fallback order: Inception, then xAI. Model ids were checked against each key's list. */
export function extraProviders(env: NodeJS.ProcessEnv = process.env): ExtraProvider[] {
  const out: ExtraProvider[] = [];
  const inception = clean(env.INCEPTION_API_KEY);
  if (inception) out.push({ id: "inception", url: "https://api.inceptionlabs.ai/v1/chat/completions", model: clean(env.INCEPTION_MODEL) || "mercury-3", key: inception });
  const xai = clean(env.XAI_API_KEY);
  if (xai) out.push({ id: "xai", url: "https://api.x.ai/v1/chat/completions", model: clean(env.XAI_MODEL) || "grok-4.20-0309-non-reasoning", key: xai });
  return out;
}

const PROVIDER_TIMEOUT_MS = 15_000;

async function callProvider(p: ExtraProvider, system: string, prompt: string, maxTokens: number, fetchImpl: typeof fetch): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), PROVIDER_TIMEOUT_MS);
  try {
    const res = await fetchImpl(p.url, {
      method: "POST",
      headers: { Authorization: `Bearer ${p.key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: p.model,
        max_tokens: maxTokens,
        messages: [
          { role: "system", content: withGuardrails(system) },
          { role: "user", content: prompt },
        ],
      }),
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`${p.id} HTTP ${res.status}`);
    const json: any = await res.json();
    const text = String(json?.choices?.[0]?.message?.content ?? "").trim();
    if (!text) throw new Error(`${p.id} returned no text`);
    return text;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Tries each configured extra provider in order and returns the first answer, or null if none is configured or
 * all fail. Errors are logged by provider id only (never the prompt or the key).
 */
export async function generateWithExtraModels(
  opts: { system: string; prompt: string; maxTokens?: number; only?: ExtraProvider["id"] },
  fetchImpl: typeof fetch = fetch,
  env: NodeJS.ProcessEnv = process.env,
): Promise<{ text: string; provider: ExtraProvider["id"]; model: string } | null> {
  const providers = extraProviders(env).filter((p) => !opts.only || p.id === opts.only);
  for (const p of providers) {
    try {
      const text = await callProvider(p, opts.system, opts.prompt, Math.min(opts.maxTokens ?? 400, 800), fetchImpl);
      return { text, provider: p.id, model: p.model };
    } catch (err: any) {
      console.warn(`[extraModels] ${p.id} failed:`, String(err?.message || err).slice(0, 120));
    }
  }
  return null;
}

// ---------------------------------------------------------------- box model gateway tokens
// Code running in a box may call POST /api/box-llm with a short-lived token tied to one mission attempt. The
// server adds the key, so no key ever enters a box. Disabled unless BOX_LLM_GATEWAY_SECRET is set.

const b64url = (buf: Buffer | string) => Buffer.from(buf).toString("base64url");

export const gatewaySecret = (env: NodeJS.ProcessEnv = process.env): string | undefined => {
  const s = clean(env.BOX_LLM_GATEWAY_SECRET);
  return s && s.length >= 32 ? s : undefined;
};

export function signGatewayToken(attemptId: string, secret: string, ttlMs = 120_000, now = Date.now()): string {
  const payload = b64url(JSON.stringify({ a: attemptId, exp: now + ttlMs }));
  const sig = b64url(crypto.createHmac("sha256", secret).update(payload).digest());
  return `${payload}.${sig}`;
}

export function verifyGatewayToken(token: unknown, secret: string, now = Date.now()): { ok: true; attemptId: string } | { ok: false; reason: string } {
  if (typeof token !== "string" || token.length > 512 || !token.includes(".")) return { ok: false, reason: "malformed" };
  const [payload, sig] = token.split(".");
  const expected = b64url(crypto.createHmac("sha256", secret).update(payload).digest());
  const a = Buffer.from(sig || "");
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return { ok: false, reason: "bad_signature" };
  let data: any;
  try {
    data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
  } catch {
    return { ok: false, reason: "malformed" };
  }
  if (typeof data?.a !== "string" || typeof data?.exp !== "number") return { ok: false, reason: "malformed" };
  if (data.exp < now) return { ok: false, reason: "expired" };
  return { ok: true, attemptId: data.a };
}

/** Calls allowed per attempt token through the gateway. */
export const GATEWAY_CALLS_PER_ATTEMPT = 3;
export const GATEWAY_PROMPT_CHARS = 2_000;
