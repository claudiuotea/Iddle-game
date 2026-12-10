import { describe, expect, it, vi } from "vitest";
import { CONTENT } from "../content";
import {
  buyLevels,
  buyShopItem,
  hireMechanic,
  eraGoalCost,
  levelCost,
  maxAffordableLevels,
  nextLockedLineId,
  tapLine,
  unlockLine,
} from "./actions";
import { roundPrice } from "./price";
import { lineStats, tick } from "./production";
import { createRng } from "./rng";
import { createInitialState, type GameState } from "./state";
import { deepFreeze, ok, withLineFields } from "./testing";

vi.mock("../content", () => import("../content/fixture"));

const rich = (coins: number, s: GameState = createInitialState(1)): GameState => ({ ...s, coins });
const level = (s: GameState, lineId: string, lv: number) => withLineFields(s, lineId, { level: lv });

describe("unlockLine", () => {
  it("only unlocks the next locked line (AC 13)", () => {
    const s = deepFreeze(rich(5000));
    expect(unlockLine(s, "motorbike")).toEqual({ ok: false, reason: "notNextLine" });
    const after = ok(unlockLine(rich(100), "scooter"));
    expect(after.coins).toBe(0);
    expect(after.lines.scooter).toEqual({ level: 1, hasMechanic: false, repairing: false, progress: 0, repairsCompleted: 0 });
    expect(nextLockedLineId(after)).toBe("motorbike");
  });

  it("fails for unknown, already unlocked or unaffordable lines", () => {
    const s = deepFreeze(rich(99));
    expect(unlockLine(s, "rocket")).toEqual({ ok: false, reason: "unknownId" });
    expect(unlockLine(s, "bicycle")).toEqual({ ok: false, reason: "alreadyOwned" });
    expect(unlockLine(s, "scooter")).toEqual({ ok: false, reason: "notEnoughCoins" });
  });

  it("has no next line once all are unlocked", () => {
    let s = ok(unlockLine(rich(1600), "scooter"));
    s = ok(unlockLine(s, "motorbike"));
    expect(nextLockedLineId(s)).toBeNull();
  });
});

describe("level costs (AC 6)", () => {
  it("cost base × growth^(L-1) for the upgrade from level L, rounded up as shown (M3 AC 3)", () => {
    const s = createInitialState(1);
    expect(levelCost(s, "bicycle", 1)).toBe(5);
    expect(levelCost(level(s, "bicycle", 2), "bicycle", 1)).toBe(6);
    for (const L of [3, 7, 40, 150]) {
      expect(levelCost(level(s, "bicycle", L), "bicycle", 1)).toBe(roundPrice(5 * 1.08 ** (L - 1)));
    }
    expect(levelCost(level(s, "scooter", 1), "scooter", 1)).toBe(100);
  });

  it("price several levels as the exact sum, rounded once", () => {
    const s = level(createInitialState(1), "bicycle", 4);
    let sum = 0;
    for (let i = 0; i < 10; i++) sum += 5 * 1.08 ** (3 + i);
    expect(levelCost(s, "bicycle", 10)).toBe(roundPrice(sum));
    expect(levelCost(createInitialState(1), "bicycle", 10)).toBe(73);
  });

  it("charges exactly the rounded price (M3 AC 3)", () => {
    const two = level(createInitialState(1), "bicycle", 2);
    expect(buyLevels(rich(5.99, two), "bicycle", 1)).toEqual({ ok: false, reason: "notEnoughCoins" });
    expect(ok(buyLevels(rich(6, two), "bicycle", 1)).coins).toBe(0);
    expect(ok(buyLevels(rich(73), "bicycle", 10)).coins).toBe(0);
  });

  it("buyLevels(10) never costs more than 1% above ten single buys (M3 AC 6)", () => {
    const start = rich(1000);
    const once = ok(buyLevels(start, "bicycle", 10));
    let step = start;
    for (let i = 0; i < 10; i++) step = ok(buyLevels(step, "bicycle", 1));
    expect(once.lines.bicycle!.level).toBe(11);
    expect(step.lines.bicycle!.level).toBe(11);
    expect(1000 - once.coins).toBeLessThanOrEqual((1000 - step.coins) * 1.01);
    for (const lineId of ["bicycle", "scooter", "motorbike"]) {
      for (let L = 1; L < 400; L++) {
        const at = (lv: number) => level(createInitialState(1), lineId, lv);
        let singles = 0;
        for (let i = 0; i < 10; i++) singles += levelCost(at(L + i), lineId, 1);
        expect(levelCost(at(L), lineId, 10)).toBeLessThanOrEqual(singles * 1.01);
      }
    }
  });
});

describe("buyLevels", () => {
  it("buys one level and charges its price", () => {
    const s = ok(buyLevels(rich(5), "bicycle", 1));
    expect(s.lines.bicycle!.level).toBe(2);
    expect(s.coins).toBeCloseTo(0, 12);
  });

  it("fails without enough coins and leaves the state unchanged (AC 7)", () => {
    const s = deepFreeze(rich(4.99));
    const before = JSON.stringify(s);
    expect(buyLevels(s, "bicycle", 1)).toEqual({ ok: false, reason: "notEnoughCoins" });
    expect(buyLevels(s, "bicycle", 10)).toEqual({ ok: false, reason: "notEnoughCoins" });
    expect(JSON.stringify(s)).toBe(before);
  });

  it("is all or nothing", () => {
    const s = rich(levelCost(createInitialState(1), "bicycle", 10) - 0.01);
    expect(buyLevels(s, "bicycle", 10)).toEqual({ ok: false, reason: "notEnoughCoins" });
  });

  it("fails on locked and unknown lines, and rejects bad counts", () => {
    const s = deepFreeze(rich(1e6));
    expect(buyLevels(s, "scooter", 1)).toEqual({ ok: false, reason: "locked" });
    expect(buyLevels(s, "rocket", 1)).toEqual({ ok: false, reason: "unknownId" });
    expect(() => buyLevels(s, "bicycle", 0)).toThrow(RangeError);
    expect(() => buyLevels(s, "bicycle", 1.5)).toThrow(RangeError);
  });

  it("refuses a price that overflowed to Infinity, even with infinite coins", () => {
    const s = deepFreeze(level(rich(Number.POSITIVE_INFINITY), "bicycle", 20_000));
    expect(Number.isFinite(levelCost(s, "bicycle", 1))).toBe(false);
    expect(buyLevels(s, "bicycle", 10)).toEqual({ ok: false, reason: "costNotFinite" });
    expect(buyLevels({ ...s, coins: 1e300 }, "bicycle", 1)).toEqual({ ok: false, reason: "costNotFinite" });
  });

  it("does not interrupt a running repair", () => {
    let s = ok(tapLine(rich(100), "bicycle"));
    s = tick(s, 0.75);
    s = ok(buyLevels(s, "bicycle", 1));
    expect(s.lines.bicycle).toMatchObject({ repairing: true, progress: 0.5 });
  });
});

describe("maxAffordableLevels", () => {
  it("is the largest count that can be bought", () => {
    for (const coins of [0, 4.99, 5, 10.4, 10.99, 11, 77, 1234.5, 1e6, 1e12]) {
      const s = rich(coins);
      const n = maxAffordableLevels(s, "bicycle");
      if (n > 0) expect(levelCost(s, "bicycle", n)).toBeLessThanOrEqual(coins);
      expect(levelCost(s, "bicycle", n + 1)).toBeGreaterThan(coins);
    }
    expect(maxAffordableLevels(rich(5), "bicycle")).toBe(1);
    expect(maxAffordableLevels(rich(10.99), "bicycle")).toBe(1);
    expect(maxAffordableLevels(rich(11), "bicycle")).toBe(2);
  });

  it("n means n levels are affordable and n + 1 are not, for random coins and levels (M3 AC 5)", () => {
    const rng = createRng(5);
    for (let i = 0; i < 5000; i++) {
      const lineId = ["bicycle", "scooter", "motorbike"][rng.int(0, 2)]!;
      const s = level(rich(10 ** (rng.next() * 40)), lineId, rng.int(1, 600));
      const n = maxAffordableLevels(s, lineId);
      if (n > 0) expect(levelCost(s, lineId, n)).toBeLessThanOrEqual(s.coins);
      expect(levelCost(s, lineId, n + 1)).toBeGreaterThan(s.coins);
    }
  });

  it("is 0 for locked lines and with no money", () => {
    expect(maxAffordableLevels(rich(1e9), "scooter")).toBe(0);
    expect(maxAffordableLevels(rich(0), "bicycle")).toBe(0);
  });

  it("works with a growth of exactly 1", () => {
    const flat = { ...CONTENT, eras: [{ ...CONTENT.eras[0]!, lines: CONTENT.eras[0]!.lines.map((l) => ({ ...l, levelCostGrowth: 1 })) }] };
    const s = rich(23, createInitialState(1, flat));
    expect(levelCost(s, "bicycle", 4, flat)).toBe(20);
    expect(maxAffordableLevels(s, "bicycle", flat)).toBe(4);
  });
});

describe("hireMechanic (AC 10)", () => {
  it("needs the mechanic level", () => {
    const s = deepFreeze(rich(1000, level(createInitialState(1), "bicycle", 4)));
    expect(hireMechanic(s, "bicycle")).toEqual({ ok: false, reason: "levelTooLow" });
  });

  it("costs the mechanic price and runs the line on its own", () => {
    let s = ok(hireMechanic(rich(50, level(createInitialState(1), "bicycle", 5)), "bicycle"));
    expect(s.coins).toBe(0);
    expect(s.lines.bicycle).toMatchObject({ hasMechanic: true, repairing: true, progress: 0 });
    s = tick(s, 15);
    expect(s.coins).toBe(100);
  });

  it("keeps the progress of a repair already running", () => {
    let s = ok(tapLine(rich(50, level(createInitialState(1), "bicycle", 5)), "bicycle"));
    s = tick(s, 0.75);
    s = ok(hireMechanic(s, "bicycle"));
    expect(s.lines.bicycle!.progress).toBeCloseTo(0.5, 12);
  });

  it("fails when unaffordable, already hired, locked or unknown", () => {
    const s = deepFreeze(rich(49, level(createInitialState(1), "bicycle", 5)));
    expect(hireMechanic(s, "bicycle")).toEqual({ ok: false, reason: "notEnoughCoins" });
    const hired = deepFreeze(ok(hireMechanic(rich(100, level(createInitialState(1), "bicycle", 5)), "bicycle")));
    expect(hireMechanic(hired, "bicycle")).toEqual({ ok: false, reason: "alreadyOwned" });
    expect(hireMechanic(s, "scooter")).toEqual({ ok: false, reason: "locked" });
    expect(hireMechanic(s, "rocket")).toEqual({ ok: false, reason: "unknownId" });
  });
});

describe("buyShopItem (AC 14)", () => {
  it("buys each item once", () => {
    let s = ok(buyShopItem(rich(300), "proWrench"));
    expect(s.coins).toBe(50);
    expect(s.shopOwned).toEqual(["proWrench"]);
    s = deepFreeze(rich(1000, s));
    expect(buyShopItem(s, "proWrench")).toEqual({ ok: false, reason: "alreadyOwned" });
  });

  it("fails for unknown items and without enough coins", () => {
    const s = deepFreeze(rich(249));
    expect(buyShopItem(s, "goldenWrench")).toEqual({ ok: false, reason: "unknownId" });
    expect(buyShopItem(s, "proWrench")).toEqual({ ok: false, reason: "notEnoughCoins" });
  });

  it("refuses non-finite prices from content for every purchase", () => {
    const mod = structuredClone(CONTENT);
    mod.eras[0]!.shop[0]!.cost = Number.POSITIVE_INFINITY;
    mod.eras[0]!.lines[0]!.mechanicCost = Number.NaN;
    mod.eras[0]!.lines[1]!.unlockCost = Number.POSITIVE_INFINITY;
    const s = deepFreeze(level(rich(Number.POSITIVE_INFINITY, createInitialState(1, mod)), "bicycle", 5));
    expect(buyShopItem(s, mod.eras[0]!.shop[0]!.id, mod)).toEqual({ ok: false, reason: "costNotFinite" });
    expect(hireMechanic(s, "bicycle", mod)).toEqual({ ok: false, reason: "costNotFinite" });
    expect(unlockLine(s, "scooter", mod)).toEqual({ ok: false, reason: "costNotFinite" });
  });

  it("can't buy items for a locked line until it is unlocked", () => {
    const s = deepFreeze(rich(1e6));
    expect(buyShopItem(s, "fastPump")).toEqual({ ok: false, reason: "lineLocked" });
    expect(buyShopItem(s, "motoToolkit")).toEqual({ ok: false, reason: "lineLocked" });
    // Items for all lines or for taps are always available.
    expect(buyShopItem(s, "tapGloves").ok).toBe(true);
    expect(buyShopItem(s, "garageLights").ok).toBe(true);
    const unlocked = ok(unlockLine(s, "scooter"));
    expect(buyShopItem(unlocked, "fastPump").ok).toBe(true);
  });

  it("applies the effects", () => {
    let s = rich(1e6);
    s = ok(unlockLine(s, "scooter"));
    s = ok(unlockLine(s, "motorbike"));
    const before = { b: lineStats(s, "bicycle"), sc: lineStats(s, "scooter"), m: lineStats(s, "motorbike") };
    const wrench = ok(buyShopItem(s, "proWrench"));
    expect(lineStats(wrench, "bicycle").payPerRepair).toBe(2 * before.b.payPerRepair);
    expect(lineStats(wrench, "scooter").payPerRepair).toBe(before.sc.payPerRepair);
    const pump = ok(buyShopItem(s, "fastPump"));
    expect(lineStats(pump, "scooter").repairSeconds).toBe(before.sc.repairSeconds / 2);
    const lights = ok(buyShopItem(s, "garageLights"));
    expect(lineStats(lights, "bicycle").payPerRepair).toBe(3 * before.b.payPerRepair);
    expect(lineStats(lights, "scooter").payPerRepair).toBe(3 * before.sc.payPerRepair);
    expect(lineStats(lights, "motorbike").payPerRepair).toBe(3 * before.m.payPerRepair);
  });
});

describe("eraGoalCost", () => {
  it("is the rounded price of the current era's goal", () => {
    expect(eraGoalCost(createInitialState(1))).toBe(250_000);
    const odd = structuredClone(CONTENT);
    odd.eras[0]!.goal.cost = 123_456;
    expect(eraGoalCost(createInitialState(1), odd)).toBe(124_000);
  });
});

describe("tapLine", () => {
  it("starts a repair on an idle manual line without adding progress", () => {
    const s = ok(tapLine(createInitialState(1), "bicycle"));
    expect(s.lines.bicycle).toMatchObject({ repairing: true, progress: 0 });
    expect(s.stats.totalTaps).toBe(1);
    expect(s.recentTapTimes).toEqual([0]);
  });

  it("adds 5% per tap during a repair (AC 4)", () => {
    let s = ok(tapLine(createInitialState(1), "bicycle"));
    s = tick(s, 0.3);
    expect(s.lines.bicycle!.progress).toBeCloseTo(0.2, 9);
    for (let i = 0; i < 5; i++) s = ok(tapLine(s, "bicycle"));
    expect(Math.abs(s.lines.bicycle!.progress - 0.45)).toBeLessThan(1e-9);
    const notYet = tick(s, 0.8);
    expect(notYet.lines.bicycle!.repairing).toBe(true);
    expect(notYet.coins).toBe(0);
    const done = tick(s, 0.85);
    expect(done.lines.bicycle!.repairing).toBe(false);
    expect(done.coins).toBe(2);
  });

  it("Tap Gloves make a tap add 0.10 (AC 14)", () => {
    let s = ok(tapLine({ ...createInitialState(1), shopOwned: ["tapGloves"] }, "bicycle"));
    s = ok(tapLine(s, "bicycle"));
    expect(s.lines.bicycle!.progress).toBeCloseTo(0.1, 12);
  });

  it("completes a repair when float sums land just below 1 (10 taps of 0.1)", () => {
    let s = ok(tapLine({ ...createInitialState(1), shopOwned: ["tapGloves"] }, "bicycle"));
    for (let i = 0; i < 10; i++) s = ok(tapLine({ ...s, elapsedSeconds: s.elapsedSeconds + 1 }, "bicycle"));
    expect(s.coins).toBe(2);
    expect(s.lines.bicycle).toMatchObject({ repairing: false, progress: 0, repairsCompleted: 1 });
  });

  it("does not complete a repair that is clearly short of 1", () => {
    const s = withLineFields(createInitialState(1), "bicycle", { repairing: true, progress: 0.9 - 1e-6 });
    const after = ok(tapLine(s, "bicycle", { ...CONTENT, taps: { ...CONTENT.taps, progressPerTap: 0.1 } }));
    expect(after.lines.bicycle!.repairing).toBe(true);
    expect(after.lines.bicycle!.progress).toBeCloseTo(1 - 1e-6, 12);
  });

  it("pays at once when taps finish a manual repair", () => {
    let s = ok(tapLine(createInitialState(1), "bicycle"));
    s = tick(s, 1.5 * 0.96);
    s = ok(tapLine(s, "bicycle"));
    expect(s.coins).toBe(2);
    expect(s.stats.coinsEarnedThisRun).toBe(2);
    expect(s.lines.bicycle).toMatchObject({ repairing: false, progress: 0, repairsCompleted: 1 });
  });

  it("moves automated repairs forward and keeps the remainder", () => {
    let s = withLineFields(createInitialState(1), "bicycle", { level: 5, hasMechanic: true, repairing: true, progress: 0.98 });
    s = ok(tapLine(s, "bicycle"));
    expect(s.coins).toBe(10);
    expect(s.lines.bicycle!.repairing).toBe(true);
    expect(s.lines.bicycle!.progress).toBeCloseTo(0.03, 12);
    expect(s.lines.bicycle!.repairsCompleted).toBe(1);
  });

  it("allows at most 10 taps per second across all lines (AC 5)", () => {
    let s = ok(unlockLine(rich(100), "scooter"));
    const results = [];
    for (let i = 0; i < 11; i++) {
      const r = tapLine(s, i % 2 === 0 ? "bicycle" : "scooter");
      results.push(r.ok ? "ok" : r.reason);
      if (r.ok) s = r.state;
    }
    expect(results.filter((r) => r === "ok")).toHaveLength(10);
    expect(results[10]).toBe("rateLimited");
    s = tick(s, 1);
    expect(tapLine(s, "bicycle").ok).toBe(true);
  });

  it("never accepts more than 10 taps in any 1-second window", () => {
    let s = withLineFields(createInitialState(1), "bicycle", { level: 5, hasMechanic: true, repairing: true });
    const accepted: number[] = [];
    // Try 30 taps per second for 5 seconds, at uneven times.
    for (let i = 0; i < 150; i++) {
      const r = tapLine(s, "bicycle");
      if (r.ok) {
        accepted.push(s.elapsedSeconds);
        s = r.state;
      }
      s = tick(s, i % 3 === 0 ? 0.01 : 0.05);
    }
    for (const t of accepted) {
      expect(accepted.filter((x) => x >= t && x < t + 1).length).toBeLessThanOrEqual(10);
    }
    expect(accepted.length).toBeGreaterThan(40);
  });

  it("rejected taps change nothing", () => {
    const s = deepFreeze({ ...createInitialState(1), recentTapTimes: Array(10).fill(0) });
    expect(tapLine(s, "bicycle")).toEqual({ ok: false, reason: "rateLimited" });
    expect(tapLine(s, "scooter")).toEqual({ ok: false, reason: "locked" });
    expect(tapLine(s, "rocket")).toEqual({ ok: false, reason: "unknownId" });
  });

  it("forgets taps older than the window", () => {
    const s = ok(tapLine({ ...createInitialState(1), elapsedSeconds: 5, recentTapTimes: [1, 2, 4.5] }, "bicycle"));
    expect(s.recentTapTimes).toEqual([4.5, 5]);
  });
});

describe("no mutation (AC 7)", () => {
  it("no action changes a deep-frozen input", () => {
    let base = rich(1e6);
    base = withLineFields(base, "bicycle", { level: 5 });
    const s = deepFreeze(base);
    const before = JSON.stringify(s);
    expect(tapLine(s, "bicycle").ok).toBe(true);
    expect(unlockLine(s, "scooter").ok).toBe(true);
    expect(buyLevels(s, "bicycle", 10).ok).toBe(true);
    expect(hireMechanic(s, "bicycle").ok).toBe(true);
    expect(buyShopItem(s, "proWrench").ok).toBe(true);
    tick(s, 10);
    expect(JSON.stringify(s)).toBe(before);
  });
});
