/**
 * The simulated players (docs/milestones/M3.md §4): traits, presets and mixed crowds. These are assumptions
 * about people. The game's numbers are tuned to them, never the other way round.
 */
import { createRng, type Rng } from "../core/rng";

export interface PlayerTraits {
  id: string;
  /** firstMinutes null = the first visit lasts until the goal (one sitting). */
  visits: { perDay: number; firstMinutes: number | null; laterMinutes: number };
  /** Speed-up taps per second while tapping, and the share of the visit spent tapping. */
  tapsPerSecond: number;
  tapShare: number;
  /** 0 = always the cheapest affordable thing, 1 = always saves for the best value; between: chance per purchase decision. */
  planning: number;
  /** Seconds between looks at the screen (buying, starting idle manual lines), and most purchases per look. */
  lookSeconds: number;
  buysPerLook: number;
  /**
   * Stops other spending when the era goal is at most this many seconds of income away. 0 = decides by value
   * (a planner already skips what doesn't pay for itself before the goal).
   */
  saveForGoalSeconds: number;
  /** Chance per purchase decision to pick a random thing instead. */
  mistakes: number;
  /**
   * Chance per visit to keep the money once the next return will pay the era goal. From the second era on: the Garage
   * was tuned without it. 0 for planners, who decide by value.
   */
  savesBetweenVisits: number;
  /**
   * In these eras the player stops buying once the goal is affordable and changes era one absence later (to see if
   * waiting pays). Everywhere else they change era at once.
   */
  waitsForReturn: "never" | "firstEra" | "everyEra";
  /** Holds back purchases until the next rush order is offered (to see if that pays). */
  waitsForOrders: boolean;
  raids: {
    /** The level this player likes; others are never played. */
    level: string;
    /** stopsWell: stops when going on is worth less on average; goesOn: always opens everything. */
    nerves: "stopsWell" | "goesOn";
    /**
     * When the player raids (one raid, then the rest): atOnce: as soon as a raid can start; whenFull: once energy is full;
     * lateInEra: saves it until half the goal is there (to see if that pays).
     */
    spends: "atOnce" | "whenFull" | "lateInEra";
    /** The bag size: plain (1) or the biggest the energy pays for. */
    stake: "plain" | "biggest";
  };
}

export const PRESETS: PlayerTraits[] = [
  {
    id: "active",
    visits: { perDay: 6, firstMinutes: null, laterMinutes: 8 },
    tapsPerSecond: 4,
    tapShare: 0.5,
    planning: 0.5,
    lookSeconds: 2,
    buysPerLook: 3,
    saveForGoalSeconds: 120,
    mistakes: 0.05,
    savesBetweenVisits: 1,
    waitsForReturn: "never",
    waitsForOrders: false,
    raids: { level: "bold", nerves: "stopsWell", spends: "atOnce", stake: "biggest" },
  },
  {
    id: "optimizer",
    visits: { perDay: 15, firstMinutes: null, laterMinutes: 15 },
    tapsPerSecond: 8,
    tapShare: 1,
    planning: 1,
    lookSeconds: 1,
    buysPerLook: 5,
    saveForGoalSeconds: 0,
    mistakes: 0,
    savesBetweenVisits: 0,
    waitsForReturn: "never",
    waitsForOrders: false,
    raids: { level: "reckless", nerves: "stopsWell", spends: "atOnce", stake: "biggest" },
  },
  {
    id: "casual",
    visits: { perDay: 3, firstMinutes: 8, laterMinutes: 5 },
    tapsPerSecond: 3,
    tapShare: 0.3,
    planning: 0.5,
    lookSeconds: 3,
    buysPerLook: 3,
    saveForGoalSeconds: 120,
    mistakes: 0.1,
    savesBetweenVisits: 1,
    waitsForReturn: "never",
    waitsForOrders: false,
    raids: { level: "bold", nerves: "goesOn", spends: "atOnce", stake: "biggest" },
  },
  {
    id: "impulsive",
    visits: { perDay: 10, firstMinutes: 6, laterMinutes: 4 },
    tapsPerSecond: 6,
    tapShare: 0.7,
    planning: 0,
    lookSeconds: 1.5,
    buysPerLook: 5,
    saveForGoalSeconds: 60,
    mistakes: 0.1,
    savesBetweenVisits: 0.25,
    waitsForReturn: "never",
    waitsForOrders: false,
    raids: { level: "reckless", nerves: "goesOn", spends: "atOnce", stake: "biggest" },
  },
  {
    id: "slow",
    visits: { perDay: 2, firstMinutes: 12, laterMinutes: 10 },
    tapsPerSecond: 1,
    tapShare: 0.1,
    planning: 1,
    lookSeconds: 5,
    buysPerLook: 3,
    saveForGoalSeconds: 0,
    mistakes: 0.02,
    savesBetweenVisits: 0,
    waitsForReturn: "never",
    waitsForOrders: false,
    raids: { level: "safe", nerves: "goesOn", spends: "whenFull", stake: "biggest" },
  },
  {
    id: "idle",
    visits: { perDay: 1, firstMinutes: 5, laterMinutes: 3 },
    tapsPerSecond: 0,
    tapShare: 0,
    planning: 0.5,
    lookSeconds: 4,
    buysPerLook: 3,
    saveForGoalSeconds: 120,
    mistakes: 0.05,
    savesBetweenVisits: 1,
    waitsForReturn: "never",
    waitsForOrders: false,
    raids: { level: "safe", nerves: "goesOn", spends: "atOnce", stake: "biggest" },
  },
];

const ACTIVE = PRESETS.find((p) => p.id === "active")!;

/** Player types that are only played when named with --preset: not in a mix, and not part of the M3 Garage rules. */
export const EXTRA_PRESETS: PlayerTraits[] = [
  /** Spends everything on the cheapest thing: can such a player get stuck? */
  { ...ACTIVE, id: "neverSaves", planning: 0, saveForGoalSeconds: 0, savesBetweenVisits: 0 },
  /** Waits one absence before every era change: does that trick pay? */
  { ...ACTIVE, id: "activeWaits", waitsForReturn: "everyEra" },
  /** The stronger version: waits only before leaving the first era, where an absence is worth many times the goal. */
  { ...ACTIVE, id: "activeWaitsOnce", waitsForReturn: "firstEra" },
  /** Buys nothing while a rush order can still come: does help pay more than playing? */
  { ...ACTIVE, id: "activeHoldsBack", waitsForOrders: true },
  /** Saves its energy for the end of an era, when loot is worth most. */
  { ...ACTIVE, id: "activeSavesEnergy", raids: { ...ACTIVE.raids, spends: "lateInEra" } },
];

/** Names for the report. */
export const PRESET_NAMES: Record<string, string> = {
  active: "Active",
  optimizer: "Optimizer",
  casual: "Casual",
  impulsive: "Impulsive",
  slow: "Slow and steady",
  idle: "Idle",
  neverSaves: "Never saves",
  activeWaits: "Active who waits",
  activeWaitsOnce: "Active who waits once",
  activeHoldsBack: "Active who waits for orders",
  activeSavesEnergy: "Active who saves energy",
};

/** Mixed crowds: percent of each preset (must add up to 100). */
export const MIXES: Record<string, Record<string, number>> = {
  standard: { casual: 40, idle: 20, impulsive: 15, slow: 10, active: 10, optimizer: 5 },
};

/** How much one simulated player differs from the preset: each value is multiplied by 1 ± this (uniform). */
export const VARIATION = { tapsPerSecond: 0.25, tapShare: 0.25, lookSeconds: 0.2, visitLength: 0.25, visitGap: 0.3 };

/** Taps come in bursts: the first tapShare of every period is spent tapping. */
export const TAP_PERIOD_SECONDS = 20;
/** A mistake picks something affordable within this time; nobody waits long for a random thing. */
export const MISTAKE_WAIT_SECONDS = 60;
/** After losing time to the deposit cap, a player buys the next cap when it costs at most this share of the coins. */
export const CAP_COIN_SHARE = 0.25;
/** From the second era on, levels are bought in steps of up to this many when the step costs at most this share of the coins. */
export const LEVEL_STEP = { most: 10, coinShare: 0.1 };

export function findPreset(id: string): PlayerTraits {
  const all = [...PRESETS, ...EXTRA_PRESETS];
  const preset = all.find((p) => p.id === id);
  if (!preset) throw new Error(`unknown preset "${id}" (known: ${all.map((p) => p.id).join(", ")})`);
  return preset;
}

/** How many players of each preset a mixed crowd of `total` has. Exact numbers, not drawn at random. */
export function mixCounts(mix: Record<string, number>, total: number): { preset: string; count: number }[] {
  const entries = Object.entries(mix);
  const sum = entries.reduce((n, [, weight]) => n + weight, 0);
  if (sum !== 100) throw new Error(`mix weights must add up to 100, got ${sum}`);
  let weightSoFar = 0;
  let playersSoFar = 0;
  return entries.map(([preset, weight]) => {
    findPreset(preset);
    if (!(weight >= 0)) throw new Error(`mix weight of "${preset}" must be >= 0, got ${weight}`);
    // Rounding the running total keeps the sum exact for any crowd size.
    weightSoFar += weight;
    const upTo = Math.round((weightSoFar * total) / 100);
    const count = upTo - playersSoFar;
    playersSoFar = upTo;
    return { preset, count };
  });
}

/** 32-bit hash of any parts, for seeds (FNV-1a with a final mix). */
export function hashSeed(...parts: (string | number)[]): number {
  let h = 0x811c9dc5;
  for (const char of parts.join("|")) h = Math.imul(h ^ char.codePointAt(0)!, 0x01000193);
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

/** Seed of one player of a crowd. Depends only on the base seed, the preset and the player's number. */
export function playerSeed(baseSeed: number, presetId: string, playerNumber: number): number {
  return hashSeed(baseSeed, presetId, playerNumber);
}

/** The player's own random streams, so one kind of draw never shifts another. */
export function playerStreams(seed: number): { traits: Rng; visits: Rng; decisions: Rng; saving: Rng } {
  return {
    traits: createRng(hashSeed(seed, "traits")),
    visits: createRng(hashSeed(seed, "visits")),
    decisions: createRng(hashSeed(seed, "decisions")),
    saving: createRng(hashSeed(seed, "saving")),
  };
}

/** A factor in [1 - spread, 1 + spread). */
export function vary(rng: Rng, spread: number): number {
  return 1 - spread + 2 * spread * rng.next();
}

/** One player of the preset: the same traits with small differences. */
export function varyTraits(traits: PlayerTraits, rng: Rng): PlayerTraits {
  return {
    ...traits,
    tapsPerSecond: traits.tapsPerSecond * vary(rng, VARIATION.tapsPerSecond),
    tapShare: Math.min(1, traits.tapShare * vary(rng, VARIATION.tapShare)),
    lookSeconds: traits.lookSeconds * vary(rng, VARIATION.lookSeconds),
  };
}
