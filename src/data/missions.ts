// Professor Cloud Missions: fixed, human-reviewed hands-on tasks. Shared by the UI (brief, reward shown up
// front) and the server (grading). Nothing here is random and no model ever decides the result.
import type { AwsPillarId } from "../types/workforce";

export type MissionLab = "s3" | "iam" | "template";

export interface MissionCheckDef {
  id: string;
  label: string;
}

export interface Mission {
  id: string;
  title: string;
  lab: MissionLab;
  pillar: AwsPillarId;
  domainId: "cloud-concepts" | "security-compliance" | "cloud-technology" | "billing-pricing";
  /** XP paid once, on the first clear. Shown before the learner starts. */
  xp: number;
  scenario: string;
  examTie: string;
  hints: string[];
  /** What the learner starts from in the editor. */
  starter: string;
  /** Every check the server runs, in display order. */
  checks: MissionCheckDef[];
  /** For the S3 mission: the mock-S3 challenge that grades the bucket state. */
  s3ChallengeId?: string;
}

export const MISSION_BUCKET = "cm-mission-reports";

export const MISSIONS: Mission[] = [
  {
    id: "m-audit-bucket",
    title: "Build the audit-logs bucket",
    lab: "s3",
    pillar: "reliability",
    domainId: "security-compliance",
    xp: 60,
    scenario:
      "The compliance team needs a bucket for audit logs. Create cm-mission-audit with versioning on, all four Block Public Access settings on, and default encryption set to SSE-KMS. Use aws s3 / aws s3api commands, one per line.",
    examTie: "Versioning, Block Public Access and default encryption are the standard answers for protecting S3 data.",
    hints: [
      "Start with aws s3api create-bucket --bucket cm-mission-audit.",
      "Versioning, Block Public Access and encryption each have their own put-... command.",
      "The encryption rule uses SSEAlgorithm aws:kms.",
    ],
    starter: "aws s3api create-bucket --bucket cm-mission-audit\n",
    s3ChallengeId: "mission-audit-bucket",
    checks: [
      { id: "exists", label: "Bucket cm-mission-audit exists" },
      { id: "versioning", label: "Versioning is enabled" },
      { id: "bpa", label: "All four Block Public Access settings are on" },
      { id: "kms", label: "Default encryption is SSE-KMS" },
    ],
  },
  {
    id: "m-least-reader",
    title: "Least-privilege report reader",
    lab: "iam",
    pillar: "security",
    domainId: "security-compliance",
    xp: 80,
    scenario: `An app must read objects in the bucket ${MISSION_BUCKET} and nothing else. Write the IAM policy (JSON). It must pass the linter with no errors, allow only s3:GetObject, and only on the objects in that one bucket.`,
    examTie: "Least privilege: grant only the actions and resources a task needs.",
    hints: [
      "One statement with Effect Allow is enough.",
      "Object ARNs end with /* after the bucket name.",
      "Avoid wildcards in Action and do not use Resource \"*\".",
    ],
    starter: `{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": "s3:*",
      "Resource": "*"
    }
  ]
}
`,
    checks: [
      { id: "lint", label: "The IAM linter reports no errors" },
      { id: "actions", label: "Only s3:GetObject is allowed" },
      { id: "resource", label: `Only arn:aws:s3:::${MISSION_BUCKET}/* is allowed` },
      { id: "no-deny-tricks", label: "No NotAction or NotResource in Allow statements" },
    ],
  },
  {
    id: "m-encrypted-template",
    title: "Fix the unencrypted template",
    lab: "template",
    pillar: "operational_excellence",
    domainId: "cloud-technology",
    xp: 100,
    scenario:
      "This CloudFormation template creates a bucket with no protection. Fix it so the bucket has default encryption (BucketEncryption) and versioning enabled. It must pass cfn-lint with no errors.",
    examTie: "Infrastructure as code makes secure settings repeatable (Operational Excellence, Security).",
    hints: [
      "Add BucketEncryption under the bucket's Properties.",
      "ServerSideEncryptionConfiguration takes a list of rules with SSEAlgorithm.",
      "VersioningConfiguration needs Status: Enabled.",
    ],
    starter: `AWSTemplateFormatVersion: "2010-09-09"
Description: Reports bucket
Resources:
  ReportsBucket:
    Type: AWS::S3::Bucket
    Properties:
      BucketName: cm-mission-template
`,
    checks: [
      { id: "lint", label: "cfn-lint reports no errors" },
      { id: "bucket", label: "The template still defines an S3 bucket" },
      { id: "encryption", label: "BucketEncryption is set" },
      { id: "versioning", label: "VersioningConfiguration Status is Enabled" },
    ],
  },
];

export const findMission = (id: unknown): Mission | undefined =>
  typeof id === "string" ? MISSIONS.find((m) => m.id === id) : undefined;
