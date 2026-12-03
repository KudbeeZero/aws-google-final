// Command Coach: fixed, human-written explanations for the AWS CLI lines the S3 labs run, and the tap-to-build
// blocks. Pure: no network and no model. A command it does not know is said to be unknown, never guessed.

export type CommandEffect = "looks" | "changes" | "removes" | "comment" | "unknown";

export interface CommandExplanation {
  line: string;
  effect: CommandEffect;
  text: string;
  /** Something worth stopping to think about before running the line. */
  warning?: string;
  /** Counts toward an incident's "changing commands". */
  counts: boolean;
}

const LOOK_ONLY = /^aws\s+(s3\s+ls\b|s3api\s+(get|list|head)-)/;

/** The one rule for "this only looks around", shared with the incident bonus. */
export const isLookCommand = (line: string): boolean => LOOK_ONLY.test(line.trim());

/** Splits a line the way the sandbox does (quotes group words). Returns null when a quote is left open. */
export function splitCommand(line: string): string[] | null {
  const out: string[] = [];
  let word = "";
  let started = false;
  let quote = "";
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (quote) {
      if (c === quote) quote = "";
      else if (c === "\\" && quote === '"' && (line[i + 1] === '"' || line[i + 1] === "\\")) word += line[++i];
      else word += c;
    } else if (c === "'" || c === '"') {
      quote = c;
      started = true;
    } else if (/\s/.test(c)) {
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

const flag = (argv: string[], name: string): string | undefined => {
  const i = argv.indexOf(name);
  if (i >= 0) return argv[i + 1];
  return argv.find((a) => a.startsWith(`${name}=`))?.slice(name.length + 1);
};

const bucketOf = (argv: string[]) => flag(argv, "--bucket") || argv.find((a) => a.startsWith("s3://"))?.slice(5).split("/")[0] || "the bucket";

interface Said {
  effect: Exclude<CommandEffect, "comment" | "unknown">;
  text: string;
  warning?: string;
}

const says = (effect: Said["effect"], text: string, warning?: string): Said => ({ effect, text, warning });

type Explainer = (argv: string[], bucket: string) => Said;

const publicAccessBlock: Explainer = (argv, b) => {
  const v = flag(argv, "--public-access-block-configuration") || "";
  const off = /=\s*false|:\s*false/i.test(v);
  const all = ["BlockPublicAcls", "IgnorePublicAcls", "BlockPublicPolicy", "RestrictPublicBuckets"].every((k) => new RegExp(`${k}"?\\s*[=:]\\s*true`, "i").test(v));
  return says(
    "changes",
    `Sets Block Public Access on ${b}. ${all ? "All four settings are turned on, so public ACLs and public policies stop working." : "There are four settings; read which ones this line turns on."}`,
    off ? "At least one setting is turned off, which allows public access." : all ? undefined : "Settings you leave out are not turned on.",
  );
};

const bucketPolicy: Explainer = (argv, b) => {
  const v = flag(argv, "--policy") || "";
  const open = /"Principal"\s*:\s*(\{\s*"AWS"\s*:\s*)?"\*"/.test(v);
  return says("changes", `Replaces the bucket policy on ${b}, the rules for who may use it.`, open ? 'Principal "*" means everyone on the internet.' : undefined);
};

const versioning: Explainer = (argv, b) => {
  const v = flag(argv, "--versioning-configuration") || "";
  if (/Suspended/i.test(v)) return says("changes", `Suspends versioning on ${b}.`, "New overwrites and deletes can no longer be undone.");
  if (/Enabled/i.test(v)) return says("changes", `Turns on versioning for ${b}: from now on, overwritten and deleted objects keep their earlier versions.`);
  return says("changes", `Changes the versioning setting on ${b}. It takes Status=Enabled or Status=Suspended.`);
};

const encryption: Explainer = (argv, b) => {
  const v = flag(argv, "--server-side-encryption-configuration") || "";
  const how = /aws:kms/.test(v) ? " using AWS KMS keys (SSE-KMS)" : /AES256/.test(v) ? " using S3-managed keys (SSE-S3)" : "";
  return says("changes", `Sets default encryption on ${b}${how}: new objects are encrypted without asking.`);
};

const lifecycle: Explainer = (argv, b) => {
  const days = /"Expiration"\s*:\s*\{\s*"Days"\s*:\s*(\d+)/.exec(flag(argv, "--lifecycle-configuration") || "")?.[1];
  return says(
    "changes",
    `Replaces the lifecycle rules on ${b}.${days ? ` Objects the rule covers expire after ${days} days.` : " Rules move or expire objects on a schedule."}`,
    days ? "Expiry deletes data on a schedule." : undefined,
  );
};

const tagging: Explainer = (argv, b) => {
  const tags = [...(flag(argv, "--tagging") || "").matchAll(/Key"?\s*[=:]\s*"?([\w.:/-]+)"?\s*,\s*"?Value"?\s*[=:]\s*"?([\w.:/-]+)/g)].map((m) => `${m[1]}=${m[2]}`);
  return says("changes", `Sets the tags on ${b}${tags.length ? ` to ${tags.join(", ")}` : ""}. Tags label resources, for example to see who pays.`, "This replaces every tag already on the bucket.");
};

const copy: Explainer = (argv) => {
  const [from, to] = argv.slice(3).filter((a) => !a.startsWith("--"));
  const move = argv[2] === "mv";
  if (!from || !to) return says("changes", `${move ? "Moves" : "Copies"} a file. It needs a source and a destination.`);
  if (!to.startsWith("s3://")) return says(move ? "removes" : "changes", `Downloads ${from} to ${to}${move ? " and removes it from the bucket" : ". The bucket is not changed, but the line still counts as a command"}.`);
  return says(move ? "removes" : "changes", `${move ? "Moves" : "Copies"} ${from} to ${to}${move ? ", removing the original" : ". An object already at that key is overwritten"}.`);
};

const remove: Explainer = (argv) => {
  const target = argv.find((a) => a.startsWith("s3://")) || "the object";
  const many = argv.includes("--recursive");
  return says("removes", many ? `Deletes every object under ${target}.` : `Deletes ${target}.`, "Without versioning a delete cannot be undone.");
};

const get = (what: string): Explainer => (_a, b) => says("looks", `Reads ${what} of ${b}. Nothing changes. An error often means it was never set.`);

const S3: Record<string, Explainer> = {
  ls: (argv) => {
    const target = argv.find((a) => a.startsWith("s3://"));
    return says("looks", target ? `Lists what is in ${target}. Nothing changes.` : "Lists your buckets. Nothing changes.");
  },
  mb: (_a, b) => says("changes", `Creates the bucket ${b}.`),
  rb: (argv, b) => says("removes", `Removes the bucket ${b}.`, argv.includes("--force") ? "--force deletes every object in it first." : undefined),
  cp: copy,
  mv: copy,
  rm: remove,
  sync: (argv) => says(argv.includes("--delete") ? "removes" : "changes", "Copies whatever differs between two places.", argv.includes("--delete") ? "--delete also removes files that only exist at the destination." : undefined),
};

const S3API: Record<string, Explainer> = {
  "create-bucket": (_a, b) => says("changes", `Creates the bucket ${b}.`),
  "delete-bucket": (_a, b) => says("removes", `Removes the bucket ${b}.`),
  "list-buckets": () => says("looks", "Lists your buckets. Nothing changes."),
  "list-objects": (_a, b) => says("looks", `Lists the objects in ${b}. Nothing changes.`),
  "list-objects-v2": (_a, b) => says("looks", `Lists the objects in ${b}. Nothing changes.`),
  "list-object-versions": (_a, b) => says("looks", `Lists every stored version of the objects in ${b}. Nothing changes.`),
  "head-bucket": (_a, b) => says("looks", `Checks that ${b} exists and you can reach it. Nothing changes.`),
  "head-object": (argv, b) => says("looks", `Reads the details of ${flag(argv, "--key") || "an object"} in ${b}. Nothing changes.`),
  "get-object": (argv, b) => says("looks", `Downloads ${flag(argv, "--key") || "an object"} from ${b}. The bucket is not changed.`),
  "get-bucket-policy": get("the bucket policy"),
  "get-public-access-block": get("the Block Public Access settings"),
  "get-bucket-versioning": get("the versioning setting"),
  "get-bucket-encryption": get("the default encryption"),
  "get-bucket-tagging": get("the tags"),
  "get-bucket-lifecycle-configuration": get("the lifecycle rules"),
  "get-bucket-acl": get("the access control list"),
  "put-bucket-policy": bucketPolicy,
  "put-public-access-block": publicAccessBlock,
  "put-bucket-versioning": versioning,
  "put-bucket-encryption": encryption,
  "put-bucket-tagging": tagging,
  "put-bucket-lifecycle-configuration": lifecycle,
  "put-bucket-acl": (argv, b) => says("changes", `Sets the access control list on ${b}.`, /public/.test(flag(argv, "--acl") || "") ? "A public ACL lets anyone on the internet in." : undefined),
  "put-object": (argv, b) => says("changes", `Uploads ${flag(argv, "--key") || "an object"} to ${b}.`),
  "copy-object": (argv, b) => says("changes", `Copies an object into ${b} as ${flag(argv, "--key") || "a new key"}.`),
  "delete-bucket-policy": (_a, b) => says("removes", `Removes the bucket policy from ${b}, including anything it granted or denied. Objects are not touched.`),
  "delete-public-access-block": (_a, b) => says("removes", `Removes the Block Public Access settings from ${b}.`, "This takes protection away."),
  "delete-bucket-encryption": (_a, b) => says("removes", `Removes the default encryption setting from ${b}.`),
  "delete-bucket-tagging": (_a, b) => says("removes", `Removes every tag from ${b}.`),
  "delete-bucket-lifecycle": (_a, b) => says("removes", `Removes the lifecycle rules from ${b}.`),
  "delete-object": (argv, b) => says("removes", `Deletes ${flag(argv, "--key") || "an object"} from ${b}.`, "Without versioning a delete cannot be undone."),
  "delete-objects": (_a, b) => says("removes", `Deletes several objects from ${b}.`, "Without versioning a delete cannot be undone."),
};

export function explainCommand(raw: string): CommandExplanation {
  const line = raw.trim();
  if (!line || line.startsWith("#")) return { line, effect: "comment", text: "A note. It is not run.", counts: false };
  const counts = !isLookCommand(line);
  const unknown = (text: string): CommandExplanation => ({ line, effect: "unknown", text, counts });
  const argv = splitCommand(line);
  if (!argv) return unknown("A quote is opened and never closed, so the lab cannot read this line.");
  if (argv[0] !== "aws" || (argv[1] !== "s3" && argv[1] !== "s3api")) return unknown("Only aws s3 and aws s3api commands run in this lab.");
  const table = argv[1] === "s3" ? S3 : S3API;
  const name = argv[2] || "";
  const explain = Object.prototype.hasOwnProperty.call(table, name) ? table[name] : undefined;
  if (!explain) return unknown(name ? `No explanation is written for "${argv[1]} ${name}" yet.` : "The command is not finished.");
  return { line, counts, ...explain(argv, bucketOf(argv)) };
}

export const explainScript = (script: string): CommandExplanation[] =>
  script
    .split(/\r?\n/)
    .map(explainCommand)
    .filter((e) => e.effect !== "comment");

// ---------------------------------------------------------------- Tap to build

export interface Blank {
  id: string;
  label: string;
  /** Chips to tap. Without options the learner types the value. */
  options?: string[];
}

export interface CommandBlock {
  id: string;
  label: string;
  group: "Look" | "Fix and build" | "Remove";
  blanks: Blank[];
  build: (bucket: string, v: Record<string, string>) => string;
}

const api = (name: string, bucket: string) => `aws s3api ${name} --bucket ${bucket}`;
const plain = (id: string, label: string, group: CommandBlock["group"], build: (b: string) => string): CommandBlock => ({ id, label, group, blanks: [], build });
const ON_OFF = ["true", "false"];

export const COMMAND_BLOCKS: CommandBlock[] = [
  plain("ls", "List files", "Look", (b) => `aws s3 ls s3://${b} --recursive`),
  plain("get-policy", "Read the bucket policy", "Look", (b) => api("get-bucket-policy", b)),
  plain("get-bpa", "Read Block Public Access", "Look", (b) => api("get-public-access-block", b)),
  plain("get-versioning", "Read versioning", "Look", (b) => api("get-bucket-versioning", b)),
  plain("get-encryption", "Read encryption", "Look", (b) => api("get-bucket-encryption", b)),
  plain("get-tags", "Read tags", "Look", (b) => api("get-bucket-tagging", b)),
  plain("get-lifecycle", "Read lifecycle rules", "Look", (b) => api("get-bucket-lifecycle-configuration", b)),
  plain("create", "Create the bucket", "Fix and build", (b) => api("create-bucket", b)),
  {
    id: "upload",
    label: "Upload report.txt",
    group: "Fix and build",
    blanks: [{ id: "key", label: "Save it as (key)" }],
    build: (b, v) => `aws s3 cp report.txt s3://${b}/${v.key}`,
  },
  {
    id: "versioning",
    label: "Set versioning",
    group: "Fix and build",
    blanks: [{ id: "status", label: "Status", options: ["Enabled", "Suspended"] }],
    build: (b, v) => `${api("put-bucket-versioning", b)} --versioning-configuration Status=${v.status}`,
  },
  {
    id: "bpa",
    label: "Set Block Public Access",
    group: "Fix and build",
    blanks: [
      { id: "acls", label: "BlockPublicAcls and IgnorePublicAcls", options: ON_OFF },
      { id: "policies", label: "BlockPublicPolicy and RestrictPublicBuckets", options: ON_OFF },
    ],
    build: (b, v) => `${api("put-public-access-block", b)} --public-access-block-configuration BlockPublicAcls=${v.acls},IgnorePublicAcls=${v.acls},BlockPublicPolicy=${v.policies},RestrictPublicBuckets=${v.policies}`,
  },
  {
    id: "encryption",
    label: "Set default encryption",
    group: "Fix and build",
    blanks: [{ id: "algorithm", label: "Algorithm", options: ["AES256", "aws:kms"] }],
    build: (b, v) => `${api("put-bucket-encryption", b)} --server-side-encryption-configuration '${JSON.stringify({ Rules: [{ ApplyServerSideEncryptionByDefault: { SSEAlgorithm: v.algorithm } }] })}'`,
  },
  {
    id: "tag",
    label: "Tag the bucket",
    group: "Fix and build",
    blanks: [
      { id: "key", label: "Tag key" },
      { id: "value", label: "Tag value" },
    ],
    build: (b, v) => `${api("put-bucket-tagging", b)} --tagging 'TagSet=[{Key=${v.key},Value=${v.value}}]'`,
  },
  {
    id: "lifecycle",
    label: "Expire old objects",
    group: "Fix and build",
    blanks: [{ id: "days", label: "After how many days", options: ["7", "30", "90", "365"] }],
    build: (b, v) => `${api("put-bucket-lifecycle-configuration", b)} --lifecycle-configuration '${JSON.stringify({ Rules: [{ ID: `expire-${v.days}`, Status: "Enabled", Filter: { Prefix: "" }, Expiration: { Days: Number(v.days) } }] })}'`,
  },
  plain("delete-policy", "Remove the bucket policy", "Remove", (b) => api("delete-bucket-policy", b)),
  {
    id: "delete-object",
    label: "Delete a file",
    group: "Remove",
    blanks: [{ id: "key", label: "Which file (key)" }],
    build: (b, v) => `aws s3 rm s3://${b}/${v.key}`,
  },
];

/** A typed blank may only hold characters that are safe in a key or tag, so a block never builds a broken line. */
export const cleanBlank = (value: string): string => value.replace(/[^\w.\-/=+@:]/g, "").slice(0, 100);

export const blockReady = (block: CommandBlock, values: Record<string, string>): boolean => block.blanks.every((b) => Boolean(values[b.id]));

/** Adds a built line at the end of the script, on its own line. */
export const appendLine = (script: string, line: string): string => `${script}${script && !script.endsWith("\n") ? "\n" : ""}${line}\n`;
