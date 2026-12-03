// One real run of the "open bucket" incident in a throwaway sandbox with a mock AWS account, recorded on
// 2026-12-03 by scripts/replay-live-test.mjs. Copied from that result without edits; the tour plays it back.
export const LAB_EXAMPLE = {
  "challengeId": "incident-open-bucket",
  "baseline": [
    "data"
  ],
  "steps": [
    {
      "command": "aws s3api get-bucket-policy --bucket cm-incident-files",
      "ok": true,
      "output": "{\n    \"Policy\": \"{\\\"Version\\\":\\\"2012-10-17\\\",\\\"Statement\\\":[{\\\"Sid\\\":\\\"PublicRead\\\",\\\"Effect\\\":\\\"Allow\\\",\\\"Principal\\\":\\\"*\\\",\\\"Action\\\":\\\"s3:GetObject\\\",\\\"Resource\\\":\\\"arn:aws:s3:::cm-incident-files/*\\\"}]}\"\n}",
      "passing": [
        "data"
      ]
    },
    {
      "command": "aws s3api delete-bucket-policy --bucket cm-incident-files",
      "ok": true,
      "output": "",
      "passing": [
        "policy",
        "data"
      ]
    },
    {
      "command": "aws s3api put-public-access-block --bucket cm-incident-files --public-access-block-configuration BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true",
      "ok": true,
      "output": "",
      "passing": [
        "bpa",
        "policy",
        "data"
      ]
    }
  ],
  "checks": [
    {
      "id": "bpa",
      "label": "All four Block Public Access settings are on"
    },
    {
      "id": "policy",
      "label": "No bucket policy grants access to everyone"
    },
    {
      "id": "data",
      "label": "customers/export.csv is still there"
    }
  ]
};
