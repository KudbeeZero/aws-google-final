// Local development with the Firebase Auth Emulator: real Firebase sign-in on localhost with no
// Google popup, no Authorized Domains change and no console access needed.
// Usage: npm run dev:emulator   (then use "Local test account" or any email/password on the sign-in card)
import { spawn } from "node:child_process";
import net from "node:net";
import fs from "node:fs";

const EMULATOR_HOST = "127.0.0.1";
const EMULATOR_PORT = 9099;
const FIREBASE_TOOLS = "firebase-tools@15.35.0"; // pinned; runs through npx so it stays out of bun.lock
const { projectId } = JSON.parse(fs.readFileSync("firebase-applet-config.json", "utf8"));

const children = [];
const stopAll = (code = 0) => {
  for (const child of children) child.kill();
  process.exit(code);
};
process.on("SIGINT", () => stopAll(0));
process.on("SIGTERM", () => stopAll(0));

const portOpen = () =>
  new Promise((resolve) => {
    const socket = net.connect(EMULATOR_PORT, EMULATOR_HOST);
    socket.once("connect", () => (socket.destroy(), resolve(true)));
    socket.once("error", () => resolve(false));
  });

if (!(await portOpen())) {
  console.log(`[dev:emulator] starting the Firebase Auth Emulator on ${EMULATOR_HOST}:${EMULATOR_PORT} ...`);
  const emulator = spawn(
    "npx",
    ["-y", FIREBASE_TOOLS, "emulators:start", "--only", "auth", "--project", projectId],
    { stdio: "inherit", shell: process.platform === "win32" },
  );
  emulator.on("exit", (code) => {
    console.error(`[dev:emulator] the Auth Emulator exited (${code}).`);
    stopAll(code ?? 1);
  });
  children.push(emulator);
  const deadline = Date.now() + 120_000;
  while (!(await portOpen())) {
    if (Date.now() > deadline) {
      console.error("[dev:emulator] the Auth Emulator did not start within 2 minutes.");
      stopAll(1);
    }
    await new Promise((r) => setTimeout(r, 500));
  }
} else {
  console.log(`[dev:emulator] reusing the Auth Emulator already running on port ${EMULATOR_PORT}`);
}

const app = spawn("npx", ["tsx", "server.ts"], {
  stdio: "inherit",
  shell: process.platform === "win32",
  env: {
    ...process.env,
    NODE_ENV: "development",
    FIREBASE_AUTH_EMULATOR_HOST: `${EMULATOR_HOST}:${EMULATOR_PORT}`,
    VITE_AUTH_EMULATOR_URL: `http://${EMULATOR_HOST}:${EMULATOR_PORT}`,
  },
});
app.on("exit", (code) => stopAll(code ?? 0));
children.push(app);
