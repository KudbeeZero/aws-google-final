// What a learner's `aws s3` line may ask for. This file is the only place those rules live: the server parses and
// checks each line, and the runner inside the box receives argument lists and never splits a line itself.
//
// These rules are the first layer, not the boundary. The AWS CLI rewrites some values after any check (it expands
// variables and ~ in file arguments), so the boundary is the restricted identity in services/boxIsolation.ts.

// Flags the lab controls, or that load arguments from somewhere the path rules cannot see. The AWS CLI accepts
// abbreviated flags, so any shortening of these is refused too.
const BLOCKED_FLAGS = ["--endpoint-url", "--profile", "--debug", "--cli-input-json", "--cli-input-yaml"];

export const FLAG_REFUSAL = "That flag is managed by the lab.";
export const PATH_REFUSAL = "Use file names in the lab folder only (no absolute paths, web addresses, ~, $ or ..).";
export const PARSE_REFUSAL = "Could not parse this line: check for an open quote or a trailing backslash.";
export const NOT_S3_REFUSAL = "Only 'aws s3 ...' and 'aws s3api ...' commands run in this lab.";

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
  if (arg === "--") return true; // would turn the endpoint the lab appends into a plain argument
  if (!arg.startsWith("--")) return false;
  const name = arg.split("=")[0];
  return name.length > 2 && BLOCKED_FLAGS.some((f) => f.startsWith(name));
};

const escapes = (path: string): boolean => /^[/~\\]/.test(path) || path.split(/[/\\]/).includes("..");

const outsideLabFolder = (arg: string): boolean => {
  const value = arg.startsWith("--") && arg.includes("=") ? arg.slice(arg.indexOf("=") + 1) : arg;
  // The CLI expands $VARIABLES in file arguments after this check, so no argument may carry one.
  if (/[$\x00-\x1f]/.test(arg)) return true;
  // The CLI can fetch a value from a web address.
  if (/^https?:\/\//i.test(value) || /@=https?:\/\//i.test(value)) return true;
  // No prefix is exempt: "s3://.." is an ordinary relative path wherever the CLI expects a local file.
  if (escapes(value)) return true;
  // file:// can sit inside shorthand syntax, and the CLI expands ~ in it.
  return value
    .split(/fileb?:\/\//)
    .slice(1)
    .some((rest) => escapes(rest.split(/[,\]}\s]/)[0]));
};

/** Why this command line must not run, or null. Lines that are not aws s3 commands are left to the runner. */
export function s3LineRefusal(line: string): string | null {
  const argv = splitCommand(line);
  if (!argv || argv[0] !== "aws" || (argv[1] !== "s3" && argv[1] !== "s3api")) return null;
  if (argv.some(blockedFlag)) return FLAG_REFUSAL;
  if (argv.slice(2).some(outsideLabFolder)) return PATH_REFUSAL;
  return null;
}

/** One line as the runner receives it: an argument list to execute, or the reason it will not run. */
export interface S3Step {
  line: string;
  argv: string[] | null;
  error?: string;
}

export function planS3Line(line: string): S3Step {
  const argv = splitCommand(line);
  if (!argv) return { line, argv: null, error: PARSE_REFUSAL };
  if (argv.length < 3 || argv[0] !== "aws" || (argv[1] !== "s3" && argv[1] !== "s3api")) return { line, argv: null, error: NOT_S3_REFUSAL };
  const refusal = s3LineRefusal(line);
  return refusal ? { line, argv: null, error: refusal } : { line, argv };
}
