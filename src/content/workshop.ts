/**
 * Era 2, the Workshop (docs/GDD.md §4).
 * Three partners: all lines open within minutes and stay close in strength, so which one to push is the question.
 * Starting numbers from docs/milestones/M4-numbers.md §3; rough until M9.
 */
import type { EraDef } from "./types";

export const WORKSHOP: EraDef = {
  id: "workshop",
  name: "Workshop",
  phrase: { the: "the Workshop", in: "in the Workshop" },
  goal: { name: "Open the Factory", cost: 2.5e12 },
  lines: [
    {
      id: "hatchback",
      name: "Hatchback",
      unlockCost: 0,
      repairSeconds: 1.5,
      basePay: 1300,
      levelCostBase: 5000,
      levelCostGrowth: 1.2,
      mechanicCost: 73_000,
    },
    {
      id: "pickup",
      name: "Pickup truck",
      unlockCost: 75_000,
      repairSeconds: 4,
      basePay: 4700,
      levelCostBase: 130_000,
      levelCostGrowth: 1.17,
      mechanicCost: 1_900_000,
    },
    {
      id: "sportsCar",
      name: "Sports car",
      unlockCost: 2_100_000,
      repairSeconds: 8,
      basePay: 13_000,
      levelCostBase: 1_600_000,
      levelCostGrowth: 1.15,
      mechanicCost: 12_000_000,
    },
  ],
  shop: [
    { id: "carWax", name: "Car Wax", description: "Hatchback pay ×2", cost: 1.5e6, effect: { stat: "pay", target: "hatchback", multiplier: 2 } },
    { id: "powerGloves", name: "Power Gloves", description: "Tap power ×2", cost: 4.5e6, effect: { stat: "tapPower", target: "all", multiplier: 2 } },
    { id: "towHitch", name: "Tow Hitch", description: "Pickup truck pay ×2", cost: 13e6, effect: { stat: "pay", target: "pickup", multiplier: 2 } },
    { id: "racingStripes", name: "Racing Stripes", description: "Sports car pay ×2", cost: 38e6, effect: { stat: "pay", target: "sportsCar", multiplier: 2 } },
    { id: "quickJack", name: "Quick Jack", description: "Hatchback speed ×2", cost: 110e6, effect: { stat: "speed", target: "hatchback", multiplier: 2 } },
    { id: "coffeeCorner", name: "Coffee Corner", description: "All lines pay ×2", cost: 320e6, effect: { stat: "pay", target: "all", multiplier: 2 } },
    { id: "wheelGun", name: "Wheel Gun", description: "Pickup truck speed ×2", cost: 930e6, effect: { stat: "speed", target: "pickup", multiplier: 2 } },
    { id: "pitCrew", name: "Pit Crew", description: "Sports car speed ×2", cost: 2.7e9, effect: { stat: "speed", target: "sportsCar", multiplier: 2 } },
    { id: "paintBooth", name: "Paint Booth", description: "All lines pay ×3", cost: 7.8e9, effect: { stat: "pay", target: "all", multiplier: 3 } },
    { id: "carLift", name: "Car Lift", description: "All lines speed ×2", cost: 23e9, effect: { stat: "speed", target: "all", multiplier: 2 } },
  ],
};
