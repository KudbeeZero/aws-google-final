// Professor Cloud's sandbox runs. The model may only fill the inputs of an existing lab (an S3 challenge and its
// aws s3 commands, an IAM policy, or a CloudFormation template). It never chooses a shell command: the lab
// functions in boxLab.ts run fixed commands, and everything here is re-checked before anything reaches a box.
import { S3_LAB_CHALLENGES, findS3LabChallenge } from "../data/s3Labs.js";
import { s3LineRefusal } from "../lib/s3Guard.js";

export type ProfessorLabKind = "s3" | "iam" | "template";

export type ProfessorLabPlan =
  | { lab: "s3"; challengeId: string; commands: string[]; intro: string }
  | { lab: "iam"; policy: string; intro: string }
  | { lab: "template"; template: string; intro: string };

const MAX_INTRO = 600;
const MAX_COMMANDS = 15;
const MAX_COMMAND_CHARS = 800;
const MAX_DOC = 10_000;

const text = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");

/** Validates the model's plan. Returns null for anything outside the three labs or their limits. */
export function toLabPlan(raw: unknown): ProfessorLabPlan | null {
  const r: any = raw;
  if (!r || typeof r !== "object") return null;
  const intro = text(r.intro, MAX_INTRO).trim() || "Let's try it in the sandbox.";
  if (r.lab === "s3") {
    const challenge = findS3LabChallenge(r.challengeId);
    if (!challenge || !Array.isArray(r.commands)) return null;
    if (r.commands.length > MAX_COMMANDS) return null;
    // Same rules as the lab runner: aws s3 / s3api only, one command per line. Anything else (the model sometimes
    // adds "echo ... > file") is dropped, never run; a plan with no valid command left is rejected.
    const commands = r.commands
      .map((c: unknown) => (typeof c === "string" ? c.trim() : ""))
      .filter((c: string) => c && c.length <= MAX_COMMAND_CHARS && !/[\r\n]/.test(c) && /^aws\s+(s3|s3api)\s/.test(c) && !s3LineRefusal(c));
    if (commands.length === 0) return null;
    return { lab: "s3", challengeId: challenge.id, commands, intro };
  }
  if (r.lab === "iam") {
    const policy = text(r.policy, MAX_DOC + 1);
    if (!policy.trim() || policy.length > MAX_DOC) return null;
    return { lab: "iam", policy, intro };
  }
  if (r.lab === "template") {
    const template = text(r.template, MAX_DOC + 1);
    if (!template.trim() || template.length > MAX_DOC) return null;
    return { lab: "template", template, intro };
  }
  return null;
}

/** The S3 challenges the model may pick from, as reference data for its prompt. */
export const s3ChallengeCatalog = (): string =>
  S3_LAB_CHALLENGES.map((c) => `- ${c.id}: ${c.title} (${c.level}). Goal: ${c.checks.map((k) => k.label).join("; ")}`).join("\n");

/** A short, fixed fallback explanation when the model is unavailable. */
export function plainOutcome(plan: ProfessorLabPlan, result: any): string {
  if (plan.lab === "s3") {
    const passed = (result?.checks || []).filter((c: any) => c.passed).length;
    const total = (result?.checks || []).length;
    return result?.passed
      ? `All ${total} checks passed. The bucket ended up exactly as the challenge asked.`
      : `${passed} of ${total} checks passed. Look at the failed checks and the command output to see what is still missing.`;
  }
  const c = result?.counts || {};
  return `The checker found ${c.errors || 0} error(s), ${c.warnings || 0} warning(s) and ${c.informational || 0} note(s).`;
}
