// What a learner's `aws s3` line may touch inside a sandbox: only files in its own run folder. The server refuses
// a bad line here before anything reaches a box, and the runner inside the box (S3_LAB_RUNNER_PY in
// services/labScripts.ts) applies the same rules again. Keep the two in step: tests/unit/s3Guard.test.ts runs the
// same cases through both.

// Flags the lab controls, or that load arguments from somewhere the path rules cannot see. The AWS CLI accepts
// abbreviated flags, so any shortening of these is refused too.
const BLOCKED_FLAGS = ["--endpoint-url", "--profile", "--debug", "--cli-input-json", "--cli-input-yaml"];

export const FLAG_REFUSAL = "That flag is managed by the lab.";
export const PATH_REFUSAL = "Use file names in the lab folder only (no absolute paths, ~, $ or ..).";

/** Splits a line the way Python's shlex.split does. Null when a quote or escape is left open. */
export function splitCommand(line: string): string[] | null {
  const out: string[] = [];
  let word = "";
  let started = false;
  let quote = "";
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (quote) {
      if (c === quote) quote = "";
      else if (quote === '"' && c === "\\" && (line[i + 1] === '"' || line[i + 1] === "\\")) word += line[++i];
      else word += c;
    } else if (c === "'" || c === '"') {
      quote = c;
      started = true;
    } else if (c === "\\") {
      if (i + 1 >= line.length) return null;
      word += line[++i];
      started = true;
    } else if (/[ \t\r\n]/.test(c)) {
      if (started) out.push(word);
      word = "";
      started = false;
    } else {
      word += c;
      started = true;
    }
  }
  if (quote) return null;
  if (started) out.push(word);
  return out;
}

const blockedFlag = (arg: string): boolean => {
  if (!arg.startsWith("--")) return false;
  const name = arg.split("=")[0];
  return name.length > 2 && BLOCKED_FLAGS.some((f) => f.startsWith(name));
};

const escapes = (path: string): boolean => /^[/~\\]/.test(path) || path.split(/[/\\]/).includes("..");

const outsideLabFolder = (arg: string): boolean => {
  const value = arg.startsWith("--") && arg.includes("=") ? arg.slice(arg.indexOf("=") + 1) : arg;
  // No prefix is exempt: "s3://.." is an ordinary relative path wherever the CLI expects a local file.
  if (escapes(value)) return true;
  // file:// can sit inside shorthand syntax, and the CLI expands ~ and $VARIABLES in it.
  return value
    .split(/fileb?:\/\//)
    .slice(1)
    .some((rest) => rest.includes("$") || escapes(rest.split(/[,\]}\s]/)[0]));
};

/** Why this command line must not run, or null. Lines that are not aws s3 commands are left to the runner. */
export function s3LineRefusal(line: string): string | null {
  const argv = splitCommand(line);
  if (!argv || argv[0] !== "aws" || (argv[1] !== "s3" && argv[1] !== "s3api")) return null;
  if (argv.some(blockedFlag)) return FLAG_REFUSAL;
  if (argv.slice(2).some(outsideLabFolder)) return PATH_REFUSAL;
  return null;
}
