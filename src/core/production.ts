/**
 * Production math, shared by the game loop, offline catch-up (offline.ts) and the simulator.
 * advanceProduction handles any dt in constant time per line.
 */
import { CONTENT, type Content, type LineId } from "../content";
import { payMultiplier, speedMultiplier } from "./modifiers";
import type { GameEvent } from "./events";
import { currentEra, findLineDef, type GameState, type LineState } from "./state";

/**
 * Progress this close to a whole repair counts as complete. Float sums fall just short
 * (10 taps of 0.1 add up to 0.9999999999999999), which must not cost the player a tap.
 */
export const PROGRESS_EPSILON = 1e-9;

/** Splits accumulated progress into finished repairs and the progress of the next one. */
export function splitProgress(total: number): { completions: number; progress: number } {
  const completions = Math.floor(total + PROGRESS_EPSILON);
  return { completions, progress: Math.max(0, total - completions) };
}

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

/** Repairs one line finished during an advance, and the money they earned. */
export interface LineCompletion {
  lineId: LineId;
  count: number;
  earned: number;
}

/**
 * Runs the repairs for dtSeconds. Returns the new state, the money earned and the repairs finished
 * per line, without adding the money to coins (the caller decides where it goes: coins, or the deposit).
 * Game time is not advanced either.
 */
export function advanceProduction(
  state: GameState,
  dtSeconds: number,
  content: Content = CONTENT,
): { state: GameState; earned: number; completed: LineCompletion[] } {
  checkDt(dtSeconds);
  let earned = 0;
  const completed: LineCompletion[] = [];
  const lines: Record<LineId, LineState> = { ...state.lines };
  for (const def of currentEra(state, content).lines) {
    const line = lines[def.id];
    if (!line || line.level < 1 || !line.repairing) continue;
    const { repairSeconds, payPerRepair } = lineStats(state, def.id, content);
    const total = line.progress + dtSeconds / repairSeconds;
    let count = 0;
    if (line.hasMechanic) {
      const split = splitProgress(total);
      count = split.completions;
      lines[def.id] = { ...line, progress: split.progress, repairsCompleted: line.repairsCompleted + count };
    } else if (total >= 1 - PROGRESS_EPSILON) {
      count = 1;
      lines[def.id] = { ...line, repairing: false, progress: 0, repairsCompleted: line.repairsCompleted + 1 };
    } else {
      lines[def.id] = { ...line, progress: total };
    }
    if (count > 0) {
      const lineEarned = count * payPerRepair;
      earned += lineEarned;
      completed.push({ lineId: def.id, count, earned: lineEarned });
    }
  }
  return { state: { ...state, lines }, earned, completed };
}

/** Advances the game by dtSeconds: production, coins and game time. The input is not changed. */
export function tickWithEvents(
  state: GameState,
  dtSeconds: number,
  content: Content = CONTENT,
): { state: GameState; events: GameEvent[] } {
  const { state: next, earned, completed } = advanceProduction(state, dtSeconds, content);
  return {
    state: addEarnings(advanceGameTime(next, dtSeconds, content), earned),
    events: completed.map((c) => ({ type: "repairsCompleted", ...c, via: "tick" })),
  };
}

/**
 * Moves game time forward by seconds (>= 0) without production, and drops tap stamps that fell out
 * of the tap window (they can no longer limit a tap).
 */
export function advanceGameTime(state: GameState, seconds: number, content: Content = CONTENT): GameState {
  checkDt(seconds);
  const elapsedSeconds = state.elapsedSeconds + seconds;
  const windowStart = elapsedSeconds - content.taps.windowSeconds;
  const stale = state.recentTapTimes.some((t) => t <= windowStart);
  const recentTapTimes = stale ? state.recentTapTimes.filter((t) => t > windowStart) : state.recentTapTimes;
  return { ...state, elapsedSeconds, recentTapTimes };
}

/** tickWithEvents without the events. */
export function tick(state: GameState, dtSeconds: number, content: Content = CONTENT): GameState {
  return tickWithEvents(state, dtSeconds, content).state;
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
