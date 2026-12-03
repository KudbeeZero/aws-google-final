// "Learn this check": one human-written lesson for every check a lab can show. Worked examples use other names
// than the task, so the learner still has to carry the idea across. No model writes any of this.
import { TEMPLATE_RULES } from "../lib/templateReview";
import type { Mission } from "./missions";
import { findS3LabChallenge, type S3LabCheck } from "./s3Labs";

export interface Lesson {
  means: string;
  why: string;
  trap: string;
  example: string;
  docUrl?: string;
}

const S3 = "https://docs.aws.amazon.com/AmazonS3/latest/userguide/";
const IAM = "https://docs.aws.amazon.com/IAM/latest/UserGuide/";
const CFN = "https://docs.aws.amazon.com/AWSCloudFormation/latest/UserGuide/";

export const S3_LESSONS: Record<S3LabCheck["type"], Lesson> = {
  bucket_exists: {
    means: "A bucket with exactly this name has to be there when the run ends.",
    why: "Everything in S3 lives in a bucket, and bucket names are unique across all of AWS.",
    trap: "A name is not a folder path: one typo creates a different bucket and the check stays red.",
    example: "aws s3api create-bucket --bucket example-photos",
    docUrl: `${S3}creating-bucket.html`,
  },
  versioning: {
    means: "The bucket keeps earlier versions of every object from now on.",
    why: "Reliability questions about accidental deletes and overwrites usually point to versioning.",
    trap: "Turning it on does not bring back anything lost before. It protects what happens next.",
    example: "aws s3api put-bucket-versioning --bucket example-photos --versioning-configuration Status=Enabled",
    docUrl: `${S3}Versioning.html`,
  },
  object_exists: {
    means: "A file has to be stored under exactly this key when the run ends.",
    why: "A key is the whole path of an object. S3 has no real folders.",
    trap: "Uploading to a slightly different key adds a second object instead of restoring the one asked for.",
    example: "aws s3 cp report.txt s3://example-photos/2026/summary.txt",
    docUrl: `${S3}upload-objects.html`,
  },
  public_access_block: {
    means: "All four Block Public Access settings are on for the bucket.",
    why: "It overrides public ACLs and bucket policies, so it is the exam's standard answer for stopping exposure.",
    trap: "Setting only one or two of the four leaves a way in, and the check needs all four.",
    example: "aws s3api put-public-access-block --bucket example-photos --public-access-block-configuration BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true",
    docUrl: `${S3}access-control-block-public-access.html`,
  },
  no_public_policy: {
    means: "No statement in the bucket policy allows everyone (Principal \"*\").",
    why: "A bucket policy is the usual way a bucket is made public by accident.",
    trap: "Blocking public access hides the effect, but this check reads the policy itself: the open statement has to go.",
    example: "aws s3api delete-bucket-policy --bucket example-photos",
    docUrl: `${S3}bucket-policies.html`,
  },
  kms_encryption: {
    means: "New objects are encrypted by default with AWS KMS keys.",
    why: "SSE-KMS adds key permissions and an audit trail, which is what the exam asks for when you must control the keys.",
    trap: "AES256 (SSE-S3) is encryption too, but it is not SSE-KMS.",
    example: `aws s3api put-bucket-encryption --bucket example-photos --server-side-encryption-configuration '{"Rules":[{"ApplyServerSideEncryptionByDefault":{"SSEAlgorithm":"aws:kms"}}]}'`,
    docUrl: `${S3}UsingKMSEncryption.html`,
  },
  tag: {
    means: "The bucket carries this tag, with the key and value spelled exactly.",
    why: "Cost allocation tags are how a bill is split by team or project.",
    trap: "Writing tags replaces the whole set, and keys are case sensitive.",
    example: "aws s3api put-bucket-tagging --bucket example-photos --tagging 'TagSet=[{Key=team,Value=media}]'",
    docUrl: `${S3}object-tagging.html`,
  },
  lifecycle_expiration: {
    means: "An enabled lifecycle rule expires objects after this many days.",
    why: "Lifecycle rules are the standard answer for storage that grows forever.",
    trap: "A rule that is Disabled, or only moves objects to another class, does not expire anything.",
    example: `aws s3api put-bucket-lifecycle-configuration --bucket example-photos --lifecycle-configuration '{"Rules":[{"ID":"expire-90","Status":"Enabled","Filter":{"Prefix":""},"Expiration":{"Days":90}}]}'`,
    docUrl: `${S3}object-lifecycle-mgmt.html`,
  },
};

const IAM_LESSONS: Record<string, Lesson> = {
  lint: {
    means: "The IAM linter finds no errors: real action names, matching resources and valid JSON.",
    why: "A misspelled action silently grants nothing, and a mismatched resource does not do what you think.",
    trap: "Action names are exact. s3:GetObjects does not exist.",
    example: `{ "Effect": "Allow", "Action": "sqs:SendMessage", "Resource": "arn:aws:sqs:us-east-1:111122223333:orders" }`,
    docUrl: `${IAM}reference_policies_grammar.html`,
  },
  actions: {
    means: "The policy allows only the one action the task needs.",
    why: "Least privilege is the most tested IAM idea: grant the job, nothing more.",
    trap: "A wildcard such as s3:Get* also grants actions you did not mean to give.",
    example: `"Action": "dynamodb:GetItem"`,
    docUrl: `${IAM}best-practices.html`,
  },
  resource: {
    means: "The policy names exactly the resources the task needs.",
    why: "The same action on Resource \"*\" reaches every bucket or table in the account.",
    trap: "A bucket and its objects have different ARNs: objects end in /* after the bucket name.",
    example: `"Resource": "arn:aws:s3:::example-photos/*"`,
    docUrl: `${IAM}reference_policies_elements_resource.html`,
  },
  "no-deny-tricks": {
    means: "No Allow statement uses NotAction or NotResource.",
    why: "Allow with NotAction grants everything you did not list, including services added later.",
    trap: "It reads like a restriction and behaves like a wide grant.",
    example: `Prefer "Action": ["logs:PutLogEvents"] over "NotAction": ["iam:*"]`,
    docUrl: `${IAM}reference_policies_elements_notaction.html`,
  },
};

const TEMPLATE_LESSONS: Record<string, Lesson> = {
  lint: {
    means: "cfn-lint reads the template and reports no errors.",
    why: "A template that lints clean has real property names and value types.",
    trap: "YAML indentation changes meaning: a property one level off belongs to something else.",
    example: "Resources:\n  PhotoBucket:\n    Type: AWS::S3::Bucket",
    docUrl: `${CFN}template-anatomy.html`,
  },
  bucket: {
    means: "The template still defines an S3 bucket.",
    why: "Deleting the broken resource is not a fix.",
    trap: "Keep the resource and change its Properties.",
    example: "Type: AWS::S3::Bucket",
    docUrl: `${CFN}aws-resource-s3-bucket.html`,
  },
  keeps: {
    means: "Every resource the challenge started with is still in the template.",
    why: "Deleting the broken resource is not a fix.",
    trap: "Repair the properties instead of removing the resource.",
    example: "Keep each Type: line and change what is under Properties.",
    docUrl: `${CFN}resources-section-structure.html`,
  },
  encryption: {
    means: "The bucket declares default encryption in BucketEncryption.",
    why: "Writing it in the template makes the secure setting repeatable.",
    trap: "A comment that mentions encryption does nothing; the property has to be there with an algorithm.",
    example: "BucketEncryption:\n  ServerSideEncryptionConfiguration:\n    - ServerSideEncryptionByDefault:\n        SSEAlgorithm: AES256",
    docUrl: `${CFN}aws-properties-s3-bucket-bucketencryption.html`,
  },
  versioning: {
    means: "The bucket declares VersioningConfiguration with Status Enabled.",
    why: "Versioning lets you recover from deletes and overwrites.",
    trap: "Status: Suspended does not count.",
    example: "VersioningConfiguration:\n  Status: Enabled",
    docUrl: `${CFN}aws-properties-s3-bucket-versioningconfiguration.html`,
  },
};

/** Examples and traps for the pillar rules; the explanation and the AWS link come from the rules themselves. */
const RULE_EXTRAS: Record<string, { trap: string; example: string }> = {
  "s3-public-access-block": {
    trap: "All four settings have to be true. Three is not enough.",
    example: "PublicAccessBlockConfiguration:\n  BlockPublicAcls: true\n  IgnorePublicAcls: true\n  BlockPublicPolicy: true\n  RestrictPublicBuckets: true",
  },
  "s3-public-acl": { trap: "PublicReadWrite is public too.", example: "AccessControl: Private" },
  "s3-encryption": { trap: "The algorithm sits two levels down, inside a list of rules.", example: TEMPLATE_LESSONS.encryption.example },
  "s3-versioning": { trap: TEMPLATE_LESSONS.versioning.trap, example: TEMPLATE_LESSONS.versioning.example },
  "s3-lifecycle": { trap: "The rule needs Status: Enabled to do anything.", example: "LifecycleConfiguration:\n  Rules:\n    - Id: expire-old\n      Status: Enabled\n      ExpirationInDays: 365" },
  "rds-multi-az": { trap: "A read replica is for read traffic. Multi-AZ is the answer for failover.", example: "MultiAZ: true" },
  "rds-backups": { trap: "0 turns automated backups off.", example: "BackupRetentionPeriod: 14" },
  "rds-encrypted": { trap: "An existing unencrypted instance cannot simply be switched: it is restored from an encrypted snapshot copy.", example: "StorageEncrypted: true" },
  "rds-private": { trap: "A security group alone does not take away the public address.", example: "PubliclyAccessible: false" },
  "logs-retention": { trap: "Only certain values are accepted, such as 7, 30 or 90 days.", example: "RetentionInDays: 30" },
};

export function ruleLesson(ruleId: string): Lesson | undefined {
  const rule = TEMPLATE_RULES.find((r) => r.id === ruleId);
  const extra = Object.prototype.hasOwnProperty.call(RULE_EXTRAS, ruleId) ? RULE_EXTRAS[ruleId] : undefined;
  return rule && extra ? { means: `${rule.title}. ${rule.fix}`, why: rule.why, docUrl: rule.docUrl, ...extra } : undefined;
}

export function s3Lesson(challengeId: string | undefined, checkId: string): Lesson | undefined {
  const check = findS3LabChallenge(challengeId)?.checks.find((c) => c.id === checkId);
  return check && S3_LESSONS[check.type];
}

export function lessonFor(mission: Mission, checkId: string): Lesson | undefined {
  if (mission.lab === "s3") return s3Lesson(mission.s3ChallengeId, checkId);
  if (mission.lab === "iam") return IAM_LESSONS[checkId];
  return TEMPLATE_LESSONS[checkId] || ruleLesson(checkId);
}

/** The bucket an S3 lab is about, used to fill the tap-to-build blocks. */
export const labBucket = (challengeId: string | undefined): string | undefined => findS3LabChallenge(challengeId)?.checks.find((c) => "bucket" in c)?.bucket;
