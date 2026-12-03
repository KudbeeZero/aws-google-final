// One-time "open this" requests from one screen to the next one that mounts. Held in memory only: a reload drops them.
import type { AwsPillarId } from "../types/workforce";

let lab: string | null = null;
let drillPillar: AwsPillarId | null = null;

export const requestLab = (missionId: string) => {
  lab = missionId;
};
export const peekLabRequest = () => lab;
export const clearLabRequest = () => {
  lab = null;
};

export const requestDrill = (pillar: AwsPillarId) => {
  drillPillar = pillar;
};
export const peekDrillPillar = () => drillPillar;
export const clearDrillPillar = () => {
  drillPillar = null;
};
