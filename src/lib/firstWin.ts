/**
 * Whether to offer the "Try one real exam question" card. It is for a brand-new learner only: never while saved
 * progress is still loading, and never once this account (or this browser) shows any learning at all. The
 * decision is derived from account progress, so it holds after sign-out, on a new device and after a reload.
 */
export interface FirstWinInputs {
  loading: boolean;
  seenOnThisDevice: boolean;
  evidencePoints: number;
  quizHistory?: Record<string, unknown> | null;
  studyHistory?: Record<string, unknown> | null;
  placementCompleted?: boolean;
  dismissedOnboarding?: boolean;
}

const hasEntries = (o?: Record<string, unknown> | null) =>
  !!o && Object.values(o).some((v) => v !== null && v !== undefined);

export const shouldOfferFirstWin = (i: FirstWinInputs): boolean =>
  !i.loading &&
  !i.seenOnThisDevice &&
  i.evidencePoints === 0 &&
  !hasEntries(i.quizHistory) &&
  !hasEntries(i.studyHistory) &&
  !i.placementCompleted &&
  !i.dismissedOnboarding;
