import { describe, expect, it } from "vitest";
import { GLOSSARY, GLOSSARY_CATEGORIES, choicesFor, entryById, searchGlossary } from "../../src/data/glossary";

describe("service glossary", () => {
  it("has unique entries, a real link for every comparison, and something in every category", () => {
    expect(new Set(GLOSSARY.map((g) => g.id)).size).toBe(GLOSSARY.length);
    for (const g of GLOSSARY) {
      for (const id of g.compare) expect(entryById(id), `${g.id} -> ${id}`).toBeTruthy();
      expect(g.compare, g.id).not.toContain(g.id);
    }
    for (const c of GLOSSARY_CATEGORIES) expect(GLOSSARY.some((g) => g.category === c), c).toBe(true);
  });

  it("never gives the answer away in the description", () => {
    for (const g of GLOSSARY) expect(` ${g.what.toLowerCase()} `, g.id).not.toMatch(new RegExp(`[^a-z0-9]${g.term.toLowerCase()}[^a-z0-9]`));
  });

  it("keeps the 14 services the old glossary had", () => {
    for (const id of ["ec2", "s3", "ebs", "efs", "rds", "dynamodb", "waf", "shield", "guardduty", "inspector", "trustedadvisor", "costexplorer", "budgets", "cloudtrail"]) expect(entryById(id), id).toBeTruthy();
  });

  it("puts the service you typed first", () => {
    expect(searchGlossary("s3", "All")[0].id).toBe("s3");
    expect(searchGlossary("cloud", "Management").map((g) => g.id)).toContain("cloudtrail");
    expect(searchGlossary("zzzz", "All")).toEqual([]);
  });

  it("offers four different choices including the answer and a look-alike", () => {
    for (const g of GLOSSARY) {
      const ids = choicesFor(g).map((c) => c.id);
      expect(new Set(ids).size, g.id).toBe(4);
      expect(ids).toContain(g.id);
      expect(ids.some((id) => g.compare.includes(id)), g.id).toBe(true);
    }
  });
});
