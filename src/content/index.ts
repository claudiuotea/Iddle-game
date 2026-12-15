/**
 * The game's content, assembled from the data files. Core functions take a Content
 * (defaulting to this one), so the simulator can pass modified copies.
 */
import { ECONOMY } from "./constants";
import { DAILY, REVIEW } from "./daily";
import { FACTORY } from "./factory";
import { GALAXY } from "./galaxy";
import { GARAGE } from "./garage";
import { LAUNCH_PAD } from "./launchPad";
import { ORBIT } from "./orbit";
import type { Content } from "./types";
import { WORKSHOP } from "./workshop";

export const CONTENT: Content = {
  eras: [GARAGE, WORKSHOP, FACTORY, LAUNCH_PAD, ORBIT, GALAXY],
  lines: {
    mechanicLevel: ECONOMY.lines.mechanicLevel,
    milestones: ECONOMY.lines.milestones.map((m) => ({ ...m })),
  },
  taps: { ...ECONOMY.taps },
  deposit: { capLevels: ECONOMY.deposit.capLevels.map((l) => ({ ...l })) },
  prestige: { ...ECONOMY.prestige },
  help: { ...ECONOMY.help },
  turbo: { ...ECONOMY.turbo },
  raids: ECONOMY.raids,
  capsule: ECONOMY.capsule,
  defense: ECONOMY.defense,
  shields: { ...ECONOMY.shields },
  daily: DAILY,
  review: { ...REVIEW },
  offline: { ...ECONOMY.offline },
  saveLimits: { ...ECONOMY.saveLimits },
};

export type * from "./types";
