/**
 * Results over several eras (docs/milestones/M4a.md §5, §7): one row per player type and era, and the serious problems
 * S1-S4. Only those block until M9; lengths, visits and Blueprints are reported without a judgment.
 */
import type { Content } from "../content";
import { playedEras, quantiles, type CrowdRun, type EraMetrics, type PlayedEra, type Quantiles, type RepeatRun } from "./metrics";
import { PRESET_NAMES } from "./players";
import { MAX_LATER_ERA_SECONDS } from "./simulate";

export interface EraRow {
  era: string;
  /** Player type or mix. */
  who: string;
  /** Players who reached the era, and the share of them who finished it. */
  players: number;
  finished: number;
  /** To the goal; never-finished is Infinity. */
  elapsed: Quantiles;
  active: Quantiles;
  visits: Quantiles;
  /** Share of all visits without a meaningful purchase. */
  emptyVisits: number;
  /** Most visits without one in a row, per player. */
  emptyInARow: Quantiles;
  /** Share of the players with more of them than MOST_EMPTY_IN_A_ROW. */
  manyEmptyInARow: number;
  /** Share of the players who left the first visit without a mechanic. */
  noMechanicInFirstVisit: number;
  earnedPerGoal: Quantiles;
  blueprints: Quantiles;
}

/** Repeated runs of the last era, all players together. */
export interface RepeatRow {
  who: string;
  players: number;
  runsPerPlayer: Quantiles;
  /** Of the finished runs: the first repeated one of each player, all of them, and the last one. */
  elapsed: { first: Quantiles; all: Quantiles; last: Quantiles };
  visits: Quantiles;
  emptyVisits: number;
  emptyInARow: Quantiles;
  manyEmptyInARow: number;
  blueprintsPerRun: Quantiles;
}

/** The whole run of a player type. */
export interface RunRow {
  who: string;
  players: number;
  /** Elapsed time at which the first run of the last era was finished. */
  allErasDone: Quantiles;
  blueprints: Quantiles;
  highestCoins: number;
  orders: Quantiles;
  cards: Quantiles;
  /** Rush orders and Turbo cards (from their era on), as a share of all income of an era. */
  ordersShare: number;
  cardsShare: number;
  raids: Quantiles;
  /** Raids that ended with an alarm. */
  alarmShare: number;
  /** Loot as a share of all income of an era, from the era of raids on. */
  raidsShare: number;
  capsuleShare: number;
}

export interface Crowd {
  id: string;
  name: string;
  runs: CrowdRun[];
}

const sum = (values: number[]): number => values.reduce((a, b) => a + b, 0);
const share = <T>(items: T[], test: (item: T) => boolean): number => (items.length === 0 ? 0 : items.filter(test).length / items.length);
const emptyShare = (parts: { visits: number; visitsWithPurchase: number }[]): number =>
  1 - sum(parts.map((p) => p.visitsWithPurchase)) / Math.max(1, sum(parts.map((p) => p.visits)));

/** The first visit is over, and no mechanic was hired in it. */
function leftWithoutMechanic(era: PlayedEra): boolean {
  if (era.visits === 1 && !era.finished) return false;
  return !era.timeline.some((e) => e.what.startsWith("mechanic ") && e.visit === 1);
}

function eraRow(era: string, { name: who, runs }: Crowd): EraRow | null {
  const played = playedEras(runs, era);
  if (played.length === 0) return null;
  const of = (value: (e: PlayedEra) => number) => quantiles(played.map(value));
  return {
    era,
    who,
    players: played.length,
    finished: share(played, (e) => e.finished),
    elapsed: of((e) => e.goalElapsed ?? Number.POSITIVE_INFINITY),
    active: of((e) => e.goalActive ?? Number.POSITIVE_INFINITY),
    visits: of((e) => e.visits),
    emptyVisits: emptyShare(played),
    emptyInARow: of((e) => e.longestEmptyRun),
    manyEmptyInARow: share(played, (e) => e.longestEmptyRun > MOST_EMPTY_IN_A_ROW),
    noMechanicInFirstVisit: share(played, leftWithoutMechanic),
    earnedPerGoal: of((e) => e.earnedPerGoal),
    blueprints: of((e) => e.blueprints),
  };
}

/** One row per era and crowd, in era order; eras nobody reached are left out. */
export function eraRows(crowds: Crowd[], content: Content): EraRow[] {
  return content.eras.flatMap((era) => crowds.flatMap((c) => eraRow(era.id, c) ?? []));
}

export function repeatRows(crowds: Crowd[]): RepeatRow[] {
  return crowds.flatMap(({ name: who, runs }) => {
    const players = runs.filter((r) => r.repeats.length > 0);
    if (players.length === 0) return [];
    const all = players.flatMap((r) => r.repeats);
    const finished = players.map((r) => r.repeats.filter((x) => x.finished)).filter((list) => list.length > 0);
    const lengths = (list: RepeatRun[]) => quantiles(list.map((r) => r.elapsed));
    return [
      {
        who,
        players: players.length,
        runsPerPlayer: quantiles(players.map((r) => r.repeats.filter((x) => x.finished).length)),
        elapsed: { first: lengths(finished.map((l) => l[0]!)), all: lengths(finished.flat()), last: lengths(finished.map((l) => l[l.length - 1]!)) },
        visits: quantiles(finished.flat().map((r) => r.visits)),
        emptyVisits: emptyShare(all),
        emptyInARow: quantiles(all.map((r) => r.longestEmptyRun)),
        manyEmptyInARow: share(players, (r) => r.repeats.some((x) => x.longestEmptyRun > MOST_EMPTY_IN_A_ROW)),
        blueprintsPerRun: quantiles(finished.flat().map((r) => r.blueprints)),
      },
    ];
  });
}

/** When this player finished the first run of the last era (Infinity = not yet). */
function allErasDone(run: CrowdRun, content: Content): number {
  const last = run.eras.find((e) => e.era === content.eras[content.eras.length - 1]!.id);
  return last?.finished ? last.start.elapsed + last.elapsed : Number.POSITIVE_INFINITY;
}

/** Average over all players and eras (from `fromEra` on) of a kind of money ÷ all money earned in the era. */
function averageShare(runs: CrowdRun[], value: (e: EraMetrics) => number, fromEra?: string): number {
  const shares = runs.flatMap((r) => {
    const first = fromEra === undefined ? 0 : r.eras.findIndex((e) => e.era === fromEra);
    return first < 0 ? [] : r.eras.slice(first).filter((e) => e.earned > 0).map((e) => value(e) / e.earned);
  });
  return shares.length === 0 ? 0 : shares.reduce((a, b) => a + b, 0) / shares.length;
}

export function runRows(crowds: Crowd[], content: Content): RunRow[] {
  return crowds.map(({ name: who, runs }) => ({
    who,
    players: runs.length,
    allErasDone: quantiles(runs.map((r) => allErasDone(r, content))),
    blueprints: quantiles(runs.map((r) => r.total.blueprints)),
    highestCoins: Math.max(...runs.map((r) => r.total.highestCoins)),
    orders: quantiles(runs.map((r) => r.total.orders)),
    cards: quantiles(runs.map((r) => r.total.cards)),
    // Per era, then the average: money of different eras can't be added up.
    ordersShare: averageShare(runs, (e) => e.ordersEarned),
    cardsShare: averageShare(runs, (e) => e.cardsWorth, content.turbo.era),
    raids: quantiles(runs.map((r) => r.total.raids)),
    alarmShare: sum(runs.map((r) => r.total.alarms)) / Math.max(1, sum(runs.map((r) => r.total.raids))),
    raidsShare: averageShare(runs, (e) => e.raidsEarned, content.raids.era),
    capsuleShare: averageShare(runs, (e) => e.capsuleEarned, content.capsule.era),
  }));
}

// ---------- Serious problems ----------

/** The limits of docs/milestones/M4a.md §7. Coarse on purpose. */
export const MOST_EMPTY_IN_A_ROW = 6;
export const PROBLEM_LIMITS = {
  /** S1: a type's players who leave an era's first visit without a mechanic. */
  noMechanic: 0.05,
  /** S2: how much sooner a waiting player may finish the first Galaxy (median). */
  waitingGain: 0.05,
  /** S2: the same for a player who holds back purchases to get rush orders. */
  orderGain: 0.02,
  /** S2: the same for a player who saves energy for the end of an era. */
  energyGain: 0.05,
  /** S3: a type's visits without a meaningful purchase in one era; players with more than MOST_EMPTY_IN_A_ROW in a row. */
  emptyVisits: 0.4,
  manyEmpty: 0.01,
  /** S4 */
  highestCoins: 1e100,
};

export interface ProblemCheck {
  id: "S1" | "S2" | "S3" | "S4";
  title: string;
  who: string;
  /** Name of the era, or "" for the whole run. */
  era: string;
  value: number;
  /** Blocks above the limit (or from it on, when `reached`). */
  limit: number;
  unit: "percent" | "players" | "money";
  blocks: boolean;
}

/**
 * S1-S4 for every player type and era. `types` are crowds of one player type each. The Garage has its own M3 rules, so
 * only getting stuck and broken rules are checked there.
 */
export function findProblems(types: Crowd[], content: Content): ProblemCheck[] {
  const checks: ProblemCheck[] = [];
  const add = (check: Omit<ProblemCheck, "blocks">, blocks = !(check.value <= check.limit)) => checks.push({ ...check, blocks });

  for (const crowd of types) {
    const { runs, name: who } = crowd;
    for (const { id, name: era } of content.eras) {
      const played = runs.flatMap((r) => r.eras.filter((e) => e.era === id).map((e) => e.elapsed > MAX_LATER_ERA_SECONDS || (!e.finished && r.gaveUp)));
      if (played.length > 0) add({ id: "S1", title: "players stuck in an era", who, era, value: played.filter(Boolean).length, limit: 0, unit: "players" });
    }
    const later = eraRows([crowd], content).filter((r) => r.era !== content.eras[0]!.id);
    const nameOf = (id: string) => content.eras.find((e) => e.id === id)!.name;
    const repeated = `${content.eras[content.eras.length - 1]!.name} 2 and later`;
    // Who holds back purchases on purpose also holds back the mechanic: that is their choice, not a stuck player.
    for (const row of crowd.id === "activeHoldsBack" ? [] : later) {
      add({ id: "S1", title: "first visit without a mechanic", who, era: nameOf(row.era), value: row.noMechanicInFirstVisit, limit: PROBLEM_LIMITS.noMechanic, unit: "percent" });
    }
    for (const row of [...later.map((r) => ({ ...r, era: nameOf(r.era) })), ...repeatRows([crowd]).map((r) => ({ ...r, era: repeated }))]) {
      add({ id: "S3", title: "visits without a purchase", who, era: row.era, value: row.emptyVisits, limit: PROBLEM_LIMITS.emptyVisits, unit: "percent" });
      const title = `over ${MOST_EMPTY_IN_A_ROW} such visits in a row`;
      const value = row.manyEmptyInARow;
      add({ id: "S3", title, who, era: row.era, value, limit: PROBLEM_LIMITS.manyEmpty, unit: "percent" }, value >= PROBLEM_LIMITS.manyEmpty);
    }
    const stuckRepeats = runs.filter((r) => r.repeats.some((x) => x.elapsed > MAX_LATER_ERA_SECONDS)).length;
    if (runs.some((r) => r.repeats.length > 0)) add({ id: "S1", title: "players stuck in an era", who, era: repeated, value: stuckRepeats, limit: 0, unit: "players" });

    const rules = [...new Set(runs.flatMap((r) => r.brokenRules))];
    const broken = runs.filter((r) => r.brokenRules.length > 0).length;
    add({ id: "S4", title: broken === 0 ? "broken rules" : `broken: ${rules.join("; ")}`, who, era: "", value: broken, limit: 0, unit: "players" });
    const highest = Math.max(...runs.map((r) => r.total.highestCoins));
    add({ id: "S4", title: "highest money", who, era: "", value: highest, limit: PROBLEM_LIMITS.highestCoins, unit: "money" });
  }

  const done = (id: string) => {
    const crowd = types.find((c) => c.id === id);
    return crowd && quantiles(crowd.runs.map((r) => allErasDone(r, content))).median;
  };
  const active = done("active");
  for (const [id, title, limit] of [
    ["activeWaits", "waiting before every era change is faster by", PROBLEM_LIMITS.waitingGain],
    ["activeWaitsOnce", "waiting before the first era change is faster by", PROBLEM_LIMITS.waitingGain],
    ["activeSavesEnergy", "saving energy for the end of an era is faster by", PROBLEM_LIMITS.energyGain],
  ] as const) {
    const waits = done(id);
    if (active === undefined || waits === undefined || !Number.isFinite(active)) continue;
    add({ id: "S2", title, who: PRESET_NAMES[id]!, era: "", value: 1 - waits / active, limit, unit: "percent" });
  }
  // Help must never pay more than playing (docs/milestones/M4b.md, AC 3): not at all in the first era, hardly later.
  const garage = (id: string) => {
    const crowd = types.find((c) => c.id === id);
    return crowd && quantiles(crowd.runs.map((r) => (r.eras[0]?.era === content.eras[0]!.id ? r.eras[0].goalActive : null) ?? Number.POSITIVE_INFINITY)).median;
  };
  for (const [title, era, of, limit] of [
    ["waiting for rush orders is faster by", content.eras[0]!.name, garage, 0],
    ["waiting for rush orders is faster by", "", done, PROBLEM_LIMITS.orderGain],
  ] as const) {
    const [plays, holds] = [of("active"), of("activeHoldsBack")];
    if (plays === undefined || holds === undefined || !Number.isFinite(plays)) continue;
    add({ id: "S2", title: era === "" ? title : `${title} (${era})`, who: PRESET_NAMES.activeHoldsBack!, era, value: 1 - holds / plays, limit, unit: "percent" });
  }
  return checks;
}
