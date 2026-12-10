/**
 * The pacing targets of docs/milestones/M3.md §5.1 as data. Rules protect engagement and must pass; guidelines are
 * expected ranges that can be adapted. The first table's "too fast / too slow" comes from the finish-time bands.
 */
import type { Content, EraDef } from "../content";
import { roundPrice } from "../core/price";
import type { PlayedEra, Quantiles, Summary } from "./metrics";
import { EXTRA_PRESETS, PRESETS } from "./players";

const MINUTE = 60;
const HOUR = 60 * MINUTE;

// ---------- Finish-time bands ----------

export type FinishBand = "tooFast" | "inBand" | "tooSlow";

export interface Band {
  /** Too fast: the goal before this active time, or within this many visits. */
  fast: { activeBefore: number } | { withinVisits: number };
  /** Too slow: the goal after this active or elapsed time (or never). */
  slow: { activeAfter: number } | { elapsedAfter: number };
}

export const BANDS: Record<string, Band> = {
  active: { fast: { activeBefore: 15 * MINUTE }, slow: { activeAfter: 30 * MINUTE } },
  optimizer: { fast: { activeBefore: 10 * MINUTE }, slow: { activeAfter: 25 * MINUTE } },
  casual: { fast: { activeBefore: 8 * MINUTE }, slow: { elapsedAfter: 48 * HOUR } },
  impulsive: { fast: { activeBefore: 8 * MINUTE }, slow: { elapsedAfter: 48 * HOUR } },
  slow: { fast: { activeBefore: 10 * MINUTE }, slow: { elapsedAfter: 48 * HOUR } },
  idle: { fast: { withinVisits: 1 }, slow: { elapsedAfter: 4 * 24 * HOUR } },
};

/** Where a player's finish time lies in the band of their own preset. Unfinished is too slow. */
export function bandOf(run: Pick<PlayedEra, "preset" | "goalActive" | "goalElapsed" | "visits">): FinishBand {
  // The extra types are Active players with one habit changed.
  const band = BANDS[EXTRA.includes(run.preset) ? "active" : run.preset];
  if (!band) throw new Error(`no finish-time band for preset "${run.preset}"`);
  if (run.goalActive === null || run.goalElapsed === null) return "tooSlow";
  const fast = "activeBefore" in band.fast ? run.goalActive < band.fast.activeBefore : run.visits <= band.fast.withinVisits;
  if (fast) return "tooFast";
  const slow = "activeAfter" in band.slow ? run.goalActive > band.slow.activeAfter : run.goalElapsed > band.slow.elapsedAfter;
  return slow ? "tooSlow" : "inBand";
}

// ---------- Targets ----------

export type TargetKind = "rule" | "guideline";
export type Unit = "time" | "percent" | "times";

interface Check {
  /** What is measured, e.g. "p90". */
  label: string;
  unit: Unit;
  min?: number;
  max?: number;
  value: (summary: Summary) => number;
}

export interface Target {
  id: string;
  kind: TargetKind;
  title: string;
  /** Checks per group of crowds (preset ids, or MIX for every mixed crowd). */
  groups: { who: string[]; checks: Check[] }[];
}

/** In `who`: any mixed crowd. */
const MIX = "mix";
const EXTRA = EXTRA_PRESETS.map((p) => p.id);
const ALL = PRESETS.map((p) => p.id);
const OTHERS = ALL.filter((id) => id !== "active");
const WITH_VISITS = PRESETS.filter((p) => p.visits.firstMinutes !== null).map((p) => p.id);

const atMost = (label: string, unit: Unit, max: number, value: Check["value"]): Check => ({ label, unit, max, value });
const atLeast = (label: string, unit: Unit, min: number, value: Check["value"]): Check => ({ label, unit, min, value });
const between = (label: string, unit: Unit, min: number, max: number, value: Check["value"]): Check => ({ label, unit, min, max, value });
const tooFast = atMost("too fast", "percent", 0.1, (s) => s.tooFast);
const tooSlow = atMost("too slow", "percent", 0.1, (s) => s.tooSlow);

/** Median time of a purchase (Infinity when most players never make it). */
function medianOf(s: Summary, what: string): number {
  const p = s.purchases.find((x) => x.what === what);
  return p && p.share >= 0.5 ? p.active.median : Number.POSITIVE_INFINITY;
}
const stall = (q: keyof Quantiles, max: number) => atMost(q, "time", max, (s) => s.longestStall[q]);

/** In order of importance: rules first, the more important one higher. T10, T11, T12 and T14 need more than one summary (see judge). */
export const TARGETS: Target[] = [
  {
    id: "T2",
    kind: "rule",
    title: "First mechanic comes quickly",
    groups: [{ who: ["active"], checks: [atMost("p90", "time", 2 * MINUTE, (s) => s.firstMechanic.p90)] }],
  },
  {
    id: "T6",
    kind: "rule",
    title: "No long stalls",
    groups: [
      { who: ["active"], checks: [stall("median", 3 * MINUTE), stall("p90", 4 * MINUTE), stall("p99", 6 * MINUTE)] },
      { who: OTHERS, checks: [stall("p90", 6 * MINUTE)] },
    ],
  },
  {
    id: "T7",
    kind: "rule",
    title: "Visits are worth it",
    groups: [{ who: WITH_VISITS, checks: [atLeast("visits with a purchase", "percent", 0.9, (s) => 1 - s.emptyVisits)] }],
  },
  {
    id: "T8",
    kind: "rule",
    title: "The first absence earns something",
    groups: [{ who: WITH_VISITS, checks: [atLeast("mechanic in visit 1", "percent", 0.9, (s) => s.mechanicInFirstVisit)] }],
  },
  {
    id: "T9",
    kind: "rule",
    title: "Longest time with nothing affordable",
    groups: [{ who: ["active"], checks: [atMost("p90", "time", 1.5 * MINUTE, (s) => s.longestBroke.p90)] }],
  },
  {
    id: "T5",
    kind: "rule",
    title: "Nobody hits a wall",
    groups: [{ who: [...ALL, MIX], checks: [atMost("unfinished", "percent", 0, (s) => s.unfinished)] }],
  },
  { id: "T1", kind: "guideline", title: "Finish time", groups: [{ who: ["active"], checks: [tooFast, tooSlow] }] },
  { id: "T3", kind: "guideline", title: "Few too fast", groups: [{ who: [...OTHERS, MIX], checks: [tooFast] }] },
  { id: "T4", kind: "guideline", title: "Few too slow", groups: [{ who: [...OTHERS, MIX], checks: [tooSlow] }] },
  {
    id: "T15",
    kind: "guideline",
    title: "Few extreme players",
    groups: [
      {
        who: ["active"],
        checks: [
          atLeast("fastest 1%", "time", 12 * MINUTE, (s) => s.goalActive.p1),
          atMost("slowest 1%", "time", 40 * MINUTE, (s) => s.goalActive.p99),
        ],
      },
    ],
  },
  { id: "T10", kind: "guideline", title: "Works for every style", groups: [] },
  { id: "T11", kind: "guideline", title: "Unlocks spread over the era", groups: [] },
  { id: "T12", kind: "guideline", title: "No dead shop items", groups: [] },
  {
    id: "T13",
    kind: "guideline",
    title: "Tapping helps, mechanics matter",
    groups: [{ who: ["active"], checks: [between("income from taps, median", "percent", 0.1, 0.4, (s) => s.tapShare.median)] }],
  },
  { id: "T14", kind: "guideline", title: "First cap upgrade is a real choice", groups: [] },
];

const SLOWER_THAN_OPTIMIZER = 3;
/** When Active players unlock the second and the third line. */
const UNLOCK_MEDIANS = [
  { min: 1.5 * MINUTE, max: 4 * MINUTE },
  { min: 5 * MINUTE, max: 10 * MINUTE },
];
const ITEM_BOUGHT_BY = 0.5;
const ITEMS_OWNED = 0.8;
const CAP_PRICE_SHARE = { min: 0.02, max: 0.1 };

export interface TargetResult {
  id: string;
  kind: TargetKind;
  title: string;
  /** Name of the crowd. */
  who: string;
  label: string;
  unit: Unit;
  value: number;
  min?: number;
  max?: number;
  status: "PASS" | "MISS" | "OK" | "OUTSIDE";
}

/**
 * Judges every target that the given crowds allow: rules first, each kind in order of importance. Targets whose
 * crowds are missing (e.g. with --preset) are left out. `era` is the era of the summaries; the numbers are made for the Garage.
 */
export function judge(summaries: Summary[], content: Content, era: EraDef): TargetResult[] {
  const results: TargetResult[] = [];
  const byId = new Map(summaries.map((s) => [s.id, s]));
  const add = (target: Target, who: string, check: Omit<Check, "value">, value: number) => {
    const inside = value >= (check.min ?? Number.NEGATIVE_INFINITY) && value <= (check.max ?? Number.POSITIVE_INFINITY);
    const status = target.kind === "rule" ? (inside ? "PASS" : "MISS") : inside ? "OK" : "OUTSIDE";
    const { label, unit, min, max } = check;
    results.push({ id: target.id, kind: target.kind, title: target.title, who, label, unit, value, min, max, status });
  };

  for (const target of [...TARGETS.filter((t) => t.kind === "rule"), ...TARGETS.filter((t) => t.kind === "guideline")]) {
    for (const { who, checks } of target.groups) {
      for (const s of summaries) {
        if (EXTRA.includes(s.id) || !who.includes(ALL.includes(s.id) ? s.id : MIX)) continue;
        for (const check of checks) add(target, s.name, check, check.value(s));
      }
    }
    const active = byId.get("active");
    const optimizer = byId.get("optimizer");
    if (target.id === "T10" && optimizer) {
      for (const s of summaries) {
        if (s === optimizer || !ALL.includes(s.id)) continue;
        const factor = s.goalActive.median / optimizer.goalActive.median;
        add(target, s.name, { label: "median, against the Optimizer", unit: "times", max: SLOWER_THAN_OPTIMIZER }, factor);
      }
    }
    if (target.id === "T11" && active) {
      UNLOCK_MEDIANS.forEach((range, i) => {
        const line = era.lines[i + 1]!;
        add(target, active.name, { label: `${line.name}, median`, unit: "time", ...range }, medianOf(active, `unlock ${line.id}`));
      });
    }
    if (target.id === "T12" && active) {
      const { shop } = era;
      if (optimizer) {
        const boughtBy = (s: Summary, itemId: string) => s.purchases.find((p) => p.what === `shop ${itemId}`)?.share ?? 0;
        const shares = shop.map((i) => ({ item: i.id, share: Math.max(boughtBy(active, i.id), boughtBy(optimizer, i.id)) }));
        const worst = shares.reduce((a, b) => (b.share < a.share ? b : a));
        add(target, "Active or Optimizer", { label: `least bought item (${worst.item})`, unit: "percent", min: ITEM_BOUGHT_BY }, worst.share);
      }
      add(target, active.name, { label: "items owned, median", unit: "percent", min: ITEMS_OWNED }, active.shopItems.median / shop.length);
    }
    if (target.id === "T14") {
      const cap = content.deposit.capLevels.find((c) => c.era === era.id && c.cost > 0);
      if (cap) add(target, "content", { label: "price, share of the goal", unit: "percent", ...CAP_PRICE_SHARE }, roundPrice(cap.cost) / roundPrice(era.goal.cost));
    }
  }
  return results;
}
