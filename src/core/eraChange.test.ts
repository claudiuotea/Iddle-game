import { describe, expect, it, vi } from "vitest";
import { CONTENT } from "../content";
import { eraGoalCost, levelCost, mechanicCost, shopItemCost, tapLine, unlockCost } from "./actions";
import { buyDepositCap, collectDeposit, depositCapCost } from "./deposit";
import { changeEra, previewEraChange } from "./eraChange";
import type { GameEvent } from "./events";
import { creditAway } from "./offline";
import { playIncomePerSecond, incomePerSecond, tick } from "./production";
import { applyPurchase, purchaseOptions } from "./purchases";
import { createRng } from "./rng";
import { parseSave, serializeSave } from "./save";
import { createInitialState, freshLines, isLastEra, type GameState } from "./state";
import { deepFreeze, ok, withLineFields } from "./testing";

vi.mock("../content", () => import("../content/fixture"));
const { CONTENT: LIVE } = await vi.importActual<typeof import("../content")>("../content");

/** Fixture goals: Garage $250,000, Yard $100M, Moon $10B (the last era). 1% of each moves along at most. */
const GOAL = 250_000;
const CARRY_LIMIT = 2500;

interface Money {
  coins?: number;
  deposit?: number;
  earned?: number;
}

/** A player in the given era with this money. */
function withMoney({ coins = GOAL, deposit = 0, earned = 0 }: Money, eraIndex = 0): GameState {
  return deepFreeze({
    ...createInitialState(1),
    eraIndex,
    lines: freshLines(eraIndex),
    coins,
    deposit: { amount: deposit, filledSeconds: deposit > 0 ? 3600 : 0, capLevel: 1 },
    stats: { coinsEarnedThisRun: earned, totalTaps: 12 },
  });
}

function changed(state: GameState, content = CONTENT): { state: GameState; event: Extract<GameEvent, { type: "eraChanged" }> } {
  const r = changeEra(state, content);
  if (!r.ok) throw new Error(r.reason);
  // Reaching the era of defending also gives shields (M6b).
  const gained = r.state.defense.shields - state.defense.shields;
  expect(r.events.slice(1)).toEqual(gained > 0 ? [{ type: "shieldsGained", amount: gained, source: "unlock" }] : []);
  return { state: r.state, event: r.events[0] as Extract<GameEvent, { type: "eraChanged" }> };
}

describe("paying the era goal (AC 1)", () => {
  it("works with exactly the price, not with $1 less", () => {
    expect(changeEra(withMoney({})).ok).toBe(true);
    expect(changeEra(withMoney({ coins: GOAL - 1 }))).toEqual({ ok: false, reason: "notEnoughCoins" });
  });

  it("takes coins only: a full deposit has to be collected first", () => {
    const s = withMoney({ coins: GOAL - 1, deposit: 1e9 });
    expect(changeEra(s)).toEqual({ ok: false, reason: "notEnoughCoins" });
    expect(previewEraChange(s)).toMatchObject({ canChange: false, missingCoins: 1 });
    expect(changeEra(ok(collectDeposit(s))).ok).toBe(true);
  });

  it("needs nothing else, and a price that isn't a number can't be paid", () => {
    // Two locked lines, no Shop item, no mechanic.
    expect(previewEraChange(withMoney({})).canChange).toBe(true);
    const broken = structuredClone(CONTENT);
    broken.eras[0]!.goal.cost = Number.POSITIVE_INFINITY;
    expect(changeEra(withMoney({ coins: 1e300 }), broken)).toEqual({ ok: false, reason: "costNotFinite" });
  });
});

describe("the new run (AC 2)", () => {
  it("starts the next era fresh and keeps what stays", () => {
    const before: GameState = {
      ...withMoney({ coins: 300_000, deposit: 500, earned: 400_000 }),
      elapsedSeconds: 5000,
      recentTapTimes: [4999.5],
      shopOwned: ["proWrench"],
      deposit: { amount: 500, filledSeconds: 60, capLevel: 3 },
      wallClock: { lastSeenMs: 9000, firstSeenMs: 1000 },
    };
    const { state } = changed(deepFreeze(withLineFields(before, "bicycle", { level: 40, hasMechanic: true, repairing: true })));
    expect(state).toEqual({
      ...createInitialState(1),
      eraIndex: 1,
      lines: {
        cart: { level: 1, hasMechanic: false, repairing: false, progress: 0, repairsCompleted: 0 },
        van: { level: 0, hasMechanic: false, repairing: false, progress: 0, repairsCompleted: 0 },
      },
      coins: CARRY_LIMIT,
      blueprints: 6,
      elapsedSeconds: 5000,
      recentTapTimes: [4999.5],
      stats: { coinsEarnedThisRun: 0, totalTaps: 12 },
      deposit: { amount: 0, filledSeconds: 0, capLevel: 3 },
      wallClock: { lastSeenMs: 9000, firstSeenMs: 1000 },
      // An era change is played: the visit is a real one for the day (M7).
      daily: { ...createInitialState(1).daily, visitSeconds: null },
    });
  });

  it("says what happened", () => {
    const { event } = changed(withMoney({ coins: 300_000, deposit: 500, earned: 400_000 }));
    expect(event).toEqual({
      type: "eraChanged",
      from: { index: 0, id: "garage", run: 1 },
      to: { index: 1, id: "yard", run: 1 },
      cost: GOAL,
      earned: 400_500,
      blueprints: 6,
      blueprintsAfter: 6,
      carried: CARRY_LIMIT,
      leftBehind: 50_500 - CARRY_LIMIT,
    });
  });
});

describe("money that moves along (AC 4, 5)", () => {
  it.each([
    { what: "nothing left", coins: GOAL, deposit: 0, carried: 0 },
    { what: "less than the limit moves completely", coins: GOAL + 1000.5, deposit: 200, carried: 1200.5 },
    { what: "exactly the limit", coins: GOAL, deposit: CARRY_LIMIT, carried: CARRY_LIMIT },
    { what: "more stays behind", coins: GOAL * 60, deposit: 1e6, carried: CARRY_LIMIT },
  ])("$what", ({ coins, deposit, carried }) => {
    const s = withMoney({ coins, deposit, earned: coins });
    expect(previewEraChange(s)).toMatchObject({ leftover: coins + deposit - GOAL, carryLimit: CARRY_LIMIT, carried });
    const { state, event } = changed(s);
    expect(state.coins).toBe(carried);
    expect(event.leftBehind).toBe(coins + deposit - GOAL - carried);
    // It counted in the old run already.
    expect(state.stats.coinsEarnedThisRun).toBe(0);
  });
});

describe("Blueprints (AC 6)", () => {
  const gained = (timesGoal: number, eraIndex = 0) => {
    const cost = CONTENT.eras[eraIndex]!.goal.cost;
    return changed(withMoney({ coins: cost, earned: cost * timesGoal }, eraIndex)).event.blueprints;
  };

  it("are 5 at the goal and 10 at 4 times the goal, and never below 5", () => {
    expect([0, 0.5, 1, 1.43, 1.44, 1.96, 2.56, 3.24, 3.99, 4].map((times) => gained(times))).toEqual([5, 5, 5, 5, 6, 7, 8, 9, 9, 10]);
  });

  it("stop at 10 before the last era and have no limit in it", () => {
    expect([gained(100, 0), gained(100, 1), gained(100, 2)]).toEqual([10, 10, 50]);
    const noLimit = structuredClone(CONTENT);
    noLimit.prestige.maxPerChange = null;
    expect(previewEraChange(withMoney({ earned: GOAL * 100 }), noLimit)).toMatchObject({ blueprints: 50, maxBlueprints: null });
  });

  it("count the deposit and add up", () => {
    const s = { ...withMoney({ deposit: 3 * GOAL, earned: GOAL }), blueprints: 7 };
    expect(previewEraChange(s)).toMatchObject({ blueprints: 10, blueprintsAfter: 17, minBlueprints: 5, maxBlueprints: 10 });
    expect(previewEraChange(s).bonusBefore).toBeCloseTo(0.35, 12);
    expect(previewEraChange(s).bonusAfter).toBeCloseTo(0.85, 12);
    expect(changed(s).state.blueprints).toBe(17);
  });

  it("stop at the highest total of a save, and the preview says so", () => {
    const { maxBlueprints } = CONTENT.saveLimits;
    const s = { ...withMoney({}), blueprints: maxBlueprints - 3 };
    expect(previewEraChange(s)).toMatchObject({ blueprints: 3, minBlueprints: 3, blueprintsAfter: maxBlueprints, nextBlueprintSeconds: null });
    expect(changed(s).state.blueprints).toBe(maxBlueprints);
  });

  it("raise every line's pay, the tap value and the deposit by exactly 5% each, and no price (AC 7)", () => {
    let without = withMoney({ coins: 1e6 }, 1);
    without = withLineFields(without, "cart", { level: 5, hasMechanic: true, repairing: true });
    without = withLineFields(without, "van", { level: 2, repairing: true, progress: 0.99 });
    const s = { ...without, blueprints: 6 };
    const earnedByTap = (state: GameState) => ok(tapLine(state, "van")).coins - state.coins;
    expect(earnedByTap(s) / earnedByTap(without)).toBeCloseTo(1.3, 12);
    expect(incomePerSecond(s) / incomePerSecond(without)).toBeCloseTo(1.3, 12);
    expect(creditAway(s, 3600).earned / creditAway(without, 3600).earned).toBeCloseTo(1.3, 12);
    const prices = (state: GameState) => [
      eraGoalCost(state),
      levelCost(state, "cart", 10),
      unlockCost(state, "van"),
      mechanicCost(state, "cart"),
      shopItemCost(state, "cartPaint"),
      depositCapCost(state, 2),
    ];
    expect(prices(s)).toEqual(prices(without));
  });
});

describe("repeated runs of the last era (AC 8)", () => {
  it("stay in the era, count up, and raise only the goal, by 15% of the first goal", () => {
    let s = withMoney({ coins: 1e8, earned: 1e8 }, 1);
    s = changed(s).state;
    expect(s).toMatchObject({ eraIndex: 2, lastEraRuns: 0, blueprints: 5 });
    const prices = (state: GameState) => purchaseOptions(state).map((o) => o.cost);
    const first = prices({ ...s, coins: 0 });
    for (const [run, goal] of [[1, 1e10], [2, 1.15e10], [3, 1.3e10], [4, 1.45e10]] as const) {
      expect(eraGoalCost(s)).toBe(goal);
      const rich = { ...s, coins: goal * 10 };
      expect(previewEraChange(rich)).toMatchObject({
        from: { index: 2, id: "moon", run },
        to: { index: 2, id: "moon", run: run + 1 },
        // 1% of the goal of the era before the last one, in every run.
        carryLimit: 1e6,
      });
      s = changed(rich).state;
      expect(s).toMatchObject({ eraIndex: 2, lastEraRuns: run, coins: 1e6, lines: freshLines(2) });
      expect(prices({ ...s, coins: 0 })).toEqual(first);
    }
  });

  it("the live numbers: Galaxy 2 costs 15% more, and the limit comes from the Orbit goal", () => {
    const galaxy = LIVE.eras.length - 1;
    const s: GameState = { ...createInitialState(1, LIVE), eraIndex: galaxy, lines: freshLines(galaxy, LIVE), coins: 4.4e41 };
    const { state } = changed(s, LIVE);
    expect(state.lastEraRuns).toBe(1);
    expect(eraGoalCost(state, LIVE)).toBe(5.06e41);
    expect(previewEraChange(state, LIVE).carryLimit).toBeCloseTo(9.8e31, -20);
    expect(previewEraChange(withMoney({}), LIVE).carryLimit).toBe(150_000);
  });
});

describe("waiting times", () => {
  it("use the automated lines and the lines by hand", () => {
    let s = withLineFields(withMoney({ coins: 50_000, earned: GOAL }), "bicycle", { level: 5, hasMechanic: true, repairing: true });
    s = withLineFields(s, "scooter", { level: 1 });
    const income = 10 / 1.5 + 40 / 4;
    expect(playIncomePerSecond(s)).toBeCloseTo(income, 9);
    expect(previewEraChange(s).etaSeconds).toBeCloseTo(200_000 / income, 6);
    expect(previewEraChange(s).nextBlueprintSeconds).toBeCloseTo((GOAL * 1.44 - GOAL) / income, 6);
    expect(previewEraChange({ ...s, coins: GOAL }).etaSeconds).toBe(0);
  });

  it("have no next Blueprint at the highest number, and always one in the last era", () => {
    expect(previewEraChange(withMoney({ earned: 4 * GOAL })).nextBlueprintSeconds).toBeNull();
    expect(previewEraChange(withMoney({ coins: 1e10, earned: 1e13 }, 2)).nextBlueprintSeconds).toBeGreaterThan(0);
  });

  it("are null without any income", () => {
    const s = withLineFields(withMoney({ coins: 0 }), "bicycle", { level: 0 });
    expect(previewEraChange(s)).toMatchObject({ etaSeconds: null, nextBlueprintSeconds: null });
  });

  it("are true: one Blueprint more is there exactly when its money is earned", () => {
    for (let n = 6; n <= 60; n++) {
      // Money for n Blueprints: the goal × (n / 5)².
      const cost = 1e10;
      const s = withMoney({ coins: cost, earned: cost * ((n - 1) / 5) ** 2 }, 2);
      const { blueprints, nextBlueprintSeconds } = previewEraChange(s);
      expect(blueprints).toBe(n - 1);
      const later = { ...s, stats: { ...s.stats, coinsEarnedThisRun: s.stats.coinsEarnedThisRun + nextBlueprintSeconds! * playIncomePerSecond(s) } };
      expect(previewEraChange(later).blueprints).toBe(n);
    }
  });
});

describe("random play through all eras (AC 3-5)", () => {
  it("the preview is what happens, to the last digit; collecting first changes nothing; the money adds up", () => {
    const rng = createRng(44);
    let changes = 0;
    for (const content of [CONTENT, LIVE]) {
      for (let game = 0; game < 12; game++) {
        let s = createInitialState(game, content);
        for (let step = 0; step < 400; step++) {
          const option = purchaseOptions(s, content).filter((o) => o.affordable)[rng.int(0, 5)];
          if (option) s = ok(applyPurchase(s, option, content));
          s = tick(s, rng.next() * 20, content);
          s = creditAway(s, rng.next() * 2000, content).state;
          if (rng.next() < 0.3 && s.deposit.amount > 0) s = ok(collectDeposit(s, content));
          if (rng.next() < 0.05) s = { ...s, coins: s.coins + eraGoalCost(s, content) * rng.next() * 3 };
          deepFreeze(s);

          const preview = previewEraChange(s, content);
          const result = changeEra(s, content);
          expect(result.ok).toBe(preview.canChange);
          if (!result.ok) {
            expect(preview.missingCoins).toBeGreaterThan(0);
            continue;
          }
          const { state, event } = changed(s, content);
          expect(event).toMatchObject({ from: preview.from, to: preview.to, cost: preview.cost, blueprints: preview.blueprints, carried: preview.carried });
          expect(state.blueprints).toBe(preview.blueprintsAfter);
          expect(state.coins).toBe(preview.carried);
          expect(Math.abs(event.carried + event.leftBehind - preview.leftover)).toBeLessThanOrEqual(1e-12 * preview.leftover);
          expect(previewEraChange(state, content).bonusBefore).toBe(preview.bonusAfter);
          expect(state.coins).toBeLessThanOrEqual(preview.carryLimit);
          expect(preview.blueprints).toBeGreaterThanOrEqual(preview.minBlueprints);
          if (!isLastEra(s, content)) expect(preview.blueprints).toBeLessThanOrEqual(preview.maxBlueprints!);
          if (s.deposit.amount > 0) {
            const collected = ok(collectDeposit(s, content));
            expect(changed(collected, content).state).toEqual(state);
            expect(previewEraChange(collected, content)).toMatchObject({ blueprints: preview.blueprints, leftover: preview.leftover });
          }
          expect(parseSave(serializeSave(state), content)).toEqual({ ok: true, state });
          changes++;
          if (rng.next() < 0.5) s = state;
        }
      }
    }
    expect(changes).toBeGreaterThan(100);
  });
});

describe("the live deposit levels", () => {
  it("4h can't be bought in the Garage with any money, and can in the Workshop, after the skipped 3h (AC 10)", () => {
    const rich: GameState = { ...createInitialState(1, LIVE), coins: 1e15 };
    const three = ok(buyDepositCap(rich, LIVE));
    expect(buyDepositCap(three, LIVE)).toEqual({ ok: false, reason: "eraLocked" });
    let workshop: GameState = { ...changed(rich, LIVE).state, coins: 1e15 };
    expect(workshop.deposit.capLevel).toBe(0);
    workshop = ok(buyDepositCap(ok(buyDepositCap(workshop, LIVE)), LIVE));
    expect(workshop.deposit.capLevel).toBe(2);
    expect(buyDepositCap(workshop, LIVE)).toEqual({ ok: false, reason: "eraLocked" });
  });
});
