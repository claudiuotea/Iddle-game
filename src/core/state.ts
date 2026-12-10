/**
 * The game state: plain JSON, so it can be saved, loaded and copied freely.
 *
 * All rules that change it live in pure functions (production.ts, actions.ts).
 * Every core function takes the content as its last parameter (default CONTENT),
 * so the simulator can run the same rules with other numbers.
 */
import { CONTENT, type Content, type EraDef, type LineDef, type LineId, type ShopItemId } from "../content";

/** Bump when the save format changes, and add a migration in save.ts. */
export const SAVE_VERSION = 3;

export interface LineState {
  /** 0 = locked, >= 1 = unlocked. */
  level: number;
  hasMechanic: boolean;
  /** Manual lines: true between the tap that starts a repair and the payout. Automated lines: always true. */
  repairing: boolean;
  /** Fraction of the current repair, in [0, 1). */
  progress: number;
  /** Lifetime counter; the UI diffs it for "+$" popups. */
  repairsCompleted: number;
}

/** Money earned while away, waiting to be collected (GDD §6). */
export interface DepositState {
  /** Uncollected money, >= 0. */
  amount: number;
  /** Production seconds credited since the last collect, in [0, cap]. */
  filledSeconds: number;
  /** Index into content.deposit.capLevels. */
  capLevel: number;
}

/**
 * Wall-clock stamps in ms since the epoch. The game reads the wall clock and passes it in; core never
 * reads a clock. Only used to measure absences (and days since install), never mixed with game time.
 */
export interface WallClockState {
  /** Highest wall time seen so far; null = never stamped. */
  lastSeenMs: number | null;
  /** Wall time of the first stamp (install); null = never stamped. */
  firstSeenMs: number | null;
}

export interface GameState {
  saveVersion: number;
  rngState: number;
  /**
   * Game time in seconds; the only clock the rules use. Advanced by tick and by accepted time away
   * (offline.ts), never moved backwards. Every game-time stamp in the state is in this clock.
   */
  elapsedSeconds: number;
  coins: number;
  /** 0 = Garage. */
  eraIndex: number;
  lines: Record<LineId, LineState>;
  shopOwned: ShopItemId[];
  /** elapsedSeconds of the accepted taps inside the last tap window. */
  recentTapTimes: number[];
  stats: { coinsEarnedThisRun: number; totalTaps: number };
  deposit: DepositState;
  wallClock: WallClockState;
}

/**
 * What happens to each part of the state on prestige (era change, M4), by dotted path. A path that is a
 * key here covers everything under it (e.g. "lines"). state.test.ts checks that every field of
 * createInitialState() is covered, so a new field must be classified here.
 */
export const PRESTIGE_RULES: Record<string, "kept" | "reset"> = {
  saveVersion: "kept",
  rngState: "kept",
  elapsedSeconds: "kept",
  recentTapTimes: "kept",
  "stats.totalTaps": "kept",
  "deposit.capLevel": "kept",
  "wallClock.lastSeenMs": "kept",
  "wallClock.firstSeenMs": "kept",
  coins: "reset",
  /** Set to the new era. */
  eraIndex: "reset",
  lines: "reset",
  shopOwned: "reset",
  "stats.coinsEarnedThisRun": "reset",
  /** M2 decision 7: the era change collects the deposit first (M4). */
  "deposit.amount": "reset",
  "deposit.filledSeconds": "reset",
};

export function lockedLine(): LineState {
  return { level: 0, hasMechanic: false, repairing: false, progress: 0, repairsCompleted: 0 };
}

export function createInitialState(seed: number, content: Content = CONTENT): GameState {
  const lines: Record<LineId, LineState> = {};
  for (const def of currentEra({ eraIndex: 0 }, content).lines) {
    lines[def.id] = { ...lockedLine(), level: def.unlockCost === 0 ? 1 : 0 };
  }
  return {
    saveVersion: SAVE_VERSION,
    rngState: seed >>> 0,
    elapsedSeconds: 0,
    coins: 0,
    eraIndex: 0,
    lines,
    shopOwned: [],
    recentTapTimes: [],
    stats: { coinsEarnedThisRun: 0, totalTaps: 0 },
    deposit: { amount: 0, filledSeconds: 0, capLevel: 0 },
    wallClock: { lastSeenMs: null, firstSeenMs: null },
  };
}

/**
 * Moves game time by deltaSeconds, together with every game-time stamp in the state, so their
 * distances stay the same. Each milestone that adds a game-time stamp (energy, boosts, raid timers)
 * must map it in mapGameTime and add it to the list in state.test.ts.
 */
export function shiftGameTime(state: GameState, deltaSeconds: number): GameState {
  return mapGameTime(state, (t) => t + deltaSeconds);
}

/**
 * Sets game time to toSeconds and moves every game-time stamp with it, keeping each stamp's distance
 * to the game time (used to rebase a save whose game time is too large). Unlike adding a shift, it
 * stays exact for huge values: a stamp equal to the game time lands exactly on toSeconds, and stamps
 * at or below the game time end at or below toSeconds, in the same order.
 */
export function rebaseGameTime(state: GameState, toSeconds: number): GameState {
  return mapGameTime(state, (t) => toSeconds - (state.elapsedSeconds - t));
}

/** Applies f to game time and to every game-time stamp in the state. */
function mapGameTime(state: GameState, f: (t: number) => number): GameState {
  return {
    ...state,
    elapsedSeconds: f(state.elapsedSeconds),
    recentTapTimes: state.recentTapTimes.map(f),
  };
}

export function currentEra(state: Pick<GameState, "eraIndex">, content: Content = CONTENT): EraDef {
  const era = content.eras[state.eraIndex];
  if (!era) throw new RangeError(`no era at index ${state.eraIndex}`);
  return era;
}

export function findLineDef(state: GameState, lineId: LineId, content: Content = CONTENT): LineDef | undefined {
  return currentEra(state, content).lines.find((l) => l.id === lineId);
}
