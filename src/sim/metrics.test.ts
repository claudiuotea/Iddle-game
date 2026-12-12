import { describe, expect, it } from "vitest";
import { quantiles, summarize, type PlayedEra, type TimelineEntry } from "./metrics";
import { bandOf } from "./targets";

/** A hand-made run: finished after `minutes` active (null = never), in one sitting. */
function run(player: number, minutes: number | null, changes: Partial<PlayedEra> = {}): PlayedEra {
  const goal = minutes === null ? null : minutes * 60;
  return {
    player,
    preset: "active",
    seed: player,
    era: "garage",
    start: { active: 0, elapsed: 0, coins: 0 },
    active: goal ?? 0,
    elapsed: goal ?? 0,
    finished: goal !== null,
    goalActive: goal,
    goalElapsed: goal,
    firstPurchase: 5,
    timeline: [],
    longestStall: { seconds: 60, before: "goal" },
    longestBroke: 10,
    visits: 1,
    visitsWithPurchase: 1,
    longestEmptyRun: 0,
    income: [],
    levels: { bicycle: 10 },
    shopItems: 0,
    tapEarned: 20,
    depositEarned: 0,
    ordersEarned: 0,
    cardsWorth: 0,
    raidsEarned: 0,
    capsuleEarned: 0,
    returns: { count: 0, countLost: 0, lostSeconds: 0 },
    capHours: 2,
    analytics: {},
    earned: 100,
    spent: 0,
    coins: 100,
    earnedPerGoal: 1,
    blueprints: 5,
    carried: 0,
    ...changes,
  };
}
const entry = (what: string, active: number, visit = 1): TimelineEntry => ({ what, active, elapsed: active, visit, waited: 0 });

describe("quantiles", () => {
  it("are nearest-rank values of the list, in any order", () => {
    const list = Array.from({ length: 100 }, (_, i) => 100 - i);
    expect(quantiles(list)).toEqual({ p1: 1, p10: 10, median: 50, p90: 90, p99: 99 });
    expect(quantiles([7])).toEqual({ p1: 7, p10: 7, median: 7, p90: 7, p99: 7 });
    expect(quantiles([3, Infinity, 1])).toMatchObject({ p10: 1, median: 3, p90: Infinity });
    expect(quantiles([]).median).toBe(Infinity);
  });
});

describe("summarize", () => {
  it("gives the known shares and tails of a hand-made crowd (M3 AC 20)", () => {
    // 100 Active players: 5 at 10 min (too fast), 80 at 20 min, 12 at 31 min (too slow), 3 never (too slow too).
    const minutes = [...Array(5).fill(10), ...Array(80).fill(20), ...Array(12).fill(31), ...Array(3).fill(null)] as (number | null)[];
    const s = summarize("active", "Active", minutes.map((m, i) => run(i, m)), bandOf);
    expect(s).toMatchObject({ players: 100, tooFast: 0.05, tooSlow: 0.15, unfinished: 0.03 });
    expect(s.goalActive).toEqual({ p1: 600, p10: 1200, median: 1200, p90: 1860, p99: Infinity });
    expect(s.fastest).toMatchObject({ player: "active:0", goalActive: 600 });
    expect(s.slowest).toMatchObject({ player: "active:99", goalActive: Infinity });
    expect(s.tapShare.median).toBe(0.2);
  });

  it("judges each player of a mixed crowd by their own band", () => {
    // 12 minutes is too fast for Active, fine for the Optimizer.
    const s = summarize("mix", "Mix", [run(0, 12), run(0, 12, { preset: "optimizer" }), run(1, 27, { preset: "optimizer" }), run(1, 27)], bandOf);
    expect(s).toMatchObject({ tooFast: 0.25, tooSlow: 0.25 });
  });

  it("lists who buys what and when, also what nobody buys", () => {
    const runs = [
      run(0, 20, { timeline: [entry("mechanic bicycle", 60), entry("unlock scooter", 100)] }),
      run(1, 20, { timeline: [entry("unlock scooter", 200), entry("mechanic bicycle", 300, 2)], visits: 2 }),
      run(2, 20, { timeline: [entry("mechanic scooter", 80)] }),
      run(3, 20),
    ];
    const s = summarize("active", "Active", runs, bandOf, ["unlock scooter", "shop neonSign"]);
    expect(s.purchases.map((p) => [p.what, p.share, p.active.median])).toEqual([
      ["mechanic bicycle", 0.5, 60],
      ["mechanic scooter", 0.25, 80],
      ["unlock scooter", 0.5, 100],
      ["shop neonSign", 0, Infinity],
    ]);
    expect(s.firstMechanic).toMatchObject({ p10: 60, median: 80, p90: Infinity });
    expect(s.mechanicInFirstVisit).toBe(0.5);
  });

  it("shows where stalls happen, visits without a purchase, returns and income of those still playing", () => {
    const stall = (before: string, seconds: number) => ({ longestStall: { before, seconds } });
    const runs = [
      run(0, 20, { ...stall("goal", 100), visits: 4, visitsWithPurchase: 3, income: [5, 9], capHours: 3 }),
      run(1, 20, { ...stall("goal", 200), visits: 4, visitsWithPurchase: 4, income: [7], returns: { count: 3, countLost: 1, lostSeconds: 600 }, depositEarned: 90 }),
      run(2, 20, { ...stall("unlock scooter", 300), visits: 2, visitsWithPurchase: 1 }),
    ];
    const s = summarize("active", "Active", runs, bandOf);
    expect(s.stallsBefore.map((x) => [x.what, x.share, x.seconds.median])).toEqual([
      ["goal", 2 / 3, 100],
      ["unlock scooter", 1 / 3, 300],
    ]);
    expect(s.longestStall).toMatchObject({ median: 200, p99: 300 });
    expect(s.emptyVisits).toBeCloseTo(0.2, 12);
    expect(s.returns).toEqual({ perPlayer: 1, collected: 30, shareLost: 1 / 3, lostSeconds: 200 });
    expect(s.income.map((i) => [i.activeSeconds, i.players, i.perSecond.median])).toEqual([
      [120, 2, 5],
      [240, 1, 9],
    ]);
    expect(s.capHours).toEqual([
      { hours: 2, share: 2 / 3 },
      { hours: 3, share: 1 / 3 },
    ]);
  });

  it("refuses an empty crowd", () => {
    expect(() => summarize("x", "X", [], bandOf)).toThrow();
  });
});
