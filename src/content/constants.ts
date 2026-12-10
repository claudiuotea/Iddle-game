/**
 * Economy constants from docs/GDD.md.
 *
 * All tunable numbers live in src/content/, never inside the game logic,
 * so the simulator can try other values and remote config can override them later.
 */
export const ECONOMY = {
  /**
   * Deposit cap levels (GDD §6): index = cap level, level 0 is free. The plan is one upgrade per era: 3 h is the
   * Garage price (tuned in M3); the others are placeholders above the Garage goal until M4.
   */
  deposit: {
    capLevels: [
      { hours: 2, cost: 0 },
      { hours: 3, cost: 500_000 },
      { hours: 4, cost: 20_000_000 },
      { hours: 5, cost: 100_000_000 },
      { hours: 6, cost: 500_000_000 },
      { hours: 8, cost: 2_500_000_000 },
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
  energy: {
    refillMinutes: 20,
    refillCap: 10,
    overflowCap: 50,
  },
  shields: {
    max: 3,
  },
  /** Vehicle lines (GDD §4.1). */
  lines: {
    mechanicLevel: 5,
    speedMilestones: [10, 25, 50, 100, 200],
    milestoneSpeedMultiplier: 2,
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
   */
  saveLimits: {
    maxLineLevel: 100_000,
    maxCoins: 1e300,
    maxElapsedSeconds: 1e12,
  },
} as const;
