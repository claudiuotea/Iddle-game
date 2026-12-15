/**
 * The daily systems in the simulator (docs/milestones/M7.md §3.11): the local day from the fake wall clock, the game's own daily rules
 * (startDay and trackDaily, as GameSession runs them), and what they gave each player: income share, missions, streaks, win-backs, shields.
 */
import type { Content } from "../content";
import { localDay, startDay, trackDaily } from "../core/daily";
import type { GameEvent } from "../core/events";
import { eraReached, type GameState } from "../core/state";
import { quantiles, type Quantiles } from "./metrics";

/** Fake wall clock at the start (ms since the epoch); the simulator never reads the real clock. */
export const WALL_START_MS = 1_700_000_000_000;
const MS_PER_SECOND = 1000;
const MINUTES_PER_DAY = 1440;
const SECONDS_PER_DAY = 86_400;
/** A new game starts at this local hour: the simulator's fixed time zone puts the first visit in the morning. */
const START_LOCAL_HOUR = 9;
export const SIM_UTC_OFFSET_MINUTES =
  (((START_LOCAL_HOUR * 60 - Math.floor(WALL_START_MS / 60_000)) % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY;

/** The local day at a game time (the fake wall clock runs with game time). */
export function simToday(elapsedSeconds: number): number {
  return localDay(WALL_START_MS + elapsedSeconds * MS_PER_SECOND, SIM_UTC_OFFSET_MINUTES);
}

/** The game's daily rules after a state change, as GameSession.apply runs them: a new day (on a real visit), visit gifts, missions. */
export function applyDaily(state: GameState, events: GameEvent[], content: Content): { state: GameState; events: GameEvent[] } {
  const day = startDay(state, simToday(state.elapsedSeconds), content);
  return trackDaily(day.state, [...events, ...day.events], content);
}

/** What the daily systems did in one player's run. */
export interface DailyStats {
  /** Local days started, and game days the run lasted. */
  days: number;
  gameDays: number;
  /** Coins from daily rewards: day gifts, visit gifts, missions, the all-three bonus, milestone gifts. */
  earned: number;
  missions: Record<string, { drawn: number; done: number }>;
  /** Days with all missions done. */
  allDone: number;
  bestStreak: number;
  /** Milestone day → the game day on which the streak first reached it. */
  milestones: Record<string, number>;
  breaks: number;
  winBacks: { offered: number; won: number };
  /** Shields given by daily rewards, and those that didn't fit (shields full) from the era of defending on. */
  shields: { gained: number; wasted: number };
}

export function newDailyStats(): DailyStats {
  return { days: 0, gameDays: 0, earned: 0, missions: {}, allDone: 0, bestStreak: 0, milestones: {}, breaks: 0, winBacks: { offered: 0, won: 0 }, shields: { gained: 0, wasted: 0 } };
}

/** Counts the daily events of a batch (`state`: after it). Returns the coins the daily rewards paid. */
export function noteDaily(stats: DailyStats, events: readonly GameEvent[], state: GameState, content: Content): number {
  let coins = 0;
  const defending = eraReached(state, content.defense.era, content);
  const mission = (id: string) => (stats.missions[id] ??= { drawn: 0, done: 0 });
  for (const e of events) {
    switch (e.type) {
      case "dayStarted":
        for (const m of state.daily.missions) mission(m.id).drawn++;
        break;
      case "dayGiftClaimed":
        coins += e.gift.coins;
        if (defending) stats.shields.wasted += Math.max(0, content.daily.dailyShields - e.gift.shields);
        break;
      case "giftClaimed":
        coins += e.gift.coins;
        break;
      case "missionDone":
        coins += e.gift.coins;
        mission(e.id).done++;
        break;
      case "allMissionsDone":
        coins += e.gift.coins;
        stats.allDone++;
        if (defending) stats.shields.wasted += Math.max(0, (e.reward.shields ?? 0) - e.gift.shields);
        break;
      case "streakMilestone":
        coins += e.gift.coins;
        stats.milestones[String(e.day)] ??= state.elapsedSeconds / SECONDS_PER_DAY;
        break;
      case "streakBroken":
        stats.breaks++;
        if (e.winBackPossible) stats.winBacks.offered++;
        break;
      case "streakWonBack":
        stats.winBacks.won++;
        break;
      case "shieldsGained":
        if (e.source === "daily" || e.source === "bonus") stats.shields.gained += e.amount;
        break;
      default:
        break;
    }
  }
  stats.earned += coins;
  stats.days = state.daily.daysPlayed;
  stats.gameDays = state.elapsedSeconds / SECONDS_PER_DAY;
  stats.bestStreak = Math.max(stats.bestStreak, state.daily.streak.best);
  return coins;
}

/** One type of player's daily systems, over its crowd (the report's DAILY table). */
export interface DailySummary {
  id: string;
  name: string;
  players: number;
  days: Quantiles;
  /** Daily rewards' share of each player's income. */
  incomeShare: Quantiles;
  /** Missions done per day played, and the share of days with all of them done (all players together). */
  missionsPerDay: number;
  allDoneDays: number;
  bestStreak: Quantiles;
  /** For each milestone some player reached: the share who reached it, and the game day (of those who did). */
  milestones: { day: number; share: number; gameDay: Quantiles }[];
  /** Per player. */
  breaks: number;
  winBacksOffered: number;
  winBacksWon: number;
  shieldsGained: number;
  shieldsWasted: number;
}

export function summarizeDaily(id: string, name: string, runs: { daily: DailyStats; total: { earned: number } }[]): DailySummary {
  const n = runs.length;
  const total = (f: (d: DailyStats) => number) => runs.reduce((sum, r) => sum + f(r.daily), 0);
  const days = total((d) => d.days);
  const done = total((d) => Object.values(d.missions).reduce((s, m) => s + m.done, 0));
  const milestoneDays = [...new Set(runs.flatMap((r) => Object.keys(r.daily.milestones).map(Number)))].sort((a, b) => a - b);
  return {
    id,
    name,
    players: n,
    days: quantiles(runs.map((r) => r.daily.days)),
    incomeShare: quantiles(runs.map((r) => (r.total.earned > 0 ? r.daily.earned / r.total.earned : 0))),
    missionsPerDay: days > 0 ? done / days : 0,
    allDoneDays: days > 0 ? total((d) => d.allDone) / days : 0,
    bestStreak: quantiles(runs.map((r) => r.daily.bestStreak)),
    milestones: milestoneDays.map((day) => {
      const reached = runs.flatMap((r) => r.daily.milestones[String(day)] ?? []);
      return { day, share: reached.length / n, gameDay: quantiles(reached) };
    }),
    breaks: total((d) => d.breaks) / n,
    winBacksOffered: total((d) => d.winBacks.offered) / n,
    winBacksWon: total((d) => d.winBacks.won) / n,
    shieldsGained: total((d) => d.shields.gained) / n,
    shieldsWasted: total((d) => d.shields.wasted) / n,
  };
}

/** Every mission over all players: how often it was drawn, and the share of those finished. */
export function missionShares(runs: { daily: DailyStats }[]): { id: string; drawn: number; finished: number }[] {
  const all: Record<string, { drawn: number; done: number }> = {};
  for (const r of runs) {
    for (const [id, m] of Object.entries(r.daily.missions)) {
      const a = (all[id] ??= { drawn: 0, done: 0 });
      a.drawn += m.drawn;
      a.done += m.done;
    }
  }
  return Object.entries(all)
    .map(([id, m]) => ({ id, drawn: m.drawn, finished: m.drawn > 0 ? m.done / m.drawn : 0 }))
    .sort((a, b) => a.id.localeCompare(b.id));
}
