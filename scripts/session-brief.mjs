#!/usr/bin/env node
/**
 * Session brief: prints what a new agent session needs to be up to date. Run by the Claude Code SessionStart hook
 * (.claude/settings.json) and by `npm run session:brief`. Read-only; never prints secrets (it reads only the vault
 * and git metadata).
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const vault = path.join(root, "vault");
const MAX_CHARS = 6000; // keep the hook output small enough to be useful in context

const git = (...args) => {
  try {
    return execFileSync("git", args, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trimEnd();
  } catch {
    return "(git unavailable)";
  }
};
const read = (p) => {
  try {
    return fs.readFileSync(p, "utf8").trim();
  } catch {
    return "";
  }
};

export function newestSessionNote(dir = path.join(vault, "sessions")) {
  try {
    const notes = fs.readdirSync(dir).filter((f) => /^\d{4}-\d{2}-\d{2}.*\.md$/.test(f)).sort();
    return notes.length ? path.join(dir, notes[notes.length - 1]) : null;
  } catch {
    return null;
  }
}

const clip = (text, max) => (text.length > max ? `${text.slice(0, max)}\n… (truncated, open the file for the rest)` : text);

const note = newestSessionNote();
const out = [
  "# Session brief (CloudMaster)",
  "Rules: AGENTS.md. Memory vault: vault/Home.md. Before stopping: `npm run session:note -- <slug>`, fill it in, update vault/NEXT.md.",
  "",
  `Branch: ${git("branch", "--show-current")}`,
  "Working tree:",
  git("status", "--short") || "(clean)",
  "Last commits:",
  git("log", "--oneline", "-5"),
  "",
  clip(read(path.join(vault, "NEXT.md")) || "(vault/NEXT.md missing)", 3000),
  "",
  note ? `## Newest session note: vault/sessions/${path.basename(note)}` : "## No session notes yet",
  note ? clip(read(note), 2500) : "",
].join("\n");

process.stdout.write(`${clip(out, MAX_CHARS)}\n`);
