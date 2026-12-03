#!/usr/bin/env node
/**
 * Creates today's session note in vault/sessions/, pre-filled from git, for the agent to complete before stopping.
 * Usage: npm run session:note -- <short-slug>
 * Never overwrites an existing note. Never writes secrets: it only records branch, commits and changed file names.
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dir = path.join(root, "vault", "sessions");

const git = (...args) => {
  try {
    return execFileSync("git", args, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch {
    return "";
  }
};

export const slugify = (s) =>
  String(s || "session")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40) || "session";

export const localDate = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

const date = localDate();
const slug = slugify(process.argv.slice(2).join(" "));
const file = path.join(dir, `${date}-${slug}.md`);

if (fs.existsSync(file)) {
  console.log(`Already exists: vault/sessions/${path.basename(file)} (edit it instead).`);
  process.exit(0);
}

const branch = git("branch", "--show-current") || "(unknown)";
const commits = git("log", "--oneline", "--since=18 hours ago", "-20") || "(none in the last 18 hours)";
const changed = git("status", "--short") || "(clean)";

const body = `# ${date}: ${slug.replace(/-/g, " ")}

Branch \`${branch}\`. See [[NEXT]], [[decisions]].

## Asked

- (what the owner asked for, in their words where it matters)

## Built

-

## Verified

- (commands run and their results; screenshots read)

## Not tested

-

## Decided by the owner

- (also add these to [[decisions]] with the date)

## Open

- (also update [[NEXT]])

## Git at the time of writing

Commits (last 18 hours):
\`\`\`
${commits}
\`\`\`
Uncommitted:
\`\`\`
${changed}
\`\`\`
`;

fs.mkdirSync(dir, { recursive: true });
fs.writeFileSync(file, body);
console.log(`Created vault/sessions/${path.basename(file)}. Fill it in, then update vault/NEXT.md.`);
