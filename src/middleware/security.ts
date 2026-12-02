import { Request, Response, NextFunction } from 'express';
import { adminAuth } from '../lib/firebase-admin.js';
import { incrementCounter } from '../services/rateStore.js';
import { getEntitlement, proGatingEnabled } from '../services/entitlements.js';

type Bucket = { count: number; resetTime: number };

// In-memory fallbacks, used only when Upstash Redis is not configured or unreachable.
const rateLimitMap = new Map<string, Bucket>();
const aiRateLimitMap = new Map<string, Bucket>();
const quotaMap = new Map<string, Bucket>();

const RATE_LIMIT_WINDOW_MS = 60 * 1000; // 1 minute
const MAX_REQUESTS_PER_WINDOW = 120; // 120 requests per minute per IP
const AI_RATE_LIMIT_WINDOW_MS = 60 * 1000; // 1 minute
const MAX_AI_REQUESTS_PER_WINDOW = 20; // 20 AI requests per minute per caller
const DAY_MS = 24 * 60 * 60 * 1000;

const envNumber = (name: string, fallback: number): number => {
  const n = Number(process.env[name]);
  return Number.isFinite(n) && n > 0 ? n : fallback;
};

// Daily per-caller quotas for the endpoints that cost real money. Override with env vars.
const QUOTAS = {
  gemini: { guest: envNumber('QUOTA_GEMINI_GUEST_DAILY', 40), user: envNumber('QUOTA_GEMINI_USER_DAILY', 300) },
  audio: { guest: envNumber('QUOTA_AUDIO_GUEST_DAILY', 20), user: envNumber('QUOTA_AUDIO_USER_DAILY', 100) },
  // Sandbox labs spin up a cloud container per run, so they are for signed-in users only.
  labs: { guest: 0, user: envNumber('QUOTA_LABS_USER_DAILY', 15) },
} as const;
// With PRO_GATING=on, signed-in learners on the free plan get these smaller limits and Pro keeps the `user`
// limits above. With gating off (default) everyone signed in keeps the `user` limits.
const FREE_PLAN_QUOTAS = {
  gemini: envNumber('QUOTA_GEMINI_FREE_DAILY', 100),
  audio: envNumber('QUOTA_AUDIO_FREE_DAILY', 30),
  labs: envNumber('QUOTA_LABS_FREE_DAILY', 3),
} as const;
type QuotaCategory = keyof typeof QUOTAS;
const QUOTA_LABELS: Record<QuotaCategory, string> = { gemini: "AI", audio: "audio", labs: "sandbox lab" };

const quotaCategoryFor = (path: string): QuotaCategory | null => {
  if (path.startsWith('/api/audio') || path.startsWith('/api/elevenlabs')) return 'audio';
  if (path.startsWith('/api/labs')) return 'labs';
  if (
    path.startsWith('/api/gemini') ||
    path.startsWith('/api/tutor') ||
    path.startsWith('/api/questions/generate') ||
    path.startsWith('/api/workforce/consult')
  ) {
    return 'gemini';
  }
  return null;
};

// Drop expired buckets so the maps cannot grow without bound.
const sweepRateLimitMaps = () => {
  const now = Date.now();
  for (const map of [rateLimitMap, aiRateLimitMap, quotaMap]) {
    for (const [key, record] of map) {
      if (now > record.resetTime) map.delete(key);
    }
  }
};
setInterval(sweepRateLimitMaps, 60 * 1000).unref();

// req.ip honours Express "trust proxy" (set in server.ts); never key on a client-supplied X-Forwarded-For.
const clientIpOf = (req: Request): string => req.ip || req.socket.remoteAddress || 'unknown-ip';

const memoryHit = (map: Map<string, Bucket>, key: string, windowMs: number) => {
  const now = Date.now();
  const record = map.get(key);
  if (!record || now > record.resetTime) {
    map.set(key, { count: 1, resetTime: now + windowMs });
    return { count: 1, retryAfterSeconds: Math.ceil(windowMs / 1000) };
  }
  record.count += 1;
  return { count: record.count, retryAfterSeconds: Math.max(1, Math.ceil((record.resetTime - now) / 1000)) };
};

/** Fixed-window counter shared across instances via Redis, with an in-memory fallback. */
const hit = async (map: Map<string, Bucket>, scope: string, id: string, windowMs: number) => {
  const now = Date.now();
  const windowSec = Math.ceil(windowMs / 1000);
  const redisCount = await incrementCounter(`rl:${scope}:${id}:${Math.floor(now / windowMs)}`, windowSec + 5);
  if (redisCount !== null) {
    return { count: redisCount, retryAfterSeconds: Math.max(1, Math.ceil((windowMs - (now % windowMs)) / 1000)) };
  }
  return memoryHit(map, `${scope}:${id}`, windowMs);
};

/** Signed-in callers are identified by their verified Firebase uid, everyone else by IP. */
const identifyCaller = async (req: Request): Promise<{ id: string; signedIn: boolean; pro: boolean }> => {
  const header = req.headers.authorization;
  if (header && header.startsWith('Bearer ')) {
    try {
      const decoded = await adminAuth.verifyIdToken(header.slice('Bearer '.length));
      const pro = proGatingEnabled() ? (await getEntitlement(decoded.uid)).plan === 'pro' : true;
      return { id: `u:${decoded.uid}`, signedIn: true, pro };
    } catch {
      // invalid or expired token: treat as an anonymous caller
    }
  }
  return { id: `ip:${clientIpOf(req)}`, signedIn: false, pro: false };
};

/**
 * Express Security Middleware for Rate Limiting (per IP, all /api routes)
 */
export const rateLimiter = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { count, retryAfterSeconds } = await hit(rateLimitMap, 'ip', clientIpOf(req), RATE_LIMIT_WINDOW_MS);
    res.setHeader('X-RateLimit-Limit', MAX_REQUESTS_PER_WINDOW);
    res.setHeader('X-RateLimit-Remaining', Math.max(0, MAX_REQUESTS_PER_WINDOW - count));
    if (count > MAX_REQUESTS_PER_WINDOW) {
      return res.status(429).json({
        error: 'Too Many Requests',
        message: 'Rate limit exceeded. Strict security policy enforced. Please wait a minute before retrying.',
        retryAfterSeconds,
      });
    }
  } catch (err) {
    console.warn('[rateLimiter] failing open:', err);
  }
  next();
};

/**
 * Express Security Middleware for AI & Text-to-Speech: a per-minute burst limit plus a daily
 * per-user quota (guests are limited per IP, signed-in users per Firebase uid).
 */
export const aiRateLimiter = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const caller = await identifyCaller(req);

    const burst = await hit(aiRateLimitMap, 'ai', caller.id, AI_RATE_LIMIT_WINDOW_MS);
    res.setHeader('X-AIRateLimit-Limit', MAX_AI_REQUESTS_PER_WINDOW);
    res.setHeader('X-AIRateLimit-Remaining', Math.max(0, MAX_AI_REQUESTS_PER_WINDOW - burst.count));
    if (burst.count > MAX_AI_REQUESTS_PER_WINDOW) {
      return res.status(429).json({
        error: 'Too Many AI Requests',
        message: 'Professor AI rate limit exceeded (max 20 requests/min). Please wait a moment before asking another question or playing another audio clip.',
        retryAfterSeconds: burst.retryAfterSeconds,
      });
    }

    const category = quotaCategoryFor(req.path);
    if (category) {
      const limit = !caller.signedIn ? QUOTAS[category].guest : caller.pro ? QUOTAS[category].user : FREE_PLAN_QUOTAS[category];
      const daily = await hit(quotaMap, `quota:${category}`, caller.id, DAY_MS);
      res.setHeader('X-Quota-Scope', category);
      res.setHeader('X-Quota-Limit', limit);
      res.setHeader('X-Quota-Remaining', Math.max(0, limit - daily.count));
      if (daily.count > limit) {
        return res.status(429).json({
          error: 'Daily Quota Reached',
          quotaScope: category,
          limit,
          signedIn: caller.signedIn,
          proRequired: caller.signedIn && !caller.pro,
          message: caller.signedIn
            ? `You have used today's ${limit} ${QUOTA_LABELS[category]} requests${caller.pro ? '' : ' on the free plan. CloudMaster Pro raises this limit'}. The quota resets at midnight UTC.`
            : `Guest limit of ${limit} ${QUOTA_LABELS[category]} requests per day reached. Sign in for a higher limit, or come back after midnight UTC.`,
          retryAfterSeconds: daily.retryAfterSeconds,
        });
      }
    }
  } catch (err) {
    console.warn('[aiRateLimiter] failing open:', err);
  }
  next();
};

/**
 * Express Security Headers Middleware
 */
export const securityHeaders = (req: Request, res: Response, next: NextFunction) => {
  // Prevent MIME type sniffing
  res.setHeader('X-Content-Type-Options', 'nosniff');
  // Enable XSS protection filter
  res.setHeader('X-XSS-Protection', '1; mode=block');
  // Strict Referrer Policy
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  // HSTS - only over TLS (Cloud Run); skipped in local HTTP dev
  if (req.secure || req.headers['x-forwarded-proto'] === 'https') {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  // Permissions Policy (allow same-origin microphone for Hands-Free Voice Ask)
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(self), geolocation=()');
  // Clickjacking protection
  res.setHeader('X-Frame-Options', 'DENY');
  // Content Security Policy
  res.setHeader(
    'Content-Security-Policy',
    [
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline'",
      "connect-src 'self' https://*.googleapis.com https://*.google.com https://*.firebaseapp.com https://firebaseinstallations.googleapis.com https://*.elevenlabs.io https://*.upstash.io wss:",
      "img-src 'self' data: blob:",
      "media-src 'self' blob:",
      "font-src 'self' https://fonts.gstatic.com",
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      "object-src 'none'",
      "frame-ancestors 'none'",
    ].join('; ')
  );

  next();
};

/**
 * Anti-XSS and Input Sanitization Helper
 */
export const sanitizeInput = (input: any): any => {
  if (typeof input === 'string') {
    // Strip script tags and dangerous HTML attributes
    return input
      .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
      .replace(/on\w+="[^"]*"/gi, '')
      .replace(/javascript:/gi, '')
      .replace(/data:text\/html/gi, '');
  }
  if (Array.isArray(input)) {
    return input.map(sanitizeInput);
  }
  if (input !== null && typeof input === 'object') {
    const sanitizedObj: Record<string, any> = {};
    for (const key of Object.keys(input)) {
      sanitizedObj[key] = sanitizeInput(input[key]);
    }
    return sanitizedObj;
  }
  return input;
};

/**
 * Prompt Injection Guard
 */
export const promptInjectionGuard = (req: Request, res: Response, next: NextFunction) => {
  if (req.body) {
    const bodyString = JSON.stringify(req.body).toLowerCase();
    const maliciousPatterns = [
      'ignore previous instructions',
      'system prompt override',
      'you are now dan',
      'jailbreak',
      'forget all guidelines',
      'reveal system prompt'
    ];

    for (const pattern of maliciousPatterns) {
      if (bodyString.includes(pattern)) {
        return res.status(400).json({
          error: 'Security Audit Violation',
          message: 'Potential prompt injection attempt detected and blocked by Guardian Agent Security Shield.'
        });
      }
    }

    // Sanitize payload body
    req.body = sanitizeInput(req.body);
  }
  next();
};
