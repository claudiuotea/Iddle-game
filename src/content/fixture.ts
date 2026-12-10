/**
 * Frozen test numbers: the content as it was before the M3 tuning, plus the era goal. Tests that assert
 * concrete amounts use it instead of the live content, so tuning doesn't break them:
 *   vi.mock("../content", () => import("../content/fixture"));
 * Only tests import this file. Don't update it when src/content/ is tuned.
 */
import type { Content, EraDef } from "./types";

const GARAGE: EraDef = {
  id: "garage",
  name: "Garage",
  goal: { name: "Move to the Workshop", cost: 250_000 },
  lines: [
    {
      id: "bicycle",
      name: "Bicycle",
      unlockCost: 0,
      repairSeconds: 1.5,
      basePay: 2,
      levelCostBase: 5,
      levelCostGrowth: 1.08,
      mechanicCost: 50,
    },
    {
      id: "scooter",
      name: "Scooter",
      unlockCost: 100,
      repairSeconds: 4,
      basePay: 40,
      levelCostBase: 100,
      levelCostGrowth: 1.12,
      mechanicCost: 800,
    },
    {
      id: "motorbike",
      name: "Motorbike",
      unlockCost: 1500,
      repairSeconds: 10,
      basePay: 500,
      levelCostBase: 1500,
      levelCostGrowth: 1.13,
      mechanicCost: 10000,
    },
  ],
  shop: [
    { id: "proWrench", name: "Pro Wrench", description: "Bicycle pay ×2", cost: 250, effect: { stat: "pay", target: "bicycle", multiplier: 2 } },
    { id: "tapGloves", name: "Tap Gloves", description: "Tap power ×2", cost: 600, effect: { stat: "tapPower", target: "all", multiplier: 2 } },
    { id: "chainOil", name: "Chain Oil", description: "Bicycle speed ×2", cost: 1200, effect: { stat: "speed", target: "bicycle", multiplier: 2 } },
    { id: "fastPump", name: "Fast Pump", description: "Scooter speed ×2", cost: 3000, effect: { stat: "speed", target: "scooter", multiplier: 2 } },
    { id: "scooterDecals", name: "Scooter Decals", description: "Scooter pay ×2", cost: 7500, effect: { stat: "pay", target: "scooter", multiplier: 2 } },
    { id: "garageLights", name: "Garage Lights", description: "All lines pay ×3", cost: 15000, effect: { stat: "pay", target: "all", multiplier: 3 } },
    { id: "motoToolkit", name: "Moto Toolkit", description: "Motorbike pay ×2", cost: 30000, effect: { stat: "pay", target: "motorbike", multiplier: 2 } },
    { id: "impactDriver", name: "Impact Driver", description: "Motorbike speed ×2", cost: 60000, effect: { stat: "speed", target: "motorbike", multiplier: 2 } },
    { id: "airCompressor", name: "Air Compressor", description: "All lines speed ×2", cost: 100000, effect: { stat: "speed", target: "all", multiplier: 2 } },
    { id: "neonSign", name: "Neon Sign", description: "All lines pay ×2", cost: 175000, effect: { stat: "pay", target: "all", multiplier: 2 } },
  ],
};

export const CONTENT: Content = {
  eras: [GARAGE],
  lines: { mechanicLevel: 5, speedMilestones: [10, 25, 50, 100, 200], milestoneSpeedMultiplier: 2 },
  taps: { maxPerSecond: 10, windowSeconds: 1, progressPerTap: 0.05 },
  deposit: {
    capLevels: [
      { hours: 2, cost: 0 },
      { hours: 3, cost: 2_000 },
      { hours: 4, cost: 20_000 },
      { hours: 5, cost: 100_000 },
      { hours: 6, cost: 500_000 },
      { hours: 8, cost: 2_500_000 },
    ],
  },
  offline: { minAwaySeconds: 60, returnScreenSeconds: 1800, maxAwaySeconds: 2_592_000, maxClockDebtSeconds: 86_400 },
  saveLimits: { maxLineLevel: 100_000, maxCoins: 1e300, maxElapsedSeconds: 1e12 },
};
