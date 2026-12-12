/**
 * Era 6, the Galaxy (docs/GDD.md §4).
 * All of it, made to repeat. The goal's price rises with every finished run (prestige.repeatGoalGrowth); nothing else does.
 * Starting numbers from docs/milestones/M4-numbers.md §3; rough until M9.
 */
import type { EraDef } from "./types";

export const GALAXY: EraDef = {
  id: "galaxy",
  name: "Galaxy",
  phrase: { the: "the Galaxy", in: "in the Galaxy" },
  goal: { name: "Jump to Galaxy", cost: 4.4e41 },
  lines: [
    {
      id: "shuttle",
      name: "Shuttle",
      unlockCost: 0,
      repairSeconds: 1.5,
      basePay: 3.7e29,
      levelCostBase: 2.5e30,
      levelCostGrowth: 1.18,
      mechanicCost: 3.4e31,
    },
    {
      id: "starship",
      name: "Starship",
      unlockCost: 1.4e32,
      repairSeconds: 5,
      basePay: 5.3e30,
      levelCostBase: 1.9e32,
      levelCostGrowth: 1.14,
      mechanicCost: 3e33,
    },
    {
      id: "warpCruiser",
      name: "Warp cruiser",
      unlockCost: 1.9e34,
      repairSeconds: 15,
      basePay: 3.6e32,
      levelCostBase: 1.3e34,
      levelCostGrowth: 1.12,
      mechanicCost: 9e34,
    },
  ],
  shop: [
    { id: "starDecals", name: "Star Decals", description: "Shuttle pay ×2", cost: 3.5e33, effect: { stat: "pay", target: "shuttle", multiplier: 2 } },
    { id: "plasmaGloves", name: "Plasma Gloves", description: "Tap power ×2", cost: 1.5e34, effect: { stat: "tapPower", target: "all", multiplier: 2 } },
    { id: "ionEngine", name: "Ion Engine", description: "Shuttle speed ×2", cost: 6.5e34, effect: { stat: "speed", target: "shuttle", multiplier: 2 } },
    { id: "captainsChair", name: "Captain's Chair", description: "Starship pay ×2", cost: 2.8e35, effect: { stat: "pay", target: "starship", multiplier: 2 } },
    { id: "nanoBots", name: "Nano Bots", description: "Starship speed ×2", cost: 1.2e36, effect: { stat: "speed", target: "starship", multiplier: 2 } },
    { id: "alienReviews", name: "Alien Reviews", description: "All lines pay ×3", cost: 5.2e36, effect: { stat: "pay", target: "all", multiplier: 3 } },
    { id: "warpCore", name: "Warp Core", description: "Warp cruiser pay ×2", cost: 2.3e37, effect: { stat: "pay", target: "warpCruiser", multiplier: 2 } },
    { id: "timeBender", name: "Time Bender", description: "Warp cruiser speed ×2", cost: 9.7e37, effect: { stat: "speed", target: "warpCruiser", multiplier: 2 } },
    { id: "goldenShuttle", name: "Golden Shuttle", description: "Shuttle pay ×5", cost: 4.2e38, effect: { stat: "pay", target: "shuttle", multiplier: 5 } },
    { id: "royalStarship", name: "Royal Starship", description: "Starship pay ×5", cost: 1.8e39, effect: { stat: "pay", target: "starship", multiplier: 5 } },
    { id: "galacticFame", name: "Galactic Fame", description: "All lines pay ×2", cost: 7.8e39, effect: { stat: "pay", target: "all", multiplier: 2 } },
    { id: "wormholeBench", name: "Wormhole Bench", description: "All lines speed ×2", cost: 3.4e40, effect: { stat: "speed", target: "all", multiplier: 2 } },
  ],
};
