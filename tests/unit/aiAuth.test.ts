import { describe, expect, it } from "vitest";
import { needsAiAuth, withAiAuth } from "../../src/lib/aiAuth";

function recorder() {
  const calls: { url: string; auth: string | null }[] = [];
  const base = (async (input: any, init?: RequestInit) => {
    calls.push({ url: String(input), auth: new Headers(init?.headers).get("Authorization") });
    return new Response("{}");
  }) as typeof fetch;
  return { calls, base };
}

describe("token on AI routes", () => {
  it("covers the tutor and audio routes only", () => {
    expect(needsAiAuth("/api/gemini/professor-stream")).toBe(true);
    expect(needsAiAuth("/api/elevenlabs/tts")).toBe(true);
    expect(needsAiAuth("/api/leaderboard")).toBe(false);
    expect(needsAiAuth("https://evil.example/api/gemini")).toBe(false);
  });

  it("adds the signed-in learner's token and keeps other headers", async () => {
    const { calls, base } = recorder();
    await withAiAuth(base, async () => "tok")("/api/gemini/professor-chat", { headers: { "Content-Type": "application/json" } });
    expect(calls[0].auth).toBe("Bearer tok");
  });

  it("never sends the token to other routes or other origins", async () => {
    const { calls, base } = recorder();
    const f = withAiAuth(base, async () => "tok");
    await f("/api/health");
    await f("https://api.elevenlabs.io/v1/voices");
    expect(calls.map((c) => c.auth)).toEqual([null, null]);
  });

  it("does not replace a header the caller set", async () => {
    const { calls, base } = recorder();
    await withAiAuth(base, async () => "tok")("/api/gemini/x", { headers: { Authorization: "Bearer mine" } });
    expect(calls[0].auth).toBe("Bearer mine");
  });

  it("sends the request as a guest when there is no token or getting it fails", async () => {
    const { calls, base } = recorder();
    await withAiAuth(base, async () => null)("/api/gemini/x");
    await withAiAuth(base, async () => { throw new Error("offline"); })("/api/gemini/x");
    expect(calls.map((c) => c.auth)).toEqual([null, null]);
  });
});
