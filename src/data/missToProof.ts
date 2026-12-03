// "Miss to proof": a wrong exam answer offers the lab where the right idea can be done by hand. This is a fixed,
// hand-checked list, one entry per question: no keyword guessing and no AI. A question is listed only when a lab
// check really exercises its right answer. Every entry also says what the lab does not show.
import { findMission, type Mission } from "./missions";

export interface Proof {
  missionId: string;
  /** What the learner does in the lab that shows the idea. */
  proves: string;
  /** What the right answer includes that the lab does not exercise. */
  notCovered: string;
}

const MULTI_AZ: Proof = {
  missionId: "d-fragile-database",
  proves: "You turn Multi-AZ on for a database template, and a fixed check confirms it.",
  notCovered: "The sandbox checks the template. It does not build a database or fail a zone.",
};

const TEMPLATE: Proof = {
  missionId: "m-encrypted-template",
  proves: "You change a bucket by editing its CloudFormation template, and the template is checked.",
  notCovered: "The lab checks the template. It does not deploy a stack, use version control or roll back.",
};

export const QUESTION_PROOFS: Record<string, Proof> = {
  "q-5": MULTI_AZ,
  "seed-clf-rel-1": { ...MULTI_AZ, notCovered: `${MULTI_AZ.notCovered} Load balancers and web servers are not part of it.` },
  "q-25": {
    missionId: "m-least-reader",
    proves: "You cut an allow-everything IAM policy down to one action on one bucket.",
    notCovered: "The sandbox lints and checks the policy. It is not attached to a real user.",
  },
  "q-28": {
    missionId: "m-audit-bucket",
    proves: "You set a bucket's default encryption yourself: the customer's side of the model.",
    notCovered: "The bucket lives in a mock S3. It does not show which tasks AWS handles for you.",
  },
  "q-50": TEMPLATE,
  "seed-clf-opex-1": TEMPLATE,
  "q-60": {
    missionId: "i-storage-bill",
    proves: "You tag a bucket with cost-center=analytics so its spend has an owner.",
    notCovered: "The lab does not turn on cost allocation tags in billing or show a bill.",
  },
};

export const proofFor = (questionKey: unknown): { proof: Proof; mission: Mission } | undefined => {
  if (typeof questionKey !== "string" || !Object.prototype.hasOwnProperty.call(QUESTION_PROOFS, questionKey)) return undefined;
  const proof = QUESTION_PROOFS[questionKey];
  const mission = findMission(proof.missionId);
  return mission && { proof, mission };
};
