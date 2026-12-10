/**
 * Era 4, the Launch Pad (docs/GDD.md §4).
 * Few, big steps: levels get expensive fast, so each one is a decision.
 * Starting numbers from docs/milestones/M4-numbers.md §3; rough until M9.
 */
import type { EraDef } from "./types";

export const LAUNCH_PAD: EraDef = {
  id: "launchPad",
  name: "Launch Pad",
  phrase: { the: "the Launch Pad", in: "at the Launch Pad" },
  goal: { name: "Reach Orbit", cost: 3e26 },
  lines: [
    {
      id: "propPlane",
      name: "Prop plane",
      unlockCost: 0,
      repairSeconds: 2,
      basePay: 1.2e16,
      levelCostBase: 2.5e16,
      levelCostGrowth: 1.32,
      mechanicCost: 6.4e17,
    },
    {
      id: "jet",
      name: "Jet",
      unlockCost: 1.7e19,
      repairSeconds: 6,
      basePay: 1.1e17,
      levelCostBase: 4.1e18,
      levelCostGrowth: 1.27,
      mechanicCost: 1e20,
    },
    {
      id: "testRocket",
      name: "Test rocket",
      unlockCost: 3e20,
      repairSeconds: 15,
      basePay: 1.8e18,
      levelCostBase: 2.6e20,
      levelCostGrowth: 1.24,
      mechanicCost: 3e21,
    },
  ],
  shop: [
    { id: "stuntSmoke", name: "Stunt Smoke", description: "Prop plane pay ×3", cost: 8.9e19, effect: { stat: "pay", target: "propPlane", multiplier: 3 } },
    { id: "pilotGloves", name: "Pilot Gloves", description: "Tap power ×2", cost: 2.7e20, effect: { stat: "tapPower", target: "all", multiplier: 2 } },
    { id: "firstClass", name: "First Class", description: "Jet pay ×3", cost: 8.4e20, effect: { stat: "pay", target: "jet", multiplier: 3 } },
    { id: "propGrease", name: "Prop Grease", description: "Prop plane speed ×2", cost: 2.6e21, effect: { stat: "speed", target: "propPlane", multiplier: 2 } },
    { id: "shinyNoseCone", name: "Shiny Nose Cone", description: "Test rocket pay ×3", cost: 7.9e21, effect: { stat: "pay", target: "testRocket", multiplier: 3 } },
    { id: "turbineTool", name: "Turbine Tool", description: "Jet speed ×2", cost: 2.4e22, effect: { stat: "speed", target: "jet", multiplier: 2 } },
    { id: "missionPatch", name: "Mission Patch", description: "All lines pay ×3", cost: 7.4e22, effect: { stat: "pay", target: "all", multiplier: 3 } },
    { id: "fuelPump", name: "Fuel Pump", description: "Test rocket speed ×2", cost: 2.3e23, effect: { stat: "speed", target: "testRocket", multiplier: 2 } },
    { id: "goldenPropeller", name: "Golden Propeller", description: "Prop plane pay ×4", cost: 7e23, effect: { stat: "pay", target: "propPlane", multiplier: 4 } },
    { id: "afterburner", name: "Afterburner", description: "Jet pay ×4", cost: 2.1e24, effect: { stat: "pay", target: "jet", multiplier: 4 } },
    { id: "boosterPack", name: "Booster Pack", description: "Test rocket pay ×4", cost: 6.6e24, effect: { stat: "pay", target: "testRocket", multiplier: 4 } },
    { id: "countdownClock", name: "Countdown Clock", description: "All lines pay ×4", cost: 2e25, effect: { stat: "pay", target: "all", multiplier: 4 } },
  ],
};
