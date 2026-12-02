import { defineConfig } from "vitest/config";

// Unit tests only. Browser tests live in tests/smoke and run with Playwright.
export default defineConfig({
  test: { include: ["tests/unit/**/*.test.ts"], environment: "node" },
});
