import { describe, expect, it } from "vitest";
import { QUESTION_PROOFS, proofFor } from "../../src/data/missToProof";
import { trickQuestions } from "../../src/data";
import { SEED_VERIFIED_QUESTIONS } from "../../src/data/saaAndPillarQuestions";

const answers = new Map<string, string>([
  ...trickQuestions.map((q) => [q.id, q.options.find((o) => o.key === q.correctAnswer)!.text] as [string, string]),
  ...SEED_VERIFIED_QUESTIONS.map((q) => [String(q.externalKey || q.id), q.options[q.correctIndex]] as [string, string]),
]);

// For each listed question: what its right answer says, and the lab check that exercises it. Changing either the
// question or the lab breaks this, so the list cannot drift into claiming a proof it does not give.
const EVIDENCE: Record<string, [RegExp, string]> = {
  "q-5": [/Multi-AZ/, "rds-multi-az"],
  "seed-clf-rel-1": [/Multi-AZ/, "rds-multi-az"],
  "q-25": [/Least Privilege/i, "actions"],
  "q-28": [/server-side S3/i, "kms"],
  "q-50": [/CloudFormation/, "encryption"],
  "seed-clf-opex-1": [/CloudFormation/, "encryption"],
  "q-60": [/Cost Allocation Tags/i, "tag"],
};

describe("miss to proof", () => {
  it("lists only questions that exist, with an answer a lab check exercises", () => {
    expect(Object.keys(QUESTION_PROOFS).sort()).toEqual(Object.keys(EVIDENCE).sort());
    for (const [key, [answer, check]] of Object.entries(EVIDENCE)) {
      expect(answers.get(key), key).toMatch(answer);
      const found = proofFor(key)!;
      expect(found.mission.checks.map((c) => c.id), key).toContain(check);
      expect(found.proof.proves.length, key).toBeGreaterThan(20);
      expect(found.proof.notCovered.length, key).toBeGreaterThan(20);
    }
  });

  it("offers nothing for any other question", () => {
    for (const key of ["q-38", "seed-saa-opex-1", "constructor", "", undefined, 5]) expect(proofFor(key)).toBeUndefined();
  });
});
