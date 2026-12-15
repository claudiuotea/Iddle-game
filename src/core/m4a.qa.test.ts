/**
 * Independent checks of M4a (docs/milestones/M4a.md §8) on the live content. The expected values are worked out here from
 * the approved rules (§12), not taken from the code under test.
 */
import { describe, expect, it } from "vitest";
import { CONTENT } from "../content";
import { formatMoney } from "../game/format";
import { buyLevels, eraGoalCost, hireMechanic, levelCost, mechanicCost, shopItemCost, tapLine, unlockCost } from "./actions";
import { toAnalytics } from "./analytics";
import { buyDepositCap, collectDeposit, depositCapCost } from "./deposit";
import { changeEra, previewEraChange } from "./eraChange";
import { creditAway, noteWallClock, returnFromAway } from "./offline";
import { roundPrice } from "./price";
import { incomePerSecond, lineStats, tick } from "./production";
import { purchaseOptions } from "./purchases";
import { createRng } from "./rng";
import { parseSave, serializeSave } from "./save";
import { createInitialState, freshLines, type GameState } from "./state";
import { deepFreeze, ok, withLineFields } from "./testing";
import { getGarageView } from "./view";

const ERAS = CONTENT.eras.map((e, i) => ({ i, id: e.id }));
const GALAXY = 5;
/** The approved goal prices and what may move along out of each era: 1% of its goal, out of Galaxy 1% of the Orbit goal. */
const GOALS = [15e6, 2.5e12, 8.5e19, 3e26, 9.8e33, 4.4e41];
const CARRY = [150e3, 25e9, 85e16, 3e24, 9.8e31, 9.8e31];
const HOUR = 3600;

const inEra = (eraIndex: number, fields: Partial<GameState> = {}): GameState =>
  deepFreeze({ ...createInitialState(7), eraIndex, lines: freshLines(eraIndex), ...fields });

/** Every line of the era automated at this level. */
function running(eraIndex: number, level: number, fields: Partial<GameState> = {}): GameState {
  let s = inEra(eraIndex, fields);
  for (const { id } of CONTENT.eras[eraIndex]!.lines) s = withLineFields(s, id, { level, hasMechanic: true, repairing: true });
  return deepFreeze(s);
}

const goalOf = (eraIndex: number, lastEraRuns: number) => GOALS[eraIndex]! * (eraIndex === GALAXY ? 1 + 0.15 * lastEraRuns : 1);
const close = (a: number, b: number) => Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(b));

describe("era change against an independent calculation", () => {
  it("holds in every era and in repeated Galaxy runs, for random money (AC 3-6, 8)", () => {
    const rng = createRng(4711);
    for (let n = 0; n < 3000; n++) {
      const eraIndex = n % 6;
      const lastEraRuns = eraIndex === GALAXY ? rng.int(0, 400) : 0;
      const s0 = inEra(eraIndex, { lastEraRuns });
      const cost = eraGoalCost(s0);
      // 3 digits, rounded up.
      expect(cost / goalOf(eraIndex, lastEraRuns)).toBeGreaterThanOrEqual(1 - 1e-12);
      expect(cost / goalOf(eraIndex, lastEraRuns)).toBeLessThan(1.01);

      const coins = cost * 10 ** (rng.next() * 2.5);
      const amount = rng.next() < 0.3 ? 0 : cost * 10 ** (rng.next() * 4 - 3);
      const run = cost * 10 ** (rng.next() * 4 - 1);
      const owned = rng.int(0, 500);
      const s = deepFreeze({
        ...s0,
        coins,
        blueprints: owned,
        stats: { coinsEarnedThisRun: run, totalTaps: 3 },
        deposit: { amount, filledSeconds: amount > 0 ? 60 : 0, capLevel: 2 },
      });
      const expected = Math.floor(5 * Math.sqrt(Math.max(1, (run + amount) / cost)));
      const blueprints = eraIndex === GALAXY ? expected : Math.min(10, expected);
      const left = coins + amount - cost;

      const r = changeEra(s);
      if (!r.ok) throw new Error(r.reason);
      expect(r.state.blueprints).toBe(owned + blueprints);
      expect(close(r.state.coins, Math.min(left, CARRY[eraIndex]!))).toBe(true);
      expect(r.state.eraIndex).toBe(Math.min(GALAXY, eraIndex + 1));
      expect(r.state.lastEraRuns).toBe(eraIndex === GALAXY ? lastEraRuns + 1 : 0);
      const e = r.events[0]!;
      if (e.type !== "eraChanged") throw new Error(e.type);
      // Nothing appears and nothing vanishes: what was there = price + moved + left behind.
      expect(close(e.cost + e.carried + e.leftBehind, coins + amount)).toBe(true);
      const p = previewEraChange(s);
      expect([p.canChange, p.cost, p.blueprintsAfter, p.carried]).toEqual([true, e.cost, r.state.blueprints, r.state.coins]);
    }
  });

  it.each(ERAS)("$id: exactly the money for one more Blueprint gives it, a little less doesn't", ({ i }) => {
    for (const lastEraRuns of i === GALAXY ? [0, 1, 7, 59] : [0]) {
      const cost = eraGoalCost({ eraIndex: i, lastEraRuns });
      for (let n = 6; n <= (i === GALAXY ? 60 : 10); n++) {
        const earned = (cost * n * n) / 25;
        const gained = (coinsEarnedThisRun: number) => previewEraChange(inEra(i, { lastEraRuns, stats: { coinsEarnedThisRun, totalTaps: 0 } })).blueprints;
        expect(gained(earned)).toBe(n);
        expect(gained(earned * (1 - 1e-6))).toBe(n - 1);
      }
    }
  });

  it("100 Galaxy runs in a row: the goal rises in a straight line, everything else starts the same, every save loads", () => {
    let s: GameState = inEra(GALAXY, { blueprints: 30, coins: CARRY[4]! });
    const prices = (x: GameState) => purchaseOptions({ ...x, coins: 0 }).map((o) => o.cost);
    const first = prices(s);
    let total = 30;
    for (let run = 1; run <= 100; run++) {
      expect(close(eraGoalCost(s), roundPrice(4.4e41 * (1 + 0.15 * (run - 1))))).toBe(true);
      expect(getGarageView(s).goal.kind).toBe("unlockLine");
      const cost = eraGoalCost(s);
      expect(changeEra({ ...s, coins: cost * (1 - 1e-12) }).ok).toBe(false);
      s = ok(changeEra({ ...s, coins: cost, stats: { ...s.stats, coinsEarnedThisRun: cost * 1.5 } }));
      total += 6; // floor(5 × sqrt(1.5))
      expect(s).toMatchObject({ eraIndex: GALAXY, lastEraRuns: run, blueprints: total, coins: 0 });
      expect(prices(s)).toEqual(first);
      expect(parseSave(serializeSave(s))).toEqual({ ok: true, state: s });
    }
    expect(getGarageView(s).era).toMatchObject({ index: GALAXY, run: 101 });
  });

  it("stays finite and honest at the money limit", () => {
    for (const { i } of ERAS) {
      const max = CONTENT.saveLimits.maxCoins;
      const s = inEra(i, {
        coins: max,
        blueprints: 1e6,
        lastEraRuns: i === GALAXY ? Number.MAX_SAFE_INTEGER - 1 : 0,
        stats: { coinsEarnedThisRun: max, totalTaps: 0 },
        deposit: { amount: max, filledSeconds: 1, capLevel: 5 },
      });
      const p = previewEraChange(s);
      const after = ok(changeEra(s));
      expect(after.coins).toBe(p.carried);
      expect(after.blueprints).toBe(1e6);
      expect(after.coins).toBe(CARRY[i]);
      expect(parseSave(serializeSave(after))).toEqual({ ok: true, state: after });
    }
  });
});

describe("time away and the era change", () => {
  it("money earned before the move never arrives after it, and a new era without a mechanic earns nothing away", () => {
    const t0 = 1_700_000_000_000;
    let s = noteWallClock(running(0, 60, { coins: 20e6 }), t0);
    s = ok(changeEra(s));
    const back = returnFromAway(s, t0 + 8 * HOUR * 1000);
    expect(back.report.earned).toBe(0);
    expect(back.state.deposit).toEqual({ amount: 0, filledSeconds: 0, capLevel: 0 });
    expect(back.state.coins).toBe(s.coins);
  });

  it("a full deposit doesn't shorten the first absence in the new era", () => {
    const full = creditAway(running(1, 50, { coins: 3e12 }), 24 * HOUR).state;
    expect(full.deposit.filledSeconds).toBe(2 * HOUR);
    const moved = withLineFields(ok(changeEra(full)), "bus", { level: 5, hasMechanic: true, repairing: true });
    const { creditedSeconds, earned } = creditAway(moved, 24 * HOUR);
    expect(creditedSeconds).toBe(2 * HOUR);
    expect(earned / (incomePerSecond(moved) * 2 * HOUR)).toBeCloseTo(1, 2);
  });

  it("an absence of years before the move gives at most the cap, and the promise still holds", () => {
    const t0 = 1_700_000_000_000;
    const s = noteWallClock(running(4, 150, { deposit: { amount: 0, filledSeconds: 0, capLevel: 5 } }), t0);
    // M6b: without raids on the player (they are checked with M6b's criteria).
    const noRaids = { ...CONTENT, defense: { ...CONTENT.defense, maxRaidsPerWindow: 0 } };
    const back = returnFromAway(s, t0 + 3 * 365 * 24 * HOUR * 1000, noRaids).state;
    expect(back.deposit.amount / (incomePerSecond(s) * 8 * HOUR)).toBeCloseTo(1, 3);
    const rich = { ...ok(collectDeposit(back)), coins: 1e34 };
    expect(ok(changeEra(rich))).toMatchObject({ coins: previewEraChange(rich).carried, blueprints: previewEraChange(rich).blueprintsAfter });
  });
});

describe("deposit levels belong to eras (AC 10)", () => {
  /** The highest level that can be bought in each era: 3h, 4h, 5h, 6h, 8h, 8h. */
  const HIGHEST = [1, 2, 3, 4, 5, 5];

  it.each(ERAS)("$id: no path buys a later level, and the screen never offers it", ({ i }) => {
    let s = inEra(i, { coins: 1e60 });
    for (let level = 1; level <= HIGHEST[i]!; level++) {
      expect(getGarageView(s).deposit).toMatchObject({ canUpgrade: true, nextCapCost: depositCapCost(s, level), nextCapOpensIn: null });
      s = ok(buyDepositCap(s));
      expect(s.deposit.capLevel).toBe(level);
    }
    expect(buyDepositCap(s).ok).toBe(false);
    expect(purchaseOptions(s).some((o) => o.kind === "depositCap")).toBe(false);
    expect(getGarageView(s).deposit).toMatchObject({ canUpgrade: false, nextCapCost: null });
    expect(getGarageView(s).deposit.nextCapOpensIn === null).toBe(i >= 4);
  });

  it("a level owned from an old save stays, and isn't sold again", () => {
    const s = inEra(0, { coins: 1e60, deposit: { amount: 0, filledSeconds: 0, capLevel: 4 } });
    expect(buyDepositCap(s)).toEqual({ ok: false, reason: "eraLocked" });
    expect(ok(changeEra(s)).deposit.capLevel).toBe(4);
  });
});

describe("bonus levels on the live numbers (AC 9)", () => {
  it("every button promise is the real change, in every era, at every bonus level, for ×1, ×10 and Max", () => {
    for (const { i } of ERAS) {
      const id = CONTENT.eras[i]!.lines[0]!.id;
      for (const { level } of CONTENT.lines.milestones) {
        for (const amount of [1, 10, "max"] as const) {
          const before = withLineFields(running(i, level - 1, { blueprints: 13 }), id, { level: level - 1 });
          const rich = { ...before, coins: levelCost(before, id, amount === "max" ? 12 : amount) };
          const v = getGarageView(rich, amount).lines[0]!;
          expect(v.canBuyLevel).toBe(true);
          const after = ok(buyLevels(rich, id, v.levelCount));
          expect(after.coins).toBe(rich.coins - v.levelCost);
          const gain = (key: "payPerRepair" | "incomePerSecond") => lineStats(after, id)[key] - lineStats(rich, id)[key];
          expect(v.payGain).toBe(gain("payPerRepair"));
          expect(v.incomeGain).toBe(gain("incomePerSecond"));
        }
      }
    }
  });

  it("level 75 doubles the pay, level 100 the speed, and the Garage below 75 has only the old speed bonuses", () => {
    const stats = (level: number) => lineStats(running(0, level), "bicycle");
    expect(stats(75).payPerRepair / 75).toBeCloseTo((2 * stats(74).payPerRepair) / 74, 12);
    expect(stats(75).repairSeconds).toBe(stats(74).repairSeconds);
    expect(stats(100).repairSeconds).toBe(stats(99).repairSeconds / 2);
    for (let level = 1; level < 75; level++) {
      expect(stats(level)).toMatchObject({ payPerRepair: level, repairSeconds: 1.5 / (level < 10 ? 1 : level < 25 ? 2 : level < 50 ? 4 : 8) });
    }
  });
});

describe("large prices (AC 15)", () => {
  it("what a button shows is what is paid, up to level 500 in every era", () => {
    const NUMBER = /^\$(\d+(?:\.\d+)?)([A-Za-z]*)$/;
    const value = (label: string): number => {
      const [, digits, letters] = NUMBER.exec(label)!;
      const named = ["", "K", "M", "B", "T"].indexOf(letters!);
      const tier = named >= 0 ? named : 5 + (letters!.charCodeAt(0) - 97) * 26 + letters!.charCodeAt(1) - 97;
      return Number(`${digits}e${3 * tier}`);
    };
    for (const { i } of ERAS) {
      const { lines, shop } = CONTENT.eras[i]!;
      const prices = [eraGoalCost({ eraIndex: i, lastEraRuns: 0 })];
      for (const item of shop) prices.push(shopItemCost(inEra(i), item.id));
      for (const { id } of lines) {
        prices.push(unlockCost(inEra(i), id), mechanicCost(inEra(i), id));
        for (let level = 1; level <= 500; level += 7) for (const n of [1, 10]) prices.push(levelCost(withLineFields(inEra(i), id, { level }), id, n));
      }
      for (const p of prices) expect(value(formatMoney(p, "up"))).toBe(p);
    }
    for (let run = 0; run < 500; run++) {
      const p = eraGoalCost({ eraIndex: GALAXY, lastEraRuns: run });
      expect(value(formatMoney(p, "up"))).toBe(p);
    }
  });

  it("coins never look like enough when they aren't, around every goal", () => {
    for (const { i } of ERAS) {
      const cost = eraGoalCost({ eraIndex: i, lastEraRuns: 0 });
      expect(formatMoney(cost * (1 - 1e-6), "down")).not.toBe(formatMoney(cost, "up"));
      expect(formatMoney(cost, "down")).toBe(formatMoney(cost, "up"));
    }
  });
});

describe("saves (AC 13, 14)", () => {
  it.each(ERAS)("$id: a save with every field in use comes back identical, also in the middle of a run", ({ i }) => {
    let s = running(i, 77, {
      coins: GOALS[i]! / 3,
      blueprints: 123,
      lastEraRuns: i === GALAXY ? 9 : 0,
      shopOwned: CONTENT.eras[i]!.shop.slice(0, 4).map((x) => x.id),
      stats: { coinsEarnedThisRun: GOALS[i]!, totalTaps: 99 },
      deposit: { amount: 5.5, filledSeconds: 61.25, capLevel: 3 },
      wallClock: { lastSeenMs: 5000, firstSeenMs: 4000 },
      elapsedSeconds: 1234.5,
    });
    s = ok(tapLine(tick(s, 12.34), CONTENT.eras[i]!.lines[1]!.id));
    expect(parseSave(serializeSave(s))).toEqual({ ok: true, state: s });
  });

  it("a save written in the middle of a v3 Garage can go through the whole game", () => {
    const v3 = { ...running(0, 40, { coins: 5e9 }), saveVersion: 3 } as Record<string, unknown>;
    delete v3.blueprints;
    delete v3.lastEraRuns;
    const loaded = parseSave(JSON.stringify(v3));
    if (!loaded.ok) throw new Error(loaded.error);
    let s = loaded.state;
    expect(s).toMatchObject({ saveVersion: 11, coins: 5e9, blueprints: 0, lastEraRuns: 0 });
    for (let change = 0; change < 8; change++) s = ok(changeEra({ ...s, coins: Math.max(s.coins, eraGoalCost(s)) }));
    expect(s).toMatchObject({ eraIndex: GALAXY, lastEraRuns: 3, blueprints: 8 * 5 });
  });
});

describe("analytics (AC 12)", () => {
  it("one era_changed per change; first_mechanic only in the Garage", () => {
    let s: GameState = createInitialState(1);
    const names: string[] = [];
    const run = (r: ReturnType<typeof changeEra>) => {
      if (!r.ok) throw new Error(r.reason);
      s = r.state;
      names.push(...toAnalytics(r.events, s).map((e) => e.name));
    };
    for (let era = 0; era < 8; era++) {
      const { id } = CONTENT.eras[s.eraIndex]!.lines[0]!;
      s = withLineFields({ ...s, coins: 1e60 }, id, { level: 5 });
      run(hireMechanic(s, id));
      run(changeEra(s));
    }
    expect(names.filter((n) => n === "first_mechanic")).toHaveLength(1);
    expect(names.filter((n) => n === "mechanic_hired")).toHaveLength(8);
    expect(names.filter((n) => n === "era_changed")).toHaveLength(8);
  });
});
