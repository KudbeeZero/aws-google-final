import { describe, expect, it } from "vitest";
import { shouldOfferFirstWin, type FirstWinInputs } from "../../src/lib/firstWin";

const brandNew: FirstWinInputs = {
  loading: false,
  seenOnThisDevice: false,
  evidencePoints: 0,
  quizHistory: {},
  studyHistory: {},
  placementCompleted: false,
  dismissedOnboarding: false,
};

describe("first question card", () => {
  it("is offered to a brand-new learner", () => {
    expect(shouldOfferFirstWin(brandNew)).toBe(true);
  });

  it("waits while saved progress loads", () => {
    expect(shouldOfferFirstWin({ ...brandNew, loading: true })).toBe(false);
  });

  it("is never offered to an account with any learning", () => {
    expect(shouldOfferFirstWin({ ...brandNew, evidencePoints: 3 })).toBe(false);
    expect(shouldOfferFirstWin({ ...brandNew, quizHistory: { "q-1": false } })).toBe(false);
    expect(shouldOfferFirstWin({ ...brandNew, studyHistory: { "c-1": "known" } })).toBe(false);
    expect(shouldOfferFirstWin({ ...brandNew, placementCompleted: true })).toBe(false);
    expect(shouldOfferFirstWin({ ...brandNew, dismissedOnboarding: true })).toBe(false);
  });

  it("is not offered again once answered or skipped on this device", () => {
    expect(shouldOfferFirstWin({ ...brandNew, seenOnThisDevice: true })).toBe(false);
  });

  it("ignores cleared entries", () => {
    expect(shouldOfferFirstWin({ ...brandNew, studyHistory: { "c-1": null }, quizHistory: null })).toBe(true);
  });
});
