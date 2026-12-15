/**
 * Daily gifts, the streak with its milestones and perks, visit gifts, missions and the store-review rule (docs/milestones/M7.md §3.3, §3.4,
 * §3.8). Rough numbers: M9 tunes them. Coin rewards are seconds of normal income, at most a share of the era goal.
 */
import type { Content, CoinReward, MissionDef, Reward } from "./types";

const coins = (incomeSeconds: number, maxGoalShare: number): CoinReward => ({ incomeSeconds, maxGoalShare });

/** The reward of most missions, and of the harder ones. */
const MISSION: Reward = { coins: coins(300, 0.005) };
const MISSION_PLUS: Reward = { coins: coins(300, 0.005), energy: 1 };

const MISSIONS: MissionDef[] = [
  { id: "taps", text: "Tap vehicles 200 times", era: null, count: "taps", target: 200, reward: MISSION, oneVisit: true },
  { id: "levels", text: "Buy 25 levels", era: null, count: "levels", target: 25, reward: MISSION, oneVisit: true },
  { id: "bonusLevels", text: "Reach 2 speed or pay bonuses", era: null, count: "bonusLevels", target: 2, reward: MISSION_PLUS, oneVisit: true },
  { id: "shopItems", text: "Buy 2 Shop items", era: null, count: "shopItems", target: 2, reward: MISSION, oneVisit: true, possible: "unownedShopItems" },
  { id: "mechanic", text: "Hire a mechanic", era: "garage", count: "mechanics", target: 1, reward: MISSION, oneVisit: true, possible: "lineWithoutMechanic" },
  { id: "unlock", text: "Unlock a line", era: "garage", count: "unlocks", target: 1, reward: MISSION, oneVisit: true, possible: "lockedLine" },
  { id: "raidLoot", text: "Bring loot home from a raid", era: "workshop", count: "raids", target: 1, reward: MISSION_PLUS, oneVisit: true },
  { id: "bigBag", text: "Raid with a Big bag or bigger", era: "workshop", count: "bigBag", target: 1, reward: MISSION_PLUS, oneVisit: true },
  { id: "safes", text: "Open 2 safes in one raid and keep the loot", era: "workshop", count: "safes", target: 1, reward: MISSION_PLUS, oneVisit: true },
  { id: "turboCard", text: "Pick a Turbo card", era: "factory", count: "turboCards", target: 1, reward: MISSION, oneVisit: true },
  { id: "collects", text: "Collect the deposit 2 times", era: "launchPad", count: "collects", target: 2, reward: MISSION_PLUS, oneVisit: false },
  { id: "capsule", text: "Send the capsule", era: "orbit", count: "capsules", target: 1, reward: MISSION, oneVisit: true },
  { id: "shopItems4", text: "Buy 4 Shop items", era: "galaxy", count: "shopItems", target: 4, reward: MISSION_PLUS, oneVisit: true, possible: "unownedShopItems" },
];

export const DAILY: Content["daily"] = {
  dayGifts: [
    { coins: coins(300, 0.005) },
    { coins: coins(180, 0.003), energy: 2 },
    { coins: coins(300, 0.005), turbo: true },
    { coins: coins(450, 0.0075) },
    { coins: coins(180, 0.003), energy: 2 },
    { coins: coins(300, 0.005), turbo: true },
    { coins: coins(600, 0.01), energy: 3 },
  ],
  dailyShields: 1,
  fallbacks: { energy: coins(120, 0.002), turbo: coins(180, 0.003), shields: coins(300, 0.005) },
  gifts: { perDay: 3, gapSeconds: 3 * 3600, reward: { coins: coins(180, 0.005), energy: 1 } },
  missionsPerDay: 3,
  allDoneTable: [
    { weight: 40, reward: { coins: coins(600, 0.01) } },
    { weight: 15, reward: { coins: coins(1200, 0.02) } },
    { weight: 25, reward: { energy: 3 } },
    { weight: 12, reward: { turbo: true } },
    { weight: 8, reward: { shields: 1 } },
  ],
  streak: {
    winBackMaxMissedDays: 3,
    breakMinGameSeconds: 86400,
    milestones: [
      { day: 7, perk: { energyCap: 1 }, gift: { coins: coins(1200, 0.02), energy: 3 } },
      { day: 14, perk: { depositSeconds: 1800 }, gift: { coins: coins(1800, 0.03), energy: 3 } },
      { day: 30, perk: { incomeShare: 0.03 }, gift: { coins: coins(2700, 0.045), energy: 6 } },
      { day: 60, perk: { refillShare: 0.1 }, gift: { coins: coins(3600, 0.06), energy: 6 } },
      { day: 100, perk: { shieldSlots: 1 }, gift: { coins: coins(5400, 0.09), energy: 9 } },
      { day: 150, perk: { depositSeconds: 1800 }, gift: { coins: coins(7200, 0.12), energy: 9 } },
      { day: 200, perk: { incomeShare: 0.03 }, gift: { coins: coins(7200, 0.12), energy: 9 } },
      { day: 365, perk: { incomeShare: 0.04, badge: "goldenWrench" }, gift: { coins: coins(10800, 0.18), energy: 9 } },
    ],
    repeatEveryDays: 100,
    perkCaps: { incomeShare: 0.1, depositSeconds: 3600, energyCap: 1, refillShare: 0.1, shieldSlots: 1 },
  },
  missions: MISSIONS,
};

export const REVIEW: Content["review"] = { minDaysPlayed: 3, lossQuietSeconds: 86400, minDaysBetween: 30, maxAsks: 3 };
