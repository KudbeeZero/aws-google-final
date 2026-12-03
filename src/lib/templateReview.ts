// Template Doctor: fixed, human-written checks over a parsed CloudFormation template. Shared by the server (grading)
// and the UI. Pure: no network, no box, no model. A value the template computes at deploy time (Ref, Fn::If, ...)
// is "unknown", never guessed, and a pillar with nothing to check is "not assessed" rather than scored.
import type { AwsPillarId } from "../types/workforce.js";

export type RuleStatus = "pass" | "fail" | "unknown";

export interface RuleResult {
  ruleId: string;
  pillar: AwsPillarId;
  status: RuleStatus;
  /** Logical id of the resource in the template. */
  resource: string;
  title: string;
  why: string;
  fix: string;
  docUrl: string;
}

export interface PillarScore {
  pillar: AwsPillarId;
  passed: number;
  failed: number;
  /** 0 to 100 over the checks that could be decided; null when there were none. */
  score: number | null;
}

export interface TemplateReview {
  results: RuleResult[];
  pillars: PillarScore[];
  resourceTypes: string[];
  /** Every resource in the template, so a proposed fix cannot pass by deleting or switching off a resource. */
  resources: { id: string; type: string; condition: string }[];
  /** Any cfn-lint settings written inside the template (they can silence findings). */
  lintSettings: string;
  /** Settings that make AWS delete stored data on a schedule, in plain words. */
  deletions: string[];
}

export const PILLAR_IDS: AwsPillarId[] = ["security", "reliability", "operational_excellence", "cost_optimization", "performance_efficiency", "sustainability"];

type Props = Record<string, unknown>;

interface Rule {
  id: string;
  pillar: AwsPillarId;
  types: string[];
  title: string;
  why: string;
  fix: string;
  docUrl: string;
  check: (props: Props) => RuleStatus;
}

const isObject = (v: unknown): v is Props => Boolean(v) && typeof v === "object" && !Array.isArray(v);

/** True for a value CloudFormation only knows at deploy time: { Ref } or { "Fn::..." }. */
const isDynamic = (v: unknown): boolean => isObject(v) && Object.keys(v).length === 1 && /^(Ref|Condition|Fn::)/.test(Object.keys(v)[0]);

const asList = (v: unknown): unknown[] => (Array.isArray(v) ? v : v === undefined ? [] : [v]);

/** CloudFormation accepts booleans and numbers written as strings. */
const bool = (v: unknown): boolean | undefined => (v === true || v === "true" ? true : v === false || v === "false" ? false : undefined);

const requiredTrue = (v: unknown): RuleStatus => (isDynamic(v) ? "unknown" : bool(v) === true ? "pass" : "fail");

const BPA_KEYS = ["BlockPublicAcls", "IgnorePublicAcls", "BlockPublicPolicy", "RestrictPublicBuckets"];

function iamStatements(props: Props): unknown[] | "unknown" {
  const documents: unknown[] = [];
  if (props.PolicyDocument !== undefined) documents.push(props.PolicyDocument);
  for (const p of asList(props.Policies)) {
    if (isDynamic(p)) return "unknown";
    if (isObject(p)) documents.push(p.PolicyDocument);
  }
  const statements: unknown[] = [];
  for (const d of documents) {
    if (typeof d === "string" || isDynamic(d)) return "unknown";
    if (isObject(d)) statements.push(...asList(d.Statement));
  }
  return statements;
}

function noWildcardGrant(props: Props): RuleStatus {
  if (isDynamic(props.ManagedPolicyArns)) return "unknown";
  if (asList(props.ManagedPolicyArns).some((a) => typeof a === "string" && a.endsWith(":policy/AdministratorAccess"))) return "fail";
  const statements = iamStatements(props);
  if (statements === "unknown") return "unknown";
  let unsure = false;
  for (const s of statements) {
    if (!isObject(s) || isDynamic(s)) {
      unsure = true;
      continue;
    }
    if (s.Effect !== "Allow") continue;
    const actions = asList(s.Action);
    const wide = actions.some((a) => typeof a === "string" && (a === "*" || /^[a-z0-9-]+:\*$/i.test(a)));
    if (s.NotAction !== undefined || (wide && asList(s.Resource).includes("*"))) return "fail";
    if (actions.some(isDynamic)) unsure = true;
  }
  return unsure ? "unknown" : "pass";
}

const ADMIN_PORTS = [22, 3389];

function noOpenAdminPort(props: Props): RuleStatus {
  if (isDynamic(props.SecurityGroupIngress)) return "unknown";
  let unsure = false;
  for (const r of asList(props.SecurityGroupIngress)) {
    if (!isObject(r) || isDynamic(r)) {
      unsure = true;
      continue;
    }
    const cidr = r.CidrIp ?? r.CidrIpv6;
    if (isDynamic(cidr)) {
      unsure = true;
      continue;
    }
    if (cidr !== "0.0.0.0/0" && cidr !== "::/0") continue;
    if (String(r.IpProtocol) === "-1") return "fail";
    if (isDynamic(r.FromPort) || isDynamic(r.ToPort)) {
      unsure = true;
      continue;
    }
    const from = Number(r.FromPort);
    const to = Number(r.ToPort ?? r.FromPort);
    if (ADMIN_PORTS.some((p) => from <= p && p <= to)) return "fail";
  }
  return unsure ? "unknown" : "pass";
}

const S3_DOCS = "https://docs.aws.amazon.com/AmazonS3/latest/userguide/";
const RDS_DOCS = "https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/";

export const TEMPLATE_RULES: Rule[] = [
  {
    id: "s3-public-access-block",
    pillar: "security",
    types: ["AWS::S3::Bucket"],
    title: "All four Block Public Access settings are on",
    why: "Block Public Access overrides public ACLs and bucket policies. It is the standard answer for stopping accidental exposure.",
    fix: "Add PublicAccessBlockConfiguration with all four settings set to true.",
    docUrl: `${S3_DOCS}access-control-block-public-access.html`,
    check: (p) => {
      const c = p.PublicAccessBlockConfiguration;
      if (isDynamic(c)) return "unknown";
      if (!isObject(c)) return "fail";
      const each = BPA_KEYS.map((k) => requiredTrue(c[k]));
      return each.includes("fail") ? "fail" : each.includes("unknown") ? "unknown" : "pass";
    },
  },
  {
    id: "s3-public-acl",
    pillar: "security",
    types: ["AWS::S3::Bucket"],
    title: "The bucket ACL is not public",
    why: "A public ACL lets anyone on the internet reach the bucket's objects.",
    fix: "Remove AccessControl, or set it to Private.",
    docUrl: `${S3_DOCS}acl-overview.html`,
    check: (p) => (isDynamic(p.AccessControl) ? "unknown" : String(p.AccessControl ?? "").startsWith("PublicRead") ? "fail" : "pass"),
  },
  {
    id: "s3-encryption",
    pillar: "security",
    types: ["AWS::S3::Bucket"],
    title: "Default encryption is declared",
    why: "S3 encrypts new objects by default, but declaring BucketEncryption makes the choice explicit and lets you require KMS keys.",
    fix: "Add BucketEncryption with a ServerSideEncryptionConfiguration rule.",
    docUrl: `${S3_DOCS}bucket-encryption.html`,
    check: (p) => (isDynamic(p.BucketEncryption) ? "unknown" : isObject(p.BucketEncryption) ? "pass" : "fail"),
  },
  {
    id: "s3-versioning",
    pillar: "reliability",
    types: ["AWS::S3::Bucket"],
    title: "Versioning is enabled",
    why: "Versioning keeps earlier copies, so an accidental delete or overwrite can be undone.",
    fix: "Add VersioningConfiguration with Status: Enabled.",
    docUrl: `${S3_DOCS}Versioning.html`,
    check: (p) => {
      const v = p.VersioningConfiguration;
      if (isDynamic(v) || (isObject(v) && isDynamic(v.Status))) return "unknown";
      return isObject(v) && v.Status === "Enabled" ? "pass" : "fail";
    },
  },
  {
    id: "s3-lifecycle",
    pillar: "cost_optimization",
    types: ["AWS::S3::Bucket"],
    title: "A lifecycle rule manages old objects",
    why: "Without a lifecycle rule every object is stored, and paid for, forever.",
    fix: "Add LifecycleConfiguration with an enabled rule that expires or moves old objects.",
    docUrl: `${S3_DOCS}object-lifecycle-mgmt.html`,
    check: (p) => {
      const l = p.LifecycleConfiguration;
      if (isDynamic(l)) return "unknown";
      return isObject(l) && asList(l.Rules).some((r) => isObject(r) && r.Status === "Enabled") ? "pass" : "fail";
    },
  },
  {
    id: "iam-no-wildcard",
    pillar: "security",
    types: ["AWS::IAM::Role", "AWS::IAM::Policy", "AWS::IAM::ManagedPolicy", "AWS::IAM::User", "AWS::IAM::Group"],
    title: "No service-wide or full-admin grant on every resource",
    why: "Least privilege: grant only the actions and resources a task needs.",
    fix: "Name the actions and the resource ARNs, and remove AdministratorAccess and NotAction.",
    docUrl: "https://docs.aws.amazon.com/IAM/latest/UserGuide/best-practices.html#grant-least-privilege",
    check: noWildcardGrant,
  },
  {
    id: "sg-no-open-admin",
    pillar: "security",
    types: ["AWS::EC2::SecurityGroup"],
    title: "SSH and RDP are not open to the internet",
    why: "Port 22 or 3389 open to 0.0.0.0/0 invites password guessing from anywhere.",
    fix: "Limit the source range, or use Systems Manager Session Manager instead of an open port.",
    docUrl: "https://docs.aws.amazon.com/vpc/latest/userguide/vpc-security-groups.html",
    check: noOpenAdminPort,
  },
  {
    id: "rds-encrypted",
    pillar: "security",
    types: ["AWS::RDS::DBInstance"],
    title: "Database storage is encrypted",
    why: "Encryption at rest protects the data and its backups, and cannot be switched on in place later.",
    fix: "Set StorageEncrypted: true.",
    docUrl: `${RDS_DOCS}Overview.Encryption.html`,
    check: (p) => requiredTrue(p.StorageEncrypted),
  },
  {
    id: "rds-private",
    pillar: "security",
    types: ["AWS::RDS::DBInstance"],
    title: "The database is not publicly accessible",
    why: "A database belongs in private subnets, reached only by your application.",
    fix: "Set PubliclyAccessible: false.",
    docUrl: `${RDS_DOCS}USER_VPC.WorkingWithRDSInstanceinaVPC.html`,
    check: (p) => (bool(p.PubliclyAccessible) === false ? "pass" : bool(p.PubliclyAccessible) === true ? "fail" : "unknown"),
  },
  {
    id: "rds-multi-az",
    pillar: "reliability",
    types: ["AWS::RDS::DBInstance"],
    title: "Multi-AZ is on",
    why: "Multi-AZ keeps a standby in another Availability Zone and fails over automatically.",
    fix: "Set MultiAZ: true.",
    docUrl: `${RDS_DOCS}Concepts.MultiAZ.html`,
    check: (p) => requiredTrue(p.MultiAZ),
  },
  {
    id: "rds-backups",
    pillar: "reliability",
    types: ["AWS::RDS::DBInstance"],
    title: "Automated backups are kept for at least a week",
    why: "Point-in-time recovery only reaches back as far as the backup retention period.",
    fix: "Set BackupRetentionPeriod to 7 or more.",
    docUrl: `${RDS_DOCS}USER_WorkingWithAutomatedBackups.html`,
    check: (p) => (isDynamic(p.BackupRetentionPeriod) ? "unknown" : Number(p.BackupRetentionPeriod) >= 7 ? "pass" : "fail"),
  },
  {
    id: "dynamodb-pitr",
    pillar: "reliability",
    types: ["AWS::DynamoDB::Table"],
    title: "Point-in-time recovery is on",
    why: "It lets you restore the table to any moment in the retention window after a bad write.",
    fix: "Add PointInTimeRecoverySpecification with PointInTimeRecoveryEnabled: true.",
    docUrl: "https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/Point-in-time-recovery.html",
    check: (p) => {
      const s = p.PointInTimeRecoverySpecification;
      if (isDynamic(s)) return "unknown";
      return isObject(s) ? requiredTrue(s.PointInTimeRecoveryEnabled) : "fail";
    },
  },
  {
    id: "logs-retention",
    pillar: "cost_optimization",
    types: ["AWS::Logs::LogGroup"],
    title: "Logs have a retention period",
    why: "Log groups keep data forever unless you say otherwise, and you pay to store it.",
    fix: "Set RetentionInDays.",
    docUrl: "https://docs.aws.amazon.com/AmazonCloudWatch/latest/logs/Working-with-log-groups-and-streams.html",
    check: (p) => (isDynamic(p.RetentionInDays) ? "unknown" : Number(p.RetentionInDays) > 0 ? "pass" : "fail"),
  },
  {
    id: "lambda-tracing",
    pillar: "operational_excellence",
    types: ["AWS::Lambda::Function"],
    title: "Tracing is active",
    why: "AWS X-Ray shows where a request spends its time and where it fails.",
    fix: "Add TracingConfig with Mode: Active.",
    docUrl: "https://docs.aws.amazon.com/lambda/latest/dg/services-xray.html",
    check: (p) => {
      const t = p.TracingConfig;
      if (isDynamic(t) || (isObject(t) && isDynamic(t.Mode))) return "unknown";
      return isObject(t) && t.Mode === "Active" ? "pass" : "fail";
    },
  },
  {
    id: "lambda-arm64",
    pillar: "sustainability",
    types: ["AWS::Lambda::Function"],
    title: "The function runs on arm64 (Graviton)",
    why: "Graviton does the same work with less energy, usually at a lower price.",
    fix: "Add Architectures: [arm64] if the code and its libraries support it.",
    docUrl: "https://docs.aws.amazon.com/lambda/latest/dg/foundation-arch.html",
    check: (p) => (isDynamic(p.Architectures) ? "unknown" : asList(p.Architectures).includes("arm64") ? "pass" : "fail"),
  },
];

/** Every Metadata entry that configures cfn-lint, top level and per resource, as one comparable string. */
function lintSettingsOf(template: unknown): string {
  if (!isObject(template)) return "";
  const found: string[] = [];
  const look = (where: string, holder: unknown) => {
    if (!isObject(holder) || !isObject(holder.Metadata)) return;
    for (const [key, value] of Object.entries(holder.Metadata)) if (/cfn.?lint/i.test(key)) found.push(`${where}:${key}:${JSON.stringify(value)}`);
  };
  look("", template);
  if (isObject(template.Resources)) for (const [name, resource] of Object.entries(template.Resources)) look(name, resource);
  return found.sort().join("\n").slice(0, 4000);
}

/** What a resource's settings will delete over time. */
function deletionsOf(name: string, type: string, props: Props): string[] {
  const days = (v: unknown) => (isDynamic(v) ? "a number of days set at deploy time" : `${String(v).slice(0, 20)} days`);
  if (type === "AWS::Logs::LogGroup" && props.RetentionInDays !== undefined) return [`${name}: log entries are deleted after ${days(props.RetentionInDays)}`];
  if (type === "AWS::DynamoDB::Table" && isObject(props.TimeToLiveSpecification) && bool(props.TimeToLiveSpecification.Enabled) !== false) return [`${name}: items are deleted when their time to live passes`];
  if (type !== "AWS::S3::Bucket" || !isObject(props.LifecycleConfiguration)) return [];
  const out: string[] = [];
  for (const rule of asList(props.LifecycleConfiguration.Rules)) {
    if (!isObject(rule) || rule.Status === "Disabled") continue;
    if (rule.ExpirationInDays !== undefined) out.push(`${name}: objects are deleted after ${days(rule.ExpirationInDays)}`);
    if (rule.ExpirationDate !== undefined) out.push(`${name}: objects are deleted on a set date`);
    const old = isObject(rule.NoncurrentVersionExpiration) ? rule.NoncurrentVersionExpiration.NoncurrentDays : rule.NoncurrentVersionExpirationInDays;
    if (old !== undefined) out.push(`${name}: old object versions are deleted after ${days(old)}`);
  }
  return out;
}

export function reviewTemplate(template: unknown): TemplateReview {
  const resources = isObject(template) && isObject(template.Resources) ? template.Resources : {};
  const results: RuleResult[] = [];
  const types: string[] = [];
  const listed: TemplateReview["resources"] = [];
  const deletions: string[] = [];
  for (const [name, resource] of Object.entries(resources).slice(0, 200)) {
    if (!isObject(resource) || typeof resource.Type !== "string") continue;
    types.push(resource.Type);
    listed.push({ id: name.slice(0, 80), type: resource.Type.slice(0, 120), condition: typeof resource.Condition === "string" ? resource.Condition.slice(0, 80) : "" });
    const props = isObject(resource.Properties) ? resource.Properties : {};
    deletions.push(...deletionsOf(name.slice(0, 80), resource.Type, props));
    for (const rule of TEMPLATE_RULES) {
      if (!rule.types.includes(resource.Type)) continue;
      const { id, pillar, title, why, fix, docUrl } = rule;
      results.push({ ruleId: id, pillar, status: isDynamic(resource.Properties) ? "unknown" : rule.check(props), resource: name.slice(0, 80), title, why, fix, docUrl });
    }
  }
  const pillars = PILLAR_IDS.map((pillar) => {
    const mine = results.filter((r) => r.pillar === pillar);
    const passed = mine.filter((r) => r.status === "pass").length;
    const failed = mine.filter((r) => r.status === "fail").length;
    return { pillar, passed, failed, score: passed + failed ? Math.round((passed / (passed + failed)) * 100) : null };
  });
  return { results, pillars, resourceTypes: types, resources: listed, lintSettings: lintSettingsOf(template), deletions: deletions.slice(0, 20) };
}

/** True when the template has at least one resource the rule applies to and every such resource passes. */
export const rulePassed = (review: TemplateReview | null | undefined, ruleId: string): boolean => {
  const mine = review?.results.filter((r) => r.ruleId === ruleId) || [];
  return mine.length > 0 && mine.every((r) => r.status === "pass");
};

export interface CheckupLike {
  findings: { ruleId: string; path: string; message: string; level: string }[];
  review: TemplateReview | null;
}

/** Problems in a checkup, keyed so the same problem on the same resource matches between two runs. */
export function openProblems(checkup: CheckupLike): Map<string, string> {
  const out = new Map<string, string>();
  for (const r of checkup.review?.results || []) if (r.status === "fail") out.set(`${r.ruleId}|${r.resource}`, `${r.resource}: ${r.title}`);
  for (const f of checkup.findings) if (f.level === "Error") out.set(`${f.ruleId}|${f.path}`, `${f.ruleId}: ${f.message}`);
  return out;
}

export function compareCheckups(before: CheckupLike, after: CheckupLike): { fixed: string[]; remaining: number; added: string[] } {
  const was = openProblems(before);
  const now = openProblems(after);
  // A rule that can no longer be decided is not "fixed": only a pass (or a removed resource) counts.
  const unsure = new Set((after.review?.results || []).filter((r) => r.status === "unknown").map((r) => `${r.ruleId}|${r.resource}`));
  // If the new version cannot even be parsed, earlier problems vanished from view, not from the template.
  const readable = !before.review || Boolean(after.review);
  return {
    fixed: [...was].filter(([k]) => readable && !now.has(k) && !unsure.has(k)).map(([, v]) => v),
    remaining: now.size,
    added: [...now].filter(([k]) => !was.has(k)).map(([, v]) => v),
  };
}
