/**
 * Era 3, the Factory (docs/GDD.md §4).
 * One big machine: save for the Excavator, then it changes everything.
 * Starting numbers from docs/milestones/M4-numbers.md §3; rough until M9.
 */
import type { EraDef } from "./types";

export const FACTORY: EraDef = {
  id: "factory",
  name: "Factory",
  phrase: { the: "the Factory", in: "in the Factory" },
  goal: { name: "Build the Launch Pad", cost: 8.5e19 },
  lines: [
    {
      id: "bus",
      name: "Bus",
      unlockCost: 0,
      repairSeconds: 3,
      basePay: 330e6,
      levelCostBase: 1.3e9,
      levelCostGrowth: 1.16,
      mechanicCost: 21e9,
    },
    {
      id: "truck",
      name: "Truck",
      unlockCost: 99e9,
      repairSeconds: 6,
      basePay: 850e6,
      levelCostBase: 65e9,
      levelCostGrowth: 1.15,
      mechanicCost: 2e12,
    },
    {
      id: "excavator",
      name: "Excavator",
      unlockCost: 130e12,
      repairSeconds: 20,
      basePay: 450e9,
      levelCostBase: 43e12,
      levelCostGrowth: 1.13,
      mechanicCost: 310e12,
    },
  ],
  shop: [
    { id: "comfySeats", name: "Comfy Seats", description: "Bus pay ×2", cost: 2.4e12, effect: { stat: "pay", target: "bus", multiplier: 2 } },
    { id: "doorRobot", name: "Door Robot", description: "Bus speed ×2", cost: 1.1e13, effect: { stat: "speed", target: "bus", multiplier: 2 } },
    { id: "chromeStack", name: "Chrome Stack", description: "Truck pay ×2", cost: 4.6e13, effect: { stat: "pay", target: "truck", multiplier: 2 } },
    { id: "hydraulicGloves", name: "Hydraulic Gloves", description: "Tap power ×2", cost: 2.1e14, effect: { stat: "tapPower", target: "all", multiplier: 2 } },
    { id: "tireRobot", name: "Tire Robot", description: "Truck speed ×2", cost: 9.1e14, effect: { stat: "speed", target: "truck", multiplier: 2 } },
    { id: "bigBucket", name: "Big Bucket", description: "Excavator pay ×3", cost: 4e15, effect: { stat: "pay", target: "excavator", multiplier: 3 } },
    { id: "nightShift", name: "Night Shift", description: "All lines pay ×2", cost: 1.8e16, effect: { stat: "pay", target: "all", multiplier: 2 } },
    { id: "greaseGun", name: "Grease Gun", description: "Excavator speed ×2", cost: 7.9e16, effect: { stat: "speed", target: "excavator", multiplier: 2 } },
    { id: "diamondTeeth", name: "Diamond Teeth", description: "Excavator pay ×3", cost: 3.5e17, effect: { stat: "pay", target: "excavator", multiplier: 3 } },
    { id: "qualityStamp", name: "Quality Stamp", description: "All lines pay ×2", cost: 1.5e18, effect: { stat: "pay", target: "all", multiplier: 2 } },
    { id: "assemblyLine", name: "Assembly Line", description: "All lines speed ×2", cost: 6.9e18, effect: { stat: "speed", target: "all", multiplier: 2 } },
  ],
};
