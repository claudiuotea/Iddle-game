/**
 * The game's content, assembled from the data files. Core functions take a Content
 * (defaulting to this one), so the simulator can pass modified copies.
 */
import { ECONOMY } from "./constants";
import { GARAGE } from "./garage";
import type { Content } from "./types";

export const CONTENT: Content = {
  eras: [GARAGE],
  lines: {
    mechanicLevel: ECONOMY.lines.mechanicLevel,
    speedMilestones: [...ECONOMY.lines.speedMilestones],
    milestoneSpeedMultiplier: ECONOMY.lines.milestoneSpeedMultiplier,
  },
  taps: { ...ECONOMY.taps },
  deposit: { capLevels: ECONOMY.deposit.capLevels.map((l) => ({ ...l })) },
  offline: { ...ECONOMY.offline },
  saveLimits: { ...ECONOMY.saveLimits },
};

export type * from "./types";
