import { describe, expect, it } from "vitest";
import { extractAnswer, findOptions, keepLineBreaks, quizFrom, readProfessorAnswer } from "../../src/lib/professorAnswer";

// The reply the owner pasted: headings as bare lines and all four choices on one line.
const SAMPLE = `Imagine building your own private power plant versus plugging into the municipal grid.

Architectural Trade-Off: Capital Expenditure (CapEx) buys fixed capacity up front, versus Operational Expenditure (OpEx) paid as you go.

⚠️ CLF-C02 Exam Keyword Trap to Avoid
Never confuse Economies of Scale with Elasticity [KB1]!
Economies of Scale: lower unit prices because AWS buys for many customers.
Elasticity: adding and removing capacity to match demand.

Concept Check
A retail company wants to stop buying servers for a yearly peak. Which benefit applies?
A) Capital Expenditure (CapEx) and fixed resource allocation B) Replacing upfront CapEx with variable OpEx, and Elasticity C) Economies of scale through manual data center provisioning D) The AWS Shared Responsibility Model for physical hardware patching

[Answer: B]`;

describe("professor answer layout", () => {
  it("splits one-line choices into four buttons", () => {
    const options = quizFrom(SAMPLE, "B");
    expect(options.map((o) => o.key)).toEqual(["A", "B", "C", "D"]);
    expect(options[1].text).toBe("Replacing upfront CapEx with variable OpEx, and Elasticity");
    expect(options[3].text).toBe("The AWS Shared Responsibility Model for physical hardware patching");
  });

  it("draws each part once, in its own block", () => {
    const a = readProfessorAnswer(SAMPLE, true);
    expect(a.sections.map((s) => s.kind)).toEqual(["text", "tradeoff", "trap", "check"]);
    expect(a.sections[3].body).toBe("A retail company wants to stop buying servers for a yearly peak. Which benefit applies?");
    expect(a.sections.map((s) => s.body).join(" ")).not.toMatch(/Economies of scale through manual|\[Answer|\[KB1\]/);
    expect(a.citations).toEqual(["KB1"]);
  });

  it("reads markdown headings and choices on separate lines", () => {
    const text = "### Analogy\nA hotel safe.\n\n**Exam trap**\nStateful is not stateless.\n\n## Concept check\nWhich is stateful?\n\n- **A)** Network ACL\n- **B)** Security group\n- **C)** Route table\n- **D)** Subnet\n\nTake your time.\n**[Answer: B]**";
    const a = readProfessorAnswer(text, true);
    expect(a.options.map((o) => o.text)).toEqual(["Network ACL", "Security group", "Route table", "Subnet"]);
    expect(a.sections.map((s) => [s.title, s.kind])).toEqual([["Analogy", "text"], ["Exam trap", "trap"], ["Concept check", "check"]]);
    expect(a.sections[2].body).toBe("Which is stateful?\n\nTake your time.");
    expect(extractAnswer(text).answer).toBe("B");
  });

  it("keeps choices as a list when there is nothing to grade against", () => {
    const a = readProfessorAnswer("Pick one:\nA) one B) two C) three D) four", false);
    expect(a.options).toEqual([]);
    expect(a.sections[0].body).toContain("- **A)** one\n- **B)** two");
    expect(quizFrom("Pick one:\nA) one B) two C) three", undefined)).toEqual([]);
  });

  it("does not read ordinary sentences or diagrams as choices", () => {
    expect(findOptions("A security group is stateful.\nB. Then plan C. It works.")).toBeNull();
    expect(findOptions("A bucket policy.\nCloudFront caches. See (Option A) and plan B) only.")).toBeNull();
    expect(findOptions("```\nA) x\nB) y\nC) z\n```")).toBeNull();
    expect(readProfessorAnswer("```\n# not a heading\n```", false).sections).toHaveLength(1);
  });

  it("keeps the tutor's line breaks outside code", () => {
    expect(keepLineBreaks("one\ntwo\n\nthree")).toBe("one  \ntwo\n\nthree");
    expect(keepLineBreaks("```\na\nb\n```")).toBe("```\na\nb\n```");
  });
});
