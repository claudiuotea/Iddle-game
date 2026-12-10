import { describe, expect, it } from "vitest";
import { CONTENT } from "../content/fixture";
import type { Quantiles, Summary } from "./metrics";
import { PRESETS } from "./players";
import { BANDS, TARGETS, bandOf, judge } from "./targets";

const all = (n: number): Quantiles => ({ p1: n, p10: n, median: n, p90: n, p99: n });
const MIN = 60;
const HOUR = 3600;
const GARAGE = CONTENT.eras[0]!;

/** A crowd that is inside every target. */
function good(id: string, changes: Partial<Summary> = {}): Summary {
  const example = { player: "", seed: 0, goalActive: 0, goalElapsed: 0, timeline: [] };
  return {
    id,
    name: id,
    players: 100,
    tooFast: 0.1,
    tooSlow: 0.1,
    unfinished: 0,
    goalActive: all(20 * MIN),
    goalElapsed: all(20 * MIN),
    longestStall: all(3 * MIN),
    longestBroke: all(80),
    firstPurchase: all(5),
    firstMechanic: all(2 * MIN),
    mechanicInFirstVisit: 0.9,
    purchases: [
      { what: "unlock scooter", share: 1, active: all(2 * MIN) },
      { what: "unlock motorbike", share: 1, active: all(6 * MIN) },
      ...CONTENT.eras[0]!.shop.map((i) => ({ what: `shop ${i.id}`, share: 0.5, active: all(60) })),
    ],
    stallsBefore: [],
    visits: all(2),
    emptyVisits: 0.1,
    shopItems: all(8),
    income: [],
    levels: {},
    tapShare: all(0.2),
    depositShare: all(0),
    returns: { perPlayer: 0, collected: 0, shareLost: 0, lostSeconds: 0 },
    capHours: [],
    analytics: {},
    fastest: example,
    slowest: example,
    ...changes,
  };
}
const ids = [...PRESETS.map((p) => p.id), "mix standard"];
const capContent = structuredClone(CONTENT);
capContent.deposit.capLevels[1]!.cost = 10_000;
const judgeWith = (id: string, changes: Partial<Summary>) => judge(ids.map((x) => good(x, x === id ? changes : {})), capContent, GARAGE);
const bad = (results: ReturnType<typeof judge>) => results.filter((r) => r.status === "MISS" || r.status === "OUTSIDE").map((r) => `${r.status} ${r.id} ${r.who}`);

describe("finish-time bands", () => {
  it("cover every preset", () => {
    expect(Object.keys(BANDS).sort()).toEqual(PRESETS.map((p) => p.id).sort());
  });

  it("judge active time, elapsed time or visits, and unfinished as too slow", () => {
    const at = (preset: string, active: number | null, elapsed = active, visits = 1) => bandOf({ preset, goalActive: active, goalElapsed: elapsed, visits });
    expect([14.9 * MIN, 15 * MIN, 30 * MIN, 30.1 * MIN, null].map((t) => at("active", t))).toEqual(["tooFast", "inBand", "inBand", "tooSlow", "tooSlow"]);
    expect([9 * MIN, 25 * MIN, 26 * MIN].map((t) => at("optimizer", t))).toEqual(["tooFast", "inBand", "tooSlow"]);
    expect(at("casual", 7 * MIN, 20 * HOUR, 2)).toBe("tooFast");
    expect(at("casual", 60 * MIN, 48 * HOUR, 6)).toBe("inBand");
    expect(at("impulsive", 60 * MIN, 49 * HOUR, 6)).toBe("tooSlow");
    expect(at("slow", 9 * MIN, 9 * MIN)).toBe("tooFast");
    expect(at("idle", 4 * MIN, 4 * MIN, 1)).toBe("tooFast");
    expect(at("idle", 8 * MIN, 24 * HOUR, 2)).toBe("inBand");
    expect(at("idle", 20 * MIN, 97 * HOUR, 5)).toBe("tooSlow");
    expect(() => at("nobody", 1)).toThrow();
  });
});

describe("judge", () => {
  it("has every target of the plan with its kind", () => {
    const of = (kind: string) => TARGETS.filter((t) => t.kind === kind).map((t) => t.id);
    expect(of("rule")).toEqual(["T2", "T6", "T7", "T8", "T9", "T5"]);
    expect(of("guideline")).toEqual(["T1", "T3", "T4", "T15", "T10", "T11", "T12", "T13", "T14"]);
  });

  it("passes a crowd exactly on the limits, rules first", () => {
    const results = judgeWith("", {});
    expect(bad(results)).toEqual([]);
    expect(new Set(results.map((r) => r.id))).toEqual(new Set(TARGETS.map((t) => t.id)));
    const kinds = results.map((r) => r.kind);
    expect(kinds.lastIndexOf("rule")).toBeLessThan(kinds.indexOf("guideline"));
    expect(new Set(results.filter((r) => r.kind === "rule").map((r) => r.status))).toEqual(new Set(["PASS"]));
    expect(new Set(results.filter((r) => r.kind === "guideline").map((r) => r.status))).toEqual(new Set(["OK"]));
  });

  it("rules print MISS, guidelines OUTSIDE, for the right player type", () => {
    const cases: [string, Partial<Summary>, string[]][] = [
      ["active", { firstMechanic: all(121) }, ["MISS T2 active"]],
      ["active", { longestStall: { ...all(170), p99: 361 } }, ["MISS T6 active"]],
      ["active", { longestStall: { ...all(170), p90: 241, p99: 300 } }, ["MISS T6 active"]],
      ["casual", { longestStall: all(361) }, ["MISS T6 casual"]],
      ["casual", { longestStall: all(300) }, []],
      ["idle", { emptyVisits: 0.11 }, ["MISS T7 idle"]],
      ["active", { emptyVisits: 0.5 }, []],
      ["slow", { mechanicInFirstVisit: 0.89 }, ["MISS T8 slow"]],
      ["active", { longestBroke: all(91) }, ["MISS T9 active"]],
      ["mix standard", { unfinished: 0.001 }, ["MISS T5 mix standard"]],
      ["active", { tooFast: 0.11 }, ["OUTSIDE T1 active"]],
      ["active", { tooSlow: 0.11 }, ["OUTSIDE T1 active"]],
      ["casual", { tooFast: 0.11 }, ["OUTSIDE T3 casual"]],
      ["mix standard", { tooSlow: 0.11 }, ["OUTSIDE T4 mix standard"]],
      ["active", { goalActive: { ...all(1200), p1: 719 } }, ["OUTSIDE T15 active"]],
      ["active", { goalActive: { ...all(1200), p99: 2401 } }, ["OUTSIDE T15 active"]],
      ["idle", { goalActive: all(3601) }, ["OUTSIDE T10 idle"]],
      ["active", { purchases: good("x").purchases.filter((p) => p.what !== "unlock scooter") }, ["OUTSIDE T11 active"]],
      ["active", { shopItems: all(7) }, ["OUTSIDE T12 active"]],
      ["active", { tapShare: all(0.41) }, ["OUTSIDE T13 active"]],
    ];
    for (const [id, changes, expected] of cases) expect(bad(judgeWith(id, changes)), `${id} ${JSON.stringify(changes)}`).toEqual(expected);
  });

  it("an item is dead only if neither Active nor the Optimizer buys it", () => {
    const without = { purchases: good("x").purchases.filter((p) => p.what !== "shop neonSign") };
    expect(bad(judgeWith("active", without))).toEqual([]);
    const both = judge(ids.map((x) => good(x, x === "active" || x === "optimizer" ? without : {})), capContent, GARAGE);
    expect(bad(both)).toEqual(["OUTSIDE T12 Active or Optimizer"]);
    expect(both.find((r) => r.id === "T12")!.label).toContain("neonSign");
  });

  it("checks the first deposit cap price against the goal", () => {
    // $2,000 of $250,000 is 0.8%.
    expect(bad(judge(ids.map((x) => good(x)), CONTENT, GARAGE))).toEqual(["OUTSIDE T14 content"]);
  });

  it("leaves out targets whose crowds were not simulated", () => {
    const results = judge([good("casual")], capContent, GARAGE);
    expect([...new Set(results.map((r) => r.id))]).toEqual(["T6", "T7", "T8", "T5", "T3", "T4", "T14"]);
  });
});
