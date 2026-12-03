// One-time "open this" requests from one screen to the next one that mounts. Held in memory only: a reload drops them.
import type { AwsPillarId } from "../types/workforce";

/** A lab opened because of a missed question: what was missed and where to go back to. */
export interface MissedQuestion {
  questionKey: string;
  scenario: string;
  answer: string;
  /** The screen the learner came from, as a tab key. */
  from: "question-bank" | "simulator" | "today";
}

let lab: string | null = null;
let missed: (MissedQuestion & { missionId: string }) | null = null;
let question: string | null = null;
let drillPillar: AwsPillarId | null = null;

export const requestLab = (missionId: string) => {
  lab = missionId;
};
export const peekLabRequest = () => lab;
export const clearLabRequest = () => {
  lab = null;
};

export const requestProof = (missionId: string, from: MissedQuestion) => {
  lab = missionId;
  missed = { ...from, missionId };
};
export const peekProof = () => missed;
export const clearProof = () => {
  missed = null;
};

// The app registers how to switch tabs, so a card deep inside a screen can move the learner.
let navigate: ((tab: string) => void) | null = null;
export const registerNavigator = (fn: (tab: string) => void) => {
  navigate = fn;
};
export const openTab = (tab: string) => navigate?.(tab);

export const requestQuestion = (key: string) => {
  question = key;
};
export const peekQuestionRequest = () => question;
export const clearQuestionRequest = () => {
  question = null;
};

export const requestDrill = (pillar: AwsPillarId) => {
  drillPillar = pillar;
};
export const peekDrillPillar = () => drillPillar;
export const clearDrillPillar = () => {
  drillPillar = null;
};
