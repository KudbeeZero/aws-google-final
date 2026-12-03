// Decides whether a proposed template fix is proven. Pure code over two sandbox checkups: no model takes part.
// "Proven" means only what is listed here; it cannot tell whether the template still does what its author meant.
import { openProblems, type CheckupLike } from "./templateReview.js";

export interface PatchVerdict {
  proven: boolean;
  /** Why the patch was rejected; empty when proven. */
  reasons: string[];
  /** Problems the original had that the patch no longer has; empty unless proven. */
  fixed: string[];
  /** Logical ids of resources the patch adds. */
  added: string[];
  /** Scheduled data deletion the patch introduces or changes. Not a rejection: the learner has to be told. */
  deletes: string[];
}

export function judgePatch(before: CheckupLike, after: CheckupLike): PatchVerdict {
  const reject = (reasons: string[]): PatchVerdict => ({ proven: false, reasons: reasons.slice(0, 12), fixed: [], added: [], deletes: [] });
  if (!before.review) return reject(["The original template could not be read, so a fix cannot be compared with it."]);
  if (!after.review) return reject(["The proposed template could not be read as CloudFormation."]);

  const reasons: string[] = [];
  for (const f of after.findings) if (f.level === "Error") reasons.push(`cfn-lint error ${f.ruleId}: ${f.message}`.slice(0, 300));

  const now = new Map(after.review.resources.map((r) => [r.id, r]));
  for (const was of before.review.resources) {
    const is = now.get(was.id);
    if (!is) reasons.push(`The resource ${was.id} was removed or renamed.`);
    else if (is.type !== was.type) reasons.push(`The resource ${was.id} changed type.`);
    else if (is.condition !== was.condition) reasons.push(`The condition on ${was.id} changed.`);
  }
  if (after.review.lintSettings !== before.review.lintSettings) reasons.push("The linter's settings inside the template changed.");

  const statusAfter = new Map(after.review.results.map((r) => [`${r.ruleId}|${r.resource}`, r.status]));
  for (const r of before.review.results) {
    if (r.status === "unknown") continue;
    if (statusAfter.get(`${r.ruleId}|${r.resource}`) !== "pass") reasons.push(`${r.resource}: "${r.title}" does not pass.`);
  }
  const existing = new Set(before.review.resources.map((r) => r.id));
  for (const r of after.review.results) if (!existing.has(r.resource) && r.status === "fail") reasons.push(`The added resource ${r.resource} fails "${r.title}".`);

  if (reasons.length) return reject(reasons);
  const left = openProblems(after);
  return {
    proven: true,
    reasons: [],
    fixed: [...openProblems(before)].filter(([k]) => !left.has(k)).map(([, v]) => v),
    added: after.review.resources.filter((r) => !existing.has(r.id)).map((r) => r.id),
    deletes: after.review.deletions.filter((d) => !before.review!.deletions.includes(d)),
  };
}
