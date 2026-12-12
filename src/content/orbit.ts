/**
 * Era 5, Orbit (docs/GDD.md §4).
 * The long climb: many cheap levels, so a bonus level is never far.
 * Starting numbers from docs/milestones/M4-numbers.md §3; rough until M9.
 */
import type { EraDef } from "./types";

export const ORBIT: EraDef = {
  id: "orbit",
  name: "Orbit",
  phrase: { the: "Orbit", in: "in Orbit" },
  goal: { name: "Go Galactic", cost: 9.8e33 },
  lines: [
    {
      id: "satellite",
      name: "Satellite",
      unlockCost: 0,
      repairSeconds: 1.5,
      basePay: 1.1e22,
      levelCostBase: 1e23,
      levelCostGrowth: 1.12,
      mechanicCost: 1.1e24,
    },
    {
      id: "spaceCapsule",
      name: "Space capsule",
      unlockCost: 2.6e24,
      repairSeconds: 4,
      basePay: 7.4e22,
      levelCostBase: 4.6e24,
      levelCostGrowth: 1.1,
      mechanicCost: 5.1e25,
    },
    {
      id: "stationModule",
      name: "Station module",
      unlockCost: 1.3e26,
      repairSeconds: 10,
      basePay: 2.2e24,
      levelCostBase: 7.8e25,
      levelCostGrowth: 1.09,
      mechanicCost: 5.6e26,
    },
  ],
  shop: [
    { id: "goldFoil", name: "Gold Foil", description: "Satellite pay ×2", cost: 7.8e25, effect: { stat: "pay", target: "satellite", multiplier: 2 } },
    { id: "spaceGloves", name: "Space Gloves", description: "Tap power ×2", cost: 4.9e26, effect: { stat: "tapPower", target: "all", multiplier: 2 } },
    { id: "solarPanels", name: "Solar Panels", description: "Satellite speed ×2", cost: 3.1e27, effect: { stat: "speed", target: "satellite", multiplier: 2 } },
    { id: "heatShield", name: "Heat Shield", description: "Space capsule pay ×2", cost: 2e28, effect: { stat: "pay", target: "spaceCapsule", multiplier: 2 } },
    { id: "dockingArm", name: "Docking Arm", description: "Space capsule speed ×2", cost: 1.3e29, effect: { stat: "speed", target: "spaceCapsule", multiplier: 2 } },
    { id: "spaceWifi", name: "Space Wi-Fi", description: "All lines pay ×2", cost: 8e29, effect: { stat: "pay", target: "all", multiplier: 2 } },
    { id: "panoramaWindow", name: "Panorama Window", description: "Station module pay ×2", cost: 5e30, effect: { stat: "pay", target: "stationModule", multiplier: 2 } },
    { id: "stationRobot", name: "Station Robot", description: "Station module speed ×2", cost: 3.2e31, effect: { stat: "speed", target: "stationModule", multiplier: 2 } },
    { id: "zeroGTools", name: "Zero-G Tools", description: "All lines speed ×2", cost: 2e32, effect: { stat: "speed", target: "all", multiplier: 2 } },
    { id: "groundControl", name: "Ground Control", description: "All lines pay ×2", cost: 1.3e33, effect: { stat: "pay", target: "all", multiplier: 2 } },
  ],
};
