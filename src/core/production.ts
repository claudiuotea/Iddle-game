/**
 * Production math, shared by the game loop, offline catch-up (offline.ts) and the simulator.
 * advanceProduction handles any dt in constant time per line.
 */
import { CONTENT, type Content, type LineId } from "../content";
import { payMultiplier, speedMultiplier, tapPower } from "./modifiers";
import { refillEnergy } from "./energy";
import type { GameEvent } from "./events";
import { advancePlayTime } from "./playTime";
import { currentEra, findLineDef, type CapsuleState, type GameState, type LineState } from "./state";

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

/** Exact average income of all automated lines. Manual lines add nothing. This is what fills the deposit. */
export function incomePerSecond(state: GameState, content: Content = CONTENT): number {
  let total = 0;
  for (const def of currentEra(state, content).lines) total += lineStats(state, def.id, content).incomePerSecond;
  return total;
}

/** Income "by hand": what the unlocked lines without a mechanic pay while the player keeps them running (no speed-up taps). */
export function handIncomePerSecond(state: GameState, content: Content = CONTENT): number {
  let total = 0;
  for (const def of currentEra(state, content).lines) {
    const line = state.lines[def.id];
    if (!line || line.level < 1 || line.hasMechanic) continue;
    const { payPerRepair, repairSeconds } = lineStats(state, def.id, content);
    total += payPerRepair / repairSeconds;
  }
  return total;
}

/** Income while playing: automated lines and lines by hand. Every waiting time on screen uses it. */
export function playIncomePerSecond(state: GameState, content: Content = CONTENT): number {
  return incomePerSecond(state, content) + handIncomePerSecond(state, content);
}

/** Repairs one line finished during an advance, and the money they earned. */
export interface LineCompletion {
  lineId: LineId;
  count: number;
  earned: number;
}

/** Progress one tap adds to a running repair. */
export function tapProgress(state: GameState, content: Content = CONTENT): number {
  return content.taps.progressPerTap * tapPower(state, content);
}

/**
 * Averaged play during one jump, for the simulator's fast mode (the game never uses it; see architecture.test.ts).
 * Without it, advanceProduction behaves exactly as in the game.
 */
export interface SteadyPlay {
  /** Speed-up taps, spread evenly over the jump, all on one line. A whole number. */
  taps: { lineId: LineId; count: number } | null;
  /** Manual lines the player keeps restarting: average idle seconds between a payout and the next start. */
  restartSeconds: Record<LineId, number>;
}

/** Average length of a repair that steady taps speed up: each adds perTap progress, next to the repair's own speed. */
export function tappedRepairSeconds(repairSeconds: number, tapsPerSecond: number, perTap: number): number {
  return 1 / (1 / repairSeconds + tapsPerSecond * perTap);
}

/** The taps of a jump that count: none on a locked line, and at most taps.maxPerSecond per second on average. */
function acceptedTaps(state: GameState, dtSeconds: number, play: SteadyPlay, content: Content): number {
  if (!play.taps) return 0;
  const { lineId, count } = play.taps;
  if (!Number.isInteger(count) || count < 0) throw new RangeError(`taps.count must be an integer >= 0, got ${count}`);
  if (!findLineDef(state, lineId, content) || (state.lines[lineId]?.level ?? 0) < 1) return 0;
  const { maxPerSecond, windowSeconds } = content.taps;
  return Math.min(count, Math.floor((dtSeconds / windowSeconds) * maxPerSecond + PROGRESS_EPSILON));
}

/**
 * A manual line the player keeps restarting: repairs of repairSeconds with idleSeconds between them, for
 * dtSeconds. A repair pays when it ends; the line can end idle. Taps during idle time add no progress.
 */
function runCycles(
  line: LineState,
  dtSeconds: number,
  repairSeconds: number,
  idleSeconds: number,
): { line: LineState; count: number; busySeconds: number } {
  const cycle = repairSeconds + idleSeconds;
  // Time since the start of the current cycle. An idle line first waits its idle time, then starts a cycle.
  const start = line.repairing ? line.progress * repairSeconds : -idleSeconds;
  const end = start + dtSeconds;
  if (end < 0) return { line, count: 0, busySeconds: 0 };
  const { completions: cycles, progress: rest } = splitProgress(end / cycle);
  const progress = (rest * cycle) / repairSeconds;
  const done = progress >= 1 - PROGRESS_EPSILON;
  const count = cycles + (done ? 1 : 0);
  return {
    line: { ...line, repairing: !done, progress: done ? 0 : progress, repairsCompleted: line.repairsCompleted + count },
    count,
    busySeconds: (count + (done ? 0 : progress)) * repairSeconds - Math.max(0, start),
  };
}

/**
 * Runs the repairs for dtSeconds. Returns the new state, the money earned and the repairs finished
 * per line, without adding the money to coins (the caller decides where it goes: coins, or the deposit).
 * Game time is not advanced either. With `play` (simulator only) taps and restarts are averaged:
 * automated lines get all taps of the jump as progress, restarted manual lines run cycles of repair + idle time.
 */
export function advanceProduction(
  state: GameState,
  dtSeconds: number,
  content: Content = CONTENT,
  play?: SteadyPlay,
): { state: GameState; earned: number; completed: LineCompletion[]; taps: number; tapEarned: number } {
  checkDt(dtSeconds);
  const taps = play ? acceptedTaps(state, dtSeconds, play, content) : 0;
  const perTap = taps > 0 ? tapProgress(state, content) : 0;
  let earned = 0;
  let tapEarned = 0;
  const completed: LineCompletion[] = [];
  const lines: Record<LineId, LineState> = { ...state.lines };
  for (const def of currentEra(state, content).lines) {
    const line = lines[def.id];
    if (!line || line.level < 1) continue;
    const idleSeconds = line.hasMechanic ? undefined : play?.restartSeconds[def.id];
    if (!line.repairing && idleSeconds === undefined) continue;
    const { repairSeconds, payPerRepair } = lineStats(state, def.id, content);
    const lineTaps = play?.taps?.lineId === def.id ? taps : 0;
    const total = line.progress + dtSeconds / repairSeconds + lineTaps * perTap;
    let tapped = lineTaps * perTap;
    let count = 0;
    if (idleSeconds !== undefined) {
      const tapsPerSecond = dtSeconds > 0 ? lineTaps / dtSeconds : 0;
      const run = runCycles(line, dtSeconds, tappedRepairSeconds(repairSeconds, tapsPerSecond, perTap), idleSeconds);
      count = run.count;
      lines[def.id] = run.line;
      tapped = tapsPerSecond * perTap * run.busySeconds;
    } else if (line.hasMechanic) {
      const split = splitProgress(total);
      count = split.completions;
      lines[def.id] = { ...line, progress: split.progress, repairsCompleted: line.repairsCompleted + count };
    } else if (total >= 1 - PROGRESS_EPSILON) {
      count = 1;
      tapped = Math.min(tapped, 1 - line.progress);
      lines[def.id] = { ...line, repairing: false, progress: 0, repairsCompleted: line.repairsCompleted + 1 };
    } else {
      lines[def.id] = { ...line, progress: total };
    }
    tapEarned += tapped * payPerRepair;
    if (count > 0) {
      const lineEarned = count * payPerRepair;
      earned += lineEarned;
      completed.push({ lineId: def.id, count, earned: lineEarned });
    }
  }
  return { state: { ...state, lines }, earned, completed, taps, tapEarned };
}

/** Advances the game by dtSeconds: production, coins and game time. The input is not changed. */
export function tickWithEvents(
  state: GameState,
  dtSeconds: number,
  content: Content = CONTENT,
): { state: GameState; events: GameEvent[] } {
  const { state: next, events } = play(state, dtSeconds, null, content);
  return { state: next, events };
}

/**
 * Playing for dtSeconds: production, coins, game time, and everything that runs in seconds of play (playTime.ts). The
 * step is split where a boost ends, so one long step pays the same as many short ones.
 */
function play(
  state: GameState,
  dtSeconds: number,
  steady: SteadyPlay | null,
  content: Content,
): { state: GameState; events: GameEvent[]; tapEarned: number } {
  const { boostSeconds } = state.turbo;
  if (boostSeconds > 0 && boostSeconds < dtSeconds) {
    // Whole taps on both sides, none lost.
    const count = steady?.taps ? Math.round((steady.taps.count * boostSeconds) / dtSeconds) : 0;
    const part = (n: number): SteadyPlay | null => steady && { ...steady, taps: steady.taps && { ...steady.taps, count: n } };
    const boosted = play(state, boostSeconds, part(count), content);
    const rest = play(boosted.state, dtSeconds - boostSeconds, part((steady?.taps?.count ?? 0) - count), content);
    return { state: rest.state, events: mergeRepairs([...boosted.events, ...rest.events]), tapEarned: boosted.tapEarned + rest.tapEarned };
  }
  const produced = advanceProduction(state, dtSeconds, content, steady ?? undefined);
  const meterTaps = produced.taps + restartTaps(produced.completed, steady);
  const timed = advancePlayTime(advanceGameTime(produced.state, dtSeconds, content), dtSeconds, meterTaps, content);
  const { totalTaps } = timed.state.stats;
  const counted = produced.taps === 0 ? timed.state : { ...timed.state, stats: { ...timed.state.stats, totalTaps: totalTaps + produced.taps } };
  return {
    state: addEarnings(counted, produced.earned + timed.earned, content),
    events: [...produced.completed.map((c): GameEvent => ({ type: "repairsCompleted", ...c, via: "tick" })), ...timed.events],
    tapEarned: produced.tapEarned,
  };
}

/** Starting a repair by hand is a tap too and fills the Turbo. On the line of the speed-up taps, those already start it. */
function restartTaps(completed: LineCompletion[], steady: SteadyPlay | null): number {
  if (!steady) return 0;
  return completed.reduce((sum, c) => (c.lineId in steady.restartSeconds && c.lineId !== steady.taps?.lineId ? sum + c.count : sum), 0);
}

/** One "repairsCompleted" per line, as for a step that wasn't split. */
function mergeRepairs(events: GameEvent[]): GameEvent[] {
  const out: GameEvent[] = [];
  for (const e of events) {
    const i = e.type === "repairsCompleted" ? out.findIndex((o) => o.type === "repairsCompleted" && o.lineId === e.lineId) : -1;
    const same = out[i];
    if (e.type === "repairsCompleted" && same?.type === "repairsCompleted") out[i] = { ...same, count: same.count + e.count, earned: same.earned + e.earned };
    else out.push(e);
  }
  return out;
}

/**
 * tickWithEvents with averaged play (simulator only). The taps count in stats.totalTaps. `tapEarned` is the money
 * worth of the progress the speed-up taps added.
 */
export function tickWithPlay(
  state: GameState,
  dtSeconds: number,
  steady: SteadyPlay,
  content: Content = CONTENT,
): { state: GameState; events: GameEvent[]; tapEarned: number } {
  return play(state, dtSeconds, steady, content);
}

/**
 * Moves game time forward by seconds (>= 0) without production, refills energy, runs the capsule and the raid rest, and drops tap stamps that fell out
 * of the tap window (they can no longer limit a tap).
 */
export function advanceGameTime(state: GameState, seconds: number, content: Content = CONTENT): GameState {
  checkDt(seconds);
  const elapsedSeconds = state.elapsedSeconds + seconds;
  const windowStart = elapsedSeconds - content.taps.windowSeconds;
  const stale = state.recentTapTimes.some((t) => t <= windowStart);
  const recentTapTimes = stale ? state.recentTapTimes.filter((t) => t > windowStart) : state.recentTapTimes;
  return {
    ...state,
    elapsedSeconds,
    recentTapTimes,
    energy: refillEnergy(state, seconds, content),
    capsule: flyOn(state.capsule, seconds),
    raidRestSeconds: countDown(state.raidRestSeconds, seconds),
  };
}

/** A rest this small counts as landed or over (float noise of many small steps). */
const LANDED_SECONDS = 1e-6;

/** The raid rest after `seconds`: 0 once it is (nearly) over, so one long step and many short ones agree. */
function countDown(secondsLeft: number, seconds: number): number {
  if (secondsLeft === 0) return 0;
  const left = secondsLeft - seconds;
  return left > LANDED_SECONDS ? left : 0;
}

function flyOn(capsule: CapsuleState | null, seconds: number): CapsuleState | null {
  if (capsule === null || capsule.secondsLeft === 0) return capsule;
  const secondsLeft = capsule.secondsLeft - seconds;
  return { ...capsule, secondsLeft: secondsLeft > LANDED_SECONDS ? secondsLeft : 0 };
}

/** tickWithEvents without the events. */
export function tick(state: GameState, dtSeconds: number, content: Content = CONTENT): GameState {
  return tickWithEvents(state, dtSeconds, content).state;
}

/** Adds earned money to coins and to the run's lifetime earnings, both up to saveLimits.maxCoins. */
export function addEarnings(state: GameState, earned: number, content: Content = CONTENT): GameState {
  if (earned === 0) return state;
  const { maxCoins } = content.saveLimits;
  return {
    ...state,
    coins: Math.min(maxCoins, state.coins + earned),
    stats: { ...state.stats, coinsEarnedThisRun: Math.min(maxCoins, state.stats.coinsEarnedThisRun + earned) },
  };
}

function checkDt(dtSeconds: number): void {
  if (!Number.isFinite(dtSeconds) || dtSeconds < 0) {
    throw new RangeError(`dtSeconds must be a finite number >= 0, got ${dtSeconds}`);
  }
}
