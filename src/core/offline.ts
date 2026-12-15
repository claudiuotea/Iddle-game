/**
 * Time away (docs/milestones/M2.md §3.2, §3.5). The game reads the wall clock (ms since the epoch)
 * and passes it in; core never reads a clock. Wall time only measures absences; the accepted away
 * time is then added to game time (elapsedSeconds), which never goes backwards.
 *
 * Clock rules: the first stamp accepts nothing. A clock that went back accepts nothing and keeps the
 * highest stamp seen (but never more than offline.maxClockDebtSeconds ahead of the clock). A forward
 * jump accepts at most offline.maxAwaySeconds, and the deposit cap limits what that time earns.
 */
import { CONTENT, type Content } from "../content";
import { creditAwayWithRaids } from "./defense";
import { depositCapSeconds } from "./deposit";
import type { GameEvent } from "./events";
import { withoutBoosts } from "./modifiers";
import { restWhileAway } from "./playTime";
import { addEarnings, advanceGameTime, advanceProduction, type LineCompletion } from "./production";
import type { GameState } from "./state";

export type ClockCheck = "first" | "ok" | "backward" | "forwardCapped";

export interface AwayReport {
  /** none: no time accepted (first stamp, or the clock went back); short: paid into coins; deposit: into the deposit. */
  mode: "none" | "short" | "deposit";
  /** Accepted wall seconds (after the clock rules), added to game time. */
  awaySeconds: number;
  /** Production seconds put into the deposit by this return (0 unless mode is deposit). */
  creditedSeconds: number;
  /** Seconds away after the deposit was full, which earned nothing (awaySeconds − creditedSeconds in mode deposit, otherwise 0). */
  notStoredSeconds: number;
  /** Money added: to the deposit, or to coins for "short". */
  earned: number;
  clock: ClockCheck;
  /** Wall seconds since the last stamp, before the clock rules (null on the first stamp). */
  rawDeltaSeconds: number | null;
  /** Ids of the raid log entries of the raids in this absence, in order (defense.ts). */
  raidIds: number[];
  /** A raid rest was running when the absence started and ended in it. */
  raidRestEnded: boolean;
}

const MS_PER_SECOND = 1000;
const MS_PER_DAY = 24 * 3600 * MS_PER_SECOND;

/** How much of the wall time since lastSeenMs is accepted, and the new lastSeenMs stamp. */
export function acceptWallClock(
  lastSeenMs: number | null,
  wallNowMs: number,
  content: Content = CONTENT,
): { awaySeconds: number; clock: ClockCheck; rawDeltaSeconds: number | null; lastSeenMs: number } {
  if (!Number.isFinite(wallNowMs)) throw new RangeError(`wallNowMs must be a finite number, got ${wallNowMs}`);
  if (lastSeenMs === null) return { awaySeconds: 0, clock: "first", rawDeltaSeconds: null, lastSeenMs: wallNowMs };
  const raw = (wallNowMs - lastSeenMs) / MS_PER_SECOND;
  if (raw < 0) {
    // Keep the high-water mark, but never more than maxClockDebtSeconds ahead of the clock.
    const latest = wallNowMs + content.offline.maxClockDebtSeconds * MS_PER_SECOND;
    return { awaySeconds: 0, clock: "backward", rawDeltaSeconds: raw, lastSeenMs: Math.min(lastSeenMs, latest) };
  }
  const max = content.offline.maxAwaySeconds;
  return { awaySeconds: Math.min(raw, max), clock: raw > max ? "forwardCapped" : "ok", rawDeltaSeconds: raw, lastSeenMs: wallNowMs };
}

function stamp(state: GameState, lastSeenMs: number, wallNowMs: number): GameState {
  return { ...state, wallClock: { lastSeenMs, firstSeenMs: state.wallClock.firstSeenMs ?? wallNowMs } };
}

/** Stamps the wall clock without crediting any time (the game calls it before every save). */
export function noteWallClock(state: GameState, wallNowMs: number, content: Content = CONTENT): GameState {
  return stamp(state, acceptWallClock(state.wallClock.lastSeenMs, wallNowMs, content).lastSeenMs, wallNowMs);
}

/** Production at the normal income: a boost waits for the player. */
function awayProduction(state: GameState, seconds: number, content: Content) {
  const produced = advanceProduction(withoutBoosts(state), seconds, content);
  return { ...produced, state: { ...produced.state, turbo: state.turbo } };
}

/**
 * Clock-free part of returnFromAway: fills the deposit up to the cap, advances game time by awaySeconds.
 * Production runs for at most the deposit's remaining cap time (since the last collect). Additive:
 * crediting a then b gives the same as a + b, so an absence can be split (M6 raids). Boosts, help and sales wait for the player.
 */
export function creditAway(
  state: GameState,
  awaySeconds: number,
  content: Content = CONTENT,
): { state: GameState; creditedSeconds: number; earned: number; completed: LineCompletion[] } {
  if (awaySeconds === 0) return { state, creditedSeconds: 0, earned: 0, completed: [] };
  const { amount: before, filledSeconds: filled } = state.deposit;
  const creditedSeconds = Math.min(awaySeconds, Math.max(0, depositCapSeconds(state, content) - filled));
  const produced = awayProduction(state, creditedSeconds, content);
  const amount = Math.min(content.saveLimits.maxCoins, before + produced.earned);
  // An empty deposit never blocks the next absence, unless a repair that started to fill it is still running.
  const filling = amount > 0 || (creditedSeconds > 0 && Object.values(produced.state.lines).some((l) => l.repairing));
  const deposit = { ...state.deposit, amount, filledSeconds: filling ? filled + creditedSeconds : 0 };
  return {
    state: restWhileAway(advanceGameTime({ ...produced.state, deposit }, awaySeconds, content), awaySeconds),
    creditedSeconds,
    earned: produced.earned,
    completed: produced.completed,
  };
}

/**
 * Credits the time since the last stamp. Under offline.minAwaySeconds it pays into coins like
 * online play (at the normal income). Longer, it goes into the deposit, and raiders may come (creditAwayWithRaids); game time advances by the
 * full accepted time.
 */
export function returnFromAway(
  state: GameState,
  wallNowMs: number,
  content: Content = CONTENT,
): { state: GameState; report: AwayReport; events: GameEvent[] } {
  const accepted = acceptWallClock(state.wallClock.lastSeenMs, wallNowMs, content);
  const { awaySeconds, clock, rawDeltaSeconds } = accepted;
  let next = stamp(state, accepted.lastSeenMs, wallNowMs);
  let mode: AwayReport["mode"];
  let creditedSeconds = 0;
  let earned = 0;
  let events: GameEvent[] = [];
  let raidIds: number[] = [];
  let raided: GameEvent[] = [];

  if (clock === "first" || clock === "backward") {
    mode = "none";
  } else if (awaySeconds < content.offline.minAwaySeconds) {
    mode = "short";
    const produced = awayProduction(next, awaySeconds, content);
    next = addEarnings(restWhileAway(advanceGameTime(produced.state, awaySeconds, content), awaySeconds), produced.earned, content);
    earned = produced.earned;
    events = produced.completed.map((c) => ({ type: "repairsCompleted", ...c, via: "away" }));
  } else {
    mode = "deposit";
    const credit = creditAwayWithRaids(next, awaySeconds, content);
    // A new visit: it becomes a real one for the day with a collect or a minute of play (daily.ts), and it may bring a visit gift.
    next = { ...credit.state, daily: { ...credit.state.daily, visitSeconds: 0, returnedSinceGift: true } };
    ({ creditedSeconds, earned, raidIds } = credit);
    raided = credit.events;
    events = credit.completed.map((c) => ({ type: "repairsCompleted", ...c, via: "away" }));
  }

  const notStoredSeconds = mode === "deposit" ? awaySeconds - creditedSeconds : 0;
  const raidRestEnded = state.raidRestSeconds > 0 && next.raidRestSeconds === 0;
  const report: AwayReport = { mode, awaySeconds, creditedSeconds, notStoredSeconds, earned, clock, rawDeltaSeconds, raidIds, raidRestEnded };
  const firstSeenMs = next.wallClock.firstSeenMs ?? wallNowMs;
  const daysSinceInstall = Math.max(0, Math.floor((wallNowMs - firstSeenMs) / MS_PER_DAY));
  return { state: next, report, events: [{ type: "returned", report, daysSinceInstall }, ...raided, ...events] };
}

/** Whether the "Welcome back" screen is due for this return (decision §7.1: 30 minutes or more away). */
export function returnScreenDue(report: AwayReport, content: Content = CONTENT): boolean {
  return report.mode === "deposit" && report.awaySeconds >= content.offline.returnScreenSeconds;
}

/**
 * Whether to tell the player the device clock went back and the time away couldn't be counted.
 * A small backward drift (under offline.minAwaySeconds, 60 s, e.g. a clock sync) is not worth a message;
 * this 60 s threshold replaces the UI doc's earlier "< 2 min".
 */
export function clockNoteDue(report: AwayReport, content: Content = CONTENT): boolean {
  return report.clock === "backward" && report.rawDeltaSeconds !== null && -report.rawDeltaSeconds >= content.offline.minAwaySeconds;
}
