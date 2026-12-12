/**
 * Era 1, the Garage (docs/GDD.md §4.2, §4.3). Tuned with the simulator in M3: why each number
 * is what it is, and how to check a change, is in docs/milestones/M3-balance.md.
 */
import type { EraDef } from "./types";

export const GARAGE: EraDef = {
  id: "garage",
  name: "Garage",
  phrase: { the: "the Garage", in: "in the Garage" },
  goal: { name: "Move to the Workshop", cost: 15_000_000 },
  lines: [
    {
      id: "bicycle",
      name: "Bicycle",
      unlockCost: 0,
      repairSeconds: 1.5,
      basePay: 1,
      levelCostBase: 5,
      levelCostGrowth: 1.28,
      mechanicCost: 50,
    },
    {
      id: "scooter",
      name: "Scooter",
      unlockCost: 300,
      repairSeconds: 4,
      basePay: 10,
      levelCostBase: 200,
      levelCostGrowth: 1.17,
      mechanicCost: 2000,
    },
    {
      id: "motorbike",
      name: "Motorbike",
      unlockCost: 3500,
      repairSeconds: 10,
      basePay: 100,
      levelCostBase: 2500,
      levelCostGrowth: 1.14,
      mechanicCost: 10_000,
    },
  ],
  shop: [
    { id: "proWrench", name: "Pro Wrench", description: "Bicycle pay ×2", cost: 1000, effect: { stat: "pay", target: "bicycle", multiplier: 2 } },
    { id: "tapGloves", name: "Tap Gloves", description: "Tap power ×2", cost: 2000, effect: { stat: "tapPower", target: "all", multiplier: 2 } },
    { id: "chainOil", name: "Chain Oil", description: "Bicycle speed ×2", cost: 12_000, effect: { stat: "speed", target: "bicycle", multiplier: 2 } },
    { id: "fastPump", name: "Fast Pump", description: "Scooter speed ×2", cost: 15_000, effect: { stat: "speed", target: "scooter", multiplier: 2 } },
    { id: "scooterDecals", name: "Scooter Decals", description: "Scooter pay ×2", cost: 30_000, effect: { stat: "pay", target: "scooter", multiplier: 2 } },
    { id: "garageLights", name: "Garage Lights", description: "All lines pay ×3", cost: 100_000, effect: { stat: "pay", target: "all", multiplier: 3 } },
    { id: "motoToolkit", name: "Moto Toolkit", description: "Motorbike pay ×2", cost: 200_000, effect: { stat: "pay", target: "motorbike", multiplier: 2 } },
    { id: "impactDriver", name: "Impact Driver", description: "Motorbike speed ×2", cost: 1_000_000, effect: { stat: "speed", target: "motorbike", multiplier: 2 } },
    { id: "airCompressor", name: "Air Compressor", description: "All lines speed ×2", cost: 1_500_000, effect: { stat: "speed", target: "all", multiplier: 2 } },
    { id: "neonSign", name: "Neon Sign", description: "All lines pay ×2", cost: 6_000_000, effect: { stat: "pay", target: "all", multiplier: 2 } },
  ],
};
