/**
 * Production math, shared by the game loop, offline catch-up (M2) and the simulator (M3).
 * advanceProduction handles any dt in constant time per line.
 */
import { CONTENT, type Content, type LineId } from "../content";
import { payMultiplier, speedMultiplier } from "./modifiers";
import { currentEra, findLineDef, type GameState, type LineState } from "./state";

export interface LineStats {
  repairSeconds: number;
  payPerRepair: number;
  /** 0 unless the line is automated. */
  incomePerSecond: number;
}

export function lineStats(state: GameState, lineId: LineId, content: Content = CONTENT): LineStats {
  const def = findLineDef(state, lineId, content);
  const line = state.lines[lineId];
  if (!def || !line) return { repairSeconds: 0, payPerRepair: 0, incomePerSecond: 0 };
  const repairSeconds = def.repairSeconds / speedMultiplier(state, lineId, content);
  const payPerRepair = def.basePay * line.level * payMultiplier(state, lineId, content);
  const automated = line.level >= 1 && line.hasMechanic;
  return { repairSeconds, payPerRepair, incomePerSecond: automated ? payPerRepair / repairSeconds : 0 };
}

/** Exact average income of all automated lines. Manual lines add nothing. */
export function incomePerSecond(state: GameState, content: Content = CONTENT): number {
  let total = 0;
  for (const def of currentEra(state, content).lines) total += lineStats(state, def.id, content).incomePerSecond;
  return total;
}

/**
 * Runs the repairs for dtSeconds. Returns the new state and the money earned, without adding it
 * to coins (the caller decides where it goes: coins now, the deposit in M2).
 */
export function advanceProduction(
  state: GameState,
  dtSeconds: number,
  content: Content = CONTENT,
): { state: GameState; earned: number } {
  checkDt(dtSeconds);
  let earned = 0;
  const lines: Record<LineId, LineState> = { ...state.lines };
  for (const def of currentEra(state, content).lines) {
    const line = lines[def.id];
    if (!line || line.level < 1 || !line.repairing) continue;
    const { repairSeconds, payPerRepair } = lineStats(state, def.id, content);
    const total = line.progress + dtSeconds / repairSeconds;
    if (line.hasMechanic) {
      const completions = Math.floor(total);
      earned += completions * payPerRepair;
      lines[def.id] = { ...line, progress: total - completions, repairsCompleted: line.repairsCompleted + completions };
    } else if (total >= 1) {
      earned += payPerRepair;
      lines[def.id] = { ...line, repairing: false, progress: 0, repairsCompleted: line.repairsCompleted + 1 };
    } else {
      lines[def.id] = { ...line, progress: total };
    }
  }
  return { state: { ...state, lines }, earned };
}

/** Advances the game by dtSeconds: production, coins and game time. The input is not changed. */
export function tick(state: GameState, dtSeconds: number, content: Content = CONTENT): GameState {
  const { state: next, earned } = advanceProduction(state, dtSeconds, content);
  return addEarnings({ ...next, elapsedSeconds: state.elapsedSeconds + dtSeconds }, earned);
}

/** Adds earned money to coins and to the run's lifetime earnings. */
export function addEarnings(state: GameState, earned: number): GameState {
  if (earned === 0) return state;
  return {
    ...state,
    coins: state.coins + earned,
    stats: { ...state.stats, coinsEarnedThisRun: state.stats.coinsEarnedThisRun + earned },
  };
}

function checkDt(dtSeconds: number): void {
  if (!Number.isFinite(dtSeconds) || dtSeconds < 0) {
    throw new RangeError(`dtSeconds must be a finite number >= 0, got ${dtSeconds}`);
  }
}
