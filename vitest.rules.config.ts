import { defineConfig } from "vitest/config";

// Firestore rules tests. Run through `npm run test:rules`, which starts the emulator first.
export default defineConfig({
  test: { include: ["tests/rules/**/*.test.ts"], environment: "node", fileParallelism: false, testTimeout: 20_000, hookTimeout: 60_000 },
});
