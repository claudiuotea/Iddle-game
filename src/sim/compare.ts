/**
 * Agreement between fast and exact mode (docs/milestones/M3.md §3.8 for the Garage, M4a.md §5.3 for later eras): the same players in both modes, compared as
 * crowds. If a limit fails, fast mode is fixed; the limits are not widened.
 */
import type { EraDef } from "../content";
import { quantiles, type PlayedEra, type Quantiles } from "./metrics";
import { EXACT_START_SECONDS } from "./simulate";
import { bandOf } from "./targets";

/** Allowed differences in the Garage, fast against exact. */
export const AGREEMENT_LIMITS = {
  goalActive: 0.03,
  goalElapsed: 0.05,
  unlockMedian: 0.03,
  unlockTails: 0.05,
  /** For the 10% and 90% of the unlock times: this many seconds are also fine. */
  unlockTailSeconds: 5,
  /** Percentage points. */
  tapShare: 0.01,
  bandShares: 0.02,
  samePlayer: 0.02,
};

/** The same for later eras. They are measured in returns, where one missed second can mean another visit. */
export const LATER_ERA_LIMITS = {
  active: { median: 0.03, tails: 0.06 },
  elapsed: { median: 0.05, tails: 0.1 },
  unlockMedian: 0.05,
  /** This many seconds are also fine for an unlock. */
  unlockSeconds: 5,
  emptyVisits: 0.02,
  tapShare: 0.01,
};

export interface AgreementRow {
  label: string;
  /** Measured values, for people. */
  exact: number;
  fast: number;
  unit: "time" | "percent" | "players";
  difference: number;
  limit: number;
  /** "relative" and "points" differences are fractions; "players" is a count. */
  differenceUnit: "relative" | "points" | "players";
  ok: boolean;
}

const MAIN_QUANTILES = ["p10", "median", "p90"] as const;
type MainQuantile = (typeof MAIN_QUANTILES)[number];

/** |b - a| / a; 0 when both never happen, Infinity when only one does. */
function relative(a: number, b: number): number {
  if (a === b) return 0;
  return Number.isFinite(a) && Number.isFinite(b) && a > 0 ? Math.abs(b - a) / a : Number.POSITIVE_INFINITY;
}

const orNever = (seconds: number | null | undefined): number => seconds ?? Number.POSITIVE_INFINITY;
const firstTime = (run: PlayedEra, what: string) => run.timeline.find((e) => e.what.startsWith(what))?.active;
const ofCrowd = (runs: PlayedEra[], value: (r: PlayedEra) => number | null | undefined): Quantiles => quantiles(runs.map((r) => orNever(value(r))));
const tapShare = (runs: PlayedEra[]): number => ofCrowd(runs, (r) => (r.earned > 0 ? r.tapEarned / r.earned : 0)).median;

/** The same players in both modes, and the rows of their comparison. */
class Comparison {
  readonly rows: AgreementRow[] = [];

  constructor(
    private readonly exact: PlayedEra[],
    private readonly fast: PlayedEra[],
  ) {
    if (exact.length !== fast.length || exact.some((r, i) => r.seed !== fast[i]!.seed)) throw new Error("compare needs the same players in both modes");
  }

  /** Percentiles of a time. `secondsAllowed`: a difference of this many seconds is fine too. */
  times(
    label: string,
    value: (r: PlayedEra) => number | null | undefined,
    limitOf: (q: MainQuantile) => number,
    which: readonly MainQuantile[] = MAIN_QUANTILES,
    secondsAllowed: (q: MainQuantile) => number = () => 0,
  ): void {
    const [a, b] = [ofCrowd(this.exact, value), ofCrowd(this.fast, value)];
    for (const q of which) {
      const difference = relative(a[q], b[q]);
      const limit = limitOf(q);
      const ok = difference <= limit || Math.abs(a[q] - b[q]) <= secondsAllowed(q);
      this.rows.push({ label: `${label}, ${q}`, exact: a[q], fast: b[q], unit: "time", difference, limit, differenceUnit: "relative", ok });
    }
  }

  /** The first mechanic must come at the same moment for every player, as long as fast mode plays exactly. */
  firstMechanic(withinSeconds: number): void {
    const time = (r: PlayedEra) => firstTime(r, "mechanic ");
    const different = this.exact.filter((r, i) => {
      const [a, b] = [orNever(time(r)), orNever(time(this.fast[i]!))];
      return a !== b && Math.min(a, b) <= withinSeconds;
    }).length;
    this.rows.push({
      label: "first mechanic, players that differ",
      exact: ofCrowd(this.exact, time).median,
      fast: ofCrowd(this.fast, time).median,
      unit: "time",
      difference: different,
      limit: 0,
      differenceUnit: "players",
      ok: different === 0,
    });
  }

  points(label: string, value: (runs: PlayedEra[]) => number, limit: number): void {
    const [a, b] = [value(this.exact), value(this.fast)];
    const difference = Math.abs(a - b);
    this.rows.push({ label, exact: a, fast: b, unit: "percent", difference, limit, differenceUnit: "points", ok: difference <= limit + 1e-12 });
  }

  /** The median difference between the two runs of the same player. */
  samePlayer(label: string, value: (r: PlayedEra) => number | null, limit: number): void {
    const difference = quantiles(this.exact.map((r, i) => relative(orNever(value(r)), orNever(value(this.fast[i]!))))).median;
    const [a, b] = [ofCrowd(this.exact, value).median, ofCrowd(this.fast, value).median];
    this.rows.push({ label, exact: a, fast: b, unit: "time", difference, limit, differenceUnit: "relative", ok: difference <= limit });
  }
}

/** Compares the Garage of the two runs of one preset (same players, same order). `limits` can be loosened for small crowds in tests. */
export function compareRuns(exact: PlayedEra[], fast: PlayedEra[], era: EraDef, limits = AGREEMENT_LIMITS): AgreementRow[] {
  const c = new Comparison(exact, fast);
  c.times("goal, active time", (r) => r.goalActive, () => limits.goalActive);
  c.times("goal, elapsed time", (r) => r.goalElapsed, () => limits.goalElapsed);
  c.firstMechanic(Number.POSITIVE_INFINITY);
  for (const { id } of era.lines.slice(1)) {
    c.times(
      `unlock ${id}`,
      (r) => firstTime(r, `unlock ${id}`),
      (q) => (q === "median" ? limits.unlockMedian : limits.unlockTails),
      MAIN_QUANTILES,
      (q) => (q === "median" ? 0 : limits.unlockTailSeconds),
    );
  }
  c.points("income from taps, median", tapShare, limits.tapShare);
  for (const band of ["tooFast", "tooSlow"] as const) {
    const label = band === "tooFast" ? "share too fast" : "share too slow";
    c.points(label, (runs) => runs.filter((r) => bandOf(r) === band).length / runs.length, limits.bandShares);
  }
  c.samePlayer("same player, goal active time", (r) => r.goalActive, limits.samePlayer);
  return c.rows;
}

/** The same for an era after the Garage. */
export function compareLaterEra(exact: PlayedEra[], fast: PlayedEra[], era: EraDef, limits = LATER_ERA_LIMITS): AgreementRow[] {
  const c = new Comparison(exact, fast);
  const limitOf = (l: { median: number; tails: number }) => (q: MainQuantile) => (q === "median" ? l.median : l.tails);
  c.times("era length, active", (r) => r.goalActive, limitOf(limits.active));
  c.times("era length, elapsed", (r) => r.goalElapsed, limitOf(limits.elapsed));
  c.firstMechanic(EXACT_START_SECONDS);
  for (const { id } of era.lines.slice(1)) {
    c.times(`unlock ${id}`, (r) => firstTime(r, `unlock ${id}`), () => limits.unlockMedian, ["median"], () => limits.unlockSeconds);
  }
  const visits = (runs: PlayedEra[], value: (r: PlayedEra) => number) => runs.reduce((n, r) => n + value(r), 0);
  c.points("visits without a purchase", (runs) => 1 - visits(runs, (r) => r.visitsWithPurchase) / visits(runs, (r) => r.visits), limits.emptyVisits);
  c.points("income from taps, median", tapShare, limits.tapShare);
  return c.rows;
}
