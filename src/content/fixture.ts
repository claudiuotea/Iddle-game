/**
 * Frozen test numbers: the content as it was before the M3 tuning, plus the era goal
 * and, since M4a, two tiny later eras (the last one is the one that repeats). Tests that assert
 * concrete amounts use it instead of the live content, so tuning doesn't break them:
 *   vi.mock("../content", () => import("../content/fixture"));
 * Only tests import this file. Don't update it when src/content/ is tuned.
 */
import type { Content, EraDef } from "./types";

const GARAGE: EraDef = {
  id: "garage",
  name: "Garage",
  phrase: { the: "the Garage", in: "in the Garage" },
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

const YARD: EraDef = {
  id: "yard",
  name: "Yard",
  phrase: { the: "the Yard", in: "in the Yard" },
  goal: { name: "Reach the Moon", cost: 100_000_000 },
  lines: [
    { id: "cart", name: "Cart", unlockCost: 0, repairSeconds: 2, basePay: 200, levelCostBase: 1000, levelCostGrowth: 1.2, mechanicCost: 10_000 },
    { id: "van", name: "Van", unlockCost: 20_000, repairSeconds: 5, basePay: 3000, levelCostBase: 20_000, levelCostGrowth: 1.15, mechanicCost: 100_000 },
  ],
  shop: [
    { id: "cartPaint", name: "Cart Paint", description: "Cart pay ×2", cost: 50_000, effect: { stat: "pay", target: "cart", multiplier: 2 } },
    { id: "yardLights", name: "Yard Lights", description: "All lines pay ×2", cost: 10_000_000, effect: { stat: "pay", target: "all", multiplier: 2 } },
  ],
};

const MOON: EraDef = {
  id: "moon",
  name: "Moon",
  phrase: { the: "the Moon", in: "on the Moon" },
  goal: { name: "Jump to Moon", cost: 10_000_000_000 },
  lines: [
    { id: "rover", name: "Rover", unlockCost: 0, repairSeconds: 2, basePay: 20_000, levelCostBase: 100_000, levelCostGrowth: 1.2, mechanicCost: 1_000_000 },
    { id: "lander", name: "Lander", unlockCost: 2_000_000, repairSeconds: 5, basePay: 300_000, levelCostBase: 2_000_000, levelCostGrowth: 1.15, mechanicCost: 10_000_000 },
  ],
  shop: [{ id: "moonBoots", name: "Moon Boots", description: "All lines speed ×2", cost: 1_000_000_000, effect: { stat: "speed", target: "all", multiplier: 2 } }],
};

export const CONTENT: Content = {
  eras: [GARAGE, YARD, MOON],
  lines: { mechanicLevel: 5, milestones: [10, 25, 50, 100, 200].map((level) => ({ level, stat: "speed", multiplier: 2 })) },
  taps: { maxPerSecond: 10, windowSeconds: 1, progressPerTap: 0.05 },
  deposit: {
    capLevels: [
      { hours: 2, cost: 0, era: "garage" },
      { hours: 3, cost: 2_000, era: "garage" },
      { hours: 4, cost: 20_000, era: "garage" },
      { hours: 5, cost: 100_000, era: "garage" },
      { hours: 6, cost: 500_000, era: "garage" },
      { hours: 8, cost: 2_500_000, era: "garage" },
    ],
  },
  prestige: { incomePerBlueprint: 0.05, blueprintsAtGoal: 5, blueprintPower: 0.5, maxPerChange: 10, carryShare: 0.01, repeatGoalGrowth: 0.15 },
  help: { firstEraHintSeconds: 120, hintSeconds: 180, hintMaxWaitSeconds: 600, orderAfterSeconds: 180, orderPaySeconds: 60, orderMaxGoalShare: 0.02, orderRunSeconds: 20, orderTapSeconds: 0.5, orderPauseSeconds: 600 },
  capsule: {
    era: "moon",
    flights: [
      { hours: 2, incomeSeconds: 600, maxGoalShare: 0.025 },
      { hours: 4, incomeSeconds: 1080, maxGoalShare: 0.045 },
      { hours: 8, incomeSeconds: 1800, maxGoalShare: 0.075 },
    ],
  },
  raids: {
    era: "yard",
    energy: { start: 5, refillSeconds: 1200, max: 10, maxWithRewards: 50 },
    unitIncomeSeconds: 60,
    unitMaxGoalShare: 0.0025,
    lootMaxGoalShare: 0.15,
    picks: 3,
    stakes: [1, 2, 3],
    restSeconds: 3600,
    levels: [
      {
        id: "safe",
        name: "Safe",
        energy: 1,
        safes: [
          { safe: { kind: "coins", units: 2.5 }, count: 6 },
          { safe: { kind: "empty" }, count: 3 },
        ],
      },
      {
        id: "bold",
        name: "Bold",
        energy: 2,
        safes: [
          { safe: { kind: "coins", units: 7 }, count: 3 },
          { safe: { kind: "coins", units: 3 }, count: 3 },
          { safe: { kind: "energy", energy: 2 }, count: 1 },
          { safe: { kind: "shield" }, count: 1 },
          { safe: { kind: "alarm" }, count: 1 },
        ],
      },
      {
        id: "reckless",
        name: "Reckless",
        energy: 3,
        safes: [
          { safe: { kind: "coins", units: 25 }, count: 2 },
          { safe: { kind: "coins", units: 8 }, count: 3 },
          { safe: { kind: "coins", units: 3 }, count: 2 },
          { safe: { kind: "alarm" }, count: 2 },
        ],
      },
    ],
    targets: [
      { id: "rex", name: "Rusty Rex", era: "yard" },
      { id: "bolt", name: "Betty Bolt", era: "yard" },
      { id: "diesel", name: "Baron Diesel", era: "yard" },
      { id: "wrench", name: "Wanda Wrench", era: "yard" },
      { id: "piston", name: "Pete Piston", era: "moon" },
      { id: "chrome", name: "Countess Chrome", era: "moon" },
    ],
  },
  defense: {
    era: "moon",
    graceSeconds: 1800,
    visitSeconds: 60,
    raidEverySeconds: 7200,
    windowSeconds: 86400,
    maxRaidsPerWindow: 3,
    maxRaidsPerAbsence: 3,
    stealShare: [0.3, 0.5],
    absenceTheftCap: [0.2, 0.3],
    damagedPay: 0.5,
    repairIncomeSeconds: 900,
    revengeSeconds: 86400,
    revengeBonus: 1.5,
    logSize: 10,
  },
  shields: { max: 3, atUnlock: 2 },
  turbo: { era: "yard", tapsToFill: 50, chargePerSecond: 0.25, restSeconds: 1200, boostMultiplier: 2, boostSeconds: 180, bagIncomeSeconds: 180, bagMaxGoalShare: 0.01, saleShare: 0.1, saleSeconds: 30, saleMaxIncomeSeconds: 180, energyReward: 1, cardsOffered: 3 },
  offline: { minAwaySeconds: 60, returnScreenSeconds: 1800, maxAwaySeconds: 2_592_000, maxClockDebtSeconds: 86_400 },
  saveLimits: { maxLineLevel: 100_000, maxCoins: 1e300, maxElapsedSeconds: 1e12, maxBlueprints: 1e6, maxRaidSafes: 9, maxSafeUnits: 100, maxRaidStake: 3, maxRaidLog: 10 },
};
