// Upstash Box sandbox labs. SERVER-SIDE ONLY.
//
// Each request restores a pre-built snapshot (cfn-lint, parliament, moto + AWS CLI preinstalled) into a
// fresh, network-isolated Box, writes the learner's input as files, runs the tool, and deletes the box.
// Restored boxes are not auto-expiring, so they carry a label and a reaper removes any that outlive a
// crashed request.
import type { Box } from "@upstash/box";
import { randomUUID } from "node:crypto";

// @upstash/box is ESM-only. The production bundle is CommonJS (dist/server.cjs), where a static import becomes
// require() and crashes at startup (ERR_PACKAGE_PATH_NOT_EXPORTED), so the runtime value is loaded lazily.
const loadBox = async () => (await import("@upstash/box")).Box;
import { findS3LabChallenge, S3_LAB_SEED_FILE } from "../data/s3Labs.js";
import { CFN_REHEARSAL_RUNNER_PY, CFN_REVIEW_RUNNER_PY, IAM_LINT_RUNNER_PY, S3_LAB_RUNNER_PY } from "./labScripts.js";
import { reviewTemplate, type TemplateReview } from "../lib/templateReview.js";
import { acquireLock, releaseLock, isRedisRateStoreConfigured } from "./rateStore.js";
import { planS3Line, s3LineRefusal } from "../lib/s3Guard.js";
import { CLEAN_MARK, newRunUid, prepareRunCommand, READY_MARK, RUN_ROOT, runAsCommand, SWEEP_COMMAND } from "./boxIsolation.js";

export const LAB_LABEL = "cloudmaster-lab";
const MAX_TEMPLATE_BYTES = 40_000;
const MAX_POLICY_BYTES = 10_240; // IAM managed policies are capped at 6,144 chars; leave room for whitespace
const MAX_S3_COMMANDS = 15;
const MAX_S3_COMMAND_CHARS = 800;
const MAX_FINDINGS = 50;
const RUN_TIMEOUT_MS = 60_000;
const AGENT_GET_TIMEOUT_MS = 20_000;
const CLEANUP_TIMEOUT_MS = 15_000;
const MAX_CONCURRENT = Number(process.env.BOX_LAB_MAX_CONCURRENT) || 3;
let activeRuns = 0;

export type LabErrorCode = "not_configured" | "busy" | "invalid_input" | "timeout" | "sandbox_failed" | "ai_off" | "ai_limit" | "ai_failed";

export class LabError extends Error {
  constructor(public code: LabErrorCode, message: string, public status: number) {
    super(message);
  }
}

export interface LintFinding {
  level: "Error" | "Warning" | "Informational";
  message: string;
  ruleId: string;
  ruleDescription: string;
  docUrl: string;
  line: number;
  column: number;
  path: string;
}

export interface LintResult {
  findings: LintFinding[];
  counts: { errors: number; warnings: number; informational: number };
  truncated: boolean;
  durationMs: number;
  ranIn?: LabRunner;
}

export interface S3LabStep {
  command: string;
  ok: boolean;
  output: string;
  /** Check ids that passed right after this command (for the replay; never used to grade). */
  passing?: string[];
}

export interface S3LabResult {
  challengeId: string;
  /** Check ids that passed before the first command. */
  baseline?: string[];
  steps: S3LabStep[];
  checks: { id: string; label: string; passed: boolean }[];
  passed: boolean;
  durationMs: number;
  ranIn?: LabRunner;
}

const clean = (v: string | undefined) => v?.replace(/^"|"$/g, "") || undefined;
const apiKey = () => clean(process.env.UPSTASH_BOX_API_KEY);
// BOX_CFN_LINT_SNAPSHOT_ID is the older cfn-lint-only snapshot; it cannot run the IAM or S3 labs.
const snapshotId = () => clean(process.env.BOX_LAB_SNAPSHOT_ID) || clean(process.env.BOX_CFN_LINT_SNAPSHOT_ID);

/** True when both the Box API key and a lab snapshot id are configured. */
export const isBoxLabConfigured = (): boolean => Boolean(apiKey() && snapshotId());

/** Which labs this server can run (the IAM and S3 labs need the multi-tool snapshot). */
export const labAvailability = () => {
  const configured = isBoxLabConfigured();
  const multiTool = configured && Boolean(clean(process.env.BOX_LAB_SNAPSHOT_ID));
  return { templateDoctor: configured, iamPolicy: multiTool, s3Lab: multiTool };
};

const withTimeout = <T>(promise: Promise<T>, ms: number, onTimeout: () => Error): Promise<T> =>
  new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(onTimeout()), ms);
    promise.then(
      (v) => { clearTimeout(timer); resolve(v); },
      (e) => { clearTimeout(timer); reject(e); },
    );
  });

const stdoutOf = (run: unknown): string => String((run as any)?._stdout ?? (run as any)?.output ?? "");

// ---------------------------------------------------------------- the long-lived agent box
// One box (AGENT_BOX_ID) that Professor Cloud's lab runs use instead of a throwaway box. It is restored from the
// same snapshot with deny-all networking and labelled AGENT_LABEL, so the lab reaper never deletes it. Runs are
// serialized (the S3 lab binds a fixed port). Before and after every run the box is swept and checked, and a box
// that cannot be proved clean takes no learner work. It auto-pauses when idle and resumes when work arrives; it
// is billed on active CPU only.
export const AGENT_LABEL = "cloudmaster-agent";
const agentBoxId = () => clean(process.env.AGENT_BOX_ID);
let agentBusy = false;
let agentBoxPromise: Promise<Box> | null = null;
/** Set when the last sweep could not prove the box clean. Reporting only: every run sweeps and checks again. */
let agentDirty = false;

export const isAgentBoxConfigured = (): boolean => Boolean(apiKey() && agentBoxId());

const getAgentBox = (): Promise<Box> => {
  if (!agentBoxPromise) {
    agentBoxPromise = loadBox().then((B) => B.get(agentBoxId()!, { apiKey: apiKey() }));
    agentBoxPromise.catch(() => {
      agentBoxPromise = null;
    });
  }
  return agentBoxPromise;
};

/** Read-only state of the agent box, for System Status and the setup script. Never wakes it. */
export async function agentBoxState(): Promise<"not_configured" | "missing" | "dirty" | string> {
  if (!isAgentBoxConfigured()) return "not_configured";
  if (agentDirty) return "dirty";
  try {
    const boxes = await (await loadBox()).list({ apiKey: apiKey(), label: AGENT_LABEL });
    const mine = boxes.find((b) => b.id === agentBoxId());
    return mine ? String(mine.status) : "missing";
  } catch {
    return "missing";
  }
}

export type LabRunner = "throwaway" | "agent";
export interface LabRunOptions {
  /** Prefer the long-lived agent box; falls back to a throwaway box when it is busy or unavailable. */
  runner?: LabRunner;
  /** Live Box: told when the sandbox is ready and the run starts. Reporting only; never changes the result. */
  onProgress?: (stage: "box_ready" | "running", text: string) => void;
}

const report = (opts: LabRunOptions | undefined, stage: "box_ready" | "running", text: string) => {
  try {
    opts?.onProgress?.(stage, text);
  } catch {
    // a broken listener must not break the lab
  }
};

// The agent box runs one lab at a time across ALL server instances. The in-process flag is the fast path; the
// Redis lock covers several instances. Without Redis there is only one usable instance (deploy with
// max-instances=1, see the launch checklist), so the in-process flag alone is enough there.
export const AGENT_LOCK_KEY = "lock:agentbox";
export const AGENT_LOCK_TTL_MS = AGENT_GET_TIMEOUT_MS + RUN_TIMEOUT_MS + 2 * CLEANUP_TIMEOUT_MS + 25_000; // a crashed run still frees the box on its own

/** Without a working shared lock another instance may be in the box. Only a server with no Redis at all goes alone. */
const lockIsUnsafe = (lock: string) => lock === "busy" || (lock === "unavailable" && isRedisRateStoreConfigured());

/** Ends every run in the box, removes what they left and proves it. Throws when the box cannot be proved clean. */
async function sweepAgentBox(box: Box): Promise<void> {
  try {
    const run = await withTimeout(box.exec.command(SWEEP_COMMAND), CLEANUP_TIMEOUT_MS, () => new Error("sweep timed out"));
    const out = stdoutOf(run);
    if (!out.includes(CLEAN_MARK)) throw new Error(`box not clean: ${out.trim().slice(-120) || "no answer"}`);
    agentDirty = false;
  } catch (err: any) {
    agentDirty = true;
    console.error("[boxLab] agent box could not be proved clean, so it takes no work:", err?.message || err);
    throw err;
  }
}

/**
 * Writes the files into a new folder and runs the fixed command there as a new unprivileged identity.
 * `abandoned` is checked before each step so nothing starts after the caller gave up.
 */
async function runIsolated(
  box: Box,
  files: { path: string; content: string }[],
  command: string,
  abandoned: () => boolean,
  opts: LabRunOptions,
  readyText: string,
): Promise<string> {
  const dir = `${RUN_ROOT}/${randomUUID()}`; // server-generated, never from input
  const uid = newRunUid();
  const stop = () => {
    if (abandoned()) throw new Error("run abandoned"); // timed out: never start work after cleanup
  };
  stop();
  await box.exec.command(`mkdir -p ${dir}`);
  report(opts, "box_ready", readyText);
  for (const f of files) {
    stop();
    await box.files.write({ path: `${dir}/${f.path}`, content: f.content });
  }
  stop();
  const ready = await box.exec.command(prepareRunCommand(dir, uid));
  // Fail closed: without the restricted identity, learner work does not run at all.
  if (!stdoutOf(ready).includes(READY_MARK)) throw new Error("could not set up the restricted run identity");
  stop();
  report(opts, "running", "Running your work in the sandbox");
  return stdoutOf(await box.exec.command(runAsCommand(dir, uid, command)));
}

async function runInAgentBox(
  files: { path: string; content: string }[],
  command: string,
  opts: LabRunOptions = {},
): Promise<{ stdout: string; durationMs: number } | null> {
  if (!isAgentBoxConfigured() || agentBusy) return null;
  agentBusy = true;
  const lockToken = randomUUID();
  const lock = await acquireLock(AGENT_LOCK_KEY, lockToken, AGENT_LOCK_TTL_MS);
  if (lockIsUnsafe(lock)) {
    agentBusy = false;
    return null; // the box may be in use elsewhere: run in a throwaway box instead
  }
  const started = Date.now();
  let box: Box | null = null;
  let abandoned = false;
  try {
    box = await withTimeout(getAgentBox(), AGENT_GET_TIMEOUT_MS, () => new Error("agent box unreachable"));
    // Checked here, not remembered: this also covers a crash or restart in the middle of an earlier run.
    await sweepAgentBox(box);
    const stdout = await withTimeout(
      runIsolated(box, files, command, () => abandoned, opts, "Professor Cloud's sandbox is awake"),
      RUN_TIMEOUT_MS,
      () => new LabError("timeout", "The sandbox took too long and was stopped.", 504),
    );
    return { stdout, durationMs: Date.now() - started };
  } catch (err: any) {
    if (err instanceof LabError) throw err;
    console.warn("[boxLab] agent box unavailable, using a throwaway box:", err?.message || err);
    agentBoxPromise = null;
    return null;
  } finally {
    abandoned = true;
    // Nothing of this run may reach the next learner: stop its processes and remove its files. A failure is
    // logged and shown in System Status; the sweep before the next run keeps the box out of use until it passes.
    if (box) await sweepAgentBox(box as Box).catch(() => {});
    if (lock === "acquired") await releaseLock(AGENT_LOCK_KEY, lockToken);
    agentBusy = false;
  }
}

/**
 * Hygiene for the agent box (the QStash hygiene job): sweeps and checks the box, but only while holding the box
 * lock, so it never interrupts a learner's run. Returns what happened.
 */
export async function cleanAgentBox(): Promise<"cleaned" | "busy" | "not_configured" | "failed"> {
  if (!isAgentBoxConfigured()) return "not_configured";
  if (agentBusy) return "busy";
  agentBusy = true;
  const token = randomUUID();
  const lock = await acquireLock(AGENT_LOCK_KEY, token, AGENT_GET_TIMEOUT_MS + CLEANUP_TIMEOUT_MS + 10_000);
  try {
    if (lockIsUnsafe(lock)) return "busy";
    const box = await withTimeout(getAgentBox(), AGENT_GET_TIMEOUT_MS, () => new Error("agent box unreachable"));
    await sweepAgentBox(box);
    return "cleaned";
  } catch (err: any) {
    console.warn("[boxLab] agent box hygiene failed:", err?.message || err);
    agentBoxPromise = null;
    return "failed";
  } finally {
    if (lock === "acquired") await releaseLock(AGENT_LOCK_KEY, token);
    agentBusy = false;
  }
}

/** Runs in the agent box when asked and possible, otherwise in a throwaway box. Reports where it ran. */
async function runLab(
  files: { path: string; content: string }[],
  command: string,
  opts: LabRunOptions = {},
): Promise<{ stdout: string; durationMs: number; ranIn: LabRunner }> {
  if (!isBoxLabConfigured()) {
    throw new LabError("not_configured", "The sandbox lab is not configured on this server.", 503);
  }
  if (opts.runner === "agent") {
    const result = await runInAgentBox(files, command, opts);
    if (result) return { ...result, ranIn: "agent" };
  }
  return { ...(await runInLabBox(files, command, opts)), ranIn: "throwaway" };
}

/**
 * Restores the lab snapshot into a fresh deny-all Box, runs the fixed `command` over `files` as an unprivileged
 * identity, and always deletes the box. User input only ever reaches the box as file contents.
 */
async function runInLabBox(files: { path: string; content: string }[], command: string, opts: LabRunOptions = {}): Promise<{ stdout: string; durationMs: number }> {
  if (!isBoxLabConfigured()) {
    throw new LabError("not_configured", "The sandbox lab is not configured on this server.", 503);
  }
  if (activeRuns >= MAX_CONCURRENT) {
    throw new LabError("busy", "All lab sandboxes are busy right now. Try again in a few seconds.", 503);
  }

  activeRuns += 1;
  const started = Date.now();
  let box: Box | null = null;
  let creating: Promise<Box> | null = null;
  let abandoned = false;
  const remove = async (b: Box) => {
    try {
      await withTimeout(b.delete(), CLEANUP_TIMEOUT_MS, () => new Error("delete timed out"));
    } catch (delErr: any) {
      console.warn("[boxLab] box delete failed (the reaper will retry):", delErr?.message || delErr);
    }
  };
  try {
    return await withTimeout(
      (async () => {
        // deny-all: the input is untrusted, and the sandbox needs no network once restored.
        const BoxClass = await loadBox();
        creating = BoxClass.fromSnapshot(snapshotId()!, {
          apiKey: apiKey(),
          name: "cm-lab",
          labels: [LAB_LABEL],
          networkPolicy: { mode: "deny-all" },
        });
        const b = await creating;
        if (abandoned) throw new Error("run abandoned"); // the finally block below owns the late box
        box = b;
        const stdout = await runIsolated(b, files, command, () => abandoned, opts, "A fresh sandbox is ready");
        return { stdout, durationMs: Date.now() - started };
      })(),
      RUN_TIMEOUT_MS,
      () => new LabError("timeout", "The sandbox took too long and was stopped.", 504),
    );
  } catch (err: any) {
    if (err instanceof LabError) throw err;
    console.error("[boxLab] sandbox failure:", err?.message || err);
    throw new LabError("sandbox_failed", "The sandbox could not run the check. Please try again.", 502);
  } finally {
    abandoned = true;
    const late = box ? null : (creating as Promise<Box> | null);
    if (late) {
      // Still being created (or created just now): delete it when it arrives, and keep its slot until then.
      void late.then(remove, () => {}).finally(() => {
        activeRuns -= 1;
      });
    } else {
      activeRuns -= 1;
      if (box) await remove(box);
    }
  }
}

const requireText = (value: unknown, maxBytes: number, emptyMessage: string, label: string): string => {
  if (typeof value !== "string" || !value.trim()) {
    throw new LabError("invalid_input", emptyMessage, 400);
  }
  if (Buffer.byteLength(value, "utf8") > maxBytes) {
    throw new LabError("invalid_input", `${label} is too large (limit ${Math.round(maxBytes / 1000)} KB).`, 413);
  }
  return value;
};

const summarize = (all: LintFinding[], durationMs: number): LintResult => {
  all.sort((a, b) => a.line - b.line || a.column - b.column);
  const counts = {
    errors: all.filter((f) => f.level === "Error").length,
    warnings: all.filter((f) => f.level === "Warning").length,
    informational: all.filter((f) => f.level === "Informational").length,
  };
  return { findings: all.slice(0, MAX_FINDINGS), counts, truncated: all.length > MAX_FINDINGS, durationMs };
};

/** Lints a CloudFormation template (YAML or JSON) with cfn-lint inside an isolated, throwaway Box. */
export async function lintCloudFormation(template: unknown, opts: LabRunOptions = {}): Promise<LintResult> {
  if (!isBoxLabConfigured()) {
    throw new LabError("not_configured", "The sandbox lab is not configured on this server.", 503);
  }
  const text = requireText(template, MAX_TEMPLATE_BYTES, "Paste a CloudFormation template (YAML or JSON) to check.", "Template");
  const { stdout, durationMs, ranIn } = await runLab(
    [{ path: "template.txt", content: text }],
    "timeout 25 cfn-lint --format json template.txt; true",
    opts,
  );
  return { ...summarize(parseCfnLint(stdout), durationMs), ranIn };
}

function parseCfnLint(stdout: string): LintFinding[] {
  const text = stdout.trim();
  if (!text) return [];
  let raw: any[];
  try {
    raw = JSON.parse(text.slice(text.indexOf("[")));
  } catch {
    throw new LabError("sandbox_failed", "The checker returned an unreadable result.", 502);
  }
  return toCfnFindings(raw);
}

function toCfnFindings(raw: any[]): LintFinding[] {
  return raw.map((f: any) => ({
    level: f?.Level === "Warning" || f?.Level === "Informational" ? f.Level : "Error",
    message: String(f?.Message ?? ""),
    ruleId: String(f?.Rule?.Id ?? ""),
    ruleDescription: String(f?.Rule?.Description ?? ""),
    docUrl: String(f?.Rule?.Source ?? ""),
    line: Number(f?.Location?.Start?.LineNumber ?? 0),
    column: Number(f?.Location?.Start?.ColumnNumber ?? 0),
    path: Array.isArray(f?.Location?.Path) ? f.Location.Path.join(".") : "",
  }));
}

/** The JSON after the last "@@RESULT@@" marker a lab runner printed. */
function markedResult(stdout: string, who: string): any {
  const marker = stdout.lastIndexOf("@@RESULT@@");
  if (marker < 0) throw new LabError("sandbox_failed", `${who} returned no result. Please try again.`, 502);
  try {
    return JSON.parse(stdout.slice(marker + "@@RESULT@@".length).trim().split("\n")[0]);
  } catch {
    throw new LabError("sandbox_failed", `${who} returned an unreadable result.`, 502);
  }
}

const templateText = (template: unknown) =>
  requireText(template, MAX_TEMPLATE_BYTES, "Paste a CloudFormation template (YAML or JSON) to check.", "Template");

export interface TemplateCheckup extends LintResult {
  /** Fixed rules applied to the parsed template; null when it could not be parsed. */
  review: TemplateReview | null;
}

export function parseCheckup(stdout: string, durationMs: number): TemplateCheckup {
  const parsed = markedResult(stdout, "The checker");
  const findings = toCfnFindings(Array.isArray(parsed?.lint) ? parsed.lint : []);
  return { ...summarize(findings, durationMs), review: parsed?.template ? reviewTemplate(parsed.template) : null };
}

/** Template Doctor checkup: cfn-lint plus the fixed rules, in one sandbox run. */
export async function checkupTemplate(template: unknown, opts: LabRunOptions = {}): Promise<TemplateCheckup> {
  if (!isBoxLabConfigured()) {
    throw new LabError("not_configured", "The sandbox lab is not configured on this server.", 503);
  }
  const { stdout, durationMs, ranIn } = await runLab(
    [
      { path: "template.txt", content: templateText(template) },
      { path: "cfn_review.py", content: CFN_REVIEW_RUNNER_PY },
    ],
    "timeout 40 python3 cfn_review.py 2>/dev/null; true",
    opts,
  );
  return { ...parseCheckup(stdout, durationMs), ranIn };
}

export interface RehearsalResource {
  logicalId: string;
  type: string;
  physicalId: string;
  /** true or false when the mock was asked whether it exists; null when there is no probe for this type. */
  verified: boolean | null;
}

export interface RehearsalResult {
  created: boolean;
  status: string;
  reason: string;
  resources: RehearsalResource[];
  durationMs: number;
  ranIn?: LabRunner;
}

export function parseRehearsal(stdout: string, durationMs: number): RehearsalResult {
  const parsed = markedResult(stdout, "The practice deploy");
  const status = String(parsed?.status ?? "FAILED").slice(0, 60);
  return {
    created: status === "CREATE_COMPLETE",
    status,
    reason: String(parsed?.reason ?? "").slice(0, 400),
    resources: (Array.isArray(parsed?.resources) ? parsed.resources : []).slice(0, 30).map((r: any) => ({
      logicalId: String(r?.logicalId ?? "").slice(0, 120),
      type: String(r?.type ?? "").slice(0, 120),
      physicalId: String(r?.physicalId ?? "").slice(0, 120),
      verified: typeof r?.verified === "boolean" ? r.verified : null,
    })),
    durationMs,
  };
}

/** Creates the template as a stack in a mock AWS inside the offline sandbox. Nothing touches a real account. */
export async function rehearseTemplate(template: unknown, opts: LabRunOptions = {}): Promise<RehearsalResult> {
  if (!labAvailability().s3Lab) {
    throw new LabError("not_configured", "The practice deploy is not configured on this server.", 503);
  }
  const { stdout, durationMs, ranIn } = await runLab(
    [
      { path: "template.txt", content: templateText(template) },
      { path: "cfn_rehearse.py", content: CFN_REHEARSAL_RUNNER_PY },
    ],
    "timeout 50 python3 cfn_rehearse.py 2>/dev/null; true",
    opts,
  );
  return { ...parseRehearsal(stdout, durationMs), ranIn };
}

/** Lints an IAM policy document with parliament (plus its community auditors) inside a throwaway Box. */
export async function lintIamPolicy(policy: unknown, opts: LabRunOptions = {}): Promise<LintResult> {
  if (!labAvailability().iamPolicy) {
    throw new LabError("not_configured", "The IAM policy lab is not configured on this server.", 503);
  }
  const text = requireText(policy, MAX_POLICY_BYTES, "Paste an IAM policy document (JSON) to check.", "Policy");
  try {
    JSON.parse(text);
  } catch (err: any) {
    // Not worth a sandbox: report the JSON error directly.
    return summarize(
      [{
        level: "Error",
        message: `The policy is not valid JSON: ${String(err?.message || err).slice(0, 200)}`,
        ruleId: "JSON",
        ruleDescription: "IAM policies must be valid JSON documents.",
        docUrl: "https://docs.aws.amazon.com/IAM/latest/UserGuide/reference_policies_grammar.html",
        line: 0,
        column: 0,
        path: "",
      }],
      0,
    );
  }
  const { stdout, durationMs, ranIn } = await runLab(
    [
      { path: "policy.json", content: text },
      { path: "iam_runner.py", content: IAM_LINT_RUNNER_PY },
    ],
    // stderr is merged on purpose: only the @@RESULT@@ line is parsed.
    "timeout 25 python3 iam_runner.py 2>&1; true",
    opts,
  );
  return { ...summarize([...parseParliament(stdout), ...leastPrivilegeFindings(JSON.parse(text))], durationMs), ranIn };
}

const PARLIAMENT_LEVEL: Record<string, LintFinding["level"]> = {
  CRITICAL: "Error",
  HIGH: "Error",
  MEDIUM: "Warning",
  LOW: "Warning",
  INFO: "Informational",
};

function parseParliament(stdout: string): LintFinding[] {
  const marker = stdout.lastIndexOf("@@RESULT@@");
  if (marker < 0) {
    throw new LabError("sandbox_failed", "The IAM checker returned no result. Please try again.", 502);
  }
  let raw: any[];
  try {
    raw = JSON.parse(stdout.slice(marker + "@@RESULT@@".length).trim().split("\n")[0]);
  } catch {
    throw new LabError("sandbox_failed", "The IAM checker returned an unreadable result.", 502);
  }
  // A wildcard policy repeats one issue many times (one per escalation path): keep the first of each.
  const counts = new Map<string, number>();
  for (const f of raw) counts.set(String(f?.issue), (counts.get(String(f?.issue)) || 0) + 1);
  const seen = new Set<string>();
  return raw.filter((f: any) => !seen.has(String(f?.issue)) && seen.add(String(f?.issue))).map((f: any) => {
    const title = String(f?.title || f?.issue || "Policy issue");
    const detail = f?.detail == null ? "" : typeof f.detail === "string" ? f.detail : JSON.stringify(f.detail);
    const repeats = (counts.get(String(f?.issue)) || 1) - 1;
    const text = detail.toLowerCase().startsWith(title.toLowerCase()) ? detail : [title, detail].filter(Boolean).join(": ");
    return {
      level: PARLIAMENT_LEVEL[String(f?.severity || "").toUpperCase()] || "Warning",
      message: `${text.slice(0, 500)}${repeats ? ` (and ${repeats} more like this)` : ""}`,
      ruleId: String(f?.issue ?? ""),
      ruleDescription: String(f?.description ?? "").slice(0, 600),
      docUrl: "https://github.com/duo-labs/parliament",
      line: Number(f?.location?.line ?? 0),
      column: Number(f?.location?.column ?? 0),
      path: "",
    };
  });
}

/** Least-privilege checks parliament does not make (wildcard admin, NotAction allows). */
function leastPrivilegeFindings(policy: any): LintFinding[] {
  const out: LintFinding[] = [];
  const statements = Array.isArray(policy?.Statement) ? policy.Statement : policy?.Statement ? [policy.Statement] : [];
  const asList = (v: unknown): string[] => (Array.isArray(v) ? v.map(String) : v == null ? [] : [String(v)]);
  const docUrl = "https://docs.aws.amazon.com/IAM/latest/UserGuide/best-practices.html#grant-least-privilege";
  statements.forEach((s: any, i: number) => {
    if (s?.Effect !== "Allow") return;
    const actions = asList(s.Action);
    const resources = asList(s.Resource);
    const where = `Statement ${i + 1}${s.Sid ? ` (${s.Sid})` : ""}`;
    const base = { ruleDescription: "Grant only the permissions a task needs.", docUrl, line: 0, column: 0, path: `Statement.${i}` };
    if (actions.includes("*") && resources.includes("*")) {
      out.push({ ...base, level: "Error", ruleId: "FULL_ADMIN", message: `${where} allows every action on every resource (full admin).` });
    } else {
      const serviceWide = actions.filter((a) => /^[a-z0-9-]+:\*$/i.test(a));
      if (serviceWide.length && resources.includes("*")) {
        out.push({ ...base, level: "Warning", ruleId: "SERVICE_WILDCARD", message: `${where} allows ${serviceWide.join(", ")} on every resource. Name the actions and resources it really needs.` });
      }
    }
    if (s.NotAction !== undefined) {
      out.push({ ...base, level: "Warning", ruleId: "ALLOW_NOT_ACTION", message: `${where} uses Allow with NotAction, which grants everything not listed, including future actions.` });
    }
  });
  return out;
}

/**
 * Runs a learner's `aws s3` / `aws s3api` commands against a fresh mock S3 (moto) inside a
 * throwaway Box and grades the resulting bucket state against the challenge.
 */
function knownCheckIds(raw: unknown, checks: { id: string }[]): string[] | undefined {
  return Array.isArray(raw) ? checks.map((c) => c.id).filter((id) => raw.includes(id)) : undefined;
}

export async function runS3Lab(challengeId: unknown, commands: unknown, opts: LabRunOptions = {}): Promise<S3LabResult> {
  if (!labAvailability().s3Lab) {
    throw new LabError("not_configured", "The S3 lab is not configured on this server.", 503);
  }
  const challenge = findS3LabChallenge(challengeId);
  if (!challenge) {
    throw new LabError("invalid_input", "Unknown S3 lab challenge.", 400);
  }
  const lines = (typeof commands === "string" ? commands.split(/\r?\n/) : Array.isArray(commands) ? commands : [])
    .map((c) => String(c ?? "").trim())
    .filter((c) => c && !c.startsWith("#"));
  if (lines.length === 0) {
    throw new LabError("invalid_input", "Enter at least one aws s3 or aws s3api command.", 400);
  }
  if (lines.length > MAX_S3_COMMANDS) {
    throw new LabError("invalid_input", `Use at most ${MAX_S3_COMMANDS} commands per run.`, 400);
  }
  if (lines.some((c) => c.length > MAX_S3_COMMAND_CHARS)) {
    throw new LabError("invalid_input", `Each command must be under ${MAX_S3_COMMAND_CHARS} characters.`, 400);
  }
  const refused = lines.map(s3LineRefusal).find(Boolean);
  if (refused) {
    throw new LabError("invalid_input", refused, 400);
  }

  const { stdout, durationMs, ranIn } = await runLab(
    [
      // Parsed and checked here, once: the runner gets argument lists and never splits a line itself.
      { path: "lab.json", content: JSON.stringify({ commands: lines.map(planS3Line), checks: challenge.checks, setup: challenge.setup || [] }) },
      { path: "lab_runner.py", content: S3_LAB_RUNNER_PY },
      { path: S3_LAB_SEED_FILE, content: "CloudMaster S3 lab sample report\n" },
    ],
    "timeout 50 python3 lab_runner.py 2>/dev/null; true",
    opts,
  );

  const marker = stdout.lastIndexOf("@@RESULT@@");
  if (marker < 0) {
    throw new LabError("sandbox_failed", "The S3 lab returned no result. Please try again.", 502);
  }
  let parsed: { baseline?: unknown; steps: S3LabStep[]; checks: { id: string; passed: boolean }[] };
  try {
    parsed = JSON.parse(stdout.slice(marker + "@@RESULT@@".length).trim().split("\n")[0]);
  } catch {
    throw new LabError("sandbox_failed", "The S3 lab returned an unreadable result.", 502);
  }
  const passedById = new Map(parsed.checks.map((c) => [c.id, Boolean(c.passed)]));
  const checks = challenge.checks.map((c) => ({ id: c.id, label: c.label, passed: passedById.get(c.id) === true }));
  return {
    challengeId: challenge.id,
    baseline: knownCheckIds(parsed.baseline, challenge.checks),
    steps: (parsed.steps || []).map((s) => ({ command: String(s.command), ok: Boolean(s.ok), output: String(s.output ?? ""), passing: knownCheckIds(s.passing, challenge.checks) })),
    checks,
    passed: checks.every((c) => c.passed),
    durationMs,
    ranIn,
  };
}

/** Only throwaway lab boxes may be reaped: never the agent box or anything without the lab label. */
export const isReapable = (b: { id?: string; labels?: string[] }): boolean =>
  Array.isArray(b.labels) &&
  b.labels.includes(LAB_LABEL) &&
  !b.labels.includes(AGENT_LABEL) &&
  b.id !== process.env.AGENT_BOX_ID;

/**
 * Deletes lab boxes that outlived their request (crash, timeout, failed delete).
 * Returns how many were removed.
 */
export async function reapStaleLabBoxes(maxAgeMs = 10 * 60_000): Promise<number> {
  const key = apiKey();
  if (!key) return 0;
  try {
    const BoxClass = await loadBox();
    const boxes = await BoxClass.list({ apiKey: key, label: LAB_LABEL });
    const now = Date.now();
    let reaped = 0;
    for (const b of boxes) {
      // Never touch anything not labelled as a lab box (in particular the long-lived agent box), even if the
      // label filter were ignored by the API.
      if (!isReapable(b)) continue;
      // created_at is unix seconds (tolerate milliseconds)
      const createdMs = b.created_at > 1e12 ? b.created_at : b.created_at * 1000;
      if (now - createdMs < maxAgeMs) continue;
      try {
        const stale = await BoxClass.get(b.id, { apiKey: key });
        await stale.delete();
        reaped += 1;
      } catch (err: any) {
        console.warn(`[boxLab] could not reap ${b.id}:`, err?.message || err);
      }
    }
    return reaped;
  } catch (err: any) {
    console.warn("[boxLab] reaper skipped:", err?.message || err);
    return 0;
  }
}

/** Runs the reaper now and then every few minutes. The timer does not keep the process alive. */
export function startLabReaper(): void {
  if (!apiKey()) return;
  const tick = () => reapStaleLabBoxes().then((n) => n && console.log(`[boxLab] reaped ${n} stale lab box(es)`));
  void tick();
  setInterval(tick, 5 * 60_000).unref();
}
