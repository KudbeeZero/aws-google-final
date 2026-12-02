// Upstash Box sandbox labs. SERVER-SIDE ONLY.
//
// Each request restores a pre-built snapshot (cfn-lint already installed) into a fresh, network-isolated
// Box, runs the tool on the learner's template, and deletes the box. Restored boxes are not auto-expiring,
// so they carry a label and a reaper removes any that outlive a crashed request.
import { Box } from "@upstash/box";

export const LAB_LABEL = "cloudmaster-lab";
const MAX_TEMPLATE_BYTES = 40_000;
const MAX_FINDINGS = 50;
const RUN_TIMEOUT_MS = 60_000;
const MAX_CONCURRENT = Number(process.env.BOX_LAB_MAX_CONCURRENT) || 3;
let activeRuns = 0;

export type LabErrorCode = "not_configured" | "busy" | "invalid_input" | "timeout" | "sandbox_failed";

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
}

const apiKey = () => process.env.UPSTASH_BOX_API_KEY?.replace(/^"|"$/g, "");
const snapshotId = () => process.env.BOX_CFN_LINT_SNAPSHOT_ID?.replace(/^"|"$/g, "");

/** True when both the Box API key and the pre-built cfn-lint snapshot id are configured. */
export const isBoxLabConfigured = (): boolean => Boolean(apiKey() && snapshotId());

const withTimeout = <T>(promise: Promise<T>, ms: number, onTimeout: () => Error): Promise<T> =>
  new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(onTimeout()), ms);
    promise.then(
      (v) => { clearTimeout(timer); resolve(v); },
      (e) => { clearTimeout(timer); reject(e); },
    );
  });

/** Lints a CloudFormation template (YAML or JSON) with cfn-lint inside an isolated, throwaway Box. */
export async function lintCloudFormation(template: unknown): Promise<LintResult> {
  if (!isBoxLabConfigured()) {
    throw new LabError("not_configured", "The sandbox lab is not configured on this server.", 503);
  }
  if (typeof template !== "string" || !template.trim()) {
    throw new LabError("invalid_input", "Paste a CloudFormation template (YAML or JSON) to check.", 400);
  }
  if (Buffer.byteLength(template, "utf8") > MAX_TEMPLATE_BYTES) {
    throw new LabError("invalid_input", `Template is too large (limit ${MAX_TEMPLATE_BYTES / 1000} KB).`, 413);
  }
  if (activeRuns >= MAX_CONCURRENT) {
    throw new LabError("busy", "All lab sandboxes are busy right now. Try again in a few seconds.", 503);
  }

  activeRuns += 1;
  const started = Date.now();
  let box: Box | null = null;
  try {
    return await withTimeout(
      (async () => {
        // deny-all: the template is untrusted input, and the sandbox needs no network once restored.
        box = await Box.fromSnapshot(snapshotId()!, {
          apiKey: apiKey(),
          name: "cm-lab",
          labels: [LAB_LABEL],
          networkPolicy: { mode: "deny-all" },
        });
        // The template is written as a file, never interpolated into a shell command.
        await box.files.write({ path: "template.txt", content: template });
        const run = await box.exec.command("timeout 25 cfn-lint --format json template.txt; true");
        return parseCfnLint(String((run as any)._stdout ?? (run as any).output ?? ""), Date.now() - started);
      })(),
      RUN_TIMEOUT_MS,
      () => new LabError("timeout", "The sandbox took too long and was stopped.", 504),
    );
  } catch (err: any) {
    if (err instanceof LabError) throw err;
    console.error("[boxLab] sandbox failure:", err?.message || err);
    throw new LabError("sandbox_failed", "The sandbox could not run the check. Please try again.", 502);
  } finally {
    activeRuns -= 1;
    if (box) {
      try {
        await withTimeout((box as Box).delete(), 15_000, () => new Error("delete timed out"));
      } catch (delErr: any) {
        console.warn("[boxLab] box delete failed (the reaper will retry):", delErr?.message || delErr);
      }
    }
  }
}

function parseCfnLint(stdout: string, durationMs: number): LintResult {
  let raw: any[] = [];
  const text = stdout.trim();
  if (text) {
    try {
      raw = JSON.parse(text.slice(text.indexOf("[")));
    } catch {
      throw new LabError("sandbox_failed", "The checker returned an unreadable result.", 502);
    }
  }
  const all: LintFinding[] = raw.map((f: any) => ({
    level: f?.Level === "Warning" || f?.Level === "Informational" ? f.Level : "Error",
    message: String(f?.Message ?? ""),
    ruleId: String(f?.Rule?.Id ?? ""),
    ruleDescription: String(f?.Rule?.Description ?? ""),
    docUrl: String(f?.Rule?.Source ?? ""),
    line: Number(f?.Location?.Start?.LineNumber ?? 0),
    column: Number(f?.Location?.Start?.ColumnNumber ?? 0),
    path: Array.isArray(f?.Location?.Path) ? f.Location.Path.join(".") : "",
  }));
  all.sort((a, b) => a.line - b.line || a.column - b.column);
  const counts = {
    errors: all.filter((f) => f.level === "Error").length,
    warnings: all.filter((f) => f.level === "Warning").length,
    informational: all.filter((f) => f.level === "Informational").length,
  };
  return { findings: all.slice(0, MAX_FINDINGS), counts, truncated: all.length > MAX_FINDINGS, durationMs };
}

/**
 * Deletes lab boxes that outlived their request (crash, timeout, failed delete).
 * Returns how many were removed.
 */
export async function reapStaleLabBoxes(maxAgeMs = 10 * 60_000): Promise<number> {
  const key = apiKey();
  if (!key) return 0;
  try {
    const boxes = await Box.list({ apiKey: key, label: LAB_LABEL });
    const now = Date.now();
    let reaped = 0;
    for (const b of boxes) {
      // created_at is unix seconds (tolerate milliseconds)
      const createdMs = b.created_at > 1e12 ? b.created_at : b.created_at * 1000;
      if (now - createdMs < maxAgeMs) continue;
      try {
        const stale = await Box.get(b.id, { apiKey: key });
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
