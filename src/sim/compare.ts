/**
 * Agreement between fast and exact mode (docs/milestones/M3.md §3.8): the same players in both modes, compared as
 * crowds. If a limit fails, fast mode is fixed; the limits are not widened.
 */
import type { EraDef } from "../content";
import { quantiles, type PlayedEra, type Quantiles } from "./metrics";
import { bandOf } from "./targets";

/** Allowed differences, fast against exact. */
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

/** |b - a| / a; 0 when both never happen, Infinity when only one does. */
function relative(a: number, b: number): number {
  if (a === b) return 0;
  return Number.isFinite(a) && Number.isFinite(b) && a > 0 ? Math.abs(b - a) / a : Number.POSITIVE_INFINITY;
}

const orNever = (seconds: number | null | undefined): number => seconds ?? Number.POSITIVE_INFINITY;
const firstTime = (run: PlayedEra, what: string) => run.timeline.find((e) => e.what.startsWith(what))?.active;

/** Compares one era of the two runs of one preset (same players, same order). `limits` can be loosened for small crowds in tests. */
export function compareRuns(exact: PlayedEra[], fast: PlayedEra[], era: EraDef, limits = AGREEMENT_LIMITS): AgreementRow[] {
  if (exact.length !== fast.length || exact.some((r, i) => r.seed !== fast[i]!.seed)) throw new Error("compare needs the same players in both modes");
  const rows: AgreementRow[] = [];
  const both = (value: (runs: PlayedEra[]) => Quantiles) => ({ a: value(exact), b: value(fast) });

  const addTimes = (label: string, value: (r: PlayedEra) => number | null, limit: number) => {
    const { a, b } = both((runs) => quantiles(runs.map((r) => orNever(value(r)))));
    for (const q of MAIN_QUANTILES) {
      const difference = relative(a[q], b[q]);
      rows.push({ label: `${label}, ${q}`, exact: a[q], fast: b[q], unit: "time", difference, limit, differenceUnit: "relative", ok: difference <= limit });
    }
  };
  addTimes("goal, active time", (r) => r.goalActive, limits.goalActive);
  addTimes("goal, elapsed time", (r) => r.goalElapsed, limits.goalElapsed);

  const different = exact.filter((r, i) => firstTime(r, "mechanic ") !== firstTime(fast[i]!, "mechanic ")).length;
  const mechanics = both((runs) => quantiles(runs.map((r) => orNever(firstTime(r, "mechanic ")))));
  rows.push({
    label: "first mechanic, players that differ",
    exact: mechanics.a.median,
    fast: mechanics.b.median,
    unit: "time",
    difference: different,
    limit: 0,
    differenceUnit: "players",
    ok: different === 0,
  });

  for (const { id: line } of era.lines.slice(1)) {
    const { a, b } = both((runs) => quantiles(runs.map((r) => orNever(firstTime(r, `unlock ${line}`)))));
    for (const q of MAIN_QUANTILES) {
      const difference = relative(a[q], b[q]);
      const limit = q === "median" ? limits.unlockMedian : limits.unlockTails;
      const ok = difference <= limit || (q !== "median" && Math.abs(a[q] - b[q]) <= limits.unlockTailSeconds);
      rows.push({ label: `unlock ${line}, ${q}`, exact: a[q], fast: b[q], unit: "time", difference, limit, differenceUnit: "relative", ok });
    }
  }

  const addPoints = (label: string, value: (runs: PlayedEra[]) => number, limit: number) => {
    const [a, b] = [value(exact), value(fast)];
    const difference = Math.abs(a - b);
    rows.push({ label, exact: a, fast: b, unit: "percent", difference, limit, differenceUnit: "points", ok: difference <= limit + 1e-12 });
  };
  addPoints("income from taps, median", (runs) => quantiles(runs.map((r) => (r.earned > 0 ? r.tapEarned / r.earned : 0))).median, limits.tapShare);
  for (const band of ["tooFast", "tooSlow"] as const) {
    const label = band === "tooFast" ? "share too fast" : "share too slow";
    addPoints(label, (runs) => runs.filter((r) => bandOf(r) === band).length / runs.length, limits.bandShares);
  }

  const perPlayer = quantiles(exact.map((r, i) => relative(orNever(r.goalActive), orNever(fast[i]!.goalActive)))).median;
  rows.push({
    label: "same player, goal active time",
    exact: quantiles(exact.map((r) => orNever(r.goalActive))).median,
    fast: quantiles(fast.map((r) => orNever(r.goalActive))).median,
    unit: "time",
    difference: perPlayer,
    limit: limits.samePlayer,
    differenceUnit: "relative",
    ok: perPlayer <= limits.samePlayer,
  });
  return rows;
}
