/**
 * The game state: plain JSON, so it can be saved, loaded and copied freely.
 *
 * All rules that change it live in pure functions (production.ts, actions.ts).
 * Every core function takes the content as its last parameter (default CONTENT),
 * so the simulator can run the same rules with other numbers.
 */
import { CONTENT, type Content, type EraDef, type LineDef, type LineId, type ShopItemId } from "../content";

/** Bump when the save format changes, and add a migration in save.ts. */
export const SAVE_VERSION = 2;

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

export interface GameState {
  saveVersion: number;
  rngState: number;
  /** Game time in seconds; the only clock the core uses. */
  elapsedSeconds: number;
  coins: number;
  /** 0 = Garage. */
  eraIndex: number;
  lines: Record<LineId, LineState>;
  shopOwned: ShopItemId[];
  /** elapsedSeconds of the accepted taps inside the last tap window. */
  recentTapTimes: number[];
  stats: { coinsEarnedThisRun: number; totalTaps: number };
}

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
