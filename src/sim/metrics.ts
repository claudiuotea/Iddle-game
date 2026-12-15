/**
 * What the simulator measures (docs/milestones/M3.md §3.7, M4a.md §5.1): one player's metrics per era, and the summary of a crowd.
 * Active time (game open) and elapsed time (including time away) are always kept apart. Times are in seconds.
 */
import type { EraDef } from "../content";
import type { DailyStats } from "./daily";
import type { M6EraStats } from "./m6";
import type { FinishBand } from "./targets";

/** A meaningful purchase: line unlock, mechanic, shop item, deposit cap, or levels that reach a speed milestone. */
export interface TimelineEntry {
  /** "unlock scooter", "mechanic bicycle", "shop proWrench", "cap 3h" or "bicycle level 25". */
  what: string;
  active: number;
  elapsed: number;
  /** Visit number, from 1. */
  visit: number;
  /** Active time since the meaningful purchase before it. */
  waited: number;
}

export interface RunTotals {
  activeSeconds: number;
  elapsedSeconds: number;
  visits: number;
  purchases: number;
  decisions: number;
  /** Rush orders accepted and Turbo cards picked. */
  orders: number;
  cards: number;
  raids: number;
  /** Raids that ended with an alarm. */
  alarms: number;
  taps: number;
  coins: number;
  /** Over all eras, the goals paid for included: start coins + earned = coins + spent + leftBehind. */
  earned: number;
  spent: number;
  /** Money that didn't fit when changing era. */
  leftBehind: number;
  blueprints: number;
  highestCoins: number;
}

/** A repeated run of the last era ("Galaxy 2" and later), kept short so that 90 days stay small. */
export interface RepeatRun {
  finished: boolean;
  active: number;
  elapsed: number;
  visits: number;
  visitsWithPurchase: number;
  longestEmptyRun: number;
  blueprints: number;
}

/**
 * One player in one era, up to its goal (or to the end of a run that never reached it). Everything is measured from the
 * start of the era: times, visits and money.
 */
export interface EraMetrics {
  /** Id of the era. */
  era: string;
  /** When the era began in this player's run, and the coins at that moment. */
  start: { active: number; elapsed: number; coins: number };
  /** Time in the era up to the goal, or to the end of the run. */
  active: number;
  elapsed: number;
  finished: boolean;
  /** When the goal became affordable; null = not reached. */
  goalActive: number | null;
  goalElapsed: number | null;
  /** Active time of the first purchase of any kind. */
  firstPurchase: number | null;
  timeline: TimelineEntry[];
  /** Longest active time between meaningful purchases (from the start, and to the goal), and what ended it. */
  longestStall: { seconds: number; before: string };
  /** Longest active time with nothing affordable, without the final saving for the goal and without the deposit cap. */
  longestBroke: number;
  visits: number;
  /** Visits with a meaningful purchase; the visit that reaches the goal counts. */
  visitsWithPurchase: number;
  /** Most visits without a meaningful purchase in a row. */
  longestEmptyRun: number;
  /** Estimated income per second at every INCOME_SAMPLE_SECONDS of active time. */
  income: number[];
  levels: Record<string, number>;
  shopItems: number;
  /** Money earned by the progress of speed-up taps, and through the deposit. */
  tapEarned: number;
  depositEarned: number;
  /** Money from rush orders, and what the Turbo cards were worth (bags, extra income of boosts, savings). */
  ordersEarned: number;
  cardsWorth: number;
  raidsEarned: number;
  capsuleEarned: number;
  /** Returns from time away; lostSeconds = away time after the deposit was full, on countLost of them. */
  returns: { count: number; countLost: number; lostSeconds: number };
  /** Only in the M6 study (SimOptions.m6). */
  m6?: M6EraStats;
  capHours: number;
  /** Analytics events by name. */
  analytics: Record<string, number>;
  /** Up to the goal, without paying it: start.coins + earned = spent + coins. */
  earned: number;
  spent: number;
  coins: number;
  /** Money earned ÷ goal price, and what the era change gives with it (0 without a goal). */
  earnedPerGoal: number;
  blueprints: number;
  carried: number;
}

/** One player: every era played, in order, and the totals of the whole run. */
export interface RunMetrics {
  preset: string;
  seed: number;
  eras: EraMetrics[];
  /** Runs of the last era after the first one. */
  repeats: RepeatRun[];
  /** The run stopped in its last era because that era took too long (not because the days were over). */
  gaveUp: boolean;
  /** Rules of the game that didn't hold (money that doesn't add up, a free purchase, a broken promise). Must stay empty. */
  brokenRules: string[];
  total: RunTotals;
  /** What the daily systems gave over the whole run (M7). */
  daily: DailyStats;
}

/** A player of a crowd. */
export interface CrowdRun extends RunMetrics {
  /** Number within the preset's crowd, from 0. */
  player: number;
}

/** One era of one player of a crowd. */
export interface PlayedEra extends EraMetrics {
  preset: string;
  seed: number;
  player: number;
}

/** This era of every player who reached it, in player order. */
export function playedEras(runs: CrowdRun[], eraId: string): PlayedEra[] {
  return runs.flatMap(({ preset, seed, player, eras }) => {
    const era = eras.find((e) => e.era === eraId);
    return era ? [{ ...era, preset, seed, player }] : [];
  });
}

export interface Quantiles {
  p1: number;
  p10: number;
  median: number;
  p90: number;
  p99: number;
}

/** Nearest-rank percentiles. Never-happened values are Infinity (null in JSON). An empty list gives Infinity. */
export function quantiles(values: number[]): Quantiles {
  const sorted = Float64Array.from(values).sort();
  const at = (p: number) => sorted[Math.max(0, Math.ceil((p / 100) * sorted.length) - 1)] ?? Number.POSITIVE_INFINITY;
  return { p1: at(1), p10: at(10), median: at(50), p90: at(90), p99: at(99) };
}

export interface PlayerExample {
  /** "<preset>:<number>", for --player. */
  player: string;
  seed: number;
  goalActive: number;
  goalElapsed: number;
  timeline: TimelineEntry[];
}

export interface Summary {
  id: string;
  name: string;
  players: number;
  /** Shares of the players. An unfinished player also counts as too slow. */
  tooFast: number;
  tooSlow: number;
  unfinished: number;
  goalActive: Quantiles;
  goalElapsed: Quantiles;
  longestStall: Quantiles;
  longestBroke: Quantiles;
  firstPurchase: Quantiles;
  firstMechanic: Quantiles;
  /** Share of the players who hire a mechanic in their first visit. */
  mechanicInFirstVisit: number;
  /** Every meaningful purchase, in order of median time: who makes it, and when (active time, of those who do). */
  purchases: { what: string; share: number; active: Quantiles }[];
  /** The purchases players waited for longest: share of players whose longest stall it was, and how long it took them. */
  stallsBefore: { what: string; share: number; seconds: Quantiles }[];
  visits: Quantiles;
  /** Share of all visits without a meaningful purchase. */
  emptyVisits: number;
  shopItems: Quantiles;
  /** Of the players still playing at that time. */
  income: { activeSeconds: number; players: number; perSecond: Quantiles }[];
  levels: Record<string, Quantiles>;
  /** Shares of each player's income. */
  tapShare: Quantiles;
  depositShare: Quantiles;
  returns: {
    perPlayer: number;
    /** Average money collected per return. */
    collected: number;
    /** Share of the returns that lost time to the deposit cap, and the average time lost per return (all returns). */
    shareLost: number;
    lostSeconds: number;
  };
  /** Deposit cap at the end: share of the players per cap. */
  capHours: { hours: number; share: number }[];
  /** Average number of each analytics event per player. */
  analytics: Record<string, number>;
  fastest: PlayerExample;
  slowest: PlayerExample;
}

const STALLS_SHOWN = 3;

const orNever = (seconds: number | null): number => seconds ?? Number.POSITIVE_INFINITY;
/** For sorting; unlike a subtraction it works with two times that never happened. */
const compareTimes = (a: number, b: number): number => (a === b ? 0 : a < b ? -1 : 1);
const sum = (values: number[]): number => values.reduce((a, b) => a + b, 0);

function groupBy<T>(items: T[], key: (item: T) => string): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const group = groups.get(key(item));
    if (group) group.push(item);
    else groups.set(key(item), [item]);
  }
  return groups;
}

/** Every unlock, mechanic and shop item of an era, as named in the timeline. */
export function eraPurchases(era: EraDef): string[] {
  return [
    ...era.lines.filter((l) => l.unlockCost > 0).map((l) => `unlock ${l.id}`),
    ...era.lines.map((l) => `mechanic ${l.id}`),
    ...era.shop.map((i) => `shop ${i.id}`),
  ];
}

/**
 * Summarizes one era of a crowd. `purchases` are listed even if nobody makes them. Each player is judged by the finish-time band of their own preset (bandOf), so a mixed
 * crowd works the same way as a single preset.
 */
export function summarize(
  id: string,
  name: string,
  runs: PlayedEra[],
  bandOf: (run: PlayedEra) => FinishBand,
  purchases: string[] = [],
): Summary {
  if (runs.length === 0) throw new Error(`no players to summarize for "${id}"`);
  const n = runs.length;
  const of = (value: (r: PlayedEra) => number) => quantiles(runs.map(value));
  const share = (test: (r: PlayedEra) => boolean) => runs.filter(test).length / n;
  const firstMechanic = (r: PlayedEra) => r.timeline.find((e) => e.what.startsWith("mechanic "));
  const returns = sum(runs.map((r) => r.returns.count));
  const visits = sum(runs.map((r) => r.visits));

  const entries = groupBy(
    runs.flatMap((r) => r.timeline),
    (e) => e.what,
  );
  for (const what of purchases) if (!entries.has(what)) entries.set(what, []);
  const stalls = groupBy(
    runs.map((r) => r.longestStall),
    (s) => s.before,
  );
  const samples = Math.max(...runs.map((r) => r.income.length));
  const lines = Object.keys(runs[0]!.levels);
  const eventNames = [...new Set(runs.flatMap((r) => Object.keys(r.analytics)))].sort();
  // One-sitting players have the same active and elapsed time; for the others the calendar counts.
  const byFinish = [...runs].sort((a, b) => compareTimes(orNever(a.goalElapsed), orNever(b.goalElapsed)));

  return {
    id,
    name,
    players: n,
    tooFast: share((r) => bandOf(r) === "tooFast"),
    tooSlow: share((r) => bandOf(r) === "tooSlow"),
    unfinished: share((r) => !r.finished),
    goalActive: of((r) => orNever(r.goalActive)),
    goalElapsed: of((r) => orNever(r.goalElapsed)),
    longestStall: of((r) => r.longestStall.seconds),
    longestBroke: of((r) => r.longestBroke),
    firstPurchase: of((r) => orNever(r.firstPurchase)),
    firstMechanic: of((r) => firstMechanic(r)?.active ?? Number.POSITIVE_INFINITY),
    mechanicInFirstVisit: share((r) => firstMechanic(r)?.visit === 1),
    purchases: [...entries]
      .map(([what, list]) => ({ what, share: list.length / n, active: quantiles(list.map((e) => e.active)) }))
      .sort((a, b) => compareTimes(a.active.median, b.active.median) || a.what.localeCompare(b.what)),
    stallsBefore: [...stalls]
      .map(([what, list]) => ({ what, share: list.length / n, seconds: quantiles(list.map((s) => s.seconds)) }))
      .sort((a, b) => b.share - a.share || a.what.localeCompare(b.what))
      .slice(0, STALLS_SHOWN),
    visits: of((r) => r.visits),
    emptyVisits: 1 - sum(runs.map((r) => r.visitsWithPurchase)) / visits,
    shopItems: of((r) => r.shopItems),
    income: Array.from({ length: samples }, (_, i) => {
      const values = runs.flatMap((r) => r.income[i] ?? []);
      return { activeSeconds: (i + 1) * INCOME_SAMPLE_SECONDS, players: values.length, perSecond: quantiles(values) };
    }),
    levels: Object.fromEntries(lines.map((line) => [line, of((r) => r.levels[line]!)])),
    tapShare: of((r) => (r.earned > 0 ? r.tapEarned / r.earned : 0)),
    depositShare: of((r) => (r.earned > 0 ? r.depositEarned / r.earned : 0)),
    returns: {
      perPlayer: returns / n,
      collected: returns === 0 ? 0 : sum(runs.map((r) => r.depositEarned)) / returns,
      shareLost: returns === 0 ? 0 : sum(runs.map((r) => r.returns.countLost)) / returns,
      lostSeconds: returns === 0 ? 0 : sum(runs.map((r) => r.returns.lostSeconds)) / returns,
    },
    capHours: [...groupBy(runs, (r) => String(r.capHours))]
      .map(([hours, list]) => ({ hours: Number(hours), share: list.length / n }))
      .sort((a, b) => a.hours - b.hours),
    analytics: Object.fromEntries(eventNames.map((e) => [e, sum(runs.map((r) => r.analytics[e] ?? 0)) / n])),
    fastest: example(byFinish[0]!),
    slowest: example(byFinish[n - 1]!),
  };
}

/** Income is sampled at each multiple of this active time. */
export const INCOME_SAMPLE_SECONDS = 120;

function example(run: PlayedEra): PlayerExample {
  return {
    player: `${run.preset}:${run.player}`,
    seed: run.seed,
    goalActive: orNever(run.goalActive),
    goalElapsed: orNever(run.goalElapsed),
    timeline: run.timeline,
  };
}
