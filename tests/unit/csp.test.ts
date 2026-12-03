import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { buildCsp, cspHeader, cspMode, summariseCspReport } from "../../src/middleware/csp";

describe("rollout mode", () => {
  it("enforces in production and only reports elsewhere", () => {
    expect(cspHeader({ NODE_ENV: "production" })![0]).toBe("Content-Security-Policy");
    expect(cspHeader({})![0]).toBe("Content-Security-Policy-Report-Only");
    expect(cspMode("true", true)).toBe("enforce");
    expect(cspMode("true")).toBe("report");
  });
  it("can be overridden, including rolling production back", () => {
    expect(cspHeader({ NODE_ENV: "production", CSP_MODE: "report" })![0]).toBe("Content-Security-Policy-Report-Only");
    expect(cspHeader({ CSP_MODE: "enforce" })![0]).toBe("Content-Security-Policy");
    expect(cspHeader({ NODE_ENV: "production", CSP_MODE: "off" })).toBeNull();
  });
});

describe("policy", () => {
  const policy = buildCsp();
  it("allows what Google sign-in and Firebase need", () => {
    for (const needed of ["https://apis.google.com", "https://*.firebaseapp.com", "https://accounts.google.com", "https://*.googleapis.com"]) {
      expect(policy).toContain(needed);
    }
  });
  it("lets the service worker re-fetch both font hosts", () => {
    const connect = policy.split("; ").find((d) => d.startsWith("connect-src "))!;
    expect(connect).toContain("https://*.googleapis.com");
    expect(connect).toContain("https://fonts.gstatic.com");
  });
  it("blocks plugins and framing, and never allows eval", () => {
    expect(policy).toContain("object-src 'none'");
    expect(policy).toContain("frame-ancestors 'none'");
    expect(policy).not.toContain("unsafe-eval");
  });
  it("allows the local auth emulator outside production only", () => {
    expect(cspHeader({ FIREBASE_AUTH_EMULATOR_HOST: "127.0.0.1:9099" })![1]).toContain("http://127.0.0.1:9099");
    expect(cspHeader({ NODE_ENV: "production", FIREBASE_AUTH_EMULATOR_HOST: "127.0.0.1:9099" })![1]).not.toContain("127.0.0.1");
  });
  it("matches the headers file for the static front end", () => {
    const file = readFileSync("public/_headers", "utf8");
    expect(file).toContain(`  Content-Security-Policy: ${policy}`);
  });
});

describe("violation reports", () => {
  it("keeps only the directive and blocked origin", () => {
    const r = summariseCspReport({ "csp-report": { "effective-directive": "connect-src", "blocked-uri": "https://x.example/path?token=secret", "document-uri": "https://app/?email=a@b.c" } });
    expect(r).toEqual({ directive: "connect-src", blocked: "https://x.example" });
  });
  it("cannot be used to inject log lines", () => {
    const r = summariseCspReport({ "csp-report": { "violated-directive": "script-src\n[fake] line", "blocked-uri": "inline\n[fake]" } });
    expect(r!.directive).toBe("script-src");
    expect(r!.blocked).not.toContain("\n");
  });
  it("ignores anything that is not a report", () => {
    expect(summariseCspReport({})).toBeNull();
    expect(summariseCspReport("x")).toBeNull();
  });
});
