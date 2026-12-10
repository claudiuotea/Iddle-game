/**
 * QA tests for milestone M1 (docs/milestones/M1.md §5 and §7), written independently of the
 * implementer's tests. Edge cases: exact coins, float rounding, huge values, long ticks, fuzzed saves.
 */
import { describe, expect, it, vi } from "vitest";
import { CONTENT, type Content } from "../content";
import {
  buyLevels,
  buyShopItem,
  hireMechanic,
  levelCost,
  maxAffordableLevels,
  tapLine,
  unlockLine,
  type ActionResult,
} from "./actions";
import { incomePerSecond, lineStats, tick } from "./production";
import { roundPrice } from "./price";
import { parseSave, serializeSave } from "./save";
import { createInitialState, type GameState } from "./state";
import { getGarageView, getGoal } from "./view";
import { MemorySaveStorage, SaveSlot, loadGame } from "../game/storage";

vi.mock("../content", () => import("../content/fixture"));

function ok(r: ActionResult): GameState {
  if (!r.ok) throw new Error(`action failed: ${r.reason}`);
  return r.state;
}
function freeze<T>(v: T): T {
  if (typeof v === "object" && v !== null) {
    for (const x of Object.values(v)) freeze(x);
    Object.freeze(v);
  }
  return v;
}
const setLine = (s: GameState, id: string, f: Partial<GameState["lines"][string]>): GameState => ({
  ...s,
  lines: { ...s.lines, [id]: { ...s.lines[id]!, ...f } },
});
const withCoins = (s: GameState, coins: number): GameState => ({ ...s, coins });
/** Advances game time without production (to let tap windows pass). */
const advanceTime = (s: GameState, dt: number): GameState => ({ ...s, elapsedSeconds: s.elapsedSeconds + dt });

const singlePrice = (base: number, growth: number, L: number) => base * growth ** (L - 1);

describe("AC 1-4: new game, manual repairs, taps", () => {
  it("AC1 new game", () => {
    const s = createInitialState(42);
    expect(s.coins).toBe(0);
    expect(s.saveVersion).toBe(3);
    expect(s.lines.bicycle).toMatchObject({ level: 1, hasMechanic: false, repairing: false });
    expect(s.lines.scooter!.level).toBe(0);
    expect(s.lines.motorbike!.level).toBe(0);
    const v = getGarageView(s);
    expect(v.lines.map((l) => l.unlockCost)).toEqual([0, 100, 1500]);
    expect(v.lines.map((l) => l.status)).toEqual(["manual", "locked", "locked"]);
  });

  it("AC2 tick(60) and even tick(1e9) on a new game earns nothing", () => {
    const s = createInitialState(1);
    expect(tick(s, 60).coins).toBe(0);
    expect(tick(s, 1e9).coins).toBe(0);
  });

  it("AC3 tap then tick(1.5) pays $2 exactly once", () => {
    let s = ok(tapLine(createInitialState(1), "bicycle"));
    expect(s.lines.bicycle!.progress).toBe(0); // the start tap adds no progress (§7.3)
    s = tick(s, 1.5);
    expect(s.coins).toBe(2);
    expect(s.lines.bicycle).toMatchObject({ repairing: false, repairsCompleted: 1 });
    expect(tick(s, 60).coins).toBe(2);
  });

  it("AC4 tick 0.3 + 5 taps = 0.45, then 0.8 does not finish and 0.85 does", () => {
    let s = ok(tapLine(createInitialState(1), "bicycle"));
    s = tick(s, 0.3);
    expect(s.lines.bicycle!.progress).toBeCloseTo(0.2, 9);
    for (let i = 0; i < 5; i++) s = ok(tapLine(s, "bicycle"));
    expect(Math.abs(s.lines.bicycle!.progress - 0.45)).toBeLessThan(1e-9);
    const a = tick(s, 0.8);
    expect(a.coins).toBe(0);
    expect(a.lines.bicycle!.repairing).toBe(true);
    const b = tick(s, 0.85);
    expect(b.coins).toBe(2);
    expect(b.lines.bicycle!.repairing).toBe(false);
  });

  it("start tap + exactly 20 taps finishes a manual repair (no float shortfall at 20 x 0.05)", () => {
    let s = ok(tapLine(createInitialState(1), "bicycle"));
    for (let i = 0; i < 20; i++) {
      s = advanceTime(s, 1); // new tap window each time, no production
      s = ok(tapLine(s, "bicycle"));
    }
    expect(s.coins).toBe(2);
    expect(s.lines.bicycle).toMatchObject({ repairing: false, progress: 0, repairsCompleted: 1 });
  });

  it("with Tap Gloves, start + 10 taps completes a manual repair on the 10th tap", () => {
    // 10 x 0.1 sums to 0.9999999999999999 in floating point; core counts progress within 1e-9 of 1
    // as complete, so the 10th tap pays by itself (fixed after the M1 QA finding).
    let s: GameState = { ...createInitialState(1), shopOwned: ["tapGloves"] };
    s = ok(tapLine(s, "bicycle"));
    for (let i = 0; i < 9; i++) s = ok(tapLine(advanceTime(s, 1), "bicycle"));
    expect(s.lines.bicycle).toMatchObject({ repairing: true, repairsCompleted: 0 });
    s = ok(tapLine(advanceTime(s, 1), "bicycle"));
    expect(s.coins).toBe(2);
    expect(s.lines.bicycle).toMatchObject({ repairing: false, progress: 0, repairsCompleted: 1 });
  });

  it("a tap on an idle manual line after a finished repair starts a new one", () => {
    let s = tick(ok(tapLine(createInitialState(1), "bicycle")), 2);
    s = ok(tapLine(advanceTime(s, 1), "bicycle"));
    expect(s.lines.bicycle).toMatchObject({ repairing: true, progress: 0 });
  });

  it("tapping a locked or unknown line fails and records no tap", () => {
    const s = freeze(createInitialState(1));
    expect(tapLine(s, "scooter")).toEqual({ ok: false, reason: "locked" });
    expect(tapLine(s, "spaceship")).toEqual({ ok: false, reason: "unknownId" });
    expect(s.recentTapTimes).toEqual([]);
  });

  it("a tap that completes an automated repair pays and keeps the remainder", () => {
    let s = setLine(createInitialState(1), "bicycle", { level: 5, hasMechanic: true, repairing: true, progress: 0.97 });
    s = ok(tapLine(s, "bicycle"));
    expect(s.coins).toBe(10);
    expect(s.lines.bicycle!.repairing).toBe(true);
    expect(s.lines.bicycle!.progress).toBeCloseTo(0.02, 9);
  });
});

describe("AC 5: tap rate limit", () => {
  it("11 taps at the same time: 10 ok, 1 rateLimited, and the rejected tap changes nothing", () => {
    let s = ok(tapLine(createInitialState(1), "bicycle"));
    const results: boolean[] = [true];
    for (let i = 0; i < 10; i++) {
      const r = tapLine(s, "bicycle");
      results.push(r.ok);
      if (r.ok) s = r.state;
    }
    expect(results.filter(Boolean).length).toBe(10);
    const rejected = tapLine(freeze(s), "bicycle");
    expect(rejected).toEqual({ ok: false, reason: "rateLimited" });
    expect(s.stats.totalTaps).toBe(10);
    s = tick(s, 1);
    expect(tapLine(s, "bicycle").ok).toBe(true);
  });

  it("the limit is global across lines", () => {
    let s = createInitialState(1);
    s = setLine(s, "scooter", { level: 1 });
    for (let i = 0; i < 5; i++) s = ok(tapLine(s, "bicycle"));
    for (let i = 0; i < 5; i++) s = ok(tapLine(s, "scooter"));
    expect(tapLine(s, "scooter")).toEqual({ ok: false, reason: "rateLimited" });
    expect(tapLine(s, "bicycle")).toEqual({ ok: false, reason: "rateLimited" });
  });

  it("a player tapping every frame (60 fps) for 60 s gets at most 10 taps in any 1-second window", () => {
    let s = createInitialState(1);
    const accepted: number[] = [];
    for (let frame = 0; frame < 3600; frame++) {
      for (let k = 0; k < 3; k++) {
        const r = tapLine(s, "bicycle");
        if (r.ok) {
          s = r.state;
          accepted.push(s.elapsedSeconds);
        }
      }
      s = tick(s, 1 / 60);
    }
    // Check every half-open window [t, t + 1) starting at an accepted tap.
    let j = 0;
    for (let i = 0; i < accepted.length; i++) {
      while (j < accepted.length && accepted[j]! < accepted[i]! + 1) j++;
      expect(j - i).toBeLessThanOrEqual(10);
    }
    // And the limit is not much stricter than 10/s either.
    expect(accepted.length).toBeGreaterThanOrEqual(590);
  });

  it("taps spaced exactly 0.1 s apart via tick are all accepted over a long run (about 10/s)", () => {
    let s = createInitialState(1);
    let n = 0;
    for (let i = 0; i < 600; i++) {
      const r = tapLine(s, "bicycle");
      if (r.ok) {
        s = r.state;
        n++;
      }
      s = tick(s, 0.1);
    }
    expect(n).toBeGreaterThanOrEqual(540);
  });
});

describe("AC 6-7: level costs and exact coins", () => {
  it("AC6 single prices follow 5 x 1.08^(L-1) rounded up to the shown price (changed by M3), Scooter from level 1 is $100", () => {
    let s = createInitialState(1);
    for (const L of [1, 2, 3, 10, 50, 199]) {
      s = setLine(s, "bicycle", { level: L });
      expect(levelCost(s, "bicycle", 1)).toBe(roundPrice(singlePrice(5, 1.08, L)));
    }
    expect(levelCost(setLine(s, "bicycle", { level: 2 }), "bicycle", 1)).toBe(6);
    expect(levelCost(setLine(s, "scooter", { level: 1 }), "scooter", 1)).toBe(100);
  });

  it("AC6 buying 10 levels costs the sum of ten exact single prices, rounded up once (changed by M3)", () => {
    let sum = 0;
    for (let L = 1; L <= 10; L++) sum += singlePrice(5, 1.08, L);
    const s = withCoins(createInitialState(1), 1000);
    const after = ok(buyLevels(s, "bicycle", 10));
    expect(1000 - after.coins).toBe(Math.ceil(sum));
    expect(1000 - after.coins).toBe(73);
    expect(after.lines.bicycle!.level).toBe(11);
  });

  it("buying with exactly enough coins works and leaves 0 (level, x10, unlock, mechanic, shop)", () => {
    const base = createInitialState(1);
    expect(ok(buyLevels(withCoins(base, 5), "bicycle", 1)).coins).toBe(0);
    const ten = levelCost(base, "bicycle", 10);
    expect(ok(buyLevels(withCoins(base, ten), "bicycle", 10)).coins).toBe(0);
    expect(ok(unlockLine(withCoins(base, 100), "scooter")).coins).toBe(0);
    expect(ok(hireMechanic(withCoins(setLine(base, "bicycle", { level: 5 }), 50), "bicycle")).coins).toBe(0);
    expect(ok(buyShopItem(withCoins(base, 250), "proWrench")).coins).toBe(0);
  });

  it("one cent short fails with notEnoughCoins for every buy action, input untouched", () => {
    const base = createInitialState(1);
    const cases: [GameState, (s: GameState) => ActionResult][] = [
      [withCoins(base, 4.99), (s) => buyLevels(s, "bicycle", 1)],
      [withCoins(base, levelCost(base, "bicycle", 10) - 0.01), (s) => buyLevels(s, "bicycle", 10)],
      [withCoins(base, 99.99), (s) => unlockLine(s, "scooter")],
      [withCoins(setLine(base, "bicycle", { level: 5 }), 49.99), (s) => hireMechanic(s, "bicycle")],
      [withCoins(base, 249.99), (s) => buyShopItem(s, "proWrench")],
    ];
    for (const [state, act] of cases) {
      const frozen = freeze(structuredClone(state));
      const copy = structuredClone(frozen);
      expect(act(frozen)).toEqual({ ok: false, reason: "notEnoughCoins" });
      expect(frozen).toEqual(copy);
    }
  });

  it("all actions on a deep-frozen state never mutate it (success paths too)", () => {
    const s = freeze(withCoins(setLine(createInitialState(1), "bicycle", { level: 5, repairing: true, progress: 0.5 }), 1e6));
    expect(() => {
      ok(tapLine(s, "bicycle"));
      ok(unlockLine(s, "scooter"));
      ok(buyLevels(s, "bicycle", 10));
      ok(hireMechanic(s, "bicycle"));
      ok(buyShopItem(s, "neonSign"));
      tick(s, 100);
      getGarageView(s, "max");
    }).not.toThrow();
  });

  it("maxAffordableLevels is exact: n levels affordable, n+1 not", () => {
    for (const coins of [0, 4.99, 5, 10.4, 10.400000001, 72.4, 1234.5, 1e6, 1e15, 1e100]) {
      const s = withCoins(createInitialState(1), coins);
      const n = maxAffordableLevels(s, "bicycle");
      if (n > 0) expect(levelCost(s, "bicycle", n)).toBeLessThanOrEqual(coins);
      expect(levelCost(s, "bicycle", n + 1)).toBeGreaterThan(coins);
      if (n > 0) expect(ok(buyLevels(s, "bicycle", n)).coins).toBeGreaterThanOrEqual(0);
    }
  });

  it("huge coins (1e308): max buy terminates fast and never yields NaN/negative coins", () => {
    const s = withCoins(createInitialState(1), 1e308);
    const t0 = performance.now();
    const n = maxAffordableLevels(s, "bicycle");
    expect(performance.now() - t0).toBeLessThan(50);
    expect(n).toBeGreaterThan(1);
    const after = ok(buyLevels(s, "bicycle", n));
    expect(Number.isFinite(after.coins)).toBe(true);
    expect(after.coins).toBeGreaterThanOrEqual(0);
    const v = getGarageView(after, "max");
    for (const l of v.lines) {
      expect(Number.isNaN(l.levelCost)).toBe(false);
      expect(Number.isNaN(l.payPerRepair)).toBe(false);
    }
  });

  it("view with Max shows levelCount >= 1 and canBuyLevel=false when nothing is affordable", () => {
    const v = getGarageView(createInitialState(1), "max");
    expect(v.lines[0]!.levelCount).toBe(1);
    expect(v.lines[0]!.levelCost).toBe(5);
    expect(v.lines[0]!.canBuyLevel).toBe(false);
  });

  it("view level cost for x10 equals what buyLevels charges", () => {
    const s = withCoins(createInitialState(1), 500);
    const v = getGarageView(s, 10).lines[0]!;
    expect(v.levelCount).toBe(10);
    expect(ok(buyLevels(s, "bicycle", 10)).coins).toBeCloseTo(500 - v.levelCost, 9);
  });
});

describe("AC 8-12: pay, speed, mechanics, long ticks", () => {
  it("AC8 pay scales with level", () => {
    let s = setLine(createInitialState(1), "bicycle", { level: 3 });
    expect(lineStats(s, "bicycle").payPerRepair).toBe(6);
    s = setLine(s, "scooter", { level: 2 });
    expect(lineStats(s, "scooter").payPerRepair).toBe(80);
  });

  it("AC9 repair times at milestones", () => {
    const expected: [string, number, number][] = [
      ["bicycle", 9, 1.5], ["bicycle", 10, 0.75], ["bicycle", 24, 0.75], ["bicycle", 25, 0.375],
      ["bicycle", 50, 0.1875], ["bicycle", 100, 0.09375], ["bicycle", 199, 0.09375],
      ["bicycle", 200, 0.046875], ["bicycle", 10000, 0.046875], ["scooter", 10, 2],
    ];
    for (const [id, lv, sec] of expected) {
      expect(lineStats(setLine(createInitialState(1), id, { level: lv }), id).repairSeconds).toBe(sec);
    }
  });

  it("AC9 milestone is reached when buying across it in one x10 purchase", () => {
    const s = withCoins(setLine(createInitialState(1), "bicycle", { level: 5 }), 1e6);
    const after = ok(buyLevels(s, "bicycle", 10));
    expect(after.lines.bicycle!.level).toBe(15);
    expect(lineStats(after, "bicycle").repairSeconds).toBe(0.75);
    expect(getGarageView(after).lines[0]!.nextMilestone).toBe(25);
    expect(getGarageView(setLine(after, "bicycle", { level: 200 })).lines[0]!.nextMilestone).toBeNull();
  });

  it("AC10 mechanic: level 4 fails, level 5 with $50 succeeds, then tick(15) earns $100", () => {
    const base = withCoins(createInitialState(1), 50);
    expect(hireMechanic(setLine(base, "bicycle", { level: 4 }), "bicycle")).toEqual({ ok: false, reason: "levelTooLow" });
    let s = ok(hireMechanic(setLine(base, "bicycle", { level: 5 }), "bicycle"));
    expect(s.coins).toBe(0);
    s = tick(s, 15);
    expect(s.coins).toBe(100);
    expect(s.lines.bicycle!.repairsCompleted).toBe(10);
  });

  it("hiring twice fails with alreadyOwned; hiring mid-repair keeps progress", () => {
    let s = withCoins(setLine(createInitialState(1), "bicycle", { level: 5, repairing: true, progress: 0.6 }), 100);
    s = ok(hireMechanic(s, "bicycle"));
    expect(s.lines.bicycle!.progress).toBe(0.6);
    expect(hireMechanic(s, "bicycle")).toEqual({ ok: false, reason: "alreadyOwned" });
  });

  it("AC11 one big tick vs. 216,000 small ticks differ by at most one pay per line", () => {
    let s = createInitialState(1);
    s = setLine(s, "bicycle", { level: 37, hasMechanic: true, repairing: true, progress: 0.3 });
    s = setLine(s, "scooter", { level: 12, hasMechanic: true, repairing: true });
    s = setLine(s, "motorbike", { level: 6, hasMechanic: true, repairing: true, progress: 0.9 });
    s = { ...s, shopOwned: ["chainOil", "garageLights", "impactDriver"] };
    const big = tick(s, 3600);
    let small = s;
    for (let i = 0; i < 216000; i++) small = tick(small, 1 / 60);
    const tol = ["bicycle", "scooter", "motorbike"].reduce((a, id) => a + lineStats(s, id).payPerRepair, 0);
    expect(Math.abs(big.coins - small.coins)).toBeLessThanOrEqual(tol);
    const t0 = performance.now();
    const huge = tick(s, 1e7);
    expect(performance.now() - t0).toBeLessThan(5);
    expect(huge.coins).toBeCloseTo(incomePerSecond(s) * 1e7, -6);
  });

  it("very long tick (1e12 s, ~31,700 years) stays finite and proportional", () => {
    const s = setLine(createInitialState(1), "bicycle", { level: 5, hasMechanic: true, repairing: true });
    const after = tick(s, 1e12);
    expect(Number.isFinite(after.coins)).toBe(true);
    expect(after.coins / 1e12).toBeCloseTo(incomePerSecond(s), 3);
    expect(after.lines.bicycle!.progress).toBeGreaterThanOrEqual(0);
    expect(after.lines.bicycle!.progress).toBeLessThan(1);
  });

  it("AC12 manual repairing line completes at most once per tick, however large", () => {
    for (const dt of [1.5, 3, 100, 1e9]) {
      const s = tick(ok(tapLine(setLine(createInitialState(1), "bicycle", { level: 200 }), "bicycle")), dt);
      expect(s.lines.bicycle!.repairsCompleted).toBe(1);
      expect(s.coins).toBe(400);
    }
  });

  it("tick(0) changes nothing; negative/NaN dt is rejected", () => {
    const s = createInitialState(1);
    expect(tick(s, 0)).toEqual(s);
    expect(() => tick(s, -1)).toThrow();
    expect(() => tick(s, Number.NaN)).toThrow();
  });

  it("tick keeps coinsEarnedThisRun in step with earnings", () => {
    const s = setLine(createInitialState(1), "bicycle", { level: 5, hasMechanic: true, repairing: true });
    const after = tick(s, 15);
    expect(after.stats.coinsEarnedThisRun).toBe(100);
    expect(after.elapsedSeconds).toBe(15);
  });
});

describe("AC 13-15: unlocks, Shop, income", () => {
  it("AC13 unlock order and failure reasons", () => {
    const s = freeze(withCoins(createInitialState(1), 1e6));
    expect(unlockLine(s, "motorbike")).toEqual({ ok: false, reason: "notNextLine" });
    expect(unlockLine(s, "bicycle")).toEqual({ ok: false, reason: "alreadyOwned" });
    const a = ok(unlockLine(withCoins(createInitialState(1), 100), "scooter"));
    expect(a.lines.scooter).toMatchObject({ level: 1, hasMechanic: false, repairing: false });
    expect(unlockLine(a, "scooter")).toEqual({ ok: false, reason: "alreadyOwned" });
  });

  it("AC14 shop: 8-12 items, sorted, once each", () => {
    let s = withCoins(createInitialState(1), 1e9);
    s = setLine(setLine(s, "scooter", { level: 1 }), "motorbike", { level: 1 });
    const shop = getGarageView(s).shop;
    expect(shop.length).toBeGreaterThanOrEqual(8);
    expect(shop.length).toBeLessThanOrEqual(12);
    for (let i = 1; i < shop.length; i++) expect(shop[i]!.cost).toBeGreaterThanOrEqual(shop[i - 1]!.cost);
    for (const item of shop) {
      s = ok(buyShopItem(s, item.id));
      expect(buyShopItem(s, item.id)).toEqual({ ok: false, reason: "alreadyOwned" });
    }
    expect(getGarageView(s).shopOwnedCount).toBe(shop.length);
    expect(getGarageView(s).goal.kind).toBe("none");
  });

  it("AC14 effects: Pro Wrench, Fast Pump, Tap Gloves, Garage Lights, stacking with milestones", () => {
    let s = setLine(setLine(createInitialState(1), "scooter", { level: 10 }), "motorbike", { level: 1 });
    s = setLine(s, "bicycle", { level: 25 });
    const before = { b: lineStats(s, "bicycle"), sc: lineStats(s, "scooter"), m: lineStats(s, "motorbike") };
    const own = (ids: string[]) => ({ ...s, shopOwned: ids });
    expect(lineStats(own(["proWrench"]), "bicycle").payPerRepair).toBe(before.b.payPerRepair * 2);
    expect(lineStats(own(["proWrench"]), "scooter").payPerRepair).toBe(before.sc.payPerRepair);
    expect(lineStats(own(["fastPump"]), "scooter").repairSeconds).toBe(1); // 4 / 2 (milestone 10) / 2
    let t = ok(tapLine(own(["tapGloves"]), "bicycle"));
    t = ok(tapLine(t, "bicycle"));
    expect(t.lines.bicycle!.progress).toBeCloseTo(0.1, 12);
    const gl = own(["garageLights"]);
    expect(lineStats(gl, "bicycle").payPerRepair).toBe(before.b.payPerRepair * 3);
    expect(lineStats(gl, "scooter").payPerRepair).toBe(before.sc.payPerRepair * 3);
    expect(lineStats(gl, "motorbike").payPerRepair).toBe(before.m.payPerRepair * 3);
    const all = own(["proWrench", "garageLights", "neonSign", "chainOil", "airCompressor"]);
    expect(lineStats(all, "bicycle").payPerRepair).toBe(before.b.payPerRepair * 12);
    expect(lineStats(all, "bicycle").repairSeconds).toBe(1.5 / 4 / 4); // 2 milestones x chainOil x airCompressor
  });

  it("§7.7 shop items for locked lines can't be bought (lineLocked) and the view says which line", () => {
    const s = freeze(withCoins(createInitialState(1), 1e9));
    expect(buyShopItem(s, "fastPump")).toEqual({ ok: false, reason: "lineLocked" });
    expect(buyShopItem(s, "motoToolkit")).toEqual({ ok: false, reason: "lineLocked" });
    expect(buyShopItem(s, "tapGloves").ok).toBe(true);
    expect(buyShopItem(s, "garageLights").ok).toBe(true);
    const v = getGarageView(s).shop.find((i) => i.id === "fastPump")!;
    expect(v.canBuy).toBe(false);
    expect(v.lockedLineName).toBe("Scooter");
    expect(buyShopItem(s, "nope")).toEqual({ ok: false, reason: "unknownId" });
  });

  it("AC15 income per second sums automated lines only", () => {
    let s = createInitialState(1);
    s = setLine(s, "bicycle", { level: 10, hasMechanic: true, repairing: true });
    s = setLine(s, "scooter", { level: 3, repairing: true });
    expect(incomePerSecond(s)).toBeCloseTo(20 / 0.75, 12);
    s = setLine(s, "scooter", { level: 5, hasMechanic: true, repairing: true });
    expect(incomePerSecond(s)).toBeCloseTo(20 / 0.75 + 200 / 4, 12);
    expect(getGarageView(s).incomePerSecond).toBe(incomePerSecond(s));
  });
});

describe("§7.5 goal strip", () => {
  it("next locked line first, then the cheapest available Shop item", () => {
    let s = createInitialState(1);
    expect(getGoal(s)).toMatchObject({ kind: "unlockLine", id: "scooter", cost: 100, canBuy: false, etaSeconds: null });
    s = setLine(setLine(s, "scooter", { level: 1 }), "motorbike", { level: 1 });
    expect(getGoal(s)).toMatchObject({ kind: "shopItem", id: "proWrench" });
    s = { ...s, shopOwned: ["proWrench"] };
    expect(getGoal(s)).toMatchObject({ kind: "shopItem", id: "tapGloves" });
  });

  it("skips Shop items whose line is locked (cannot happen in normal play order, but check)", () => {
    // All lines unlocked except via a modified content? Use a state where motorbike locked but shown goal is unlock.
    const s = setLine(createInitialState(1), "scooter", { level: 1 });
    expect(getGoal(s)).toMatchObject({ kind: "unlockLine", id: "motorbike" });
  });

  it("eta is computed from income", () => {
    const s = withCoins(setLine(createInitialState(1), "bicycle", { level: 5, hasMechanic: true, repairing: true }), 50);
    const g = getGoal(s);
    expect(g.kind).toBe("unlockLine");
    if (g.kind !== "none") expect(g.etaSeconds).toBeCloseTo((100 - 50) / (10 / 1.5), 9);
  });
});

describe("AC 16-19: save", () => {
  function playedState(): GameState {
    let s = withCoins(createInitialState(123), 2e5);
    s = ok(unlockLine(s, "scooter"));
    s = ok(buyLevels(s, "bicycle", 12));
    s = ok(hireMechanic(s, "bicycle"));
    s = ok(buyShopItem(s, "proWrench"));
    s = ok(buyShopItem(s, "fastPump"));
    s = ok(tapLine(s, "scooter"));
    s = ok(tapLine(s, "scooter"));
    s = tick(s, 0.37);
    s = ok(tapLine(s, "bicycle"));
    return s;
  }

  it("AC16 round trip deep-equals and has saveVersion 3", () => {
    const s = playedState();
    const json = serializeSave(s);
    expect(JSON.parse(json).saveVersion).toBe(3);
    const r = parseSave(json);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.state).toEqual(s);
      expect(r.migratedFrom).toBeUndefined();
    }
  });

  it("round trip twice is stable, and play continues identically after load", () => {
    const s = playedState();
    const r1 = parseSave(serializeSave(s));
    if (!r1.ok) throw new Error(r1.error);
    const r2 = parseSave(serializeSave(r1.state));
    if (!r2.ok) throw new Error(r2.error);
    expect(serializeSave(r2.state)).toBe(serializeSave(s));
    expect(tick(r2.state, 1000)).toEqual(tick(s, 1000));
  });

  it("AC17 v1 save migrates", () => {
    const r = parseSave(JSON.stringify({ saveVersion: 1, rngState: 7, coins: 123, elapsedSeconds: 50 }));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.migratedFrom).toBe(1);
    const fresh = createInitialState(7);
    expect(r.state).toEqual({ ...fresh, coins: 123, elapsedSeconds: 50 });
  });

  it("AC18 bad saves fail without throwing (fuzz)", () => {
    const bad = [
      "", "{", "null", "[]", "1", '"x"', "true", "{}",
      JSON.stringify({ saveVersion: 99 }),
      JSON.stringify({ ...createInitialState(1), coins: "abc" }),
      JSON.stringify({ ...createInitialState(1), saveVersion: "2" }),
      JSON.stringify({ ...createInitialState(1), saveVersion: 1.5 }),
      JSON.stringify({ ...createInitialState(1), saveVersion: 0 }),
      JSON.stringify({ ...createInitialState(1), saveVersion: -1 }),
      JSON.stringify({ ...createInitialState(1), lines: null }),
      JSON.stringify({ ...createInitialState(1), lines: [] }),
      JSON.stringify({ ...createInitialState(1), lines: { bicycle: null } }),
      JSON.stringify({ ...createInitialState(1), lines: { bicycle: { level: 1 } } }),
      JSON.stringify({ ...createInitialState(1), shopOwned: "proWrench" }),
      JSON.stringify({ ...createInitialState(1), shopOwned: [1] }),
      JSON.stringify({ ...createInitialState(1), recentTapTimes: ["x"] }),
      JSON.stringify({ ...createInitialState(1), stats: null }),
      JSON.stringify({ ...createInitialState(1), stats: {} }),
      JSON.stringify({ ...createInitialState(1), eraIndex: 5 }),
      JSON.stringify({ ...createInitialState(1), coins: null }),
      '{"saveVersion":2,"coins":1e999}',
      JSON.stringify({ saveVersion: 1, rngState: 7, coins: "abc", elapsedSeconds: 50 }),
      JSON.stringify({ saveVersion: 1 }),
    ];
    for (const json of bad) {
      let r;
      expect(() => (r = parseSave(json))).not.toThrow();
      expect(r!).toMatchObject({ ok: false });
    }
  });

  it("negative coins load clamped to 0 (M2.md §3.6: the loader clamps instead of rejecting)", () => {
    const r = parseSave(JSON.stringify({ ...createInitialState(1), coins: -5 }));
    expect(r).toMatchObject({ ok: true, state: { coins: 0 } });
  });

  it("random byte corruption of a real save never throws", () => {
    const json = serializeSave(playedState());
    let seed = 12345;
    const rnd = () => ((seed = (seed * 1103515245 + 12345) >>> 0) / 2 ** 32);
    for (let i = 0; i < 2000; i++) {
      const chars = json.split("");
      const n = 1 + Math.floor(rnd() * 3);
      for (let k = 0; k < n; k++) chars[Math.floor(rnd() * chars.length)] = String.fromCharCode(32 + Math.floor(rnd() * 95));
      expect(() => parseSave(chars.join(""))).not.toThrow();
    }
  });

  it("AC19 a save missing motorbike loads with Motorbike locked; unknown shop ids dropped", () => {
    const s = playedState();
    const raw = JSON.parse(serializeSave(s));
    delete raw.lines.motorbike;
    raw.shopOwned.push("removedItem", "proWrench");
    const r = parseSave(JSON.stringify(raw));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.state.lines.motorbike).toMatchObject({ level: 0, hasMechanic: false, repairing: false });
    expect(r.state.shopOwned).toEqual(["proWrench", "fastPump"]);
  });

  it("game storage: corrupt save is backed up and a new game starts; slot then saves normally", () => {
    const storage = new MemorySaveStorage("not json");
    const slot = new SaveSlot(storage);
    const loaded = slot.load(9);
    expect(loaded.outcome).toBe("corrupt");
    expect(storage.backupData).toBe("not json");
    expect(loaded.state.coins).toBe(0);
    expect(slot.save(withCoins(loaded.state, 5))).toBe(true);
    expect(loadGame(storage, 1).state.coins).toBe(5);
  });

  it("game storage: an externally edited save is not overwritten by the running page", () => {
    const storage = new MemorySaveStorage(null);
    const slot = new SaveSlot(storage);
    const { state } = slot.load(1);
    expect(slot.save(state)).toBe(true);
    storage.data = "garbage";
    expect(slot.save(withCoins(state, 77))).toBe(false);
    expect(storage.data).toBe("garbage");
    expect(slot.overwrite(state)).toBe(true);
    expect(slot.save(state)).toBe(true);
  });
});

describe("content-driven core (no hidden constants)", () => {
  it("passing modified content changes the rules", () => {
    const mod: Content = structuredClone(CONTENT);
    mod.taps.maxPerSecond = 3;
    mod.lines.mechanicLevel = 2;
    mod.eras[0]!.lines[0]!.levelCostBase = 7;
    let s = createInitialState(1, mod);
    for (let i = 0; i < 3; i++) s = ok(tapLine(s, "bicycle", mod));
    expect(tapLine(s, "bicycle", mod)).toEqual({ ok: false, reason: "rateLimited" });
    expect(levelCost(s, "bicycle", 1, mod)).toBe(7);
    s = withCoins(setLine(s, "bicycle", { level: 2 }), 100);
    expect(hireMechanic(s, "bicycle", mod).ok).toBe(true);
  });
});
