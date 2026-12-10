/**
 * Economy constants from docs/GDD.md.
 *
 * All tunable numbers live in src/content/, never inside the game logic,
 * so the simulator can try other values and remote config can override them later.
 * Vehicle lines, shop items and safe tables are added here from M1 on.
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
  taps: {
    maxPerSecond: 10,
  },
} as const;
