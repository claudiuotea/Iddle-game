/**
 * Economy constants from docs/GDD.md.
 *
 * All tunable numbers live in src/content/, never inside the game logic,
 * so the simulator can try other values and remote config can override them later.
 */
export const ECONOMY = {
  /** Deposit cap levels in hours (GDD §6). */
  depositCapHours: [2, 3, 4, 5, 6, 8],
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
    progressPerTap: 0.05,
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
