// Hands-on S3 lab challenges. Shared by the UI (to show the brief) and the server (to grade).
// Each run starts a fresh mock S3 (moto) inside an isolated Upstash Box, runs the learner's
// `aws s3` / `aws s3api` commands against it, then checks the resulting bucket state.

export type S3LabCheck =
  | { id: string; label: string; type: "bucket_exists"; bucket: string }
  | { id: string; label: string; type: "versioning"; bucket: string }
  | { id: string; label: string; type: "object_exists"; bucket: string; key: string }
  | { id: string; label: string; type: "public_access_block"; bucket: string }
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
];

export const findS3LabChallenge = (id: unknown): S3LabChallenge | undefined =>
  S3_LAB_CHALLENGES.find((c) => c.id === id) || MISSION_S3_CHALLENGES.find((c) => c.id === id);
