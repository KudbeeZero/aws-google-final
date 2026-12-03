// Hands-on S3 lab challenges. Shared by the UI (to show the brief) and the server (to grade).
// Each run starts a fresh mock S3 (moto) inside an isolated Upstash Box, runs the learner's
// `aws s3` / `aws s3api` commands against it, then checks the resulting bucket state.

export type S3LabCheck =
  | { id: string; label: string; type: "bucket_exists"; bucket: string }
  | { id: string; label: string; type: "versioning"; bucket: string }
  | { id: string; label: string; type: "object_exists"; bucket: string; key: string }
  | { id: string; label: string; type: "public_access_block"; bucket: string }
  | { id: string; label: string; type: "no_public_policy"; bucket: string }
  | { id: string; label: string; type: "kms_encryption"; bucket: string }
  | { id: string; label: string; type: "tag"; bucket: string; key: string; value: string }
  | { id: string; label: string; type: "lifecycle_expiration"; bucket: string; days: number };

export interface S3LabChallenge {
  id: string;
  title: string;
  level: "Starter" | "Core" | "Stretch";
  examTie: string;
  brief: string;
  hints: string[];
  checks: S3LabCheck[];
  /** Fixed commands (argv lists) the server runs first to leave the mock account broken. Never learner input. */
  setup?: string[][];
}

export const S3_LAB_SEED_FILE = "report.txt";

export const S3_LAB_CHALLENGES: S3LabChallenge[] = [
  {
    id: "versioned-audit-logs",
    title: "Versioned audit logs",
    level: "Starter",
    examTie: "S3 versioning protects against accidental overwrites and deletes (Reliability, Security).",
    brief:
      "Create the bucket cm-audit-logs, turn on versioning, and upload the file report.txt to the key 2026/report.txt.",
    hints: [
      "aws s3 mb s3://cm-audit-logs",
      "aws s3api put-bucket-versioning --bucket cm-audit-logs --versioning-configuration Status=Enabled",
      "aws s3 cp report.txt s3://cm-audit-logs/2026/report.txt",
    ],
    checks: [
      { id: "exists", label: "Bucket cm-audit-logs exists", type: "bucket_exists", bucket: "cm-audit-logs" },
      { id: "versioning", label: "Versioning is enabled", type: "versioning", bucket: "cm-audit-logs" },
      { id: "object", label: "2026/report.txt is uploaded", type: "object_exists", bucket: "cm-audit-logs", key: "2026/report.txt" },
    ],
  },
  {
    id: "locked-down-data",
    title: "Lock down sensitive data",
    level: "Core",
    examTie: "Block Public Access and SSE-KMS are the default answers for 'keep S3 data private and encrypted' (Security).",
    brief:
      "Create the bucket cm-private-data, turn on all four Block Public Access settings, and set default encryption to SSE-KMS (aws:kms).",
    hints: [
      "aws s3api create-bucket --bucket cm-private-data",
      "aws s3api put-public-access-block --bucket cm-private-data --public-access-block-configuration BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true",
      "aws s3api put-bucket-encryption --bucket cm-private-data --server-side-encryption-configuration '{\"Rules\":[{\"ApplyServerSideEncryptionByDefault\":{\"SSEAlgorithm\":\"aws:kms\"}}]}'",
    ],
    checks: [
      { id: "exists", label: "Bucket cm-private-data exists", type: "bucket_exists", bucket: "cm-private-data" },
      { id: "bpa", label: "All four Block Public Access settings are on", type: "public_access_block", bucket: "cm-private-data" },
      { id: "kms", label: "Default encryption is SSE-KMS", type: "kms_encryption", bucket: "cm-private-data" },
    ],
  },
  {
    id: "tag-and-expire",
    title: "Tag and expire temporary uploads",
    level: "Stretch",
    examTie: "Cost allocation tags and lifecycle expiration are core Cost Optimization tools.",
    brief:
      "Create the bucket cm-temp-uploads, tag it env=dev, and add an enabled lifecycle rule that expires objects after 30 days.",
    hints: [
      "aws s3 mb s3://cm-temp-uploads",
      "aws s3api put-bucket-tagging --bucket cm-temp-uploads --tagging 'TagSet=[{Key=env,Value=dev}]'",
      "aws s3api put-bucket-lifecycle-configuration --bucket cm-temp-uploads --lifecycle-configuration '{\"Rules\":[{\"ID\":\"expire-30\",\"Status\":\"Enabled\",\"Filter\":{\"Prefix\":\"\"},\"Expiration\":{\"Days\":30}}]}'",
    ],
    checks: [
      { id: "exists", label: "Bucket cm-temp-uploads exists", type: "bucket_exists", bucket: "cm-temp-uploads" },
      { id: "tag", label: "Tagged env=dev", type: "tag", bucket: "cm-temp-uploads", key: "env", value: "dev" },
      { id: "lifecycle", label: "Objects expire after 30 days", type: "lifecycle_expiration", bucket: "cm-temp-uploads", days: 30 },
    ],
  },
];

// Graded by Professor Cloud Missions only (not listed in the S3 Lab picker).
export const MISSION_S3_CHALLENGES: S3LabChallenge[] = [
  {
    id: "mission-audit-bucket",
    title: "Mission: the audit-logs bucket",
    level: "Core",
    examTie: "Versioning, Block Public Access and default encryption are the standard S3 data-protection trio (Security, Reliability).",
    brief:
      "Create the bucket cm-mission-audit, turn on versioning, turn on all four Block Public Access settings, and set default encryption to SSE-KMS (aws:kms).",
    hints: [
      "Start with aws s3api create-bucket.",
      "Versioning, Block Public Access and encryption each have their own put-... command.",
      "The encryption setting takes a JSON rule with SSEAlgorithm aws:kms.",
    ],
    checks: [
      { id: "exists", label: "Bucket cm-mission-audit exists", type: "bucket_exists", bucket: "cm-mission-audit" },
      { id: "versioning", label: "Versioning is enabled", type: "versioning", bucket: "cm-mission-audit" },
      { id: "bpa", label: "All four Block Public Access settings are on", type: "public_access_block", bucket: "cm-mission-audit" },
      { id: "kms", label: "Default encryption is SSE-KMS", type: "kms_encryption", bucket: "cm-mission-audit" },
    ],
  },
  incident(
    "incident-open-bucket",
    "cm-incident-files",
    [
      ["aws", "s3", "cp", S3_LAB_SEED_FILE, "s3://cm-incident-files/customers/export.csv"],
      ["aws", "s3api", "put-public-access-block", "--bucket", "cm-incident-files", "--public-access-block-configuration", "BlockPublicAcls=false,IgnorePublicAcls=false,BlockPublicPolicy=false,RestrictPublicBuckets=false"],
      ["aws", "s3api", "put-bucket-policy", "--bucket", "cm-incident-files", "--policy", JSON.stringify({ Version: "2012-10-17", Statement: [{ Sid: "PublicRead", Effect: "Allow", Principal: "*", Action: "s3:GetObject", Resource: "arn:aws:s3:::cm-incident-files/*" }] })],
    ],
    [
      { id: "bpa", label: "All four Block Public Access settings are on", type: "public_access_block", bucket: "cm-incident-files" },
      { id: "policy", label: "No bucket policy grants access to everyone", type: "no_public_policy", bucket: "cm-incident-files" },
      { id: "data", label: "customers/export.csv is still there", type: "object_exists", bucket: "cm-incident-files", key: "customers/export.csv" },
    ],
  ),
  incident(
    "incident-no-undo",
    "cm-incident-orders",
    [["aws", "s3", "cp", S3_LAB_SEED_FILE, "s3://cm-incident-orders/orders/archive.csv"]],
    [
      { id: "versioning", label: "Versioning is enabled", type: "versioning", bucket: "cm-incident-orders" },
      { id: "restored", label: "orders/latest.csv is back", type: "object_exists", bucket: "cm-incident-orders", key: "orders/latest.csv" },
      { id: "data", label: "orders/archive.csv is still there", type: "object_exists", bucket: "cm-incident-orders", key: "orders/archive.csv" },
    ],
  ),
  incident(
    "incident-storage-bill",
    "cm-incident-logs",
    [["aws", "s3", "cp", S3_LAB_SEED_FILE, "s3://cm-incident-logs/logs/current.log"]],
    [
      { id: "lifecycle", label: "Objects expire after 30 days", type: "lifecycle_expiration", bucket: "cm-incident-logs", days: 30 },
      { id: "tag", label: "The bucket is tagged cost-center=analytics", type: "tag", bucket: "cm-incident-logs", key: "cost-center", value: "analytics" },
      { id: "data", label: "logs/current.log is still there", type: "object_exists", bucket: "cm-incident-logs", key: "logs/current.log" },
    ],
  ),
];

/** An incident challenge: creates the bucket, then breaks it with the given commands. The brief lives with the mission. */
function incident(id: string, bucket: string, breakIt: string[][], checks: S3LabCheck[]): S3LabChallenge {
  return { id, title: "Incident", level: "Core", examTie: "", brief: "", hints: [], checks, setup: [["aws", "s3api", "create-bucket", "--bucket", bucket], ...breakIt] };
}

export const findS3LabChallenge = (id: unknown): S3LabChallenge | undefined =>
  S3_LAB_CHALLENGES.find((c) => c.id === id) || MISSION_S3_CHALLENGES.find((c) => c.id === id);
