// The AI and audio routes give signed-in learners a much higher daily quota than guests, but the server only knows
// who is calling when the request carries the Firebase ID token. This adds it to those calls in one place, so a new
// component cannot forget it and silently drop a signed-in learner to the guest limit.

const AI_PATHS = ["/api/gemini", "/api/elevenlabs", "/api/audio", "/api/tutor", "/api/questions/generate", "/api/workforce/consult"];

export const needsAiAuth = (url: string): boolean => AI_PATHS.some((p) => url.startsWith(p));

/**
 * Wraps `fetch`. Only relative calls to the app's own AI routes get the token (it is never attached to another
 * origin), an Authorization header set by the caller is left alone, and a failure to get a token sends the request
 * as a guest rather than blocking it.
 */
export function withAiAuth(baseFetch: typeof fetch, getToken: () => Promise<string | null>): typeof fetch {
  return async (input: RequestInfo | URL, init?: RequestInit) => {
    if (typeof input !== "string" || !needsAiAuth(input)) return baseFetch(input, init);
    const headers = new Headers(init?.headers);
    if (!headers.has("Authorization")) {
      const token = await getToken().catch(() => null);
      if (token) headers.set("Authorization", `Bearer ${token}`);
    }
    return baseFetch(input, { ...init, headers });
  };
}
