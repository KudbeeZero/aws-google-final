// Professor Cloud Missions: fixed, human-reviewed hands-on tasks. Shared by the UI (brief, reward shown up
// front) and the server (grading). Nothing here is random and no model ever decides the result.
import type { AwsPillarId } from "../types/workforce";

export type MissionKind = "mission" | "incident" | "doctor";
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
  /** For S3 missions and incidents: the mock-S3 challenge that sets up and grades the bucket state. */
  s3ChallengeId?: string;
  /** "incident": the sandbox starts broken and the learner repairs it. "doctor": a sick CloudFormation template to
   * heal. Unset means a build mission. */
  kind?: MissionKind;
  /** Doctor challenges only: resource types the healed template must still contain. */
  keeps?: string[];
  /** Logical ids of a doctor challenge's resources, used to refuse AI fixes for a copy of the challenge. */
  resourceIds?: string[];
  /** Incidents and doctor challenges: what the learner is told is wrong. */
  symptom?: string;
  /** Incidents only: a first clear using at most this many changing commands also pays parBonusXp. */
  par?: number;
  parBonusXp?: number;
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
  {
    id: "i-open-bucket",
    kind: "incident",
    title: "Customer files are public",
    lab: "s3",
    pillar: "security",
    domainId: "security-compliance",
    xp: 100,
    par: 2,
    parBonusXp: 40,
    symptom: "A researcher reports that anyone on the internet can download customers/export.csv from cm-incident-files.",
    scenario: "Close the exposure on cm-incident-files without losing the data. Looking around (ls, get-..., list-..., head-...) is free; only commands that change something count.",
    examTie: "S3 Block Public Access overrides public bucket policies and ACLs. It is the standard answer for stopping public exposure.",
    hints: [
      "Start by reading the bucket policy: aws s3api get-bucket-policy --bucket cm-incident-files",
      "Two things are wrong: the policy itself, and the setting that should have blocked it.",
      "Look at delete-bucket-policy and put-public-access-block.",
    ],
    starter: "aws s3api get-bucket-policy --bucket cm-incident-files\naws s3api get-public-access-block --bucket cm-incident-files\n# These only look around. Add your fix below, then press Run my fix.\n",
    s3ChallengeId: "incident-open-bucket",
    checks: [
      { id: "bpa", label: "All four Block Public Access settings are on" },
      { id: "policy", label: "No bucket policy grants access to everyone" },
      { id: "data", label: "customers/export.csv is still there" },
    ],
  },
  {
    id: "i-no-undo",
    kind: "incident",
    title: "Deletes cannot be undone",
    lab: "s3",
    pillar: "reliability",
    domainId: "cloud-technology",
    xp: 100,
    par: 2,
    parBonusXp: 40,
    symptom: "Someone deleted orders/latest.csv from cm-incident-orders and nobody can get it back.",
    scenario: "Make sure deletes and overwrites can be undone from now on, then put the file back: upload the local file report.txt to orders/latest.csv. Looking around is free; only commands that change something count.",
    examTie: "S3 versioning keeps earlier versions, so an accidental delete or overwrite can be recovered (Reliability).",
    hints: [
      "Check the current setting: aws s3api get-bucket-versioning --bucket cm-incident-orders",
      "Turn protection on before you upload.",
      "put-bucket-versioning takes --versioning-configuration Status=Enabled; aws s3 cp uploads a file.",
    ],
    starter: "aws s3 ls s3://cm-incident-orders --recursive\naws s3api get-bucket-versioning --bucket cm-incident-orders\n# These only look around. Add your fix below, then press Run my fix.\n",
    s3ChallengeId: "incident-no-undo",
    checks: [
      { id: "versioning", label: "Versioning is enabled" },
      { id: "restored", label: "orders/latest.csv is back" },
      { id: "data", label: "orders/archive.csv is still there" },
    ],
  },
  {
    id: "i-storage-bill",
    kind: "incident",
    title: "The storage bill keeps growing",
    lab: "s3",
    pillar: "cost_optimization",
    domainId: "billing-pricing",
    xp: 100,
    par: 2,
    parBonusXp: 40,
    symptom: "Finance says cm-incident-logs grows every month: old logs are never removed and nobody knows which team owns the bucket.",
    scenario: "Expire objects after 30 days with a lifecycle rule and tag the bucket cost-center=analytics. Keep the current log file. Looking around is free; only commands that change something count.",
    examTie: "Lifecycle rules remove or move old objects automatically, and cost allocation tags show who spends (Cost Optimization).",
    hints: [
      "See what is configured: aws s3api get-bucket-lifecycle-configuration --bucket cm-incident-logs",
      "One command sets the lifecycle rule, another sets the tags.",
      "A rule needs ID, Status Enabled, an empty Filter and Expiration Days 30.",
    ],
    starter: "aws s3 ls s3://cm-incident-logs --recursive\naws s3api get-bucket-lifecycle-configuration --bucket cm-incident-logs\n# These only look around. Add your fix below, then press Run my fix.\n",
    s3ChallengeId: "incident-storage-bill",
    checks: [
      { id: "lifecycle", label: "Objects expire after 30 days" },
      { id: "tag", label: "The bucket is tagged cost-center=analytics" },
      { id: "data", label: "logs/current.log is still there" },
    ],
  },
  {
    id: "d-open-website",
    kind: "doctor",
    title: "The wide-open website bucket",
    lab: "template",
    pillar: "security",
    domainId: "security-compliance",
    xp: 80,
    symptom: "This template publishes a bucket that anyone can read, with nothing stopping it.",
    scenario: "Heal the template: remove the public access, block it for good and declare default encryption. Keep the bucket, and finish with no cfn-lint errors.",
    examTie: "Block Public Access and encryption at rest are core answers for protecting data in S3.",
    hints: ["The AccessControl line makes the bucket public.", "PublicAccessBlockConfiguration has four settings.", "BucketEncryption takes ServerSideEncryptionConfiguration with SSEAlgorithm AES256 or aws:kms."],
    starter: `AWSTemplateFormatVersion: "2010-09-09"
Description: Website assets
Resources:
  SiteBucket:
    Type: AWS::S3::Bucket
    Properties:
      AccessControl: PublicRead
      OwnershipControls:
        Rules:
          - ObjectOwnership: BucketOwnerPreferred
`,
    keeps: ["AWS::S3::Bucket"],
    resourceIds: ["SiteBucket"],
    checks: [
      { id: "lint", label: "cfn-lint reports no errors" },
      { id: "keeps", label: "The bucket is still in the template" },
      { id: "s3-public-acl", label: "The bucket ACL is not public" },
      { id: "s3-public-access-block", label: "All four Block Public Access settings are on" },
      { id: "s3-encryption", label: "Default encryption is declared" },
    ],
  },
  {
    id: "d-fragile-database",
    kind: "doctor",
    title: "The fragile database",
    lab: "template",
    pillar: "reliability",
    domainId: "cloud-technology",
    xp: 100,
    symptom: "One failed Availability Zone or one bad query would lose this database, and it answers to the internet.",
    scenario: "Heal the template: survive a zone failure, keep a week of backups, encrypt the storage and take it off the public internet. Keep the database, and finish with no cfn-lint errors.",
    examTie: "Multi-AZ is for availability, backups are for recovery: the exam expects you to tell them apart.",
    hints: ["Four settings under Properties need attention.", "MultiAZ and BackupRetentionPeriod are reliability settings.", "StorageEncrypted and PubliclyAccessible are security settings."],
    starter: `AWSTemplateFormatVersion: "2010-09-09"
Description: Orders database
Resources:
  OrdersDb:
    Type: AWS::RDS::DBInstance
    DeletionPolicy: Snapshot
    UpdateReplacePolicy: Snapshot
    Properties:
      Engine: mysql
      DBInstanceClass: db.t3.micro
      AllocatedStorage: "20"
      MasterUsername: admin
      ManageMasterUserPassword: true
      MultiAZ: false
      BackupRetentionPeriod: 0
      PubliclyAccessible: true
`,
    keeps: ["AWS::RDS::DBInstance"],
    resourceIds: ["OrdersDb"],
    checks: [
      { id: "lint", label: "cfn-lint reports no errors" },
      { id: "keeps", label: "The database is still in the template" },
      { id: "rds-multi-az", label: "Multi-AZ is on" },
      { id: "rds-backups", label: "Backups are kept for at least 7 days" },
      { id: "rds-encrypted", label: "Storage is encrypted" },
      { id: "rds-private", label: "The database is not publicly accessible" },
    ],
  },
  {
    id: "d-forever-logs",
    kind: "doctor",
    title: "Logs kept forever",
    lab: "template",
    pillar: "cost_optimization",
    domainId: "billing-pricing",
    xp: 80,
    symptom: "Nothing in this stack ever deletes old data, so the bill only grows.",
    scenario: "Heal the template: give the log group a retention period and the archive bucket a lifecycle rule. Keep both resources, and finish with no cfn-lint errors.",
    examTie: "Retention periods and lifecycle rules are the standard answers for controlling storage cost.",
    hints: ["The log group needs one property.", "RetentionInDays accepts fixed values such as 7, 30 or 90.", "A lifecycle rule needs Status: Enabled and, for example, ExpirationInDays."],
    starter: `AWSTemplateFormatVersion: "2010-09-09"
Description: Application logs
Resources:
  AppLogs:
    Type: AWS::Logs::LogGroup
    Properties:
      LogGroupName: /cm/app
  ArchiveBucket:
    Type: AWS::S3::Bucket
`,
    keeps: ["AWS::Logs::LogGroup", "AWS::S3::Bucket"],
    resourceIds: ["AppLogs", "ArchiveBucket"],
    checks: [
      { id: "lint", label: "cfn-lint reports no errors" },
      { id: "keeps", label: "The log group and the bucket are still there" },
      { id: "logs-retention", label: "Logs have a retention period" },
      { id: "s3-lifecycle", label: "A lifecycle rule manages old objects" },
    ],
  },
];

export const missionKind = (m: Mission): MissionKind => m.kind || "mission";

export const findMission = (id: unknown): Mission | undefined =>
  typeof id === "string" ? MISSIONS.find((m) => m.id === id) : undefined;
