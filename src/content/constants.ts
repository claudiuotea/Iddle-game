/**
 * Economy constants from docs/GDD.md.
 *
 * All tunable numbers live in src/content/, never inside the game logic,
 * so the simulator can try other values and remote config can override them later.
 */
export const ECONOMY = {
  /**
   * Deposit cap levels (GDD §6): index = cap level, level 0 is free. One upgrade per era, about 4% of the era's goal:
   * a level can be bought from its `era` on. 3 h was tuned in M3, the others are rough until M9 (M4-numbers.md §3.2).
   */
  deposit: {
    capLevels: [
      { hours: 2, cost: 0, era: "garage" },
      { hours: 3, cost: 500_000, era: "garage" },
      { hours: 4, cost: 100e9, era: "workshop" },
      { hours: 5, cost: 3.4e18, era: "factory" },
      { hours: 6, cost: 1.2e25, era: "launchPad" },
      { hours: 8, cost: 3.9e32, era: "orbit" },
    ],
  },
  /** Time away (docs/milestones/M2.md §3.5, §7). */
  offline: {
    /** Shorter absences pay coins like online play: no deposit, no return screen. */
    minAwaySeconds: 60,
    /** From this long away the "Welcome back" return screen shows (shorter ones only fill the HUD chip). */
    returnScreenSeconds: 30 * 60,
    /** Most game time one return can add (30 days). */
    maxAwaySeconds: 30 * 24 * 3600,
    /** How far the last-seen stamp may stay ahead of the wall clock after a clock change (24 h). */
    maxClockDebtSeconds: 24 * 3600,
  },
  /** Being raided while away (docs/milestones/M6b.md §3.1, decisions A-J). Rough until M9. */
  defense: {
    era: "launchPad",
    graceSeconds: 1800,
    /** A real visit ends an absence: a collect, or this much play (user decision 2026-12-15, after the full M6 check). */
    visitSeconds: 60,
    raidEverySeconds: 7200,
    windowSeconds: 86400,
    maxRaidsPerWindow: 3,
    maxRaidsPerAbsence: 3,
    stealShare: [0.3, 0.5],
    /** User decisions 2026-12-15: all thefts since the last collect take at most 20-30% of the deposit's coins (drawn once, at the first). */
    absenceTheftCap: [0.2, 0.3],
    damagedPay: 0.5,
    repairIncomeSeconds: 900,
    revengeSeconds: 86400,
    revengeBonus: 1.5,
    logSize: 10,
  },
  /** Shields block a raid while away (GDD §9.3). Sources in M6b: `atUnlock` when the era of defending opens, and Bold's shield safe. */
  shields: {
    max: 3,
    atUnlock: 2,
  },
  /** Vehicle lines (GDD §4.1). */
  lines: {
    mechanicLevel: 5,
    milestones: [
      { level: 10, stat: "speed", multiplier: 2 },
      { level: 25, stat: "speed", multiplier: 2 },
      { level: 50, stat: "speed", multiplier: 2 },
      { level: 75, stat: "pay", multiplier: 2 },
      { level: 100, stat: "speed", multiplier: 2 },
      { level: 125, stat: "pay", multiplier: 2 },
      { level: 150, stat: "pay", multiplier: 2 },
      { level: 175, stat: "pay", multiplier: 2 },
      { level: 200, stat: "speed", multiplier: 2 },
      { level: 250, stat: "pay", multiplier: 2 },
      { level: 300, stat: "pay", multiplier: 2 },
      { level: 350, stat: "pay", multiplier: 2 },
      { level: 400, stat: "pay", multiplier: 2 },
      { level: 450, stat: "pay", multiplier: 2 },
      { level: 500, stat: "pay", multiplier: 2 },
    ],
  },
  /** Era change: Blueprints, money that moves along, repeated runs of the last era (docs/milestones/M4a.md §4.1, §12). */
  prestige: {
    incomePerBlueprint: 0.05,
    blueprintsAtGoal: 5,
    blueprintPower: 0.5,
    maxPerChange: 10,
    carryShare: 0.01,
    repeatGoalGrowth: 0.15,
  },
  /** Hint and rush order (docs/milestones/M4b.md §3.2). First guesses until M9. */
  help: {
    firstEraHintSeconds: 120,
    hintSeconds: 180,
    hintMaxWaitSeconds: 600,
    orderAfterSeconds: 180,
    orderPaySeconds: 60,
    orderMaxGoalShare: 0.02,
    orderRunSeconds: 20,
    orderTapSeconds: 0.5,
    orderPauseSeconds: 600,
  },
  /**
   * Energy and raids (docs/milestones/M5a.md §3, M6a.md §3.1). Every level costs 3 energy, and with good play each pays 5 units per
   * energy: levels differ only in risk. One raid, then a rest. Rough until M9.
   */
  raids: {
    era: "workshop",
    energy: { start: 5, refillSeconds: 1200, max: 10, maxWithRewards: 50 },
    unitIncomeSeconds: 60,
    unitMaxGoalShare: 0.0025,
    /** The coins one raid can bring home, as a share of the era goal (user decision H, 2026-12-14). Energy loot isn't capped. */
    lootMaxGoalShare: 0.15,
    picks: 3,
    /** Bag sizes ("stakes"): s costs s × the level's energy and multiplies all loot by s. */
    stakes: [1, 2, 3],
    /** After a raid ends, the next normal raid waits this long (game time, also while away). */
    restSeconds: 3600,
    levels: [
      {
        id: "safe",
        name: "Safe",
        energy: 3,
        safes: [
          { safe: { kind: "coins", units: 7.5 }, count: 6 },
          { safe: { kind: "empty" }, count: 3 },
        ],
      },
      {
        id: "bold",
        name: "Bold",
        energy: 3,
        safes: [
          { safe: { kind: "coins", units: 10.5 }, count: 3 },
          { safe: { kind: "coins", units: 4.5 }, count: 3 },
          { safe: { kind: "energy", energy: 3 }, count: 1 },
          /** +1 shield from the era of defending on, empty before (M6b decision D). */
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
      { id: "rex", name: "Rusty Rex", era: "workshop" },
      { id: "bolt", name: "Betty Bolt", era: "workshop" },
      { id: "wrench", name: "Wanda Wrench", era: "workshop" },
      { id: "diesel", name: "Baron Diesel", era: "workshop" },
      { id: "piston", name: "Pete Piston", era: "factory" },
      { id: "chrome", name: "Countess Chrome", era: "factory" },
      { id: "rita", name: "Rocket Rita", era: "launchPad" },
      { id: "countdown", name: "Captain Countdown", era: "launchPad" },
      { id: "magnet", name: "Major Magnet", era: "orbit" },
      { id: "luna", name: "Luna Loop", era: "orbit" },
      { id: "zorp", name: "Zorp the Tinkerer", era: "galaxy" },
      { id: "quasar", name: "Queen Quasar", era: "galaxy" },
    ],
  },
  /** The capsule (docs/milestones/M5c.md §1). Longer flights pay less per hour. First guesses until M9. */
  capsule: {
    era: "orbit",
    flights: [
      { hours: 2, incomeSeconds: 600, maxGoalShare: 0.025 },
      { hours: 4, incomeSeconds: 1080, maxGoalShare: 0.045 },
      { hours: 8, incomeSeconds: 1800, maxGoalShare: 0.075 },
    ],
  },
  /** Turbo meter (GDD §10, docs/milestones/M4b.md §3.3). First guesses until M9. */
  turbo: {
    era: "factory",
    tapsToFill: 50,
    chargePerSecond: 0.25,
    restSeconds: 1200,
    boostMultiplier: 2,
    boostSeconds: 180,
    bagIncomeSeconds: 180,
    bagMaxGoalShare: 0.01,
    saleShare: 0.1,
    saleSeconds: 30,
    saleMaxIncomeSeconds: 180,
    energyReward: 1,
    cardsOffered: 3,
  },
  /** Tapping (GDD §4.1, §10). */
  taps: {
    maxPerSecond: 10,
    windowSeconds: 1,
    progressPerTap: 0.08,
  },
  /**
   * Upper bounds for values loaded from a save (GDD §13). Far above anything reachable in play;
   * they keep a tampered save from overflowing the economy to Infinity or breaking the tap window.
   * maxCoins also limits money in play: infinite money couldn't be saved.
   */
  saveLimits: {
    maxLineLevel: 100_000,
    maxCoins: 1e300,
    maxElapsedSeconds: 1e12,
    maxBlueprints: 1e6,
    maxRaidSafes: 9,
    maxSafeUnits: 100,
    maxRaidStake: 3,
    maxRaidLog: 10,
  },
} as const;
