import { describe, expect, it } from "vitest";
import { CONTENT } from "../content/fixture";
import { eraGoalCost, levelCost, tapLine } from "../core/actions";
import { depositCapSeconds } from "../core/deposit";
import { incomePerSecond, lineStats, tickWithEvents, tickWithPlay } from "../core/production";
import { purchaseOptions } from "../core/purchases";
import { createRng, type Rng } from "../core/rng";
import { createInitialState, type GameState } from "../core/state";
import { ok, withLineFields } from "../core/testing";
import { patchContent } from "./patch";
import { PRESETS, findPreset, type PlayerTraits } from "./players";
import { startState } from "../core/eraStart";
import { cheapestCost, chooseNext, estimateIncome, idleManualLines, steadyPlay, tapTarget, tapTime, tapsBefore, type DecisionContext } from "./strategy";

const C = CONTENT;
const start = (coins = 0): GameState => ({ ...createInitialState(1, C), coins });
const automated = (s: GameState, id: string, level: number) => withLineFields(s, id, { level, hasMechanic: true, repairing: true });
const traits = (changes: Partial<PlayerTraits>): PlayerTraits => ({ ...findPreset("active"), mistakes: 0, saveForGoalSeconds: 0, ...changes });
const CHEAP = traits({ planning: 0 });
const PLANNER = traits({ planning: 1 });
const PENDING: DecisionContext = { lostToCap: false, savesForReturnAfter: null };
/** Always draws the same number. */
const fixedRng = (value: number): Rng => ({ next: () => value, int: (min) => min, getState: () => 0 });
const choose = (s: GameState, t: PlayerTraits, context = PENDING, rng: Rng = createRng(1)) => chooseNext(s, t, context, rng, C);

describe("tapping", () => {
  it("taps in bursts: the first part of every 20 seconds", () => {
    const t = { tapsPerSecond: 4, tapShare: 0.5 };
    expect([0, 0.1, 0.25, 0.3, 1, 10, 15, 20, 20.1, 60].map((s) => tapsBefore(s, t))).toEqual([0, 1, 1, 2, 4, 40, 40, 40, 41, 120]);
    expect([0, 1, 39, 40, 41].map((n) => tapTime(n, t))).toEqual([0, 0.25, 9.75, 20, 20.25]);
    expect(tapsBefore(1000, { tapsPerSecond: 0, tapShare: 0 })).toBe(0);
  });

  it("counts exactly the taps whose time is before the moment", () => {
    const rng = createRng(4);
    for (let i = 0; i < 200; i++) {
      const t = { tapsPerSecond: 0.5 + rng.next() * 9, tapShare: 0.05 + rng.next() * 0.95 };
      const end = rng.next() * 100;
      const n = tapsBefore(end, t);
      if (n > 0) expect(tapTime(n - 1, t)).toBeLessThan(end);
      expect(tapTime(n, t)).toBeGreaterThanOrEqual(end - 1e-6);
    }
  });

  it("taps the unlocked line that pays most per repair", () => {
    expect(tapTarget(start(), C)).toBe("bicycle");
    const scooter = withLineFields(start(), "scooter", { level: 1 });
    expect(tapTarget(scooter, C)).toBe("scooter");
    expect(tapTarget(withLineFields(scooter, "bicycle", { level: 30 }), C)).toBe("bicycle");
  });

  it("finds the idle manual lines to start", () => {
    let s = withLineFields(automated(start(), "bicycle", 5), "scooter", { level: 1 });
    expect(idleManualLines(s, C)).toEqual(["scooter"]);
    s = ok(tapLine(s, "scooter", C));
    expect(idleManualLines(s, C)).toEqual([]);
  });
});

describe("estimateIncome and steadyPlay", () => {
  it("adds automated lines, manual lines started at each look, and speed-up taps", () => {
    const noTaps = traits({ tapsPerSecond: 0, tapShare: 0, lookSeconds: 2 });
    // A 1.5 s repair started every 2 s.
    expect(estimateIncome(start(), noTaps, C)).toBeCloseTo(1, 9);
    expect(estimateIncome(automated(start(), "bicycle", 5), noTaps, C)).toBeCloseTo(10 / 1.5, 9);
    // 2 taps/s on average, 5% of $10 each.
    expect(estimateIncome(automated(start(), "bicycle", 5), traits({ lookSeconds: 2 }), C)).toBeCloseTo(10 / 1.5 + 1, 9);
  });

  /** Plays a manual line exactly: taps in bursts, started at looks. */
  function playExactly(s: GameState, t: PlayerTraits, lineId: string, seconds: number): number {
    let now = 0;
    const advance = (to: number) => {
      s = tickWithEvents(s, Math.max(0, to - now), C).state;
      now = to;
    };
    for (let tapNumber = 0, look = 1; now < seconds; ) {
      const tapAt = t.tapsPerSecond > 0 ? tapTime(tapNumber, t) : Infinity;
      const lookAt = look * t.lookSeconds;
      advance(Math.min(tapAt, lookAt));
      if (lookAt <= tapAt) {
        look++;
        if (s.lines[lineId]!.repairing) continue;
      } else tapNumber++;
      const tapped = tapLine(s, lineId, C);
      if (tapped.ok) s = tapped.state;
    }
    return s.lines[lineId]!.repairsCompleted;
  }

  it("averages restarts and taps on a manual line close to real play", () => {
    const rng = createRng(6);
    for (const preset of PRESETS) {
      let exact = 0;
      let averaged = 0;
      for (let i = 0; i < 40; i++) {
        const t = { ...preset, tapsPerSecond: preset.tapsPerSecond * (0.75 + rng.next() / 2), lookSeconds: preset.lookSeconds * (0.8 + rng.next() * 0.4) };
        const lineId = ["bicycle", "scooter", "motorbike"][i % 3]!;
        const s = withLineFields(start(), lineId, { level: rng.int(1, 30), repairing: true });
        exact += playExactly(s, t, lineId, 1000);
        averaged += tickWithPlay(s, 1000, steadyPlay(s, t, lineId, 0, 1000, C), C).state.lines[lineId]!.repairsCompleted;
      }
      expect(Math.abs(averaged / exact - 1), preset.id).toBeLessThan(0.03);
    }
  });
});

describe("chooseNext", () => {
  it("a player who doesn't plan takes the cheapest thing, never the deposit cap", () => {
    expect(choose(start(), CHEAP).option).toMatchObject({ kind: "levels", lineId: "bicycle", count: 1, cost: 5 });
    const s = withLineFields(start(), "bicycle", { level: 42 });
    expect(choose(s, CHEAP).option).toMatchObject({ kind: "mechanic", lineId: "bicycle", cost: 50 });
    expect(cheapestCost(s, C)).toBe(50);
    // Deposit cap $2,000 is the cheapest price here, but it isn't a candidate.
    const cheapCap = structuredClone(C);
    cheapCap.deposit.capLevels[1]!.cost = 1;
    expect(chooseNext(s, CHEAP, PENDING, createRng(1), cheapCap).option!.kind).toBe("mechanic");
    expect(cheapestCost(s, cheapCap)).toBe(50);
  });

  it("a planner takes the purchase that pays for itself fastest, also levels up to a milestone", () => {
    // Level 9 -> 10 doubles the speed for $10: far better than anything else.
    expect(choose(automated(start(), "bicycle", 9), PLANNER).option).toMatchObject({ kind: "levels", lineId: "bicycle", count: 1 });
    // With its shop items bought, the three levels to the milestone at 50 are worth saving for together.
    const upgraded = { ...automated(start(5000), "bicycle", 47), shopOwned: ["proWrench", "chainOil"] };
    const bundle = choose(upgraded, PLANNER).option;
    expect(bundle).toMatchObject({ kind: "levels", lineId: "bicycle", count: 3 });
    // Pro Wrench doubles the pay of a strong Bicycle for $250: better than one more level.
    const s = automated(start(300), "bicycle", 26);
    expect(choose(s, PLANNER).option).toMatchObject({ kind: "shopItem", itemId: "proWrench" });
  });

  it("a planner saves for the goal when nothing pays for itself before it", () => {
    const s = automated(start(249_990), "bicycle", 60);
    expect(choose(s, PLANNER)).toEqual({ option: null, cost: 250_000 });
  });

  it("others stop spending when the goal is close in time", () => {
    const s = automated(start(), "bicycle", 60);
    const income = estimateIncome(s, CHEAP, C);
    const saver = { ...CHEAP, saveForGoalSeconds: 120 };
    expect(choose({ ...s, coins: 250_000 - 119 * income }, saver)).toEqual({ option: null, cost: 250_000 });
    expect(choose({ ...s, coins: 250_000 - 121 * income }, saver).option).not.toBeNull();
  });

  it("buys the deposit cap only after it cost time, for at most a quarter of the coins", () => {
    const lost = { ...PENDING, lostToCap: true };
    expect(choose(start(8000), CHEAP, lost).option).toMatchObject({ kind: "depositCap", level: 1, cost: 2000 });
    expect(choose(start(7999), CHEAP, lost).option!.kind).not.toBe("depositCap");
    expect(choose(start(8000), CHEAP).option!.kind).not.toBe("depositCap");
  });

  it("makes mistakes: a random thing, but nothing that takes over a minute to afford", () => {
    const s = start(90);
    const t = { ...CHEAP, mistakes: 1 };
    const picked = new Set<string>();
    const rng = createRng(9);
    for (let i = 0; i < 200; i++) {
      const { option, cost } = choose(s, t, PENDING, rng);
      expect(cost).toBeLessThanOrEqual(90 + 60 * estimateIncome(s, t, C));
      picked.add(option!.kind);
    }
    expect([...picked].sort()).toEqual(["levels", "unlockLine"]);
  });

  it("draws the same number of random values whatever it decides", () => {
    for (const s of [start(), start(8000), automated(start(249_990), "bicycle", 60)]) {
      for (const t of [CHEAP, PLANNER, { ...CHEAP, mistakes: 1 }]) {
        const rng = createRng(1);
        choose(s, t, { ...PENDING, lostToCap: true }, rng);
        const reference = createRng(1);
        for (let i = 0; i < 3; i++) reference.next();
        expect(rng.getState()).toBe(reference.getState());
      }
    }
  });

  describe("from the second era on", () => {
    const YARD = C.eras[1]!;
    const yard = (coins: number, level: number): GameState =>
      automated(startState(1, { era: YARD.id, blueprints: 0, coins }, C), "cart", level);
    const cart = (s: GameState, context = PENDING) => choose(s, CHEAP, context).option;

    it("buys up to 10 levels in one step, not past a milestone, for at most 10% of the coins", () => {
      // Level 12 -> 13 costs $8,916 (1.2 per level); ten levels cost about 26 times as much.
      const ten = { ...yard(0, 12), shopOwned: ["cartPaint", "yardLights"] };
      const price = (count: number) => levelCost(ten, "cart", count, C);
      const locked = (coins: number) => withLineFields({ ...ten, coins }, "van", { level: 60, hasMechanic: true, repairing: true });
      expect(cart(locked(10 * price(10)))).toMatchObject({ kind: "levels", lineId: "cart", count: 10, cost: price(10) });
      expect(cart(locked(10 * price(4)))).toMatchObject({ count: 4, cost: price(4) });
      expect(cart(locked(10 * price(1)))).toMatchObject({ count: 1 });
      expect(cart(locked(price(1)))).toMatchObject({ count: 1 });
      const near = withLineFields(locked(1e7), "cart", { level: 22 });
      expect(cart(near)).toMatchObject({ kind: "levels", lineId: "cart", count: 3 });
    });

    it("the Garage keeps single levels", () => {
      expect(choose(start(10_000), CHEAP).option).toMatchObject({ kind: "levels", lineId: "bicycle", count: 1 });
    });

    it("keeps the money once the next return will pay the goal", () => {
      const base = yard(0, 60);
      const HOURS_4 = 4 * 3600;
      const deposit = HOURS_4 * incomePerSecond(base, C);
      const content = patchContent(C, "eras.yard.goal.cost", 2 * deposit);
      const goal = eraGoalCost(base, content);
      const pick = (coins: number, savesForReturnAfter: number | null) =>
        chooseNext({ ...base, coins }, CHEAP, { ...PENDING, savesForReturnAfter }, createRng(1), content).option;
      const van = { kind: "unlockLine", lineId: "van", cost: 20_000 };
      expect(pick(goal - deposit + 1, HOURS_4)).toBeNull();
      expect(pick(goal - deposit + 1, null)).toMatchObject(van);
      expect(pick(goal - deposit - 1, HOURS_4)).toMatchObject(van);
      // The deposit holds only its cap (8 h), however long the absence.
      const full = depositCapSeconds(base, C) * incomePerSecond(base, C);
      const dearer = patchContent(C, "eras.yard.goal.cost", 2 * full);
      const week = { ...PENDING, savesForReturnAfter: 7 * 24 * 3600 };
      const after = (coins: number) => chooseNext({ ...base, coins }, CHEAP, week, createRng(1), dearer).option;
      expect(after(eraGoalCost(base, dearer) - full + 1)).toBeNull();
      expect(after(eraGoalCost(base, dearer) - full - 1)).toMatchObject(van);
      // Never in the Garage.
      const garage = { ...automated(start(249_000), "bicycle", 60) };
      expect(choose(garage, CHEAP, week).option).not.toBeNull();
    });
  });

  it("plans with the trait as a chance per decision", () => {
    const s = automated(start(300), "bicycle", 26);
    const half = traits({ planning: 0.5 });
    expect(choose(s, half, PENDING, fixedRng(0.49)).option).toEqual(choose(s, PLANNER).option);
    expect(choose(s, half, PENDING, fixedRng(0.5)).option).toEqual(choose(s, CHEAP).option);
    expect(choose(s, CHEAP).option).not.toEqual(choose(s, PLANNER).option);
    expect(purchaseOptions(s, C)).toContainEqual(choose(s, CHEAP).option);
    expect(lineStats(s, "bicycle", C).incomePerSecond).toBeGreaterThan(0);
  });
});
